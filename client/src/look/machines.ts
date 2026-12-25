import * as THREE from 'three';
import { seg } from './lite';
import { ball, C, cloth, cyl, rbox, strand, turned, type V3 } from './character';
import { join, solid, type Bit } from './common';

// 자동화 기계(명세 7단계): 타고 다니는 트랙터와 자동 수확기(풍차 달린 창고)
const red = C('#c8402f'), cream = C('#f1dfb8'), iron = C('#4c5359'), tyre = C('#2b2725'), brass = C('#d9a441'), wood = C('#9a6a3f');

// 바퀴: 굴림대가 보이게 홈을 두르고 가운데는 크림색 휠
const wheel = (r: number, w: number) => {
  const n = seg(18, 8), bits: Bit[] = [
    { g: new THREE.TorusGeometry(r - w * 0.42, w * 0.46, seg(12, 5), seg(30, 12)), c: tyre, s: [1, 1, 1.15] },
    { g: cyl(r * 0.6, r * 0.6, w * 0.5, 24), c: cream, r: [Math.PI / 2, 0, 0] },
    { g: cyl(r * 0.2, r * 0.17, w * 0.95, 14), c: brass, r: [Math.PI / 2, 0, 0] },
    ...Array.from({ length: n }, (_, i): Bit => {
      const a = (i / n) * Math.PI * 2;
      return { g: rbox(0.045, 0.05, w * 1.02, 0.012), c: tyre.clone().multiplyScalar(1.3), p: [Math.cos(a) * (r - 0.012), Math.sin(a) * (r - 0.012), 0], r: [0, 0, a + (i % 2 ? 0.35 : -0.35)] };
    }),
    ...[0, 1, 2, 3, 4].map((i): Bit => ({ g: ball(8), c: iron, s: 0.018, p: [Math.cos(i * 1.257) * r * 0.42, Math.sin(i * 1.257) * r * 0.42, w * 0.27] })),
  ];
  const o = solid(join(bits), cloth);
  o.rotation.y = Math.PI / 2; // 굴대가 좌우로 놓인다
  const g = new THREE.Group();
  g.add(o);
  return g;
};

// 앞(+z)을 보는 트랙터. 앉는 높이는 data/auto.json seat
export const tractorModel = () => {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(solid(join([
    // 엔진 덮개: 앞이 둥근 상자와 옆 숨구멍
    { g: rbox(0.5, 0.42, 0.95, 0.13), c: (_x, y) => red.clone().multiplyScalar(0.82 + 0.3 * THREE.MathUtils.smoothstep(y, 0.55, 1.0)), p: [0, 0.78, 0.45] },
    { g: rbox(0.36, 0.3, 0.05, 0.04), c: iron, p: [0, 0.77, 0.925] },
    ...[-0.1, -0.035, 0.035, 0.1].map((x): Bit => ({ g: rbox(0.022, 0.24, 0.02, 0.006), c: cream, p: [x, 0.77, 0.955] })),
    ...[-1, 1].flatMap((s): Bit[] => [
      ...[0, 1, 2].map((i): Bit => ({ g: rbox(0.014, 0.05, 0.16, 0.006), c: iron, p: [s * 0.248, 0.72 + i * 0.075, 0.42] })),
      { g: ball(16), c: '#fff1c4', s: [0.065, 0.065, 0.035], p: [s * 0.2, 0.9, 0.93] }, { g: new THREE.TorusGeometry(0.066, 0.014, seg(8, 4), seg(22)), c: brass, p: [s * 0.2, 0.9, 0.935] },
      // 뒷바퀴 흙받이
      { g: new THREE.TorusGeometry(0.5, 0.055, seg(8, 4), seg(24, 10), Math.PI * 0.8), c: red, s: [1, 1, 3], p: [s * 0.52, 0.46, -0.42], r: [0, Math.PI / 2, 0] },
      { g: rbox(0.05, 0.05, 1.1, 0.015), c: iron, p: [s * 0.17, 0.42, 0.5] },
    ]),
    { g: rbox(0.62, 0.1, 0.75, 0.04), c: iron, p: [0, 0.48, -0.2] },
    // 자리와 등받이
    { g: rbox(0.42, 0.09, 0.36, 0.04), c: '#7b4a2b', p: [0, 0.62, -0.38] }, { g: rbox(0.42, 0.34, 0.08, 0.04), c: '#7b4a2b', p: [0, 0.8, -0.57], r: [-0.16, 0, 0] },
    // 굴뚝과 운전대 기둥
    { g: cyl(0.035, 0.035, 0.46, 14), c: iron, p: [0.15, 1.17, 0.62] }, { g: cyl(0.055, 0.042, 0.07, 14), c: brass, p: [0.15, 1.4, 0.62] },
    { g: cyl(0.018, 0.02, 0.34, 10), c: iron, p: [0, 1.02, 0.07], r: [-0.6, 0, 0] },
    // 수확대를 받치는 팔
    ...[-1, 1].map((s): Bit => ({ g: strand([[s * 0.2, 0.46, 0.7], [s * 0.32, 0.4, 1.0], [s * 0.36, 0.3, 1.25]] as V3[], 0.035, 0.9, 0.8), c: iron })),
  ]), cloth));
  const steer = solid(join([{ g: new THREE.TorusGeometry(0.13, 0.017, seg(8, 4), seg(26)), c: tyre }, ...[0, 2.1, 4.2].map((a): Bit => ({ g: rbox(0.125, 0.02, 0.012, 0.004), c: iron, p: [Math.cos(a) * 0.062, Math.sin(a) * 0.062, 0], r: [0, 0, a] }))]), cloth);
  steer.position.set(0, 1.17, -0.03);
  steer.rotation.x = -0.6;
  body.add(steer);
  const big = [-1, 1].map((s) => { const w = wheel(0.46, 0.24); w.position.set(s * 0.5, 0.46, -0.42); root.add(w); return w; });
  const small = [-1, 1].map((s) => { const w = wheel(0.27, 0.16); w.position.set(s * 0.36, 0.27, 0.72); root.add(w); return w; });
  // 앞 수확대: 도는 갈퀴 통
  const head = new THREE.Group();
  head.position.set(0, 0.3, 1.38);
  root.add(head);
  head.add(solid(join([
    ...[-1, 1].map((s): Bit => ({ g: rbox(0.05, 0.42, 0.5, 0.05), c: cream, p: [s * 1.32, 0, 0] })),
    { g: rbox(2.64, 0.3, 0.05, 0.02), c: red, p: [0, 0.02, -0.24], r: [0.2, 0, 0] }, { g: rbox(2.64, 0.05, 0.34, 0.02), c: iron, p: [0, -0.2, -0.05] },
    ...Array.from({ length: 13 }, (_, i): Bit => ({ g: new THREE.ConeGeometry(0.035, 0.22, 6), c: '#aeb6bb', p: [-1.2 + i * 0.2, -0.2, 0.2], r: [Math.PI / 2, 0, 0] })),
  ]), cloth));
  const reel = solid(join([
    { g: cyl(0.03, 0.03, 2.6, 10), c: iron, r: [0, 0, Math.PI / 2] },
    ...Array.from({ length: 5 }, (_, k) => (k / 5) * Math.PI * 2).flatMap((a): Bit[] => [
      { g: rbox(2.56, 0.035, 0.06, 0.012), c: k5(a), p: [0, Math.sin(a) * 0.2, Math.cos(a) * 0.2], r: [-a, 0, 0] },
      ...[-1.1, 0, 1.1].map((x): Bit => ({ g: rbox(0.025, 0.02, 0.2, 0.006), c: iron, p: [x, Math.sin(a) * 0.1, Math.cos(a) * 0.1], r: [-a, 0, 0] })),
    ]),
  ]), cloth);
  head.add(reel);
  const pipe = new THREE.Vector3(0.15, 1.46, 0.62);
  // go: 1초에 간 거리(m), on: 타고 있는지
  const update = (dt: number, t: number, go: number, on: boolean) => {
    for (const w of big) w.rotation.x += (go / 0.46) * dt;
    for (const w of small) w.rotation.x += (go / 0.27) * dt;
    if (on) reel.rotation.x += (2.5 + go) * dt;
    body.position.y = on ? Math.sin(t * 38) * 0.004 : 0;
  };
  return { root, pipe, update };
};
const k5 = (a: number) => (Math.sin(a * 2.5) > 0 ? cream : red);

// 자동 수확기: 나무 창고에 풍차를 달았다. fill(0~1)만큼 앞의 긴 창에 곡식이 차오른다
export const barnModel = () => {
  const root = new THREE.Group();
  root.add(solid(join([
    { g: turned([[0.62, 0], [0.66, 0.1], [0.64, 1.0], [0.6, 1.5]], 0, Math.PI * 2, 28), c: (x, _y, z) => wood.clone().multiplyScalar(0.8 + 0.28 * Math.abs(Math.sin(Math.atan2(x, z) * 9))) },
    ...[0.22, 0.8, 1.36].map((y): Bit => ({ g: new THREE.TorusGeometry(0.655 - y * 0.03, 0.026, seg(8, 4), seg(34)), c: iron, p: [0, y, 0], r: [Math.PI / 2, 0, 0] })),
    { g: turned([[0.74, 1.46], [0.5, 1.8], [0.2, 2.05], [0.0, 2.12]], 0, Math.PI * 2, 28), c: (x, y, z) => red.clone().multiplyScalar(0.8 + 0.25 * Math.abs(Math.sin(Math.atan2(x, z) * 6)) + 0.1 * (y - 1.5)) },
    { g: new THREE.TorusGeometry(0.735, 0.03, seg(8, 4), seg(34)), c: cream, p: [0, 1.47, 0], r: [Math.PI / 2, 0, 0] },
    // 앞 창틀과 꺼내는 홈통
    { g: rbox(0.26, 0.92, 0.08, 0.03), c: cream, p: [0, 0.9, 0.63] }, { g: rbox(0.17, 0.82, 0.05, 0.02), c: '#2b211a', p: [0, 0.9, 0.665] },
    { g: rbox(0.3, 0.2, 0.36, 0.03), c: iron, p: [0, 0.3, 0.72], r: [0.45, 0, 0] },
    // 풍차 기둥
    { g: cyl(0.05, 0.07, 1.0, 12), c: wood, p: [0, 2.45, 0] }, { g: ball(14), c: brass, s: 0.09, p: [0, 2.95, 0.02] },
    { g: strand([[0, 2.95, -0.05], [0, 2.95, -0.4], [0, 2.98, -0.55]], 0.03, 0.8, 0.8), c: wood }, { g: rbox(0.02, 0.3, 0.32, 0.01), c: red, p: [0, 2.98, -0.66] },
    // 거두어 오는 두 팔
    ...[-1, 1].flatMap((s): Bit[] => [{ g: strand([[s * 0.58, 1.1, 0.1], [s * 0.95, 1.35, 0.3], [s * 1.05, 0.95, 0.65]], 0.05, 0.9, 0.7), c: iron }, { g: ball(12), c: brass, s: 0.075, p: [s * 0.95, 1.33, 0.3] }, { g: turned([[0.02, 0.1], [0.12, 0], [0.13, -0.12]], 0, Math.PI * 2, 16), c: iron, p: [s * 1.05, 0.9, 0.66] }]),
  ]), cloth));
  const fan = solid(join(Array.from({ length: 6 }, (_, i): Bit[] => {
    const a = (i / 6) * Math.PI * 2;
    return [{ g: rbox(0.17, 0.5, 0.014, 0.02), c: i % 2 ? cream : red, p: [-Math.sin(a) * 0.36, Math.cos(a) * 0.36, 0], r: [0.25, 0.3, a] }];
  }).flat().concat({ g: ball(12), c: brass, s: [0.07, 0.07, 0.05] })), cloth);
  fan.position.set(0, 2.95, 0.13);
  const grain = new THREE.Mesh(rbox(0.15, 0.8, 0.04, 0.015).translate(0, 0.4, 0), new THREE.MeshStandardMaterial({ color: '#f2b632', roughness: 0.7, emissive: '#7a4a00', emissiveIntensity: 0.5 }));
  grain.position.set(0, 0.5, 0.685);
  root.add(fan, grain);
  const update = (dt: number, fill: number) => {
    fan.rotation.z += dt * 1.6;
    grain.scale.y = Math.max(0.001, fill);
  };
  return { root, update };
};
