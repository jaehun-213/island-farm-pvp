import * as THREE from 'three';
import { LITE, seg, std } from './lite';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import palette from '../../../data/palette.json';
import crops from '../../../data/crops.json';
import look from '../../../data/look.json';
import { Crowd } from './crowd';
import { fuse, type Piece } from './rig';
import { C, fbm, join, noise2, paint, rng, solid, type Bit } from './common';
import { wheatBits } from './plants';

const sphere = (n = 18, d = seg(n)) => new THREE.SphereGeometry(1, d, Math.round(d * 0.7));
const rbox = (x: number, y: number, z: number, r = 0.03) => LITE ? new THREE.BoxGeometry(x, y, z) : new RoundedBoxGeometry(x, y, z, 2, r);
const cyl = (a: number, b: number, h: number, s = 12) => new THREE.CylinderGeometry(a, b, h, seg(s, 3));
const main = paint();
const leafy = paint({ roughness: 0.62, side: THREE.DoubleSide }, 0.5);

// 잎 한 장: 가운데가 접힌 뾰족한 잎
const leaf = (len: number, w: number, droop: number) => {
  const pos: number[] = [];
  const N = LITE ? 2 : 3;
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
  const g = new THREE.PlaneGeometry(1, 1, seg(28), seg(28)).rotateX(-Math.PI / 2);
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
export const soilMaterial = std({ vertexColors: true, roughness: 0.95 });
// 밭 가장자리가 자로 그은 듯 곧지 않게 조금 구불거린다. 섬의 자리로 정하므로 이웃한 칸끼리 벌어지지 않는다
soilMaterial.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec2 w = position.xz + instanceMatrix[3].xz;
      transformed.xz += 0.03 * sin(w.yx * 6.3 + 2.0 * sin(w.xy * 2.1 + w.yx * 1.3)) + 0.014 * sin(w.yx * 19.0 + 4.0 * w.xy); }`);
};

// 작물: 새싹, 자라는 중, 다 자람
const cropGeos = new Map<string, THREE.BufferGeometry>();
const rise = (k: number) => (_x: number, y: number) => Math.max(0, y) * k;
// 모양이 여러 벌인 작물. 칸마다 한 벌을 골라 돌려 놓고, 가까운 칸만 자세히 그린다
const KINDS: Record<string, number> = { wheat2: 3 };
const cropBits = (crop: string, stage: number, kind = 0, far = false): Bit[] => {
  if (crop === 'wheat' && stage === 2) return wheatBits(kind, far || LITE);
  const r = rng(stage * 17 + crop.length * 5);
  const bits: Bit[] = [];
  const green = (k = 0) => C(palette.grassDark).lerp(C('#a6d64a'), k);
  const put = (n: number, spread: number, make: (x: number, z: number, i: number) => void) => {
    for (let i = 0; i < n; i++) make(((i % 3) - 1) * spread + (r() - 0.5) * 0.08, (Math.floor(i / 3) - (Math.ceil(n / 3) - 1) / 2) * spread + (r() - 0.5) * 0.08, i);
  };
  const corners = [[-0.22, -0.2], [0.21, -0.23], [-0.2, 0.22], [0.23, 0.2]]; // 한 칸에 네 포기
  // 넓은 잎과 덩굴(호박·수박·고구마)
  const vines = (n: number, warm: number, stemColor?: string) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + r() * 0.4, d = 0.2 + r() * 0.17, h = 0.1 + r() * 0.12;
      const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
      const g = new THREE.RingGeometry(0.02, 1, LITE ? 15 : 25, LITE ? 1 : 3);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const t = Math.atan2(p.getY(k), p.getX(k)), d = Math.hypot(p.getX(k), p.getY(k)), lobe = Math.cos(t * 5);
        const w = 0.86 + 0.16 * lobe - 0.05 * lobe * lobe;
        p.setXYZ(k, p.getX(k) * w, p.getY(k) * w, 0.42 * d - 0.34 * d * d * d + 0.1 * lobe * d * d);
      }
      g.rotateX(-Math.PI / 2);
      g.computeVertexNormals();
      const skin = green(0.1 + r() * 0.35).lerp(C('#6a8a2a'), warm), vein = skin.clone().lerp(C('#d6e88a'), 0.5), turn = r() * 6; // 잎맥은 갈래 한가운데로 뻗는다
      bits.push({ g, c: (px, _y, pz) => skin.clone().lerp(vein, Math.max(0, Math.cos((Math.atan2(pz - z, px - x) + turn) * 5)) ** 8 * 0.8), s: 0.11 + r() * 0.05, p: [x, h, z], r: [(r() - 0.5) * 0.6, turn, (r() - 0.5) * 0.6], sway: 0.012 });
      bits.push({ g: cyl(0.008, 0.012, h, 5), c: stemColor ?? green(0.4), p: [x, h / 2, z] });
    }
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
    put(30, 0.26, (_x, _z, i) => {
      const [gx, gz] = [((i % 6) - 2.5) * 0.15 + (r() - 0.5) * 0.09, (Math.floor(i / 6) - 2.5) * 0.15 + (r() - 0.5) * 0.09], h = 0.34 * (0.85 + r() * 0.3), a = r() * 6.3, tilt = r() * 0.16, [tx, tz] = [Math.cos(a) * tilt * h, Math.sin(a) * tilt * h];
      bits.push({ g: cyl(0.006, 0.009, h, 4), c: green(0.35), p: [gx + tx / 2, h / 2, gz + tz / 2], r: [tz / h, 0, -tx / h], sway: rise(0.10) });
      bits.push({ g: leaf(h * 0.55, 0.018, h * 0.3), c: green(0.37), p: [gx, h * 0.25, gz], r: [0, r() * 6, 0], sway: rise(0.12) });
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
  } else if (crop === 'pumpkin' || crop === 'melon') {
    const big = stage === 2;
    vines(big ? 11 : 8, 0);
    const melon = crop === 'melon';
    if (big) for (const [x, z, s, ry] of melon ? [[0, 0.03, 0.25, 0.5]] : [[-0.02, 0.02, 0.27, 0.3], [0.29, 0.25, 0.14, 1.2]]) {
      const g = new THREE.SphereGeometry(1, LITE ? 20 : s < 0.2 ? 30 : 40, LITE ? 8 : s < 0.2 ? 12 : 18);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const t = Math.atan2(p.getZ(k), p.getX(k)), y = p.getY(k);
        if (melon) { p.setXYZ(k, p.getX(k) * 1.18, y * 0.82, p.getZ(k)); continue; } // 수박: 옆으로 긴 공
        const rib = 1 - 0.13 * Math.pow(Math.abs(Math.cos(t * 5)), 6) ;
        const dent = 1 - 0.28 * Math.exp(-(p.getX(k) ** 2 + p.getZ(k) ** 2) * 9);
        p.setXYZ(k, p.getX(k) * rib, y * 0.78 * dent, p.getZ(k) * rib);
      }
      g.computeVertexNormals();
      // 수박은 진초록에 연두 줄무늬
      const skin = melon ? (px: number, py: number, pz: number) => C('#1f5a24').lerp(C('#8fcf5a'), Math.pow(Math.abs(Math.sin(Math.atan2(pz - z, py - s * 0.7) * 6 + Math.sin((px - x) * 30) * 0.3)), 8) * 0.8)
        : (px: number, _y: number, pz: number) => C(palette.orange).lerp(C('#c9520c'), Math.pow(Math.abs(Math.cos(Math.atan2(pz - z, px - x) * 5 + ry * 5)), 5) * 0.75);
      bits.push({ g, c: skin, s, p: [x, s * (melon ? 0.78 : 0.72), z], r: [0, ry, 0.06] });
      bits.push({ g: cyl(0.1, 0.17, 0.42, 7), c: '#6d7a34', s: melon ? s * 0.4 : s, p: [x + (melon ? s * 1.1 : 0), s * (melon ? 0.9 : 1.36), z], r: [0.25, 0, melon ? 1.3 : 0.3] });
    }
  } else if (crop === 'date') {
    // 대추야자: 짧고 굵은 줄기에 휘어진 잎, 다 자라면 잎 아래 대추 송이
    const big = stage === 2, H = big ? 0.42 : 0.16;
    for (let i = 0; i < 6; i++) bits.push({ g: cyl(0.05 - i * 0.004, 0.06 - i * 0.004, H / 6 + 0.01, 7), c: C('#8a6a3a').lerp(C('#5c4426'), (i % 2) * 0.5), p: [0, (H / 6) * (i + 0.5), 0], r: [0, i, 0] });
    const n = big ? 12 : 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + r() * 0.3;
      bits.push({ g: leaf(big ? 0.55 : 0.36, 0.05, big ? 0.32 : 0.16), c: green(0.2 + r() * 0.45), p: [0, H, 0], r: [0, a, 0], sway: rise(0.10) });
    }
    if (big) for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + 0.4;
      for (let j = 0; j < 7; j++) bits.push({ g: sphere(8), c: C('#a8622c').lerp(C('#e0902c'), r() * 0.6), s: [0.024, 0.034, 0.024], p: [Math.cos(a) * (0.09 + (j % 3) * 0.02), H - 0.06 - Math.floor(j / 2) * 0.035, Math.sin(a) * (0.09 + (j % 2) * 0.02)], sway: 0.01 });
    }
  } else if (crop === 'cactus') {
    // 부채선인장: 납작한 잎을 쌓고, 다 자라면 가장자리에 분홍 열매
    const big = stage === 2;
    const pads: [number, number, number, number, number][] = [[0, 0.17, 0, 0, 1], [0.1, 0.38, 0.02, -0.5, 0.8], [-0.11, 0.36, -0.02, 0.6, 0.75]];
    if (big) pads.push([0.16, 0.56, 0.04, -0.2, 0.62], [-0.15, 0.55, 0, 0.3, 0.6], [0.0, 0.5, -0.05, 0.05, 0.7]);
    for (const [x, y, z, tilt, s] of stage === 1 ? pads.slice(0, 2) : pads) {
      bits.push({ g: sphere(14), c: (_x, py) => C('#3f8a3a').lerp(C('#8fbf55'), Math.max(0, py - y) * 4 + 0.2), s: [0.13 * s, 0.17 * s, 0.04], p: [x, y, z], r: [0, r() * 0.8, tilt] });
      for (let k = 0; k < 6; k++) bits.push({ g: sphere(4), c: '#eef3c8', s: 0.008, p: [x + (r() - 0.5) * 0.15 * s, y + (r() - 0.5) * 0.2 * s, z + 0.03] });
      if (big && y > 0.3) for (let k = 0; k < 3; k++) {
        const a = -0.9 + k * 0.9 + tilt;
        bits.push({ g: sphere(10), c: C('#e8457a').lerp(C('#ff9a5a'), r() * 0.35), s: [0.035, 0.045, 0.035], p: [x - Math.sin(a) * 0.15 * s, y + Math.cos(a) * 0.19 * s, z] });
      }
    }
  } else if (crop === 'pepper') {
    // 고추: 잎이 우거진 작은 나무, 다 자라면 끝이 휜 빨간 고추가 늘어진다
    const big = stage === 2, H = big ? 0.46 : 0.28;
    for (const [x, z] of corners) {
      bits.push({ g: cyl(0.01, 0.016, H, 5), c: '#5a7a2a', p: [x, H / 2, z] });
      const n = big ? 16 : 10;
      for (let k = 0; k < n; k++) bits.push({ g: leaf(big ? 0.19 : 0.14, 0.055, 0.05), c: green(0.1 + r() * 0.4), p: [x, H * (0.4 + (k / n) * 0.6), z], r: [0, k * 2.4 + r() * 0.5, 0], sway: rise(0.12) });
      if (big) for (let k = 0; k < 6; k++) {
        const a = k * 1.05 + r() * 0.5, d = 0.12 + r() * 0.05, y = H * (0.62 + r() * 0.3);
        const g = new THREE.ConeGeometry(0.023, 0.15, 7, 3).rotateX(Math.PI).translate(0, -0.075, 0), p = g.attributes.position;
        for (let j = 0; j < p.count; j++) p.setX(j, p.getX(j) + p.getY(j) ** 2 * 1.6);
        bits.push({ g, c: k % 4 ? '#e8301c' : '#ff7a1c', p: [x + Math.cos(a) * d, y, z + Math.sin(a) * d], r: [0, -a, 0.12], sway: 0.012 });
        bits.push({ g: cyl(0.006, 0.02, 0.03, 6), c: '#6f9a35', p: [x + Math.cos(a) * d, y + 0.01, z + Math.sin(a) * d], sway: 0.012 });
      }
    }
  } else if (crop === 'yam') {
    // 화산 고구마: 땅을 기는 하트 모양 잎, 다 자라면 흙 위로 보라색 고구마
    const big = stage === 2;
    vines(big ? 12 : 9, 0.3, '#7a3a8a');
    if (big) for (const [x, z, a] of [[-0.13, 0.1, 0.4], [0.14, -0.08, 2.1], [0.05, 0.24, 1.2]]) bits.push({ g: sphere(14), c: (_x, y) => C('#7a2ea8').lerp(C('#c070e0'), Math.max(0, y) * 3), s: [0.17, 0.09, 0.09], p: [x, 0.17, z], r: [0, a, 0.2] });
  } else if (crop === 'dragon') {
    // 용과: 세모난 줄기가 분수처럼 휘어 늘어지고, 다 자라면 끝마다 비늘 달린 분홍 열매가 매달린다
    const big = stage === 2, n = big ? 7 : 4, H = big ? 0.52 : 0.26;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + r() * 0.4, h = H * (0.85 + r() * 0.3), far = big ? 0.27 + r() * 0.07 : 0.12;
      const at = (d: number, y: number) => new THREE.Vector3(Math.cos(a) * d, y, Math.sin(a) * d);
      const tip = at(far, h * (big ? 0.62 : 0.95));
      bits.push({ g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([at(0.03, 0), at(0.05, h * 0.6), at(far * 0.55, h), tip]), 10, big ? 0.034 : 0.026, 3), c: (_x, y) => C('#2f7a3a').lerp(C('#9ccf5a'), Math.max(0, y) * 1.4) });
      if (!big || i % 2) continue;
      const y = tip.y - 0.07;
      bits.push({ g: sphere(12), c: (_x, py) => C('#ff3f9c').lerp(C('#ff86c0'), THREE.MathUtils.clamp((py - y) * 6, 0, 1)), s: [0.075, 0.1, 0.075], p: [tip.x, y, tip.z] });
      for (let k = 0; k < 9; k++) {
        const t = k * 2.4, up = 0.07 - Math.floor(k / 3) * 0.055, out = 0.068 - Math.abs(up) * 0.25;
        bits.push({ g: new THREE.ConeGeometry(0.02, 0.085, 4).translate(0, 0.03, 0), c: (_x, py) => C('#ff5aa8').lerp(C('#a8e05a'), py > y + up + 0.02 ? 1 : 0.1), p: [tip.x + Math.cos(t) * out, y + up, tip.z + Math.sin(t) * out], r: [Math.sin(t) * 0.75, 0, -Math.cos(t) * 0.75] });
      }
    }
  } else if (crop === 'berry') {
    // 얼음딸기: 서리 낀 잎 둘레로 통통한 딸기가 하얀 씨를 달고 늘어진다
    const big = stage === 2;
    const shape = [[0, -0.075], [0.022, -0.06], [0.046, -0.02], [0.054, 0.015], [0.042, 0.042], [0, 0.048]].map(([u, v]) => new THREE.Vector2(u, v));
    for (const [x, z] of corners) {
      for (let k = 0; k < (big ? 9 : 6); k++) bits.push({ g: leaf(big ? 0.17 : 0.12, 0.07, big ? 0.13 : 0.08), c: green(0.15 + r() * 0.3).lerp(C('#e6f7ff'), k % 3 ? 0.05 : 0.35), p: [x, 0.05, z], r: [0, k * 2.4 + r() * 0.4, 0], sway: rise(0.08) });
      if (big) for (let k = 0; k < 4; k++) {
        const a = k * 1.57 + 0.5 + r() * 0.5, d = 0.15, q = new THREE.Euler(-Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5);
        const at = new THREE.Vector3(x + Math.cos(a) * d, 0.1 + r() * 0.03, z + Math.sin(a) * d);
        bits.push({ g: new THREE.LatheGeometry(shape, LITE ? 8 : 12), c: C('#f0204f').lerp(C('#ff7a96'), r() * 0.3), p: at.toArray(), r: [q.x, 0, q.z] });
        for (let j = 0; j < (LITE ? 0 : 8); j++) {
          const t = j * 2.4, v = new THREE.Vector3(Math.cos(t) * 0.05, 0.02 - (j % 3) * 0.022, Math.sin(t) * 0.05).multiply(new THREE.Vector3(1 - (j % 3) * 0.12, 1, 1 - (j % 3) * 0.12)).applyEuler(q).add(at);
          bits.push({ g: new THREE.OctahedronGeometry(0.006, 0), c: '#fffbe8', p: v.toArray() });
        }
        for (let j = 0; j < 4; j++) bits.push({ g: leaf(0.05, 0.022, 0.012), c: green(0.55), p: new THREE.Vector3(0, 0.044, 0).applyEuler(q).add(at).toArray(), r: [0, j * 1.57 + a, 0] });
      }
    }
  } else if (crop === 'cabbage') {
    // 눈꽃배추: 가장자리가 하얀 넓은 잎이 겹겹이, 다 자라면 가운데 단단한 속
    const big = stage === 2, n = big ? 12 : 8;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, up = big ? 0.6 + (i / n) * 0.8 : 0.4;
      const g = new THREE.CircleGeometry(1, 12);
      const p = g.attributes.position;
      for (let k = 1; k < p.count; k++) p.setZ(k, 0.25 * Math.cos(Math.atan2(p.getY(k), p.getX(k)) * 4));
      g.translate(0, 1, 0).rotateX(-up);
      bits.push({ g, c: (px, py, pz) => C('#5aa080').lerp(C('#e8fbff'), THREE.MathUtils.smoothstep(Math.hypot(px, pz) + py * 0.3, 0.12, 0.3)), s: big ? 0.13 : 0.09, p: [0, 0.02, 0], r: [0, a, 0], sway: 0.008 });
    }
    if (big) bits.push({ g: sphere(16), c: (_x, y) => C('#bfe8d4').lerp(C('#f4fff8'), y * 4), s: [0.14, 0.13, 0.14], p: [0, 0.12, 0] });
  } else if (crop === 'cotton') {
    // 구름솜: 마른 가지 끝마다 작은 뭉게구름이 핀다
    const big = stage === 2, H = big ? 0.4 : 0.24;
    for (const [x, z] of corners) {
      bits.push({ g: cyl(0.009, 0.016, H, 5), c: '#6b5136', p: [x, H / 2, z] });
      for (let k = 0; k < (big ? 7 : 6); k++) bits.push({ g: leaf(big ? 0.17 : 0.13, 0.07, 0.07), c: green(0.05 + r() * 0.35), p: [x, H * (0.2 + (k / 7) * 0.6), z], r: [0, k * 2.4 + r() * 0.5, 0], sway: rise(0.1) });
      if (big) for (let k = 0; k < 4; k++) {
        const a = k * 2.1 + r() * 0.5, d = k ? 0.1 : 0, y = k ? H * (0.72 + r() * 0.16) : H + 0.05;
        const [cx, cz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
        for (let j = 0; j < 5; j++) bits.push({ g: sphere(10), c: (_x, py) => C('#a9bdd8').lerp(C('#ffffff'), THREE.MathUtils.smoothstep(py, y - 0.04, y + 0.03)), s: j ? 0.034 + r() * 0.01 : 0.046, p: [cx + Math.cos(j * 1.57 + a) * (j ? 0.042 : 0), y + (j ? -0.008 : 0.018), cz + Math.sin(j * 1.57 + a) * (j ? 0.042 : 0)], sway: rise(0.04) });
      }
    }
  } else if (crop === 'corn') {
    // 번개옥수수: 키 큰 대와 휘어진 잎, 다 자라면 껍질 사이로 알이 번갯빛으로 빛난다
    const big = stage === 2, H = big ? 0.86 : 0.42;
    for (const [x, z] of corners) {
      bits.push({ g: cyl(0.012, 0.022, H, 6), c: (_x, y) => C('#6f8f3a').lerp(C('#c9d46a'), y), p: [x, H / 2, z], sway: rise(0.05) });
      for (let k = 0; k < (big ? 7 : 5); k++) bits.push({ g: leaf(big ? 0.4 : 0.26, 0.036, big ? 0.24 : 0.12), c: green(0.15 + r() * 0.45), p: [x, H * (0.12 + k * 0.11), z], r: [0, k * 2.6 + r() * 0.4, 0], sway: rise(0.06) });
      if (!big) continue;
      for (let k = 0; k < 5; k++) bits.push({ g: cyl(0.003, 0.004, 0.14, 4), c: '#e8c878', p: [x + Math.cos(k * 1.26) * 0.025, H + 0.05, z + Math.sin(k * 1.26) * 0.025], r: [Math.sin(k * 1.26) * 0.4, 0, -Math.cos(k * 1.26) * 0.4], sway: rise(0.05) });
      const a = Math.atan2(z, x) + 0.6, e = [x + Math.cos(a) * 0.055, H * 0.62, z + Math.sin(a) * 0.055] as const, lean = [Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32] as [number, number, number];
      const ear = new THREE.CapsuleGeometry(0.036, 0.13, 4, LITE ? 8 : 14, 12), q = ear.attributes.position;
      if (!LITE) for (let j = 0; j < q.count; j++) { const n = 1 + 0.12 * Math.abs(Math.sin(Math.atan2(q.getZ(j), q.getX(j)) * 5) * Math.sin(q.getY(j) * 130)); q.setXYZ(j, q.getX(j) * n, q.getY(j), q.getZ(j) * n); }
      ear.computeVertexNormals();
      bits.push({ g: ear, c: (_x, y) => C('#ffb21e').lerp(C('#fff27a'), THREE.MathUtils.clamp((y - e[1]) * 7 + 0.4, 0, 1)).multiplyScalar(1.7), p: [e[0], e[1] + 0.03, e[2]], r: lean });
      for (let j = 0; j < 4; j++) bits.push({ g: leaf(0.15, 0.05, -0.05), c: green(0.55 + r() * 0.3), p: [e[0], e[1] - 0.08, e[2]], r: [lean[0], j * 1.57 + a, lean[2]] });
    }
  } else if (crop === 'grape') {
    // 천둥포도: 낮은 나무 시렁을 탄 덩굴, 다 자라면 속에서 보랏빛이 비치는 송이가 매달린다
    const big = stage === 2, H = big ? 0.62 : 0.44;
    for (const s of [-1, 1]) bits.push({ g: cyl(0.018, 0.024, H + 0.05, 6), c: '#7a5a3c', p: [s * 0.36, H / 2, 0] });
    bits.push({ g: cyl(0.012, 0.012, 0.78, 5), c: '#8a6a48', p: [0, H, 0], r: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) bits.push({ g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[s * 0.1, 0, 0.03], [s * 0.16, H * 0.4, -0.03], [s * 0.1, H * 0.8, 0.03], [s * 0.26, H + 0.02, 0]].map((v) => new THREE.Vector3(...v as [number, number, number]))), 10, 0.013, 5), c: '#5c4630' });
    const n = big ? 20 : 11;
    for (let k = 0; k < n; k++) {
      const g = new THREE.CircleGeometry(1, 10), p = g.attributes.position;
      for (let j = 1; j < p.count; j++) { const t = Math.atan2(p.getY(j), p.getX(j)), w = 0.8 + 0.2 * Math.cos(t * 5); p.setXYZ(j, p.getX(j) * w, p.getY(j) * w, 0.2 * Math.cos(t * 5)); }
      g.computeVertexNormals();
      bits.push({ g, c: green(r() * 0.5).lerp(C('#5a4a8a'), r() * 0.25), s: 0.065 + r() * 0.03, p: [-0.36 + (k / (n - 1)) * 0.72, H + (r() - 0.35) * 0.12, (r() - 0.5) * 0.2], r: [-0.9 + r() * 0.9, r() * 1.4 - 0.7, r() * 6], sway: 0.012 });
    }
    if (big) for (const [x, z, long] of [[-0.23, 0.06, 5], [0.02, -0.03, 6], [0.24, 0.05, 5]]) for (let row = 0; row < long; row++) {
      const m = Math.max(1, Math.round(5 * (1 - row / long))), d = m > 1 ? 0.046 * (1 - row / long) + 0.012 : 0;
      for (let j = 0; j < m; j++) {
        const a = (j / m) * 6.283 + row, y = H - 0.08 - row * 0.05;
        bits.push({ g: sphere(8), c: (_x, py) => C('#3a1f9a').lerp(C('#a878ff'), THREE.MathUtils.clamp((py - y) * 14 + 0.45, 0, 1)).multiplyScalar(row % 3 === 1 && j === 0 ? 2.4 : 1.15), s: 0.031, p: [x + Math.cos(a) * d, y, z + Math.sin(a) * d], sway: 0.008 });
      }
    }
  } else {
    // 빙하꽃: 서리 돋은 얼음 결정 사이에서 겹꽃잎이 활짝 핀다. 가운데는 스스로 빛난다
    const big = stage === 2, spots = [[-0.2, 0.44, 0.16], [0.2, 0.36, 0.06], [-0.02, 0.29, -0.24]];
    for (const [x, tall, z] of spots) {
      const H = big ? tall : tall * 0.5;
      bits.push({ g: cyl(0.009, 0.014, H, 5), c: '#4f9fa0', p: [x, H / 2, z], sway: rise(0.08) });
      for (let k = 0; k < 5; k++) { // 밑동의 얼음 결정
        const a = k * 1.26 + r();
        bits.push({ g: new THREE.OctahedronGeometry(1, 0), c: C('#6fc4dc').lerp(C('#f4fdff'), r() * 0.7), s: [0.022, 0.05 + r() * 0.045, 0.022], p: [x + Math.cos(a) * 0.05, 0.05, z + Math.sin(a) * 0.05], r: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6] });
      }
      const ring = (n: number, long: number, open: number, from: string, off: number) => {
        for (let k = 0; k < n; k++) {
          const a = (k / n) * 6.28 + off;
          bits.push({ g: new THREE.OctahedronGeometry(1, 0).scale(long * 0.33, long, 0.012).translate(0, long * 0.85, 0).rotateX(open), c: C(from).lerp(C('#ffffff'), (k % 2) * 0.35), p: [x, H, z], r: [0, -a + Math.PI / 2, 0], sway: rise(0.08) });
        }
      };
      if (!big) { ring(4, 0.05, 0.25, '#7fd4f4', 0); continue; }
      ring(8, 0.1, 1.15, '#58bdf0', 0);
      ring(5, 0.075, 0.6, '#b4ecff', 0.3);
      bits.push({ g: sphere(8), c: C('#fff2b8').multiplyScalar(1.8), s: 0.026, p: [x, H + 0.035, z], sway: rise(0.08) });
    }
  }
  return bits;
};
// 밭의 작물: 모양이 같은 것은 한 번에 그린다. 바뀐 것이 있을 때만 draw를 부른다
export type Crop = { crop: string; stage: number; x: number; z: number; wide: number; tall: number };
export const createCropField = () => {
  const group = new THREE.Group(), meshes = new Map<string, Crowd>(), m = new THREE.Matrix4();
  const draw = (crops: Crop[]) => {
    const kinds = new Map<string, Crop[]>();
    for (const c of crops) {
      const name = c.stage === 0 ? 'sprout' : c.crop + c.stage, n = KINDS[name], key = n ? `${name}|${pick(c.x, c.z) % n}` : name;
      for (const k of n && !LITE ? [`${key}|near`, `${key}|far`] : [key]) kinds.has(k) ? kinds.get(k)!.push(c) : kinds.set(k, [c]);
    }
    for (const [key, o] of meshes) o.visible = kinds.has(key);
    for (const [key, list] of kinds) {
      const [, kind, range] = key.split('|');
      if (!cropGeos.has(key)) cropGeos.set(key, join(cropBits(list[0].crop, list[0].stage, Number(kind ?? 0), range === 'far')));
      let o = meshes.get(key);
      if (!o || o.instanceMatrix.count < list.length) { // 자리가 모자랄 때만 새로 만든다
        if (o) group.remove(o), o.dispose();
        meshes.set(key, o = new Crowd(cropGeos.get(key)!, leafy, list.length));
        Object.assign(o, { castShadow: true, receiveShadow: true, customDepthMaterial: leafy.userData.depth, range: range === 'near' ? -look.cropNear : range ? look.cropNear : 0 });
        group.add(o);
      }
      o.total = list.length;
      // 모양이 여러 벌인 것은 칸마다 네 방향 가운데 하나로 돌려 놓는다
      list.forEach((c, i) => o.setMatrixAt(i, m.makeRotationY(kind ? (pick(c.z, c.x) % 4) * (Math.PI / 2) : 0).scale(size.set(c.wide, c.tall, c.wide)).setPosition(c.x, 0, c.z)));
    }
  };
  return { group, draw, cull: (camera: THREE.Camera, sun: THREE.DirectionalLight) => meshes.forEach((o) => o.cull(camera, sun)) };
};
const size = new THREE.Vector3(), pick = (x: number, z: number) => Math.floor(noise2(x * 7.3 + 31, z * 5.9 + 17) * 997);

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

// 수확할 때 머리 위로 들어 보이는 작물 하나
export const cropPrize = (crop: string) => {
  const bits: Bit[] = [];
  if (crop === 'wheat') for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283, t = i ? 0.22 : 0;
    const [dx, dz] = [Math.cos(a) * t, Math.sin(a) * t];
    bits.push({ g: cyl(0.006, 0.006, 0.34, 5), c: '#c99a3c', p: [dx * 0.17, 0, dz * 0.17], r: [dz, 0, -dx] });
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) bits.push({ g: new THREE.OctahedronGeometry(1, 0), c: palette.wheat, s: [0.017, 0.03, 0.014], p: [dx * (0.36 + k * 0.03) + s * 0.014, 0.17 + k * 0.03, dz * (0.36 + k * 0.03)], r: [dz, a, -dx + s * 0.3] });
  } else if (crop === 'carrot') {
    bits.push({ g: new THREE.LatheGeometry([[0, -0.2], [0.02, -0.17], [0.05, -0.05], [0.066, 0.05], [0.05, 0.09], [0, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 18), c: (_x, y) => C(palette.orange).multiplyScalar(0.9 + 0.16 * Math.sin(y * 110)) });
    for (let i = 0; i < 9; i++) bits.push({ g: leaf(0.22, 0.026, 0.05), c: C(palette.grassDark).lerp(C('#a6d64a'), (i % 3) * 0.25), p: [0, 0.08, 0], r: [-0.5, i * 0.7, 0] });
  } else if (crop !== 'pumpkin') {
    // 다른 땅 작물: 작물 색의 열매 모양(대추는 송이, 빙하꽃은 결정)
    const color = (crops as Record<string, { color: string }>)[crop].color;
    if (crop === 'iceflower') for (let i = 0; i < 6; i++) bits.push({ g: new THREE.OctahedronGeometry(1, 0), c: C(color).lerp(C('#ffffff'), (i % 2) * 0.4), s: [0.03, 0.1, 0.015], p: [0, 0, 0], r: [Math.sin(i * 1.05) * 1.1, 0, -Math.cos(i * 1.05) * 1.1] });
    else if (crop === 'cotton') for (let i = 0; i < 6; i++) bits.push({ g: sphere(12), c: (_x, y) => C('#a9bdd8').lerp(C('#ffffff'), THREE.MathUtils.smoothstep(y, -0.05, 0.05)), s: 0.062 + (i % 3) * 0.012, p: [Math.cos(i * 1.26) * (i ? 0.075 : 0), i ? 0 : 0.045, Math.sin(i * 1.26) * (i ? 0.075 : 0)] });
    else if (crop === 'grape') for (let i = 0; i < 16; i++) bits.push({ g: sphere(10), c: (_x, y) => C('#3a1f9a').lerp(C('#a878ff'), THREE.MathUtils.clamp(y * 3 + 0.5, 0, 1)), s: 0.04, p: [Math.cos(i * 2.4) * 0.065 * (1 - i / 18), 0.09 - i * 0.014, Math.sin(i * 2.4) * 0.065 * (1 - i / 18)] });
    else if (crop === 'date') for (let i = 0; i < 6; i++) bits.push({ g: sphere(10), c: C(color).lerp(C('#e0902c'), (i % 3) * 0.2), s: [0.04, 0.055, 0.04], p: [Math.cos(i) * 0.05, -Math.floor(i / 2) * 0.05, Math.sin(i) * 0.05] });
    else if (crop === 'melon') bits.push({ g: sphere(24), c: (_x, y, z) => C('#1f5a24').lerp(C('#8fcf5a'), Math.abs(Math.sin(Math.atan2(z, y) * 6)) ** 8 * 0.8), s: [0.2, 0.16, 0.16] }, { g: cyl(0.008, 0.014, 0.07, 6), c: '#6d7a34', p: [0.215, 0.02, 0], r: [0, 0, -1.2] });
    else {
      // 옆모습 윤곽을 돌려 만든 열매 위에 씨·비늘·알·잎을 얹는다
      const shape: Record<string, [number, number][]> = {
        cactus: [[0, -0.1], [0.045, -0.09], [0.072, -0.03], [0.07, 0.04], [0.048, 0.085], [0.034, 0.083], [0, 0.07]],
        pepper: [[0, -0.15], [0.012, -0.13], [0.03, -0.05], [0.04, 0.04], [0.036, 0.075], [0, 0.085]],
        yam: [[0, -0.17], [0.018, -0.155], [0.05, -0.1], [0.075, -0.01], [0.064, 0.07], [0.028, 0.135], [0, 0.16]],
        dragon: [[0, -0.11], [0.055, -0.09], [0.088, -0.02], [0.082, 0.05], [0.045, 0.1], [0, 0.11]],
        berry: [[0, -0.1], [0.03, -0.085], [0.062, -0.03], [0.074, 0.025], [0.052, 0.058], [0, 0.066]],
        cabbage: [[0, -0.09], [0.06, -0.08], [0.095, -0.01], [0.08, 0.06], [0.035, 0.095], [0, 0.1]],
        corn: [[0, -0.15], [0.042, -0.14], [0.052, -0.06], [0.047, 0.05], [0.026, 0.13], [0, 0.155]],
      };
      const side = new THREE.CatmullRomCurve3(shape[crop].map(([x, y]) => new THREE.Vector3(x, y, 0))), g = new THREE.LatheGeometry(side.getPoints(LITE ? 10 : 34).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y)), LITE ? 12 : 40);
      const p = g.attributes.position, at = (y: number, a: number, k = 1): [number, number, number] => { // 껍질 위의 한 점
        const [i, q] = shape[crop].flatMap((s, j, all) => (all[j + 1] && y >= s[1] && y <= all[j + 1][1] ? [[j, (y - s[1]) / (all[j + 1][1] - s[1])]] : []))[0] ?? [0, 0], r = THREE.MathUtils.lerp(shape[crop][i][0], shape[crop][i + 1][0], q) * k;
        return [Math.sin(a) * r, y, Math.cos(a) * r];
      };
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], a = Math.atan2(x, z);
        if (crop === 'pepper') p.setX(i, x + 0.05 * ((y - 0.08) / 0.2) ** 2); // 끝이 휜 고추
        if (crop === 'yam') p.setXYZ(i, x * (1 + 0.1 * Math.sin(a * 2 + y * 30)) + 0.025 * Math.sin(y * 14), y, z * (1 + 0.08 * Math.sin(a * 3 + y * 40)));
        if (crop === 'corn') { const k = 1 + 0.07 * Math.abs(Math.cos(a * 7)) * Math.abs(Math.cos(y * 150)); p.setXYZ(i, x * k, y, z * k); } // 알알이
      }
      g.computeVertexNormals();
      const tint: Record<string, (x: number, y: number, z: number) => THREE.Color> = {
        cactus: (_x, y) => C('#c4245c').lerp(C('#f0803c'), THREE.MathUtils.smoothstep(y, 0.02, 0.09)),
        pepper: (_x, y) => C('#c41810').lerp(C('#f0401c'), THREE.MathUtils.smoothstep(y, -0.1, 0.06)),
        yam: (x, y) => C('#7a2fa0').lerp(C('#c070d8'), 0.35 + 0.35 * Math.sin(y * 95 + x * 30)),
        dragon: (_x, y) => C('#e02a80').lerp(C('#ff6aa8'), THREE.MathUtils.smoothstep(y, -0.08, 0.08)),
        berry: (_x, y) => C('#f04a70').lerp(C('#ffc4d4'), THREE.MathUtils.smoothstep(y, -0.02, 0.066)),
        cabbage: (_x, y) => C('#7fcab0').lerp(C('#e4fbf0'), THREE.MathUtils.smoothstep(y, -0.06, 0.08)),
        corn: (x, y, z) => C('#e8960c').lerp(C('#ffe04a'), Math.abs(Math.cos(Math.atan2(x, z) * 7)) * Math.abs(Math.cos(y * 150))),
      };
      bits.push({ g, c: tint[crop] });
      const green = (k: number) => C(palette.grassDark).lerp(C('#a6d64a'), (k % 3) * 0.25);
      if (crop === 'cactus') for (let i = 0; i < 22; i++) bits.push({ g: sphere(6), c: '#ffe9b0', s: 0.0055, p: at(-0.07 + ((i * 7) % 22) * 0.0065, i * 2.4, 1.01) });
      if (crop === 'berry') for (let i = 0; i < 30; i++) bits.push({ g: sphere(6), c: '#fff0b8', s: [0.004, 0.007, 0.004], p: at(-0.08 + i * 0.0042, i * 2.4, 1.01) });
      if (crop === 'berry') for (let i = 0; i < 7; i++) bits.push({ g: leaf(0.085, 0.022, 0.09), c: green(i), p: [0, 0.055, 0], r: [0.2, i * 0.9, 0] });
      if (crop === 'pepper') bits.push({ g: sphere(12), c: '#4f8a2a', s: [0.04, 0.018, 0.04], p: [0, 0.08, 0] }, { g: cyl(0.007, 0.012, 0.075, 7), c: '#4f8a2a', p: [0.012, 0.115, 0], r: [0, 0, -0.35] });
      if (crop === 'dragon') for (let i = 0; i < 20; i++) { const a = i * 2.4, y = -0.075 + i * 0.0088; bits.push({ g: leaf(0.07, 0.016, -0.02), c: (_x, yy) => C('#ff5a9c').lerp(C('#8fd04a'), THREE.MathUtils.smoothstep(yy, y + 0.015, y + 0.05)), p: at(y, a, 0.94), r: [0.15, a, 0] }); }
      if (crop === 'cabbage') for (let i = 0; i < 11; i++) { const a = i * 2.4, k = i / 11; bits.push({ g: new THREE.SphereGeometry(1, seg(16), seg(10), -0.85, 1.7, 0.5, 1.75).rotateY(-Math.PI / 2 + Math.PI), c: (x, y, z) => C('#4fa588').lerp(C('#d6f7e6'), THREE.MathUtils.smoothstep(y, -0.05, 0.1)).multiplyScalar(0.92 + 0.12 * Math.sin(Math.atan2(x, z) * 24)), s: [0.1 + k * 0.03, 0.105 - k * 0.02, 0.1 + k * 0.03], p: [Math.sin(a) * 0.012 * i * 0.4, -0.004 - k * 0.012, Math.cos(a) * 0.012 * i * 0.4], r: [k * 0.35, a, 0] }); }
      if (crop === 'corn') for (let i = 0; i < 5; i++) bits.push({ g: leaf(0.25, 0.05, 0.02 + (i % 2) * 0.05), c: green(i), p: [0, -0.16, 0], r: [-0.42 + (i % 2) * 0.1, i * 1.257 + 0.6, 0] });
    }
  } else {
    const g = new THREE.SphereGeometry(1, LITE ? 20 : 48, LITE ? 8 : 24), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const rib = 1 - 0.13 * Math.abs(Math.cos(Math.atan2(p.getZ(k), p.getX(k)) * 5)) ** 6; p.setXYZ(k, p.getX(k) * rib, p.getY(k) * 0.78, p.getZ(k) * rib); }
    g.computeVertexNormals();
    bits.push({ g, c: palette.orange, s: 0.19 }, { g: cyl(0.02, 0.034, 0.09, 7), c: '#6d7a34', p: [0, 0.17, 0], r: [0.2, 0, 0.25] });
  }
  return solid(join(bits), main);
};

// 갈매기
export const createGulls = (scene: THREE.Scene, count = 5) => {
  const m = paint({ side: THREE.DoubleSide }), pieces: Piece[] = [], all = new THREE.Group();
  const wing = (s: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.12, s * 0.5, 0.05, -0.1, 0, 0, 0.12, s * 0.5, 0.05, -0.1, s * 0.5, 0.05, 0.07, 0, 0, 0.12, s * 0.5, 0.05, -0.1, s * 1.15, -0.03, 0.12, s * 0.5, 0.05, 0.07], 3));
    g.computeVertexNormals();
    return join([{ g, c: (x) => C(Math.abs(x) > 0.9 ? '#3a3a40' : '#e9edf0') }]);
  };
  const birds = Array.from({ length: count }, (_, i) => {
    const [b, l, r] = [0, 1, 2].map(() => new THREE.Group());
    pieces.push({ bone: b, m, g: join([{ g: sphere(10), c: '#f4f6f7', s: [0.09, 0.08, 0.3] }, { g: new THREE.ConeGeometry(0.02, 0.1, 6), c: palette.orange, p: [0, 0, 0.33], r: [Math.PI / 2, 0, 0] }]) }, { bone: l, m, g: wing(-1) }, { bone: r, m, g: wing(1) });
    all.add(b.add(l, r));
    return { b, l, r, a: i * 1.3, R: 12 + i * 4, y: 7 + (i % 3) * 1.8, sp: 0.16 - i * 0.012 };
  });
  scene.add(all, ...fuse(all, pieces, 1e4).meshes.map((o) => Object.assign(o, { castShadow: false, receiveShadow: false }))); // 다섯 마리를 한 번에 그린다
  return (t: number) => birds.forEach(({ b, l, r, a, R, y, sp }, i) => {
    const k = a + t * sp;
    b.position.set(Math.cos(k) * R + 3, y + Math.sin(t * 0.7 + i) * 0.5, Math.sin(k) * R - 26);
    b.rotation.set(0, -k, 0.25);
    const f = Math.sin(t * 5 + i * 2) * (0.2 + 0.35 * Math.max(0, Math.sin(t * 0.6 + i * 1.9)));
    l.rotation.z = -f; r.rotation.z = f;
  });
};
