import * as THREE from 'three';
import cfg from '../../../data/scene.json';
import palette from '../../../data/palette.json';
import { fishTable } from '../../../shared/fish';
import { fishModel } from './character';
import { type Bit, C, discard, join, paint, plopAt, solid } from './common';
import type { createPuffs } from './fx';
import { seg } from './lite';

// 섬마다 물가를 돌아다니는 작은 동물. 다가가면 달아난다. 앞은 +z
const K = cfg.critters;
type Kind = 'crab' | 'fox' | 'newt' | 'penguin' | 'turtle';
const ball = (n = 12) => new THREE.SphereGeometry(1, seg(n), Math.round(seg(n) * 0.7));
const cone = (r: number, h: number) => new THREE.ConeGeometry(r, h, seg(8));
// 뿌리가 둥글고 끝이 뾰족한, 옆으로 휜 뿔(집게 손가락과 다리)
const horn = (r: number, h: number, bend: number) => {
  const g = new THREE.LatheGeometry([[0, 0], [0.75, 0.04], [1, 0.16], [0.9, 0.42], [0.58, 0.72], [0.22, 0.93], [0, 1]].map(([a, b]) => new THREE.Vector2(a * r, b * h)), seg(12)), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + bend * (p.getY(i) / h) ** 2);
  g.computeVertexNormals();
  return g;
};
const shellOf = () => { // 등딱지: 앞이 넓고 가장자리에 잔톱니
  const g = new THREE.SphereGeometry(1, seg(44), seg(20)), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), rim = 1 - Math.abs(p.getY(i)); p.setXYZ(i, p.getX(i) * (1 + 0.16 * p.getZ(i) + 0.035 * rim * Math.cos(a * 18)), p.getY(i) * (p.getY(i) > 0 ? 1 : 0.7), p.getZ(i) * (1 + 0.035 * rim * Math.cos(a * 18))); }
  g.computeVertexNormals();
  return g;
};
const both = (make: (s: number) => Bit): Bit[] => [make(-1), make(1)];
const eyes = (x: number, y: number, z: number, r: number) => both((s) => ({ g: ball(8), c: palette.eye, p: [x * s, y, z], s: r }));

const bits: Record<Kind, () => Bit[]> = {
  crab: () => [
    { g: shellOf(), of: 'gloss', c: (x, y, z) => C('#f3a071').lerp(C('#dd4a28'), THREE.MathUtils.smoothstep(y, 0.07, 0.11)).lerp(C('#8f2414'), 0.55 * THREE.MathUtils.smoothstep(y, 0.12, 0.17) * (0.5 + 0.5 * Math.sin(x * 62) * Math.sin(z * 70 + 1))), p: [0, 0.1, 0], s: [0.14, 0.072, 0.1] },
    ...[-1, 0, 1].flatMap((k) => both((s) => ({ g: ball(7), c: '#f08a5c', p: [(0.035 + 0.032 * (k + 1)) * s, 0.168 - 0.012 * (k + 1) ** 2, 0.02 - k * 0.02], s: 0.008 }))), // 돌기
    ...both((s) => ({ g: new THREE.CylinderGeometry(0.008, 0.01, 0.07, 8), c: '#e2532f', p: [0.045 * s, 0.18, 0.07] })),
    ...eyes(0.045, 0.22, 0.075, 0.02),
    // 집게: 몸 앞으로 뻗은 팔 끝에 치켜든 도톰한 손과, 서로 마주 휜 두 손가락. 끝은 짙다
    ...both((s) => ({ g: horn(0.026, 0.12, 0.02 * s), c: '#c93f22', p: [0.1 * s, 0.1, 0.055], r: [1.0, 0, -0.95 * s] })),
    ...both((s) => ({ g: ball(20), of: 'gloss', c: (_x, y) => C('#f0a27c').lerp(C('#d8482a'), THREE.MathUtils.smoothstep(y, 0.12, 0.16)), p: [0.195 * s, 0.158, 0.125], r: [0, 0, -0.3 * s], s: [0.04, 0.052, 0.03] })),
    ...both((s) => ({ g: horn(0.03, 0.115, -0.034 * s), of: 'gloss', c: (_x, y) => C('#e2532f').lerp(C('#4a1a14'), THREE.MathUtils.smoothstep(y, 0.25, 0.29)), p: [0.212 * s, 0.178, 0.125], r: [0, 0, -0.28 * s], s: [1, 1, 0.8] })),
    ...both((s) => ({ g: horn(0.02, 0.085, 0.026 * s), of: 'gloss', c: (_x, y) => C('#e2532f').lerp(C('#4a1a14'), THREE.MathUtils.smoothstep(y, 0.235, 0.265)), p: [0.172 * s, 0.185, 0.128], r: [0, 0, 0.16 * s], s: [1, 1, 0.8] })),
    // 다리: 위로 꺾여 나갔다가 땅을 짚는다
    ...[-1, 0, 1].flatMap((k) => both((s) => ({ g: horn(0.016, 0.115, 0), c: '#c93f22', p: [0.115 * s, 0.09, k * 0.05 - 0.02], r: [0, 0, 1.15 * -s] }))),
    ...[-1, 0, 1].flatMap((k) => both((s) => ({ g: horn(0.014, 0.15, 0.012 * s), c: (_x, y) => C('#4a1a14').lerp(C('#c2401f'), THREE.MathUtils.smoothstep(y, 0.0, 0.05)), p: [0.212 * s, 0.136, k * 0.065 - 0.02], r: [0, 0, 2.75 * -s] }))),
  ],
  fox: () => [
    { g: ball(16), c: '#e8c48c', p: [0, 0.19, -0.02], s: [0.085, 0.085, 0.16] },
    { g: ball(16), c: '#efcf9c', p: [0, 0.31, 0.15], s: [0.085, 0.075, 0.08] },
    { g: cone(0.04, 0.09), c: '#fbeed3', p: [0, 0.29, 0.245], r: [Math.PI / 2, 0, 0] },
    { g: ball(6), c: palette.eye, p: [0, 0.293, 0.29], s: 0.014 },
    ...eyes(0.045, 0.325, 0.215, 0.015),
    ...both((s) => ({ g: cone(0.05, 0.17), c: '#d9ad72', p: [0.07 * s, 0.44, 0.13], r: [0, 0, -0.35 * s], s: [1, 1, 0.45] })),
    ...both((s) => ({ g: cone(0.032, 0.13), c: '#f2b9a0', p: [0.069 * s, 0.43, 0.147], r: [0, 0, -0.35 * s], s: [1, 1, 0.4] })),
    ...[-1, 1].flatMap((z) => both((s) => ({ g: new THREE.CylinderGeometry(0.02, 0.016, 0.14, 6), c: '#d9ad72', p: [0.045 * s, 0.07, z * 0.09] }))),
    { g: ball(12), c: '#e8c48c', p: [0, 0.23, -0.25], r: [0.5, 0, 0], s: [0.05, 0.05, 0.13] },
    { g: ball(8), c: '#6b4a30', p: [0, 0.29, -0.36], s: [0.032, 0.032, 0.045] },
  ],
  newt: () => [
    { g: ball(30), c: (_x, _y, z) => C(Math.sin(z * 50) > 0.45 ? '#ff8a24' : '#2b2422'), p: [0, 0.07, 0], s: [0.075, 0.055, 0.2] },
    { g: ball(12), c: '#2b2422', p: [0, 0.085, 0.24], s: [0.065, 0.045, 0.075] },
    ...both((s) => ({ g: ball(8), c: '#ffb347', p: [0.04 * s, 0.115, 0.26], s: 0.018 })),
    { g: cone(0.05, 0.34), c: '#3a2b24', p: [0, 0.055, -0.33], r: [-Math.PI / 2, 0, 0] },
    ...[-1, 1].flatMap((z) => both((s) => ({ g: ball(8), c: '#ff8a24', p: [0.1 * s, 0.03, z * 0.1], r: [0, 0.6 * s, 0], s: [0.05, 0.02, 0.022] }))),
  ],
  penguin: () => [
    { g: ball(26), c: (_x, y, z) => C('#262c3a').lerp(C('#f7f8fa'), THREE.MathUtils.smoothstep(z, 0.035, 0.065) * (1 - THREE.MathUtils.smoothstep(y, 0.42, 0.47))), p: [0, 0.27, 0], s: [0.14, 0.23, 0.13] },
    { g: ball(16), c: '#262c3a', p: [0, 0.53, 0.01], s: 0.095 },
    ...both((s) => ({ g: ball(10), c: '#f7f8fa', p: [0.038 * s, 0.525, 0.052], s: [0.045, 0.05, 0.05] })),
    ...eyes(0.043, 0.54, 0.099, 0.013),
    { g: cone(0.024, 0.08), c: palette.orange, p: [0, 0.51, 0.13], r: [Math.PI / 2, 0, 0] },
    ...both((s) => ({ g: ball(10), c: '#262c3a', p: [0.145 * s, 0.29, 0], r: [0, 0, 0.28 * s], s: [0.022, 0.13, 0.055] })),
    ...both((s) => ({ g: ball(8), c: palette.orange, p: [0.055 * s, 0.02, 0.05], s: [0.045, 0.018, 0.075] })),
  ],
  turtle: () => [
    { g: ball(28), c: (x, y, z) => C('#2f5a52').lerp(C('#8fb08a'), THREE.MathUtils.smoothstep(Math.sin(x * 42) * Math.sin(z * 36), 0.1, 0.5)).lerp(C('#d8cfa4'), y < 0.075 ? 1 : 0), p: [0, 0.08, 0], s: [0.17, 0.1, 0.21] },
    { g: ball(14), c: '#6f9a78', p: [0, 0.11, 0.26], s: [0.055, 0.05, 0.075] },
    ...eyes(0.038, 0.13, 0.295, 0.013),
    ...both((s) => ({ g: ball(10), c: '#5f8a6c', p: [0.2 * s, 0.045, 0.12], r: [0, -0.7 * s, 0.12 * s], s: [0.13, 0.018, 0.05] })),
    ...both((s) => ({ g: ball(8), c: '#5f8a6c', p: [0.13 * s, 0.04, -0.18], r: [0, 0.6 * s, 0], s: [0.07, 0.016, 0.04] })),
  ],
};
// 걸음새: 게는 옆으로, 펭귄은 뒤뚱뒤뚱, 여우는 폴짝, 도롱뇽은 꿈틀, 거북은 영차영차
const gait: Record<Kind, (o: THREE.Object3D, step: number) => void> = {
  crab: (o, s) => { o.rotation.y += Math.PI / 2; o.position.y += Math.abs(Math.sin(s * 14)) * 0.02; },
  fox: (o, s) => { o.position.y += Math.abs(Math.sin(s * 5)) * 0.07; o.rotation.x = Math.sin(s * 10) * 0.12; },
  newt: (o, s) => { o.rotation.y += Math.sin(s * 9) * 0.22; },
  penguin: (o, s) => { o.rotation.z = Math.sin(s * 11) * 0.17; },
  turtle: (o, s) => { o.rotation.x = Math.sin(s * 8) * 0.07; o.rotation.z = Math.sin(s * 4) * 0.05; },
};

export const createCritters = (scene: THREE.Scene) => {
  const skin = paint({ roughness: 0.7 }), made: Partial<Record<Kind, THREE.BufferGeometry>> = {};
  let all: { o: THREE.Mesh; to: THREE.Vector3; rest: number; walked: number; face: number; run: boolean }[] = [], kind: Kind | undefined;
  let ground: (x: number, z: number) => number | null = () => null; // 동물이 설 수 있는 곳의 높이, 아니면 null
  const any = (a: number, b: number) => a + Math.random() * (b - a);
  // 둘레에서 갈 만한 곳. far를 주면 그곳에서 가장 먼 곳을 고른다
  const spot = (x: number, z: number, reach: number, far?: THREE.Vector3, self?: object) => {
    const list = Array.from({ length: 24 }, () => {
      const a = any(0, 7), r = any(reach * 0.3, reach), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, y = ground(px, pz);
      return y === null || all.some((o) => o !== self && Math.hypot(o.to.x - px, o.to.z - pz) < K.apart) ? [] : [new THREE.Vector3(px, y, pz)]; // 서로 겹쳐 서지 않는다
    }).flat();
    return far ? list.sort((a, b) => b.distanceTo(far) - a.distanceTo(far))[0] : list[0];
  };
  const show = (place: string, size: number, where: typeof ground) => {
    for (const a of all) a.o.removeFromParent();
    [all, ground, kind] = [[], where, (K.kinds as Record<string, Kind>)[place]];
    if (!kind) return;
    for (let i = 0; i < 40 && all.length < K.count; i++) { // 물가는 좁아서 여러 번 찾는다
      const at = spot(0, 0, size);
      if (!at) continue;
      const o = solid(made[kind] ??= join(bits[kind]()), skin);
      o.position.copy(at);
      o.scale.setScalar(K.size);
      o.name = 'moving';
      scene.add(o);
      all.push({ o, to: at, rest: any(0, K.rest[1]), walked: 0, face: any(0, 7), run: false });
    }
  };
  // 카메라에 다가와도 비킨다. 낚시할 때 카메라 앞을 막지 않는다
  const update = (dt: number, me: THREE.Vector3, eye: THREE.Vector3) => {
    for (const a of all) {
      const p = a.o.position, foe = [me, eye].find((q) => Math.hypot(q.x - p.x, q.z - p.z) < K.see), near = !!foe;
      let [dx, dz] = [a.to.x - p.x, a.to.z - p.z], left = Math.hypot(dx, dz);
      if (near && !a.run || left < 0.05 && (a.rest -= dt) <= 0) {
        a.run = near;
        a.to = spot(p.x, p.z, near ? K.stray * 1.6 : K.stray, foe, a) ?? a.to;
        a.rest = any(K.rest[0], K.rest[1]);
        [dx, dz] = [a.to.x - p.x, a.to.z - p.z], left = Math.hypot(dx, dz);
      }
      const go = Math.min(left, (a.run ? K.run : K.walk) * dt);
      if (left > 0.05) p.x += (dx / left) * go, p.z += (dz / left) * go, a.walked += go, a.face = Math.atan2(dx, dz);
      else a.run = false;
      p.y = ground(p.x, p.z) ?? p.y;
      const turn = a.face - a.o.userData.face || 0;
      a.o.userData.face = (a.o.userData.face ?? a.face) + Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 9);
      a.o.rotation.set(0, a.o.userData.face, 0);
      gait[kind!](a.o, a.walked);
    }
  };
  return { show, update };
};

// 가끔 앞바다에서 그곳 물고기가 물 위로 뛰어오른다. 보고 있는 쪽의 물에서만, 옆모습이 보이게 가로질러 뛴다
export const createLeaper = (scene: THREE.Scene, puffs: ReturnType<typeof createPuffs>, plop: (far: number) => void) => {
  const L = cfg.leap, any = ([a, b]: number[]) => a + Math.random() * (b - a), from = new THREE.Vector3(), way = new THREE.Vector3(), view = new THREE.Vector3();
  let fish: THREE.Object3D | null = null, t = 0, wait = any(L.wait), level = 0; // level: 뛰어오른 자리의 물 높이
  const splash = (y: number) => puffs.burst({ at: fish!.position.clone().setY(y), count: 26, color: '#dff4ff', size: 0.09, speed: 0.9, up: 2.1, life: 0.7, gravity: 7, spread: 0.2 });
  return (dt: number, calm: boolean, land: string, me: THREE.Vector3, camera: THREE.Camera, height: (x: number, z: number) => number, sea: (x: number, z: number) => number) => {
    if (fish && (t += dt / L.seconds) < 1) {
      fish.position.copy(from).addScaledVector(way, t * L.span).setY(level - 0.2 + 4 * L.high * t * (1 - t));
      return void fish.rotation.set(0, Math.atan2(-way.z, way.x), Math.atan2(4 * L.high * (1 - 2 * t), L.span));
    }
    if (fish) splash((level = sea(fish.position.x, fish.position.z))), plopAt(fish.position, 1), plop(fish.position.distanceTo(me)), discard(fish), (fish = null);
    if (!calm || (wait -= dt) > 0) return;
    wait = any(L.wait);
    camera.getWorldDirection(view);
    const a = Math.atan2(view.x, view.z) + any([-L.side, L.side]), [s, c] = [Math.sin(a), Math.cos(a)];
    let r = 1;
    while (height(me.x + s * r, me.z + c * r) > cfg.waterLevel - L.deep) if ((r += 0.5) > L.far) return; // 그쪽은 땅이거나 너무 멀다
    r += any(L.out);
    from.set(me.x + s * r, 0, me.z + c * r);
    way.set(c, 0, -s).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
    from.addScaledVector(way, -L.span / 2);
    const table = fishTable(land);
    fish = fishModel(table[Math.floor(Math.random() * 4)].id);
    fish.scale.setScalar(L.size);
    fish.position.copy(from);
    t = 0;
    fish.name = 'moving';
    scene.add(fish);
    splash((level = sea(from.x, from.z)));
  };
};
