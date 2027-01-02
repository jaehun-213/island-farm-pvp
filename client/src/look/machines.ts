import * as THREE from 'three';
import { LITE, seg, std } from './lite';
import { ball, cloth, cyl, rbox, strand, turned, type V3 } from './character';
import { bevel, C, join, noise2, rng, solid, type Bit } from './common';
import { board, flame, footing, lantern } from './timber';

// 자동화 기계(명세 7단계): 타고 다니는 트랙터와 자동 수확기(풍차 달린 창고)
const red = C('#c8402f'), cream = C('#f1dfb8'), iron = C('#4c5359'), tyre = C('#2b2725'), brass = C('#d9a441'), wood = C('#9a6a3f');

// 바퀴: 굴림대가 보이게 홈을 두르고 가운데는 크림색 휠
const wheel = (r: number, w: number) => {
  const n = seg(18, 8), bits: Bit[] = [
    { g: new THREE.TorusGeometry(r - w * 0.42, w * 0.46, seg(12, 5), seg(30, 12)), c: tyre, of: 'cloth', s: [1, 1, 1.15] },
    { g: cyl(r * 0.6, r * 0.6, w * 0.5, 24), c: cream, of: 'gloss', r: [Math.PI / 2, 0, 0] },
    { g: cyl(r * 0.2, r * 0.17, w * 0.95, 14), c: brass, of: 'iron', r: [Math.PI / 2, 0, 0] },
    ...Array.from({ length: n }, (_, i): Bit => {
      const a = (i / n) * Math.PI * 2;
      return { g: rbox(0.045, 0.05, w * 1.02, 0.012), c: tyre.clone().multiplyScalar(1.3), of: 'cloth', p: [Math.cos(a) * (r - 0.012), Math.sin(a) * (r - 0.012), 0], r: [0, 0, a + (i % 2 ? 0.35 : -0.35)] };
    }),
    ...[0, 1, 2, 3, 4].map((i): Bit => ({ g: ball(8), c: iron, of: 'iron', s: 0.018, p: [Math.cos(i * 1.257) * r * 0.42, Math.sin(i * 1.257) * r * 0.42, w * 0.27] })),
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
    { g: rbox(0.36, 0.3, 0.05, 0.04), c: iron, of: 'iron', p: [0, 0.77, 0.925] },
    ...[-0.1, -0.035, 0.035, 0.1].map((x): Bit => ({ g: rbox(0.022, 0.24, 0.02, 0.006), c: cream, of: 'gloss', p: [x, 0.77, 0.955] })),
    ...[-1, 1].flatMap((s): Bit[] => [
      ...[0, 1, 2].map((i): Bit => ({ g: rbox(0.014, 0.05, 0.16, 0.006), c: iron, of: 'iron', p: [s * 0.248, 0.72 + i * 0.075, 0.42] })),
      { g: ball(16), c: '#fff1c4', s: [0.065, 0.065, 0.035], p: [s * 0.2, 0.9, 0.93] }, { g: new THREE.TorusGeometry(0.066, 0.014, seg(8, 4), seg(22)), c: brass, of: 'iron', p: [s * 0.2, 0.9, 0.935] },
      // 뒷바퀴 흙받이
      { g: new THREE.TorusGeometry(0.5, 0.055, seg(8, 4), seg(24, 10), Math.PI * 0.8), c: red, of: 'gloss', s: [1, 1, 3], p: [s * 0.52, 0.46, -0.42], r: [0, Math.PI / 2, 0] },
      { g: rbox(0.05, 0.05, 1.1, 0.015), c: iron, of: 'iron', p: [s * 0.17, 0.42, 0.5] },
    ]),
    { g: rbox(0.62, 0.1, 0.75, 0.04), c: iron, of: 'iron', p: [0, 0.48, -0.2] },
    // 자리와 등받이
    { g: rbox(0.42, 0.09, 0.36, 0.04), c: '#7b4a2b', p: [0, 0.62, -0.38] }, { g: rbox(0.42, 0.34, 0.08, 0.04), c: '#7b4a2b', p: [0, 0.8, -0.57], r: [-0.16, 0, 0] },
    // 굴뚝과 운전대 기둥
    { g: cyl(0.035, 0.035, 0.46, 14), c: iron, of: 'iron', p: [0.15, 1.17, 0.62] }, { g: cyl(0.055, 0.042, 0.07, 14), c: brass, of: 'iron', p: [0.15, 1.4, 0.62] },
    { g: cyl(0.018, 0.02, 0.34, 10), c: iron, of: 'iron', p: [0, 1.02, 0.07], r: [-0.6, 0, 0] },
    // 수확대를 받치는 팔
    ...[-1, 1].map((s): Bit => ({ g: strand([[s * 0.2, 0.46, 0.7], [s * 0.32, 0.4, 1.0], [s * 0.36, 0.3, 1.25]] as V3[], 0.035, 0.9, 0.8), c: iron })),
  ]), cloth));
  const steer = solid(join([{ g: new THREE.TorusGeometry(0.13, 0.017, seg(8, 4), seg(26)), c: tyre }, ...[0, 2.1, 4.2].map((a): Bit => ({ g: rbox(0.125, 0.02, 0.012, 0.004), c: iron, of: 'iron', p: [Math.cos(a) * 0.062, Math.sin(a) * 0.062, 0], r: [0, 0, a] }))]), cloth);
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
    ...[-1, 1].map((s): Bit => ({ g: rbox(0.05, 0.42, 0.5, 0.05), c: cream, of: 'gloss', p: [s * 1.32, 0, 0] })),
    { g: rbox(2.64, 0.3, 0.05, 0.02), c: red, of: 'gloss', p: [0, 0.02, -0.24], r: [0.2, 0, 0] }, { g: rbox(2.64, 0.05, 0.34, 0.02), c: iron, of: 'iron', p: [0, -0.2, -0.05] },
    ...Array.from({ length: 13 }, (_, i): Bit => ({ g: new THREE.ConeGeometry(0.035, 0.22, 6), c: '#aeb6bb', of: 'iron', p: [-1.2 + i * 0.2, -0.2, 0.2], r: [Math.PI / 2, 0, 0] })),
  ]), cloth));
  const reel = solid(join([
    { g: cyl(0.03, 0.03, 2.6, 10), c: iron, of: 'iron', r: [0, 0, Math.PI / 2] },
    ...Array.from({ length: 5 }, (_, k) => (k / 5) * Math.PI * 2).flatMap((a): Bit[] => [
      { g: rbox(2.56, 0.035, 0.06, 0.012), c: k5(a), of: 'gloss', p: [0, Math.sin(a) * 0.2, Math.cos(a) * 0.2], r: [-a, 0, 0] },
      ...[-1.1, 0, 1.1].map((x): Bit => ({ g: rbox(0.025, 0.02, 0.2, 0.006), c: iron, of: 'iron', p: [x, Math.sin(a) * 0.1, Math.cos(a) * 0.1], r: [-a, 0, 0] })),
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
  const r = rng(31), ring = (n: number, make: (a: number, i: number) => Bit[]) => Array.from({ length: n }, (_, i) => make((i / n) * Math.PI * 2, i)).flat();
  // 지붕널 한 줄: 아래 끝이 들쭉날쭉한 널을 비탈을 따라 겹친다
  const roof: [number, number][] = [[0.78, 1.44], [0.65, 1.63], [0.5, 1.8], [0.34, 1.95], [0.17, 2.06]];
  const shingles = roof.flatMap(([d, y], k): Bit[] => {
    const [d1, y1] = roof[k + 1] ?? [0, 2.13], run = Math.hypot(d - d1, y1 - y), slope = Math.atan2(y1 - y, d - d1), n = Math.max(7, Math.round((d * 6.283) / (LITE ? 0.3 : 0.135)));
    return ring(n, (a) => {
      const len = run * 1.45 + r() * 0.03, w = ((d * 6.283) / n) * 1.04, c = red.clone().lerp(C('#8f3a2a'), r() * 0.65).lerp(C('#d9785a'), r() * 0.3);
      // 널을 눕혀 비탈에 붙이고(위쪽 끝이 안으로) 둘레로 돌린다
      return [{ g: bevel(w, len, 0.022, 0.008).translate(0, len / 2 - 0.03 - r() * 0.025, 0.012).rotateZ((r() - 0.5) * 0.05).rotateX(slope - Math.PI / 2).translate(0, y, d).rotateY(a + (k % 2) * (3.14 / n)), c, of: 'painted' }];
    });
  });
  const staves = LITE ? 14 : 24;
  root.add(solid(join([
    { g: turned([[0.6, 0], [0.63, 0.1], [0.61, 1.0], [0.57, 1.5]], 0, Math.PI * 2, 28), c: '#1d130c' },
    { g: turned([[0.72, 1.45], [0.47, 1.78], [0.17, 2.03], [0.0, 2.1]], 0, Math.PI * 2, 24), c: '#3a1710' },
    // 통널: 폭과 길이와 빛깔이 저마다 다른 널을 세워 쇠 테로 조였다
    ...ring(staves, (a, i): Bit[] => {
      const w = ((0.65 * 6.283) / staves) * (1 - 0.05 - r() * 0.07), h = 1.5 + r() * 0.03;
      return [{ g: bevel(w, h, 0.05, 0.016).rotateZ((r() - 0.5) * 0.008).rotateX(-0.036).translate(0, h / 2 - 0.02, 0.63 + (r() - 0.5) * 0.016).rotateY(a), c: C('#bd8654').lerp(C('#8f6340'), r() * 0.8).lerp(C('#a89a86'), r() * 0.45).multiplyScalar(i % 9 === 4 ? 1.25 : 1), of: 'plank' }];
    }),
    ...[0.22, 0.8, 1.36].flatMap((y): Bit[] => [
      { g: new THREE.CylinderGeometry(0.702 - y * 0.036, 0.704 - y * 0.036, 0.05, seg(48, 20), 1, true), c: (x, _y, z) => C('#4c4a4a').lerp(C('#7d4a30'), 0.15 + 0.75 * noise2(Math.atan2(x, z) * 3 + y * 9, y * 7)), of: 'iron', p: [0, y, 0] },
      ...(LITE ? [] : ring(12, (a) => [{ g: ball(6), c: '#5b4338', of: 'iron', s: [0.013, 0.013, 0.008], p: [Math.sin(a) * (0.706 - y * 0.036), y, Math.cos(a) * (0.706 - y * 0.036)] }])),
    ]),
    ...shingles,
    ...ring(LITE ? 10 : 18, (a): Bit[] => { const w = (0.745 * 6.283) / (LITE ? 10 : 18); return [{ g: bevel(w * 0.985, 0.055, 0.03, 0.008).rotateZ((r() - 0.5) * 0.03).translate(0, 1.452, 0.735).rotateY(a), c: cream, of: 'painted' }]; }),
    ...footing(r, Array.from({ length: LITE ? 9 : 17 }, (_, i): [number, number, number] => { const a = (i / (LITE ? 9 : 17)) * 6.283 + r() * 0.15, d = 0.71 + r() * 0.05; return [Math.sin(a) * d, Math.cos(a) * d, 0.06 + r() * 0.06]; }), 6),
    // 앞 창틀과 꺼내는 홈통
    ...[-0.115, 0.115].map((x) => board(r, [0.055, 0.94, 0.07], [x, 0.9, 0.665], cream, 'painted', 0.3)), ...[0.455, 1.345].map((y) => board(r, [0.31, 0.06, 0.085], [0, y, 0.668], cream, 'painted', 0.3)), { g: rbox(0.19, 0.86, 0.05, 0.02), c: '#2b211a', p: [0, 0.9, 0.652] },
    { g: rbox(0.3, 0.2, 0.36, 0.03), c: iron, of: 'iron', p: [0, 0.3, 0.72], r: [0.45, 0, 0] },
    // 처마에 매단 등불: 밤에 밭과 널벽을 비춘다
    { g: strand([[0.42, 1.43, 0.6], [0.45, 1.44, 0.8], [0.45, 1.36, 0.86]], 0.012, 1, 0.8), c: '#3a2c24', of: 'iron' }, ...lantern(0.45, 1.16, 0.86),
    // 풍차 기둥
    { g: cyl(0.05, 0.07, 1.0, 12), c: wood.clone().multiplyScalar(0.8), of: 'plank', p: [0, 2.45, 0] }, { g: ball(14), c: brass, of: 'iron', s: 0.09, p: [0, 2.95, 0.02] },
    { g: strand([[0, 2.95, -0.05], [0, 2.95, -0.4], [0, 2.98, -0.55]], 0.03, 0.8, 0.8), c: wood }, ...[-0.1, 0, 0.1].map((y) => board(r, [0.018, 0.094, 0.32 - Math.abs(y) * 0.5], [0, 2.98 + y, -0.66], red, 'painted', 0.5)),
    // 거두어 오는 두 팔
    ...[-1, 1].flatMap((s): Bit[] => [{ g: strand([[s * 0.58, 1.1, 0.1], [s * 0.95, 1.35, 0.3], [s * 1.05, 0.95, 0.65]], 0.05, 0.9, 0.7), c: iron }, { g: ball(12), c: brass, of: 'iron', s: 0.075, p: [s * 0.95, 1.33, 0.3] }, { g: turned([[0.02, 0.1], [0.12, 0], [0.13, -0.12]], 0, Math.PI * 2, 16), c: iron, of: 'iron', p: [s * 1.05, 0.9, 0.66] }]),
  ]), cloth));
  // 날개: 살대에 가로대를 대고 천을 씌웠다. 천은 바람을 안고 부풀고 끝이 조금 해졌다
  const fan = solid(join(ring(6, (a, i): Bit[] => {
    const turn = (g: THREE.BufferGeometry) => g.rotateY(0.32).rotateZ(a), sail = new THREE.PlaneGeometry(0.155, 0.46, LITE ? 1 : 5, LITE ? 2 : 9), p = sail.attributes.position, tone = (i % 2 ? cream : red).clone().lerp(C('#8d8171'), 0.1 + r() * 0.12), fray = r() * 9;
    for (let k = 0; k < p.count; k++) { const u = p.getX(k) / 0.0775, v = p.getY(k) / 0.23; p.setXYZ(k, p.getX(k) + 0.012 + (u > 0.9 ? 0.012 * (noise2(v * 6 + fray, 1) - 0.5) : 0), p.getY(k) + 0.37 + (v > 0.95 ? 0.016 * (noise2(u * 3 + fray, 4) - 0.5) : 0), 0.008 + 0.03 * (1 - u * u) * (1 - v * v) + 0.006 * Math.cos(v * 12.5)); }
    sail.computeVertexNormals();
    return [
      { g: turn(sail), c: (x, y) => tone.clone().multiplyScalar(0.72 + 0.34 * Math.min(1, Math.hypot(x, y) / 0.5) - 0.12 * noise2(x * 30 + fray, y * 30)), of: 'cloth' },
      { g: turn(bevel(0.026, 0.62, 0.02, 0.006).translate(-0.062, 0.31, 0)), c: wood.clone().multiplyScalar(0.75), of: 'plank' },
      ...(LITE ? [] : [0.15, 0.26, 0.37, 0.48, 0.59].map((y): Bit => ({ g: turn(bevel(0.165, 0.014, 0.012, 0.004).translate(0.012, y, -0.004)), c: wood.clone().multiplyScalar(0.9), of: 'deck' }))),
    ];
  }).concat({ g: ball(12), c: brass, of: 'iron', s: [0.07, 0.07, 0.05] })), cloth);
  fan.position.set(0, 2.95, 0.13);
  const grain = new THREE.Mesh(rbox(0.15, 0.8, 0.04, 0.015).translate(0, 0.4, 0), new THREE.MeshStandardMaterial({ color: '#f2b632', roughness: 0.7, emissive: '#7a4a00', emissiveIntensity: 0.5 }));
  grain.position.set(0, 0.5, 0.685);
  root.add(fan, grain, flame(0.45, 1.16, 0.86));
  const update = (dt: number, fill: number) => {
    fan.rotation.z += dt * 1.6;
    grain.scale.y = Math.max(0.001, fill);
  };
  return { root, update };
};

// 등대: 층마다 크림색과 붉은색 띠가 하나씩 올라가고, 등불은 늘 맨 위에 있다. 다 쌓기 전에는 옆에 벽돌과 사다리가 있다
const TALL = 0.8, wide = (y: number) => 0.6 + 0.42 * (1 - y / 10) ** 1.25; // 층 높이(m), y층 높이에서의 반지름
const floorBits = (k: number): Bit[] => {
  const y = k * TALL, a = wide(k), b = wide(k + 1), body = k % 2 ? red : cream, turn = [0, 0.9, -0.7][k % 3], face = (a + b) / 2;
  const at = (r: number, h: number, side = 0): V3 => [Math.sin(turn) * r + Math.cos(turn) * side, y + h, Math.cos(turn) * r - Math.sin(turn) * side];
  return [
    { g: turned([[a, 0], [(a * 2 + b) / 3, TALL / 3], [(a + b * 2) / 3, TALL / 1.5], [b, TALL]], 0, Math.PI * 2, 32), p: [0, y, 0], c: (x, h, z) => {
      const course = Math.floor((h / TALL) * 6 + 0.01), brick = Math.sin(Math.floor((Math.atan2(x, z) / Math.PI + (course % 2) / 16) * 8) * 12.9 + course * 78.2 + k);
      return body.clone().multiplyScalar(0.86 + 0.07 * brick + 0.09 * (h / TALL)); // 벽돌마다 조금씩 다르고 층 아래쪽은 때가 탔다
    } },
    { g: new THREE.TorusGeometry(b + 0.012, 0.032, seg(8, 4), seg(36)), c: k % 2 ? cream : C('#8f3022'), p: [0, y + TALL, 0], r: [Math.PI / 2, 0, 0] },
    ...(k ? [
      { g: rbox(0.25, 0.4, 0.08, 0.03), c: wood, p: at(face - 0.005, 0.4), r: [0, turn, 0] }, { g: rbox(0.17, 0.31, 0.06, 0.02), c: C('#ffcf70', 1.7), p: at(face + 0.018, 0.4), r: [0, turn, 0] },
      { g: rbox(0.02, 0.31, 0.02, 0.004), c: wood, p: at(face + 0.05, 0.4), r: [0, turn, 0] }, { g: rbox(0.31, 0.045, 0.14, 0.015), c: '#d8c9a6', p: at(face + 0.02, 0.18), r: [0, turn, 0] },
    ] as Bit[] : [ // 1층은 문
      { g: rbox(0.56, 0.72, 0.1, 0.04), c: '#d8c9a6', p: [0, 0.36, a - 0.03] }, { g: rbox(0.42, 0.63, 0.08, 0.03), c: (x: number) => wood.clone().multiplyScalar(0.72 + 0.2 * Math.abs(Math.sin(x * 26))), p: [0, 0.32, a + 0.005] },
      { g: ball(10), c: brass, of: 'iron', s: 0.028, p: [0.13, 0.32, a + 0.06] }, ...[0.17, 0.48].map((h): Bit => ({ g: rbox(0.4, 0.035, 0.02, 0.006), c: iron, of: 'iron', p: [0, h, a + 0.05] })),
    ] as Bit[]),
  ];
};
const beamMat = new THREE.ShaderMaterial({
  uniforms: { uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `varying float vA; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0);
    float edge = clamp(abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))), 0.0, 1.0);
    vA = edge * edge * uv.y * uv.y; gl_Position = projectionMatrix * p; }`,
  fragmentShader: 'uniform float uA; varying float vA; void main(){ gl_FragColor = vec4(vec3(1.0, 0.8, 0.42) * vA * uA, 1.0); }',
});
export const towerModel = (top: number) => {
  const root = new THREE.Group();
  root.add(solid(join([
    { g: turned([[1.32, -0.7], [1.3, 0.08], [1.2, 0.15], [0, 0.16]], 0, Math.PI * 2, 32), c: '#7d766b', of: 'stone' },
    ...Array.from({ length: 21 }, (_, i): Bit => { // 바닥돌: 둘레에 열넷, 안쪽에 일곱
      const out = i < 14, a = out ? (i / 14) * 6.283 : ((i - 14) / 7) * 6.283 + 0.2, d = out ? 0.98 : 0.47;
      return { g: rbox(out ? 0.4 : 0.38, 0.07, out ? 0.42 : 0.5, 0.025), of: 'stone', c: C('#b0a696').multiplyScalar(0.8 + 0.28 * Math.abs(Math.sin(i * 5.1))), p: [Math.sin(a) * d, 0.145 + 0.008 * Math.sin(i * 3.3), Math.cos(a) * d], r: [0, a, 0] };
    }),
    ...[0, 1].map((i): Bit => ({ g: rbox(0.9 - i * 0.14, 0.12, 0.34, 0.03), c: '#aaa294', of: 'stone', p: [0, 0.02 + i * 0.08, 1.42 - i * 0.16] })),
  ]), cloth));
  // 쌓는 동안: 벽돌 더미, 사다리, 물통, 모래
  const work = solid(join([
    ...Array.from({ length: 22 }, (_, i): Bit => {
      const row = i < 10 ? 0 : i < 17 ? 1 : 2, n = i - [0, 10, 17][row];
      return { g: rbox(0.22, 0.1, 0.12, 0.012), c: C(i % 3 ? '#b8503a' : '#e6d5ae').multiplyScalar(0.85 + (i % 4) * 0.06), p: [1.5 + (n % 5) * 0.03 + row * 0.03 + Math.floor(n / 5) * 0.25, 0.1 + row * 0.105, 0.35 + (n % 5) * 0.135], r: [0, (i % 5) * 0.05 - 0.1, 0] };
    }),
    { g: turned([[0.0, 0.02], [0.15, 0.02], [0.18, 0.3], [0.155, 0.3], [0.14, 0.08]], 0, Math.PI * 2, 18), c: '#7a5230', p: [-1.45, 0, 0.75] }, { g: new THREE.TorusGeometry(0.175, 0.012, seg(6, 4), seg(20)), c: iron, of: 'iron', p: [-1.45, 0.22, 0.75], r: [Math.PI / 2, 0, 0] },
  ]), cloth);
  root.add(work);
  const ladder = solid(join([
    ...[-0.17, 0.17].map((s): Bit => ({ g: cyl(0.024, 0.028, 1.9, 8), c: wood, p: [s, 0.95, 0] })),
    ...Array.from({ length: 6 }, (_, i): Bit => ({ g: cyl(0.018, 0.018, 0.34, 8), c: wood, p: [0, 0.26 + i * 0.27, 0], r: [0, 0, Math.PI / 2] })),
  ]), cloth);
  root.add(ladder);
  const floors = Array.from({ length: top }, (_, k) => floorBits(k)), starts = floors.reduce((s, f) => [...s, s[s.length - 1] + join(f).index!.count], [0]);
  const all = join(floors.flat()), next = new THREE.BufferGeometry();
  next.setIndex(all.index);
  for (const [name, a] of Object.entries(all.attributes)) next.setAttribute(name, a);
  const done = solid(all, cloth), rising = solid(next, cloth); // 다 쌓은 층들과 지금 올라오는 층
  done.position.y = 0.15;
  root.add(done, rising);
  // 등불 방: 난간 두른 마루, 유리벽, 붉은 지붕
  const head = new THREE.Group(), lamp = new THREE.Group();
  head.add(solid(join([
    { g: turned([[0.55, -0.12], [0.84, 0.04], [0.86, 0.1], [0, 0.11]], 0, Math.PI * 2, 30), c: '#d8c9a6' },
    ...[0.24, 0.38].map((y): Bit => ({ g: new THREE.TorusGeometry(0.81, 0.014, seg(6, 4), seg(34)), c: iron, of: 'iron', p: [0, y, 0], r: [Math.PI / 2, 0, 0] })),
    ...Array.from({ length: 14 }, (_, i): Bit => ({ g: cyl(0.012, 0.012, 0.3, 6), c: iron, of: 'iron', p: [Math.cos(i * 0.4488) * 0.81, 0.24, Math.sin(i * 0.4488) * 0.81] })),
    ...Array.from({ length: 8 }, (_, i): Bit => ({ g: rbox(0.035, 0.7, 0.035, 0.008), c: iron, of: 'iron', p: [Math.cos(i * 0.7854) * 0.47, 0.45, Math.sin(i * 0.7854) * 0.47], r: [0, -i * 0.7854, 0] })),
    { g: turned([[0.5, 0.1], [0.5, 0.2], [0.44, 0.21]], 0, Math.PI * 2, 26), c: red }, { g: cyl(0.12, 0.17, 0.2, 14), c: brass, of: 'iron', p: [0, 0.2, 0] },
    { g: turned([[0.4, 0.8], [0.62, 0.79], [0.56, 0.9], [0.36, 1.08], [0.12, 1.2], [0, 1.22]], 0, Math.PI * 2, 28), c: (x, y, z) => red.clone().multiplyScalar(0.8 + 0.2 * Math.abs(Math.sin(Math.atan2(x, z) * 4)) + 0.2 * (y - 0.9)) },
    { g: ball(14), c: brass, of: 'iron', s: 0.075, p: [0, 1.28, 0] }, { g: cyl(0.01, 0.014, 0.4, 6), c: iron, of: 'iron', p: [0, 1.5, 0] },
  ]), cloth));
  const pane = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.6, seg(24), 1, true).translate(0, 0.5, 0), std({ color: '#ffe9b8', emissive: '#ffb648', emissiveIntensity: 0.55, transparent: true, opacity: 0.5, roughness: 0.1, depthWrite: false }));
  const bulb = new THREE.Mesh(ball(16), std({ color: '#fff3cf', emissive: '#ffcf6a', emissiveIntensity: 5 }));
  bulb.scale.setScalar(0.15);
  const L = 24, beam = new THREE.CylinderGeometry(0.16, 2.3, L, 24, 6, true).translate(0, -L / 2, 0).rotateX(-Math.PI / 2 + 0.03);
  lamp.position.y = 0.5;
  lamp.add(bulb, ...[0, Math.PI].map((a) => { const b = new THREE.Mesh(beam, beamMat); b.rotation.y = a; return b; }));
  head.add(pane, lamp);
  root.add(head);
  // 카메라를 가리는지는 단순한 원기둥 하나로 본다(벽돌까지 재면 느리고, 도는 빛줄기에 걸리면 등대가 깜박인다)
  root.traverse((o) => (o.raycast = () => {}));
  const block = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.02, 1, 12).translate(0, 0.5, 0));
  block.visible = false;
  root.add(block);
  let shown = -1;
  // floors: 쌓은 층, seconds: 한 층이 올라오는 시간. 올라온 순간 참을 돌려준다
  const update = (dt: number, now: number, seconds: number) => {
    const was = shown;
    shown = shown < 0 || shown > now ? now : Math.min(now, Math.max(now - 1, shown) + dt / seconds);
    const whole = Math.floor(shown), part = shown - whole, up = 1 - (1 - part) ** 3;
    all.setDrawRange(0, starts[whole]);
    done.visible = whole > 0;
    if ((rising.visible = part > 0)) {
      next.setDrawRange(starts[whole], starts[whole + 1] - starts[whole]);
      rising.scale.set(1, up, 1);
      rising.position.y = 0.15 + whole * TALL * (1 - up);
    }
    work.visible = ladder.visible = now < top;
    ladder.position.set(-0.95, whole ? 0 : 0.21, whole ? 1.3 : 0.1); // 벽이 서기 전에는 기댈 곳이 없으니 터 위에 눕혀 둔다
    ladder.rotation.set(whole ? -0.3 : Math.PI / 2, 0, whole ? 0 : -1.35);
    head.visible = shown > 0;
    head.position.y = 0.15 + (whole + up) * TALL;
    head.scale.setScalar(Math.max(1, (wide(shown) + 0.12) / 0.84)); // 난간 마루가 늘 벽보다 넓게
    block.scale.y = 0.2 + (shown > 0 ? shown * TALL + 1.2 : 0);
    lamp.rotation.y += dt * 0.5;
    beamMat.uniforms.uA.value = 0.12 + (0.5 * shown) / top;
    return shown === now && was < now && was >= 0;
  };
  return { root, update, height: () => head.position.y };
};
