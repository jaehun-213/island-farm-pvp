import * as THREE from 'three';
import type { SkinId } from '../../../shared/skins';
import { ball, cyl, grow, rbox, strand, tone, turned, Z, type Armor, type Suit, type V3 } from './character';
import { C, type Bit } from './common';
import { seg } from './lite';

// 스킨을 입은 채 갑옷을 입은 모습: 스킨 6종 x 갑옷 3등급. 스킨의 모자·옷·등에 멘 것은 그대로 두고 그 위에 덧입는다
// 1등급은 그 스킨다운 재료를 밧줄로 엮은 것(한쪽 어깨만), 2등급은 매끈한 쇠판, 3등급은 보석이 빛나는 유물에 큰 장식
type Paint = THREE.ColorRepresentation;
type Theme = {
  rag: (x: number, y: number, z: number) => THREE.Color; cord: Paint; // 1등급 판의 결과 묶은 끈
  steel: [Paint, Paint]; trim: Paint; // 2등급 쇠판(아래, 위)과 테두리
  relic: [Paint, Paint]; gold: Paint; gem: string; // 3등급
  band: { R: number; y: number; z: number; tilt: number } | null; // 모자를 두르는 띠의 자리(두건은 없음)
  sign: (tier: 2 | 3) => Bit[]; // 가슴의 표지
  wing: (s: number) => Bit[]; // 3등급 어깨 장식
  crown: () => Bit[]; // 3등급 모자 장식
};
const TAU = Math.PI * 2, S: V3 = [1, 1, Z];
const mix = (a: Paint, b: Paint, k: number) => C(a).lerp(C(b), k);
const hoop = (R: number, r: number, y: number, c: Paint, s: V3 = [1, Z, 1]): Bit => ({ g: new THREE.TorusGeometry(R, r, seg(8, 4), seg(38)), c, s, p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
// 끝이 뾰족한 각진 결정
const crystal = (p: V3, h: number, w: number, r: V3, from: Paint, to: Paint): Bit => ({ g: new THREE.CylinderGeometry(w * 0.12, w, h, 5).translate(0, h / 2, 0), flat: true, c: (x, y, z) => mix(from, to, THREE.MathUtils.clamp(Math.hypot(x - p[0], y - p[1], z - p[2]) / h, 0, 1)), p, r });
const spike = (pts: V3[], w: number, from: Paint, to: Paint, flat = 0.9): Bit => ({ g: strand(pts, w, flat, 0.05), c: (x, y, z) => mix(from, to, THREE.MathUtils.clamp(Math.hypot(x - pts[0][0], y - pts[0][1], z - pts[0][2]) / Math.hypot(...pts.at(-1)!.map((v, i) => v - pts[0][i])), 0, 1)) });
const flower = (p: V3, r: number, petal: Paint, heart: Paint, n = 10, turn: V3 = [0, 0, 0]): Bit[] => {
  const e = new THREE.Euler(...turn), at = (x: number, y: number, z: number): V3 => { const v = new THREE.Vector3(x, y, z).applyEuler(e); return [p[0] + v.x, p[1] + v.y, p[2] + v.z]; };
  return [...Array.from({ length: n }, (_, i): Bit => { const a = (i / n) * TAU; return { g: ball(8), c: petal, s: [r * 0.24, r * 0.5, r * 0.14], p: at(Math.sin(a) * r * 0.75, Math.cos(a) * r * 0.75, 0), r: [turn[0], turn[1], turn[2] - a] }; }), { g: ball(12), c: heart, s: [r * 0.46, r * 0.46, r * 0.26], p, r: turn }];
};
const ear = (p: V3, to: V3, w = 0.022): Bit[] => { // 밀 이삭 한 줄기
  const d = to.map((v, i) => v - p[i]) as V3;
  return [{ g: strand([p, [p[0] + d[0] * 0.5, p[1] + d[1] * 0.55, p[2] + d[2] * 0.5], to], w * 0.35, 1, 0.5), c: '#d8a63a' },
    ...[0.45, 0.6, 0.75, 0.9, 1.02].flatMap((k, i): Bit[] => [-1, 1].map((q) => ({ g: ball(8), c: i % 2 ? '#ffd76a' : '#f2bb3e', s: [w * 0.6, w * 1.15, w * 0.6], p: [p[0] + d[0] * k + q * w * 0.7, p[1] + d[1] * k, p[2] + d[2] * k], r: [0, 0, -q * 0.5] } as Bit)))];
};
const skull = (p: V3, k: number, c: Paint): Bit[] => [
  { g: ball(14), c, s: [k, k * 0.95, k * 0.5], p }, { g: rbox(k * 1.05, k * 0.6, k * 0.6, 0.006), c, p: [p[0], p[1] - k * 0.85, p[2]] },
  ...[-1, 1].map((s): Bit => ({ g: ball(8), c: '#1c1a22', s: [k * 0.3, k * 0.34, k * 0.25], p: [p[0] + s * k * 0.42, p[1] - k * 0.05, p[2] + k * 0.42] })),
  ...[-1, 1].map((s): Bit => ({ g: cyl(k * 0.13, k * 0.13, k * 3.1, 8), c, p: [p[0], p[1] - k * 0.6, p[2] - k * 0.2], r: [0, 0, s * 0.95] })),
];
const rays = (at: V3, R: number, n: number, len: number, w: number, a: Paint, b: Paint): Bit[] => Array.from({ length: n }, (_, i): Bit => { const q = (i / n) * TAU, l = i % 2 ? len * 0.7 : len; return { g: new THREE.CylinderGeometry(0.002, w, l, 4).scale(1, 1, 0.4), flat: true, c: i % 2 ? a : b, p: [at[0] + Math.sin(q) * (R + l / 2), at[1] + Math.cos(q) * (R + l / 2), at[2]], r: [0, 0, -q] }; });

const themes: Record<SkinId, Theme> = {
  // 농부: 밀짚 엮은 판 → 초록 테 두른 쇠판 → 황금 들판(해바라기와 밀 이삭)
  farmer: {
    rag: (x, y, z) => mix('#e2b95e', '#a8772f', (0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 60)) * (0.5 + 0.5 * Math.sin(y * 130))), cord: '#5f8f3e',
    steel: ['#8d9a8a', '#c3ccba'], trim: '#4f8a3a', relic: ['#b9791c', '#ffd35a'], gold: '#5fae3a', gem: '#ffb02e',
    band: { R: 0.409, y: 0.505, z: -0.03, tilt: -0.16 },
    sign: (t) => (t === 2 ? [0, 1, 2].map((k): Bit => ({ g: ball(8), c: '#6fb04a', s: [0.02, 0.05, 0.012], p: [(k - 1) * 0.036, 0.28 - Math.abs(k - 1) * 0.012, 0.212], r: [0, 0, -(k - 1) * 0.55] })) : flower([0, 0.29, 0.205], 0.062, '#fff0a0', '#7a4a1e', 12)),
    wing: (s) => [...flower([s * 0.1, 0.15, 0.01], 0.085, '#ffc62e', '#6b3f1c', 12, [0, s * 0.75, 0]), ...[-0.07, 0, 0.07].flatMap((z) => ear([s * 0.05, 0.1, z - 0.02], [s * (0.2 - Math.abs(z) * 0.6), 0.36 - Math.abs(z), z * 1.7 - 0.03]))],
    crown: () => [-1, 1].flatMap((s) => [0, 1, 2, 3].flatMap((k) => ear([s * (0.12 + k * 0.09), 0.52, 0.36 - k * 0.12], [s * (0.2 + k * 0.1), 0.74 - k * 0.035, 0.36 - k * 0.15], 0.026))),
  },
  // 낚시꾼: 밧줄로 묶은 부낭 → 놋쇠 잠수복 → 상어 유물(지느러미)
  angler: {
    rag: (x, y) => (Math.abs(((y * 9) % 1) - 0.5) < 0.16 ? C('#fffaf0') : mix('#f0643c', '#d84a2a', 0.5 + 0.5 * Math.sin(x * 40))), cord: '#f2e6c8',
    steel: ['#a8702c', '#e6b45c'], trim: '#3f7f8f', relic: ['#1d4468', '#4f9fd0'], gold: '#dff3f8', gem: '#6fe8ff',
    band: { R: 0.402, y: 0.5, z: -0.02, tilt: -0.12 },
    sign: (t) => (t === 2 ? [{ g: new THREE.TorusGeometry(0.052, 0.014, seg(8, 4), seg(24)), c: '#7a4a1c', p: [0, 0.27, 0.205] }, { g: ball(14), c: '#9fd6e0', s: [0.046, 0.046, 0.016], p: [0, 0.27, 0.205] }, ...[0, 1, 2, 3, 4, 5].map((i): Bit => ({ g: ball(8), c: '#ffe2a0', s: 0.009, p: [Math.sin(i * 1.047) * 0.054, 0.27 + Math.cos(i * 1.047) * 0.054, 0.22] }))] : [-2, -1, 0, 1, 2].map((k): Bit => ({ g: new THREE.CylinderGeometry(0.001, 0.016, 0.05, 4), flat: true, c: '#fbfdfb', p: [k * 0.034, 0.215 + Math.abs(k) * 0.01, 0.218], r: [Math.PI, 0, 0] }))),
    wing: (s) => [spike([[s * 0.06, 0.09, 0.03], [s * 0.17, 0.2, -0.03], [s * 0.2, 0.34, -0.16]], 0.085, '#4f9fd0', '#173a5c', 0.22), spike([[s * 0.1, 0.02, 0.0], [s * 0.21, 0.07, -0.06], [s * 0.27, 0.13, -0.17]], 0.055, '#4f9fd0', '#173a5c', 0.22)],
    crown: () => [spike([[0, 0.68, 0.14], [0, 0.88, -0.02], [0, 1.02, -0.24]], 0.15, '#4f9fd0', '#1a3f64', 0.2), ...[-1, 1].map((s) => spike([[s * 0.36, 0.52, -0.02], [s * 0.5, 0.6, -0.1], [s * 0.58, 0.7, -0.24]], 0.07, '#4f9fd0', '#1a3f64', 0.25))],
  },
  // 해적: 가죽끈과 널빤지 → 해골 새긴 쇠판 → 저주받은 금화(붉은 깃과 금 술)
  pirate: {
    rag: (x, y) => mix('#7a4e2c', '#4a2c18', 0.5 + 0.5 * Math.sin(y * 70 + Math.sin(x * 30))), cord: '#1f1a1c',
    steel: ['#5b6069', '#a3abb5'], trim: '#c9a040', relic: ['#17131c', '#4a3350'], gold: '#ffc93e', gem: '#4dff9a',
    band: { R: 0.4, y: 0.53, z: -0.03, tilt: -0.12 },
    sign: (t) => skull([0, 0.29, 0.21], t === 2 ? 0.036 : 0.044, t === 2 ? '#eef0ea' : '#ffd55a'),
    wing: (s) => [...Array.from({ length: 9 }, (_, i): Bit => { const a = -1.3 + i * 0.325; return { g: strand([[s * (0.09 + Math.cos(a) * 0.06), 0.03, Math.sin(a) * 0.13], [s * (0.1 + Math.cos(a) * 0.075), -0.03, Math.sin(a) * 0.145], [s * (0.1 + Math.cos(a) * 0.075), -0.1, Math.sin(a) * 0.145]], 0.014, 1, 0.6), c: i % 2 ? '#ffd55a' : '#e0a22c' }; }), ...[-0.08, 0, 0.08].map((z) => spike([[s * 0.07, 0.1, z], [s * 0.15, 0.2, z * 1.3], [s * 0.18, 0.3 - Math.abs(z), z * 1.6]], 0.028, '#ffd55a', '#d8901c'))],
    crown: () => [0, 1, 2, 3, 4].map((k) => spike([[0.02 * k - 0.04, 0.66, -0.12], [0.05 * k - 0.1, 0.98 - k * 0.03, -0.3 - k * 0.03], [0.07 * k - 0.14, 0.86 - k * 0.06, -0.62 - k * 0.03]], 0.075, '#c2202e', '#ff7a4a', 0.35)),
  },
  // 유목민: 누빈 천 → 청동 비늘 → 태양 유물(머리 뒤 해 바퀴)
  nomad: {
    rag: (x, y, z) => { const a = Math.atan2(x, z) * 7, q = Math.abs(Math.sin(a + y * 24)) * Math.abs(Math.sin(a - y * 24)); return mix('#7f2f24', '#d9764a', Math.min(1, q * 1.6)); }, cord: '#f0d9a0',
    steel: ['#8a5a2c', '#d99a58'], trim: '#2f8f93', relic: ['#c4841c', '#ffe08a'], gold: '#2fb0b0', gem: '#38f0e0',
    band: { R: 0.405, y: 0.475, z: -0.02, tilt: 0.12 },
    sign: (t) => (t === 2 ? [{ g: ball(14), c: '#2fa8a0', s: [0.04, 0.04, 0.016], p: [0, 0.29, 0.207] }, { g: new THREE.TorusGeometry(0.044, 0.01, seg(8, 4), seg(22)), c: '#ffe2a0', p: [0, 0.29, 0.207] }] : rays([0, 0.29, 0.21], 0.05, 12, 0.05, 0.014, '#ffe9a0', '#fff8dc')),
    wing: (s) => [0, 1, 2, 3].map((k) => spike([[s * 0.07, 0.07 - k * 0.012, -0.06 + k * 0.045], [s * (0.2 + k * 0.012), 0.16 - k * 0.045, -0.09 + k * 0.05], [s * (0.33 - k * 0.012), 0.24 - k * 0.085, -0.15 + k * 0.06]], 0.036, '#e0a030', '#fff0b0', 0.3)),
    crown: () => [{ g: new THREE.TorusGeometry(0.36, 0.022, seg(8, 4), seg(44)), c: '#ffc94a', p: [0, 0.56, -0.4] }, { g: new THREE.TorusGeometry(0.27, 0.011, seg(6, 4), seg(40)), c: '#2fb0b0', p: [0, 0.56, -0.4] }, ...rays([0, 0.56, -0.4], 0.37, 16, 0.17, 0.045, '#ffb42e', '#ffe58a')],
  },
  // 광부: 징 박은 가죽 → 두꺼운 무쇠 → 흑요석과 용암 결정
  miner: {
    rag: (x, y, z) => (Math.sin(Math.atan2(x, z) * 22) * Math.sin(y * 70) > 0.86 ? C('#e8c070') : mix('#5a3a2a', '#86593a', 0.5 + 0.5 * Math.sin(x * 26 + y * 9))), cord: '#2c2628',
    steel: ['#4a4e56', '#8b929c'], trim: '#ffb52e', relic: ['#120f16', '#3a3040'], gold: '#ff6a1c', gem: '#ff7a1c',
    band: { R: 0.412, y: 0.455, z: -0.025, tilt: -0.14 },
    sign: (t) => (t === 2 ? [-1, 1].map((s): Bit => ({ g: cyl(0.009, 0.011, 0.16, 8), c: '#ffc23a', p: [0, 0.28, 0.212], r: [0, 0, s * 0.75] })).concat([-1, 1].map((s): Bit => ({ g: rbox(0.075, 0.022, 0.016, 0.006), c: '#d6dde4', p: [s * 0.052, 0.335, 0.206], r: [0, 0, -s * 0.75] })))
      : [[0, 0.07, 0.216, -0.03, 0.16, 0.222, 0.02, 0.24, 0.222], [0.1, 0.1, 0.19, 0.06, 0.18, 0.212, 0.09, 0.26, 0.2], [-0.11, 0.1, 0.186, -0.07, 0.2, 0.21, -0.11, 0.3, 0.19]].map((v): Bit => ({ g: strand([v.slice(0, 3) as V3, v.slice(3, 6) as V3, v.slice(6) as V3], 0.012, 0.5, 0.3), c: '#ff8a2a' }))),
    wing: (s) => [[0.06, 0.1, -0.05, 0.24, 0.05, -0.25, -0.3], [0.1, 0.1, 0.04, 0.27, 0.055, 0.2, -0.55], [0.13, 0.05, -0.03, 0.18, 0.04, -0.1, -0.95], [0.04, 0.11, 0.09, 0.15, 0.035, 0.5, -0.2]].map(([x, y, z, h, w, a, b]) => crystal([s * x, y, z], h, w, [a, 0, s * b], '#7a1206', '#ff7a1e')),
    crown: () => [[0, 0.7, -0.05, 0.34, 0.07, -0.25, 0], [0.12, 0.68, -0.08, 0.26, 0.055, -0.3, -0.45], [-0.12, 0.68, -0.08, 0.26, 0.055, -0.3, 0.45], [0.05, 0.66, -0.2, 0.24, 0.055, -0.8, -0.15], [-0.07, 0.68, 0.06, 0.18, 0.042, 0.2, 0.2], [0.22, 0.6, -0.1, 0.17, 0.04, -0.3, -0.8], [-0.22, 0.6, -0.1, 0.17, 0.04, -0.3, 0.8]].map(([x, y, z, h, w, a, b]) => crystal([x, y, z], h, w, [a, 0, b], '#7a1206', '#ff8420')),
  },
  // 극지 탐험가: 뼈와 엄니 → 서리 낀 쇠판 → 얼음 결정
  polar: {
    rag: (x, y) => mix('#f3ead6', '#c2ae8c', 0.5 + 0.5 * Math.sin(y * 60 + Math.sin(x * 45) * 1.5)), cord: '#7a4a2b',
    steel: ['#6f8ea8', '#d3e4ee'], trim: '#c8433c', relic: ['#2a6fb0', '#c8f2ff'], gold: '#f4fbff', gem: '#a8f4ff',
    band: null,
    sign: (t) => [0, 1, 2].flatMap((k): Bit[] => { const r = t === 2 ? 0.05 : 0.07, a = (k / 3) * Math.PI; return [{ g: rbox(0.011, r * 2, 0.01, 0.004), c: '#ffffff', p: [0, 0.28, 0.226], r: [0, 0, a] }, ...[-1, 1].map((q): Bit => ({ g: rbox(0.03, 0.009, 0.01, 0.003), c: '#ffffff', p: [-Math.sin(a) * r * 0.65 * q, 0.28 + Math.cos(a) * r * 0.65 * q, 0.226], r: [0, 0, a] }))]; }),
    wing: (s) => [[0.05, 0.09, -0.06, 0.26, 0.042, -0.3, -0.35], [0.09, 0.1, 0.02, 0.32, 0.05, 0.05, -0.6], [0.12, 0.06, 0.07, 0.2, 0.038, 0.45, -0.85], [0.14, 0.02, -0.04, 0.2, 0.036, -0.25, -1.15]].map(([x, y, z, h, w, a, b]) => crystal([s * x, y, z], h, w, [a, 0, s * b], '#4fa8e0', '#f2fdff')),
    crown: () => [...[-1, 1].flatMap((s) => [spike([[s * 0.3, 0.62, -0.05], [s * 0.46, 0.76, -0.08], [s * 0.47, 0.96, -0.14], [s * 0.56, 1.1, -0.2]], 0.05, '#7cc8f0', '#ffffff'), spike([[s * 0.46, 0.8, -0.09], [s * 0.58, 0.85, -0.05], [s * 0.66, 0.95, -0.06]], 0.032, '#a8def8', '#ffffff'), spike([[s * 0.47, 0.93, -0.13], [s * 0.39, 1.0, -0.17], [s * 0.38, 1.1, -0.2]], 0.026, '#a8def8', '#ffffff')]), ...[-0.5, 0, 0.5].map((a, i) => crystal([a * 0.16, 0.72, 0.16], i === 1 ? 0.2 : 0.14, 0.036, [0.25, 0, -a], '#4fa8e0', '#f2fdff'))],
  },
};

const built = new Map<string, Suit>();
export const suitOf = (id: SkinId, tier: Armor): Suit => {
  const key = id + tier, had = built.get(key);
  if (had) return had;
  const t = themes[id], none: Suit = { torso: [], torsoMetal: [], hip: [], hipMetal: [], head: [], headMetal: [], arm: () => [], armSoft: () => [], leg: () => [], legSoft: () => [], gems: [], gem: t.gem };
  if (tier === 1) {
    // 앞뒤로 엮은 판을 끈으로 묶고, 어깨 한쪽만 덮는다
    for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + k * 0.45;
      none.torso.push({ g: rbox(0.165, 0.175, 0.03, 0.014), c: t.rag, p: [Math.sin(a) * 0.224, 0.14 + k * 0.16, Math.cos(a) * 0.224 * Z], r: [0.04, a, (i % 3 - 1) * 0.05] });
    }
    for (const y of [0.11, 0.3]) none.torso.push(hoop(0.243, 0.012, y, t.cord));
    none.torso.push({ g: strand([[-0.17, 0.44, 0.06], [-0.06, 0.3, 0.215], [0.08, 0.14, 0.215], [0.18, 0.04, 0.12]], 0.02, 0.4, 0.8), c: t.cord });
    none.arm = (s) => (s < 0 ? [] : [{ g: new THREE.SphereGeometry(1, 20, 10, 0, TAU, 0, 1.6), c: t.rag, s: [0.14, 0.115, 0.135], p: [0.024, 0.014, 0], r: [0, 0, -0.4] }, { g: new THREE.TorusGeometry(0.13, 0.013, seg(7, 4), seg(24)), c: t.cord, p: [0.02, 0.004, 0], r: [Math.PI / 2, 0.4, 0] }]);
    none.leg = () => [{ g: turned([[0.112, -0.05], [0.116, -0.12], [0.108, -0.19]], -0.95, 1.9, 14), c: t.rag }, ...[-0.075, -0.165].map((y): Bit => ({ g: new THREE.TorusGeometry(0.112, 0.009, seg(6, 4), seg(24)), c: t.cord, p: [0, y, 0], r: [Math.PI / 2, 0, 0] })), { g: rbox(0.1, 0.13, 0.024, 0.012), c: t.rag, p: [0, -0.31, 0.094] }];
  } else {
    const relic = tier === 3, [lo, hi] = relic ? t.relic : t.steel, edge = relic ? t.gold : t.trim, plate = tone(C(lo), C(hi), 0.05, 0.42);
    none.torsoMetal.push({ g: turned(grow(0.062, 0.06, 0.42), 0, TAU, 40), c: plate, s: S }, hoop(0.238, relic ? 0.019 : 0.015, 0.075, edge), hoop(relic ? 0.236 : 0.212, relic ? 0.018 : 0.014, relic ? 0.385 : 0.41, edge));
    if (relic) for (let k = 0; k < 3; k++) for (let i = 0; i < 16; i++) { const a = ((i + (k % 2) * 0.5) / 16) * TAU; none.torsoMetal.push({ g: ball(8), c: mix(hi, lo, ((i * 7 + k * 5) % 9) / 14), s: [0.048, 0.056, 0.014], p: [Math.sin(a) * 0.252, 0.12 + k * 0.078, Math.cos(a) * 0.252 * Z], r: [0.12, a, 0] }); }
    else none.torsoMetal.push(...[-1, 1].map((s): Bit => ({ g: strand([[s * 0.05, 0.09, 0.196], [s * 0.075, 0.24, 0.203], [s * 0.05, 0.4, 0.168]], 0.012, 0.6, 0.6), c: edge })));
    none.torso.push(...t.sign(relic ? 3 : 2).map((b): Bit => ({ ...b, p: [b.p?.[0] ?? 0, b.p?.[1] ?? 0, (b.p?.[2] ?? 0) + 0.012] })));
    if (t.band) none.headMetal.push({ g: new THREE.TorusGeometry(t.band.R, relic ? 0.027 : 0.02, seg(8, 4), seg(44)), c: relic ? t.gold : hi, p: [0, t.band.y, t.band.z], r: [Math.PI / 2 + t.band.tilt, 0, 0] });
    if (relic) none.head.push(...t.crown());
    none.arm = (s) => (relic
      ? [{ g: new THREE.SphereGeometry(1, 22, 12, 0, TAU, 0, 1.5), c: tone(C(lo), C(hi), -0.02, 0.12), s: [0.155, 0.13, 0.15], p: [s * 0.03, 0.02, 0], r: [0, 0, -s * 0.4] }, { g: new THREE.TorusGeometry(0.148, 0.018, seg(8, 4), seg(28)), c: edge, p: [s * 0.026, 0.018, 0], r: [Math.PI / 2, s * 0.4, 0] }, { g: turned([[0.075, -0.14], [0.08, -0.2], [0.07, -0.27]], 0, TAU, 18), c: hi }, { g: new THREE.TorusGeometry(0.08, 0.011, seg(7, 4), seg(22)), c: edge, p: [0, -0.145, 0], r: [Math.PI / 2, 0, 0] }]
      : [0, 1].map((k): Bit => ({ g: new THREE.SphereGeometry(1, 22, 10, 0, TAU, 0, 1.4), c: k ? lo : hi, s: [0.148 - k * 0.012, 0.11, 0.143 - k * 0.012], p: [s * 0.026, 0.028 - k * 0.055, 0], r: [0, 0, -s * (0.35 + k * 0.12)] })).concat({ g: new THREE.TorusGeometry(0.141, 0.012, seg(8, 4), seg(26)), c: edge, p: [s * 0.022, 0.03, 0], r: [Math.PI / 2, s * 0.35, 0] }));
    if (relic) none.armSoft = t.wing, none.gems = [[0, 0.385, 0.212]];
    // 하의: 허리 치마판, 허벅지, 무릎, 정강이
    const n = relic ? 10 : 8, seam = (x: number, z: number) => ((Math.atan2(x, z / Z) / TAU + 1) * n) % 1; // 여러 장으로 갈라진 치마판
    none.hipMetal.push({ g: turned([[0.222, 0.055], [0.236, -0.01], [0.258, relic ? -0.11 : -0.075]], 0, TAU, n * 6), c: (x, y, z) => mix(lo, hi, THREE.MathUtils.smoothstep(y, -0.1, 0.05)).multiplyScalar(Math.abs(seam(x, z) - 0.5) > 0.42 ? 0.35 : 1), s: S });
    if (relic) none.hipMetal.push(hoop(0.259, 0.01, -0.11, edge));
    none.hipMetal.push(hoop(0.232, 0.017, 0.052, edge));
    none.leg = (s) => [{ g: turned([[0.116, -0.05], [0.12, -0.12], [0.11, -0.19]], -1.2, 2.4, 16), c: tone(C(lo), C(hi), -0.2, -0.05) }, { g: ball(14), c: edge, s: [0.062, 0.058, 0.034], p: [0, -0.215, 0.1] }, { g: turned([[0.098, -0.23], [0.104, -0.3], [0.092, -0.41]], -1.5, 3, 16), c: tone(C(lo), C(hi), -0.42, -0.24) },
      ...(relic ? [{ g: new THREE.TorusGeometry(0.104, 0.012, seg(7, 4), seg(24)), c: edge, p: [0, -0.395, 0] as V3, r: [Math.PI / 2, 0, 0] as V3 }, spike([[s * 0.09, -0.25, 0.0], [s * 0.16, -0.21, -0.04], [s * 0.2, -0.13, -0.1]], 0.036, hi, edge, 0.35)] : [])];
  }
  built.set(key, none);
  return none;
};
