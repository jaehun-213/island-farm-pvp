import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import C from '../../data/combat.json';
import P from '../../data/pvp.json';
import items from '../../data/items.json';
import places from '../../data/places.json';
import scene_ from '../../data/scene.json';
import ko from '../../lang/ko.json';
import { type Event, type Fighter, type Pack, type Weapon, type World, newFighter, revive, stepWorld } from '../../shared/combat';
import { type Brain, botThink, newBrain } from '../../shared/bot';
import { type Record, botCount, deathWait } from '../../shared/pvp';
import { tierOf } from '../../shared/items';
import { type Drop, alive, pickUp } from '../../shared/drop';
import look_ from '../../data/look.json';
import { std, withDetail } from './look/lite';
import { discard, join, solid } from './look/common';
import { type Act, type Armor, createPlayer } from './look/character';
import type { createPuffs, createSound } from './look/fx';

type Mode = 'easy' | 'normal' | 'hard';
type Bot = { f: Fighter; brain: Brain; look: ReturnType<typeof createPlayer>; tag: HTMLElement; bar: HTMLElement; wake: number; bag: Drop[] };
const now = () => Date.now() / 1000;
const F = scene_.feel;
// 몇 번째 베기인지에 따라 몸짓이 다르다
export const swingAct = (step: number): Act => (['swing', 'swing2', 'heavy'] as const)[step] ?? 'swing';

// 맞은 자리의 번쩍임: 별 모양 빛을 몇 개 만들어 두고 돌려 쓴다
const sparkTex = (() => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [64, 64];
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,236,170,.9)');
  r.addColorStop(1, 'rgba(255,170,60,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = 'rgba(255,250,220,.9)';
  for (const [w, h] of [[64, 5], [5, 64]]) g.fillRect(32 - w / 2, 32 - h / 2, w, h);
  return new THREE.CanvasTexture(c);
})();

// 화살 하나: 나무 화살대, 쇠 촉, 깃털
const arrowModel = () => solid(join([
  { g: new THREE.CylinderGeometry(0.008, 0.008, 0.62, 6), c: '#a87a48', r: [Math.PI / 2, 0, 0] },
  { g: new THREE.ConeGeometry(0.022, 0.07, 8), c: '#c9d0d6', p: [0, 0, 0.34], r: [Math.PI / 2, 0, 0] },
  ...[0, Math.PI / 2].map((a) => ({ g: new THREE.PlaneGeometry(0.05, 0.12), c: '#fff4e0', p: [0, 0, -0.26] as [number, number, number], r: [Math.PI / 2, 0, a] as [number, number, number] })),
]), std({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));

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
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.26, 3.2, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd76a', alphaMap: fadeUp, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.position.y = 1.6;
  g.add(beam);
  g.traverse((o) => (o.castShadow = o !== beam));
  return g;
};

// 야자열매: 쪼갠 열매와 초록 빛 고리(밟으면 체력이 찬다)
const packModel = () => {
  const g = new THREE.Group();
  const half = new THREE.SphereGeometry(0.2, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2);
  g.add(solid(join([
    { g: half, c: '#6b4426', p: [0, 0.2, 0], r: [Math.PI, 0, 0] },
    { g: new THREE.TorusGeometry(0.17, 0.03, 8, 22), c: '#fffaf0', p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0] },
    { g: new THREE.CylinderGeometry(0.15, 0.13, 0.03, 20), c: '#e9f7f4', p: [0, 0.18, 0] },
    { g: half, c: '#7a4f2c', p: [0.3, 0.1, 0.06], r: [0.5, 0, -1.2] },
    { g: new THREE.CylinderGeometry(0.012, 0.012, 0.3, 8), c: '#ff8a5a', p: [0.05, 0.33, 0], r: [0, 0, -0.3] },
  ]), std({ vertexColors: true, roughness: 0.7 })));
  // 바닥 고리와 빛기둥은 한 덩어리로 그린다(고리는 더 밝게)
  const ring = new THREE.RingGeometry(0.55, 0.66, 40).rotateX(-Math.PI / 2).translate(0, 0.04, 0), beam = new THREE.CylinderGeometry(0.5, 0.6, 1.6, 24, 1, true).translate(0, 0.8, 0);
  ring.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ring.attributes.uv.count * 2).fill(0.02), 2));
  for (const [geo, k] of [[ring, 1], [beam, 0.4]] as const) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(k), 3));
  g.add(new THREE.Mesh(mergeGeometries([ring, beam]), new THREE.MeshBasicMaterial({ color: '#8df07a', vertexColors: true, alphaMap: fadeUp, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
  return g;
};

// PvP 한 판(봇, 화살, 이름표, 피해 숫자). 내 캐릭터의 움직임도 여기서 같은 규칙으로 계산한다
export const createFight = (scene: THREE.Scene, camera: THREE.Camera, puffs: ReturnType<typeof createPuffs>, sound: ReturnType<typeof createSound>) => {
  const me = newFighter('me', '', { attack: items.fist, defense: 0, weapon: 'none' }, { x: 0, z: 0 }, 0);
  const w: World = { fighters: [me], arrows: [], blocks: [], limit: 2, time: 0, peace: true, rand: Math.random };
  const myRec = { wake: 0 };
  let bots: Bot[] = [], spawns: { x: number; z: number }[] = [], packs: { p: Pack; look: THREE.Object3D }[] = [];
  const tags = document.getElementById('tags')!;
  const arrows: THREE.Object3D[] = [];
  const floats: { el: HTMLElement; at: THREE.Vector3; age: number }[] = [];
  let drops: { d: Drop; look: THREE.Object3D }[] = [];

  // 봇 장비: 이지는 맨손~1등급, 노멀 1~2등급, 하드 2~3등급
  const gearOf = (tier: number, weapon: Weapon) => ({ attack: tier ? tierOf(tier as 1).attack : items.fist, defense: tier ? tierOf(tier as 1).defense : 0, weapon, armor: tier, tier });
  const far = (from: Fighter) => {
    const foes = w.fighters.filter((f) => f.alive && f !== from);
    return [...spawns].sort((a, b) => Math.min(...foes.map((f) => Math.hypot(f.x - b.x, f.z - b.z))) - Math.min(...foes.map((f) => Math.hypot(f.x - a.x, f.z - a.z))))[0] ?? { x: 0, z: 0 };
  };
  const addBot = (mode: Mode, k: number) => {
    const [lo, hi] = P.bots.tier[mode], tier = lo + Math.floor(Math.random() * (hi - lo + 1));
    const weapon: Weapon = tier ? (Math.random() < 0.5 ? 'sword' : 'bow') : 'none';
    const taken = new Set(bots.map((b) => b.f.name));
    const name = P.bots.names.filter((x) => !taken.has(x))[Math.floor(Math.random() * (P.bots.names.length - taken.size))];
    const color = P.bots.colors[k % P.bots.colors.length];
    const f = newFighter(`bot${k}`, name, gearOf(tier, weapon), spawns[(k * 2 + 1) % spawns.length], w.time, true, color);
    const look = withDetail(look_.botDetail, () => createPlayer(scene, { color, armor: tier as Armor, weapon, weaponTier: tier as Armor }));
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.hidden = true; // 일지가 먼저 펼쳐지면 자리를 잡기 전이라 구석에 보인다
    tag.innerHTML = '<p><b></b><i></i></p><span><em></em></span>';
    tag.querySelector('b')!.textContent = name;
    (tag.querySelector('b') as HTMLElement).style.color = color;
    tag.querySelector('i')!.textContent = ko.bot;
    tags.append(tag);
    w.fighters.push(f);
    bots.push({ f, brain: newBrain(w.time, mode), look, tag, bar: tag.querySelector('em')!, wake: 0, bag: [] });
  };

  const clear = () => {
    for (const b of bots) b.look.dispose(), b.tag.remove();
    bots = [];
    w.fighters = [me];
    w.arrows = [];
    for (const f of floats) f.el.remove();
    floats.length = 0;
    jolts.clear();
    for (const d of drops) discard(d.look);
    drops = [];
    for (const k of packs) discard(k.look);
    packs = [];
    w.packs = [];
  };

  // 화살·불꽃·꾸러미를 처음 그릴 때는 그래픽 준비로 화면이 순간 끊긴다. 결투장에 닿아 화면이 어두운 동안 땅속에서 한 번 그려 둔다
  let warm: THREE.Group | null = null, warmed = 0;
  const warmUp = () => {
    warm = new THREE.Group().add(arrowModel(), sackModel(true), new THREE.Sprite(sparks[0].m.material));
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
  const setGear = (g: { attack: number; defense: number; weapon: string; armor: number }) =>
    Object.assign(me, { attack: g.attack, defense: g.defense, weapon: g.weapon as Weapon, armor: g.armor });

  const float = (text: string, at: THREE.Vector3, cls: string) => {
    const el = document.createElement('div');
    el.className = `dmg ${cls}`;
    el.textContent = text;
    tags.append(el);
    floats.push({ el, at: at.clone(), age: 0 });
  };
  const chest = (f: Fighter) => new THREE.Vector3(f.x, f.y + 1.2, f.z);
  const lookOf = (id: string) => bots.find((b) => b.f.id === id)?.look;
  const sparks = Array.from({ length: F.sparks }, () => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    m.visible = false;
    m.renderOrder = 3;
    scene.add(m);
    return { m, age: 1, size: 1 };
  });
  let nextSpark = 0;
  const flash = (at: THREE.Vector3, color: string, size: number) => {
    const sp = sparks[nextSpark++ % sparks.length];
    sp.m.position.copy(at);
    sp.m.material.color.set(color);
    [sp.age, sp.size] = [0, size];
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
    for (const b of bots) botThink(w, b.f, b.brain);
    const events: Event[] = stepWorld(w, dt);
    for (const e of events) {
      if (e.type === 'swing' || e.type === 'shoot') {
        lookOf(e.who)?.play(e.type === 'swing' ? swingAct(e.step) : 'shoot');
        const by = w.fighters.find((f) => f.id === e.who)!, near = e.who === 'me' || Math.hypot(by.x - me.x, by.z - me.z) < 14;
        if (near) sound[e.type]();
        // 큰 베기는 칼끝이 붉게 번쩍이고 소리가 나서 보고 막거나 피할 수 있다
        if (near && e.type === 'swing' && e.step === 2) {
          flash(new THREE.Vector3(by.x, by.y + 2.05, by.z), e.who === 'me' ? '#ffd76a' : '#ff4a36', 1.2);
          if (e.who !== 'me') sound.warn();
        }
      } else if (e.type === 'roll' || e.type === 'guard') lookOf(e.who)?.play(e.type);
      else if (e.type === 'dodge') {
        const f = w.fighters.find((f) => f.id === e.who)!;
        if (e.who === 'me') float(ko.dodged, chest(f).setY(f.y + 2.1), 'word'), sound.dodge();
        flash(chest(f), '#9ff0ff', 1);
      } else if (e.type === 'parry') {
        const [to, by] = [e.to, e.from].map((id) => w.fighters.find((f) => f.id === id)!);
        if (Math.hypot(to.x - by.x, to.z - by.z) < 4) lookOf(e.from)?.play('daze');
        const at = chest(to).lerp(chest(by), Math.min(0.4, 0.6 / Math.max(0.6, Math.hypot(to.x - by.x, to.z - by.z))));
        flash(at, '#fff3c0', 2);
        puffs.burst({ at, count: 26, color: '#ffe9a0', size: 0.05, speed: 3.4, up: 1.6, life: 0.4, gravity: 7 });
        if (Math.hypot(to.x - me.x, to.z - me.z) < 16) sound.parry();
        if (e.to === 'me' || e.from === 'me') float(e.to === 'me' ? ko.parried : ko.blocked, chest(to).setY(to.y + 2.1), e.to === 'me' ? 'word' : 'ouch');
      } else if (e.type === 'heal') {
        const f = w.fighters.find((f) => f.id === e.who)!;
        puffs.burst({ at: chest(f), count: 16, color: '#8df07a', size: 0.07, speed: 0.7, up: 1.6, life: 0.7, gravity: -0.5 });
        if (e.who === 'me') float(`+${e.hp}`, chest(f).setY(f.y + 2.0), 'heal'), sound.heal();
      }
      else if (e.type === 'thud') {
        if (Math.hypot(e.x - me.x, e.z - me.z) < 12) sound.thud();
        puffs.burst({ at: new THREE.Vector3(e.x, e.y, e.z), count: 6, color: '#c9b48a', size: 0.06, speed: 0.6, up: 0.8, life: 0.4, gravity: 4 });
      } else if (e.type === 'hit') {
        const to = w.fighters.find((f) => f.id === e.to)!;
        lookOf(e.to)?.play('hurt');
        const by = w.fighters.find((f) => f.id === e.from)!, d = Math.hypot(to.x - by.x, to.z - by.z) || 1;
        jolts.set(e.to, { k: 1, dx: (to.x - by.x) / d, dz: (to.z - by.z) / d });
        if (e.dmg > 0 && Math.hypot(to.x - me.x, to.z - me.z) < 20) {
          flash(chest(to).add(new THREE.Vector3(-(to.x - by.x) / d, e.head ? 0.35 : 0, -(to.z - by.z) / d).multiplyScalar(0.25)), e.crit || e.head ? '#ffc23c' : '#ffffff', e.crit || e.head || e.heavy ? 1.6 : 1);
        }
        if (e.dmg > 0) puffs.burst({ at: chest(to), count: 18, color: '#ffe0a0', size: 0.06, speed: 2.2, up: 1.2, life: 0.35, gravity: 6 });
        if (e.to === 'me' || e.from === 'me') {
          sound.hit(e.to === 'me');
          if (e.from === 'me' && (e.crit || e.head)) sound.crit();
          float(`${e.head ? `${ko.headHit} ` : e.crit ? `${ko.critHit} ` : ''}${e.dmg}`, chest(to).setY(to.y + 1.9), e.to === 'me' ? 'ouch' : e.head ? 'head' : e.crit ? 'crit' : '');
        }
      } else if (e.type === 'kill') {
        const to = w.fighters.find((f) => f.id === e.to)!;
        lookOf(e.to)?.play('die');
        if (e.to === 'me' || e.from === 'me' || Math.hypot(to.x - me.x, to.z - me.z) < 16) sound.die();
        puffs.burst({ at: new THREE.Vector3(to.x, 0.2, to.z), count: 30, color: '#d8c6a0', size: 0.12, speed: 1.2, up: 1.0, life: 0.9, gravity: 2, spread: 0.6 });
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
    const v = new THREE.Vector3();
    const [W, H] = [document.body.clientWidth, document.body.clientHeight];
    for (const b of bots) {
      const r = b.look.root, f = b.f;
      const j = jolt(f.id);
      r.position.set(f.x + j.x, f.y, f.z + j.z);
      r.scale.set(j.sxz, j.sy, j.sxz);
      r.rotation.y += Math.atan2(Math.sin(f.face - r.rotation.y), Math.cos(f.face - r.rotation.y)) * Math.min(1, 14 * dt);
      b.look.mirror(Math.max(Math.abs(f.x), Math.abs(f.z)) > places.arena.size / 2 - places.arena.shore);
      b.look.animate(dt, time, f.alive && Math.hypot(f.vx, f.vz) > 0.4 ? 1 : 0, false, false, f.draw > 0);
      // 머리 위 이름표: 이름, 봇 표시, 체력 막대
      v.set(f.x, f.y + 2.0, f.z).project(camera);
      const show = v.z < 1 && Math.hypot(f.x - me.x, f.z - me.z) < 30;
      b.tag.hidden = !show;
      if (show) {
        b.tag.style.transform = `translate(${((v.x + 1) / 2) * W}px, ${Math.max(scene_.nameTag.top, ((1 - v.y) / 2) * H)}px) translate(-50%, -100%)`; // 붙어 싸울 때 내 체력 막대 뒤로 숨지 않게
        b.bar.style.width = `${(f.hp / items.hp) * 100}%`;
        b.tag.classList.toggle('dead', !f.alive);
      }
    }
    for (const j of jolts.values()) j.k *= Math.exp(-F.recover * dt);
    for (const sp of sparks) {
      sp.age += dt;
      const t = sp.age / F.spark;
      sp.m.visible = t < 1;
      if (t < 1) {
        sp.m.scale.setScalar(F.sparkSize * sp.size * (0.35 + t * 0.9));
        sp.m.material.opacity = 1 - t;
        sp.m.material.rotation = t * 0.6;
      }
    }
    for (const k of packs) {
      k.look.visible = w.time >= k.p.at;
      k.look.children[0].position.y = 0.12 + Math.sin(time * 2.4 + k.p.x) * 0.06;
      k.look.children[0].rotation.y = time * 0.9;
    }
    if (warm && warmed++) discard(warm), (warm = null);
    // 화살
    while (arrows.length < w.arrows.length) { const a = arrowModel(); a.castShadow = true; scene.add(a); arrows.push(a); }
    arrows.forEach((m, k) => {
      const a = w.arrows[k];
      m.visible = !!a;
      if (!a) return;
      m.position.set(a.x, a.y, a.z);
      if (!a.stuck) m.lookAt(a.x + a.vx, a.y + a.vy, a.z + a.vz);
    });
    // 피해 숫자는 위로 떠오르며 사라진다
    for (const f of floats) {
      f.age += dt;
      v.copy(f.at).setY(f.at.y + f.age * 0.5).project(camera);
      f.el.style.transform = `translate(${((v.x + 1) / 2) * W}px, ${((1 - v.y) / 2) * H}px) translate(-50%, -50%) scale(${1 + Math.max(0, 0.25 - f.age) * 2})`;
      f.el.style.opacity = String(Math.min(1, (0.9 - f.age) * 3));
      if (f.age > 0.9) f.el.remove();
    }
    for (let k = floats.length - 1; k >= 0; k--) if (floats[k].age > 0.9) floats.splice(k, 1);
    return events;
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
  return { me, w, jolt, bots: () => bots, addDrop, takeBag, dropNear, drops: () => drops.map((x) => x.d), setPlace, setGear, update, down, rise, left, protectedFor, fighter: (id: string) => w.fighters.find((f) => f.id === id), radius: C.radius };
};
