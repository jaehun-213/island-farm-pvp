import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, strand, type V3 } from './character';
import { C, rng, type Bit } from './common';
import { LITE } from './lite';

// 머리 모양 16가지(남자 8, 여자 8). low: 모자나 투구 아래로 보이는 머리, bangs: 앞머리, top: 모자를 쓰면 빼는 머리(윗머리와, 모자를 뚫고 나올 높이 묶은 머리)
export type Hair = { low: Bit[]; bangs: Bit[]; top: Bit[] };
const PI = Math.PI, MID: V3 = [0, 0.29, 0], MID_V = new THREE.Vector3(...MID);
// 머리 겉면의 한 점. th 0 = 정수리, az 0 = 앞·PI = 뒤, k = 머리통에서 뜬 정도
const at = (th: number, az: number, k: number): V3 => [Math.sin(th) * Math.sin(az) * 0.335 * k, 0.295 + Math.cos(th) * 0.32 * k, -0.012 + Math.sin(th) * Math.cos(az) * 0.32 * k];

const tools = (from: THREE.Color, to: THREE.Color, seed: number, fine: boolean) => {
  const r = rng(seed), v = (a: V3) => new THREE.Vector3(...a);
  // 뿌리에서 끝으로 갈수록 밝아지고 가닥마다 명암이 조금씩 다르다
  const shade = (a: V3, b: V3, light = 0.85) => {
    const [pa, pb] = [v(a), v(b)], len = pa.distanceTo(pb), k0 = 0.85 + r() * 0.3;
    return (x: number, y: number, z: number) => from.clone().lerp(to, Math.min(1, Math.hypot(x - pa.x, y - pa.y, z - pa.z) / len) ** 1.5 * light).multiplyScalar(k0);
  };
  // 머리 한 다발: 굵은 가닥 하나에 굵기와 길이가 제각각인 잔가닥이 겹친다. 끝으로 갈수록 몸보다 늦게 따라온다(sway)
  const f = rng(seed + 900); // 잔가닥의 난수는 따로 둔다: 본가닥의 모양은 그대로다
  const lock = (pts: V3[], w: number, flat = 0.5, tip = 0.04, light = 0.85): Bit => {
    const c = shade(pts[0], pts[pts.length - 1], light), path = pts.map(v), last = path.length - 1, root = path[0], long = root.distanceTo(path[last]) || 1, sway = (x: number, y: number, z: number) => 0.75 * Math.min(1, Math.hypot(x - root.x, y - root.y, z - root.z) / long) ** 2;
    if (!fine) return { g: strand(pts, w, flat, tip, MID), c, sway };
    const list = [{ g: strand(pts, w * 0.9, flat, tip, MID), k: 1 }];
    for (let n = 0; n < 4; n++) {
      const q = (n % 2 ? 1 : -1) * (0.25 + 0.75 * f()), up = 0.35 + 0.6 * f(), end = 0.72 + 0.45 * f(), curl = (f() - 0.5) * w * 1.3, thin = w * (0.13 + 0.3 * f() ** 2);
      list.push({ k: 0.72 + 0.62 * f(), g: strand(path.map((p, i): V3 => {
        const t = i / last, along = path[Math.min(last, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize(), out = p.clone().sub(MID_V).normalize(), side = along.clone().cross(out).normalize(), at = i === last ? path[i - 1].clone().lerp(p, end) : p.clone();
        return at.addScaledVector(side, q * w * (0.5 + 0.35 * t) + curl * t * t).addScaledVector(out, w * flat * up * (1 - 0.35 * t)).toArray() as V3;
      }), thin, 0.7, 0.06, MID, 8, 5) });
    }
    const ends = list.map(({ g }) => g.attributes.position.count);
    const total = ends.reduce((a, b) => a + b);
    let i = 0;
    return { g: mergeGeometries(list.map(({ g }) => g)), sway, c: (x, y, z) => { let n = i++ % total, k = 0; while (n >= ends[k]) n -= ends[k++]; return c(x, y, z).multiplyScalar(list[k].k); } };
  };
  const cap = (k = 1, down = 0.62): Bit => {
    const g = new THREE.SphereGeometry(1, 36, 24, 0, PI * 2, 0, PI * down).scale(0.338 * k, 0.325 * k, 0.325 * k).rotateX(-0.42).translate(0, 0.295, -0.022), p = g.attributes.position, d = new THREE.Vector3();
    // 이마선: 얼굴과 나란히 겹치면 깎인 면대로 톱니가 진다. 앞쪽은 선 위에서는 얼굴 밖으로, 아래에서는 안으로 지나게 한다
    for (let i = 0; i < p.count; i++) {
      d.fromBufferAttribute(p, i);
      const w = THREE.MathUtils.smoothstep(d.z, 0.02, 0.12), over = THREE.MathUtils.clamp(d.y - 0.452 + 1.5 * d.x * d.x, -0.06, 0.03);
      d.sub(MID_V); d.multiplyScalar(1 + w * ((1 + over) / Math.hypot(d.x / 0.325, d.y / 0.305, d.z / 0.305) - 1)).add(MID_V);
      p.setXYZ(i, d.x, d.y, d.z);
    }
    return { g, c: from };
  };
  // 모자를 써도 뒤통수와 옆이 맨살로 보이지 않게 남기는 아랫부분
  const nape = (k = 0.996): Bit => ({ g: new THREE.SphereGeometry(1, 30, 12, 0, PI * 2, 0.6, PI * 0.62 - 0.6), c: from, s: [0.338 * k, 0.325 * k, 0.325 * k], p: [0, 0.295, -0.022], r: [-0.42, 0, 0] });
  // 뒤통수를 빗어 넘긴 결: 이마선에서 한 점(묶은 자리)으로 모인다
  const slick = (to3: V3, count = 17, w = 0.075): Bit[] => Array.from({ length: count }, (_, i) => {
    const az = (i / count) * PI * 2, front = Math.cos(az), th = front > 0.2 ? 1.02 + 0.12 * (1 - front) : 1.62 + 0.25 * -front;
    const a = at(th, az, 1.0), m = v(a).lerp(v(to3), 0.5), out = m.clone().sub(v(MID)).setLength(0.352).add(v(MID));
    return lock([a, out.toArray() as V3, to3], w * (0.9 + r() * 0.2), 0.32, 0.45, 0.5);
  });
  // 눈썹 위로 가지런히 내린 앞머리
  const fringe = (low = 1.2, w = 0.07): Bit[] => [-1.12, -0.82, -0.54, -0.27, 0, 0.27, 0.54, 0.82, 1.12].map((az) => lock([at(0.3, az * 0.45, 1.02), at(0.7, az * 0.8, 1.13), at(low * 0.86, az, 1.15), at(low + Math.abs(az) * 0.09, az, 1.08)], w, 0.36, 0.25));
  // 가르마에서 양옆으로 쓸어 넘긴 앞머리
  const swept = (part = 0.62, lift = 1.14): Bit[] => ([[-1.05, 1.44, 0.078], [-0.76, 1.32, 0.085], [-0.44, 1.23, 0.09], [-0.10, 1.17, 0.085], [0.24, 1.16, 0.075], [0.92, 1.28, 0.08], [1.14, 1.46, 0.072]] as const).map(([az, th, w]) => {
    const s = az > part - 0.02 ? part + 0.06 : part - 0.12;
    return lock([at(0.42, s, 1.02), at(0.72, s + (az - s) * 0.45, lift + 0.01), at(th * 0.86, s + (az - s) * 0.85, lift + 0.03), at(th, az - 0.08, lift - 0.01)], w, 0.42);
  });
  return { r, lock, cap, nape, slick, fringe, swept, v };
};
type Tools = ReturnType<typeof tools>;

const wild = ({ r, lock, cap, swept }: Tools): Hair => {
  // 가마에서 사방으로 흐르다 끝이 바깥으로 뻗치는 가닥들
  const ring = (n: number, count: number, th0: number, th1: number, w: number) => Array.from({ length: count }, (_, i) => {
    const az = 0.95 + ((i + (n % 2) * 0.5) / (count - 0.5)) * (PI * 2 - 1.9), j = (r() - 0.5) * 0.18, e = th1 + (r() - 0.5) * 0.18, sw = 0.16 + r() * 0.12;
    return lock([at(th0, az + j, 1.0), at(th0 + (e - th0) * 0.4, az + j + sw * 0.4, 1.12), at(th0 + (e - th0) * 0.78, az + j + sw * 0.8, 1.14), at(e, az + j + sw, 1.26 + r() * 0.1)], w * (0.9 + r() * 0.25));
  });
  const low = ring(0, 13, 1.25, 2.02, 0.088), top = [cap(), ...ring(1, 12, 0.80, 1.66, 0.092), ...ring(2, 9, 0.36, 1.22, 0.098)], bangs = swept();
  // 정수리에서 삐친 머리
  for (const [az, lean, len] of [[2.6, 0.5, 0.17], [3.5, 0.75, 0.15], [1.7, 0.55, 0.12]]) {
    const o = at(0.18, az, 1.02);
    top.push(lock([o, [o[0] + Math.sin(az) * len * 0.3, o[1] + len * 0.55, o[2] + Math.cos(az) * len * 0.3], [o[0] + Math.sin(az) * len * (0.7 + lean), o[1] + len * 0.62, o[2] + Math.cos(az) * len * (0.7 + lean)]], 0.045, 0.6));
  }
  return { low, bangs, top };
};
// 단정한 짧은 머리: 옆과 뒤는 짧게 붙고 윗머리만 옆으로 넘긴다
const neat = ({ r, lock, cap }: Tools): Hair => {
  const ring = (count: number, th0: number, th1: number, w: number, k: number) => Array.from({ length: count }, (_, i) => {
    const az = 1.12 + (i / (count - 1)) * (PI * 2 - 2.24), j = (r() - 0.5) * 0.1;
    return lock([at(th0, az + j, 1.0), at((th0 + th1) / 2, az + j + 0.05, k), at(th1, az + j + 0.1, k - 0.03)], w, 0.32, 0.2, 0.5);
  });
  const top = [cap(1.0, 0.6), ...ring(13, 0.7, 1.5, 0.085, 1.07)];
  // 오른쪽 가르마에서 왼쪽으로 크게 넘긴 윗머리
  for (let i = 0; i < 9; i++) {
    const z = 0.24 - i * 0.058, up = 0.03 * Math.cos(i * 0.35);
    top.push(lock([[0.17, 0.545 - Math.abs(i - 4) * 0.006, z], [0.05, 0.655 + up, z + 0.012], [-0.12, 0.645 + up, z + 0.006], [-0.262, 0.505, z - 0.012]], 0.078, 0.5, 0.2));
  }
  for (const [k, w] of [[0, 0.07], [1, 0.066], [2, 0.056]] as const) top.push(lock([[0.16, 0.54, 0.215], [0.05, 0.63 - k * 0.012, 0.29 + k * 0.008], [-0.1, 0.60 - k * 0.02, 0.32], [-0.235, 0.50 - k * 0.025, 0.268]], w, 0.6, 0.12));
  return { low: ring(13, 1.3, 1.86, 0.075, 1.05), bangs: [], top };
};
// 아주 짧게 깎은 머리
const buzz = ({ r, cap, nape }: Tools, from: THREE.Color, to: THREE.Color): Hair => {
  const c = (x: number, y: number, z: number) => from.clone().lerp(to, 0.22 + 0.2 * Math.sin(x * 310) * Math.sin(y * 290) * Math.sin(z * 300)).multiplyScalar(0.95 + r() * 0.12);
  return { low: [{ ...nape(0.998), c }], bangs: [], top: [{ ...cap(1.005, 0.615), c }, ...[-1, 1].map((s): Bit => ({ g: ball(12), c, s: [0.03, 0.062, 0.05], p: [s * 0.306, 0.33, 0.055] }))] };
};
// 돌돌 말린 뭉치 하나
const twist = () => {
  const g = ball(18), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], k = 1 + 0.13 * Math.sin(Math.atan2(z, x) + y * 9);
    p.setXYZ(i, x * k, y * 0.95, z * k);
  }
  g.computeVertexNormals();
  return g;
};
// 곱슬머리: 말린 뭉치가 겹겹이
const curl = ({ r, cap }: Tools, from: THREE.Color, to: THREE.Color): Hair => {
  const puff = (th: number, az: number, k: number, s: number): Bit => {
    const p = at(th, az, k), n = r() * 6;
    return { g: twist(), p, s, r: [n, n * 2, n * 3], c: (x, y, z) => from.clone().lerp(to, THREE.MathUtils.clamp(0.28 + (y - p[1]) * 4.5 + 0.16 * Math.sin(x * 95 + n) * Math.sin(z * 95 + y * 70), 0, 0.9)) };
  };
  const ring = (count: number, th: number, k: number, s: number, open: number) => Array.from({ length: count }, (_, i) => puff(th + (r() - 0.5) * 0.12, open + ((i + r() * 0.3) / (count - 0.7)) * (PI * 2 - open * 2), k + r() * 0.05, s * (0.9 + r() * 0.25)));
  return { low: ring(13, 1.78, 1.04, 0.074, 1.2), bangs: [...Array(8)].map((_, i) => puff(1.08 + 0.07 * (i % 2), -0.98 + i * 0.28, 1.06, 0.062)),
    top: [cap(), ...ring(16, 1.42, 1.1, 0.082, 1.0), ...ring(17, 1.08, 1.16, 0.086, 0.9), ...ring(14, 0.76, 1.2, 0.086, 0), ...ring(9, 0.44, 1.23, 0.086, 0), ...ring(4, 0.16, 1.25, 0.084, 0)] };
};
// 단발: 턱선에서 안으로 말린다
const bob = ({ r, lock, cap, fringe }: Tools): Hair => {
  const low = Array.from({ length: 15 }, (_, i) => {
    const az = 1.05 + (i / 14) * (PI * 2 - 2.1), y = 0.09 + 0.03 * Math.cos(az) + (r() - 0.5) * 0.02, a = at(1.25, az, 1.08), e = at(1.57, az, 1.17);
    return lock([a, [e[0], 0.25, e[2]], [e[0] * 1.03, y + 0.06, e[2] * 1.03], [e[0] * 0.84, y - 0.01, e[2] * 0.84]], 0.078, 0.42, 0.45, 0.7);
  });
  const top = [cap(), ...Array.from({ length: 13 }, (_, i) => { const az = 0.9 + (i / 12) * (PI * 2 - 1.8); return lock([at(0.12, az, 1.02), at(0.7, az, 1.1), at(1.2, az, 1.15), at(1.62, az, 1.16)], 0.092, 0.36, 0.3, 0.5); })];
  return { low, bangs: fringe(), top };
};
// 긴 생머리: 등 뒤로 내려오고 앞 두 가닥은 가슴 앞으로 흐른다
const long = ({ r, lock, cap, swept }: Tools): Hair => {
  const low = Array.from({ length: 13 }, (_, i) => {
    const az = 1.35 + (i / 12) * (PI * 2 - 2.7), s = Math.sin(az), b = -Math.cos(az), a = at(1.2, az, 1.08), e = at(1.57, az, 1.16), wave = (r() - 0.5) * 0.05;
    return lock([a, [e[0], 0.24, e[2]], [s * 0.33, 0.04, -0.12 - b * 0.255], [s * 0.27 + wave, -0.14, -0.14 - b * 0.245], [s * 0.2 + wave, -0.31 - 0.05 * b - r() * 0.04, -0.12 - b * 0.235]], 0.088, 0.36, 0.12);
  });
  for (const s of [-1, 1]) low.push(lock([[s * 0.3, 0.40, 0.09], [s * 0.345, 0.24, 0.11], [s * 0.305, 0.06, 0.15], [s * 0.225, -0.1, 0.17]], 0.056, 0.45, 0.06));
  const top = [cap(), ...Array.from({ length: 13 }, (_, i) => { const az = 0.95 + (i / 12) * (PI * 2 - 1.9); return lock([at(0.12, az, 1.02), at(0.7, az, 1.1), at(1.2, az, 1.14), at(1.62, az, 1.15)], 0.092, 0.34, 0.3, 0.5); })];
  return { low, bangs: swept(0.05, 1.12), top };
};
const BAND = '#f3e6cb';
// 높이 묶은 말총머리
const pony = ({ r, lock, cap, slick, swept }: Tools): Hair => {
  const knot: V3 = [0, 0.545, -0.262], low = slick(knot, 19).filter((_, i) => i > 4 && i < 15);
  const tail = Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * PI * 2, [x, y] = [Math.cos(a) * 0.05, Math.sin(a) * 0.045]; return lock([[x * 0.5, 0.55 + y * 0.5, -0.275], [x * 1.5, 0.585 + y, -0.42], [x * 1.9, 0.38 + y, -0.525], [x * 1.7, 0.14 + y, -0.52], [x * 0.6 + (r() - 0.5) * 0.05, -0.06 + y, -0.455]], 0.062, 0.7, 0.08); });
  const band: Bit = { g: new THREE.TorusGeometry(0.052, 0.02, 8, 18), c: BAND, p: [0, 0.555, -0.292], r: [0.35, 0, 0] };
  return { low, bangs: swept(0.62, 1.1), top: [cap(), ...tail, band, ...slick(knot, 19).filter((_, i) => i <= 4 || i >= 15)] };
};
// 양 갈래로 땋은 머리
const twin = ({ lock, cap, fringe }: Tools, from: THREE.Color, to: THREE.Color): Hair => {
  const low: Bit[] = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) { const az = s * (1.25 + i * 0.34); low.push(lock([at(1.15, az, 1.06), at(1.6, az - s * 0.02, 1.1), [s * 0.29, 0.115, -0.09]], 0.074, 0.36, 0.5, 0.5)); }
    low.push({ g: new THREE.TorusGeometry(0.043, 0.018, 8, 16), c: BAND, p: [s * 0.305, 0.095, -0.075], r: [PI / 2 - 0.2, s * 0.35, 0] });
    for (let k = 0; k < 6; k++) for (const j of [-1, 1]) low.push({ g: ball(10), s: [0.042 - k * 0.0025, 0.048, 0.04 - k * 0.0025], p: [s * (0.318 + k * 0.004) + j * 0.022, 0.045 - k * 0.055 - (j > 0 ? 0.027 : 0), -0.045 + k * 0.03], r: [0, 0, j * 0.6], c: (_x, y) => from.clone().lerp(to, THREE.MathUtils.clamp(0.25 + k * 0.1 + (y - (0.045 - k * 0.055)) * 5, 0, 0.9)) });
    low.push(lock([[s * 0.34, -0.27, 0.11], [s * 0.345, -0.32, 0.135], [s * 0.335, -0.385, 0.15]], 0.036, 0.9, 0.05));
  }
  const top = [cap(), ...Array.from({ length: 14 }, (_, i) => { const s = i < 7 ? 1 : -1, az = s * (0.5 + (i % 7) * 0.42); return lock([[s * 0.012, 0.61 - Math.max(0, (i % 7) - 3) * 0.035, 0.1 - (i % 7) * 0.065], at(0.75, az, 1.09), at(1.3, az * 0.96 + s * 0.12, 1.1)], 0.08, 0.34, 0.4, 0.5); })];
  return { low, bangs: fringe(1.18), top };
};

// 이마를 덮고 귀까지 둥글게 내려온 머리
const mop = ({ r, lock, cap, fringe }: Tools): Hair => {
  const ring = (count: number, th0: number, th1: number, w: number, k: number) => Array.from({ length: count }, (_, i) => {
    const az = 1.0 + (i / (count - 1)) * (PI * 2 - 2), e = th1 - 0.22 * Math.cos(az) + (r() - 0.5) * 0.12;
    return lock([at(th0, az, 1.0), at((th0 + e) / 2, az + 0.05, k), at(e * 0.93, az + 0.08, k + 0.02), at(e, az + 0.1, k - 0.05)], w, 0.4, 0.22, 0.6);
  });
  return { low: ring(15, 1.25, 1.86, 0.084, 1.1), bangs: fringe(1.24, 0.076), top: [cap(), ...ring(13, 0.15, 1.55, 0.098, 1.15)] };
};
// 이마를 드러내고 뒤로 빗어 넘긴 머리
const back = ({ r, lock, cap }: Tools): Hair => {
  const top = [cap(1.0, 0.6)], low: Bit[] = [];
  for (let i = 0; i < 13; i++) { // 이마선에서 솟았다가 정수리를 지나 뒤통수까지
    const x = -0.264 + i * 0.044, h = Math.sqrt(1 - (x / 0.34) ** 2), j = (r() - 0.5) * 0.02;
    top.push(lock([[x, 0.30 + 0.215 * h, 0.262 * h], [x * 1.04, 0.33 + 0.315 * h + j, 0.225 * h], [x * 1.06, 0.33 + 0.325 * h + j, -0.06], [x * 1.05, 0.31 + 0.17 * h, -0.05 - 0.29 * h], [x * 0.95, 0.24, -0.08 - 0.28 * h], [x * 0.7, 0.10, -0.06 - 0.24 * h]], 0.056, 0.55, 0.25));
  }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) low.push(lock([at(1.02 + i * 0.1, s * (1.0 + i * 0.09), 1.0), at(1.2 + i * 0.09, s * (1.45 + i * 0.09), 1.07), at(1.5 + i * 0.07, s * (1.9 + i * 0.1), 1.08), at(1.95, s * (2.15 + i * 0.13), 1.0)], 0.066, 0.4, 0.2, 0.6)); // 관자놀이에서 뒷목으로
  return { low, bangs: [], top };
};
// 옆은 짧게 깎고 윗머리를 뾰족뾰족 세운 머리
const spike = (t: Tools, from: THREE.Color, to: THREE.Color): Hair => {
  const { low, top } = buzz(t, from, to), { r, lock, v } = t;
  for (let i = 0; i < 7; i++) for (const s of i % 2 ? [-1.5, -0.5, 0.5, 1.5] : [-2, -1, 0, 1, 2]) { // 앞에서 뒤로 줄지어 솟는다
    const a = 0.92 - i * 0.33, x = s * 0.3 + (r() - 0.5) * 0.08, len = 0.15 + 0.05 * Math.cos(a) - Math.abs(s) * 0.022 + r() * 0.03, d = v([Math.sin(x), Math.cos(a) * Math.cos(x), Math.sin(a) * Math.cos(x)]);
    const p = (k: number, lean: number): V3 => [d.x * (0.325 + k) + s * lean * 0.4, 0.295 + d.y * (0.315 + k) + lean * 0.5, -0.015 + d.z * (0.315 + k) + lean];
    top.push(lock([p(-0.03, 0), p(len * 0.5, 0.01), p(len, 0.05)], 0.072, 0.75, 0.05, 1));
  }
  return { low, bangs: [], top };
};
// 뒤로 모아 짧게 묶은 머리
const tuft = ({ r, lock, cap, slick }: Tools): Hair => {
  const knot: V3 = [0, 0.36, -0.326], all = slick(knot, 19, 0.082), behind = (_: Bit, i: number) => i > 4 && i < 15;
  const tail = Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * PI * 2, [x, y] = [Math.cos(a) * 0.05, Math.sin(a) * 0.045]; return lock([[x * 0.4, 0.36 + y * 0.4, -0.335], [x * 1.4, 0.375 + y, -0.42], [x * 1.9, 0.28 + y * 1.4, -0.485], [x * 1.5 + (r() - 0.5) * 0.04, 0.16 + y, -0.465 - r() * 0.03]], 0.058, 0.75, 0.08); });
  const strays = [-1, 1].map((s) => lock([at(0.75, s * 0.35, 1.02), at(0.95, s * 0.62, 1.13), at(1.3, s * 0.95, 1.12), at(1.62, s * 1.08, 1.05)], 0.04, 0.45, 0.08)); // 이마 옆으로 흘러내린 두 가닥
  return { low: all.filter(behind), bangs: strays, top: [cap(), ...tail, { g: new THREE.TorusGeometry(0.046, 0.019, 8, 18), c: '#7a3b2a', p: [0, 0.365, -0.35], r: [0.1, 0, 0] }, ...all.filter((b, i) => !behind(b, i))] };
};
// 정수리에서 어깨까지 이어지는 겉머리. 긴 머리들이 함께 쓴다
const veil = ({ lock }: Tools) => Array.from({ length: 13 }, (_, i) => { const az = 0.95 + (i / 12) * (PI * 2 - 1.9); return lock([at(0.12, az, 1.02), at(0.7, az, 1.1), at(1.2, az, 1.14), at(1.62, az, 1.15)], 0.092, 0.34, 0.3, 0.5); });
// 굽이치는 긴 머리: 가닥마다 좌우로 물결치며 어깨 아래까지 풍성하게 내려온다
const wave = (t: Tools): Hair => {
  const { r, lock, cap, swept } = t, low: Bit[] = [];
  for (let i = 0; i < 15; i++) {
    const az = 1.2 + (i / 14) * (PI * 2 - 2.4), s = Math.sin(az), b = -Math.cos(az), n = r() * 6, pts: V3[] = [at(1.2, az, 1.08)];
    for (let k = 0; k < 7; k++) { const y = 0.24 - k * 0.09, sway = 0.034 * Math.sin(k * 1.75 + n), wide = 0.375 - k * 0.012; pts.push([s * wide + sway, y, -0.1 - b * (0.26 - k * 0.004) + 0.02 * Math.cos(k * 1.75 + n)]); }
    low.push(lock(pts, 0.084, 0.5, 0.12));
  }
  for (const s of [-1, 1]) low.push(lock([[s * 0.3, 0.42, 0.1], [s * 0.36, 0.27, 0.11], [s * 0.325, 0.14, 0.14], [s * 0.355, 0.02, 0.15], [s * 0.28, -0.09, 0.18], [s * 0.29, -0.17, 0.17]], 0.056, 0.55, 0.08));
  return { low, bangs: swept(-0.35, 1.13), top: [cap(), ...veil(t)] };
};
// 뒤통수 한가운데 가르마에서 양쪽 묶은 자리로 빗은 결
const parted = ({ lock, v }: Tools, s: number, knot: V3): Bit[] => [0.35, 0.65, 0.95, 1.25, 1.55, 1.85].map((th) => {
  const a = at(th, PI - s * 0.05, 1.01), m = v(a).lerp(v(knot), 0.5).sub(v(MID)).setLength(0.362).add(v(MID));
  return lock([a, m.toArray() as V3, knot], 0.082, 0.34, 0.5, 0.6);
});
const RIBBON = '#e5533f';
// 묶은 자리의 리본: 고리 둘과 늘어진 끝 둘
const bow = (p: V3, k = 1): Bit[] => [-1, 1].flatMap((s): Bit[] => [
  { g: strand([[0, 0, 0], [s * 0.07, 0.055, -0.01], [s * 0.125, 0.02, -0.015], [s * 0.075, -0.03, -0.01], [0, 0, 0]], 0.04, 0.4, 0.4), c: RIBBON, s: [k, k, k], p },
  { g: strand([[0, 0, 0], [s * 0.035, -0.06, -0.012], [s * 0.065, -0.135, -0.005]], 0.026, 0.35, 0.6), c: '#c9422f', s: [k, k, k], p }]).concat({ g: ball(10), c: '#c9422f', s: [0.028 * k, 0.028 * k, 0.024 * k], p });
// 반묶음: 윗머리만 뒤에서 리본으로 묶고 나머지는 길게 푼다
const half = (t: Tools): Hair => {
  const { low } = long(t), { cap, slick, fringe } = t;
  return { low, bangs: fringe(1.2), top: [cap(), ...veil(t), ...slick([0, 0.46, -0.352], 17, 0.07).filter((_, i) => i < 7 || i > 10).map((b) => ({ ...b, s: [1.06, 1.05, 1.06] as V3 })), ...bow([0, 0.60, -0.30], 2)] };
};
// 높이 묶어 양옆으로 늘어뜨린 머리
const tails = (t: Tools): Hair => {
  const { r, lock, cap, slick, fringe } = t;
  const low: Bit[] = [], top = [cap()];
  for (const s of [-1, 1]) {
    const knot: V3 = [s * 0.285, 0.47, -0.1];
    const rows = parted(t, s, knot);
    low.push(...rows.slice(3));
    top.push(...rows.slice(0, 3), ...slick(knot, 17, 0.07).filter((_, i) => { const az = (i / 17) * PI * 2; return Math.sin(az) * s > -0.05; }));
    for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2, [x, z] = [Math.cos(a) * 0.045, Math.sin(a) * 0.05]; top.push(lock([[s * 0.30 + x * 0.5, 0.475, -0.1 + z * 0.5], [s * 0.42 + x, 0.49, -0.11 + z], [s * 0.49 + x * 1.5, 0.30, -0.11 + z * 1.5], [s * 0.47 + x * 1.5, 0.08, -0.09 + z * 1.4], [s * 0.40 + x * 0.6 + (r() - 0.5) * 0.04, -0.1, -0.06 + z * 0.6]], 0.056, 0.7, 0.07)); }
    top.push({ g: new THREE.TorusGeometry(0.05, 0.02, 8, 18), c: RIBBON, p: [s * 0.325, 0.483, -0.102], r: [0, PI / 2, 0] });
  }
  return { low, bangs: fringe(1.2), top };
};
// 양쪽 위로 동그랗게 말아 올린 머리
const buns = (t: Tools, from: THREE.Color, to: THREE.Color): Hair => {
  const { lock, cap, slick, fringe } = t;
  const top = [cap()], low: Bit[] = [];
  for (const s of [-1, 1]) {
    const c: V3 = [s * 0.235, 0.64, -0.06];
    const rows = parted(t, s, [s * 0.2, 0.545, -0.06]);
    low.push(...rows.slice(3));
    top.push(...rows.slice(0, 3), ...slick([s * 0.2, 0.545, -0.06], 17, 0.07).filter((_, i) => Math.sin((i / 17) * PI * 2) * s > -0.05));
    top.push({ g: ball(18), c: from.clone().lerp(to, 0.2), s: [0.098, 0.092, 0.098], p: c });
    for (let k = 0; k < 9; k++) { // 말아 감은 결
      const a = (k / 9) * PI * 2, p = (q: number, w: number): V3 => [c[0] + Math.cos(a + q) * w, c[1] + 0.105 * Math.cos(q * 1.15), c[2] + Math.sin(a + q) * w];
      top.push(lock([p(0.15, 0.03), p(0.8, 0.085), p(1.5, 0.112), p(2.3, 0.082)], 0.04, 0.6, 0.2, 0.9));
    }
    top.push({ g: new THREE.TorusGeometry(0.076, 0.02, 8, 20), c: RIBBON, p: [s * 0.207, 0.565, -0.06], r: [PI / 2, s * 0.38, 0] });
    low.push(lock([[s * 0.3, 0.42, 0.1], [s * 0.345, 0.27, 0.115], [s * 0.325, 0.13, 0.14], [s * 0.285, 0.05, 0.155]], 0.042, 0.5, 0.08)); // 귀 앞에 남긴 가닥
  }
  return { low, bangs: fringe(1.2), top };
};

const styles = [wild, neat, buzz, curl, bob, long, pony, twin, mop, back, spike, tuft, wave, half, tails, buns]; // data/heroes.json hairs와 같은 순서
export const hairOf = (style: number, from: THREE.Color, to: THREE.Color, fine = false): Hair => {
  const t = tools(from, to, 77, fine && !LITE), hair = styles[style](t, from, to);
  // 이마에 닿은 앞머리는 조금만 흔들린다(얼굴 속으로 들어가지 않게)
  const calm = (b: Bit): Bit => ({ ...b, sway: typeof b.sway === 'function' ? ((sway) => (x: number, y: number, z: number) => sway(x, y, z) * 0.3)(b.sway) : b.sway });
  return { low: [t.nape(), ...hair.low], bangs: hair.bangs.map(calm), top: hair.top };
};
export const hairColor = (pair: readonly string[]) => pair.map((c) => C(c)) as [THREE.Color, THREE.Color];
