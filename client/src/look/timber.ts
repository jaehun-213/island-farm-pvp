import * as THREE from 'three';
import { LITE, seg } from './lite';
import { bevel, bulbs, C, noise2, type Bit } from './common';
import { between, weave } from './plants';

// 오래 쓴 나무 집의 부품: 저마다 다른 널빤지, 못, 땅과 만나는 곳의 돌과 풀
type V3 = [number, number, number];
type Rand = () => number;
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = vec(0, 1, 0), RUST = C('#5b4338');

// 널빤지 한 장: 모서리를 깎고, 조금씩 기울고 튀어나온다. deep은 두께가 놓인 축
export const board = (r: Rand, size: V3, at: V3, c: THREE.ColorRepresentation, of: 'plank' | 'deck' | 'painted' = 'plank', loose = 1): Bit => {
  const thin = Math.min(...size), e = () => (r() - 0.5) * loose;
  return { g: LITE ? new THREE.BoxGeometry(...size) : bevel(...size, Math.min(0.018, thin * 0.34)), c, of, p: [at[0] + (size[0] === thin ? e() * 0.022 : 0), at[1], at[2] + (size[2] === thin ? e() * 0.022 : 0)], r: [e() * 0.01, e() * 0.01, e() * 0.016] };
};
export const nail = (at: V3): Bit[] => LITE ? [] : [{ g: new THREE.SphereGeometry(0.0095, 6, 4), c: RUST, of: 'iron', p: at }];

// 바닥 둘레: 반쯤 묻힌 돌과 그 사이에서 자란 풀
export const footing = (r: Rand, spots: [number, number, number][], weeds: number): Bit[] => {
  const bits: Bit[] = [], w = weave(), greens = ['#55852f', '#6f9a3c', '#8aa24a'].map((c) => C(c));
  for (const [x, z, size] of spots) {
    const g = new THREE.IcosahedronGeometry(1, LITE ? 0 : 2), p = g.attributes.position, n = g.attributes.normal, v = vec(), seed = r() * 60;
    for (let i = 0; i < p.count; i++) { // 깨진 면이 보이게 몇 방향으로 눌러 깎는다
      v.fromBufferAttribute(p, i);
      n.setXYZ(i, v.x, v.y, v.z);
      const k = Math.min(1, 0.66 + 0.5 * noise2(v.x * 1.5 + seed, v.y * 1.5 + v.z + seed), 0.78 / Math.max(0.1, v.x * 0.6 + v.y * 0.75 + v.z * 0.28), 0.8 / Math.max(0.1, -v.x * 0.7 + v.y * 0.6 + v.z * 0.4)) + 0.05 * (noise2(v.x * 6 + seed, v.y * 6 + v.z * 4) - 0.5);
      p.setXYZ(i, v.x * k, v.y * k, v.z * k);
    }
    g.computeVertexNormals();
    const c = C('#a39a8c').lerp(C('#6f6a63'), r()), high = size * between(r, 0.65, 0.95);
    bits.push({ g, c: (_x, y) => c.clone().multiplyScalar(0.5 + 0.55 * Math.min(1, Math.max(0, (y + high * 0.2) / high))).lerp(C('#53602f'), 0.45 * Math.max(0, 1 - y / (high * 0.6))), of: 'stone', p: [x, high * 0.25, z], r: [0, r() * 6.28, 0], s: [size * between(r, 0.9, 1.3), high, size * between(r, 0.8, 1.1)] });
    for (let k = 0; k < (LITE ? 0 : weeds); k++) {
      const a = r() * 6.28, lean = between(r, 0.1, 0.5), L = between(r, 0.1, 0.24), d = vec(Math.cos(a), 0, Math.sin(a)), q = vec(x, -0.01, z).addScaledVector(d, size * between(r, 0.7, 1.2)), leaf = [q.clone()], tint = greens[Math.floor(r() * 3)].clone().multiplyScalar(between(r, 0.75, 1.1));
      for (let s = 1; s <= 3; s++) { const e = lean + s * between(r, 0.1, 0.35); q.addScaledVector(d, (Math.sin(e) * L) / 3).addScaledVector(UP, (Math.cos(e) * L) / 3); leaf.push(q.clone()); }
      w.blade(leaf, 0.0085, vec(-d.z, 0, d.x), between(r, -0.8, 0.8), (t) => tint.clone().multiplyScalar(0.5 + 0.6 * t), (v) => 0.5 * Math.max(0, v.y) ** 1.5, 0.45);
    }
  }
  return LITE ? bits : [...bits, w.bit()];
};

// 등불: 쇠 갓과 밑받침, 살대 넷에 든 유리알
export const lantern = (x: number, y: number, z: number): Bit[] => [
  { g: new THREE.LatheGeometry([[0, 0.205], [0.018, 0.2], [0.03, 0.165], [0.085, 0.12], [0.1, 0.1], [0.075, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)).reverse(), seg(18)), c: '#3a2c24', of: 'iron', p: [x, y, z] },
  { g: new THREE.CylinderGeometry(0.06, 0.075, 0.03, seg(18)), c: '#3a2c24', of: 'iron', p: [x, y - 0.115, z] },
  ...[0, 1, 2, 3].map((i): Bit => ({ g: new THREE.TorusGeometry(0.105, 0.006, 5, seg(14), 2.1).rotateZ(-1.05).scale(0.93, 1.06, 1).rotateY(i * 1.571 + 0.5), c: '#3a2c24', of: 'iron', p: [x, y, z] })),
];
// 등불 속의 불빛
export const flame = (x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, seg(20), seg(14)), bulbs.hung);
  m.scale.set(0.085, 0.1, 0.085);
  m.position.set(x, y, z);
  return m;
};
