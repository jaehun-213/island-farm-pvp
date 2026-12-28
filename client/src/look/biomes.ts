import * as THREE from 'three';
import { LITE, seg, std } from './lite';
import type { Decor, Kit } from './land';
import { putDock } from './places';
import cfg from '../../../data/scene.json';
import places from '../../../data/places.json';
import type { Dock } from '../../../shared/place';
import { deadTree, brazierModel } from './lobby';
import { fbm, join, paint, rng, shared, solid, type Bit } from './common';
import type { LandId } from '../../../shared/lands';
import { duneShrubs, bonesModel, mesas, packIce, stackModel, wildLand } from './wilds';

// 다른 땅(사막·화산섬·남극·폭풍섬)의 소품과 밭 섬 공용 배. 모두 걷는 땅 바깥이라 게임 규칙에는 영향이 없다
const C = (c: THREE.ColorRepresentation, k = 1) => new THREE.Color(c).multiplyScalar(k);
const main = paint({ side: THREE.DoubleSide });
const cache = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => Bit[]) => {
  if (!cache.has(key)) cache.set(key, join(make()));
  return cache.get(key)!;
};
const cyl = (a: number, b: number, h: number, s = 10) => new THREE.CylinderGeometry(a, b, h, seg(s));

// 같은 소품을 땅 색에 맞게 물들인다(바위 → 사암·현무암, 덤불 → 마른 덤불)
const tints = new Map<string, THREE.Material>();
const tint = (o: THREE.Object3D, color: string) => {
  const m = o as THREE.Mesh;
  const base = m.material as THREE.MeshStandardMaterial;
  const key = base.uuid + color;
  if (!tints.has(key)) {
    const t = base.clone();
    t.color = new THREE.Color(color);
    t.onBeforeCompile = base.onBeforeCompile;
    t.customProgramCacheKey = base.customProgramCacheKey;
    tints.set(key, t);
  }
  m.material = tints.get(key)!;
  return o;
};

// 돛대와 돛: 탐험선(오른쪽 배)을 왼쪽 나룻배와 다르게 보이게 한다
export const mastModel = () => solid(once('mast', () => {
  const sail = new THREE.PlaneGeometry(0.9, 1.25, 6, 10);
  const p = sail.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / 1.25 + 0.5, s = p.getX(i) / 0.9 + 0.5;
    p.setXYZ(i, s * 0.9 * (1 - t * 0.85), p.getY(i), Math.sin(s * Math.PI) * 0.16 * (1 - t * 0.5));
  }
  sail.computeVertexNormals();
  return [
    { g: cyl(0.025, 0.035, 2.0, 8), c: '#6f4a2c', p: [0.05, 1.25, 0] },
    { g: sail, flat: true, c: (_x, y) => (Math.floor((y - 0.675) * 4) % 2 ? C('#fff3dc') : C('#e7563f')), p: [0.08, 1.3, 0], sway: (_x, y) => 0.02 * Math.max(0, y - 0.6) },
    { g: new THREE.PlaneGeometry(0.34, 0.18), c: '#ffd76a', p: [0.22, 2.22, 0], sway: 0.05 },
  ];
}), main);

// 밭 섬의 배 두 척: 왼쪽 나룻배(로비로), 오른쪽 탐험선(다른 땅으로). 배는 늘 물 위에 떠 있고, 모래에서 짧은 부두로 건너간다
export const farmBoats = (k: Kit, docks: Dock[], names: string[]) => docks.map((d, i) => {
  let shore = k.h;
  while (k.shape.height(d.ox * shore, d.z) > k.level - places.farmDock.deep) shore += 0.1; // 배가 뜰 만큼 깊은 곳까지
  const start = k.h + places.farmDock.gap;
  const boat = putDock(k, d, start, names[i], shore - start + 1.6, places.farmDock.width);
  if (i) boat.add(mastModel());
  return boat;
});

// 개간 중 밭을 덮은 것: 사막은 마른 흙, 화산섬은 아직 빛나는 용암(식어 가며 어두워진다), 남극은 얼음, 폭풍섬은 고인 빗물
// 갈라진 땅 그림: 화산섬은 검은 겉껍질 사이 틈이 빛나고, 사막은 마른 흙이 갈라져 있다
const crackTex = (ground: string, crack: string, glow: number) => {
  const N = 128, K = 3, r = rng(9), pts = Array.from({ length: K * K }, () => [r(), r()]);
  const data = new Uint8Array(N * N * 4), [lo, hi] = [C(ground), C(crack)];
  // 용암은 자리마다 식은 정도가 다르다
  const heat = (x: number, y: number) => 0.5 + 0.5 * Math.sin((x / N) * Math.PI * 2) * Math.cos((y / N) * Math.PI * 2);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // 가장 가까운 두 점까지의 거리가 비슷한 곳이 틈이다(마른 진흙처럼 모난 판). 이어 붙여도 맞물린다
    const [u, v] = [(x / N) * K + Math.sin(y * 0.2) * 0.05, (y / N) * K + Math.sin(x * 0.2) * 0.05];
    let [d1, d2] = [9, 9];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [cx, cy] = [Math.floor(u) + i, Math.floor(v) + j], q = pts[((cy + K) % K) * K + ((cx + K) % K)];
      const d = Math.hypot(cx + q[0] - u, cy + q[1] - v);
      if (d < d1) [d1, d2] = [d, d1]; else if (d < d2) d2 = d;
    }
    const gap = d2 - d1, k = Math.max(1 - THREE.MathUtils.smoothstep(gap, 0.03, 0.09), glow * Math.exp(-gap * 9)) * (glow ? 0.35 + 0.65 * heat(x, y) : 1);
    const c = lo.clone().multiplyScalar(0.9 + 0.2 * r()).lerp(hi, k).convertLinearToSRGB();
    data.set([c.r * 255, c.g * 255, c.b * 255, 255].map((n) => Math.min(255, n)), (y * N + x) * 4);
  }
  const t = new THREE.DataTexture(data, N, N);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};
export const coverMaterial = (id: LandId) => {
  if (id === 'volcano') {
    const t = crackTex('#16100e', '#ff7a2a', 0.2);
    return Object.assign(std({ color: '#ffffff', map: t, roughness: 0.9, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 2.2 }), { userData: { fade: 2.2 } });
  }
  if (id === 'polar') return std({ color: '#d6f1ff', roughness: 0.08, transparent: true, opacity: 0.88 });
  if (id === 'storm') return std({ color: '#24313c', roughness: 0.04, metalness: 0.25, transparent: true, opacity: 0.86 });
  return std({ color: '#ffffff', map: crackTex('#cfa774', '#6e4a2a', 0), roughness: 1 }); // 갈라진 마른 흙
};

// 선인장(사와로): 세로 홈이 팬 몸통과 위로 꺾인 팔
const cactusModel = (seed: number) => solid(once(`cactus${seed}`, () => {
  const r = rng(seed);
  const bits: Bit[] = [];
  const ribbed = (rad: number, len: number) => {
    const g = new THREE.CapsuleGeometry(rad, len, 4, seg(30));
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.16 * Math.pow(Math.abs(Math.cos(a * 5)), 2);
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const green = (_x: number, y: number) => C('#4a6b3c').lerp(C('#8fa766'), 0.35 + 0.3 * fbm(y * 2.5, 2, 3)).lerp(C('#a8905e'), 1 - THREE.MathUtils.smoothstep(y, 0.05, 0.5)).multiplyScalar(0.85 + 0.2 * fbm(y * 9, 5, 2)); // 밑동은 말라 갈색
  // 세로 골마다 돋은 가시
  const spines = (rad: number, len: number, x: number, y0: number) => {
    if (!LITE) for (let j = 0; j < 10; j++) for (let k = 0; k < len / 0.16; k++) {
      const a = ((j + 0.5) / 10) * Math.PI * 2;
      bits.push({ g: new THREE.ConeGeometry(0.007, 0.07, 3), c: '#f1e6c4', p: [x + Math.cos(a) * rad, y0 + k * 0.16, Math.sin(a) * rad], r: [Math.sin(a) * 1.4, 0, -Math.cos(a) * 1.4] });
    }
  };
  const H = 1.6 + r() * 0.9;
  spines(0.2, H, 0, 0.2);
  bits.push({ g: ribbed(0.2, H), c: green, p: [0, H / 2 + 0.1, 0] });
  for (const s of [-1, 1]) {
    if (r() < 0.25) continue;
    const y = H * (0.35 + r() * 0.3), up = 0.4 + r() * 0.5;
    bits.push({ g: ribbed(0.12, 0.3), c: green, p: [s * 0.3, y, 0], r: [0, 0, Math.PI / 2] });
    bits.push({ g: ribbed(0.12, up), c: green, p: [s * 0.46, y + up / 2 + 0.05, 0] });
  }
  return bits;
}), main);

// 천막: 줄무늬 천을 기둥에 씌운 사막 쉼터(카메라가 피해 가는 물체)
const tentModel = () => {
  const g = new THREE.Group();
  const cloth = new THREE.ConeGeometry(1.6, 1.7, 16, 4, true);
  const p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i);
    const sag = 1 - 0.08 * Math.pow(Math.abs(Math.sin(a * 4)), 2) * (0.85 - y / 1.7);
    p.setXYZ(i, p.getX(i) * sag, y, p.getZ(i) * sag);
  }
  cloth.computeVertexNormals();
  g.add(solid(join([
    { g: cloth, flat: true, c: (x, _y, z) => (Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 4)) % 2 ? C('#e8d2a6') : C('#c0503a')), p: [0, 0.95, 0] },
    { g: cyl(0.04, 0.05, 2.1, 6), c: '#6f4a2c', p: [0, 1.05, 0] },
    { g: new THREE.CircleGeometry(0.5, seg(10), -0.6, 1.2).rotateY(Math.PI / 2), c: '#3a2a20', p: [1.3, 0.25, 0], r: [0, 0, 0.5] },
    ...[0, 1, 2, 3].map((i): Bit => ({ g: cyl(0.02, 0.02, 0.9, 5), c: '#8a6a4a', p: [Math.cos(i * 1.57 + 0.78) * 1.8, 0.3, Math.sin(i * 1.57 + 0.78) * 1.8], r: [Math.sin(i * 1.57 + 0.78) * 0.9, 0, -Math.cos(i * 1.57 + 0.78) * 0.9] })),
  ]), main));
  return g;
};

// 우물: 돌 테두리와 나무 지붕, 도르래와 두레박
const wellModel = () => solid(once('well', () => {
  const r = rng(12);
  const bits: Bit[] = [];
  for (let i = 0; i < 14; i++) for (let row = 0; row < 3; row++) {
    const a = (i + row * 0.5) / 14 * Math.PI * 2;
    bits.push({ g: new THREE.IcosahedronGeometry(1, LITE ? 0 : 1), c: C('#b9a07a').lerp(C('#7d6a52'), r()), s: [0.2, 0.14, 0.17], p: [Math.cos(a) * 0.62, 0.12 + row * 0.22, Math.sin(a) * 0.62], r: [r(), -a, r()] });
  }
  bits.push({ g: new THREE.CircleGeometry(0.5, seg(14)).rotateX(-Math.PI / 2), c: '#1d2a30', p: [0, 0.45, 0] });
  for (const s of [-1, 1]) bits.push({ g: cyl(0.05, 0.06, 1.7, 6), c: '#6f4a2c', p: [s * 0.7, 0.95, 0] });
  bits.push({ g: cyl(0.04, 0.04, 1.5, 6), c: '#8a6038', p: [0, 1.5, 0], r: [0, 0, Math.PI / 2] });
  for (const s of [-1, 1]) bits.push({ g: new THREE.BoxGeometry(1.8, 0.05, 0.75), c: '#9a6a3a', p: [0, 1.9, s * 0.3], r: [s * 0.55, 0, 0] });
  bits.push({ g: cyl(0.008, 0.008, 0.8, 4), c: '#d8c39a', p: [0, 1.1, 0] });
  bits.push({ g: cyl(0.11, 0.09, 0.18, 10), c: '#7a5232', p: [0, 0.68, 0] });
  return bits;
}), main);

// 개간할 자리(밭 오른쪽 위 구석). 0: 시작 전, 1: 일하는 중, 2: 끝남(우물·물길·모닥불·피뢰침)
const digModel = (id: LandId, step: 0 | 1) => solid(once(`dig${id}${step}`, () => {
  const r = rng(7), [mound, pit] = { desert: ['#d8a765', '#6b4524'], volcano: ['#4a3b36', '#ff6a1c'], polar: ['#eef7ff', '#8fc6e4'], storm: ['#4c4a45', '#1c262e'] }[id as 'desert'];
  const bits: Bit[] = [{ g: new THREE.CircleGeometry(step ? 0.62 : 0.42, seg(18)).rotateX(-Math.PI / 2), c: pit, p: [0, 0.02, 0] }];
  for (let i = 0; i < 9; i++) { // 파낸 흙(용암석·눈)이 빙 둘러 쌓여 있다
    const a = (i / 9) * Math.PI * 2, s = (step ? 0.2 : 0.13) * (0.8 + r() * 0.5);
    bits.push({ g: new THREE.IcosahedronGeometry(1, LITE ? 0 : 2), c: C(mound).multiplyScalar(0.85 + r() * 0.2), s: [s * 1.3, s * 0.7, s], p: [Math.cos(a) * 0.62, s * 0.3, Math.sin(a) * 0.62], r: [0, r() * 3, 0] });
  }
  // 선장이 박아 둔 말뚝과 헝겊
  bits.push({ g: cyl(0.035, 0.05, 1.3, 7), c: '#7a5232', p: [-0.62, 0.62, -0.2], r: [0, 0, 0.06] });
  bits.push({ g: new THREE.PlaneGeometry(0.46, 0.26, 6, 2).translate(0.24, 0, 0), c: '#e7563f', p: [-0.64, 1.1, -0.2], sway: (x) => Math.max(0, x + 0.6) * 0.12 });
  // 부러진 삽
  bits.push({ g: cyl(0.022, 0.022, 0.7, 6), c: '#a8784a', p: [0.55, 0.32, 0.3], r: [0.2, 0, -0.5] }, { g: new THREE.BoxGeometry(0.2, 0.26, 0.03), c: '#7f8890', p: [0.37, 0.05, 0.27], r: [0.4, 0.2, -0.5] });
  if (id === 'polar') for (let i = 0; i < 7; i++) bits.push({ g: cyl(0.06, 0.07, 0.8, 8), c: C('#8a6038').lerp(C('#5f3c22'), r()), p: [Math.cos(i * 0.9) * 0.16, 0.36, Math.sin(i * 0.9) * 0.16], r: [Math.sin(i * 0.9) * 0.4, 0, -Math.cos(i * 0.9) * 0.4] });
  if (id === 'volcano') for (let i = 0; i < 6; i++) bits.push({ g: new THREE.BoxGeometry(0.3, 0.16, 0.24), c: C('#8a7f78').lerp(C('#5d534e'), r()), p: [0.75 + i * 0.3, 0.07, (i % 2 ? 0.16 : -0.16)], r: [0, r() * 0.3, 0] });
  if (id === 'storm') for (let i = 0; i < 4; i++) bits.push({ g: cyl(0.035, 0.035, 1.5, 8), c: C('#d98a4e').lerp(C('#8a4a26'), r()), p: [-0.1 + i * 0.09, 0.1 + (i % 2) * 0.07, 0.75], r: [0, 0.1 * i, Math.PI / 2] }); // 눕혀 둔 구리 봉
  if (step) { // 세 발 기둥과 도르래
    for (let i = 0; i < 3; i++) bits.push({ g: cyl(0.035, 0.045, 2.1, 7), c: '#8a6038', p: [Math.cos(i * 2.09) * 0.36, 0.95, Math.sin(i * 2.09) * 0.36], r: [Math.sin(i * 2.09) * 0.36, 0, -Math.cos(i * 2.09) * 0.36] });
    bits.push({ g: cyl(0.1, 0.1, 0.06, 12), c: '#5f3c22', p: [0, 1.8, 0], r: [Math.PI / 2, 0, 0] }, { g: cyl(0.01, 0.01, 1.5, 4), c: '#d8c39a', p: [0.08, 1.05, 0] }, { g: cyl(0.12, 0.09, 0.2, 10), c: '#7a5232', p: [0.08, 0.35, 0] });
  }
  return bits;
}), main);
// 화산섬: 바닷물을 끌어온 돌 물길과 물받이
const channelModel = () => solid(once('channel', () => {
  const r = rng(14), bits: Bit[] = [];
  for (let i = 0; i < 12; i++) for (let row = 0; row < 2; row++) {
    const a = ((i + row * 0.5) / 12) * Math.PI * 2;
    bits.push({ g: new THREE.DodecahedronGeometry(1), c: C('#6b625f').lerp(C('#332d2d'), r()), s: [0.2 + r() * 0.05, 0.13 + r() * 0.05, 0.17], p: [Math.cos(a) * 0.62, 0.1 + row * 0.2, Math.sin(a) * 0.62], r: [r() * 3, -a, r() * 3] }); // 모난 화산암
  }
  bits.push({ g: new THREE.CircleGeometry(0.54, seg(18)).rotateX(-Math.PI / 2), c: '#3fb7c4', p: [0, 0.3, 0] });
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) bits.push({ g: new THREE.BoxGeometry(0.32, 0.22, 0.12), c: C('#6b625f').lerp(C('#3a3333'), r()), p: [0.78 + i * 0.32, 0.1, s * 0.2], r: [0, r() * 0.16, 0] });
  bits.push({ g: new THREE.PlaneGeometry(2.3, 0.3).rotateX(-Math.PI / 2), c: '#46c3cf', p: [1.75, 0.13, 0] });
  return bits;
}), main);
// 폭풍섬: 돌 받침 위의 피뢰침. 구리 봉과 사기 애자, 바다로 이어지는 굵은 줄
const ROD = 5.2;
const rodModel = () => solid(once('rod', () => {
  const r = rng(15), bits: Bit[] = [];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 8 - row * 2; i++) {
    const a = ((i + row * 0.5) / (8 - row * 2)) * Math.PI * 2, d = 0.52 - row * 0.16;
    bits.push({ g: new THREE.DodecahedronGeometry(1), c: C('#7a8389').lerp(C('#3f464c'), r()), s: [0.2, 0.15, 0.17], p: [Math.cos(a) * d, 0.1 + row * 0.2, Math.sin(a) * d], r: [r() * 3, -a, r() * 3] });
  }
  const legs = 3, tall = ROD * 0.62;
  for (let i = 0; i < legs; i++) { // 세 다리 철탑과 가로대
    const at = (k: number, y: number) => { const a = ((k % legs) / legs) * Math.PI * 2 + 0.5, d = 0.44 * (1 - y / tall * 0.78); return new THREE.Vector3(Math.cos(a) * d, y, Math.sin(a) * d); };
    const bar = (a: THREE.Vector3, b: THREE.Vector3, w: number) => bits.push({ g: new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, w, 5), c: '#8d989f' });
    bar(at(i, 0.2), at(i, tall), 0.028);
    for (let k = 0; k < 4; k++) bar(at(i, 0.35 + k * 0.7), at(i + 1, 0.95 + k * 0.7), 0.014), bar(at(i, 0.95 + k * 0.7), at(i + 1, 0.95 + k * 0.7), 0.014);
  }
  bits.push({ g: cyl(0.03, 0.05, ROD - tall + 0.5, 8), c: '#e08a48', p: [0, (ROD + tall) / 2 - 0.25, 0] }, { g: new THREE.SphereGeometry(0.13, seg(16), seg(10)), c: '#ffb070', p: [0, ROD - 0.55, 0] }, { g: new THREE.ConeGeometry(0.035, 0.4, 8), c: '#ffd9a8', p: [0, ROD + 0.1, 0] });
  for (let k = 0; k < 4; k++) bits.push({ g: cyl(0.12 - k * 0.012, 0.14 - k * 0.012, 0.05, 14), c: '#f2ece0', p: [0, tall + 0.05 + k * 0.1, 0] });
  bits.push({ g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, tall, 0], [0.5, tall * 0.55, -0.35], [1.1, 0.35, -0.75], [2.4, 0.02, -1.5], [4.4, -0.6, -2.8]].map((v) => new THREE.Vector3(...v as [number, number, number]))), 20, 0.03, 6), c: '#c9743a' });
  return bits;
}), main);
export const siteModel = (id: LandId, step: 0 | 1 | 2): { model: THREE.Object3D; flame?: THREE.Object3D } =>
  step < 2 ? { model: digModel(id, step as 0 | 1) } : id === 'desert' ? { model: wellModel() } : id === 'volcano' ? { model: channelModel() } : id === 'storm' ? { model: rodModel() } : brazierModel();

// 모래 언덕·눈 더미: 낮고 넓게 부푼 둔덕
const moundModel = (color: string, seed: number) => solid(once(`mound${color}${seed}`, () => {
  const g = new THREE.SphereGeometry(1, seg(24), seg(12), 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    p.setY(i, p.getY(i) * (0.85 + 0.3 * fbm(x * 2 + seed, z * 2, 3)));
  }
  g.computeVertexNormals();
  return [{ g, c: (x, y, z) => C(color).multiplyScalar(0.86 + 0.14 * y + 0.06 * fbm(x * 5, z * 5, 2)) }];
}), paint({ roughness: 0.95 }));

// 얼음덩이: 깎인 면이 있는 반투명한 푸른 얼음
const iceMat = std({ vertexColors: true, roughness: 0.12, metalness: 0.05 });
const iceModel = (seed: number) => solid(once(`ice${seed}`, () => {
  const r = rng(seed);
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const cuts = Array.from({ length: 7 }, () => new THREE.Vector3(r() - 0.5, r() * 0.8 - 0.2, r() - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let k = 1;
    for (const c of cuts) { const d = v.dot(c); if (d > 0.62) k = Math.min(k, 0.62 / d); }
    v.multiplyScalar(k);
    p.setXYZ(i, v.x, v.y * (0.8 + r() * 0.3), v.z);
  }
  g.computeVertexNormals();
  return [{ g, c: (_x, y) => C('#7fc8e8').lerp(C('#f2fbff'), THREE.MathUtils.smoothstep(y, -0.6, 0.7)) }];
}), iceMat);

// 이글루: 눈 벽돌을 쌓은 둥근 집과 낮은 입구
const iglooModel = () => {
  const g = new THREE.Group();
  const dome = new THREE.SphereGeometry(1.35, seg(28), seg(14), 0, Math.PI * 2, 0, Math.PI / 2);
  const tunnel = new THREE.CylinderGeometry(0.55, 0.55, 0.9, seg(16), 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2);
  const block = (x: number, y: number, z: number) => {
    const a = Math.atan2(z, x), row = Math.floor(y / 0.27);
    const seam = Math.min(Math.abs(((y / 0.27) % 1) - 0.5) * 2, Math.abs(((a * 5 + row * 0.5) % 1 + 1) % 1 - 0.5) * 2);
    return C('#f4fbff').lerp(C('#a9cfe4'), THREE.MathUtils.smoothstep(seam, 0.8, 1));
  };
  g.add(solid(join([
    { g: dome, c: block },
    { g: tunnel, c: (x, y) => block(x * 3, y, 1), p: [1.45, 0, 0] },
    { g: new THREE.CircleGeometry(0.42, seg(12), 0, Math.PI).rotateY(Math.PI / 2), c: '#1e3240', p: [1.91, 0.02, 0] },
  ]), paint({ roughness: 0.6, side: THREE.DoubleSide })));
  return g;
};

// 화산: 바다에서 솟은 검은 산, 빛나는 분화구와 흘러내린 용암, 피어오르는 연기
const lavaMat = std({ color: '#ff6a1c', emissive: '#ff4a10', emissiveIntensity: 2.4, roughness: 0.6 });
const smokeTex = (() => { // 둥근 덩어리가 겹친 뭉게연기: 위는 밝고 아래는 어둡다
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!, r = rng(12);
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 34, [x, y, s] = [64 + Math.cos(a) * d, 70 - i * 0.5 + Math.sin(a) * d, 14 + r() * 12];
    const grad = g.createRadialGradient(x - s * 0.2, y - s * 0.35, 0, x, y, s), v = Math.round(150 + i * 3.5);
    grad.addColorStop(0, `rgba(${v + 15},${v + 12},${v + 10},0.75)`);
    grad.addColorStop(0.7, `rgba(${v - 40},${v - 45},${v - 45},0.35)`);
    grad.addColorStop(1, `rgba(${v - 60},${v - 65},${v - 65},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  return Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace });
})();
const volcanoModel = () => {
  const g = new THREE.Group();
  const H = 19;
  // 옆에서 본 산 모양(반지름, 높이)을 돌려 만들고, 울퉁불퉁하게 민다
  const profile = [[0.1, H - 2.2], [2.4, H - 1.4], [3.2, H], [6, H * 0.78], [10, H * 0.52], [15, H * 0.28], [21, H * 0.1], [26, 0.6], [29, -1.5]];
  const geo = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg(64));
  const sub = (src: THREE.BufferGeometry) => { // 높이 방향으로 잘게 나눠 울퉁불퉁한 면을 만든다
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i < profile.length - 1; i++) for (let k = 0; k < 6; k++) {
      const t = k / 6, [a, b] = [profile[i], profile[i + 1]];
      pts.push(new THREE.Vector2(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t));
    }
    pts.push(new THREE.Vector2(...profile[profile.length - 1] as [number, number]));
    src.dispose();
    return new THREE.LatheGeometry(pts, seg(144));
  };
  const lathe = sub(geo);
  const p = lathe.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], r = Math.hypot(x, z);
    if (r < 3.3) continue;
    // 빗물에 파인 골이 꼭대기에서 아래로 부챗살처럼 퍼진다
    const gully = Math.abs(Math.sin(Math.atan2(z, x) * 13 + fbm(x * 0.1, z * 0.1, 3) * 5)) * 1.5 * THREE.MathUtils.smoothstep(r, 4, 11);
    const bump = (fbm(x * 0.15 + 5, z * 0.15 + y * 0.1, 4) - 0.45) * 2.4 * Math.min(1, r / 8) + gully - 0.7;
    p.setXYZ(i, x + (x / r) * bump, y + bump * 0.5, z + (z / r) * bump);
  }
  lathe.computeVertexNormals();
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const streak = Math.pow(Math.abs(Math.sin(Math.atan2(z, x) * 4 + fbm(x * 0.15, z * 0.15, 3) * 3)), 40) * THREE.MathUtils.smoothstep(y, H * 0.25, H * 0.8);
    const k = C('#221a18').lerp(C('#4e403a'), fbm(x * 0.3, z * 0.3 + y * 0.2, 4)).lerp(C('#6e3526'), THREE.MathUtils.smoothstep(y, H * 0.5, H * 0.85) * 0.6).lerp(C('#ff5a14'), streak).lerp(C('#ff7a2a'), THREE.MathUtils.smoothstep(y, H - 1.2, H - 0.4) * 0.9);
    col.set([k.r, k.g, k.b], i * 3);
  }
  lathe.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mountain = new THREE.Mesh(lathe, std({ vertexColors: true, roughness: 0.95 }));
  mountain.layers.enable(1);
  g.add(mountain);
  // 분화구 빛
  const glow = new THREE.Mesh(new THREE.CircleGeometry(2.5, seg(16)).rotateX(-Math.PI / 2), lavaMat);
  glow.position.y = H - 1.6;
  g.add(glow);
  // 연기: 분화구에서 피어올라 바람 쪽으로 기울며 커지고 옅어진다
  const plume = Array.from({ length: LITE ? 7 : 12 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, rotation: i * 2.1 }));
    g.add(s);
    return s;
  });
  const tick = (time: number) => plume.forEach((s, i) => {
    const u = (i / plume.length + time * 0.012) % 1;
    s.position.set(u * u * 16 + Math.sin(i * 1.7) * u * 2.5, H - 0.5 + u * 24, Math.cos(i * 2.3) * u * 2.5);
    s.scale.setScalar(4.5 + u * 15);
    s.material.opacity = Math.min(1, u * 8) * Math.pow(1 - u, 0.8) * 0.95;
    s.material.color.setRGB(1, 0.62 + 0.38 * Math.min(1, u * 5), 0.45 + 0.55 * Math.min(1, u * 5)); // 바닥은 용암 빛을 받는다
  });
  tick(0);
  return { model: g, tick };
};

// 용암 웅덩이: 해변 바깥쪽에 빛나는 갈라진 자국
const lavaPool = (seed: number) => {
  const r = rng(seed);
  const shape = new THREE.Shape();
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, d = 0.5 + r() * 0.5;
    if (i === 0) shape.moveTo(Math.cos(a) * d, Math.sin(a) * d); else shape.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), lavaMat);
  m.layers.enable(1);
  return m;
};

// 물에 잠기지 않은 땅인지(바닥 높이가 물보다 margin 넘게 높다)
const dry = (k: Kit, x: number, z: number, margin: number) => k.shape.height(x, z) > k.level + margin;

type Alive = (alive: boolean) => Decor; // alive: 개간이 끝나 살아난 땅
const desert: Alive = (alive) => (k) => {
  const { h, put, rock, palm } = k;
  const r = rng(21);
  // 우물을 판 뒤에만 오아시스 야자수가 있다. 사암 바위, 선인장, 마른 덤불, 모래 언덕
  if (alive) ([[-h - 1.35, -h - 1.1, 0, 0.4], [h + 4.0, -h - 1.2, 1, 0.9], [-h - 2.6, h + 1.6, 2, 2.2]] as const).forEach(([x, z, kind, ry]) => palm(x, z, kind, ry));
  for (const [x, z, s] of [[h + 0.6, -h - 2.4, 0.5], [h + 5.0, -h - 2.6, 0.8], [-h - 3.0, -h - 1.4, 0.6], [h + 1.9, h + 1.9, 0.45], [-h - 6.5, -h - 4.2, 1.4], [h + 8, -h - 6, 1.2], [h * 0.3, -h - 2.4, 0.2]]) tint(rock(x, z, s, 1, true), '#ffb070');
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, d = h + 1.8 + r() * 2.6;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    if (x > h && Math.abs(z - (h * 0.5 + 0.3)) < 2.5) continue; // 탐험선 앞은 비운다
    if ((x < -h && Math.abs(z) < 2) || !dry(k, x, z, 0.2)) continue; // 나룻배 앞, 물속
    put(cactusModel(i % 4), x, z, r() * 6, 0.8 + r() * 0.4);
  }
  [[h + 0.9, -h - 1.5, 0.3], [-h - 0.8, -h - 1.6, 0.26], [h + 1.2, -h * 0.2, 0.24], [-h - 0.7, h * 0.8, 0.22]].forEach(([x, z, s], i) => tint(put(deadTree(i + 60), x, z, i, s), '#ffd9a0')); // 바싹 마른 덤불
  put(bonesModel(), h * 0.1, h + 0.75, 0.15, 0.8);
  k.group.add(wildLand('desert', h, k.pattern), mesas(h), duneShrubs(h));
  const tent = put(tentModel(), h + 2.4, -h - 1.9, -0.4);
  return { blockers: [tent] };
};

const volcano: Alive = () => (k) => {
  const { h, put, rock } = k;
  const r = rng(31);
  for (const [x, z, s] of [[h + 0.4, -h - 2.4, 0.6], [h + 4.6, -h - 1.4, 0.9], [-h - 2.8, -h - 1.4, 0.7], [-h - 1.6, h * 0.6 + 1.5, 0.4], [h + 1.9, h + 2, 0.5], [-h - 6, -h - 5.4, 1.5], [h + 7.4, -h - 6.4, 1.3], [h * 0.4, -h - 2.4, 0.22]]) tint(rock(x, z, s, 1.3, true), '#4a3e3c');
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2, d = h + 2 + r() * 2.5;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    if ((x > h && Math.abs(z - (h * 0.5 + 0.3)) < 2.5) || (x < -h && Math.abs(z) < 2)) continue;
    if (dry(k, x, z, 0)) put(deadTree(i + 40), x, z, r() * 6, 0.7 + r() * 0.4);
  }
  for (let i = 0, n = 0; i < 60 && n < 5; i++) { // 용암 웅덩이는 물에 잠기지 않은 해변에만
    const a = r() * Math.PI * 2, d = h + 1 + r() * 2;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    if (dry(k, x, z, 0.25) && !(x > h && Math.abs(z - (h * 0.5 + 0.3)) < 2.5) && !(x < -h && Math.abs(z) < 2)) put(lavaPool(i), x, z, r() * 6, 0.6 + r() * 0.5, k.shape.height(x, z) + 0.02), n++;
  }
  const { model, flame } = brazierModel();
  put(model, -h * 0.1, -h - 0.7, 0); // 가판대 뒤에 두면 지붕에 불이 붙은 것처럼 보인다
  const { model: mountain, tick } = volcanoModel();
  mountain.position.set(h + 30, 0, -h - 38);
  k.group.add(mountain);
  k.group.add(wildLand('volcano', h, k.pattern));
  return { flames: [flame], tick, beach: [2, 2, 3] };
};

const polar: Alive = () => (k) => {
  const { h, put } = k;
  const r = rng(41);
  // 해변의 얼음덩이와 눈 더미, 바다에 뜬 빙산
  for (const [x, z, s] of [[h + 0.5, -h - 2.2, 0.5], [h + 4.6, -h - 1.6, 0.8], [-h - 2.8, -h - 1.4, 0.6], [-h - 1.5, h * 0.6 + 1.4, 0.4], [h + 1.8, h + 1.9, 0.45], [h * 0.3, -h - 2.3, 0.22], [-h * 0.5, -h - 1.4, 0.15]])
    put(iceModel(Math.round(x * 10)), x, z, r() * 6, s, k.shape.height(x, z) + s * 0.3);
  for (const [x, z, s] of [[-h - 2.0, -h - 2.0, 1.3], [h + 4.4, -h - 3.4, 1.5], [h + 0.9, -h - 2.9, 0.9]]) put(moundModel('#f4faff', x), x, z, r() * 6, s, k.shape.height(x, z) - 0.05).scale.set(s * 1.25, s * 0.42, s * 0.9);
  for (const [x, z, s] of [[h + 16, -h - 12, 4.5], [-h - 18, -h - 8, 6], [h + 7, h + 17, 3.2], [-h - 10, h + 20, 5], [h + 26, h * 0.5, 3.8]]) put(iceModel(Math.round(s * 7)), x, z, r() * 6, s, -0.6);
  k.group.add(wildLand('polar', h, k.pattern), packIce(h, (x, z) => z < -h || (x > 0 && Math.abs(z - h * 0.5) < 4.5) || (x < 0 && Math.abs(z) < 4.5)));
  const igloo = put(iglooModel(), h + 2.4, -h - 1.8, -0.5);
  return { blockers: [igloo], beach: [2] }; // 언 바닷가에는 자갈뿐
};

// 번개 한 줄기: 위(1)에서 아래(0)로 꺾여 내려오는 빛줄기와 곁가지. 높이 1로 만들어 두고 늘려 쓴다
const boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.6, 5), fog: false });
const boltModel = (seed: number) => new THREE.Mesh(once(`bolt${seed}`, () => {
  const r = rng(seed), bits: Bit[] = [];
  const run = (x: number, y: number, z: number, down: number, w: number, kink: number) => {
    for (let k = 0, n = Math.ceil(down / 0.055); k < n; k++) {
      const last = kink === 0.05 && k === n - 1, to = new THREE.Vector3(last ? 0 : x * (1 - 1 / (n - k + 1)) + (r() - 0.5) * kink * 1.6, y - down / n, last ? 0 : z + (r() - 0.5) * kink * 0.6);
      bits.push({ g: new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(x, y, z), to), 1, w, 4), c: '#ffffff' });
      [x, y, z] = to.toArray();
      if (kink === 0.05 && k > 2 && r() < 0.2) run(x, y, z, 0.12 + r() * 0.16, w * 0.5, 0.09);
    }
  };
  run((r() - 0.5) * 0.3, 1, 0, 1, 0.0035, 0.05);
  return bits;
}), boltMat);
// 비: 카메라 둘레에만 내리는 빗줄기. 카메라를 따라다니며 끝없이 되풀이한다
const rainMat = new THREE.ShaderMaterial({
  uniforms: shared, transparent: true, depthWrite: false,
  vertexShader: `uniform float uTime; attribute float tip; varying float vA;
    void main(){ vec3 box = vec3(16.0, 11.0, 16.0), fall = vec3(3.4, -15.0, 1.4);
      vec3 q = mod(position * box + fall * uTime - cameraPosition, box) - box * 0.5;
      vA = tip * smoothstep(8.0, 4.0, length(q.xz)) * smoothstep(0.6, 2.0, length(q));
      gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + q + fall * tip * 0.028, 1.0); }`,
  fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.72, 0.82, 0.95, vA * 0.42); }',
});
const rain = (n: number) => {
  const r = rng(5), pos: number[] = [], tip: number[] = [];
  for (let i = 0; i < n; i++) { const p = [r(), r(), r()]; pos.push(...p, ...p); tip.push(0, 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));
  return Object.assign(new THREE.LineSegments(g, rainMat), { frustumCulled: false, renderOrder: 8 });
};
// 난파한 배: 모래에 박혀 갈비뼈만 남은 뱃머리와 부러진 돛대
const wreckModel = () => {
  const g = new THREE.Group();
  g.add(solid(join([
    { g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-1.7, 0.05, 0], [0, -0.02, 0], [1.3, 0.2, 0], [1.9, 1.1, 0], [2.05, 1.75, 0]].map((v) => new THREE.Vector3(...v as [number, number, number]))), 16, 0.09, 6), c: '#4a3a2e' },
    ...Array.from({ length: 7 }, (_, i) => [-1, 1].map((s): Bit => {
      const w = 0.85 * (1 - Math.max(0, i - 2) * 0.13), up = i === 1 ? 0.5 : 0.8 + (i % 3) * 0.16;
      return { g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.12, s * w * 0.6), new THREE.Vector3(0, up * 0.6, s * w), new THREE.Vector3(0.03, up * 1.25, s * w * 0.96)]), 8, 0.05, 5), c: (_x, y) => C('#3a2d24').lerp(C('#8d7a66'), THREE.MathUtils.smoothstep(y, 0.1, 1.2)), p: [-1.4 + i * 0.46, 0, 0] };
    })).flat(),
    ...[[0.42, 0.2, 2.1, 0.9], [0.62, 0.1, 1.7, 0.98], [0.82, 0.5, 1.2, 0.98]].map(([y, x, len, z]): Bit => ({ g: new THREE.BoxGeometry(len, 0.15, 0.035), c: (_x, _y, pz) => C('#6b5644').lerp(C('#9a8670'), fbm(_x * 3, pz * 3 + y, 2)), p: [x, y, z * 0.88], r: [0.14, 0.05, 0.02] })),
    { g: cyl(0.06, 0.09, 2.5, 8), c: '#5c4838', p: [-0.35, 1.1, -0.1], r: [0.2, 0, 0.45] },
    { g: new THREE.PlaneGeometry(1.0, 1.1, 6, 6).translate(0.45, 0, 0), flat: true, c: (_x, y) => (Math.floor(y * 4) % 2 ? C('#cfc4ae') : C('#a84a3a')), p: [-0.72, 1.55, -0.05], r: [0, 0.3, 0.45], sway: (x) => Math.max(0, x + 0.6) * 0.16 },
  ]), main));
  return g;
};
const storm: Alive = (alive) => (k) => {
  const { h, put, rock } = k, r = rng(51), B = cfg.bolt;
  for (const [x, z, s] of [[h + 0.5, -h - 2.4, 0.55], [h + 5.2, -h - 1.2, 0.85], [-h - 2.8, -h - 1.4, 0.6], [-h - 1.6, h * 0.6 + 1.4, 0.4], [h + 1.9, h + 2, 0.5], [-h - 6.4, -h - 5, 1.4], [h * 0.3, -h - 2.4, 0.2]]) tint(rock(x, z, s, 1.1), '#8b98a6');
  for (const [x, z, R, H] of [[-h - 3.4, -h - 3.2, 0.9, 1.5], [h + 5.4, -h - 3.6, 1.3, 2.6]]) put(stackModel(Math.round(R * 10), R, H), x, z, 0, 1, k.shape.height(x, z) - 0.2); // 물가의 주상절리
  for (const [x, z, R, H] of [[-h - 15, -h - 9, 2.6, 8], [-h - 19, -h - 4, 1.6, 4.6], [h + 17, -h - 8, 2.8, 10], [h + 22, h * 0.5 - 8, 1.7, 5.5], [-h - 13, h + 18, 2.2, 5]]) put(stackModel(Math.round(H * 10), R, H), x, z, r() * 6, 1, -0.6);
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2, d = h + 2 + r() * 2.4, [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    if ((x > h && Math.abs(z - (h * 0.5 + 0.3)) < 2.5) || (x < -h && Math.abs(z) < 2) || !dry(k, x, z, 0.15)) continue;
    put(deadTree(i + 80), x, z, 0.4, 0.6 + r() * 0.35).rotation.z = -0.4; // 바람에 모두 한쪽으로 기울었다
  }
  k.group.add(wildLand('storm', h, k.pattern), rain(B.rain[+alive] / (LITE ? 2 : 1)));
  const wreck = put(wreckModel(), h + 2.5, -h - 1.9, -0.55);
  // 번개: 개간 전에는 바다와 절벽 여기저기, 피뢰침을 세운 뒤에는 거의 피뢰침으로 떨어진다
  const bolts = [3, 8, 21].map(boltModel);
  for (const b of bolts) b.visible = false, b.name = 'moving', k.group.add(b);
  let next = -1, from = -9;
  const tick = (time: number) => {
    if (next < 0) next = time + 2;
    const hit = time >= next;
    if (hit) {
      [from, next] = [time, time + B.every[+alive] + Math.random() * B.vary];
      const b = bolts[Math.floor(Math.random() * bolts.length)], onRod = alive && Math.random() < 0.8, a = -Math.PI / 2 + (Math.random() - 0.5) * 2, far = B.far * (0.7 + Math.random() * 0.6);
      b.position.set(onRod ? h : Math.cos(a) * far, onRod ? ROD : 0, onRod ? -h : Math.sin(a) * far);
      b.scale.set(1, 1, 1).multiplyScalar(onRod ? 26 : 46);
      b.rotation.y = Math.random() * 0.8 - 0.4;
      for (const o of bolts) o.visible = false;
      b.userData.on = true;
    }
    const t = time - from;
    for (const b of bolts) {
      b.visible = b.userData.on === true && t < B.seconds && Math.sin(t * 60) > -0.6;
      if (t >= B.seconds) b.userData.on = false;
    }
    shared.uFlash.value = t < 2 ? Math.exp(-t * B.fade) : 0;
    return hit;
  };
  return { blockers: [wreck], beach: [2, 2, 3], tick };
};

export const biomeDecor = (id: LandId, alive: boolean): Decor => ({ desert, volcano, polar, storm } as Record<LandId, Alive>)[id](alive);
