import * as THREE from 'three';
import { LITE, seg } from './lite';
import palette from '../../../data/palette.json';
import places from '../../../data/places.json';
import { bevel, bulbs, C, join, main, noise2, paint, rng, shared, solid, type Bit } from './common';

const leafy = paint({ roughness: 0.55, side: THREE.DoubleSide }, 0.45);
const cache = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => Bit[]) => {
  if (!cache.has(key)) cache.set(key, join(make()));
  return cache.get(key)!;
};
const cyl = (a: number, b: number, h: number, s = 8) => new THREE.CylinderGeometry(a, b, h, seg(s));
const box = (x: number, y: number, z: number, r = 0.015) => LITE ? new THREE.BoxGeometry(x, y, z) : bevel(x, y, z, r);

// 초가지붕 오두막
export const hutModel = () => {
  const g = new THREE.Group();
  const [W, D, H] = [2.0, 1.6, 1.35];
  g.add(solid(once('hut', () => {
    const r = rng(12);
    const bits: Bit[] = [];
    const wood = (a = '#b07a48', b = '#7a4d2b') => C(a).lerp(C(b), r());
    // 널빤지 벽(앞은 문과 창문 자리를 비운다)
    const N = 13;
    for (let i = 0; i < N; i++) {
      const x = -W / 2 + (i + 0.5) * (W / N), w = W / N - 0.012;
      bits.push({ g: box(w, H, 0.06), c: wood(), p: [x, 0.25 + H / 2, -D / 2] });
      const door = x > -0.62 && x < -0.05, win = x > 0.25 && x < 0.75;
      if (win) {
        bits.push({ g: box(w, 0.5, 0.06), c: wood(), p: [x, 0.5, D / 2] }, { g: box(w, 0.36, 0.06), c: wood(), p: [x, 0.25 + H - 0.18, D / 2] });
      } else if (!door) bits.push({ g: box(w, H, 0.06), c: wood(), p: [x, 0.25 + H / 2, D / 2] });
      else bits.push({ g: box(w, 0.2, 0.06), c: wood(), p: [x, 0.25 + H - 0.1, D / 2] });
    }
    for (const s of [-1, 1]) for (let i = 0; i < 10; i++) bits.push({ g: box(0.06, H, D / 10 - 0.012), c: wood(), p: [s * W / 2, 0.25 + H / 2, -D / 2 + (i + 0.5) * (D / 10)] });
    // 문, 창틀, 바닥, 계단
    for (let i = 0; i < 4; i++) bits.push({ g: box(0.13, H - 0.22, 0.04), c: C('#3f8f8a').lerp(C('#2d6b6d'), r()), p: [-0.55 + i * 0.14, 0.25 + (H - 0.2) / 2, D / 2 + 0.01] });
    bits.push({ g: new THREE.SphereGeometry(0.028, 10, 8), c: palette.wheat, of: 'iron', p: [-0.16, 0.82, D / 2 + 0.05] });
    for (const x of [0.22, 0.78]) bits.push({ g: box(0.05, 0.6, 0.08), c: '#f1e3c4', p: [x, 0.99, D / 2 + 0.01] });
    for (const y of [0.74, 0.99, 1.24]) bits.push({ g: box(0.6, y === 0.99 ? 0.03 : 0.05, 0.08), c: '#f1e3c4', p: [0.5, y, D / 2 + 0.01] });
    bits.push({ g: box(0.03, 0.5, 0.08), c: '#f1e3c4', p: [0.5, 0.99, D / 2 + 0.01] });
    bits.push({ g: box(0.62, 0.13, 0.15), c: '#8a5a33', p: [0.5, 0.65, D / 2 + 0.11] });
    for (let i = 0; i < 9; i++) bits.push({ g: new THREE.SphereGeometry(0.045, 8, 6), c: ['#ff7f6e', '#ffd76a', '#ffffff'][i % 3], p: [0.25 + i * 0.062, 0.76 + r() * 0.05, D / 2 + 0.12] }, { g: new THREE.SphereGeometry(0.055, 7, 5), c: '#4f9a3a', p: [0.25 + i * 0.062, 0.715, D / 2 + 0.1 + r() * 0.04] });
    for (let i = 0; i < 9; i++) bits.push({ g: box(2.5, 0.07, 0.235), c: wood('#a9794c', '#80563a'), p: [0, 0.215, -0.85 + i * 0.245] });
    for (const x of [-1.12, 1.12]) for (const z of [-0.8, 1.05]) bits.push({ g: cyl(0.055, 0.065, z > 0 ? 1.75 : 0.5), c: '#6f4729', p: [x, z > 0 ? 0.83 : 0.05, z] });
    for (let i = 0; i < 2; i++) bits.push({ g: box(0.75, 0.06, 0.24), c: wood(), p: [-0.34, 0.12 - i * 0.09, 1.23 + i * 0.2] });
    // 지붕: 짚단을 줄줄이 겹친다
    const top = 2.62, base = 1.5, halfX = 1.5, halfZ = 1.32;
    const rows = 9;
    // 짚단 하나: 납작하게 눌리고 끝이 들쭉날쭉하며, 결마다 밝기가 다르다
    const thatch = (len: number) => {
      const g = new THREE.ConeGeometry(LITE ? 0.13 : 0.085, len, 6, 1, true).translate(0, -len / 2 + 0.05, 0).scale(1, 1, 0.55), p = g.attributes.position;
      for (let i = 7; i < 14; i++) p.setY(i, p.getY(i) + (i % 2 ? 0.05 : -0.05) * (0.5 + r()));
      return g;
    };
    const straw = (k: number, light: number) => { const c = C('#f6cf80').lerp(C('#bd8745'), r() * k).multiplyScalar(light), turn = r() * 6; return (x: number, _y: number, z: number) => c.clone().multiplyScalar(0.86 + 0.2 * Math.sin(Math.atan2(z, x) * 3 + turn)); };
    for (let k = 0; k < rows; k++) {
      const t = k / rows, y = base + (top - base) * t;
      const [hx, hz] = [halfX * (1 - t * 0.66), halfZ * (1 - t * 0.98)];
      const ring: [number, number, number][] = [];
      const step = LITE ? 0.16 : 0.085;
      for (let x = -hx; x <= hx; x += step) ring.push([x, hz, 0], [x, -hz, Math.PI]);
      for (let z = -hz; z <= hz; z += step) ring.push([hx, z, Math.PI / 2], [-hx, z, -Math.PI / 2]);
      for (const [x, z, a] of ring) {
        const slope = Math.abs(Math.sin(a)) > 0.5 ? 0.72 : 0.86;
        const len = 0.40 + r() * 0.1;
        bits.push({ g: thatch(len).rotateX(-slope + (r() - 0.5) * 0.12), of: 'cloth', c: straw(0.75, 0.82 + t * 0.25), p: [x + (r() - 0.5) * 0.03, y + 0.07 + (r() - 0.5) * 0.04, z], r: [0, a, 0], sway: 0.0015 });
      }
    }
    bits.push({ g: box(2.5, 0.03, 2.2), c: '#6b4a2a', p: [0, 1.6, 0] });
    // 꼭대기: 짚을 양쪽으로 걸쳐 덮고 통나무로 눌러, 틈으로 뒤가 보이지 않는다
    bits.push({ g: box(1.16, 0.3, 0.26), c: '#8a6232', p: [0, 2.46, 0] });
    for (let x = -0.64; x < 0.65; x += LITE ? 0.14 : 0.07) for (const a of [0, Math.PI]) {
      bits.push({ g: thatch(0.42).rotateX(-0.78 + (r() - 0.5) * 0.1), of: 'cloth', c: straw(0.6, 1), p: [x + (r() - 0.5) * 0.03, 2.69, a ? 0.02 : -0.02], r: [0, a, 0], sway: 0.0015 });
    }
    bits.push({ g: new THREE.CapsuleGeometry(0.06, 1.2, 5, 10), c: '#a9743c', p: [0, 2.69, 0], r: [0, 0, Math.PI / 2] });
    // 벽에 기댄 서프보드. 띠마다 면을 나눠 색이 번지지 않게 한다
    const bands = [1, 0.32, 0.24, 0.14, -0.06, -1].map(Math.acos);
    for (let i = 0; i < 5; i++) bits.push({ g: new THREE.SphereGeometry(1, 20, i % 4 ? 2 : 8, 0, Math.PI * 2, bands[i], bands[i + 1] - bands[i]), of: 'gloss', c: i % 2 ? '#ff7f6e' : '#fff3d8', s: [0.17, 0.72, 0.035], p: [0.99, 0.92, 0.93], r: [-0.12, 0, 0.1] });
    return bits;
  }), main));
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.5), bulbs.window);
  glow.position.set(0.5, 0.99, D / 2 - 0.02);
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), bulbs.small);
  lantern.position.set(-1.12, 1.42, 1.17);
  g.add(glow, lantern);
  return g;
};

// 히비스커스 덤불과 고사리
export const bushModel = (kind: number) => solid(once(`bush${kind}`, () => {
  const r = rng(40 + kind);
  const bits: Bit[] = [];
  const petal = ['#ff5a4f', '#ff8fb0', '#ffc94d'][kind];
  const leaf = (len: number, w: number) => {
    const g = new THREE.PlaneGeometry(w, len, 2, 3).translate(0, len / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) / len;
      p.setXYZ(i, p.getX(i) * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)) * 1.1, p.getY(i), Math.abs(p.getX(i)) * 0.4 - t * t * len * 0.35);
    }
    g.computeVertexNormals();
    return g;
  };
  const n = LITE ? 60 : 150;
  for (let i = 0; i < n; i++) {
    const y = r(), a = r() * 6.283, R = 0.42 * Math.sqrt(1 - (y * 0.85) ** 2) * (0.8 + r() * 0.25);
    const [x, z, h] = [Math.cos(a) * R, Math.sin(a) * R, 0.06 + y * 0.5];
    bits.push({ g: leaf(0.17 + r() * 0.07, 0.10), c: C('#2c6420').lerp(C('#86b83e'), y * 0.6 + r() * 0.35).multiplyScalar(0.55 + y * 0.55), p: [x * 0.82, h, z * 0.82], r: [0.95 - y * 0.75 + (r() - 0.5) * 0.5, Math.PI / 2 - a, (r() - 0.5) * 0.7], sway: (_x, yy) => 0.035 * Math.max(0, yy) });
  }
  for (let i = 0; i < 11; i++) {
    const y = 0.15 + r() * 0.8, a = i * 2.4, R = 0.47 * Math.sqrt(1 - (y * 0.85) ** 2);
    const c = new THREE.Vector3(Math.cos(a) * R, 0.1 + y * 0.52, Math.sin(a) * R);
    const out = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().setY(c.y * 0.6).normalize());
    for (let k = 0; k < 5; k++) {
      const b = (k / 5) * 6.283;
      const g = new THREE.SphereGeometry(1, 6, 2).scale(0.048, 0.01, 0.036).rotateZ(0.45).translate(0.045, 0.012, 0).rotateY(b).applyQuaternion(out);
      bits.push({ g, c: petal, p: [c.x, c.y, c.z], sway: 0.012 });
    }
    bits.push({ g: new THREE.CylinderGeometry(0.006, 0.006, 0.07, 3).translate(0, 0.035, 0).applyQuaternion(out), c: '#fff0b0', p: [c.x, c.y, c.z], sway: 0.012 });
    bits.push({ g: new THREE.CylinderGeometry(0.005, 0.008, 0.24, 4).translate(0, -0.12, 0).applyQuaternion(out), c: '#3f7a2a', p: [c.x, c.y, c.z], sway: 0.012 }); // 꽃대는 잎 속까지
  }
  return bits;
}), leafy);

// 해변 소품: 조개, 불가사리, 자갈, 떠밀려 온 나무
export const pebbles = (() => {
  const r = rng(20);
  return Array.from({ length: 6 }, () => ({ c: r(), s: [0.02 + r() * 0.03, 0.015 + r() * 0.015, 0.02 + r() * 0.025] as [number, number, number], p: [(r() - 0.5) * 0.22, 0.01, (r() - 0.5) * 0.22] as [number, number, number] }));
})();
export const beachBits = (kind: number) => solid(once(`beach${kind}`, () => {
  const r = rng(kind * 9 + 2);
  if (kind === 0) {
    const g = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, p.getY(i) * (0.85 + 0.15 * Math.cos(a * 11))); }
    g.computeVertexNormals();
    return [{ g, of: 'gloss', c: (x: number, _y: number, z: number) => C('#ffe9dc').lerp(C('#f0a98e'), 0.5 + 0.5 * Math.sin(Math.hypot(x, z) * 190)), s: [0.055, 0.026, 0.048] }];
  }
  if (kind === 1) return [ // 가운데가 도톰하고 팔 끝이 둥근 별. 등에는 옅은 돌기
    { g: new THREE.SphereGeometry(1, 14, 8), c: '#ff7f50', of: 'stone', s: [0.034, 0.024, 0.034], p: [0, 0.012, 0] },
    ...Array.from({ length: 5 }, (_, i): Bit => ({ g: new THREE.SphereGeometry(1, 14, 8).scale(0.046, 0.019, 0.019).translate(0.044, 0, 0).rotateY(i * 1.2566), c: '#ff8a5c', of: 'stone', p: [0, 0.009, 0] })),
    ...Array.from({ length: 15 }, (_, i): Bit => ({ g: new THREE.SphereGeometry(0.0042, 6, 4).translate(0.022 + (i % 3) * 0.021, 0.029 - (i % 3) * 0.003, 0).rotateY(Math.floor(i / 3) * 1.2566), c: '#ffd2b0', of: 'stone' })),
  ];
  if (kind === 2) return pebbles.map(({ c, s, p }): Bit => ({ g: new THREE.SphereGeometry(1, 10, 8), c: C('#a79a8b').lerp(C('#6d655e'), c), of: 'stone', s, p }));
  if (kind === 3) { // 파도에 닳은 나뭇가지: 조금 휘고, 마디가 불룩하고, 끝이 둥글다
    const stick = (r0: number, r1: number, len: number, bend: number) => {
      const g = new THREE.CapsuleGeometry(1, 8, 3, 11, LITE ? 3 : 8), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) / 10 + 0.5, k = (r1 + (r0 - r1) * y) * (1 + 0.16 * Math.sin(y * 17 + r1 * 90) + 0.1 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 3 + y * 5));
        p.setXYZ(i, p.getX(i) * k + Math.sin(y * 3.1) * bend, (y - 0.5) * len, p.getZ(i) * k);
      }
      g.computeVertexNormals();
      return g;
    };
    const grain = (x: number, y: number, z: number) => C('#b39a7c').lerp(C('#8a7057'), 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 5 + y * 9));
    return [{ g: stick(0.022, 0.034, 0.62, 0.035), c: grain, p: [0, 0.028, 0], r: [0, 0.4, Math.PI / 2 - 0.05] }, { g: stick(0.008, 0.018, 0.26, 0.02), c: grain, p: [0.1, 0.1, 0.03], r: [0.4, 0, -0.7] }];
  }
  return Array.from({ length: 5 }, (_, i): Bit => ({ g: new THREE.TorusGeometry(0.028 - i * 0.005, 0.013 - i * 0.002, 7, 12), c: C('#fff2e2').lerp(C('#d98f6a'), i / 5), of: 'gloss', p: [i * 0.013, 0.02, 0], r: [0, Math.PI / 2, 0] }));
}), main);

// 배의 몸통. floor: 바닥 널을 깐 높이. 물에 잠기는 깊이보다 높아야 배 안에 물이 보이지 않는다
const hull = (scale: number, flip: boolean, floor = 0, from = 0, to = 1) => {
  const [U, V] = [seg(32), seg(40)];
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) {
    const t = (i / U) * 2 - 1, a = (j / V) * Math.PI;
    const w = 0.42 * Math.pow(1 - Math.abs(t) ** 2.6, 0.7) * scale, rise = 0.16 * t * t;
    pos.push(t * 1.15 * scale, Math.max(floor, 0.36 + rise - Math.pow(Math.sin(a), 0.7) * 0.36 * (1 + 0.15 * t * t) * scale), Math.cos(a) * w);
  }
  for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
    const a = i * (V + 1) + j, b = a + V + 1;
    idx.push(...(flip ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // from~to: 뱃전(0)에서 배 밑(1)까지 가운데 이만큼만. 칠한 띠의 경계가 배의 선을 따라 곧게 나뉜다
  const [lo, hi] = [from, to].map((k) => Math.round((k * V) / 2));
  g.setIndex(idx.filter((_, n) => { const j = Math.floor(n / 6) % V, k = Math.min(j, V - 1 - j); return k >= lo && k < hi; }));
  return g;
};
// 배가 물에 잠긴 자리를 두르는 거품: 배 몸통을 잠긴 높이에서 자른 둘레를 따라 번진다
const washGeo = (() => {
  const deep = places.sail.float.deep, N = 72, g = new THREE.BufferGeometry(), pos: number[] = [], tone: number[] = [], idx: number[] = [], rings = [[-0.03, 0], [0, 1], [0.045, 0.8], [0.14, 0]];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, t = Math.cos(a), cut = Math.min(1, ((0.36 + 0.16 * t * t - deep) / (0.36 * (1 + 0.15 * t * t))) ** (1 / 0.7));
    const x = t * 1.15, z = Math.sign(Math.sin(a)) * Math.sqrt(1 - cut * cut) * 0.42 * (1 - Math.abs(t) ** 2.6) ** 0.7, far = Math.hypot(x, z * 2.4) || 1, n = noise2(x * 6 + 9, z * 6 + 4);
    for (const [out, k] of rings) pos.push(x + (x / far) * out * (0.5 + n), deep + 0.012, z + ((z * 2.4) / far) * out * (0.5 + n)), tone.push(1, 1, 1, k * (0.35 + 0.65 * n));
    if (i < N) for (let k = 0; k < 3; k++) { const p = i * 4 + k; idx.push(p, p + 1, p + 4, p + 1, p + 5, p + 4); }
  }
  // 들린 뱃머리와 뱃고물 밑의 그늘
  const mid = pos.length / 3, dark: number[] = [];
  pos.push(0, deep + 0.006, 0), tone.push(0, 0, 0, 0.5);
  for (let i = 0; i <= 32; i++) for (const k of [0.8, 1.06]) pos.push(Math.cos((i / 16) * Math.PI) * 1.15 * k, deep + 0.006, Math.sin((i / 16) * Math.PI) * 0.34 * k), tone.push(0, 0, 0, k < 1 ? 0.45 : 0);
  for (let i = 0; i < 32; i++) { const p = mid + 1 + i * 2; dark.push(mid, p + 2, p, p, p + 2, p + 1, p + 2, p + 3, p + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 4));
  g.setIndex([...dark, ...idx]);
  return g;
})();
const washMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
washMat.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, shared);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFoam, uSunColor;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= uFoam + uSunColor * 0.25;');
};
// 나무배
export const boatModel = () => solid(once('boat', () => {
  const bits: Bit[] = [];
  for (const [c, from, to] of [['#fff0d2', 0, 0.15], ['#ff7f6e', 0.15, 0.25], ['#2f8f93', 0.25, 1]] as const) bits.push({ g: hull(1, true, 0, from, to), of: 'gloss', c });
  bits.push({ g: hull(0.94, false, 0.25), c: '#a8784a', p: [0, 0.02, 0] });
  for (const x of [-0.45, 0.1, 0.6]) bits.push({ g: box(0.17, 0.03, 0.7 - Math.abs(x) * 0.25), c: '#c4935c', p: [x, 0.34, 0] });
  bits.push({ g: cyl(0.014, 0.014, 1.5, 7), c: '#d8b27a', p: [0, 0.42, 0.16], r: [0, 0.12, Math.PI / 2 - 0.05] }, { g: box(0.3, 0.015, 0.11), c: '#d8b27a', p: [0.82, 0.46, 0.06], r: [0, 0.12, 0.05] });
  return bits;
}), main).add(Object.assign(new THREE.Mesh(washGeo, washMat), { renderOrder: 6 }));

// 멀리 지나가는 돛단배
export const createSail = (scene: THREE.Scene) => {
  const sail = (w: number, h: number) => {
    const g = new THREE.PlaneGeometry(w, h, 6, 8);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) / h + 0.5, s = p.getX(i) / w + 0.5;
      p.setXYZ(i, s * w * (1 - t), p.getY(i) + h / 2, Math.sin(s * 3) * 0.5 * (1 - t));
    }
    g.computeVertexNormals();
    return g;
  };
  const ship = solid(join([
    { g: sail(3.4, 7), c: '#fff3dc', of: 'cloth', p: [0.15, 1.3, 0] }, { g: sail(-2.4, 5.6), c: '#ffd9c0', of: 'cloth', p: [-0.15, 1.3, 0] },
    { g: cyl(0.06, 0.08, 8), c: '#5f4029', p: [0, 4.4, 0] },
    { g: cyl(0.05, 0.05, 3.5, 7), c: '#6d5340', p: [1.85, 1.28, 0], r: [0, 0, Math.PI / 2] },
    // 먼 배라 공기에 색이 옅어진다: 크림색 몸통에 바랜 붉은 띠, 갑판과 선실
    ...([['#f0e6d6', 0, 0.35], ['#bd8478', 0.35, 0.6], ['#e6dccd', 0.6, 1]] as const).map(([c, from, to]): Bit => ({ g: hull(3.1, true, 0, from, to), c, p: [0.2, -0.05, 0] })),
    { g: hull(2.95, false, 0.72), c: '#c9a882', p: [0.2, -0.05, 0] }, { g: box(1.5, 0.5, 0.95), c: '#efe6d8', p: [0.7, 0.95, 0] }, { g: box(1.7, 0.08, 1.1), c: '#bd8478', p: [0.7, 1.22, 0] },
  ]), main);
  ship.castShadow = false;
  ship.layers.enable(1);
  scene.add(ship);
  return (t: number) => {
    ship.position.set(((t * 0.9 + 95) % 260) - 130, -0.2 + Math.sin(t * 0.8) * 0.25, -118);
    ship.rotation.set(0.06 * Math.sin(t * 0.7), 0.25, 0.05 * Math.sin(t * 0.9));
  };
};
