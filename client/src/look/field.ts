import * as THREE from 'three';
import { LITE, std } from './lite';
import { C, fbm, join, main, noise2, paint, rng, shared, solid, type Bit } from './common';
import { between, weave } from './plants';
import { board, flame, lantern } from './timber';

// 밭의 흙: 이랑, 흙덩이, 그리고 밭 가장자리에서 풀밭으로 이어지는 둔덕
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = vec(0, 1, 0);
const WET = C('#452814'), DRY = C('#8f5f39'), CRUST = C('#a87a4f');

// 흙덩이: 하나하나 다르게 깨진 모양
const clod = (r: () => number, at: THREE.Vector3, size: number, dry: number): Bit => {
  const g = new THREE.IcosahedronGeometry(1, size > 0.026 && !LITE ? 1 : 0), p = g.attributes.position, n = g.attributes.normal, seed = r() * 50, v = vec();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 0.62 + 0.75 * noise2(v.x * 1.6 + seed, v.y * 1.6 + v.z * 1.3 + seed);
    n.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  const c = WET.clone().lerp(CRUST, dry).multiplyScalar(between(r, 0.8, 1.15));
  return { g, c: (_x, y) => c.clone().multiplyScalar(0.62 + 0.5 * Math.min(1, Math.max(0, (y - at.y) / size + 0.45))), p: [at.x, at.y, at.z], r: [r() * 6, r() * 6, r() * 6], s: [size, size * between(r, 0.6, 0.9), size * between(r, 0.75, 1.2)] };
};

// 흙칸: 고랑과 이랑, 갈아엎다 깨진 흙덩이
export const soilGeometry = () => {
  const N = LITE ? 14 : 30, g = new THREE.PlaneGeometry(1, 1, N, N).rotateX(-Math.PI / 2), p = g.attributes.position, r = rng(23);
  const ridge = (x: number) => 0.5 + 0.5 * Math.cos(x * Math.PI * 2 * 3.06);
  const height = (x: number, z: number) => {
    const e = Math.min(1, (0.5 - Math.max(Math.abs(x), Math.abs(z))) / 0.07);
    return -0.004 + e * (0.035 + ridge(x) * 0.042 + (fbm(x * 9 + 20, z * 9 + 20, 4) - 0.45) * 0.05 + (fbm(x * 28, z * 28 + 7, 2) - 0.4) * 0.026);
  };
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const bits: Bit[] = [{ g, c: (x, _y, z) => WET.clone().lerp(DRY, Math.min(1, Math.max(0, ridge(x) * 0.6 + (fbm(x * 9 + 20, z * 9 + 20, 4) - 0.4) * 0.9))).multiplyScalar(0.75 + 0.35 * ridge(x)) }];
  for (let i = 0; i < (LITE ? 6 : 26); i++) {
    const [x, z] = [between(r, -0.44, 0.44), between(r, -0.44, 0.44)], size = between(r, 0.011, 0.02) * (r() < 0.2 ? 1.7 : 1);
    bits.push(clod(r, vec(x, height(x, z) + size * 0.25, z), size, 0.25 + 0.5 * ridge(x) * r()));
  }
  return join(bits);
};

// 흙의 재질: 가까이 보면 알갱이가 있고, 마른 곳과 젖은 곳의 색이 다르다
const grainy = (wobble: boolean) => {
  const m = std({ vertexColors: true, roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uPattern: shared.uPattern });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSoil;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 w = position.xz;
      #ifdef USE_INSTANCING
        w = (instanceMatrix * vec4(position, 1.0)).xz;
        vec2 off = 0.03 * sin(w.yx * 6.3 + 2.0 * sin(w.xy * 2.1 + w.yx * 1.3)) + 0.014 * sin(w.yx * 19.0 + 4.0 * w.xy); // 칸의 경계가 자로 그은 듯 곧지 않게
        transformed += (vec4(off.x, 0.0, off.y, 0.0) * instanceMatrix).xyz;
      #endif
      vSoil = w;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSoil; uniform sampler2D uPattern;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 s1 = texture2D(uPattern, vSoil * 0.37), s2 = texture2D(uPattern, mat2(0.8, 0.6, -0.6, 0.8) * vSoil * 2.3);
        diffuseColor.rgb *= (0.68 + 0.62 * s1.a) * (0.72 + 0.56 * s2.a);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 b = (s2.rg - 0.5) * 0.75 * (1.0 - smoothstep(4.0, 14.0, length(vViewPosition)));
          normal = normalize(normal + (viewMatrix * vec4(-b.x, 0.0, -b.y, 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => `soil${wobble}`;
  return m;
};
export const soilMaterial = grainy(true);
const edgeMaterial = grainy(false), weedMaterial = paint({ roughness: 0.7, side: THREE.DoubleSide }, 0.45);

// 밭 바깥으로 나간 거리(안쪽이면 음수). 밭은 1m 칸이 모인 모양이라 네모가 아닐 수 있다
const reach = (tiles: [number, number][]) => {
  const own = new Set(tiles.map(([x, z]) => x * 4096 + z)), has = (i: number, j: number) => own.has(i * 4096 + j);
  const far = (x: number, z: number) => {
    const [i, j] = [Math.round(x), Math.round(z)], mine = has(i, j);
    let d = 1;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (has(i + a, j + b) !== mine) d = Math.min(d, Math.hypot(Math.max(Math.abs(x - i - a) - 0.5, 0), Math.max(Math.abs(z - j - b) - 0.5, 0)));
    return mine ? -d : d;
  };
  return { has, far };
};
// 풀이 밭 쪽으로 번지고 흙이 풀 쪽으로 번진 경계: 풀을 심을 자리를 이만큼 밀어 보고 밭인지 묻는다
export const fray = (x: number, z: number): [number, number] => [x + (noise2(x * 1.7 + 7, z * 1.7) - 0.5) * 0.5 + (noise2(x * 7 + 3, z * 7) - 0.5) * 0.2, z + (noise2(x * 1.7, z * 1.7 + 31) - 0.5) * 0.5 + (noise2(x * 7, z * 7 + 13) - 0.5) * 0.2];

const SOIL = 0.2; // 둔덕이 밭 안쪽으로 들어오는 너비(m)
export const fieldEdge = (tiles: [number, number][], weeds: boolean) => {
  const { has, far } = reach(tiles), R = LITE ? 5 : 12, r = rng(57), cells = new Set<string>(), sides: [number, number, number, number][] = [];
  for (const [x, z] of tiles) for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) if (!has(x + a, z + b)) sides.push([x, z, a, b]), cells.add(`${x},${z}`);
  for (const key of [...cells]) { const [x, z] = key.split(',').map(Number); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (!has(x + a, z + b)) cells.add(`${x + a},${z + b}`); }
  // 둔덕의 높이. 바깥 끝은 자리마다 달리 뻗고 땅 밑으로 사라진다
  const wide = (x: number, z: number) => 0.16 + 0.5 * noise2(x * 1.6 + 60, z * 1.6) ** 1.3 + 0.14 * (noise2(x * 6 + 9, z * 6) - 0.5);
  const height = (x: number, z: number, d = far(x, z)) => {
    const t = (d + SOIL) / (SOIL + wide(x, z));
    return t <= 0 || t >= 1 ? -0.03 : 0.115 * (0.45 + 0.75 * noise2(x * 2.3 + 5, z * 2.3)) * Math.sin(Math.PI * t ** 0.8) - 0.012 + (fbm(x * 11, z * 11 + 4, 3) - 0.42) * 0.045;
  };
  const pos: number[] = [], idx: number[] = [], at = new Map<number, number>(), how: number[] = [];
  const point = (i: number, j: number) => {
    const key = i * 65536 + j, [x, z] = [i / R, j / R];
    if (!at.has(key)) { const d = far(x, z); at.set(key, pos.length / 3); pos.push(x, height(x, z, d), z); how.push((d + SOIL) / (SOIL + wide(x, z))); }
    return at.get(key)!;
  };
  for (const key of cells) {
    const [x, z] = key.split(',').map(Number);
    for (let i = 0; i < R; i++) for (let j = 0; j < R; j++) {
      const [u, v] = [Math.round((x - 0.5) * R) + i, Math.round((z - 0.5) * R) + j], q = [point(u, v), point(u, v + 1), point(u + 1, v), point(u + 1, v + 1)];
      if (q.some((k) => how[k] > 0 && how[k] < 1)) idx.push(q[0], q[1], q[2], q[2], q[1], q[3]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  let n = 0;
  const bits: Bit[] = [{ g, c: (x, y, z) => { const t = how[n++]; return WET.clone().lerp(CRUST, Math.min(1, Math.max(0, y * 7 + (fbm(x * 5, z * 5, 3) - 0.45) * 0.9))).lerp(C('#3a3216'), 0.6 * Math.min(1, Math.max(0, t * 2.2 - 1.3))); } }];
  // 흩어진 흙덩이: 둔덕에 많고 풀밭으로 갈수록 드물고 작다
  const spot = ([x, z, a, b]: number[], from: number, to: number) => { const o = 0.5 + from + (to - from) * r() ** 1.5, k = between(r, -0.55, 0.55); return [x + a * o + b * k, z + b * o + a * k]; };
  for (const side of sides) for (let i = 0; i < (LITE ? 3 : 13); i++) {
    const [x, z] = spot(side, -0.1, 0.62), d = far(x, z), size = between(r, 0.011, 0.024) * (r() < 0.22 ? 1.9 : 1) * (1 - 0.5 * Math.max(0, d));
    bits.push(clod(r, vec(x, Math.max(0, height(x, z, d)) + size * 0.3, z), size, between(r, 0.15, 0.8)));
  }
  const group = new THREE.Group(), soil = new THREE.Mesh(join(bits), edgeMaterial);
  soil.receiveShadow = true;
  group.add(soil);
  // 앞쪽 모서리의 등불: 밤에 밭의 작물과 길을 비춘다
  const [lx, lz] = [0, 1].map((a) => Math.max(...tiles.map((t) => t[a])) + 0.82);
  group.add(solid(join([board(r, [0.07, 1.05, 0.07], [lx, 0.5, lz], '#7b573a', 'plank', 2), board(r, [0.34, 0.05, 0.05], [lx - 0.11, 0.98, lz], '#7b573a', 'deck', 1), ...lantern(lx - 0.22, 0.75, lz)]), main), flame(lx - 0.22, 0.75, lz));
  if (!weeds) return group;

  // 경계의 잡풀: 휘어지는 긴 풀, 땅에 퍼진 넓은 잎, 작은 꽃이 핀 것
  const w = weave(), fresh = ['#4f8a2c', '#6aa036', '#86ad45', '#9aa650'].map((c) => C(c)), move = (base: number) => (p: THREE.Vector3) => 0.5 * Math.max(0, p.y - base) ** 1.5;
  for (const side of sides) for (let i = 0; i < (LITE ? 2 : 6); i++) {
    const [x, z] = spot(side, -0.05, 0.5), base = Math.max(0, height(x, z)) - 0.01, kind = r() < 0.5 ? 0 : r() < 0.6 ? 1 : 2, tint = fresh[Math.floor(r() * 4)], big = between(r, 0.75, 1.25), sway = move(base);
    for (let k = 0, many = [9, 7, 5][kind]; k < many; k++) {
      const a = (k / many) * 6.28 + r() * 0.8, d = vec(Math.cos(a), 0, Math.sin(a)), M = LITE ? 2 : 4, L = big * [between(r, 0.13, 0.27), between(r, 0.08, 0.13), between(r, 0.07, 0.12)][kind], lean = [0.25, 0.95, 0.6][kind], droop = between(r, 0.5, 1.5), q = vec(x, base, z).addScaledVector(d, 0.012), leaf = [q.clone()];
      for (let s = 1; s <= M; s++) { const e = lean + (droop * s) / M; q.addScaledVector(d, (Math.sin(e) * L) / M).addScaledVector(UP, Math.max(-0.01, (Math.cos(e) * L) / M)); leaf.push(q.clone()); }
      const c = tint.clone().multiplyScalar(between(r, 0.8, 1.15));
      w.blade(leaf, big * [0.0085, 0.024, 0.017][kind], vec(-d.z, 0, d.x), between(r, -0.8, 0.8), (t) => c.clone().multiplyScalar(0.5 + 0.6 * t), sway, 0.45);
    }
    if (kind === 2) for (let k = 0; k < 3; k++) { // 꽃대와 꽃
      const a = r() * 6.28, H = between(r, 0.1, 0.17) * big, top = vec(x + Math.cos(a) * 0.05, base + H, z + Math.sin(a) * 0.05), petal = C(['#fff6e0', '#ffd34d', '#d9b3e6'][Math.floor(r() * 3)]);
      w.tube([vec(x, base, z), vec(x + Math.cos(a) * 0.02, base + H * 0.6, z + Math.sin(a) * 0.02), top], 3, () => 0.003, () => tint, sway);
      for (let j = 0; j < 5; j++) { const b = (j / 5) * 6.28, d = vec(Math.cos(b), 0.35, Math.sin(b)).normalize(); w.grain(top.clone().addScaledVector(d, 0.011), d, UP, 0.013, 0.006, petal, sway(top)); }
    }
  }
  const grass = solid(join([w.bit()]), weedMaterial);
  group.add(grass);
  return group;
};
