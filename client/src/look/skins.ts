import * as THREE from 'three';
import type { SkinId } from '../../../shared/skins';
import { ball, C, cyl, grow, rbox, strand, tone, turned, Z, type Armor, type Suit, type V3 } from './character';
import { rng, type Bit } from './common';
import { seg } from './lite';
import { suitOf } from './suits';

// 스킨 6종: 같은 몸에 옷 색·머리·모자·등에 멘 것만 바꾼다(키와 크기는 모두 같다). 명세 2-1장
type Paint = THREE.ColorRepresentation;
export type Outfit = { suit: (tier: Armor) => Suit; shirt: Paint; trouser: Paint; boot: Paint; hand?: Paint; hoe?: boolean; bangs?: false; hat: () => Bit[]; torso: () => Bit[]; arm?: (s: number) => Bit[]; leg?: (s: number) => Bit[] };

const S: V3 = [1, 1, Z];
const TAU = Math.PI * 2;
const ring = (R: number, r: number, y: number, c: Bit['c'], tilt = 0, s: V3 = [1, 1, 1], n = 40): Bit => ({ g: new THREE.TorusGeometry(R, r, seg(8, 4), seg(n)), c, s, p: [0, y, 0], r: [Math.PI / 2 + tilt, 0, 0] });
// 몸통을 두르는 옷. open은 앞이 벌어진 정도, 0이면 앞까지 막힌다
const coat = (k: number, y0: number, y1: number, open: number, from: Paint, to: Paint): Bit => ({ g: turned(grow(k, y0, y1), open, TAU - open * 2, 36), c: tone(C(from), C(to), y0, y1), s: S });
// 허리 아래로 퍼지는 옷자락
const skirt = (open: number, low: number, wide: number, from: Paint, to: Paint): Bit => ({ g: turned([[0.196, 0.075], [0.21, 0.0], [wide, low]], open, TAU - open * 2, 36), c: tone(C(from), C(to), low, 0.07), s: S });
const straps = (c: Paint): Bit[] => [-1, 1].map((s): Bit => ({ g: strand([[s * 0.09, 0.08, -0.15], [s * 0.18, 0.13, 0.0], [s * 0.165, 0.27, 0.12], [s * 0.125, 0.40, 0.095], [s * 0.115, 0.46, -0.02], [s * 0.1, 0.38, -0.16]], 0.02, 0.5, 0.9), c }));
const button = (x: number, y: number, z: number, c: Paint, r = 0.014): Bit => ({ g: ball(8), c, s: [r, r, r * 0.6], p: [x, y, z] });
const weave = (a: Paint, b: Paint, n: number) => (x: number, y: number, z: number) => C(a).lerp(C(b), (0.5 + 0.5 * Math.sin(Math.atan2(z + 0.25, x) * n)) * (0.5 + 0.5 * Math.sin(y * 150)));

const list: Record<SkinId, Omit<Outfit, 'suit'>> = {
  // 밀짚 농부: 챙 넓은 밀짚모자, 멜빵바지, 당근과 밀이 꽂힌 바구니
  farmer: {
    shirt: '#a9c46a', trouser: '#4a6f9c', boot: '#6b4526', hoe: true,
    hat: () => {
      const straw = (x: number, _y: number, z: number) => C('#f0d083').lerp(C('#c6963f'), 0.5 + 0.5 * Math.sin(Math.hypot(x, z + 0.02) * 150));
      const R: V3 = [-0.16, 0, 0.04];
      return [
        { g: turned([[0.4, 0.035], [0.47, 0.01], [0.56, -0.02], [0.655, -0.075]], 0, TAU, 44), c: straw, p: [0, 0.44, -0.02], r: R },
        { g: turned([[0.001, 0.31], [0.16, 0.3], [0.29, 0.245], [0.37, 0.13], [0.405, 0.03]], 0, TAU, 40), c: (_x, y) => C('#f3d68c').lerp(C('#cfa04a'), 0.5 + 0.5 * Math.sin(y * 170)), p: [0, 0.44, -0.02], r: R },
        { g: turned([[0.4, 0.0], [0.41, 0.05], [0.397, 0.095]], 0, TAU, 40), c: '#5f8f3e', p: [0, 0.445, -0.02], r: R },
        { g: ball(10), c: '#ffd34d', s: [0.03, 0.03, 0.02], p: [0.24, 0.5, 0.3] },
        ...Array.from({ length: 7 }, (_, i): Bit => ({ g: ball(8), c: '#fffaf0', s: [0.026, 0.026, 0.012], p: [0.24 + Math.cos(i * 0.9) * 0.042, 0.5 + Math.sin(i * 0.9) * 0.042, 0.298], r: [0, 0.7, 0] })),
      ];
    },
    torso: () => {
      const denim = C('#4a6f9c'), bits: Bit[] = [
        coat(0.012, 0, 0.2, 0, '#3b5a82', '#5a82b2'),
        { g: rbox(0.21, 0.2, 0.03, 0.02), c: denim, p: [0, 0.26, 0.142], r: [-0.06, 0, 0] },
        { g: rbox(0.11, 0.075, 0.02, 0.012), c: '#6a93c2', p: [0, 0.255, 0.162], r: [-0.06, 0, 0] },
        ...straps('#3b5a82'), button(-0.085, 0.335, 0.158, '#ffd76a', 0.018), button(0.085, 0.335, 0.158, '#ffd76a', 0.018),
        // 바구니
        { g: turned([[0.11, 0.04], [0.15, 0.12], [0.165, 0.3], [0.17, 0.36]], 0, TAU, 28), c: weave('#d9a860', '#8a5c2c', 18), p: [0, 0.02, -0.29], s: [1.05, 1, 0.78] },
        { ...ring(0.172, 0.017, 0.38, '#b07c3e'), p: [0, 0.38, -0.29], s: [1.05, 0.78, 1] },
        { g: ball(16), c: '#5a3a20', s: [0.165, 0.03, 0.12], p: [0, 0.36, -0.29] },
      ];
      for (const [x, z, a] of [[-0.09, -0.27, 0.3], [-0.02, -0.33, 0.05], [0.06, -0.26, -0.12]]) bits.push(
        { g: strand([[x, 0.34, z], [x - a * 0.12, 0.44, z], [x - a * 0.2, 0.5, z]], 0.045, 1, 0.5), c: '#f08a2c' },
        ...[-0.5, 0, 0.5].map((k): Bit => ({ g: strand([[x - a * 0.2, 0.49, z], [x - a * 0.24 + k * 0.05, 0.56, z], [x - a * 0.26 + k * 0.13, 0.62, z - 0.01]], 0.018, 0.5, 0.1), c: '#5fae3a' })));
      for (const [x, z] of [[0.11, -0.33], [0.13, -0.28], [0.09, -0.36]]) bits.push({ g: cyl(0.006, 0.006, 0.26, 6), c: '#d8b04a', p: [x, 0.48, z], r: [0, 0, -0.15] }, { g: ball(10), c: '#f2c14e', s: [0.022, 0.06, 0.022], p: [x + 0.022, 0.64, z], r: [0, 0, -0.15] });
      return bits;
    },
  },
  // 항구 낚시꾼: 찌를 꽂은 벙거지, 노란 비옷, 물고기 바구니와 뜰채
  angler: {
    shirt: '#e8eef0', trouser: '#2f4a66', boot: '#e8a92c',
    hat: () => [
      { g: turned([[0.001, 0.29], [0.2, 0.285], [0.33, 0.23], [0.385, 0.08], [0.4, 0.0], [0.47, -0.06], [0.545, -0.12]], 0, TAU, 44), c: (_x, y) => C('#2f6f80').lerp(C('#57a3ab'), THREE.MathUtils.smoothstep(y, 0.4, 0.7)), p: [0, 0.46, -0.02], r: [-0.12, 0, 0] },
      { ...ring(0.396, 0.012, 0.49, '#f2e6c8', -0.12), p: [0, 0.49, -0.02] },
      // 찌와 낚싯바늘
      { g: ball(14), c: (_x, y) => C(y > 0.535 ? '#f0463c' : '#fffaf0'), s: 0.042, p: [0.2, 0.535, 0.345] }, { g: cyl(0.006, 0.006, 0.08, 6), c: '#3a2a1e', p: [0.2, 0.59, 0.345] },
      { g: strand([[-0.16, 0.55, 0.37], [-0.17, 0.5, 0.385], [-0.2, 0.48, 0.375], [-0.215, 0.515, 0.36]], 0.009, 1, 0.4), c: '#d6dde2' },
    ],
    torso: () => {
      const y = '#ffc83a', bits: Bit[] = [
        coat(0.024, 0, 0.44, 0.1, '#d9931a', y), skirt(0.1, -0.09, 0.245, '#c9820f', '#e5a524'),
        ...[0.08, 0.17, 0.26, 0.35].map((h) => button(0.035, h, 0.172 - Math.max(0, h - 0.3) * 0.2, '#6a4a2a', 0.016)),
        { g: rbox(0.09, 0.06, 0.02, 0.012), c: '#e09c1c', p: [-0.115, 0.13, 0.135], r: [0, -0.65, 0] },
        ...straps('#7a5230'),
        // 물고기 바구니: 꼬리가 나와 있다
        { g: rbox(0.28, 0.2, 0.16, 0.06), c: weave('#c89a58', '#7d5228', 24), p: [0, 0.2, -0.25] }, { g: rbox(0.3, 0.05, 0.18, 0.02), c: '#8a5a30', p: [0, 0.31, -0.25] },
        { g: rbox(0.06, 0.07, 0.02, 0.01), c: '#5a3a20', p: [0, 0.27, -0.34] },
        { g: strand([[-0.06, 0.3, -0.25], [-0.09, 0.4, -0.25], [-0.1, 0.46, -0.25]], 0.045, 0.4, 0.35), c: '#7fb8d8' },
        ...[-1, 1].map((s): Bit => ({ g: strand([[-0.1, 0.45, -0.25], [-0.1 + s * 0.035, 0.5, -0.25], [-0.1 + s * 0.07, 0.54, -0.25]], 0.022, 0.3, 0.2), c: '#4f8fb8' })),
        // 뜰채
        { g: cyl(0.012, 0.014, 0.75, 8), c: '#a87440', p: [0.13, 0.32, -0.36], r: [0, 0, -0.32] },
        { g: new THREE.TorusGeometry(0.105, 0.011, seg(6, 4), seg(24)), c: '#6a4a2c', p: [0.275, 0.77, -0.36] },
        { g: turned([[0.001, 0], [0.05, 0.02], [0.09, 0.08], [0.103, 0.16]], 0, TAU, 16), flat: true, c: (x, yy) => C(Math.sin(x * 110) * Math.sin(yy * 110) > 0 ? '#f6f2e4' : '#b9c8c4'), p: [0.275, 0.77, -0.5], r: [Math.PI / 2, 0, 0] },
      ];
      return bits;
    },
    arm: (s) => [{ g: turned([[0.092, 0.03], [0.092, -0.07], [0.086, -0.15]], 0, TAU, 18), c: '#ffc83a' }, { g: ball(14), c: '#ffc83a', s: [0.09, 0.085, 0.09], p: [s * 0.004, 0.015, 0] }, ring(0.082, 0.014, -0.15, '#e09c1c', 0, [1, 1, 1], 20)],
  },
  // 바다 해적: 삼각 모자와 안대, 금단추 외투, 보물 상자
  pirate: {
    shirt: '#f3e6cb', trouser: '#2c2836', boot: '#2a1c18',
    hat: () => {
      // 챙을 세 군데서 접어 올린다. 뾰족한 곳은 앞과 뒤 양옆
      const lift = (x: number, z: number, R: number) => Math.max(0, R - 0.4) * (0.5 - 0.5 * Math.cos(3 * Math.atan2(x, z))) * 1.15;
      const g = turned([[0.39, 0.02], [0.45, 0.0], [0.53, -0.005], [0.62, 0.0]], 0, TAU, 60), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const [x, z] = [p.getX(i), p.getZ(i)], up = lift(x, z, Math.hypot(x, z)), k = 1 - up * 0.75; p.setXYZ(i, x * k, p.getY(i) + up, z * k); }
      g.computeVertexNormals();
      const edge = Array.from({ length: 49 }, (_, i) => { const a = (i / 48) * TAU, [x, z] = [Math.sin(a) * 0.62, Math.cos(a) * 0.62], up = lift(x, z, 0.62), k = 1 - up * 0.75; return new THREE.Vector3(x * k, up, z * k); });
      const trim = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge.slice(0, 48), true), seg(96, 40), 0.013, seg(6, 4), true);
      const at = { p: [0, 0.475, -0.02] as V3, r: [-0.12, 0, 0] as V3 };
      return [
        { g, c: (_x, y) => C('#1c1a22').lerp(C('#3a3444'), THREE.MathUtils.smoothstep(y, 0.45, 0.75)), ...at },
        { g: turned([[0.001, 0.26], [0.18, 0.25], [0.31, 0.19], [0.375, 0.08], [0.395, 0.0]], 0, TAU, 36), c: '#26222c', ...at },
        { g: trim, c: '#f2c14e', ...at },
        // 흰 깃털
        ...[0, 1, 2].map((k): Bit => ({ g: strand([[-0.33, 0.56, 0.02 - k * 0.04], [-0.42, 0.72, -0.08 - k * 0.05], [-0.36, 0.84 - k * 0.05, -0.24 - k * 0.07]], 0.05, 0.3, 0.05), c: (_x, y) => C('#fff6e4').lerp(C('#e0564a'), THREE.MathUtils.smoothstep(y, 0.72, 0.85)) })),
        // 안대
        { g: ball(16), c: '#17151a', s: [0.075, 0.082, 0.03], p: [0.12, 0.275, 0.283], r: [0, 0.38, 0] },
        { g: strand([[0.1, 0.32, 0.3], [-0.06, 0.375, 0.305], [-0.22, 0.4, 0.235], [-0.33, 0.4, 0.06]], 0.013, 0.5, 0.8), c: '#17151a' }, { g: strand([[0.16, 0.3, 0.27], [0.27, 0.32, 0.18], [0.335, 0.33, 0.04]], 0.013, 0.5, 0.8), c: '#17151a' },
      ];
    },
    torso: () => {
      const gold = '#f2c14e', bits: Bit[] = [
        coat(0.024, 0.03, 0.44, 0.42, '#6a1f2c', '#a8353c'), skirt(0.42, -0.2, 0.27, '#4f1622', '#7a2430'),
        ...[-1, 1].flatMap((s): Bit[] => [
          { g: strand([[s * 0.093, 0.04, 0.155], [s * 0.092, 0.2, 0.162], [s * 0.095, 0.33, 0.152], [s * 0.1, 0.43, 0.11]], 0.015, 0.8, 0.7), c: gold },
          ...[0.1, 0.18, 0.26, 0.34].map((h) => button(s * 0.128, h, 0.148 - Math.max(0, h - 0.28) * 0.35, gold, 0.015)),
        ]),
        ring(0.2, 0.03, 0.05, '#d8a63a', 0, [1, Z, 1]), { g: rbox(0.075, 0.08, 0.02, 0.014), c: gold, p: [0, 0.05, 0.176] }, { g: rbox(0.045, 0.048, 0.024, 0.01), c: '#2a1c18', p: [0, 0.05, 0.177] },
        ...straps('#3a241a'),
        // 보물 상자: 뚜껑 틈으로 금화가 보인다
        { g: rbox(0.34, 0.17, 0.19, 0.02), c: '#7a4a26', p: [0, 0.19, -0.26] },
        { g: new THREE.CylinderGeometry(0.1, 0.1, 0.34, seg(20), 1, false, 0, Math.PI), c: '#8f5a30', p: [0, 0.31, -0.25], r: [0, 0, Math.PI / 2] },
        ...[-0.12, 0.12].flatMap((x): Bit[] => [{ g: rbox(0.035, 0.18, 0.2, 0.01), c: gold, p: [x, 0.19, -0.26] }, { g: new THREE.TorusGeometry(0.1, 0.014, seg(6, 4), seg(16), Math.PI), c: gold, p: [x, 0.31, -0.25], r: [0, Math.PI / 2, 0] }]),
        { g: rbox(0.07, 0.08, 0.03, 0.012), c: gold, p: [0, 0.27, -0.36] }, button(0, 0.265, -0.38, '#2a1c18', 0.013),
      ];
      const r = rng(5);
      for (let i = 0; i < 11; i++) bits.push({ g: cyl(0.028, 0.028, 0.008, 12), c: i % 3 ? '#ffd55a' : '#f0b030', p: [-0.14 + i * 0.028, 0.29 + r() * 0.012, -0.345 - r() * 0.02], r: [0.5 + r(), r() * 3, 0] });
      return bits;
    },
    arm: (s) => [{ g: turned([[0.09, 0.03], [0.09, -0.07], [0.086, -0.16], [0.095, -0.21]], 0, TAU, 18), c: tone(C('#6a1f2c'), C('#a8353c'), -0.2, 0) }, { g: ball(14), c: '#a8353c', s: [0.09, 0.085, 0.09], p: [0, 0.015, 0] }, ring(0.096, 0.017, -0.2, '#f2c14e', 0, [1, 1, 1], 22),
      { g: ball(14), c: '#f2c14e', s: [0.1, 0.03, 0.095], p: [s * 0.012, 0.085, 0], r: [0, 0, -s * 0.3] }],
  },
  // 사막 유목민: 터번과 긴 망토, 물병과 양탄자
  nomad: {
    shirt: '#f6ead0', trouser: '#b4603a', boot: '#8a5a34', bangs: false,
    hat: () => {
      const cloth = (k: number) => C('#fbf2dc').lerp(C('#dcc49a'), k);
      const bits: Bit[] = [{ g: ball(24), c: cloth(0.2), s: [0.375, 0.3, 0.37], p: [0, 0.47, -0.03] }];
      for (const [y, R, r, tx, tz, k] of [[0.45, 0.345, 0.062, 0.1, 0.12, 0.3], [0.48, 0.35, 0.064, 0.06, -0.16, 0.05], [0.55, 0.32, 0.064, 0.02, 0.18, 0.25], [0.61, 0.27, 0.062, -0.04, -0.14, 0.0], [0.68, 0.2, 0.06, 0, 0.12, 0.2]])
        bits.push({ g: new THREE.TorusGeometry(R, r, seg(10, 4), seg(40)), c: (x, _y, z) => cloth(k + 0.12 * Math.sin(Math.atan2(z, x) * 14)), p: [0, y, -0.025], r: [Math.PI / 2 + tx, tz, 0] });
      bits.push({ g: ball(14), c: cloth(0.1), s: [0.12, 0.07, 0.12], p: [0, 0.74, -0.03] },
        { g: ball(16), c: '#2fa8a0', s: [0.045, 0.055, 0.02], p: [0, 0.525, 0.375], r: [-0.15, 0, 0] }, { g: new THREE.TorusGeometry(0.05, 0.011, seg(8, 4), seg(20)), c: '#f2c14e', s: [0.95, 1.15, 1], p: [0, 0.525, 0.372], r: [-0.15, 0, 0] },
        // 옆으로 늘어뜨린 천
        { g: strand([[0.3, 0.46, -0.14], [0.36, 0.3, -0.18], [0.33, 0.1, -0.2], [0.37, -0.04, -0.2]], 0.075, 0.18, 0.5), c: (_x, y) => (Math.abs(y - 0.03) < 0.02 ? C('#c8553a') : cloth(0.15)) });
      return bits;
    },
    torso: () => {
      const hem = (x: number, y: number, z: number) => (y < -0.13 && y > -0.17 ? C('#c8553a') : y < -0.185 ? C('#2f8f93') : C('#c8954e').lerp(C('#e8bf78'), THREE.MathUtils.smoothstep(y, -0.1, 0.4)).multiplyScalar(0.94 + 0.08 * Math.sin(Math.atan2(x, z) * 16)));
      const bits: Bit[] = [
        coat(0.012, 0.05, 0.42, 0.34, '#1f5a6a', '#2f8f93'),
        // 뒤로 늘어진 망토: 주름이 진다
        { g: turned([[0.13, 0.47], [0.2, 0.43], [0.235, 0.3], [0.262, 0.1], [0.3, -0.1], [0.325, -0.22]], 0.95, TAU - 1.9, 60), c: hem, s: S },
        ring(0.197, 0.028, 0.055, '#c8553a', 0, [1, Z, 1]), { g: strand([[0.12, 0.06, 0.15], [0.14, -0.05, 0.17], [0.13, -0.16, 0.165]], 0.035, 0.3, 0.6), c: '#c8553a' },
        // 둘둘 만 양탄자와 가죽 물병
        { g: new THREE.CylinderGeometry(0.075, 0.075, 0.46, seg(22), 22), flat: true, c: (x) => C(['#b8433a', '#f0d9a0', '#2f7f86', '#b8433a', '#e8a13c'][Math.floor(Math.abs(x) * 24) % 5]), p: [0, 0.3, -0.31], r: [0, 0, Math.PI / 2 - 0.24] },
        ...[-0.13, 0.13].map((x): Bit => ({ g: new THREE.TorusGeometry(0.079, 0.012, seg(8, 4), seg(20)), c: '#5a3a20', p: [x, 0.3 + x * 0.24, -0.31], r: [0, Math.PI / 2, 0.24] })),
        { g: turned([[0.001, -0.1], [0.06, -0.085], [0.075, -0.02], [0.05, 0.05], [0.02, 0.085], [0.024, 0.11]], 0, TAU, 20), c: tone(C('#6a3f22'), C('#a86c3c'), 0, 0.15), p: [-0.17, 0.08, -0.29] }, { g: ball(8), c: '#f0d9a0', s: 0.022, p: [-0.17, 0.2, -0.29] },
      ];
      return bits;
    },
  },
  // 화산 광부: 등불 달린 안전모, 불꽃색 조끼, 산소통과 곡괭이
  miner: {
    shirt: '#5a5660', trouser: '#3a3440', boot: '#2c2628', hand: '#d9772c',
    hat: () => [
      { g: new THREE.SphereGeometry(1, seg(36), seg(18), 0, TAU, 0, 1.5), c: (_x, y) => C('#d9880f').lerp(C('#ffc23a'), THREE.MathUtils.smoothstep(y, 0.42, 0.75)), s: [0.405, 0.36, 0.405], p: [0, 0.42, -0.02], r: [-0.14, 0, 0] },
      { g: turned([[0.39, 0.03], [0.44, 0.015], [0.485, -0.02]], 0, TAU, 44), c: '#e09a1c', p: [0, 0.42, -0.02], r: [-0.14, 0, 0], s: [1, 1, 1.08] },
      ...[-0.1, 0, 0.1].map((x): Bit => ({ g: strand([[x, 0.5, 0.37], [x * 1.05, 0.71, 0.2], [x * 1.05, 0.785, -0.05], [x, 0.7, -0.3]], 0.022, 0.8, 0.5), c: '#ffd56a' })),
      { g: cyl(0.075, 0.085, 0.07, 20), c: '#4a4a52', p: [0, 0.545, 0.4], r: [Math.PI / 2 - 0.1, 0, 0] }, { g: ball(18), c: '#fff6c8', s: [0.062, 0.062, 0.03], p: [0, 0.548, 0.437] },
      // 이마에 올린 고글
      ...[-1, 1].flatMap((s): Bit[] => [{ g: new THREE.TorusGeometry(0.066, 0.02, seg(8, 4), seg(22)), c: '#3a3036', p: [s * 0.16, 0.445, 0.37], r: [-0.25, s * 0.42, 0] }, { g: ball(14), c: '#ff9a3c', s: [0.058, 0.058, 0.018], p: [s * 0.16, 0.445, 0.366], r: [-0.25, s * 0.42, 0] }]),
    ],
    torso: () => {
      const bits: Bit[] = [
        coat(0.02, 0.03, 0.43, 0.3, '#b8421c', '#f0782c'),
        ...[0.14, 0.27].map((y) => ({ ...ring(0.207, 0.012, y, '#ffe6a0', 0, [1, Z, 1]) })),
        ...[-1, 1].map((s): Bit => ({ g: strand([[s * 0.062, 0.05, 0.165], [s * 0.062, 0.2, 0.172], [s * 0.064, 0.33, 0.165], [s * 0.07, 0.42, 0.125]], 0.013, 0.8, 0.7), c: '#4a2a20' })),
        ...straps('#3a2c2a'),
        { g: rbox(0.3, 0.05, 0.08, 0.02), c: '#4a4048', p: [0, 0.2, -0.2] },
      ];
      for (const s of [-1, 1]) bits.push({ g: cyl(0.072, 0.072, 0.27, 20), c: tone(C('#8a929c'), C('#d6dde4'), 0.1, 0.4), p: [s * 0.082, 0.24, -0.26] }, { g: ball(16), c: '#d6dde4', s: [0.072, 0.05, 0.072], p: [s * 0.082, 0.375, -0.26] }, { g: ball(16), c: '#8a929c', s: [0.072, 0.04, 0.072], p: [s * 0.082, 0.105, -0.26] },
        { g: cyl(0.075, 0.075, 0.035, 20), c: '#e8602c', p: [s * 0.082, 0.31, -0.26] }, { g: cyl(0.02, 0.02, 0.05, 10), c: '#e0a63c', p: [s * 0.082, 0.435, -0.26] });
      // 곡괭이
      bits.push({ g: cyl(0.014, 0.018, 0.78, 10), c: '#9a6a3c', p: [0.02, 0.32, -0.365], r: [0, 0, -0.6] },
        { g: strand([[0.03, 0.72, -0.365], [0.16, 0.7, -0.365], [0.25, 0.635, -0.365], [0.36, 0.5, -0.365], [0.38, 0.38, -0.365]], 0.034, 0.7, 0.12), c: '#b4bcc6' });
      return bits;
    },
  },
  // 극지 탐험가: 털모자와 두꺼운 외투, 눈신과 침낭
  polar: {
    shirt: '#4f93cc', trouser: '#e6eef4', boot: '#7a5a44', hand: '#c8433c', bangs: false,
    hat: () => {
      const r = rng(9), bits: Bit[] = [
        { g: new THREE.SphereGeometry(1, seg(36), seg(18), 0, TAU, 0, 1.75), c: (_x, y) => C('#2f6fae').lerp(C('#6fb2e2'), THREE.MathUtils.smoothstep(y, 0.45, 0.8)), s: [0.4, 0.385, 0.385], p: [0, 0.42, -0.045], r: [-0.62, 0, 0] },
        { g: ball(14), c: '#fffdf8', s: 0.095, p: [0, 0.86, -0.06] },
      ];
      // 얼굴을 두르는 복슬복슬한 털
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU, [x, y] = [Math.sin(a), Math.cos(a)];
        if (y < -0.72) continue;
        bits.push({ g: ball(10), c: C('#fffaf0').lerp(C('#d9cdbd'), r() * 0.7), s: [0.07 + r() * 0.02, 0.07 + r() * 0.02, 0.075], p: [x * 0.36, 0.33 + y * 0.215, 0.15 + Math.max(0, y) * 0.16], r: [r(), r(), r()] });
      }
      for (const s of [-1, 1]) bits.push({ g: ball(16), c: '#4f93cc', s: [0.06, 0.15, 0.13], p: [s * 0.365, 0.24, -0.03] });
      return bits;
    },
    torso: () => {
      const fur = '#fbf4e8', r = rng(4), bits: Bit[] = [
        coat(0.034, 0.0, 0.45, 0, '#2f6fae', '#5fa6dc'), skirt(0, -0.1, 0.262, '#2a639c', '#3a7cba'),
        { g: strand([[0, -0.06, 0.2], [0, 0.12, 0.186], [0, 0.3, 0.182], [0, 0.42, 0.14]], 0.022, 0.6, 0.8), c: fur },
        ...[0.08, 0.19, 0.3].flatMap((y): Bit[] => [{ g: rbox(0.1, 0.022, 0.02, 0.008), c: '#c8433c', p: [0, y, 0.198] }, { g: ball(8), c: '#f2c14e', s: [0.017, 0.017, 0.012], p: [0.05, y, 0.206] }]),
        ...straps('#7a4a2b'),
        // 침낭과 눈신 한 켤레
        { g: new THREE.CylinderGeometry(0.095, 0.095, 0.4, seg(24), 20), flat: true, c: (x) => (Math.abs(x) > 0.17 ? C('#ffd9a0') : C('#d8633a').multiplyScalar(0.92 + 0.1 * Math.sin(x * 90))), p: [0, 0.42, -0.3], r: [0, 0, Math.PI / 2] },
        ...[-0.1, 0.1].map((x): Bit => ({ g: new THREE.TorusGeometry(0.099, 0.013, seg(8, 4), seg(22)), c: '#5a3a26', p: [x, 0.42, -0.3], r: [0, Math.PI / 2, 0] })),
      ];
      for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; bits.push({ g: ball(8), c: C(fur).lerp(C('#d9cdbd'), r() * 0.6), s: 0.036 + r() * 0.01, p: [Math.sin(a) * 0.262, -0.1, Math.cos(a) * 0.262 * Z] }); }
      for (const s of [-1, 1]) {
        const p: V3 = [s * 0.085, 0.14, -0.285];
        bits.push({ g: new THREE.TorusGeometry(0.075, 0.012, seg(7, 4), seg(26)), c: '#a8713c', s: [1, 2.1, 1], p, r: [0.06, 0, s * 0.12] });
        for (let k = -2; k <= 2; k++) bits.push({ g: cyl(0.004, 0.004, 0.13 - Math.abs(k) * 0.02, 5), c: '#e6d2a8', p: [p[0] - s * k * 0.006, p[1] + k * 0.05, p[2]], r: [0, 0, Math.PI / 2 + s * 0.12] });
        bits.push({ g: cyl(0.004, 0.004, 0.3, 5), c: '#e6d2a8', p, r: [0.06, 0, s * 0.12] });
      }
      return bits;
    },
    arm: () => [{ g: turned([[0.098, 0.03], [0.1, -0.07], [0.094, -0.16], [0.08, -0.23]], 0, TAU, 18), c: tone(C('#2f6fae'), C('#5fa6dc'), -0.2, 0.02) }, { g: ball(14), c: '#5fa6dc', s: [0.099, 0.09, 0.099], p: [0, 0.012, 0] },
      ...Array.from({ length: 9 }, (_, i): Bit => ({ g: ball(8), c: i % 2 ? '#fbf4e8' : '#e2d6c6', s: 0.034, p: [Math.sin(i * 0.7) * 0.068, -0.245, Math.cos(i * 0.7) * 0.068] }))],
    leg: () => Array.from({ length: 9 }, (_, i): Bit => ({ g: ball(8), c: i % 2 ? '#fbf4e8' : '#e2d6c6', s: 0.036, p: [Math.sin(i * 0.7) * 0.08, -0.285, Math.cos(i * 0.7) * 0.08] })),
  },
};
export const outfits = Object.fromEntries(Object.entries(list).map(([id, o]) => [id, { ...o, suit: (tier) => suitOf(id as SkinId, tier) }])) as Record<SkinId, Outfit>;
