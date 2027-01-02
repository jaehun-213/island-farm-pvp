import * as THREE from 'three';
import palette from '../../../data/palette.json';
import { LITE } from './lite';
import { C, noise2, rng, type Bit } from './common';

// 밭에서 가까이 보는 식물. 줄기·잎·이삭을 점 하나씩 짜서 포기마다 다르게 만든다
type V = THREE.Vector3;
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = vec(0, 1, 0);
export const between = (r: () => number, a: number, b: number) => a + (b - a) * r();

// 점을 모으는 베틀: 관(줄기), 날(잎), 알갱이(낟알)를 더하고 마지막에 조각 하나로 내놓는다
export const weave = () => {
  const pos: number[] = [], nor: number[] = [], col: THREE.Color[] = [], sway: number[] = [], solid: boolean[] = [], idx: number[] = [], n = vec(), a = vec(), b = vec();
  const dot = (p: V, normal: V, c: THREE.Color, s: number, thick = false) => (solid.push(thick), pos.push(p.x, p.y, p.z), nor.push(normal.x, normal.y, normal.z), col.push(c), sway.push(s), col.length - 1);
  return {
    // 길을 따라가는 가는 관. 굵기와 색은 길의 자리(0~1)로 정한다
    tube(path: V[], sides: number, wide: (t: number) => number, color: (t: number) => THREE.Color, move: (p: V) => number, thick = false) {
      const from = col.length, last = path.length - 1;
      path.forEach((p, i) => {
        const along = a.copy(path[Math.min(last, i + 1)]).sub(path[Math.max(0, i - 1)]).normalize(), x = vec(1, 0, 0.3).cross(along).normalize(), z = b.crossVectors(along, x).clone(), c = color(i / last), w = wide(i / last);
        for (let k = 0; k < sides; k++) { const t = (k / sides) * Math.PI * 2; n.copy(x).multiplyScalar(Math.cos(t)).addScaledVector(z, Math.sin(t)); dot(vec().copy(p).addScaledVector(n, w), n, c, move(p), thick); }
      });
      for (let i = 0; i < last; i++) for (let k = 0; k < sides; k++) { const p = from + i * sides + k, q = from + i * sides + ((k + 1) % sides); idx.push(p, p + sides, q, q, p + sides, q + sides); }
    },
    // 길을 따라가는 잎: 가운데가 접힌 두 쪽. 끝으로 갈수록 가늘고, turn만큼 비틀린다
    blade(path: V[], wide: number, side: V, turn: number, color: (t: number) => THREE.Color, move: (p: V) => number, fold = 0.35) {
      const from = col.length, last = path.length - 1;
      path.forEach((p, i) => {
        const t = i / last, along = a.copy(path[Math.min(last, i + 1)]).sub(path[Math.max(0, i - 1)]).normalize(), s = vec().copy(side).applyAxisAngle(along, turn * t).normalize(), face = vec().crossVectors(along, s).normalize(), c = color(t), w = wide * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.82)) ** 0.8;
        if (face.y < 0) face.negate();
        const edge = c.clone().multiplyScalar(0.86);
        for (const k of [-1, 0, 1]) dot(vec().copy(p).addScaledVector(s, k * w).addScaledVector(face, Math.abs(k) * w * fold), n.copy(face).addScaledVector(s, -k * fold).normalize(), k ? edge : c, move(p));
      });
      for (let i = 0; i < last; i++) for (const k of [0, 1]) { const p = from + i * 3 + k; idx.push(p, p + 3, p + 1, p + 1, p + 3, p + 4); }
    },
    // 양끝이 뾰족한 낟알
    grain(at: V, along: V, out: V, long: number, wide: number, c: THREE.Color, s: number) {
      const from = col.length, x = vec().crossVectors(along, out).normalize(), low = c.clone().multiplyScalar(0.72), tip = c.clone().lerp(C('#fff0c0'), 0.25);
      dot(vec().copy(at).addScaledVector(along, -long), n.copy(along).negate().add(out).normalize(), low, s, true);
      for (const [k, d] of [[1, out], [1, x], [-1, out], [-1, x]] as const) dot(vec().copy(at).addScaledVector(d, k * wide).addScaledVector(along, -long * 0.15), n.copy(d).multiplyScalar(k), c, s, true);
      dot(vec().copy(at).addScaledVector(along, long), n.copy(along).add(out).normalize(), tip, s, true);
      for (let k = 0; k < 4; k++) { const p = from + 1 + k, q = from + 1 + ((k + 1) % 4); idx.push(from, p, q, p, from + 5, q); }
    },
    spike(at: V, to: V, side: V, wide: number, c: THREE.Color, s: number) { // 까끄라기 한 올
      const normal = vec().crossVectors(side, to).normalize();
      if (normal.y < 0) normal.negate();
      const p = dot(vec().copy(at).addScaledVector(side, wide), normal, c, s); dot(vec().copy(at).addScaledVector(side, -wide), normal, c, s); dot(vec().copy(at).add(to), normal, c, s * 1.15);
      idx.push(p, p + 1, p + 2);
    },
    bit(): Bit {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
      let i = 0, j = 0, k = 0;
      return { g, c: () => col[i++], sway: () => sway[j++], of: () => (solid[k++] ? 'stone' : 'wood') }; // 낟알은 속이 차 있어 잎처럼 빛이 비치지 않는다
    },
  };
};

// 밀 네 가지: 까끄라기 긴 것, 이삭이 무거워 고개 숙인 것, 덜 여문 것, 바싹 마른 것
//            줄기 색     이삭 색     키    굽음  이삭 길이 굵기  까끄라기
const WHEAT = [['#d9a63a', '#ffc53d', 0.62, 0.4, 0.17, 1.95, 0.07], ['#cf9433', '#f0a42c', 0.66, 1.35, 0.2, 2.2, 0], ['#a9b146', '#d6cc4e', 0.52, 0.2, 0.14, 1.7, 0.04], ['#e6c77c', '#ffe08f', 0.58, 0.8, 0.155, 1.8, 0.06]] as const;
const MIX = [0, 1, 0, 2, 1, 3, 0, 1, 0, 3, 1, 2, 0, 1, 0, 0]; // 한 칸 열여섯 포기에 섞는 비율
// low: 밭 둘레에 낮게 흩어져 난 밀. 칸의 남쪽 바깥에 한 줄로 놓는다
export const wheatBits = (kind: number, far: boolean, low = false): Bit[] => {
  const r = rng(91 + kind * 13), w = weave(), green = C(palette.grassDark), pale = C('#f3dca0'), move = (p: V) => 0.17 * Math.min(1, Math.max(0, p.y) / 0.75) ** 2;
  for (let i = 0; i < (low ? 7 : 16); i++) {
    const at = low ? vec((i - 3) * 0.15 + between(r, -0.08, 0.08), 0.02, 0.46 + 0.3 * r() ** 1.4) : vec(((i % 4) - 1.5) * 0.25 + between(r, -0.1, 0.1), 0, (Math.floor(i / 4) - 1.5) * 0.25 + between(r, -0.1, 0.1)), type = WHEAT[MIX[(i * 5 + kind * 7) % 16]], clump = low ? between(r, 0.34, 0.72) : between(r, 0.82, 1.14), shade = between(r, 0.82, 1.12), lean = r() * 6.28;
    const many = low ? 1 + Math.floor(r() * 2.6) : 3 + Math.floor(r() * 2.5);
    for (let k = 0; k < many; k++) {
      // 한 포기의 줄기들은 밑동에서 갈라져 바깥으로 벌어지고, 이삭 무게로 목이 휜다
      const away = lean + (k / many) * 6.28 + r() * 0.9, out = vec(Math.cos(away), 0, Math.sin(away)), side = vec(-out.z, 0, out.x), H = type[2] * clump * between(r, 0.86, 1.1), bend = type[3] * between(r, 0.7, 1.25), open = between(r, 0.02, 0.13), steps = far ? 3 : 6;
      const path = [vec().copy(at).addScaledVector(out, 0.015)], p = path[0].clone();
      let tilt = 0;
      for (let s = 1; s <= steps; s++) { const t = s / steps; tilt = open + 0.12 * t * t + bend * 0.45 * Math.max(0, t - 0.72) / 0.28; p.addScaledVector(out, (Math.sin(tilt) * H) / steps).addScaledVector(UP, (Math.cos(tilt) * H) / steps); path.push(p.clone()); }
      const stem = C(type[0]).multiplyScalar(shade), ear = C(type[1]).multiplyScalar(shade * between(r, 0.92, 1.08));
      w.tube(path, 3, (t) => 0.0085 - 0.0035 * t, (t) => stem.clone().lerp(green, 0.38 * (1 - t) ** 2).multiplyScalar(0.8 + 0.25 * t), move);
      // 이삭: 두 줄로 엇갈린 낟알. 먼 것은 낟알 마디만 남긴 방추 하나
      const rows = far ? 6 : Math.round(type[4] * 52), long = type[4] * between(r, 0.88, 1.14), spin = r() * 3.14, earPath = [p.clone()];
      for (let s = 0; s < rows; s++) {
        const t = (s + 0.5) / rows;
        tilt += (bend * 0.55) / rows;
        const along = vec().copy(out).multiplyScalar(Math.sin(tilt)).addScaledVector(UP, Math.cos(tilt)), flat = vec().copy(side).applyAxisAngle(along, spin + (s % 2 ? 0.4 : -0.4)), fat = type[5] * (0.62 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.85)));
        p.addScaledVector(along, long / rows);
        earPath.push(p.clone());
        if (far) continue;
        for (const q of [-1, 1]) {
          const d = vec().copy(flat).multiplyScalar(q), lift = vec().copy(along).addScaledVector(d, 0.34).normalize(), o = vec().copy(p).addScaledVector(d, 0.0075 * fat).addScaledVector(along, q * 0.004);
          w.grain(o, lift, d, 0.016 * (0.75 + 0.3 * fat), 0.0076 * fat, ear.clone().multiplyScalar(between(r, 0.84, 1.14)), move(p));
          if (!LITE && type[6] > 0.03 && (s + (q > 0 ? 1 : 0)) % 2 === 0) w.spike(o, lift.clone().addScaledVector(along, 1.2).addScaledVector(d, 0.25).multiplyScalar(type[6] * between(r, 0.35, 0.55)), vec().crossVectors(lift, d).normalize(), 0.0026, pale.clone().lerp(ear, 0.45), move(p));
        }
      }
      if (far) w.tube(earPath, 4, (t) => (0.0108 + 0.003 * (Math.round(t * rows) % 2)) * type[5] * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.82)) + 0.001, (t) => ear.clone().multiplyScalar(0.74 + 0.36 * (Math.round(t * rows) % 2)), move, true);
      // 잎: 줄기 가운데에서 나와 활처럼 휘어 늘어진다
      for (let l = 0; l < (far ? 1 : 2); l++) {
        const node = path[far ? 1 : 2 + l], turn = away + between(r, -1.4, 1.4) + l * 2.6, d = vec(Math.cos(turn), 0, Math.sin(turn)), L = between(r, 0.17, 0.3) * clump, droop = between(r, 1.3, 2.7), M = far ? 2 : 5, leaf = [node.clone()], q = node.clone();
        for (let s = 1; s <= M; s++) { const e = 0.35 + (droop * s) / M; q.addScaledVector(d, (Math.sin(e) * L) / M).addScaledVector(UP, (Math.cos(e) * L) / M); leaf.push(q.clone()); }
        const skin = stem.clone().lerp(green, between(r, 0.05, 0.5)), dry = pale.clone().multiplyScalar(0.9);
        w.blade(leaf, far ? 0.016 : between(r, 0.010, 0.017), vec(-d.z, 0, d.x), between(r, -2.2, 2.2), (t) => skin.clone().lerp(dry, t * t * 0.8), move);
      }
    }
    // 밑동의 마른 잎과 늦게 난 짧은 잎
    for (let k = 0; k < (far ? 2 : 4); k++) {
      const a = r() * 6.28, d = vec(Math.cos(a), 0, Math.sin(a)), L = between(r, 0.1, 0.24), q = vec().copy(at).addScaledVector(d, 0.02), leaf = [q.clone()], M = far ? 2 : 4, droop = between(r, 0.5, 1.9);
      for (let s = 1; s <= M; s++) { const e = 0.3 + (droop * s) / M; q.addScaledVector(d, (Math.sin(e) * L) / M).addScaledVector(UP, (Math.cos(e) * L) / M); leaf.push(q.clone()); }
      const skin = green.clone().lerp(C(k % 2 ? '#c8a458' : '#8fae3f'), between(r, 0.5, 0.95));
      w.blade(leaf, far ? 0.017 : 0.0125, vec(-d.z, 0, d.x), between(r, -1, 1), () => skin, move);
    }
  }
  return [w.bit()];
};

// 휘어 늘어지는 길: lean만큼 기울어 나와 droop만큼 더 숙인다
const arc = (at: V, d: V, long: number, lean: number, droop: number, steps: number) => {
  const q = at.clone(), path = [q.clone()];
  for (let s = 1; s <= steps; s++) { const e = lean + (droop * s) / steps; q.addScaledVector(d, (Math.sin(e) * long) / steps).addScaledVector(UP, (Math.cos(e) * long) / steps); path.push(q.clone()); }
  return path;
};
const toward = (a: number) => vec(Math.cos(a), 0, Math.sin(a)), across = (d: V) => vec(-d.z, 0, d.x);

// 이음매 없이 한 바퀴 도는 덩어리: shape(각도, 아래 0 ~ 위 1)이 자리와 색을 정한다
const lump = (around: number, rows: number, shape: (a: number, v: number) => [V, THREE.Color]): Bit => {
  const pos: number[] = [], cols: THREE.Color[] = [], idx: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i < around; i++) { const [p, c] = shape((i / around) * Math.PI * 2, j / rows); pos.push(p.x, p.y, p.z); cols.push(c); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) { const a = j * around + i, b = j * around + ((i + 1) % around); idx.push(a, a + around, b, b, a + around, b + around); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  let n = 0;
  return { g, c: () => cols[n++] };
};

// 호박 네 가지: 둥근 것, 납작하고 골이 깊은 것, 길쭉하게 선 것, 얼룩진 덜 익은 것
//               살 색      골 색      얼룩 색   너비  높이  골 수 골 깊이 꼭지 둘레 초록
const GOURD = [['#ff8a1f', '#d4520a', '#ffc46a', 1, 0.78, 10, 0.16, 0.1], ['#e06a20', '#97380a', '#ffb068', 1.08, 0.56, 13, 0.24, 0], ['#ffae45', '#d9731a', '#ffe0a0', 0.84, 1.12, 9, 0.12, 0.45], ['#d9b53a', '#5f7d28', '#f4e6a0', 0.95, 0.84, 11, 0.13, 0.95]] as const;
const gourd = (r: () => number, type: number, x: number, z: number, size: number, far: boolean): Bit[] => {
  const [skin, groove, fleck, wide, tall, ribs, deep, unripe] = GOURD[type], seed = r() * 40, lean = toward(r() * 6.28), tilt = between(r, 0.04, 0.2), h = size * tall, w = weave();
  const [a0, a1, a2, green, soil] = [C(skin), C(groove), C(fleck), C('#5d8a2c'), C('#5a3a20')], lie = r() * 6.28, base = vec(x, h * 0.84 + 0.045, z);
  const body = lump(far ? ribs * 2 : ribs * 6, far ? 7 : 18, (a, v) => {
    const f = v * Math.PI, turn = (a * ribs) / (Math.PI * 2), k = Math.floor(turn), rib = 1 - Math.abs(Math.sin(Math.PI * turn)), cut = rib ** 2.6, each = noise2(k * 3.7 + seed, 1.5) - 0.5, belly = Math.sin(f) ** 0.82;
    const R = size * wide * belly * (1 - deep * cut) * (1 + 0.14 * each) * (1 + 0.16 * (noise2(Math.cos(a) * 1.3 + seed, Math.sin(a) * 1.3 + v * 1.5) - 0.5)), flat = Math.cos(a - lie);
    let y = -Math.cos(f) * h * (1 + 0.1 * each);
    if (v > 0.5) y -= h * 0.3 * Math.exp(-((belly / 0.42) ** 2)) * (1 - 0.4 * cut); // 꼭지 둘레가 오목하다
    y = Math.max(y, -h * (0.84 + 0.04 * belly));
    const p = vec(Math.cos(a) * R, y, Math.sin(a) * R).addScaledVector(lean, (y / h) * size * tilt).add(base);
    const c = a0.clone().lerp(a1, Math.min(1, cut * 1.15)).lerp(a2, Math.max(0, noise2(Math.cos(a) * 9 + seed, Math.sin(a) * 9 + v * 11) - 0.58) * 1.6 * (1 - cut));
    c.lerp(a2, 0.5 * Math.max(0, flat - 0.55) * Math.sin(f)); // 땅에 누워 해를 못 본 자리는 옅다
    c.lerp(green, unripe * Math.min(1, Math.max(0, v * 2 - 1.05 + 0.5 * cut + 0.5 * (noise2(a * 3 + seed, v * 6) - 0.5))) );
    return [p, c.multiplyScalar(1.5 - 0.1 * v).lerp(soil, 0.75 * Math.max(0, 1 - v / 0.24))]; // 밑동에는 흙이 묻었다
  });
  // 굽은 꼭지
  const top = vec(x, base.y + h * (0.66 - 0.05 * tall), z).addScaledVector(lean, size * tilt * 0.8), d = toward(r() * 6.28), L = size * between(r, 0.42, 0.7);
  w.tube(arc(top, d, L, 0.1, between(r, 0.7, 1.7), far ? 2 : 5), far ? 4 : 6, (t) => size * (0.075 + 0.13 * (1 - t) ** 4 + 0.03 * t ** 3), (t) => C('#6f8a34').lerp(C('#b08f58'), t ** 1.5).multiplyScalar(t > 0.95 ? 1.5 : 1.15), () => 0);
  return [body, w.bit()];
};
// 호박잎: 다섯 갈래에 가장자리가 들쭉날쭉하고, 잎자루 쪽이 파였다
const pad = (r: () => number, at: V, d: V, size: number, c: THREE.Color, far: boolean, sway: number): Bit => {
  const S = far ? 11 : 30, N = far ? 1 : 3, pos: number[] = [], cols: THREE.Color[] = [], idx: number[] = [], vein = c.clone().lerp(C('#dbe89a'), 0.45), side = across(d), tilt = between(r, 0.1, 0.75), cup = between(r, 0.12, 0.34), old = r() < 0.18 ? 0.55 : 0;
  const put = (t: number, k: number) => {
    const lobe = Math.cos(t * 5), w = (0.8 + 0.17 * lobe - 0.05 * lobe * lobe + (far ? 0 : 0.035 * Math.cos(t * 25))) * (1 - 0.55 * Math.exp(-(((Math.abs(t) - Math.PI) / 0.3) ** 2))), u = Math.cos(t) * k * w * size, v = Math.sin(t) * k * w * size, y = size * (cup * k - 0.42 * k ** 3 * (0.6 + 0.4 * Math.cos(t * 5 + 1)) + 0.07 * lobe * k * k);
    const p = vec().copy(at).addScaledVector(d, size * 0.5 + u * Math.cos(tilt)).addScaledVector(side, v).addScaledVector(UP, y - u * Math.sin(tilt));
    p.y = Math.max(p.y, 0.06);
    pos.push(p.x, p.y, p.z);
    cols.push(c.clone().lerp(vein, Math.max(0, lobe) ** 10 * 0.9).multiplyScalar(0.86 + 0.24 * k).lerp(C('#c9a640'), old * k * k * (0.5 + 0.5 * Math.sin(t * 7))));
  };
  put(0, 0);
  for (let j = 1; j <= N; j++) for (let i = 0; i < S; i++) put((i / S) * Math.PI * 2 - Math.PI, j / N);
  for (let j = 1; j <= N; j++) for (let i = 0; i < S; i++) { const a = (j - 1) * S + 1 + i, b = (j - 1) * S + 1 + ((i + 1) % S); j === 1 ? idx.push(0, 1 + ((i + 1) % S), 1 + i) : idx.push(a - S, b, a, a - S, b - S, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  let n = 0;
  return { g, c: () => cols[n++], sway };
};
const PATCH = [[[0, -0.07, 0.02, 0.27], [3, 0.28, 0.27, 0.12]], [[1, 0.05, -0.05, 0.29], [0, -0.27, 0.29, 0.13]], [[2, 0.1, 0.05, 0.22], [1, -0.25, -0.18, 0.15]], [[0, -0.18, -0.15, 0.2], [2, 0.2, 0.17, 0.16], [3, -0.2, 0.3, 0.08]]];
export const pumpkinBits = (kind: number, far: boolean, ripe: boolean): Bit[] => {
  const r = rng(317 + kind * 29 + (ripe ? 0 : 7)), w = weave(), bits: Bit[] = [], dark = C('#4f8f2e'), pale = C('#93bf48'), still = () => 0, fruits = ripe ? PATCH[kind] : kind % 2 ? [[3, 0.12, 0.1, 0.055]] : [];
  for (const [t, x, z, s] of fruits) bits.push(...gourd(r, t, x, z, s, far));
  const inside = (x: number, z: number) => fruits.some(([, fx, fz, s]) => Math.hypot(x - fx, z - fz) < s * 0.95);
  // 땅을 기는 덩굴. 마디마다 잎이 하나씩 서고, 군데군데 감긴 손과 꽃이 있다
  for (let v = 0, many = ripe ? 3 : 2; v < many; v++) {
    let a = (v / many) * 6.28 + r() * 1.4, p = toward(a).multiplyScalar(0.05).setY(0.06); const path = [p.clone()], steps = ripe ? 9 : 7, tint = dark.clone().lerp(pale, r() * 0.6);
    for (let s = 1; s <= steps; s++) {
      a += between(r, -0.75, 0.75);
      const d = toward(a); p = p.clone().addScaledVector(d, ripe ? 0.062 : 0.052); p.y = 0.065 + 0.022 * Math.sin(s * 1.7 + v);
      if (Math.max(Math.abs(p.x), Math.abs(p.z)) > 0.56) break;
      path.push(p);
      if (s % 2 === (v & 1) && !(far && s % 4 > 1)) {
        const out = toward(a + (s % 4 > 1 ? 1 : -1) * between(r, 0.7, 1.6)), L = between(r, 0.07, ripe ? 0.24 : 0.15), size = between(r, 0.075, ripe ? 0.15 : 0.1) * (far ? 1.15 : 1), stalk = arc(p, out, L, 0.12, between(r, 0.3, 0.9), far ? 1 : 3), end = stalk[stalk.length - 1];
        if (inside(end.x, end.z) && r() < 0.6) continue;
        w.tube(stalk, far ? 3 : 4, (t) => 0.0065 - 0.002 * t, () => pale, (q) => 0.1 * q.y);
        bits.push(pad(r, end, out, size, dark.clone().lerp(pale, r() * 0.75).multiplyScalar(1.25), far, 0.014 + 0.05 * end.y));
      }
      if (!far && s % 3 === 1) { // 감긴 손
        const d = toward(a + between(r, -2, 2)), curl: V[] = [], R = between(r, 0.012, 0.022), from = p.clone().addScaledVector(d, 0.04).setY(p.y + 0.05);
        for (let k = 0; k <= 14; k++) { const t = k / 14, e = t * 12; curl.push(from.clone().addScaledVector(d, t * 0.07 - 0.04 * (1 - t) ** 3).add(vec(Math.cos(e) * R * t, Math.sin(e) * R * t - 0.05 * (1 - t) ** 3, Math.sin(e * 0.5) * R * 0.5))); }
        w.tube(curl, 3, () => 0.0022, () => pale.clone().lerp(C('#e2e6a0'), 0.3), (q) => 0.1 * q.y);
      }
    }
    if (path.length > 2) w.tube(path, far ? 3 : 5, (t) => 0.0125 - 0.006 * t, (t) => tint.clone().multiplyScalar(0.8 + 0.5 * t), still);
    // 덩굴 끝의 노란 꽃
    if (!ripe || v === kind % 3) { const at = path[Math.max(1, path.length - 2)].clone().add(vec(0.02, 0.09, 0.02)); w.tube([path[Math.max(1, path.length - 2)], at], 3, () => 0.005, () => pale, still); for (let k = 0; k < 5; k++) { const d = toward((k / 5) * 6.28 + v); w.blade(arc(at, d, ripe ? 0.075 : 0.06, 0.2, 1.5, far ? 2 : 4), 0.024, across(d), 0, (t) => C('#ffae12').lerp(C('#ffe04a'), t).multiplyScalar(1.5), (q) => 0.1 * q.y); } }
  }
  return [...bits, w.bit()];
};
// 땅에 닿은 그늘: [x, z, 반지름]들. 가운데가 진하고 둘레로 갈수록 옅다
export const blots = (kind: number, ripe: boolean) => {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], S = 14;
  for (const [t, x, z, s] of ripe ? PATCH[kind] : [[0, 0, 0, 0.2]]) {
    const from = pos.length / 3, R = s * (ripe ? GOURD[t][3] * 1.5 : 1.3);
    pos.push(x, 0.06, z); col.push(0, 0, 0, ripe ? 0.85 : 0.3);
    for (const [k, a] of [[0.55, ripe ? 0.8 : 0.22], [0.75, ripe ? 0.34 : 0.1], [1, 0]]) for (let i = 0; i < S; i++) { const e = (i / S) * 6.283; pos.push(x + Math.cos(e) * R * k, 0.06, z + Math.sin(e) * R * k); col.push(0, 0, 0, a); }
    for (let j = 0; j < 3; j++) for (let i = 0; i < S; i++) { const a = from + 1 + j * S + i, b = from + 1 + j * S + ((i + 1) % S); j ? idx.push(a - S, b, a, a - S, b - S, b) : idx.push(from, b, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
  return g;
};

// 어린 밀: 밑동에서 갈라져 나온 길고 좁은 잎
export const youngWheat = (kind: number, far: boolean, sprout: boolean): Bit[] => {
  const r = rng(733 + kind * 17 + (sprout ? 3 : 0)), w = weave(), [deep, fresh, tip] = [C('#3f8a2c'), C('#8ccc3e'), C('#d3e070')], move = (p: V) => 0.16 * Math.max(0, p.y - 0.03) ** 1.3;
  for (let i = 0, N = sprout ? 4 : 5; i < N * N; i++) {
    if (r() < (sprout ? 0.12 : 0.06)) continue; // 군데군데 빈 자리
    const at = vec(((i % N) - (N - 1) / 2) * (0.96 / N) + between(r, -0.07, 0.07), 0.035, (Math.floor(i / N) - (N - 1) / 2) * (0.96 / N) + between(r, -0.07, 0.07)), big = between(r, 0.7, 1.25), tint = deep.clone().lerp(fresh, between(r, 0.15, 0.85));
    for (let k = 0, many = sprout ? 2 + Math.floor(r() * 2) : far ? 4 : 5 + Math.floor(r() * 4), a = r() * 6.28; k < many; k++) {
      const d = toward(a + (k / many) * 6.28 + r() * 0.7), L = big * (sprout ? between(r, 0.07, 0.15) : between(r, 0.18, 0.42)), c = tint.clone().multiplyScalar(between(r, 0.85, 1.15) * 1.2);
      w.blade(arc(vec().copy(at).addScaledVector(d, 0.008), d, L, between(r, 0.04, 0.22), between(r, 0.3, 1.5), far ? 2 : 5), (sprout ? 0.0075 : 0.0095) * (far ? 1.35 : 1), across(d), between(r, -1.2, 1.2), (t) => c.clone().multiplyScalar(0.62 + 0.5 * t).lerp(tip, 0.45 * t ** 3), move);
    }
  }
  return [w.bit()];
};
// 어린 호박: 도톰한 떡잎 두 장과 첫 본잎
export const youngPumpkin = (kind: number, far: boolean): Bit[] => {
  const r = rng(811 + kind * 19), w = weave(), bits: Bit[] = [], c = C('#6fae3c'), move = (p: V) => 0.1 * Math.max(0, p.y - 0.04);
  for (const [x, z] of [[-0.22, -0.2], [0.23, -0.16], [-0.17, 0.24], [0.2, 0.22], [0.02, 0.01]].slice(0, 4 + (kind & 1))) {
    const at = vec(x + between(r, -0.07, 0.07), 0.035, z + between(r, -0.07, 0.07)), big = between(r, 0.6, 1.25), a = r() * 6.28, H = 0.06 * big, top = vec().copy(at).add(vec(0, H, 0)), tint = c.clone().lerp(C('#a8d255'), r() * 0.7).multiplyScalar(1.3);
    w.tube([at, top], 4, () => 0.006, () => C('#b9d67a').multiplyScalar(1.3), move);
    for (const k of [0, Math.PI]) { const d = toward(a + k); w.blade(arc(top, d, 0.085 * big, 0.9, 0.5, far ? 2 : 4), 0.026 * big, across(d), 0, (t) => tint.clone().multiplyScalar(0.85 + 0.25 * t), move, 0.15); }
    if (big > 0.8) { const d = toward(a + 1.5), stalk = arc(top, d, 0.05 * big, 0.2, 0.3, 2); w.tube(stalk, 3, () => 0.004, () => tint, move); bits.push(pad(r, stalk[2], d, 0.055 * big, tint.clone().multiplyScalar(0.85), far, 0.008)); }
  }
  return [...bits, w.bit()];
};
// 당근: 깃털처럼 갈라진 잎. 다 자라면 주황 어깨가 흙 위로 올라온다
export const carrotBits = (kind: number, far: boolean, stage: number): Bit[] => {
  const r = rng(907 + kind * 23 + stage), w = weave(), bits: Bit[] = [], move = (p: V) => 0.16 * Math.max(0, p.y - 0.04) ** 1.2, N = stage === 0 ? 4 : 3;
  for (let i = 0; i < N * N; i++) {
    const at = vec(((i % N) - (N - 1) / 2) * (0.92 / N) + between(r, -0.06, 0.06), 0.04, (Math.floor(i / N) - (N - 1) / 2) * (0.92 / N) + between(r, -0.06, 0.06)), big = between(r, 0.72, 1.25), tint = C('#4f9a34').lerp(C('#a5d04c'), between(r, 0.1, 0.9)).multiplyScalar(1.3);
    if (stage === 2) {
      const R = 0.05 * big, skin = C('#ff8a24').lerp(C('#f0601a'), r()), lean = toward(r() * 6.28);
      bits.push(lump(far ? 7 : 14, far ? 4 : 8, (a, v) => { const y = v * 0.11 * big, k = Math.sin(Math.PI * Math.min(1, 0.45 + v * 0.55)) ** 0.5; return [vec(Math.cos(a) * R * k, y, Math.sin(a) * R * k).addScaledVector(lean, y * 0.25).add(at).setY(y + 0.005), skin.clone().multiplyScalar((1.35 + 0.35 * v) * (Math.round(v * 8) % 3 ? 1 : 0.78)).lerp(C('#7a8f3a'), v > 0.9 ? 0.7 : 0)]; }));
    }
    const top = vec().copy(at).setY(stage === 2 ? 0.1 * big : 0.035), fronds = stage === 0 ? 3 : far ? 4 : 6 + Math.floor(r() * 3);
    for (let k = 0, a = r() * 6.28; k < fronds; k++) {
      const d = toward(a + (k / fronds) * 6.28 + r() * 0.6), L = big * between(r, 0.75, 1.2) * [0.08, 0.2, 0.32][stage], M = far || !stage ? 3 : 7, path = arc(top, d, L, between(r, 0.08, 0.35), between(r, 0.5, 1.3), M), c = tint.clone().multiplyScalar(between(r, 0.8, 1.15));
      w.tube(path, 3, (t) => 0.0042 - 0.0026 * t, (t) => c.clone().lerp(C('#b9cf70'), 0.4 * (1 - t)), move);
      for (let s = 1; s <= M; s++) for (const q of [-1, 1]) { // 마디마다 양쪽으로 작은 잎
        const t = s / M, side = vec().copy(across(d)).multiplyScalar(q).addScaledVector(d, 0.7).normalize(), l = L * (far || !stage ? 0.5 : 0.36) * Math.sin(Math.PI * (0.25 + t * 0.62)) * between(r, 0.8, 1.2);
        w.blade(arc(path[s], side, l, 1.0, 0.5, far || !stage ? 1 : 2), l * (far || !stage ? 0.26 : 0.14), across(side), 0, (e) => c.clone().multiplyScalar(0.8 + 0.35 * e), move, 0.2);
      }
    }
  }
  return [...bits, w.bit()];
};
