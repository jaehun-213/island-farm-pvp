import * as THREE from 'three';
import { std } from './lite';
import look from '../../../data/look.json';
import { rand as rng } from '../../../shared/place';
import { copyLook, type Look } from '../../../shared/day';

// 지금 시각의 빛과 색(shared/day.ts가 매 장면 섞어 넣는다). 셰이더는 이 값을 그대로 읽는다
export const now: Look = copyLook('sunset');
const live = (k: keyof Look) => ({ get value() { return now[k]; } });
// 모든 셰이더가 같이 쓰는 값(시간, 해, 플레이어 위치)
export const sunDir = new THREE.Vector3().fromArray(now.dir).normalize();
export const shared = {
  uTime: { value: 0 },
  uClear: { value: new THREE.Vector2() }, // 카메라 앞을 비우는 거리(안쪽은 모두, 바깥쪽부터 비우기 시작)
  uBody: { value: new THREE.Vector3() }, // 카메라에서 본 내 몸의 자리(가로/깊이, 세로/깊이, 깊이). 깊이 0이면 쓰지 않는다
  uPlop: { value: new THREE.Vector4() }, // 물에 떨어진 것: 자리(x, z), 시각, 세기
  uWake: { value: new THREE.Vector4() }, // 가는 배: 자리(x, z)와 가는 방향 × 빠르기(0이면 물살 없음)
  uSun: { value: sunDir },
  uSunColor: { value: new THREE.Color().fromArray(now.sun) },
  uUp: { value: 1 }, // 해나 달이 떠 있는 정도. 수평선에 걸리면 0
  uMoon: { value: 0 }, // 떠 있는 것이 달이면 1
  uZenith: live('zenith'), uMid: live('mid'), uHorizon: live('horizon'), uGlow: live('glow'), uLow: live('low'), uHalo: live('halo'), uSunGlow: live('sunGlow'), uSunAmount: live('sunAmount'),
  uDisc: live('disc'), uDiscSize: live('discSize'), uStars: live('stars'), uDim: live('dim'), uRim: live('rim'), uLeaf: live('leaf'), uGrass: live('grass'),
  uShallow: live('shallow'), uWaterMid: live('waterMid'), uDeep: live('deep'), uCap: live('cap'), uFoam: live('foam'), uBed: live('bed'), uSpark: live('spark'), uTight: live('tight'), uRipples: live('ripple'),
  uSat: live('sat'), uCurve: live('curve'), uDark: live('dark'), uLight: live('light'), uVignette: live('vignette'),
  uPlayer: { value: new THREE.Vector3() },
  uTint: { value: new THREE.Color(1, 1, 1) }, // 장소 분위기: PvP 섬은 하늘과 바다를 어둡고 붉게
  uPattern: { value: null as THREE.Texture | null }, // 이어 붙이는 무늬 그림(patternTexture)
  uDry: { value: 0 }, // 풀이 마른 정도(하드로 갈수록)
  // 땅 색: 모래(바깥)와 풀밭 자리(안쪽). 사막·화산섬·남극은 장소 분위기에서 바꾼다
  uSandLo: { value: new THREE.Color().fromArray(look.ground.sand[0]) },
  uSandHi: { value: new THREE.Color().fromArray(look.ground.sand[1]) },
  uFieldLo: { value: new THREE.Color().fromArray(look.ground.field[0]) },
  uFieldHi: { value: new THREE.Color().fromArray(look.ground.field[1]) },
  uFarTint: { value: new THREE.Color(1, 1, 1) }, // 먼 섬 색
  uFarSnow: { value: 0 }, // 먼 섬이 눈에 덮인 정도(남극)
  uFarGray: { value: 0 }, // 먼 섬의 초록을 뺀 정도(나무 없는 땅)
  uStorm: { value: 0 }, // 하늘을 덮은 비구름의 정도(폭풍섬)
  uBow: { value: 0 }, // 무지개의 진하기(폭풍섬에 피뢰침을 세운 뒤)
  uFlash: { value: 0 }, // 번개가 하늘을 비추는 정도
  uRipple: { value: 0 }, // 바람이 모래(눈)에 새긴 물결 자국의 세기
  uMote: { value: new THREE.Color(1.3, 1.07, 0.62) }, // 떠다니는 알갱이: 꽃가루, 모래 먼지, 재, 눈
  uDot: { value: 1 }, // 알갱이 크기 배율. 화질을 낮춰도 화면에서는 같은 크기로 보인다
  uMoteMove: { value: new THREE.Vector3(0.22, 0, 0.1) },
};

// 설정에서 끈 것: 번쩍임(번개, 총구 불꽃, 맞을 때 붉은 화면)
export const safe = { flash: true };

// 하늘색: 해와의 각도, 높이로 계산한다. 물 반사와 먼 안개도 같은 식을 쓴다
export const skyGLSL = /* glsl */ `
uniform vec3 uZenith, uMid, uHorizon, uGlow, uSunGlow; uniform vec2 uLow, uSunAmount; uniform float uHalo, uUp;
vec3 skyBase(vec3 d, vec3 sun){
  float y = max(d.y, 0.0);
  float s = max(dot(d, sun), 0.0);
  vec3 c = mix(uHorizon, uMid, 1.0 - exp(-y * 9.0));
  c = mix(c, uZenith, 1.0 - exp(-y * 2.0));
  float low = exp(-y * 8.0);
  c = mix(c, uGlow, low * (uLow.x + uLow.y * uUp * pow(s, 4.0)));
  c = mix(c, uGlow, uHalo * uUp * pow(s, 14.0));
  c += uSunGlow * uUp * (pow(s, 60.0) * uSunAmount.x + pow(s, 400.0) * uSunAmount.y);
  return c;
}
vec2 skyUv(vec3 d){ return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, sqrt(clamp(d.y, 0.0, 1.0))); }
`;
// 구름 그림: 시간대마다 한 장. 넘어가는 동안만 두 장을 섞는다
export const cloudGLSL = /* glsl */ `
uniform sampler2D uClouds, uClouds2; uniform float uCloudMix;
vec4 cloudAt(vec2 p, float l){ vec4 a = textureLod(uClouds, p, l); return uCloudMix > 0.0 ? mix(a, textureLod(uClouds2, p, l), uCloudMix) : a; }`;

// 바람 자국: 마루가 구불구불한 잔물결의 기울기. 멀어지면 지운다(자글거림 방지)
export const rippleGLSL = /* glsl */ `
vec2 ripple(vec2 p, float dist){
  float w = sin(p.x * 0.9 + p.y * 0.43) * 1.1 + sin(p.x * 2.3 - p.y * 1.1) * 0.6 + sin(p.x * 5.1 + p.y * 2.7) * 0.22;
  float a = p.y * 21.0 + p.x * 6.0 + w * 2.6;
  float some = 0.45 + 0.55 * sin(p.x * 0.7 + 1.3) * sin(p.y * 0.55 + p.x * 0.3);
  return vec2(0.26, 0.96) * some * (cos(a) + 0.35 * cos(a * 2.0 + 0.6)) * (1.0 - smoothstep(7.0, 26.0, dist));
}`;

// 모래 위로 밀려왔다 물러나는 물(높이 m). x: 지금 올라온 높이, y: 이번 물결이 가장 높이 올라온 곳, z: 이번 물결의 진행(0~1). 바다의 파도(water.ts breaker)가 닿는 때에 맞춘다
export const swashGLSL = /* glsl */ `
vec3 swash(vec2 p, float t){
  float x = fract(t * 0.105 + 0.847 + sin(p.x * 0.16) * 0.10 + sin(p.y * 0.19 + 1.0) * 0.10 + sin(p.x * 1.3 + p.y * 0.9) * 0.018);
  float top = (0.5 + 0.38 * sin(p.x * 0.21 + p.y * 0.17 + t * 0.13) + 0.12 * sin(p.x * 1.9 - p.y * 1.4 + 2.0)) * 0.115 + 0.012 * sin(p.x * 4.3 + p.y * 3.7);
  return vec3(top * (x < 0.15 ? smoothstep(0.0, 0.15, x) : 1.0 - smoothstep(0.15, 0.72, x)), top, x);
}`;
export const swash = (px: number, pz: number, t: number) => {
  const u = t * 0.105 + 0.847 + Math.sin(px * 0.16) * 0.1 + Math.sin(pz * 0.19 + 1) * 0.1 + Math.sin(px * 1.3 + pz * 0.9) * 0.018, x = u - Math.floor(u), ease = THREE.MathUtils.smoothstep;
  const top = (0.5 + 0.38 * Math.sin(px * 0.21 + pz * 0.17 + t * 0.13) + 0.12 * Math.sin(px * 1.9 - pz * 1.4 + 2)) * 0.115 + 0.012 * Math.sin(px * 4.3 + pz * 3.7);
  return top * (x < 0.15 ? ease(x, 0, 0.15) : 1 - ease(x, 0.15, 0.72));
};

// 물에 무엇이 떨어진 자리에서 동그란 물결이 퍼지고 거품이 천천히 꺼진다(water.ts가 그린다)
export const plopAt = ({ x, z }: { x: number; z: number }, power: number) => void shared.uPlop.value.set(x, z, shared.uTime.value, power);

// 난수: 새로고침해도 같은 섬이 나오게 씨앗을 고정한다
export { rng };
const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const noise2 = (x: number, y: number) => {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const s = (t: number) => t * t * (3 - 2 * t);
  const [u, v] = [s(x - ix), s(y - iy)];
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
export const fbm = (x: number, y: number, oct = 5) => {
  let s = 0, a = 0.5;
  for (let i = 0; i < oct; i++, a /= 2, x = x * 2.03 + 17, y = y * 2.03 + 9) s += a * noise2(x, y);
  return s;
};

// 이어 붙여도 티가 안 나는 무늬 그림: rg 잔물결 기울기, b 거품 그물, a 부드러운 얼룩
export const patternTexture = (size = 256) => {
  const r = rng(7);
  const cellsN = 12;
  const pts = Array.from({ length: cellsN * cellsN }, () => [r(), r()]);
  const lat = [8, 16, 32, 64].map((n) => ({ n, v: Array.from({ length: n * n }, () => r()) }));
  const vn = (l: { n: number; v: number[] }, x: number, y: number) => {
    const [fx, fy] = [x * l.n, y * l.n];
    const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
    const s = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
    const [u, v] = [s(fx - ix), s(fy - iy)];
    const g = (a: number, b: number) => l.v[(b % l.n) * l.n + (a % l.n)];
    return (g(ix, iy) * (1 - u) + g(ix + 1, iy) * u) * (1 - v) + (g(ix, iy + 1) * (1 - u) + g(ix + 1, iy + 1) * u) * v;
  };
  const H = new Float32Array(size * size), soft = new Float32Array(size * size), cell = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [u, v] = [x / size, y / size];
    const n = lat.map((l) => vn(l, u, v));
    soft[y * size + x] = n[0] * 0.5 + n[1] * 0.27 + n[2] * 0.15 + n[3] * 0.08;
    // 능선처럼 뾰족한 잔물결
    H[y * size + x] = (1 - Math.abs(n[0] * 2 - 1)) * 0.55 + (1 - Math.abs(n[1] * 2 - 1)) * 0.3 + (1 - Math.abs(n[2] * 2 - 1)) * 0.13;
    const [cx, cy] = [u * cellsN + (n[1] - 0.5) * 0.7, v * cellsN + (n[2] - 0.5) * 0.7];
    let a = 9, b = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [gx, gy] = [Math.floor(cx) + i, Math.floor(cy) + j];
      const p = pts[((gy + cellsN) % cellsN) * cellsN + ((gx + cellsN) % cellsN)];
      const d = Math.hypot(gx + p[0] - cx, gy + p[1] - cy);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    cell[y * size + x] = 1 - Math.min(1, (b - a) * 1.7);
  }
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => H[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    data[i * 4] = Math.max(0, Math.min(255, 128 + (at(x + 1, y) - at(x - 1, y)) * 900));
    data[i * 4 + 1] = Math.max(0, Math.min(255, 128 + (at(x, y + 1) - at(x, y - 1)) * 900));
    data[i * 4 + 2] = cell[i] * 255;
    data[i * 4 + 3] = soft[i] * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
};

// 모서리를 살짝 깎은 상자(44삼각형). RoundedBoxGeometry 1단(108삼각형)과 겉모습이 같고 면마다 법선이 이어져 모서리가 부드럽게 빛난다
export const bevel = (x: number, y: number, z: number, r: number) => {
  const h = [x / 2, y / 2, z / 2], k = Math.min(r, ...h), pos: number[] = [], nor: number[] = [], idx: number[] = [];
  // 모서리(8개)마다 세 면 쪽으로 꼭짓점 하나씩: id(모서리, 축)
  const id = (s: number[], a: number) => ((s[0] > 0 ? 4 : 0) + (s[1] > 0 ? 2 : 0) + (s[2] > 0 ? 1 : 0)) * 3 + a;
  for (let i = 0; i < 8; i++) for (let a = 0; a < 3; a++) {
    const s = [i & 4 ? 1 : -1, i & 2 ? 1 : -1, i & 1 ? 1 : -1];
    for (let j = 0; j < 3; j++) pos.push(s[j] * (j === a ? h[j] : h[j] - k)), nor.push(j === a ? s[j] : 0);
  }
  const P = (i: number) => new THREE.Vector3().fromArray(pos, i * 3);
  const tri = (a: number, b: number, c: number) => { // 바깥을 보게 감는다(상자 가운데가 원점)
    const out = P(b).sub(P(a)).cross(P(c).sub(P(a))).dot(P(a).add(P(b)).add(P(c))) > 0;
    idx.push(a, out ? b : c, out ? c : b);
  };
  const quad = (a: number, b: number, c: number, d: number) => (tri(a, b, c), tri(a, c, d));
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const [u, v] = [(a + 1) % 3, (a + 2) % 3], at = (p: number, q: number) => { const c = [0, 0, 0]; c[a] = s; c[u] = p; c[v] = q; return c; };
    quad(id(at(-1, -1), a), id(at(1, -1), a), id(at(1, 1), a), id(at(-1, 1), a)); // 면
    for (const t of [-1, 1]) { // a축과 u축 면 사이의 모서리 띠
      const [p, q] = [at(t, -1), at(t, 1)];
      quad(id(p, a), id(q, a), id(q, u), id(p, u));
    }
  }
  for (let i = 0; i < 8; i++) tri(i * 3, i * 3 + 1, i * 3 + 2); // 꼭지
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
};

// 조각들을 색 입혀 하나로 합친다(그리는 횟수를 줄이려고). sway: 바람에 흔들리는 정도
type V3 = [number, number, number];
// 무엇으로 만들었나: 번호, 거칠기, 쇠인 정도. 적지 않으면 재질에 적힌 값(나무)이다
export const stuff = { wood: [0], iron: [1, 0.42, 0.6], stone: [2, 0.94, 0], gloss: [3, 0.34, 0], cloth: [4, 1, 0], leather: [5, 0.5, 0], plank: [6, 0.86, 0], deck: [7, 0.86, 0], painted: [8, 0.55, 0] } as const;
export type Bit = { g: THREE.BufferGeometry; c: THREE.ColorRepresentation | ((x: number, y: number, z: number) => THREE.Color); p?: V3; r?: V3; s?: V3 | number; sway?: number | ((x: number, y: number, z: number) => number); flat?: boolean; of?: keyof typeof stuff | ((x: number, y: number, z: number) => keyof typeof stuff) }; // flat: 삼각형마다 한 가지 색(줄무늬가 번지지 않게)
export const join = (bits: Bit[]) => {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], sw: number[] = [], of: number[] = [], idx: number[] = [];
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), nm = new THREE.Matrix3(), q = new THREE.Quaternion();
  for (const b of bits) {
    const g = b.flat && b.g.index ? b.g.toNonIndexed() : b.g, base = pos.length / 3, tri = g.index; // 이웃 삼각형이 꼭짓점을 함께 써서 그래픽카드 일이 크게 준다
    for (let i = 0, n = tri?.count ?? g.attributes.position.count; i < n; i++) idx.push(base + (tri ? tri.getX(i) : i));
    const s = typeof b.s === 'number' ? [b.s, b.s, b.s] : b.s ?? [1, 1, 1];
    m.compose(new THREE.Vector3(...(b.p ?? [0, 0, 0])), q.setFromEuler(new THREE.Euler(...(b.r ?? [0, 0, 0]))), new THREE.Vector3(...(s as V3)));
    nm.getNormalMatrix(m);
    const fixed = typeof b.c === 'function' ? null : new THREE.Color(b.c);
    const at = g.attributes.position, mid = new THREE.Vector3(), one = new THREE.Vector3();
    for (let i = 0; i < at.count; i++) {
      if (b.flat && i % 3 === 0) {
        mid.set(0, 0, 0);
        for (let k = 0; k < 3; k++) mid.add(one.fromBufferAttribute(at, i + k));
        mid.divideScalar(3).applyMatrix4(m);
      }
      v.fromBufferAttribute(at, i).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      const o = b.flat ? mid : v;
      const c = fixed ?? (b.c as (x: number, y: number, z: number) => THREE.Color)(o.x, o.y, o.z);
      col.push(c.r, c.g, c.b);
      sw.push(typeof b.sway === 'function' ? b.sway(v.x, v.y, v.z) : b.sway ?? 0);
      of.push(stuff[typeof b.of === 'function' ? b.of(v.x, v.y, v.z) : b.of ?? 'wood'][0]);
      v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize();
      nor.push(v.x, v.y, v.z);
    }
  }
  return weld(new Map([['position', pos], ['normal', nor], ['color', col], ['sway', sw], ['stuff', of]]), idx);
};
// 자리·방향·색이 똑같은 꼭짓점은 하나만 남긴다(모양은 그대로, 그래픽카드가 계산할 점은 몇 분의 일)
const weld = (from: Map<string, number[]>, idx: number[]) => {
  const n = from.get('sway')!.length, lists = [...from.values()], wide = lists.map((l) => l.length / n), W = wide.reduce((a, b) => a + b, 0);
  const all = new Float32Array(n * W), bits = new Int32Array(all.buffer), size = 2 ** Math.ceil(Math.log2(n * 2 + 2)), slots = new Int32Array(size).fill(-1), to = new Int32Array(n);
  let kept = 0;
  for (let i = 0; i < n; i++) {
    let at = kept * W, h = 0; // 남길 자리에 먼저 적어 보고, 같은 것이 있으면 다음 점이 덮어쓴다
    lists.forEach((l, j) => { for (let k = 0; k < wide[j]; k++) all[at++] = l[i * wide[j] + k] + 0; });
    for (let k = kept * W; k < at; k++) h = Math.imul(h ^ bits[k], 16777619) ^ (h >>> 13);
    const same = (o: number) => { for (let k = 0; k < W; k++) if (bits[o * W + k] !== bits[kept * W + k]) return false; return true; };
    for (h &= size - 1; slots[h] >= 0 && !same(slots[h]); h = (h + 1) & (size - 1));
    to[i] = slots[h] < 0 ? (slots[h] = kept++) : slots[h];
  }
  const out = new THREE.BufferGeometry();
  let off = 0;
  [...from.keys()].forEach((name, j) => {
    const a = new Float32Array(kept * wide[j]);
    for (let i = 0; i < a.length; i++) a[i] = all[Math.floor(i / wide[j]) * W + off + (i % wide[j])];
    out.setAttribute(name, new THREE.BufferAttribute(a, wide[j]));
    off += wide[j];
  });
  out.setIndex(idx.map((i) => to[i]));
  return out;
};

// 바람: 정점을 물결치듯 민다
export const windGLSL = /* glsl */ `
float gustAt(vec2 p, float t){ // 들판을 가로지르며 지나가는 바람 물결
  float a = dot(p, vec2(0.94, 0.34)) * 2.1 + sin(dot(p, vec2(-0.34, 0.94)) * 1.1 + t * 0.35) * 0.8 - t * 2.6, g = 0.5 + 0.5 * sin(a);
  return g * g * (0.6 + 0.4 * sin(a * 0.31 + 1.7));
}
vec3 windAt(vec3 w, float t){
  float g = sin(w.x * 0.55 + w.z * 0.35 + t * 1.5) * 0.6 + sin(w.x * 1.7 - w.z * 1.1 + t * 2.7) * 0.25;
  float f = sin(w.x * 7.0 + w.z * 9.0 + t * 6.0) * 0.12;
  return vec3(g + f + 0.35, 0.0, (g - f) * 0.5) * 0.75 + vec3(0.94, 0.0, 0.34) * gustAt(w.xz, t) * 1.1;
}`;
// 오래된 널빤지(plank 세로, deck 가로)와 칠한 널(painted): 널마다 다른 나뭇결과 옹이, 햇볕에 바랜 얼룩, 아래에서 올라온 물때, 처마에서 흘러내린 자국, 벗겨진 칠
const boards = /* glsl */ `
#ifdef STANDARD
  float high = 0.0;
  if (vStuff > 5.5) {
    vec3 q = vGrain / 90.0, w = fwidth(q); float px = max(w.x, max(w.y, w.z)), up = q.y;
    if (abs(vStuff - 7.0) < 0.5) q = q.yxz;
    vec3 g = q + dot(vColor.rgb, vec3(5.17, 11.33, 7.19)) * vec3(1.0, 3.7, 1.9);
    float wide = mottle(g * vec3(52.0, 2.4, 52.0)) - 0.5, thin = (mottle(g * vec3(190.0, 7.0, 190.0)) - 0.5) * (1.0 - smoothstep(0.003, 0.009, px));
    float knot = smoothstep(0.84, 0.93, mottle(g * vec3(11.0, 5.0, 11.0) + 9.0)), line = wide * 0.62 + thin * 0.5;
    float sun = smoothstep(0.35, 0.8, mottle(g * vec3(4.0, 1.5, 4.0))), damp = (1.0 - smoothstep(0.0, 0.42, up - 0.62 * mottle(vec3(q.x * 15.0, 3.0, q.z * 15.0)) + 0.06)) * float(abs(vStuff - 7.0) > 0.5);
    float drip = smoothstep(0.6, 0.78, mottle(vec3(q.x * 24.0, q.y * 1.1, q.z * 24.0) + 4.0));
    high = line * 0.0042 - knot * 0.002;
    float bare = 1.0;
    if (vStuff > 7.5) { // 칠: 모서리와 아래쪽부터 벗겨져 속의 나무가 보인다
      float chip = mottle(q * vec3(21.0, 8.0, 21.0) + 2.0) * 0.55 + mottle(q * vec3(75.0, 24.0, 75.0)) * 0.35 + line * 0.35 + damp * 0.16;
      bare = smoothstep(0.625, 0.65, chip);
      diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + thin * 0.25), vec3(0.3, 0.19, 0.11), bare);
      roughnessFactor = mix(roughnessFactor, 0.9, bare); high -= bare * 0.0016;
    }
    vec3 old = vec3(dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2))) * vec3(1.18, 1.06, 0.92);
    diffuseColor.rgb = mix(diffuseColor.rgb, old, sun * 0.42 * (vStuff > 7.5 ? 0.25 : 1.0)) * (1.0 + line * mix(0.35, 1.05, bare)) * (1.0 - knot * 0.5 * bare);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.4, 0.47, 0.33), damp * 0.85) * (1.0 - drip * 0.3);
    roughnessFactor = clamp(roughnessFactor - line * 0.25, 0.05, 1.0);
  }
#endif`;
// 물체용 재질 하나: 색은 정점에서, 잎은 빛이 살짝 비쳐 보인다
export const paint = (opts: THREE.MeshStandardMaterialParameters = {}, glow = 0) => {
  const m = std({ vertexColors: true, roughness: 0.82, ...opts });
  const hook = (withGlow: boolean, drawn: boolean) => (s: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float sway, stuff; varying float vStuff; uniform float uTime; varying float vSway; varying float vRoot, vGust; ${windGLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSway = sway; vRoot = 1.0; vStuff = stuff; vGust = 0.0;
        #ifdef USE_INSTANCING
          vRoot = position.y;
          vec3 ww = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          vGust = (gustAt(ww.xz, uTime) - 0.3) * min(sway * 9.0, 1.0) + 0.22 * (sin(ww.x * 1.7 + 2.0 * sin(ww.z * 1.3)) * sin(ww.z * 2.1 + ww.x * 0.7)); // 누운 이삭은 밝고, 밭 군데군데 빛깔이 다르다
        #else
          vec3 ww = (modelMatrix * vec4(position, 1.0)).xyz;
        #endif
        vec3 blow = windAt(ww, uTime) * sway * vec3(1.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          blow = (vec4(blow, 0.0) * instanceMatrix).xyz; // 돌려 놓은 칸도 같은 쪽으로 눕는다
        #endif
        transformed += blow;`);
    if (drawn) s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vStuff;')
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        ${Object.values(stuff).slice(1).map(([n, rough, metal]) => `if (abs(vStuff - ${n}.0) < 0.5) roughnessFactor += ${rough!.toFixed(2)} - roughness, metalnessFactor = ${metal!.toFixed(2)};`).join('\n        ')}
        roughnessFactor = clamp(roughnessFactor, 0.05, 1.0);
        ${boards}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef STANDARD
        if (vStuff > 5.5) normal = relief(normal, high, faceDirection);
        #endif`);
    if (withGlow) s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSun; uniform vec3 uSunColor; uniform vec2 uClear; uniform vec3 uBody; uniform float uLeaf; varying float vSway; varying float vRoot, vGust;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.38, 1.06, smoothstep(0.0, 0.6, vRoot)) * (1.0 + vGust * 0.5);') // 작물 아래쪽은 서로 가려 어둡다
      .replace('#include <opaque_fragment>', `
        // 카메라 바로 앞을 가리는 잎과 깃대는 고르게 솎아 비운다
        float keep = smoothstep(uClear.x, uClear.y, vViewPosition.z);
        // 나무 꼭대기의 잎이 내 몸을 가리면 그 둘레만 비운다
        if (vViewPosition.z < uBody.z - 0.8 && cameraPosition.y - dot(viewMatrix[1].xyz, vViewPosition) > 1.7)
          keep = min(keep, 0.12 + smoothstep(0.55, 1.1, length((vViewPosition.xy / vViewPosition.z - uBody.xy) * uBody.z * vec2(1.25, 0.8))));
        if (keep < 1.0 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= keep) discard;
        { vec3 sv = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
          float back = pow(max(dot(-normalize(vViewPosition), sv), 0.0), 2.0);
          vec3 through = diffuseColor.rgb * uSunColor * (0.25 + 1.6 * back) * uLeaf * ${glow.toFixed(2)} * step(0.0001, vSway) * (abs(vStuff - 2.0) < 0.5 ? 0.3 : 1.0);
          outgoingLight = (outgoingLight + through) / (1.0 + max(0.0, outgoingLight.r + through.r - 0.55) * 0.75); } // 빛을 등진 이삭과 잎이 하얗게 타지 않게 눌러 결이 남게 한다
        #include <opaque_fragment>`);
  };
  m.onBeforeCompile = hook(glow > 0, true);
  m.customProgramCacheKey = () => `paint${glow}`;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = hook(false, false);
  depth.customProgramCacheKey = () => 'paintDepth';
  m.userData.depth = depth;
  return m;
};
// 소품 파일들이 함께 쓰는 색과 재질. 재질이 같아야 한 번에 묶어 그린다
export const C = (c: THREE.ColorRepresentation, k = 1) => new THREE.Color(c).multiplyScalar(k);
export const main = paint({ side: THREE.DoubleSide });
// 창문 그림: 방 안 등잔 둘레가 밝고 구석은 어둡다. 커튼이 양옆을 가린다
const room = (() => {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = 64;
  const warm = g.createRadialGradient(37, 24, 2, 34, 30, 44);
  [[0, '#ffffff'], [0.16, '#ffdf9e'], [0.45, '#c97b34'], [1, '#4a2210']].forEach(([at, col]) => warm.addColorStop(+at, String(col)));
  g.fillStyle = warm; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#3a1c10'; g.fillRect(0, 49, 64, 15); g.fillRect(46, 38, 9, 12); g.fillRect(12, 43, 15, 7); // 탁자와 물건
  for (const s of [0, 1]) for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#8c4a26' : '#70371c'; g.beginPath(); g.moveTo(s ? 64 - i * 4 : i * 4, 0); g.lineTo(s ? 60 - i * 4 : i * 4 + 4, 0); g.lineTo(s ? 62 - i * 2 : i * 2 + 2, 64); g.lineTo(s ? 64 - i * 2 : i * 2, 64); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
// 불빛: 창문, 매단 등불, 작은 등잔, 밝은 길잡이 등. 저마다 색과 밝기(power), 둘레를 비추는 세기(cast)가 다르다
const lit = (emissive: string, power: number, cast: number, more = {}) => Object.assign(std({ color: '#ffd28a', emissive, emissiveIntensity: look.lampGlow * power, ...more }), { userData: { power, cast } });
export const bulbs = { window: lit('#ffb45c', 1, 1.15, { emissiveMap: room, color: '#3a2415' }), hung: lit('#ff9a38', 1, 0.9), small: lit('#ff7f26', 0.62, 0.45), post: lit('#ffc06a', 1.2, 1.1) };
export const isLamp = (m: unknown) => Object.values(bulbs).some((b) => b === m);

// 화면에서 빼면서 모양을 그래픽 메모리에서도 내린다(다시 쓰면 저절로 다시 올라간다)
export const discard = (o: THREE.Object3D) => {
  o.removeFromParent();
  o.traverse((c) => { if (c instanceof THREE.Mesh || c instanceof THREE.LineSegments) c.geometry.dispose(); });
};

export const solid = (g: THREE.BufferGeometry, m: THREE.MeshStandardMaterial) => {
  const o = new THREE.Mesh(g, m);
  o.castShadow = o.receiveShadow = true;
  if (m.userData.depth) o.customDepthMaterial = m.userData.depth;
  return o;
};
