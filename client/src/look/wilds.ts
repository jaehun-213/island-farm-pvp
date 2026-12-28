import * as THREE from 'three';
import type { LandId } from '../../../shared/lands';
import { fbm, join, noise2, paint, rippleGLSL, rng, shared, solid, type Bit } from './common';
import { LITE, seg, std } from './lite';

// 다른 땅의 뒤편: 섬 뒤로 이어지는 큰 땅(사막 모래 바다, 화산섬 용암 벌판, 남극 얼음 벌판, 폭풍섬 바다 절벽)과 먼 지형. 갈 수 없는 배경이다
const C = (c: THREE.ColorRepresentation) => new THREE.Color(c);
const ss = THREE.MathUtils.smoothstep;
const ridge = (x: number, z: number) => 1 - Math.abs(noise2(x, z) * 2 - 1);

// 빙하 앞면의 갈라진 얼음 기둥. 0(틈)~1(기둥)
const crag = (x: number, z: number) => ridge(x * 0.42 + 7, z * 0.42) * 0.55 + ridge(x * 0.95, z * 0.95 + 3) * 0.45;

// 모래 언덕 한 줄: 바람 받는 쪽은 완만하게 오르고, 마루를 넘으면 가파르게 떨어진다. 0~1
const dune = (x: number, z: number, len: number, seed: number) => {
  const bend = (fbm(x / len * 0.4 + seed, z / len * 0.4, 2) - 0.37) * 1.9; // 마루가 초승달처럼 굽는다
  const u = (x * 0.32 + z * 0.95) / len + bend, t = u - Math.floor(u);
  const up = t < 0.74 ? Math.pow(t / 0.74, 1.35) : 1 - ss(t, 0.74, 1);
  return up * (0.35 + 0.9 * noise2(x / len * 0.45 + seed * 3, Math.floor(u) * 5.3 + seed));
};

type Wild = { height: (x: number, z: number, far: number) => number; color: (y: number, slope: number, x: number, z: number) => THREE.Color; hot?: (x: number, z: number, y: number) => number };
const wilds = (h: number): Record<'desert' | 'volcano' | 'polar' | 'storm', Wild> => ({
  desert: {
    height: (x, z, far) => 0.5 + ss(far, 0.03, 0.4) * (0.5 + dune(x, z, 24, 2) * (2.4 + Math.min(far, 1.2) * 4.5) + dune(x, z, 8.5, 7) * 0.7 * (1 - ss(far, 0.4, 1))),
    color: (y, slope, x, z) => C('#c98d4e').lerp(C('#e8bd80'), ss(y, 0, 8) * 0.6 + fbm(x * 0.05, z * 0.05, 3) * 0.5).lerp(C('#b9733a'), ss(slope, 0.12, 0.3) * 0.55),
  },
  volcano: {
    height: (x, z, far) => 0.35 + ss(far, 0.02, 0.5) * (0.8 + fbm(x * 0.07, z * 0.07, 4) * 4 + ridge(x * 0.22, z * 0.22) * 0.9),
    color: (y, slope, x, z) => C('#171313').lerp(C('#3d322e'), fbm(x * 0.12, z * 0.12, 4)).lerp(C('#5a4a40'), ss(slope, 0.1, 0.4) * 0.35),
    // 산에서 바다로 흘러내린 용암 줄기 두 가닥
    hot: (x, z, y) => {
      const t = THREE.MathUtils.clamp((z + h + 6) / -32, 0, 1), wig = Math.sin(z * 0.17) * 2.6 + (noise2(z * 0.2, 3) - 0.5) * 4;
      const line = (x0: number, x1: number, w: number) => 1 - ss(Math.abs(x - (x0 + (x1 - x0) * t + wig)), w * 0.4, w);
      return Math.max(line(h + 9, h + 29, 1.7), line(-h - 13, h + 24, 1.1)) * ss(y, -0.35, 0.2);
    },
  },
  // 실제 빙하 사진처럼: 앞면은 세로로 갈라진 톱니 절벽이고 틈은 짙은 파랑, 뒤는 검은 바위가 드러난 설산
  polar: {
    height: (x, z, far) => {
      const edge = ss(far + (fbm(x * 0.12, z * 0.12, 3) - 0.45) * 0.16 + (crag(x, z) - 0.5) * 0.045, 0.05, 0.085);
      return 0.2 + edge * (2.3 + Math.pow(crag(x, z), 1.6) * 3 * (1 - ss(far, 0.12, 0.5))) + fbm(x * 0.05, z * 0.05, 4) * 1.2
        + ss(far, 0.7, 2.2) * Math.pow(ridge(x * 0.028 + 3, z * 0.028) * 0.62 + ridge(x * 0.07, z * 0.07 + 5) * 0.28 + ridge(x * 0.16, z * 0.16) * 0.1, 2.2) * 34;
    },
    color: (y, slope, x, z) => {
      const ice = C('#f3faff').lerp(C('#0f6fc4'), ss(slope, 0.08, 0.35) * (1 - ss(crag(x, z), 0.42, 0.72))).lerp(C('#a9dcf2'), ss(slope, 0.3, 0.7) * 0.3);
      const bare = ss(slope + (fbm(x * 0.22, z * 0.22, 3) - 0.4) * 0.5, 0.2, 0.36) * (1 - ss(y, 16, 30) * 0.45);
      return ice.lerp(C('#f6faff').lerp(C('#3a4250'), bare), ss(y, 6.5, 9.5));
    },
  },
  // 북쪽 바다의 현무암 절벽처럼: 바다에서 곧게 선 검은 기둥 벽, 위에는 비에 젖은 풀밭이 뒤로 갈수록 높아진다
  storm: {
    height: (x, z, far) => {
      const post = ridge(x * 0.5 + 3, z * 0.5) * 0.6 + ridge(x * 1.3, z * 1.3 + 9) * 0.4, cape = fbm(x * 0.045 + 4, z * 0.045, 3);
      const edge = ss(far + (cape - 0.45) * 0.3 + (post - 0.5) * 0.02, 0.05, 0.085);
      return 0.3 + edge * (1.1 + cape * 3.4 + (post - 0.5) * 1.2 * (1 - ss(far, 0.1, 0.22))) + ss(far, 0.3, 2.2) * fbm(x * 0.03, z * 0.03, 4) * 17 + fbm(x * 0.16, z * 0.16, 3) * 1.1;
    },
    color: (y, slope, x, z) => {
      const rock = C('#1f252b').lerp(C('#76808a'), fbm(x * 0.5, z * 0.5 + y * 0.9, 4) * 0.9).lerp(C('#98a0a4'), ss(Math.sin(y * 2.1 + fbm(x * 0.1, z * 0.1, 2) * 5), 0.75, 1) * 0.35);
      const turf = C('#2f4426').lerp(C('#76853f'), fbm(x * 0.09, z * 0.09, 4)).lerp(C('#8a7f4c'), ss(y, 12, 22) * 0.5);
      return rock.lerp(turf, (1 - ss(slope, 0.16, 0.34)) * ss(y, 1.6, 2.6));
    },
  },
});

// 재질: 모래와 눈에는 바람 자국, 용암 벌판에는 빛나는 틈
const mats = new Map<string, THREE.Material>();
const wildMat = (id: 'desert' | 'volcano' | 'polar' | 'storm', pattern: THREE.Texture) => {
  if (mats.has(id)) return mats.get(id)!;
  const m = std({ vertexColors: true, roughness: id === 'polar' ? 0.7 : id === 'storm' ? 0.6 : 0.95 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uPattern: { value: pattern } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float hot; varying float vHot; varying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = position; vHot = hot;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying float vHot; uniform sampler2D uPattern; uniform float uTime, uRipple; ${rippleGLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.82 + 0.36 * texture2D(uPattern, vWP.xz * 0.09).a * (0.6 + 0.8 * texture2D(uPattern, vWP.xz * 0.6).a);')
      .replace('#include <normal_fragment_maps>', `
        { vec2 b = (texture2D(uPattern, vWP.xz * 0.23).rg - 0.5) * ${id === 'volcano' ? '1.6' : '0.35'} + ripple(vWP.xz, length(vViewPosition)) * uRipple;
          normal = normalize(normal + (viewMatrix * vec4(-b.x, 0.0, -b.y, 0.0)).xyz); }`)
      .replace('#include <emissivemap_fragment>', id !== 'volcano' ? '' : `
        { float cell = texture2D(uPattern, vWP.xz * 0.06).b, warm = texture2D(uPattern, vWP.xz * 0.013 + 0.3).a;
          float crack = smoothstep(0.72, 0.98, cell) * smoothstep(0.54, 0.7, warm) * smoothstep(0.1, 0.5, vWP.y); // 물에 잠긴 틈은 식어 있다
          float skin = texture2D(uPattern, vWP.xz * 0.11 + vec2(0.0, uTime * 0.004)).b;
          float flow = clamp(vHot, 0.0, 1.0) * (0.35 + 0.9 * skin);
          diffuseColor.rgb *= 1.0 - clamp(vHot, 0.0, 1.0) * 0.8;
          totalEmissiveRadiance += vec3(1.0, 0.26, 0.04) * (crack * 1.5 + flow * 2.6) + vec3(0.7, 0.45, 0.1) * pow(clamp(flow, 0.0, 1.0), 3.0); }`);
  };
  m.customProgramCacheKey = () => `wild${id}`;
  mats.set(id, m);
  return m;
};

// 섬을 안은 넓은 만: 타원 바깥이 땅이다. 좌우 끝은 바다로 가라앉아 배가 다닐 물길이 남는다
const bay = (h: number) => [14, h + 42, h + 17.6];
const spot = (w: Wild, h: number, t: number, far: number) => { // t: 왼쪽 끝 0 ~ 오른쪽 끝 1, far: 물가에서 떨어진 정도
  const [cz, rx, rz] = bay(h), a = Math.PI * (0.88 + t * 1.24);
  const [x, z] = [Math.cos(a) * rx * (1 + far), cz + Math.sin(a) * rz * (1 + far * 1.5)];
  const end = ss(Math.min(t, 1 - t), 0, 0.13); // 양 끝
  const shore = ss(far + (fbm(x * 0.2 + 9, z * 0.2, 3) - 0.45) * 0.07, 0, 0.07);
  return [x, -1.6 + (w.height(x, z, far) + 1.6) * shore * end, z];
};
export const wildLand = (id: LandId, h: number, pattern: THREE.Texture) => {
  const w = wilds(h)[id as 'desert'];
  const [A, R] = !LITE ? [230, 90] : id === 'volcano' ? [180, 60] : [90, 34]; // 가는 용암 줄기는 그물이 성기면 각져 보인다
  const pos: number[] = [], idx: number[] = [], hot: number[] = [];
  for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
    const [x, y, z] = spot(w, h, i / A, 3.6 * Math.pow(j / R, 1.9));
    pos.push(x, y, z);
    hot.push(w.hot?.(x, z, y) ?? 0);
    if (i < A && j < R) { const o = j * (A + 1) + i; idx.push(o, o + 1, o + A + 1, o + 1, o + A + 2, o + A + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('hot', new THREE.Float32BufferAttribute(hot, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  const col = new Float32Array(pos.length), nn = g.attributes.normal;
  for (let i = 0; i < nn.count; i++) {
    const k = w.color(pos[i * 3 + 1], 1 - nn.getY(i), pos[i * 3], pos[i * 3 + 2]);
    col.set([k.r, k.g, k.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, wildMat(id as 'desert', pattern));
  m.receiveShadow = false;
  return m;
};

// 사암 탁자산(메사): 층층이 색이 다른 절벽과 무너져 쌓인 비탈
export const mesaModel = (seed: number, R: number, H: number) => {
  const pts = [[2.1, -0.02], [1.6, 0.16], [1.12, 0.4], [1.03, 0.44], [1.0, 0.66], [0.97, 0.69], [0.95, 0.95], [0.9, 1], [0, 1.0]].flatMap(([r, y], i, all) => {
    const next = all[i + 1];
    return next ? [0, 0.34, 0.67].map((t) => new THREE.Vector2((r + (next[0] - r) * t) * R, (y + (next[1] - y) * t) * H)) : [new THREE.Vector2(r * R, y * H)];
  });
  const g = new THREE.LatheGeometry(pts, seg(96)), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], a = Math.atan2(z, x);
    const [u, v] = [Math.cos(a), Math.sin(a)];
    const k = 0.62 + fbm(u * 1.3 + seed, v * 1.3, 2) * 0.75 + (ridge(u * 5 + seed, v * 5) - 0.5) * 0.2 + (ridge(u * 13 + seed, v * 13) - 0.5) * 0.14 * ss(y / H, 0.1, 0.42);
    p.setXYZ(i, x * k, y, z * k * 0.7);
  }
  g.computeVertexNormals();
  const bands = ['#a4532c', '#c9743f', '#e0a068', '#b8602f', '#d98d55', '#8f4526'].map(C);
  return { g, c: (x: number, y: number, z: number) => {
    const f = (y / H) * 17 + fbm(x * 0.12, z * 0.12, 2) * 1.6, i = Math.max(0, Math.floor(f));
    return bands[i % 6].clone().lerp(bands[(i + 1) % 6], ss(f - i, 0.8, 1)).multiplyScalar(0.8 + 0.4 * fbm(x * 0.5 + z * 0.5, y * 0.12, 3)).lerp(C('#c98d4e'), 1 - ss(y / H, 0.22, 0.42));
  } } satisfies Bit;
};
export const mesas = (h: number) => solid(join(([[-58, -78, 15, 21, 1], [-22, -128, 18, 30, 2], [40, -96, 10, 27, 3], [88, -74, 16, 19, 4], [-100, -34, 14, 17, 5]] as const)
  .map(([x, z, R, H, s]): Bit => ({ ...mesaModel(s, R, H), p: [x, 1.5, z - h] }))), paint({ roughness: 1 }));

// 모래 언덕에 드문드문 난 마른 덤불
export const duneShrubs = (h: number) => {
  const r = rng(88), bits: Bit[] = [], w = wilds(h).desert;
  for (let i = 0; i < (LITE ? 16 : 46); i++) {
    const [x, y, z] = spot(w, h, 0.16 + r() * 0.68, 0.06 + r() * r() * 0.55), s = 0.5 + r() * 0.7;
    if (y < 0.4) continue;
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4, lean = 0.25 + r() * 0.75;
      bits.push({ g: new THREE.ConeGeometry(0.09, 1, 4).translate(0, 0.5, 0), c: (_x, q) => C('#4d4527').lerp(C('#a39655'), ss(q - y, 0, s)), p: [x, y - 0.05, z], s: [s, s * (0.7 + r() * 0.5), s], r: [Math.cos(a) * lean, 0, Math.sin(a) * lean] });
    }
  }
  return solid(join(bits), paint({ roughness: 1 }));
};

// 바람에 드러난 큰 짐승의 갈비뼈
export const bonesModel = () => solid(join([
  ...Array.from({ length: 6 }, (_, i) => [-1, 1].map((s): Bit => {
    const k = 1 - Math.abs(i - 2) * 0.13;
    return { g: new THREE.TorusGeometry(0.42 * k, 0.03, 6, seg(12), Math.PI * 0.72), c: (_x, y) => C('#cbb48c').lerp(C('#fff6df'), ss(y, 0, 0.5)), p: [i * 0.22, 0.12, 0], r: [0, s * Math.PI / 2, 0] };
  })).flat(),
  { g: new THREE.CapsuleGeometry(0.045, 1.35, 3, 8), c: '#efe2c2', p: [0.55, 0.52, 0], r: [0, 0, Math.PI / 2 + 0.05] },
  { g: new THREE.SphereGeometry(0.17, seg(14), seg(10)), c: '#fff6df', p: [-0.42, 0.1, 0.1], s: [1.5, 0.8, 0.85], r: [0, 0.4, 0] },
  ...[-1, 1].map((s): Bit => ({ g: new THREE.ConeGeometry(0.04, 0.42, 7), c: '#d9c79c', p: [-0.36, 0.28, 0.1 + s * 0.2], r: [s * 0.9, 0, 0.3] })),
]), paint({ roughness: 0.9 }));

// 바다에 뜬 얼음판: 깨진 접시처럼 모난 얇은 판. clear에 걸리는 자리(뱃길)는 비운다
export const packIce = (h: number, clear: (x: number, z: number) => boolean) => {
  const r = rng(77), bits: Bit[] = [];
  const big = LITE ? 22 : 60, all = LITE ? 50 : 230; // 큰 판 사이에 잘게 부서진 얼음
  for (let i = 0, n = 0; i < 700 && n < all; i++) {
    const a = r() * Math.PI * 2, d = h + (n < big ? 7 : 5) + Math.pow(r(), 0.8) * 36, [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    const s = n < big ? 0.7 + r() * 2.2 : 0.14 + r() * 0.4;
    if (clear(x, z)) continue;
    n++;
    const sides = 5 + Math.floor(r() * 4), rad = Array.from({ length: sides }, () => 0.75 + r() * 0.35);
    const shape = new THREE.Shape(rad.map((k, j) => new THREE.Vector2(Math.cos(j / sides * 6.283) * k * s, Math.sin(j / sides * 6.283) * k * s * 0.8)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.32, bevelEnabled: false }).rotateX(-Math.PI / 2);
    bits.push({ g, c: (_x, y) => C('#5fb2d6').lerp(C('#f6fbff'), ss(y, -0.2, -0.04)), p: [x, -0.4, z], r: [(r() - 0.5) * 0.05, r() * 6, (r() - 0.5) * 0.05] });
  }
  return solid(join(bits), paint({ roughness: 0.45 }));
};

// 바다에 홀로 선 현무암 기둥: 여섯모 돌기둥이 다발로 서 있고 꼭대기에는 이끼와 풀이 덮였다
export const stackModel = (seed: number, R: number, H: number) => {
  const r = rng(seed), bits: Bit[] = [], w = LITE ? 0.62 : 0.42;
  for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) {
    const [x, z] = [(i + (j % 2) * 0.5) * w * 1.74, j * w * 1.5], d = Math.hypot(x, z) / R;
    if (d > 1) continue;
    const y = H * (1 - Math.pow(d, 2.2) * 0.75) * (0.82 + r() * 0.24), dark = 0.75 + r() * 0.4, green = y > H * 0.72;
    bits.push({ g: new THREE.CylinderGeometry(w * 0.99, w * 1.02, y + 2, 6, LITE ? 1 : 4), flat: true, c: (px, py, pz) => C('#1d2329').lerp(C('#666f76'), fbm(px * 0.7 + seed, py * 0.8 + pz * 0.5, 3)).multiplyScalar(dark).lerp(C('#4f6a34'), green ? ss(py, y - 0.5, y - 0.02) * 0.9 : 0), p: [x, (y - 2) / 2, z], r: [0, Math.PI / 6, 0] });
  }
  return solid(join(bits), paint({ roughness: 0.55 }));
};
