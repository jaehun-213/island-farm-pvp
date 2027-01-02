import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import W from '../../data/weapons.json';
import P from '../../data/pvp.json';
import places from '../../data/places.json';
import scene_ from '../../data/scene.json';
import ko from '../../lang/ko.json';
import { type End, type Event, type Fighter, type Pack, type World, armOf, eyeOf, magOf, newFighter, revive, sees, stepWorld } from '../../shared/combat';
import { type Brain, botThink, newBrain } from '../../shared/bot';
import { type Record, botCount, deathWait } from '../../shared/pvp';
import { type Arm, type Body, armOfTier, fullDefense } from '../../shared/items';
import { type Drop, alive, pickUp } from '../../shared/drop';
import look_ from '../../data/look.json';
import { std, withDetail } from './look/lite';
import { discard, join, safe, solid } from './look/common';
import { type Armor, createPlayer, type Duel } from './look/character';
import heroes from '../../data/heroes.json';
import { hairsOf, type Face } from '../../shared/heroes';
import type { createPuffs } from './look/fx';
import type { createSound } from './look/sound';

type Mode = 'easy' | 'normal' | 'hard';
// 봇도 저마다 다르게 생겼다
const botFace = (k: number): Face => ({ girl: k % 2 === 1, hair: hairsOf(k % 2 === 1)[(k * 3 + 1) % 8], tint: (k * 5 + 1) % heroes.tints.length, skin: (k * 2 + 1) % heroes.skins.length, eye: k % heroes.eyes.length, scarf: 0 });
type Bot = { f: Fighter; brain: Brain; look: ReturnType<typeof createPlayer>; tag: HTMLElement; bar: HTMLElement; wake: number; bag: Drop[]; hurtAt: number }; // hurtAt: 내가 마지막으로 맞힌 시각
const now = () => Date.now() / 1000;
const F = scene_.feel;
const X = F.shots;

// 총구와 맞은 자리의 번쩍임: 하얗게 단 한가운데에서 가는 불꽃 혀가 들쭉날쭉 뻗으며 사그라든다. 세 가지를 번갈아 돌려 가며 쓴다
const sparkTex = [7, 9, 11].map((n) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [128, 128];
  const g = c.getContext('2d')!, glow = (r: number, ...stops: [number, string][]) => { const f = g.createRadialGradient(64, 64, 0, 64, 64, r); for (const s of stops) f.addColorStop(...s); g.fillStyle = f; };
  g.globalCompositeOperation = 'lighter';
  glow(62, [0, 'rgba(255,225,180,1)'], [0.3, 'rgba(255,170,95,.7)'], [0.7, 'rgba(255,110,45,.22)'], [1, 'rgba(255,80,20,0)']);
  g.filter = 'blur(1.6px)';
  for (let k = 0; k < n; k++) {
    const a = ((k + Math.random() * 0.8) / n) * Math.PI * 2, long = 22 + Math.random() ** 2 * 38, w = 0.1 + Math.random() * 0.12, bend = (Math.random() - 0.5) * 0.5;
    g.beginPath();
    g.moveTo(64, 64);
    g.quadraticCurveTo(64 + Math.cos(a - w + bend) * long * 0.5, 64 + Math.sin(a - w + bend) * long * 0.5, 64 + Math.cos(a) * long, 64 + Math.sin(a) * long);
    g.quadraticCurveTo(64 + Math.cos(a + w + bend) * long * 0.5, 64 + Math.sin(a + w + bend) * long * 0.5, 64, 64);
    g.fill();
  }
  g.filter = 'none';
  glow(64, [0, 'rgba(255,190,110,.6)'], [0.3, 'rgba(255,140,60,.22)'], [1, 'rgba(255,90,30,0)']);
  g.fillRect(0, 0, 128, 128);
  glow(16, [0, 'rgba(255,250,235,1)'], [0.5, 'rgba(255,225,170,.7)'], [1, 'rgba(255,170,90,0)']);
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
});

// 총알 자국: 가장자리가 깨진 구멍과 둘레의 밝은 부스러기, 금 몇 줄
const holeTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, blot = (r: number, rough: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283, d = r * (1 - rough + Math.random() * rough * 2); g.lineTo(32 + Math.cos(a) * d, 32 + Math.sin(a) * d); }
    g.fill();
  };
  g.filter = 'blur(1.2px)';
  blot(17, 0.35, 'rgba(150,136,118,.45)');
  blot(11, 0.3, 'rgba(40,32,26,.75)');
  blot(6.5, 0.15, 'rgba(12,9,7,1)');
  g.strokeStyle = 'rgba(25,19,15,.6)';
  for (let k = 0; k < 4; k++) { const a = k * 1.6 + Math.random(); g.beginPath(); g.moveTo(32, 32); g.lineTo(32 + Math.cos(a) * 16, 32 + Math.sin(a) * 16); g.lineTo(32 + Math.cos(a + 0.3) * 26, 32 + Math.sin(a + 0.3) * 26); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

// 위로 갈수록 옅어지는 빛(아래 1 → 위 0)
const fadeUp = (() => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [4, 64];
  const g = c.getContext('2d')!, grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#000');
  grad.addColorStop(1, '#fff');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c);
})();
// 떨어진 꾸러미: 가죽 자루(돈이 있으면 금화)와 멀리서도 보이는 빛기둥
const sackModel = (coins: boolean) => {
  const g = new THREE.Group();
  const bag = new THREE.SphereGeometry(0.22, 16, 12);
  const p = bag.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setY(i, y * (y > 0 ? 1.25 : 0.8)); p.setX(i, p.getX(i) * (1 - Math.max(0, y) * 1.6)); p.setZ(i, p.getZ(i) * (1 - Math.max(0, y) * 1.6)); }
  bag.computeVertexNormals();
  g.add(solid(join([
    { g: bag, c: '#8a5a30', p: [0, 0.2, 0] },
    { g: new THREE.TorusGeometry(0.06, 0.018, 6, 14), c: '#d9b066', p: [0, 0.43, 0], r: [Math.PI / 2, 0, 0] },
    { g: new THREE.ConeGeometry(0.08, 0.12, 10), c: '#7a4c26', p: [0, 0.5, 0], r: [Math.PI, 0, 0] },
    ...(coins ? [-0.24, 0.2, 0.05].map((x, k) => ({ g: new THREE.CylinderGeometry(0.06, 0.06, 0.018, 14), c: '#ffc95c', p: [x, 0.01 + k * 0.004, k ? -0.18 : 0.16] as [number, number, number] })) : []),
  ]), std({ vertexColors: true, roughness: 0.6 })));
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.26, 3.2, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd76a', alphaMap: fadeUp, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true }));
  beam.position.y = 1.6;
  g.add(beam);
  g.traverse((o) => (o.castShadow = o !== beam));
  return g;
};

// 구급상자: 모서리에 쇠를 덧댄 상자와 초록 빛 고리(밟으면 체력이 찬다)
const packModel = () => {
  const g = new THREE.Group(), box = (x: number, y: number, z: number) => new RoundedBoxGeometry(x, y, z, 2, 0.02);
  g.add(solid(join([
    { g: box(0.46, 0.26, 0.3), c: '#dfe3dc', p: [0, 0.16, 0] },
    { g: box(0.475, 0.03, 0.315), c: '#49544c', p: [0, 0.2, 0] },
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => ({ g: box(0.05, 0.275, 0.05), c: '#49544c', p: [x * 0.212, 0.16, z * 0.132] as [number, number, number] }))),
    ...[[0.16, 0.05], [0.05, 0.16]].flatMap(([w, d]) => [{ g: new THREE.BoxGeometry(w, 0.012, d), c: '#2f9e5b', p: [0, 0.29, 0] as [number, number, number] }, { g: new THREE.BoxGeometry(w, d, 0.012), c: '#2f9e5b', p: [0, 0.13, 0.151] as [number, number, number] }]),
    { g: new THREE.TorusGeometry(0.06, 0.012, 6, 14, Math.PI), c: '#2b2f2c', p: [0, 0.29, 0] },
  ]), std({ vertexColors: true, roughness: 0.5 })));
  // 바닥 고리와 빛기둥은 한 덩어리로 그린다(고리는 더 밝게)
  const ring = new THREE.RingGeometry(0.55, 0.66, 40).rotateX(-Math.PI / 2).translate(0, 0.04, 0), beam = new THREE.CylinderGeometry(0.5, 0.6, 1.6, 24, 1, true).translate(0, 0.8, 0);
  ring.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ring.attributes.uv.count * 2).fill(0.02), 2));
  for (const [geo, k] of [[ring, 1], [beam, 0.4]] as const) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(k), 3));
  g.add(new THREE.Mesh(mergeGeometries([ring, beam]), new THREE.MeshBasicMaterial({ color: '#8df07a', vertexColors: true, alphaMap: fadeUp, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true })));
  return g;
};

// PvP 한 판(봇, 총알 자국, 이름표, 피해 숫자). 내 캐릭터의 움직임도 여기서 같은 규칙으로 계산한다
export const createFight = (scene: THREE.Scene, camera: THREE.Camera, puffs: ReturnType<typeof createPuffs>, sound: ReturnType<typeof createSound>) => {
  const me = newFighter('me', '', { arms: W.free.map((k) => armOfTier(k as Arm['kind'], 0)), defense: 0 }, { x: 0, z: 0 }, 0);
  const w: World = { fighters: [me], blocks: [], limit: 2, time: 0, peace: true, rand: Math.random };
  const myRec = { wake: 0 };
  let bots: Bot[] = [], spawns: { x: number; z: number }[] = [], packs: { p: Pack; look: THREE.Object3D }[] = [];
  const tags = document.getElementById('tags')!;
  const floats: { el: HTMLElement; at: THREE.Vector3; age: number; to?: string; sum: number }[] = [];
  let drops: { d: Drop; look: THREE.Object3D }[] = [];

  // 봇 장비: 이지는 낡은 권총~1등급, 노멀 1~2등급, 하드 2~3등급. 주무기 4종과 보조무기 2종에서 아무거나
  const pickOne = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
  const gearOf = (tier: number) => ({
    arms: [armOfTier((tier ? pickOne(W.main) : W.free[0]) as Arm['kind'], tier), armOfTier((tier ? pickOne(W.sub) : W.free[1]) as Arm['kind'], tier)],
    defense: fullDefense(tier), armor: tier,
  });
  const far = (from: Fighter) => {
    const foes = w.fighters.filter((f) => f.alive && f !== from);
    return [...spawns].sort((a, b) => Math.min(...foes.map((f) => Math.hypot(f.x - b.x, f.z - b.z))) - Math.min(...foes.map((f) => Math.hypot(f.x - a.x, f.z - a.z))))[0] ?? { x: 0, z: 0 };
  };
  const addBot = (mode: Mode, k: number) => {
    const [lo, hi] = P.bots.tier[mode], tier = lo + Math.floor(Math.random() * (hi - lo + 1));
    const taken = new Set(bots.map((b) => b.f.name));
    const name = P.bots.names.filter((x) => !taken.has(x))[Math.floor(Math.random() * (P.bots.names.length - taken.size))];
    const color = P.bots.colors[k % P.bots.colors.length];
    const f = newFighter(`bot${k}`, name, gearOf(tier), spawns[(k * 2 + 1) % spawns.length], w.time, true, color);
    const look = withDetail(look_.botDetail, () => createPlayer(scene, { color, top: tier as Armor, pants: tier as Armor, arms: f.arms, face: botFace(k) }));
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.hidden = true; // 일지가 먼저 펼쳐지면 자리를 잡기 전이라 구석에 보인다
    tag.innerHTML = '<p><b></b><i></i></p><span><em></em></span>';
    tag.querySelector('b')!.textContent = name;
    (tag.querySelector('b') as HTMLElement).style.color = color;
    tag.querySelector('i')!.textContent = ko.bot;
    tags.append(tag);
    w.fighters.push(f);
    bots.push({ f, brain: newBrain(w.time, mode), look, tag, bar: tag.querySelector('em')!, wake: 0, bag: [], hurtAt: -99 });
    f.spawnedAt -= P.protectSeconds; // 처음부터 서 있던 봇은 방금 일어난 상대가 아니다(첫 처치에도 보상을 준다)
  };

  const clear = () => {
    for (const b of bots) b.look.dispose(), b.tag.remove();
    bots = [];
    w.fighters = [me];
    marks.count = markNext = 0;
    for (const f of floats) f.el.remove();
    floats.length = 0;
    jolts.clear();
    for (const d of drops) discard(d.look);
    drops = [];
    for (const k of packs) discard(k.look);
    packs = [];
    w.packs = [];
  };

  // 불꽃·꾸러미를 처음 그릴 때는 그래픽 준비로 화면이 순간 끊긴다. 결투장에 닿아 화면이 어두운 동안 땅속에서 한 번 그려 둔다
  let warm: THREE.Group | null = null, warmed = 0;
  const warmUp = () => {
    warm = new THREE.Group().add(sackModel(true), new THREE.Sprite(sparks[0].m.material));
    warm.traverse((o) => ((o.frustumCulled = false), (o.castShadow = o instanceof THREE.Mesh && !o.material.transparent)));
    warm.position.set(me.x, -30, me.z);
    scene.add(warm);
  };

  // 장소가 바뀔 때: PvP 섬이면 사람 수(지금은 나 1명)에 맞춰 봇을 채운다
  const setPlace = (mode: Mode | null, at: { x: number; z: number }[] = [], packAt: { x: number; z: number }[] = []) => {
    clear();
    [w.peace, spawns] = [!mode, at];
    if (!me.alive) revive(me, me, w.time);
    if (mode) {
      packs = packAt.map((q) => {
        const look = packModel();
        look.position.set(q.x, 0, q.z);
        scene.add(look);
        return { p: { ...q, at: 0 }, look };
      });
      w.packs = packs.map((k) => k.p);
    }
    if (mode) for (let k = 0; k < botCount(1); k++) addBot(mode, k);
    if (mode && !warmed) warmUp();
  };
  // 최대 체력이 바뀌면 그만큼만 더하고 뺀다(갈아입기로 체력을 채우지 못한다)
  const setGear = (g: { arms: Arm[]; defense: number; body: Body }) =>
    Object.assign(me, { ...g, hp: me.alive ? Math.max(1, me.hp + g.body.hp - me.body.hp) : me.hp, ammo: g.arms.map(magOf), reload: 0 });

  const float = (text: string, at: THREE.Vector3, cls: string, to?: string, sum = 0) => {
    const el = document.createElement('div');
    el.className = `dmg ${cls}`;
    el.textContent = text;
    tags.append(el);
    floats.push({ el, at: at.clone(), age: 0, to, sum });
  };
  const chest = (f: Fighter) => new THREE.Vector3(f.x, f.y + 1.2, f.z);
  const lookOf = (id: string) => bots.find((b) => b.f.id === id)?.look;
  const sparks = Array.from({ length: F.sparks }, (_, k) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex[k % 3], blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    m.visible = false;
    m.renderOrder = 3;
    scene.add(m);
    return { m, age: 1, size: 1 };
  });
  let nextSpark = 0;
  const flash = (at: THREE.Vector3, color: string, size: number, spin = 0) => {
    const sp = sparks[nextSpark++ % sparks.length];
    sp.m.position.copy(at).addScaledVector(here.subVectors(camera.position, at), Math.min(0.3, size * 0.6 / (at.distanceTo(camera.position) || 1))); // 조금 앞으로 꺼내 벽과 바위에 반쯤 잘리지 않게 한다
    sp.m.material.color.set(color).multiplyScalar(safe.flash ? 1.6 : 1); // 빛이라서 둘레로 번진다
    [sp.age, sp.size] = [0, safe.flash ? size * (0.85 + Math.random() * 0.3) : size * 0.3];
    sp.m.material.rotation = spin;
  };
  // 총알이 지나간 빛줄기: 한 번에 그리는 가는 막대들. 총구에서 닿은 곳까지 빠르게 날아간다
  const tracers = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 0.35, 1, 5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), X.tracers);
  const shots = Array.from({ length: X.tracers }, () => ({ from: new THREE.Vector3(), way: new THREE.Vector3(), long: 0, at: 1e9 }));
  // 벽과 땅에 남는 총알 자국
  const marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ map: holeTex, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), X.marks);
  const tint = new THREE.Color();
  for (let k = 0; k < X.tracers; k++) tracers.setColorAt(k, tint);
  let nextShot = 0, markNext = 0;
  marks.count = 0;
  for (const o of [tracers, marks]) (o.frustumCulled = false), scene.add(o);
  const mat = new THREE.Matrix4(), quat = new THREE.Quaternion(), roll = new THREE.Quaternion(), ahead = new THREE.Vector3(0, 0, 1), size = new THREE.Vector3(), here = new THREE.Vector3(), norm = new THREE.Vector3();
  // 닿은 벽 면의 방향
  const faceOf = (e: End) => {
    if (e.y < 0.02) return norm.set(0, 1, 0);
    let best = 0.06;
    norm.set(0, 0, 0);
    for (const b of w.blocks) {
      const [x, z] = [e.x - b.x, e.z - b.z];
      if (b.r !== undefined) {
        const d = Math.hypot(x, z);
        if (Math.abs(d - b.r) < best) (best = Math.abs(d - b.r)), norm.set(x / d, 0, z / d);
      } else {
        const [gx, gz] = [Math.abs(x) - b.w!, Math.abs(z) - b.d!];
        if (gz < 0.06 && Math.abs(gx) < best) (best = Math.abs(gx)), norm.set(Math.sign(x), 0, 0);
        if (gx < 0.06 && Math.abs(gz) < best) (best = Math.abs(gz)), norm.set(0, 0, Math.sign(z));
      }
    }
    return norm;
  };
  let myMuzzle = (_slot: number, out: THREE.Vector3) => out.set(me.x, me.y + 1.4, me.z);
  const shoot = (e: Event & { type: 'shoot' }) => {
    const f = w.fighters.find((x) => x.id === e.who)!, mine = e.who === 'me', far = mine ? 0 : Math.hypot(f.x - me.x, f.z - me.z), big = e.kind === 'shotgun' || e.kind === 'sniper';
    const from = new THREE.Vector3();
    if (mine) myMuzzle(f.slot, from); else lookOf(e.who)?.muzzle(f.slot, from);
    sound.gun(e.kind, far);
    flash(from, X.flash, (big ? 1.5 : 1) * (mine ? X.mine : X.others), Math.random() * 3);
    if (big && far < 30) puffs.burst({ at: from, count: 5, color: '#8f8a84', size: 0.09, speed: 0.4, up: 0.35, life: 0.7, gravity: -0.4, spread: 0.05 });
    const eye = eyeOf(me);
    for (const [k, end] of e.ends.entries()) {
      const slot = nextShot++ % shots.length, s = shots[slot], to = new THREE.Vector3(end.x, end.y, end.z);
      s.from.copy(from);
      tracers.setColorAt(slot, tint.set(mine ? X.color : X.foe)); // 누가 쏘는지 색으로 안다
      s.long = s.way.subVectors(to, from).length();
      s.way.divideScalar(s.long || 1);
      s.at = 0;
      // 옆을 스치는 총알은 소리로 알린다
      if (!mine && k === 0) {
        const along = here.set(eye.x, eye.y, eye.z).sub(from).dot(s.way);
        if (along > 0 && along < s.long && here.distanceTo(size.copy(s.way).multiplyScalar(along)) < 1.3) sound.whiz();
      }
      if (end.on !== 'wall' || Math.hypot(end.x - me.x, end.z - me.z) > 45) continue;
      const n = faceOf(end);
      puffs.burst({ at: to, count: big ? 4 : 7, color: '#b7a88f', size: 0.09, speed: 0.9, up: 1.1, life: 0.45, gravity: 3 });
      if (k < 3) flash(to, '#ffd9a0', 0.3);
      if (!n.lengthSq()) continue;
      marks.setMatrixAt(markNext++ % X.marks, mat.compose(to.addScaledVector(n, 0.006), quat.setFromUnitVectors(ahead, n).multiply(roll.setFromAxisAngle(ahead, Math.random() * 6.283)), size.set(0.7 + Math.random() * 0.7, 0.7 + Math.random() * 0.7, 1).multiplyScalar(X.mark)));
      marks.count = Math.min(markNext, X.marks);
      marks.instanceMatrix.needsUpdate = true;
    }
  };
  const drawShots = (dt: number) => {
    shots.forEach((s, k) => {
      s.at += dt * X.speed;
      const head = Math.min(s.long, s.at), tail = Math.max(0, Math.min(s.long, s.at - X.length)), len = head - tail;
      if (len > 0.01) mat.compose(here.copy(s.from).addScaledVector(s.way, (head + tail) / 2), quat.setFromUnitVectors(ahead, s.way), size.set(X.width, X.width, len));
      else mat.makeScale(0, 0, 0);
      tracers.setMatrixAt(k, mat);
    });
    tracers.instanceMatrix.needsUpdate = true;
    if (tracers.instanceColor) tracers.instanceColor.needsUpdate = true;
  };
  // 무기를 다루는 모습(1인칭 손과 3인칭 몸이 같이 쓴다)
  const slashed = new Map<string, number>(); // 칼을 휘두른 시각
  const duel = (f: Fighter): Duel => {
    const g = armOf(f).gun, cut = (w.time - (slashed.get(f.id) ?? -9)) / armOf(f).cooldown;
    return { slot: f.slot, ads: f.ads, reload: g && f.reload > 0 ? 1 - f.reload / g.reload : -1, swap: f.swap / armOf(f).swap, shot: f.rest, swing: !g && cut < 1 ? cut : -1, pitch: f.aim };
  };
  // 맞은 몸: 때린 쪽 반대로 휘청였다가 찌그러짐과 함께 돌아온다(겉모습만)
  const jolts = new Map<string, { k: number; dx: number; dz: number }>();
  const jolt = (id: string) => {
    const j = jolts.get(id);
    if (!j || j.k < 0.01) return { x: 0, z: 0, sy: 1, sxz: 1 };
    const k = j.k * j.k;
    return { x: j.dx * F.lurch * k, z: j.dz * F.lurch * k, sy: 1 - F.squash * k, sxz: 1 + F.squash * 0.6 * k };
  };

  const update = (dt: number, time: number) => {
    for (const b of bots) botThink(w, b.f, b.brain, dt);
    const loading = me.reload > 0;
    const events: Event[] = stepWorld(w, dt);
    if (loading && me.reload === 0 && me.swap <= 0) sound.loaded(); // 탄창이 다 들어갔다
    for (const e of events) {
      if (e.type === 'shoot') shoot(e);
      else if (e.type === 'swing' || e.type === 'swap' || e.type === 'reload') {
        const f = w.fighters.find((x) => x.id === e.who)!, far = Math.hypot(f.x - me.x, f.z - me.z);
        if (e.type === 'swing') slashed.set(e.who, w.time);
        if (far < X.near) sound[e.type === 'swing' ? 'knife' : e.type](far);
      } else if (e.type === 'roll') {
        const f = w.fighters.find((x) => x.id === e.who)!, far = Math.hypot(f.x - me.x, f.z - me.z);
        lookOf(e.who)?.play('roll');
        if (far < X.near) sound.roll(far);
      } else if (e.type === 'jump' && e.who === 'me') sound.jump();
      else if (e.type === 'land' && e.who === 'me') sound.land(Math.min(1, e.speed / 5));
      else if (e.type === 'heal') {
        const f = w.fighters.find((f) => f.id === e.who)!;
        puffs.burst({ at: chest(f), count: 16, color: '#8df07a', size: 0.07, speed: 0.7, up: 1.6, life: 0.7, gravity: -0.5 });
        if (e.who === 'me') float(`+${e.hp}`, chest(f).setY(f.y + 2.0), 'heal'), sound.heal();
      }
      else if (e.type === 'hit') {
        const to = w.fighters.find((f) => f.id === e.to)!, at = new THREE.Vector3(e.at.x, e.at.y, e.at.z);
        lookOf(e.to)?.play('hurt');
        const by = w.fighters.find((f) => f.id === e.from)!, d = Math.hypot(to.x - by.x, to.z - by.z) || 1;
        jolts.set(e.to, { k: 1, dx: (to.x - by.x) / d, dz: (to.z - by.z) / d });
        if (e.to !== 'me') puffs.burst({ at, count: e.head ? 14 : 8, color: X.blood, size: 0.07, speed: 1.3, up: 0.9, life: 0.35, gravity: 5 });
        if (e.to === 'me') sound.hit();
        else if (e.from === 'me') {
          sound.mark(e.head || e.back);
          bots.find((b) => b.f.id === e.to)!.hurtAt = w.time;
          // 이어 맞히면 숫자가 쌓이지 않게 하나로 더한다
          const last = floats.find((x) => x.to === e.to && x.age < F.sum), sum = e.dmg + (last?.sum ?? 0), crit = e.head || e.back || last?.el.classList.contains('head');
          if (last) (last.age = 9), last.el.remove();
          float(String(sum), at.setY(to.y + 1.5), crit ? 'head' : '', e.to, sum);
        }
      } else if (e.type === 'kill') {
        const to = w.fighters.find((f) => f.id === e.to)!;
        lookOf(e.to)?.play('die');
        if (e.to === 'me' || e.from === 'me' || Math.hypot(to.x - me.x, to.z - me.z) < 16) sound.die(Math.hypot(to.x - me.x, to.z - me.z));
        puffs.burst({ at: new THREE.Vector3(to.x, 0.2, to.z), count: 18, color: '#d8c6a0', size: 0.12, speed: 1.2, up: 1.0, life: 0.9, gravity: 2, spread: 0.6 });
        const b = bots.find((x) => x.f.id === e.to);
        if (b) b.wake = w.time + P.waits[0]; // 봇은 늘 10초. 사람처럼 점점 길어지면 섬에 한 명만 남아 심심하다
      }
    }
    // 봇 부활: 사람에게서 먼 곳에서
    for (const b of bots) if (!b.f.alive && w.time >= b.wake) {
      revive(b.f, far(b.f), w.time);
      b.brain = newBrain(w.time, b.brain.skill);
      b.look.play('stand');
    }
    // 꾸러미: 봇이 밟고 지나가면 봇이 줍는다. 60초가 지나면 사라지고, 마지막 10초는 깜빡인다
    const t = now();
    for (const x of drops) {
      for (const b of bots) if (b.f.alive && Math.hypot(b.f.x - x.d.x, b.f.z - x.d.z) < 0.8 && pickUp(x.d, b.f.id, t) && x.d.id.startsWith('me')) b.bag.push(x.d); // 내 짐은 들고 다니다 쓰러지면 돌려준다
      x.look.visible = alive(x.d, t) && (P.dropSeconds - (t - x.d.at) > 10 || Math.sin(time * 12) > 0);
      x.look.rotation.y = time * 0.8;
      x.look.children[1].scale.y = 1 + Math.sin(time * 3) * 0.08;
    }
    for (const x of drops.filter((x) => !alive(x.d, t))) discard(x.look);
    drops = drops.filter((x) => alive(x.d, t));
    // 모습 맞추기
    for (const b of bots) {
      const r = b.look.root, f = b.f;
      const j = jolt(f.id);
      r.position.set(f.x + j.x, f.y, f.z + j.z);
      r.scale.set(j.sxz, j.sy, j.sxz);
      r.rotation.y += Math.atan2(Math.sin(f.face - r.rotation.y), Math.cos(f.face - r.rotation.y)) * Math.min(1, 14 * dt);
      b.look.mirror(Math.max(Math.abs(f.x), Math.abs(f.z)) > places.arena.size / 2 - places.arena.shore);
      b.look.animate(dt, time, f.alive && Math.hypot(f.vx, f.vz) > 0.4 ? 1 : 0, false, false, duel(f), f.y > 0.02);
    }
    for (const j of jolts.values()) j.k *= Math.exp(-F.recover * dt);
    for (const sp of sparks) {
      sp.age += dt;
      const t = sp.age / F.spark;
      sp.m.visible = t < 1;
      if (t < 1) {
        sp.m.scale.setScalar(F.sparkSize * sp.size * (0.35 + t * 0.9));
        sp.m.material.opacity = 1 - t;
      }
    }
    for (const k of packs) {
      k.look.visible = w.time >= k.p.at;
      k.look.children[0].position.y = 0.12 + Math.sin(time * 2.4 + k.p.x) * 0.06;
      k.look.children[0].rotation.y = time * 0.9;
    }
    if (warm && warmed++) discard(warm), (warm = null);
    drawShots(dt);
    return events;
  };

  // 이름표와 피해 숫자: 카메라가 자리를 잡은 뒤에 불러야 움직일 때 한 장면 늦지 않는다
  const label = (dt: number, W: number, H: number) => {
    const v = new THREE.Vector3(), T = scene_.nameTag;
    for (const { f, tag, bar, hurtAt } of bots) {
      v.set(f.x, f.y + T.high, f.z).project(camera);
      const show = v.z < 1 && f.alive && Math.hypot(f.x - me.x, f.z - me.z) < 30 && sees(w, me, f); // 벽 뒤에 숨은 상대는 이름도 보이지 않는다
      tag.hidden = !show;
      if (!show) continue;
      const [x, y] = [((v.x + 1) / 2) * W, Math.max(T.top, ((1 - v.y) / 2) * H)]; // 붙어 싸울 때 내 체력 막대 뒤로 숨지 않게
      tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      tag.style.opacity = me.alive && Math.hypot(x - W / 2, y - 10 - H / 2) < T.clear ? String(T.faint) : ''; // 조준점 둘레는 비운다
      bar.parentElement!.hidden = me.alive && w.time - hurtAt > T.bar;
      bar.style.width = `${(f.hp / f.body.hp) * 100}%`;
    }
    // 피해 숫자는 위로 떠오르며 사라진다
    for (const f of floats) {
      f.age += dt;
      v.copy(f.at).setY(f.at.y + f.age * 0.5).project(camera);
      f.el.style.transform = `translate(${((v.x + 1) / 2) * W + (f.to ? T.aside : 0)}px, ${((1 - v.y) / 2) * H}px) translate(-50%, -50%) scale(${1 + Math.max(0, 0.25 - f.age) * 2})`;
      f.el.style.opacity = String(Math.min(1, (0.9 - f.age) * 3));
      if (f.age > 0.9) f.el.remove();
    }
    for (let k = floats.length - 1; k >= 0; k--) if (floats[k].age > 0.9) floats.splice(k, 1);
  };

  // 내가 쓰러지면 사망 대기 뒤에 적에게서 먼 곳에서 일어난다
  const down = (rec: Record) => (myRec.wake = w.time + deathWait(rec, now()));
  const rise = () => {
    if (me.alive || w.time < myRec.wake) return false;
    revive(me, far(me), w.time);
    return true;
  };
  const left = () => Math.max(0, Math.ceil(myRec.wake - w.time));
  const protectedFor = (f: Fighter) => Math.max(0, P.protectSeconds - (w.time - f.spawnedAt));
  const addDrop = (d: Drop) => {
    const look = sackModel(d.loot.money > 0);
    look.position.set(d.x, 0, d.z);
    scene.add(look);
    drops.push({ d, look });
  };
  const takeBag = (id: string) => bots.find((b) => b.f.id === id)?.bag.splice(0) ?? [];
  const dropNear = (r: number) => drops.find((x) => alive(x.d, now()) && Math.hypot(x.d.x - me.x, x.d.z - me.z) < r)?.d;
  return { me, w, jolt, duel, setMuzzle: (m: typeof myMuzzle) => (myMuzzle = m), bots: () => bots, addDrop, takeBag, dropNear, drops: () => drops.map((x) => x.d), setPlace, setGear, update, label, down, rise, left, protectedFor, fighter: (id: string) => w.fighters.find((f) => f.id === id) };
};
