import * as THREE from 'three';
import palette from '../../../data/palette.json';
import { LITE } from './lite';
import { C, rng, type Bit } from './common';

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
    tube(path: V[], sides: number, wide: (t: number) => number, color: (t: number) => THREE.Color, move: (p: V) => number) {
      const from = col.length, last = path.length - 1;
      path.forEach((p, i) => {
        const along = a.copy(path[Math.min(last, i + 1)]).sub(path[Math.max(0, i - 1)]).normalize(), x = vec(1, 0, 0.3).cross(along).normalize(), z = b.crossVectors(along, x).clone(), c = color(i / last), w = wide(i / last);
        for (let k = 0; k < sides; k++) { const t = (k / sides) * Math.PI * 2; n.copy(x).multiplyScalar(Math.cos(t)).addScaledVector(z, Math.sin(t)); dot(vec().copy(p).addScaledVector(n, w), n, c, move(p)); }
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
      const rows = far ? 4 : Math.round(type[4] * 52), long = type[4] * between(r, 0.88, 1.14), spin = r() * 3.14, earPath = [p.clone()];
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
      if (far) w.tube(earPath, 4, (t) => 0.0185 * type[5] * Math.sin(Math.PI * Math.min(1, 0.14 + t * 0.84)) + 0.001, (t) => ear.clone().multiplyScalar(0.84 + 0.3 * ((t * rows) % 2)), move);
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
