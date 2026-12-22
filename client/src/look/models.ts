import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import palette from '../../../data/palette.json';
import { fbm, join, paint, rng, solid, type Bit } from './common';

const sphere = (d = 18) => new THREE.SphereGeometry(1, d, Math.round(d * 0.7));
const capsule = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 14);
const rbox = (x: number, y: number, z: number, r = 0.03) => new RoundedBoxGeometry(x, y, z, 3, r);
const cyl = (a: number, b: number, h: number, s = 12) => new THREE.CylinderGeometry(a, b, h, s);
const C = (c: THREE.ColorRepresentation, k = 1) => new THREE.Color(c).multiplyScalar(k);
const main = paint();
const leafy = paint({ roughness: 0.62, side: THREE.DoubleSide }, 0.5);

// 잎 한 장: 가운데가 접힌 뾰족한 잎
const leaf = (len: number, w: number, droop: number) => {
  const pos: number[] = [];
  const N = 5;
  const at = (i: number, s: number) => {
    const t = i / N;
    const ww = w * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) * s;
    return [ww, len * t * 0.75 - droop * t * t + Math.abs(ww) * 0.35, len * t * 0.66];
  };
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) pos.push(...at(i, 0), ...at(i, s), ...at(i + 1, s), ...at(i, 0), ...at(i + 1, s), ...at(i + 1, 0));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
};

// 흙칸: 고랑과 이랑
export const soilGeometry = () => {
  const g = new THREE.PlaneGeometry(1, 1, 40, 40).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const e = Math.min(1, (0.5 - Math.max(Math.abs(x), Math.abs(z))) / 0.07);
    const ridge = 0.5 + 0.5 * Math.cos(x * Math.PI * 2 * 3.06);
    const n = fbm(x * 9 + 20, z * 9 + 20, 4), n2 = fbm(x * 28, z * 28 + 7, 2);
    p.setY(i, -0.004 + e * (0.035 + ridge * 0.038 + (n - 0.45) * 0.04 + (n2 - 0.4) * 0.022));
    const k = C('#4b2c18').lerp(C('#8a5a36'), ridge * 0.6 + (n - 0.4) * 0.8).multiplyScalar(0.75 + 0.35 * ridge);
    c.set([k.r, k.g, k.b], i * 3);
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
};
export const soilMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });

// 작물: 새싹, 자라는 중, 다 자람
const cropGeos = new Map<string, THREE.BufferGeometry>();
const rise = (k: number) => (_x: number, y: number) => Math.max(0, y) * k;
const cropBits = (crop: string, stage: number): Bit[] => {
  const r = rng(stage * 17 + crop.length * 5);
  const bits: Bit[] = [];
  const green = (k = 0) => C(palette.grassDark).lerp(C('#a6d64a'), k);
  const put = (n: number, spread: number, make: (x: number, z: number, i: number) => void) => {
    for (let i = 0; i < n; i++) make(((i % 3) - 1) * spread + (r() - 0.5) * 0.08, (Math.floor(i / 3) - (Math.ceil(n / 3) - 1) / 2) * spread + (r() - 0.5) * 0.08, i);
  };
  if (stage === 0) {
    put(9, 0.3, (x, z) => {
      const a = r() * 6;
      bits.push({ g: cyl(0.007, 0.01, 0.09, 5), c: green(0.6), p: [x, 0.045, z], sway: rise(0.12) });
      for (const k of [0, Math.PI]) bits.push({ g: leaf(0.11, 0.034, 0.03), c: green(0.5 + r() * 0.4), p: [x, 0.08, z], r: [0, a + k, 0], sway: rise(0.12) });
    });
    return bits;
  }
  if (crop === 'wheat') {
    const ripe = stage === 2;
    const [stem, head] = ripe ? [C('#c99a3c'), C(palette.wheat)] : [green(0.35), green(0.8)];
    put(ripe ? 36 : 30, ripe ? 0.26 : 0.26, (_x, _z, i) => {
      const [gx, gz] = [((i % 6) - 2.5) * 0.15 + (r() - 0.5) * 0.09, (Math.floor(i / 6) - 2.5) * 0.15 + (r() - 0.5) * 0.09];
      const h = (ripe ? 0.62 : 0.34) * (0.85 + r() * 0.3), a = r() * 6.3, tilt = r() * 0.16;
      const [tx, tz] = [Math.cos(a) * tilt * h, Math.sin(a) * tilt * h];
      bits.push({ g: cyl(0.006, 0.009, h, 4), c: stem, p: [gx + tx / 2, h / 2, gz + tz / 2], r: [tz / h, 0, -tx / h], sway: rise(0.10) });
      bits.push({ g: leaf(h * 0.55, 0.018, h * 0.3), c: stem.clone().lerp(green(0.4), ripe ? 0.25 : 0.5), p: [gx, h * 0.25, gz], r: [0, r() * 6, 0], sway: rise(0.12) });
      if (ripe) for (let k = 0; k < 5; k++) for (const s of [-1, 1])
        bits.push({ g: new THREE.OctahedronGeometry(1, 0), c: head.clone().multiplyScalar(0.8 + r() * 0.35), s: [0.014, 0.027, 0.012], p: [gx + tx + s * 0.012 * Math.cos(a), h + k * 0.027, gz + tz + s * 0.012 * Math.sin(a)], r: [0, a, s * 0.35], sway: rise(0.10) });
    });
  } else if (crop === 'carrot') {
    const big = stage === 2;
    put(big ? 9 : 9, 0.29, (x, z) => {
      if (big) {
        bits.push({ g: sphere(12), c: (_a, y) => C(palette.orange).multiplyScalar(0.7 + Math.max(0, y) * 5), s: [0.062, 0.075, 0.062], p: [x, 0.035, z] });
        bits.push({ g: cyl(0.02, 0.035, 0.025, 8), c: '#7a8f3a', p: [x, 0.105, z] });
      }
      const h = big ? 0.34 : 0.2;
      for (let k = 0; k < 6; k++) {
        const a = k * 1.05 + r() * 0.4;
        for (let j = 0; j < 4; j++) bits.push({ g: leaf(h * (0.55 + j * 0.16), 0.022, h * 0.3), c: green(0.15 + r() * 0.5), p: [x, big ? 0.1 : 0.03, z], r: [0, a + (j - 1.5) * 0.13, 0], sway: rise(0.14) });
      }
    });
  } else {
    const big = stage === 2;
    // 넓은 호박잎과 덩굴
    const n = big ? 11 : 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + r() * 0.4, d = 0.2 + r() * 0.17, h = 0.1 + r() * 0.12;
      const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
      const g = new THREE.CircleGeometry(1, 14);
      const p = g.attributes.position;
      for (let k = 1; k < p.count; k++) {
        const t = Math.atan2(p.getY(k), p.getX(k));
        const w = 0.85 + 0.15 * Math.cos(t * 5);
        p.setXYZ(k, p.getX(k) * w, p.getY(k) * w, 0.22 * Math.cos(t * 5) + 0.18);
      }
      g.rotateX(-Math.PI / 2);
      g.computeVertexNormals();
      bits.push({ g, c: green(0.1 + r() * 0.35), s: 0.11 + r() * 0.05, p: [x, h, z], r: [(r() - 0.5) * 0.6, r() * 6, (r() - 0.5) * 0.6], sway: 0.012 });
      bits.push({ g: cyl(0.008, 0.012, h, 5), c: green(0.4), p: [x, h / 2, z] });
    }
    if (big) for (const [x, z, s, ry] of [[-0.02, 0.02, 0.27, 0.3], [0.29, 0.25, 0.14, 1.2]]) {
      const g = new THREE.SphereGeometry(1, 48, 24);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const t = Math.atan2(p.getZ(k), p.getX(k)), y = p.getY(k);
        const rib = 1 - 0.13 * Math.pow(Math.abs(Math.cos(t * 5)), 6) ;
        const dent = 1 - 0.28 * Math.exp(-(p.getX(k) ** 2 + p.getZ(k) ** 2) * 9);
        p.setXYZ(k, p.getX(k) * rib, y * 0.78 * dent, p.getZ(k) * rib);
      }
      g.computeVertexNormals();
      bits.push({ g, c: (px, _y, pz) => C(palette.orange).lerp(C('#c9520c'), Math.pow(Math.abs(Math.cos(Math.atan2(pz - z, px - x) * 5 + ry * 5)), 5) * 0.75), s, p: [x, s * 0.72, z], r: [0, ry, 0.06] });
      bits.push({ g: cyl(0.1, 0.17, 0.42, 7), c: '#6d7a34', s, p: [x, s * 1.36, z], r: [0.25, 0, 0.3] });
    }
  }
  return bits;
};
export const cropModel = (crop: string, stage: number) => {
  const key = stage === 0 ? 'sprout' : crop + stage;
  if (!cropGeos.has(key)) cropGeos.set(key, join(cropBits(crop, stage)));
  return solid(cropGeos.get(key)!, leafy);
};

// 상점 가판대
export const stallModel = () => {
  const r = rng(4);
  const wood = () => C('#a87446').lerp(C('#6f4526'), r());
  const bits: Bit[] = [];
  for (let i = 0; i < 6; i++) bits.push({ g: rbox(0.148, 0.7, 0.04, 0.012), c: wood(), p: [-0.375 + i * 0.15, 0.36, 0.33] });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) bits.push({ g: rbox(0.04, 0.7, 0.15, 0.012), c: wood(), p: [s * 0.44, 0.36, 0.23 - i * 0.155] });
  bits.push({ g: rbox(1.04, 0.05, 0.62, 0.018), c: '#b98450', p: [0, 0.74, 0.12] });
  for (const x of [-0.46, 0.46]) for (const z of [-0.24, 0.36]) bits.push({ g: cyl(0.028, 0.032, z > 0 ? 1.62 : 1.86, 8), c: '#5f3c22', p: [x, z > 0 ? 0.81 : 0.93, z] });
  // 줄무늬 차양
  const S = 8;
  for (let i = 0; i < S; i++) {
    const c = i % 2 ? '#fff4e0' : palette.shirt;
    const w = 1.2 / S, x = -0.6 + w * (i + 0.5);
    for (let k = 0; k < 6; k++) {
      const t = (k + 0.5) / 6;
      bits.push({ g: new THREE.BoxGeometry(w, 0.022, 0.155), c, p: [x, 1.86 - 0.32 * t + 0.045 * Math.sin(t * Math.PI) * -1, -0.32 + 0.88 * t], r: [0.35, 0, 0] });
    }
    bits.push({ g: cyl(w / 2, w / 2, 0.02, 14), c, p: [x, 1.52, 0.57], r: [Math.PI / 2, 0, 0], sway: 0.012 });
    bits.push({ g: new THREE.BoxGeometry(w, 0.06, 0.02), c, p: [x, 1.55, 0.57] });
  }
  // 상자에 담긴 작물
  const crate = (x: number, z: number) => {
    for (const s of [-1, 1]) {
      bits.push({ g: rbox(0.28, 0.09, 0.016, 0.006), c: '#c89a62', p: [x, 0.815, z + s * 0.11] });
      bits.push({ g: rbox(0.016, 0.09, 0.22, 0.006), c: '#b98a54', p: [x + s * 0.135, 0.815, z] });
    }
  };
  crate(-0.3, 0.16); crate(0.02, 0.16); crate(0.34, 0.16);
  for (let i = 0; i < 7; i++) bits.push({ g: new THREE.ConeGeometry(0.03, 0.17, 9), c: palette.orange, p: [-0.38 + i * 0.027, 0.86 + (i % 2) * 0.02, 0.16 + (r() - 0.5) * 0.1], r: [Math.PI / 2 + 0.2, 0, r() - 0.5] });
  for (let i = 0; i < 5; i++) bits.push({ g: sphere(12), c: '#e8803a', s: [0.052, 0.042, 0.052], p: [-0.06 + (i % 3) * 0.08, 0.86 + (i > 2 ? 0.03 : 0), 0.12 + (i > 2 ? 0.08 : 0)] });
  for (let i = 0; i < 8; i++) bits.push({ g: sphere(10), c: i % 3 ? '#d8402f' : '#e9b93a', s: 0.04, p: [0.26 + (i % 4) * 0.052, 0.86 + (i > 3 ? 0.025 : 0), 0.12 + (i > 3 ? 0.08 : 0)] });
  // 간판과 등불
  bits.push({ g: rbox(0.5, 0.17, 0.025, 0.02), c: '#7a5030', p: [0, 0.45, 0.365] });
  bits.push({ g: new THREE.TorusGeometry(0.05, 0.012, 8, 20), c: palette.wheat, p: [0, 0.45, 0.382] });
  bits.push({ g: cyl(0.045, 0.045, 0.1, 8), c: '#ffd98a', p: [0.52, 1.35, 0.5] }, { g: new THREE.ConeGeometry(0.065, 0.05, 8), c: '#4a3222', p: [0.52, 1.425, 0.5] }, { g: cyl(0.055, 0.055, 0.015, 8), c: '#4a3222', p: [0.52, 1.295, 0.5] });
  // 옆에 쌓인 자루
  bits.push({ g: sphere(16), c: '#cdb184', s: [0.17, 0.2, 0.15], p: [-0.62, 0.17, 0.2] }, { g: cyl(0.05, 0.07, 0.07, 10), c: '#b89a6c', p: [-0.62, 0.385, 0.2] });
  return solid(join(bits), main);
};

// 캐릭터: 부위를 관절별로 나눠 걷는 동작을 준다
export const createPlayer = () => {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const add = (parent: THREE.Object3D, bits: Bit[], x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.add(solid(join(bits), main));
    parent.add(g);
    return g;
  };
  const [skin, shirt, pants, shoe, hair] = [C('#f6b98c'), C('#e06a4e'), C('#46536b'), C('#5a3a26'), C(palette.hair)];
  const leg = (s: number) => add(body, [
    { g: capsule(0.098, 0.2), c: pants, p: [0, -0.17, 0] },
    { g: cyl(0.108, 0.112, 0.055, 14), c: pants.clone().multiplyScalar(1.35), p: [0, -0.31, 0] },
    { g: sphere(16), c: shoe, s: [0.1, 0.075, 0.15], p: [0, -0.405, 0.035] },
    { g: rbox(0.19, 0.035, 0.28, 0.015), c: '#33221a', p: [0, -0.452, 0.035] },
  ], s * 0.115, 0.47, 0);
  const legs = [leg(-1), leg(1)];
  const torso = add(body, [
    { g: capsule(0.205, 0.2), c: shirt, s: [1.08, 1, 0.84], p: [0, 0.29, 0] },
    { g: capsule(0.212, 0.06), c: pants, s: [1.08, 0.92, 0.88], p: [0, 0.13, 0] },
    { g: rbox(0.25, 0.2, 0.05, 0.03), c: pants, p: [0, 0.34, 0.165], r: [-0.1, 0, 0] },
    { g: rbox(0.13, 0.08, 0.02, 0.012), c: pants.clone().multiplyScalar(1.3), p: [0, 0.35, 0.195], r: [-0.1, 0, 0] },
    ...[-1, 1].flatMap((s): Bit[] => [
      { g: new THREE.TorusGeometry(0.175, 0.024, 8, 22, Math.PI), c: pants, s: [1, 1.05, 1.6], p: [s * 0.1, 0.345, -0.005], r: [0, Math.PI / 2, 0] },
      { g: rbox(0.05, 0.19, 0.025, 0.01), c: pants, p: [s * 0.1, 0.25, -0.172] },
      { g: sphere(8), c: palette.wheat, s: 0.018, p: [s * 0.09, 0.42, 0.185] },
    ]),
    { g: cyl(0.07, 0.08, 0.08, 14), c: skin, p: [0, 0.53, 0] },
  ], 0, 0.47, 0);
  const arm = (s: number) => {
    const a = add(torso, [
      { g: sphere(16), c: shirt, s: [0.085, 0.09, 0.085], p: [0, 0, 0] },
      { g: capsule(0.068, 0.1), c: shirt, p: [0, -0.08, 0] },
      { g: cyl(0.074, 0.078, 0.03, 14), c: shirt.clone().multiplyScalar(0.8), p: [0, -0.165, 0] },
      { g: capsule(0.052, 0.13), c: skin, p: [0, -0.24, 0] },
      { g: sphere(14), c: skin, s: [0.064, 0.07, 0.066], p: [0, -0.36, 0.005] },
    ], s * 0.255, 0.43, 0);
    a.rotation.z = s * 0.2;
    return a;
  };
  const arms = [arm(-1), arm(1)];
  const straw = (x: number, y: number, z: number) => {
    const d = Math.hypot(x, z);
    return C('#f3c566').lerp(C('#cf9238'), 0.5 + 0.5 * Math.sin(d * 120 + y * 60));
  };
  const brim = new THREE.CylinderGeometry(0.5, 0.5, 0.022, 48, 8);
  { // 살짝 물결치는 챙
    const ring = new THREE.RingGeometry(0.2, 0.52, 56, 8).rotateX(-Math.PI / 2);
    const p = ring.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i), p.getZ(i)], d = Math.hypot(x, z), a = Math.atan2(z, x);
      p.setY(i, -0.25 * (d - 0.2) * (d - 0.1) * 2 + 0.018 * Math.sin(a * 3 + 1) * (d / 0.5));
    }
    const under = ring.clone();
    const ix = under.index!;
    for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); }
    under.translate(0, -0.018, 0);
    ring.computeVertexNormals();
    under.computeVertexNormals();
    brim.userData = { ring, under };
  }
  const clump = (x: number, y: number, z: number, s: [number, number, number], rz = 0, rx = 0): Bit => ({ g: sphere(14), c: hair.clone().multiplyScalar(0.9 + ((x * 7.3 + z * 3.1 + 9) % 1) * 0.35), s, p: [x, y, z], r: [rx, 0, rz] });
  const head = add(torso, [
    { g: sphere(32), c: skin, s: [0.315, 0.3, 0.295], p: [0, 0.27, 0] },
    { g: sphere(12), c: skin, s: [0.055, 0.07, 0.045], p: [-0.312, 0.25, 0] },
    { g: sphere(12), c: skin, s: [0.055, 0.07, 0.045], p: [0.312, 0.25, 0] },
    { g: sphere(10), c: C('#ee9f74'), s: [0.032, 0.026, 0.03], p: [0, 0.235, 0.297] },
    ...[-1, 1].flatMap((s): Bit[] => [
      { g: sphere(16), c: '#1d1613', s: [0.036, 0.052, 0.02], p: [s * 0.115, 0.275, 0.273], r: [0, s * 0.35, 0] },
      { g: sphere(8), c: '#ffffff', s: [0.012, 0.015, 0.008], p: [s * 0.115 + 0.013, 0.295, 0.293] },
      { g: sphere(12), c: '#f08d72', s: [0.05, 0.03, 0.012], p: [s * 0.185, 0.2, 0.226], r: [0, s * 0.65, 0] },
      { g: capsule(0.009, 0.05), c: hair, p: [s * 0.115, 0.352, 0.27], r: [0, 0, Math.PI / 2 + s * 0.12] },
    ]),
    { g: new THREE.TorusGeometry(0.045, 0.009, 6, 14, Math.PI), c: '#a8483a', p: [0, 0.18, 0.279], r: [-0.25, 0, Math.PI] },
    // 머리카락: 뭉치를 겹쳐 결을 만든다
    { g: sphere(28), c: hair, s: [0.328, 0.29, 0.31], p: [0, 0.32, -0.035] },
    ...Array.from({ length: 11 }, (_, i): Bit => {
      const a = Math.PI * (0.02 + (i / 10) * 0.96);
      return clump(Math.cos(a) * 0.285, 0.17 - Math.sin(a) * 0.055 + (i % 2) * 0.02, -Math.sin(a) * 0.255 - 0.015, [0.078, 0.13, 0.07], Math.cos(a) * 0.2);
    }),
    ...[-0.2, -0.09, 0.03, 0.14, 0.22].map((x, i) => clump(x, 0.42 - Math.abs(x) * 0.2, 0.225 - Math.abs(x) * 0.25, [0.075, 0.065, 0.06], (i - 2) * 0.35, 0.4)),
  ], 0, 0.52, 0);
  const hat = add(head, [
    { g: brim.userData.ring, c: straw },
    { g: brim.userData.under, c: (x, y, z) => straw(x, y, z).multiplyScalar(0.75) },
    { g: new THREE.SphereGeometry(0.262, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), c: straw, s: [1, 0.86, 1] },
    { g: cyl(0.266, 0.27, 0.06, 32), c: '#c23e33', p: [0, 0.035, 0] },
  ], 0, 0.445, -0.03);
  hat.rotation.x = -0.13;

  let phase = 0, blend = 0, cast = 0;
  const animate = (dt: number, t: number, moving: number, fishing: boolean) => {
    blend += (moving - blend) * Math.min(1, dt * 10);
    cast += (+fishing - cast) * Math.min(1, dt * 9);
    phase += dt * 11 * blend;
    const s = Math.sin(phase);
    legs[0].rotation.x = s * 0.75 * blend;
    legs[1].rotation.x = -s * 0.75 * blend;
    arms[0].rotation.x = -s * 0.7 * blend * (1 - cast) - 1.05 * cast;
    arms[1].rotation.x = s * 0.7 * blend * (1 - cast) - 0.85 * cast;
    arms[1].rotation.z = 0.2 - 0.55 * cast;
    body.position.y = Math.abs(Math.cos(phase)) * 0.045 * blend;
    torso.rotation.z = Math.cos(phase) * 0.035 * blend;
    torso.rotation.x = 0.07 * blend;
    torso.scale.y = 1 + Math.sin(t * 2.1) * 0.008;
    head.rotation.x = Math.sin(t * 1.05) * 0.025 - 0.05 * blend;
    head.rotation.y = Math.sin(t * 0.43) * 0.13 * (1 - blend) * (1 - cast);
  };
  return { root, animate };
};

// 갈매기
export const createGulls = (scene: THREE.Scene, count = 5) => {
  const mat = paint({ side: THREE.DoubleSide });
  const wing = (s: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.12, s * 0.5, 0.05, -0.1, 0, 0, 0.12, s * 0.5, 0.05, -0.1, s * 0.5, 0.05, 0.07, 0, 0, 0.12, s * 0.5, 0.05, -0.1, s * 1.15, -0.03, 0.12, s * 0.5, 0.05, 0.07], 3));
    g.computeVertexNormals();
    return new THREE.Mesh(join([{ g, c: (x) => C(Math.abs(x) > 0.9 ? '#3a3a40' : '#e9edf0') }]), mat);
  };
  const birds = Array.from({ length: count }, (_, i) => {
    const b = new THREE.Group();
    b.add(new THREE.Mesh(join([{ g: sphere(10), c: '#f4f6f7', s: [0.09, 0.08, 0.3] }, { g: new THREE.ConeGeometry(0.02, 0.1, 6), c: palette.orange, p: [0, 0, 0.33], r: [Math.PI / 2, 0, 0] }]), mat));
    const [l, r] = [wing(-1), wing(1)];
    b.add(l, r);
    scene.add(b);
    return { b, l, r, a: i * 1.3, R: 12 + i * 4, y: 7 + (i % 3) * 1.8, sp: 0.16 - i * 0.012 };
  });
  return (t: number) => birds.forEach(({ b, l, r, a, R, y, sp }, i) => {
    const k = a + t * sp;
    b.position.set(Math.cos(k) * R + 3, y + Math.sin(t * 0.7 + i) * 0.5, Math.sin(k) * R - 26);
    b.rotation.set(0, -k, 0.25);
    const f = Math.sin(t * 5 + i * 2) * (0.2 + 0.35 * Math.max(0, Math.sin(t * 0.6 + i * 1.9)));
    l.rotation.z = -f; r.rotation.z = f;
  });
};
