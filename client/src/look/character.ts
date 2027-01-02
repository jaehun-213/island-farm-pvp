import * as THREE from 'three';
import { LITE, seg, std } from './lite';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import palette from '../../../data/palette.json';
import { C, discard, join, paint, rng, solid, type Bit } from './common';
import { localFish } from '../../../shared/fish';
import type { Outfit } from './skins';
import { hairColor, hairOf } from './hair';
import heroes from '../../../data/heroes.json';
import { plainFace, type Face } from '../../../shared/heroes';
import { gunModel } from './guns';
import { createLegs } from './gait';
import { fuse, type BodyMat, type Piece } from './rig';
import { gunOf } from '../../../shared/combat';
import type { Arm } from '../../../shared/items';

// 주인공: 난파해 섬에 정착한 탐험가. 명세 2-1장
export type Armor = 0 | 1 | 2 | 3; // 없음, 표류물, 철, 바다 유물
export type Act = 'harvest' | 'plant' | 'plow' | 'hammer' | 'catch' | 'miss' | 'hurt' | 'roll' | 'die' | 'ride' | 'stand';
export type Look = { top?: Armor; pants?: Armor; arms?: Arm[]; outfit?: Outfit; face?: Face }; // arms: 결투장에서 드는 주무기·보조무기
// 결투장에서 총을 다루는 모습. reload·swing은 -1이거나 진행 정도(0~1), swap은 꺼내는 중(1→0), shot은 마지막으로 쏜 뒤 지난 초
export type Duel = { slot: number; ads: number; reload: number; swing: number; swap: number; shot: number; pitch: number };
export type Pose = { act: Act | null; at: number; walk: number; phase: number; bob: number; run: number; foot: { x: number; z: number } }; // foot: 막 디딘 발의 자리. phase: 반 바퀴(π)마다 발이 하나씩 땅에 닿는다. bob: 몸이 낮아졌다 높아지는 정도(0~1)
const FIGHT: Act[] = ['hurt', 'roll', 'die'];
export type V3 = [number, number, number];

const v3 = (a: V3) => new THREE.Vector3(...a);
export const ball = (n = 20, d = seg(n)) => new THREE.SphereGeometry(1, d, Math.round(d * 0.7));
export const rbox = (x: number, y: number, z: number, r = 0.02) => LITE ? new THREE.BoxGeometry(x, y, z) : new RoundedBoxGeometry(x, y, z, 2, r);
export const cyl = (a: number, b: number, h: number, s = 16) => new THREE.CylinderGeometry(a, b, h, seg(s));
export const turned = (pts: [number, number][], from = 0, len = Math.PI * 2, n = 30) =>
  new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(seg(22)), seg(n), from, len);

// 끝이 가늘어지는 가닥: 머리카락, 산호 뿔, 끈
export const strand = (pts: V3[], w: number, flat = 0.55, tip = 0.05, up: V3 = [0, 0, 0], N = seg(12, 4), M = seg(8, 4)) => {
  const curve = new THREE.CatmullRomCurve3(pts.map(v3));
  const pos: number[] = [], idx: number[] = [];
  const side = new THREE.Vector3(), nor = new THREE.Vector3(), p = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const k = i / N;
    curve.getPoint(k, p); curve.getTangent(k, t);
    nor.copy(p).sub(v3(up)); // 바깥쪽
    side.crossVectors(t, nor).normalize();
    nor.crossVectors(side, t).normalize();
    const r = w * Math.max(tip, Math.sin(Math.PI * Math.min(1, 0.30 + k * 0.70)) ** 0.75);
    for (let j = 0; j < M; j++) {
      const a = (j / M) * Math.PI * 2;
      pos.push(...p.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(nor, Math.sin(a) * r * flat).toArray());
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const [a, b] = [i * M + j, i * M + ((j + 1) % M)];
    idx.push(a, a + M, b, b, a + M, b + M);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

// 옷감의 접힌 주름: 통 모양의 옷에서 천이 몰리는 높이(at)마다 비스듬한 골을 판다
const crumple = (g: THREE.BufferGeometry, deep: number, at: number[], seed = 0, wide = 0.05) => {
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], a = Math.atan2(x, z), R = Math.hypot(x, z) || 1;
    const here = at.reduce((k, h) => Math.max(k, Math.exp(-(((y - h) / wide) ** 2))), 0.12);
    const f = Math.sin(y * 150 + 2.4 * Math.sin(a * 2 + seed) + 1.3 * Math.sin(a * 3 - seed * 2)) + 0.5 * Math.sin(y * 83 - 3 * Math.sin(a + seed * 3)), k = 1 + (deep * here * f) / R;
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  // 통의 이음매(첫 줄과 끝 줄)에서 면의 방향을 잇는다
  const low = new Map<string, number[]>(), key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e4)).join();
  for (let i = 0; i < p.count; i++) low.set(key(i), [...(low.get(key(i)) ?? []), i]);
  for (const same of low.values()) if (same.length > 1) {
    const v = new THREE.Vector3();
    for (const i of same) v.add(new THREE.Vector3().fromBufferAttribute(n, i));
    v.normalize(); for (const i of same) n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
};
// 바느질: 길을 따라 놓인 짧은 실땀
const stitch = (pts: V3[], n: number, c: THREE.ColorRepresentation = '#ead3a2', long = 0.014, wide = 0.0055): Bit[] => {
  if (LITE) return [];
  const path = new THREE.CatmullRomCurve3(pts.map(v3)), q = new THREE.Quaternion(), e = new THREE.Euler();
  return Array.from({ length: n }, (_, i): Bit => {
    const t = (i + 0.5) / n;
    e.setFromQuaternion(q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), path.getTangentAt(t)));
    return { g: new THREE.BoxGeometry(wide, wide, long), c, of: 'cloth', p: path.getPointAt(t).toArray() as V3, r: [e.x, e.y, e.z] };
  });
};
const ring = (r: number, y: number, z: number, kx: number, kz: number) => Array.from({ length: 17 }, (_, i): V3 => [Math.sin((i / 16) * Math.PI * 2) * r * kx, y, z + Math.cos((i / 16) * Math.PI * 2) * r * kz]);
// 속이 든 주머니: 모서리가 둥근 상자가 제 무게로 아래가 불룩하고, 겉이 고르지 않게 우글거린다
const sack = (w: number, h: number, d: number, seed = 0, edge = 0.34, lump = 0.006, sag = 0.1) => {
  const g = new THREE.SphereGeometry(1, seg(36, 14), seg(26, 10)), p = g.attributes.position, sq = (v: number) => Math.sign(v) * Math.abs(v) ** edge;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [sq(p.getX(i)), sq(p.getY(i)), sq(p.getZ(i))], k = 1 - sag * y * (0.6 + 0.4 * y);
    const f = lump * (Math.sin(y * 9 + x * 3 + seed) + Math.sin(x * 11 - y * 5 + seed * 2) * 0.7 + Math.sin(z * 9 + y * 13 + seed) * 0.5);
    p.setXYZ(i, (x * w * k) / 2 + Math.sign(x) * f, (y * h) / 2 + f * 0.5, (z * d * k) / 2 + Math.sign(z) * f);
  }
  g.computeVertexNormals();
  return g;
};

// 역광에서도 윤곽이 살아나게 가장자리에 하늘빛을 얹는다
const rimmed = (m: THREE.MeshStandardMaterial, power: string, soft = '0.0') => { // soft: 그늘진 앞면에도 조금 얹어 얼굴이 묻히지 않게 한다
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;').replace('#include <opaque_fragment>', `
      { float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        #if NUM_DIR_LIGHTS > 0
        rim *= 0.35 + 0.65 * smoothstep(-0.5, 0.5, dot(normal, directionalLights[0].direction)); // 해나 달이 있는 쪽 가장자리가 더 밝다
        #endif
        outgoingLight += (diffuseColor.rgb * 0.7 + 0.12) * uRim * rim * ${power} + diffuseColor.rgb * uRim * ${soft}; }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `rim${power}${m.metalness}`;
  return m;
};
export const cloth = rimmed(paint({ side: THREE.DoubleSide, roughness: 0.86 }), '0.9');
export const metal = rimmed(paint({ roughness: 0.3, metalness: 0.85, side: THREE.DoubleSide }), '0.8');
// 캐릭터의 몸은 재질을 둘만 쓴다(양면·앞면). 천·쇠·살갗·머리카락·눈의 차이는 꼭짓점에 싣는다
const bodyMat = (side: THREE.Side) => {
  const m = rimmed(paint({ side }), 'vLook.z', '0.03'), before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 look; varying vec3 vLook;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook = look;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLook; uniform vec3 uSun, uSunColor; float gloss = 0.0;')
      // 재질마다 다른 결: 머리카락은 가닥을 따라, 가죽은 닳은 얼룩, 천은 반짝임 없는 올. 화소보다 작아지면 사라진다
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vLook.x;
        float bump = 0.0;
        { vec3 q = vGrain / 90.0, w = fwidth(q); float px = max(w.x, max(w.y, w.z)), n = 0.0;
          if (vLook.z > 1.0) {
            n = (mottle(vec3(normalize(q.xz + 0.0001) * 26.0, q.y * 7.0)) * 0.6 + mottle(vec3(normalize(q.xz + 0.0001) * 61.0, q.y * 11.0)) * 0.4 - 0.5) * (1.0 - smoothstep(0.004, 0.011, px));
            roughnessFactor += n * 0.5; bump = n * 0.005; gloss = n;
          } else if (abs(vStuff - 5.0) < 0.5) { // 가죽: 잔주름과 닳은 얼룩
            float crease = 1.0 - smoothstep(0.0, 0.07, abs(mottle(q * 38.0 + 3.0 * mottle(q * 11.0)) - 0.5)), some = 1.0 - smoothstep(0.006, 0.014, px);
            n = (mottle(q * 46.0) * 0.6 + mottle(q * 130.0) * 0.4 - 0.5) * some;
            roughnessFactor -= n * 0.7; bump = n * 0.0016 - crease * 0.0011 * some; n -= crease * 0.28 * some;
          } else if (vLook.x > 0.8 && vStuff < 0.5) { // 천: 씨실과 날실, 접힌 주름
            float fold = 1.0 - abs(2.0 * mottle(vec3(q.x * 13.0, q.y * 27.0, q.z * 13.0) + 2.2 * mottle(q * 8.0)) - 1.0), near = 1.0 - smoothstep(0.0007, 0.0022, px);
            float weave = near > 0.0 ? max(sin(q.x * 1250.0) * step(0.0, sin(q.y * 625.0)), sin(q.y * 1250.0) * step(sin(q.y * 625.0), 0.0)) * near : 0.0;
            n = (mottle(q * 210.0) * 0.5 + mottle(q * 26.0) * 0.5 - 0.5) * 0.6 * (1.0 - smoothstep(0.003, 0.009, px)) + weave * 0.07 + (fold * fold - 0.4) * 0.16;
            bump = fold * fold * 0.0046 + weave * 0.00022; roughnessFactor = 1.0;
          } else if (abs(vStuff - 1.0) < 0.5) n = (mottle(q * vec3(60.0, 420.0, 60.0)) - 0.5) * (1.0 - smoothstep(0.003, 0.009, px)), roughnessFactor += n * 0.5; // 쇠: 문지른 자국
          diffuseColor.rgb *= 1.0 + n * 0.62; }`).replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLook.y;')
      // 결의 높낮이만큼 면을 기울인다(화면에서 이웃한 화소와의 차이로 계산)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef STANDARD
        normal = relief(normal, bump, faceDirection);
        #endif`)
      // 머리카락의 윤기: 가닥 방향을 따라 띠처럼 도는 빛
      .replace('#include <opaque_fragment>', `
        #ifdef STANDARD
        if (vLook.z > 1.0) { vec3 up = viewMatrix[1].xyz, view = normalize(vViewPosition), lie = normalize(up - normal * dot(up, normal) + normal * (0.16 + gloss * 0.5)), mid = normalize(normalize((viewMatrix * vec4(uSun, 0.0)).xyz) + view);
          float t = dot(lie, mid), lit = clamp(dot(reflectedLight.directDiffuse, vec3(1.5)), 0.05, 1.0);
          outgoingLight += (diffuseColor.rgb * 0.8 + 0.1) * uSunColor * pow(max(0.0, 1.0 - t * t), 40.0) * lit * 0.5; }
        #endif
        #include <opaque_fragment>`);
  };
  return m;
};
const outer = bodyMat(THREE.DoubleSide), inner = bodyMat(THREE.FrontSide);
const CLOTH = { body: outer, look: [0.86, 0, 0.9] }, METAL = { body: outer, look: [0.3, 0.85, 0.8] }, SKIN = { body: inner, look: [0.62, 0, 0.8] }, HAIR = { body: inner, look: [0.5, 0, 1.1] }, EYE = { body: inner, look: [0.18, 0, 0] };
const glows = new Map<string, THREE.MeshStandardMaterial>(); // 가슴 보석의 빛
const glowOf = (c: string) => glows.get(c) ?? glows.set(c, std({ color: C(c).lerp(C('#ffffff'), 0.35), emissive: c, emissiveIntensity: 1.3, roughness: 0.25 })).get(c)!;

export const linen = C('#f3e6cb'), leather = C('#7b4a2b');
const dark = C('#4a2c1b'), brass = C('#e0a63c');
const trouser = C('#3f6470'), boot = C('#5c3822');

export const tone = (a: THREE.Color, b: THREE.Color, y0: number, y1: number) => (_x: number, y: number) => a.clone().lerp(b, THREE.MathUtils.smoothstep(y, y0, y1));

const headShape = (g: THREE.BufferGeometry) => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const low = Math.max(0, -y);
    x *= 1 - 0.24 * low ** 1.7; // 갸름한 턱
    z *= 1 - 0.10 * low ** 1.5;
    const cheek = Math.exp(-((Math.abs(x) - 0.55) ** 2 * 9 + (y + 0.32) ** 2 * 12)) * Math.max(0, z);
    p.setXYZ(i, x * 0.325 * (1 + cheek * 0.05), y * 0.305, z * 0.305 * (1 + cheek * 0.05));
  }
  g.computeVertexNormals();
  return g;
};
const headBits = (skin: THREE.Color) => {
  const g = headShape(new THREE.SphereGeometry(1, 40, 30)), blush = skin.clone().lerp(C('#ee6f56'), 0.62), nose = skin.clone().lerp(C('#e0683c'), 0.3), ear = skin.clone().multiply(C('#e6b08c'));
  const bits: Bit[] = [
    { g, c: (x, y, z) => skin.clone().lerp(blush, 0.55 * Math.exp(-(((Math.abs(x) - 0.185) ** 2) * 260 + (y - 0.205) ** 2 * 420)) * (z > 0 ? 1 : 0)), p: [0, 0.29, 0] },
    { g: ball(12), c: nose, s: [0.026, 0.022, 0.024], p: [0, 0.232, 0.302] },
  ];
  for (const s of [-1, 1]) bits.push(
    { g: ball(14), c: skin, s: [0.04, 0.07, 0.055], p: [s * 0.32, 0.27, -0.005], r: [0, 0, -s * 0.15] },
    { g: ball(10), c: ear, s: [0.02, 0.042, 0.03], p: [s * 0.345, 0.268, 0.012] },
  );
  return bits;
};
const eyeBits = (s: number, [deep, light]: readonly string[], girl: boolean): Bit[] => [
  { g: ball(20), c: '#fffaf2', s: [0.056, 0.070, 0.02], p: [0, 0, 0] },
  { g: ball(20), c: (_x, y) => C(deep).lerp(C(light), THREE.MathUtils.smoothstep(-y, -0.02, 0.05)), s: [0.044, 0.060, 0.02], p: [-s * 0.005, -0.002, 0.006] },
  { g: ball(16), c: '#12181c', s: [0.025, 0.037, 0.02], p: [-s * 0.005, 0.002, 0.011] },
  { g: ball(10), c: '#ffffff', s: [0.014, 0.017, 0.01], p: [0.012, 0.027, 0.024] },
  { g: ball(8), c: '#dffaf5', s: [0.007, 0.008, 0.008], p: [-0.016, -0.024, 0.023] },
  { g: strand([[-0.062, 0.030, 0.004], [-0.03, 0.066, 0.016], [0.03, 0.066, 0.016], [0.062, 0.030, 0.004]], girl ? 0.0145 : 0.012, 0.8, 0.35), c: '#2c1810' },
  // 속눈썹
  ...(girl ? [[0.058, 0.036, 0.088, 0.056], [0.046, 0.05, 0.07, 0.078]].map(([x0, y0, x1, y1]): Bit => ({ g: strand([[s * x0, y0, 0.006], [s * (x0 + x1) / 2, (y0 + y1) / 2 - 0.004, 0.008], [s * x1, y1, 0.004]], 0.0085, 0.8, 0.1), c: '#2c1810' })) : []),
];

// 결투장에서는 스카프를 코까지 끌어 올려 얼굴을 가리고, 가슴에 탄창 주머니를 멘다
const maskBits = (color: THREE.Color): Bit[] => [
  { g: headShape(new THREE.SphereGeometry(1, seg(56, 20), seg(26, 10), 0, Math.PI * 2, 1.74, 1.4)), s: 1.075, p: [0, 0.272, 0.002], c: (x, y, z) => color.clone().multiplyScalar(0.72 + 0.16 * Math.sin(y * 95 + Math.abs(x) * 34 + Math.sin(x * 21) * 1.3) + 0.2 * THREE.MathUtils.smoothstep(z, -0.1, 0.3)) },
  { g: strand([[-0.34, 0.262, -0.02], [-0.25, 0.246, 0.24], [0.0, 0.262, 0.345], [0.25, 0.246, 0.24], [0.34, 0.262, -0.02]], 0.015, 0.8, 0.95), c: color.clone().multiplyScalar(0.95) },
];
const rigBits = (): Bit[] => {
  const cloth = C('#3d3a2b'), bits: Bit[] = [{ g: rbox(0.25, 0.15, 0.045, 0.018), c: cloth, p: [0, 0.2, 0.138] }, { g: cyl(0.196, 0.196, 0.035, 32), c: cloth.clone().multiplyScalar(0.8), s: [1, 1, Z + 0.02], p: [0, 0.2, 0] }];
  for (const s of [-1, 0, 1]) bits.push(
    { g: rbox(0.066, 0.11, 0.042, 0.012), c: cloth.clone().multiplyScalar(1.25), p: [s * 0.077, 0.195, 0.172] },
    { g: rbox(0.07, 0.036, 0.048, 0.01), c: cloth.clone().multiplyScalar(0.85), p: [s * 0.077, 0.247, 0.172] },
    { g: rbox(0.014, 0.05, 0.05, 0.003), c: '#1d1c17', p: [s * 0.077, 0.232, 0.173] },
  );
  for (const s of [-1, 1]) bits.push({ g: strand([[s * 0.095, 0.27, 0.155], [s * 0.115, 0.40, 0.125], [s * 0.115, 0.465, 0.0], [s * 0.10, 0.38, -0.14], [s * 0.05, 0.22, -0.155]], 0.024, 0.35, 0.95), c: cloth });
  return bits;
};

const TORSO: [number, number][] = [[0.165, 0], [0.172, 0.08], [0.182, 0.2], [0.185, 0.31], [0.165, 0.41], [0.105, 0.475], [0.07, 0.50]];
export const grow = (k: number, y0 = 0, y1 = 9) => TORSO.filter(([, y]) => y >= y0 && y <= y1).map(([r, y]) => [r + k, y] as [number, number]);
export const Z = 0.80; // 몸통은 앞뒤로 납작하다

const torsoBits = (shirt: THREE.Color, skin: THREE.Color): Bit[] => {
  const S: V3 = [1, 1, Z];
  const bits: Bit[] = [
    { g: crumple(turned(TORSO, 0, Math.PI * 2, 36), 0.006, [0.1, 0.4], 1, 0.07), c: (x, y) => shirt.clone().multiplyScalar(0.80 + 0.2 * THREE.MathUtils.smoothstep(y, 0, 0.35) - 0.05 * Math.abs(Math.sin(x * 60 + y * 25))), s: S },
    { g: cyl(0.068, 0.078, 0.1), c: skin, p: [0, 0.52, 0] },
    // 풀어 헤친 옷깃
    { g: strand([[-0.02, 0.36, 0.16], [-0.055, 0.44, 0.125], [-0.10, 0.49, 0.03]], 0.036, 0.35, 0.4), c: shirt },
    { g: strand([[0.02, 0.36, 0.16], [0.055, 0.44, 0.125], [0.10, 0.49, 0.03]], 0.036, 0.35, 0.4), c: shirt },
    // 허리띠와 가방
    { g: cyl(0.187, 0.187, 0.055, 32), c: dark, of: 'leather', s: S, p: [0, 0.045, 0] },
    { g: rbox(0.07, 0.065, 0.02, 0.012), c: brass, of: 'iron', p: [0, 0.045, 0.152] },
    { g: rbox(0.04, 0.035, 0.024, 0.006), c: dark, p: [0, 0.045, 0.153] },
    { g: rbox(0.10, 0.11, 0.065, 0.025), c: leather, of: 'leather', p: [-0.165, 0.015, 0.06], r: [0, -0.9, 0] },
    { g: rbox(0.106, 0.05, 0.072, 0.02), c: leather.clone().multiplyScalar(1.3), of: 'leather', p: [-0.168, 0.05, 0.062], r: [0, -0.9, 0] },
    { g: ball(8), c: brass, of: 'iron', s: 0.011, p: [-0.195, 0.03, 0.09] },
    // 나침반
    { g: cyl(0.042, 0.042, 0.018, 24), c: brass, of: 'iron', p: [0.14, -0.005, 0.12], r: [Math.PI / 2, 0, -0.5] },
    { g: cyl(0.033, 0.033, 0.02, 24), c: '#f6efdc', of: 'gloss', p: [0.142, -0.005, 0.123], r: [Math.PI / 2, 0, -0.5] },
    { g: rbox(0.006, 0.045, 0.004, 0.001), c: palette.shirt, p: [0.147, -0.005, 0.134], r: [0, 0.6, 0.6] },
  ];
  return bits;
};
const vestBits = (dark = '#6b3f25', light = '#9a6238'): Bit[] => {
  const S: V3 = [1, 1, Z];
  const open = 0.5;
  return [
    { g: turned(grow(0.014, 0.05, 0.42), open, Math.PI * 2 - open * 2, 36), c: tone(C(dark), C(light), 0.05, 0.4), of: 'leather', s: S },
    ...[-1, 1].map((s): Bit => ({ g: strand([[s * 0.092, 0.07, 0.141], [s * 0.096, 0.2, 0.146], [s * 0.095, 0.32, 0.141], [s * 0.088, 0.41, 0.12]], 0.013, 0.8, 0.7), c: '#c08a4e' })),
    ...[-1, 1].flatMap((s) => stitch([[s * 0.113, 0.075, 0.142], [s * 0.118, 0.2, 0.146], [s * 0.117, 0.32, 0.14], [s * 0.108, 0.405, 0.118]], 11)), // 앞섶을 따라 박은 실땀
    ...stitch(Array.from({ length: 13 }, (_, i): V3 => { const a = open + 0.1 + ((Math.PI * 2 - open * 2 - 0.2) * i) / 12; return [Math.sin(a) * 0.192, 0.085, Math.cos(a) * 0.192 * Z]; }), 30),
    ...[0.13, 0.22, 0.31].map((y): Bit => ({ g: ball(8), c: brass, of: 'iron', s: [0.012, 0.012, 0.007], p: [-0.118, y, 0.138] })),
    { g: rbox(0.075, 0.055, 0.016, 0.01), c: '#7d4c2c', of: 'leather', p: [0.128, 0.17, 0.118], r: [0, 0.75, 0] },
  ];
};
// 등짐: 뒤에서 가장 먼저 보이는 물건. 여행자라는 걸 한눈에 알린다
const packBits = (): Bit[] => {
  const canvas = C('#c9a468'), z = -0.235;
  const bits: Bit[] = [
    { g: sack(0.3, 0.31, 0.165, 2), c: tone(C('#8f6c3e'), canvas, 0.1, 0.4), p: [0, 0.25, z] },
    { g: sack(0.315, 0.13, 0.185, 5, 0.42, 0.005, -0.06), c: tone(leather.clone().multiplyScalar(0.75), leather.clone().multiplyScalar(1.15), 0.3, 0.42), of: 'leather', p: [0, 0.365, z - 0.004] },
    { g: sack(0.185, 0.125, 0.07, 9, 0.45, 0.004, 0.16), c: tone(C('#8a6738'), C('#b58c58'), 0.13, 0.24), p: [0, 0.185, z - 0.08] },
    { g: sack(0.195, 0.056, 0.078, 3, 0.5, 0.003, 0), c: leather.clone().multiplyScalar(1.2), of: 'leather', p: [0, 0.236, z - 0.082] },
    ...stitch([[-0.143, 0.325, z - 0.085], [-0.07, 0.316, z - 0.097], [0.07, 0.316, z - 0.097], [0.143, 0.325, z - 0.085]], 15), // 덮개 끝의 실땀
    ...stitch([[-0.084, 0.222, z - 0.117], [0, 0.217, z - 0.122], [0.084, 0.222, z - 0.117]], 9),
    ...stitch([[-0.083, 0.2, z - 0.108], [-0.082, 0.148, z - 0.112], [-0.05, 0.134, z - 0.115], [0.05, 0.134, z - 0.115], [0.082, 0.148, z - 0.112], [0.083, 0.2, z - 0.108]], 17, '#6b4a26'),
    // 돌돌 만 담요
    { g: crumple(new THREE.CylinderGeometry(0.068, 0.068, 0.40, seg(24), seg(20, 4)), 0.0035, [-0.15, 0, 0.15], 4, 0.06), c: (x) => (Math.abs(Math.abs(x) - 0.12) < 0.022 ? linen.clone() : C('#2f7f86')), p: [0, 0.475, z - 0.005], r: [0, 0, Math.PI / 2] },
  ];
  for (const s of [-1, 1]) bits.push(
    { g: new THREE.TorusGeometry(0.036, 0.013, seg(8, 4), seg(22)), c: '#26676d', p: [s * 0.2, 0.475, z - 0.005], r: [0, Math.PI / 2, 0] },
    { g: new THREE.TorusGeometry(0.072, 0.011, seg(8, 4), seg(22)), c: dark, p: [s * 0.075, 0.475, z - 0.005], r: [0, Math.PI / 2, 0] },
    { g: rbox(0.024, 0.13, 0.012, 0.005), c: dark, of: 'leather', p: [s * 0.075, 0.34, z - 0.09] },
    { g: rbox(0.03, 0.024, 0.014, 0.005), c: brass, of: 'iron', p: [s * 0.075, 0.295, z - 0.092] },
  );
  // 밧줄 한 사리와 조개 부적
  for (let i = 0; i < 3; i++) bits.push({ g: new THREE.TorusGeometry(0.055, 0.012, seg(7, 4), seg(20)), c: C('#dcc08a', 1 - i * 0.08), p: [-0.165 - i * 0.012, 0.19, z], r: [0, Math.PI / 2 + i * 0.08, 0] });
  bits.push({ g: ball(12), c: '#ffd9c8', s: [0.026, 0.03, 0.012], p: [0.1, 0.12, z - 0.082] }, { g: rbox(0.006, 0.07, 0.006, 0.002), c: dark, p: [0.1, 0.17, z - 0.082] });
  return bits;
};
// 어깨끈은 가방이 아니라 몸에 붙는다: 가방이 늦게 따라와도 끈은 어깨에 남는다
const strapBits = (): Bit[] => [-1, 1].flatMap((s): Bit[] => {
  const line: V3[] = [[s * 0.105, 0.10, -0.15], [s * 0.18, 0.13, 0.0], [s * 0.165, 0.27, 0.118], [s * 0.125, 0.40, 0.09], [s * 0.115, 0.46, -0.02], [s * 0.11, 0.40, -0.16]];
  return [{ g: strand(line, 0.021, 0.5, 0.9), c: C('#8f5a34'), of: 'leather' }, ...stitch(line.slice(1, 4).map(([x, y, z]): V3 => [x * 1.0, y, z + 0.012]), 9), { g: rbox(0.05, 0.034, 0.014, 0.006), c: brass, of: 'iron', p: [s * 0.15, 0.335, 0.112], r: [0, s * 0.35, s * 0.25] }];
});
const legBits = (s: number, cloth: THREE.Color, boot: THREE.Color): Bit[] => [
  { g: crumple(turned([[0.105, 0.03], [0.112, -0.06], [0.103, -0.17], [0.097, -0.23]], 0, Math.PI * 2, 30), 0.0065, [-0.03, -0.19], s, 0.06), c: tone(cloth.clone().multiplyScalar(0.75), cloth.clone().multiplyScalar(1.1), -0.2, 0) },
  ...stitch([[s * 0.111, -0.01, 0.004], [s * 0.117, -0.08, 0.004], [s * 0.109, -0.17, 0.004], [s * 0.104, -0.205, 0.004]], 9, cloth.clone().multiplyScalar(2.1)), // 옆솔기
  { g: ball(14), c: cloth.clone().multiplyScalar(0.9), s: 0.086, p: [0, -0.215, 0] }, // 무릎: 굽혀도 틈이 없게
  { g: crumple(new THREE.TorusGeometry(0.088, 0.022, seg(10, 4), seg(30)).rotateX(Math.PI / 2), 0.006, [0], s * 2, 0.05), c: cloth.clone().multiplyScalar(1.45), p: [0, -0.23, 0] },
  { g: crumple(turned([[0.074, -0.22], [0.081, -0.30], [0.074, -0.40]], 0, Math.PI * 2, 26), 0.0055, [-0.37, -0.31], s + 1, 0.035), c: tone(boot.clone().multiplyScalar(0.85), boot.clone().multiplyScalar(1.15), -0.4, -0.27), of: 'leather' },
  { g: crumple(new THREE.TorusGeometry(0.078, 0.020, seg(10, 4), seg(26)).rotateX(Math.PI / 2), 0.004, [0], s, 0.05), c: C('#8b5a37'), of: 'leather', p: [0, -0.285, 0] },
  ...stitch(ring(0.097, -0.296, 0, 1, 1), 20),
  { g: rbox(0.155, 0.02, 0.02, 0.006), c: dark, of: 'leather', p: [0, -0.345, 0.072] },
  { g: rbox(0.03, 0.03, 0.014, 0.005), c: brass, of: 'iron', p: [s * 0.055, -0.345, 0.07] },
  { g: ball(20), c: tone(boot.clone().multiplyScalar(0.8), boot.clone().multiplyScalar(1.25), -0.46, -0.36), of: 'leather', s: [0.088, 0.068, 0.135], p: [0, -0.425, 0.045] },
  ...stitch([[-0.075, -0.44, 0.105], [-0.045, -0.39, 0.118], [0, -0.372, 0.123], [0.045, -0.39, 0.118], [0.075, -0.44, 0.105]], 9), // 앞코를 덧댄 실땀
  { g: cyl(1, 0.96, 0.035, 26), c: '#2e1c12', s: [0.086, 1, 0.134], p: [0, -0.482, 0.045] }, // 밑창은 장화 모양대로 둥글다
  ...stitch(ring(0.0885, -0.463, 0.045, 1, 1.545), 24, '#c9a878', 0.013, 0.005),
];
const armBits = (s: number, shirt: THREE.Color, hand: THREE.Color, skin: THREE.Color): Bit[] => [
  { g: ball(18), c: shirt, s: [0.082, 0.088, 0.082] },
  { g: crumple(turned([[0.078, 0.02], [0.085, -0.07], [0.076, -0.135]], 0, Math.PI * 2, 26), 0.0065, [0.0, -0.11], s, 0.05), c: tone(shirt.clone().multiplyScalar(0.8), shirt, -0.13, 0) },
  { g: crumple(new THREE.TorusGeometry(0.066, 0.023, seg(10, 4), seg(28)).rotateX(Math.PI / 2), 0.0065, [0], s * 3, 0.05), c: shirt, p: [0, -0.135, 0] },
  { g: turned([[0.052, -0.12], [0.052, -0.2], [0.042, -0.285]], 0, Math.PI * 2, 16), c: skin },
  { g: cyl(0.052, 0.049, 0.055, 18), c: leather, of: 'leather', p: [0, -0.262, 0] },
  ...[-0.24, -0.284].flatMap((y) => stitch(ring(0.0525, y, 0, 1, 1), 13, '#d9b57c', 0.013, 0.004)),
  { g: rbox(0.02, 0.024, 0.01, 0.004), c: brass, of: 'iron', p: [s * 0.053, -0.262, 0], r: [0, Math.PI / 2, 0] },
  { g: ball(16), c: hand, s: [0.056, 0.062, 0.05], p: [0, -0.33, 0.006] },
  { g: ball(10), c: hand, s: [0.022, 0.036, 0.022], p: [-s * 0.045, -0.315, 0.032], r: [0.5, 0, s * 0.5] },
];

// ---- 갑옷 3등급: 같은 몸 위에 덧입힌다. 상의는 몸통·머리·팔, 하의는 허리(hip)와 다리. Soft는 쇠가 아닌 장식
export type Suit = { torso: Bit[]; torsoMetal: Bit[]; hip: Bit[]; hipMetal: Bit[]; head: Bit[]; headMetal: Bit[]; arm: (s: number) => Bit[]; armSoft: (s: number) => Bit[]; leg: (s: number) => Bit[]; legSoft: (s: number) => Bit[]; gems: V3[]; gem: string };
export const armorBits = (tier: Armor): Suit => {
  const none: Suit = { torso: [], torsoMetal: [], hip: [], hipMetal: [], head: [], headMetal: [], arm: () => [], armSoft: () => [], leg: () => [], legSoft: () => [], gems: [], gem: '#28d8c4' };
  const S: V3 = [1, 1, Z];
  const r = rng(tier * 13);
  if (tier === 1) {
    const wood = () => C('#b08a5e').lerp(C('#6f5237'), r());
    for (let k = 0; k < 2; k++) for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + k * 0.35;
      none.torso.push({ g: rbox(0.125, 0.19, 0.026, 0.012), c: wood(), p: [Math.sin(a) * 0.205, 0.13 + k * 0.165, Math.cos(a) * 0.205 * Z], r: [0.05, a, (r() - 0.5) * 0.12] });
    }
    for (const y of [0.09, 0.27]) none.torso.push({ g: new THREE.TorusGeometry(0.221, 0.013, seg(7, 4), seg(34)), c: '#e0c58e', s: [1, Z, 1], p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
    none.torso.push({ g: ball(16), c: '#ffd9c4', s: [0.05, 0.055, 0.02], p: [0, 0.29, 0.185] });
    none.head.push({ g: new THREE.TorusGeometry(0.392, 0.018, seg(8, 4), seg(44)), c: '#e0c58e', s: [1, 0.96, 1], p: [0, 0.43, -0.01], r: [Math.PI / 2 - 0.12, 0, 0] },
      { g: strand([[0.33, 0.44, -0.02], [0.40, 0.56, -0.08], [0.41, 0.70, -0.18]], 0.045, 0.25, 0.05), c: (_x, y) => C('#fff4df').lerp(C('#2f8f93'), THREE.MathUtils.smoothstep(y, 0.55, 0.68)) });
    none.arm = (s) => [{ g: new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, 1.7), c: '#7a5636', s: [0.125, 0.105, 0.12], p: [s * 0.02, 0.012, 0], r: [0, 0, -s * 0.4] }, { g: new THREE.TorusGeometry(0.115, 0.012, seg(7, 4), seg(24)), c: '#e0c58e', p: [s * 0.018, 0.0, 0], r: [Math.PI / 2, s * 0.4, 0] }];
    // 하의: 허벅지에 널빤지를 둘러 밧줄로 묶고, 정강이에도 한 쪽
    none.leg = () => [...[-0.75, 0, 0.75].map((a): Bit => ({ g: rbox(0.082, 0.15, 0.022, 0.01), c: wood(), p: [Math.sin(a) * 0.112, -0.115, Math.cos(a) * 0.112], r: [0, a, (r() - 0.5) * 0.1] })), ...[-0.08, -0.15].map((y): Bit => ({ g: new THREE.TorusGeometry(0.125, 0.009, seg(6, 4), seg(24)), c: '#e0c58e', p: [0, y, 0], r: [Math.PI / 2, 0, 0] })), { g: rbox(0.10, 0.13, 0.024, 0.012), c: wood(), p: [0, -0.30, 0.092] }];
  } else if (tier === 2) {
    const [steel, edge] = [C('#b9c2cc'), C('#d9b066')];
    none.torsoMetal.push({ g: turned(grow(0.034, 0.06, 0.42), 0, Math.PI * 2, 40), c: steel, s: S }, { g: strand([[0, 0.08, 0.175], [0, 0.24, 0.187], [0, 0.41, 0.150]], 0.02, 0.5, 0.5), c: edge });
    for (const [y, R] of [[0.075, 0.206], [0.41, 0.182]]) none.torsoMetal.push({ g: new THREE.TorusGeometry(R, 0.014, seg(8, 4), seg(36)), c: edge, s: [1, Z, 1], p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; none.hip.push({ g: rbox(0.115, 0.13, 0.02, 0.01), c: '#6a3d25', p: [Math.sin(a) * 0.205, -0.015, Math.cos(a) * 0.205 * Z], r: [-0.12, a, 0] }); }
    // 얼굴이 보이는 투구
    none.headMetal.push({ g: new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, 1.45), c: steel, s: [0.40, 0.40, 0.40], p: [0, 0.31, -0.02], r: [-0.22, 0, 0] },
      { g: new THREE.TorusGeometry(0.399, 0.019, seg(8, 4), seg(48)), c: edge, p: [0, 0.355, -0.03], r: [Math.PI / 2 - 0.22, 0, 0] },
      { g: strand([[0, 0.38, 0.375], [0, 0.62, 0.26], [0, 0.73, -0.03], [0, 0.62, -0.32]], 0.024, 0.9, 0.5), c: edge });
    for (const s of [-1, 1]) none.headMetal.push({ g: rbox(0.022, 0.20, 0.13, 0.01), c: steel, p: [s * 0.372, 0.24, 0.03], r: [0.1, 0, s * 0.12] });
    for (let i = 0; i < 11; i++) { const t = i / 10; none.head.push({ g: strand([[0, 0.66 + Math.sin(t * 3) * 0.07, 0.16 - t * 0.40], [0, 0.80 + Math.sin(t * 3) * 0.08, 0.08 - t * 0.50], [0, 0.80 - t * 0.12, -0.08 - t * 0.55]], 0.05, 0.4, 0.05), c: C(palette.shirt, 0.8 + (i % 3) * 0.12) }); }
    none.arm = (s) => [0, 1, 2].map((k): Bit => ({ g: new THREE.SphereGeometry(1, 22, 10, 0, Math.PI * 2, 0, 1.35), c: k ? steel : steel.clone().multiplyScalar(1.1), s: [0.135 - k * 0.012, 0.10, 0.13 - k * 0.012], p: [s * 0.022, 0.028 - k * 0.045, 0], r: [0, 0, -s * (0.35 + k * 0.1)] }));
    none.leg = () => [{ g: turned([[0.112, -0.04], [0.116, -0.11], [0.106, -0.18]], -1.25, 2.5, 16), c: steel }, { g: new THREE.TorusGeometry(0.109, 0.01, seg(7, 4), seg(24)), c: edge, p: [0, -0.18, 0], r: [Math.PI / 2, 0, 0] }, { g: turned([[0.092, -0.21], [0.098, -0.29], [0.088, -0.40]], -1.3, 2.6, 16), c: steel }, { g: ball(14), c: edge, s: [0.055, 0.055, 0.03], p: [0, -0.2, 0.095] }];
  } else if (tier === 3) {
    const [teal, gold, coral] = [C('#1f8f90'), C('#ffc95c'), C('#ff7a5c')];
    none.torsoMetal.push({ g: turned(grow(0.034, 0.06, 0.42), 0, Math.PI * 2, 40), c: tone(C('#0f4f63'), teal, 0.05, 0.4), s: S });
    // 비늘
    for (let k = 0; k < 4; k++) for (let i = 0; i < 16; i++) { const a = ((i + (k % 2) * 0.5) / 16) * Math.PI * 2; none.torsoMetal.push({ g: ball(8), c: teal.clone().lerp(C('#6fe0c8'), r() * 0.6), s: [0.046, 0.05, 0.014], p: [Math.sin(a) * 0.226, 0.09 + k * 0.066, Math.cos(a) * 0.226 * Z], r: [0.15, a, 0] }); }
    for (const [y, R] of [[0.06, 0.212], [0.385, 0.205]]) none.torsoMetal.push({ g: new THREE.TorusGeometry(R, 0.018, seg(8, 4), seg(40)), c: gold, s: [1, Z, 1], p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
    none.torsoMetal.push({ g: new THREE.TorusGeometry(0.052, 0.014, seg(10, 4), seg(28)), c: gold, p: [0, 0.30, 0.19] });
    none.headMetal.push({ g: new THREE.TorusGeometry(0.396, 0.023, seg(10, 4), seg(48)), c: gold, s: [1, 0.97, 1], p: [0, 0.44, -0.01], r: [Math.PI / 2 - 0.14, 0, 0] },
      { g: strand([[0, 0.40, 0.39], [0, 0.50, 0.41], [0, 0.62, 0.375]], 0.05, 0.4, 0.05), c: gold });
    for (const s of [-1, 1]) {
      const horn = (pts: V3[], w: number) => none.head.push({ g: strand(pts, w, 0.95, 0.05), c: (_x, y) => coral.clone().lerp(C('#ffd9c0'), THREE.MathUtils.smoothstep(y, 0.55, 0.95)) });
      horn([[s * 0.32, 0.46, -0.02], [s * 0.46, 0.60, -0.05], [s * 0.45, 0.78, -0.10], [s * 0.54, 0.94, -0.15]], 0.052);
      horn([[s * 0.45, 0.66, -0.07], [s * 0.56, 0.71, -0.05], [s * 0.63, 0.80, -0.07]], 0.034);
      horn([[s * 0.455, 0.78, -0.10], [s * 0.38, 0.86, -0.13], [s * 0.37, 0.95, -0.17]], 0.028);
    }
    none.arm = (s) => [
      { g: new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, 1.5), c: teal, s: [0.145, 0.12, 0.14], p: [s * 0.025, 0.02, 0], r: [0, 0, -s * 0.4] },
      { g: new THREE.TorusGeometry(0.138, 0.017, seg(8, 4), seg(28)), c: gold, p: [s * 0.022, 0.018, 0], r: [Math.PI / 2, s * 0.4, 0] },
      ...[-0.06, 0, 0.06].map((z): Bit => ({ g: strand([[s * 0.09, 0.09, z], [s * 0.16, 0.16, z * 1.4], [s * 0.19, 0.25 - Math.abs(z), z * 1.8]], 0.024, 0.95, 0.05), c: coral })),
    ];
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; none.hipMetal.push({ g: rbox(0.12, 0.12, 0.02, 0.01), c: i % 2 ? teal : C('#0f4f63'), p: [Math.sin(a) * 0.213, -0.015, Math.cos(a) * 0.213 * Z], r: [-0.14, a, 0] }); }
    none.legSoft = (s) => [{ g: strand([[s * 0.09, -0.27, 0], [s * 0.15, -0.22, -0.04], [s * 0.19, -0.14, -0.1]], 0.03, 0.4, 0.05), c: coral }];
    none.leg = () => [{ g: turned([[0.112, -0.04], [0.117, -0.11], [0.107, -0.18]], -1.35, 2.7, 16), c: tone(C('#0f4f63'), teal, -0.18, -0.04) }, { g: new THREE.TorusGeometry(0.11, 0.012, seg(7, 4), seg(24)), c: gold, p: [0, -0.18, 0], r: [Math.PI / 2, 0, 0] }, { g: turned([[0.094, -0.21], [0.10, -0.29], [0.09, -0.40]], -1.5, 3.0, 16), c: teal }, { g: ball(14), c: gold, s: [0.058, 0.058, 0.03], p: [0, -0.2, 0.098] }];
    none.gems = [[0, 0.30, 0.195]];
  }
  return none;
};

// 결투장에서만 쓰는 어른스러운 몸: 키(1.8)는 그대로 두고 다리를 늘이고 머리를 줄인다. 맞는 자리(data/combat.json head·body)와 맞춘 값
const WEIGHT = { lag: 9, lean: 0.075, most: 0.28, stiff: 190, damp: 17, give: 120, soak: 11, land: 1.82 }; // 몸이 늦게 따라오는 빠르기, 1m/s 차이에 기우는 각, 가장 큰 각, 용수철, 무릎의 용수철, 내려설 때 눌리는 세기(떨어지던 빠르기 그대로 이어진다)
const HUG = { at: new THREE.Vector3(0.12, 0.16, 0.2), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 1.35, 0)) };
const TALL = { leg: 1.44, hip: 0.72, torso: 1.15, head: 0.62 };

const hoeBits = (): Bit[] => [
  { g: cyl(0.014, 0.017, 1.05, 10), c: '#b98650' }, { g: rbox(0.15, 0.115, 0.014, 0.008), c: '#aab3ba', p: [0, 0.47, 0.085], r: [0.95, 0, 0] },
  { g: cyl(0.022, 0.022, 0.06, 12), c: '#6d757c', p: [0, 0.5, 0] },
];
const hammerBits = (): Bit[] => [
  { g: cyl(0.014, 0.017, 0.42, 10), c: '#b98650', p: [0, 0.1, 0] }, { g: rbox(0.09, 0.09, 0.2, 0.012), c: '#7d868e', p: [0, 0.32, 0] },
];
// 물고기: 내 섬 5종은 여기, 다른 땅 것은 data/fish.json의 색·크기·무늬로
const fishShape = (id: string) => {
  const own = localFish.find((f) => f.id === id);
  return own ? [own.body, own.back, own.len, own.fat] as const : ({ minnow: ['#9fc3cf', '#5f8fa3', 0.15, 0.30], carp: ['#c9a25a', '#7d5a2c', 0.24, 0.46], bass: ['#7fa35a', '#3f6b43', 0.27, 0.44], salmon: ['#ff9a7a', '#7d8fa0', 0.33, 0.36], goldfish: ['#ffd24a', '#ff8a1f', 0.27, 0.56] } as Record<string, [string, string, number, number]>)[id] ?? ['#9fc3cf', '#5f8fa3', 0.2, 0.4] as const;
};
export const fishLength = (id: string) => fishShape(id)[2];
// 인챈트 조각: 보랏빛 결정 세 개
const shardModel = () => solid(join([[0, 0, 0, 1], [0.05, -0.05, 0.4, 0.62], [-0.05, -0.06, -0.5, 0.5]].flatMap(([x, y, tilt, k]): Bit[] => [
  { g: new THREE.CylinderGeometry(0, 0.05 * k, 0.09 * k, 6).toNonIndexed().translate(0, 0.115 * k, 0), c: '#d9c8ff', p: [x, y, 0], r: [0, 0, -tilt] },
  { g: new THREE.CylinderGeometry(0.05 * k, 0.034 * k, 0.14 * k, 6).toNonIndexed(), c: '#9a74ee', p: [x, y, 0], r: [0, 0, -tilt] },
])).scale(1.5, 1.5, 1.5).translate(0, 0.05, 0), std({ vertexColors: true, roughness: 0.12, metalness: 0.1, emissive: '#5a2fc0', emissiveIntensity: 0.55, flatShading: true }));
export const fishModel = (id: string) => {
  if (id === 'shard') return shardModel();
  const k = fishShape(id), mark = localFish.find((f) => f.id === id)?.mark;
  const [belly, back, len, fat] = [C(k[0]), C(k[1]), k[2], k[3]];
  const g = new THREE.SphereGeometry(1, 28, 18);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = 1 - 0.55 * Math.max(0, -x) ** 1.4; p.setXYZ(i, x * len, p.getY(i) * len * fat * t, p.getZ(i) * len * fat * 0.5 * t); }
  g.computeVertexNormals();
  const fin = (a: V3, b: V3, c: V3): THREE.BufferGeometry => { const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); f.computeVertexNormals(); return f; };
  const h = len * fat, eye = Math.min(len * 0.085, h * 0.42), big = id === 'goldfish' ? 1.6 : 1;
  const bits: Bit[] = [
    { g, c: (x, y) => belly.clone().lerp(back, THREE.MathUtils.smoothstep(y / h, -0.1, 0.45)).lerp(back, mark === 'band' ? 0.75 * THREE.MathUtils.smoothstep(Math.sin((x / len) * 11), 0.25, 0.6) : 0).multiplyScalar(0.9 + 0.18 * Math.sin(x * 90) * Math.sin(y * 90)) },
    ...(mark === 'whisker' ? [-1, 1].flatMap((s): Bit[] => [0, 1].map((j) => ({ g: strand([[len * 0.92, -h * 0.15, s * h * 0.15], [len * (1.02 - j * 0.12), -h * 0.6 - 0.02, s * (h * 0.4 + 0.03)], [len * (0.9 - j * 0.25), -h - 0.05, s * (h * 0.4 + 0.05)]], 0.007), c: back }))) : []),
    ...(mark === 'spike' ? [0.45, 0.2, -0.05, -0.3, -0.52].map((x, i): Bit => ({ g: fin([len * (x + 0.13), h * 0.75, 0], [len * (x - 0.1), h * (1.75 - Math.abs(i - 1.5) * 0.14), 0], [len * (x - 0.13), h * 0.7, 0]), c: back })) : []),
    { g: fin([-len * 0.85, 0, 0], [-len * (1.2 + 0.2 * big), h * 0.95 * big, 0], [-len * 1.12, 0, 0]), c: back }, { g: fin([-len * 0.85, 0, 0], [-len * (1.2 + 0.2 * big), -h * 0.95 * big, 0], [-len * 1.12, 0, 0]), c: back },
    { g: fin([len * 0.35, h * 0.85, 0], [-len * 0.15, h * 1.55 * Math.sqrt(big), 0], [-len * 0.45, h * 0.6, 0]), c: back },
    ...[-1, 1].flatMap((s): Bit[] => [{ g: ball(10), c: '#fffdf4', s: eye, p: [len * 0.66, h * 0.22, s * h * 0.33] }, { g: ball(8), c: '#15181a', s: eye * 0.59, p: [len * 0.69, h * 0.23, s * h * 0.40] }, { g: fin([len * 0.3, -h * 0.2, s * h * 0.46], [-len * 0.1, -h * 0.75, s * h * 0.8], [-len * 0.05, -h * 0.1, s * h * 0.46]), c: back }]),
  ];
  return solid(join(bits), std({ vertexColors: true, roughness: 0.28, metalness: id === 'goldfish' ? 0.55 : 0.15, side: THREE.DoubleSide }));
};

// 바람과 움직임에 휘날리는 스카프 두 갈래
const DOWN = new THREE.Vector3(0, -1, 0), BACK = new THREE.Euler(-1.15, 0, -0.35, 'ZXY');
const scarfMat = rimmed(paint({ side: THREE.DoubleSide, roughness: 0.8 }, 0.35), '0.7');
const createScarf = (color: THREE.ColorRepresentation, body: THREE.Object3D) => {
  const N = 9, gap = 0.072, col: number[] = [], idx: number[] = [], geo = new THREE.BufferGeometry();
  const tails = [{ from: v3([-0.115, 0.50, -0.06]), w: 0.066, n: N }, { from: v3([-0.07, 0.505, -0.10]), w: 0.056, n: N - 2 }].map(({ from, w, n }) => {
    const end = (n - 1) * 4, at = col.length / 3; // 마디 사이를 넷으로 나눠 부드럽게 잇는다
    // 끝의 흰 줄무늬는 면을 나눠 칠한다. 이어진 면에 칠하면 두 색이 번져 흐려진다
    const rows = [[0, end - 7], [end - 7, end - 4], [end - 4, end]].flatMap(([a, b], j) => {
      const c = j === 1 ? linen : C(color);
      return Array.from({ length: b - a + 1 }, (_, i) => {
        if (a + i < b) idx.push(...[0, 1, 2, 1, 3, 2].map((k) => col.length / 3 + k));
        for (let k = 0; k < 2; k++) col.push(c.r, c.g, c.b);
        return a + i;
      });
    });
    return { from, w, n, at, rows, p: Array.from({ length: n }, () => new THREE.Vector3()), q: Array.from({ length: n }, () => new THREE.Vector3()), fresh: true };
  });
  const a = new THREE.BufferAttribute(new Float32Array(col.length), 3);
  geo.setAttribute('position', a);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('sway', new THREE.Float32BufferAttribute(new Float32Array(col.length / 3).fill(0.0002), 1));
  geo.setIndex(idx);
  const mesh = solid(geo, scarfMat);
  mesh.frustumCulled = false;
  const root = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3(), local = new THREE.Vector3(), inv = new THREE.Matrix4();
  // 마디 i와 i+1 사이 u 지점의 자리(local)와 방향(d): THREE.CatmullRomCurve3(centripetal)와 같은 식을 한 번에 푼다
  const ends = [new THREE.Vector3(), new THREE.Vector3()];
  const gapOf = (a: THREE.Vector3, b: THREE.Vector3, or: number) => { const t = a.distanceToSquared(b) ** 0.25; return t < 1e-4 ? or : t; }; // 두 마디가 겹쳐도 0으로 나누지 않는다
  const bent = new Float64Array(2); // 자리와 기울기. 장면마다 수백 번 부르므로 배열을 새로 만들지 않는다
  const cubic = (a: number, b: number, c: number, e: number, t0: number, t1: number, t2: number, u: number) => {
    const m1 = ((b - a) / t0 - (c - a) / (t0 + t1) + (c - b) / t1) * t1, m2 = ((c - b) / t1 - (e - b) / (t1 + t2) + (e - c) / t2) * t1;
    const c2 = -3 * b + 3 * c - 2 * m1 - m2, c3 = 2 * b - 2 * c + m1 + m2;
    bent[0] = b + u * (m1 + u * (c2 + u * c3));
    bent[1] = m1 + u * (2 * c2 + u * 3 * c3);
  };
  const bend = (p: THREE.Vector3[], i: number, u: number) => {
    const b = p[i], c = p[i + 1], a = p[i - 1] ?? ends[0].copy(b).multiplyScalar(2).sub(c), e = p[i + 2] ?? ends[1].copy(c).multiplyScalar(2).sub(b);
    const t1 = gapOf(b, c, 1), t0 = gapOf(a, b, t1), t2 = gapOf(c, e, t1);
    cubic(a.x, b.x, c.x, e.x, t0, t1, t2, u), (local.x = bent[0]), (d.x = bent[1]);
    cubic(a.y, b.y, c.y, e.y, t0, t1, t2, u), (local.y = bent[0]), (d.y = bent[1]);
    cubic(a.z, b.z, c.z, e.z, t0, t1, t2, u), (local.z = bent[0]), (d.z = bent[1]);
    d.normalize();
  };
  const update = (dt: number, t: number) => {
    body.updateWorldMatrix(true, false);
    inv.copy(body.matrixWorld).invert();
    const h = Math.min(dt, 0.034);
    for (const s of tails) {
      root.copy(s.from).applyMatrix4(body.matrixWorld);
      if (s.fresh || s.p[0].distanceTo(root) > 1.5) { s.p.forEach((p, i) => { p.copy(root); p.y -= i * gap * 0.6; p.x += i * gap * 0.8; s.q[i].copy(p); }); s.fresh = false; }
      for (let i = 1; i < s.n; i++) {
        const p = s.p[i], q = s.q[i];
        d.subVectors(p, q).multiplyScalar(0.955);
        q.copy(p);
        const gust = 0.75 + 0.45 * Math.sin(t * 1.5 + i * 0.35) + 0.25 * Math.sin(t * 4.3 + i * 0.9 + s.w * 90);
        p.add(d);
        p.x += 6.6 * gust * h * h; p.z += (2.0 * gust + 2.2 * Math.sin(t * 5.2 + i * 1.1)) * h * h; p.y -= (5.4 - 1.6 * gust) * h * h;
      }
      for (let it = 0; it < 8; it++) {
        s.p[0].copy(root);
        // 갑자기 꺾이지 않게 이웃 사이로 펴 준다
        for (let i = 1; i < s.n - 1; i++) s.p[i].lerp(d.addVectors(s.p[i - 1], s.p[i + 1]).multiplyScalar(0.5), 0.22);
        for (let i = 1; i < s.n; i++) {
          d.subVectors(s.p[i], s.p[i - 1]);
          const L = d.length() || 1e-5;
          s.p[i].copy(s.p[i - 1]).addScaledVector(d, i === 1 ? gap / L : 1 + (gap / L - 1) * 0.95);
          // 몸과 등짐을 뚫지 않게 밀어낸다
          local.copy(s.p[i]).applyMatrix4(inv);
          if (local.y < 0.56 && local.y > -0.5) {
            const [hx, hz0, hz1] = [0.235, -0.345, 0.2];
            if (Math.abs(local.x) < hx && local.z > hz0 && local.z < hz1) {
              const out = [hx - Math.abs(local.x), local.z - hz0];
              if (out[0] < out[1]) local.x = Math.sign(local.x || -1) * hx; else local.z = hz0;
              s.p[i].copy(local.applyMatrix4(body.matrixWorld));
            }
          }
          s.p[i].y = Math.max(s.p[i].y, 0.06);
        }
      }
      for (let j = 0, end = (s.n - 1) * 4; j < s.rows.length; j++) {
        const i = s.rows[j], k = i / end;
        bend(s.p, Math.min(s.n - 2, i >> 2), i === end ? 1 : (i % 4) / 4);
        side.set(0, 1, 0).addScaledVector(d, -d.y);
        side.x += 0.12; // 똑바로 늘어졌을 때도 폭 방향이 정해지게
        side.addScaledVector(d, -side.dot(d)).normalize();
        side.multiplyScalar(s.w * (0.72 + 0.28 * Math.min(1, k * 4)));
        a.setXYZ(s.at + j * 2, local.x + side.x, local.y + side.y, local.z + side.z);
        a.setXYZ(s.at + j * 2 + 1, local.x - side.x, local.y - side.y, local.z - side.z);
      }
    }
    a.needsUpdate = true;
    geo.computeVertexNormals();
  };
  return { mesh, update };
};

export const createPlayer = (scene: THREE.Scene, opts: Look & { color?: THREE.ColorRepresentation; keeper?: { hair: string[]; vest: string[] } } = {}) => {
  const face = opts.face ?? plainFace, tone1 = C(heroes.skins[face.skin]); // 피부색
  const color = opts.color ?? heroes.scarves[face.scarf], armor = opts.top ?? 0, legging = opts.pants ?? 0, tall = !!opts.arms;
  const suit = (t: Armor) => (t && opts.outfit ? opts.outfit.suit(t) : armorBits(t)), gear = suit(armor), low = suit(legging), keeper = opts.keeper; // 로비 가게 주인: 등짐과 괭이 대신 망치, 머리와 조끼 색이 다르다
  // 스킨은 갑옷을 입어도 그대로 보이고, 등급마다 다른 덧옷(suits.ts)이 위에 얹힌다
  const full = opts.outfit, fit = full, ownHoe = !armor && !keeper && !tall && (!fit || !!fit.hoe);
  const pants = C(fit?.trouser ?? trouser), shirt = C(fit?.shirt ?? linen);
  const hairs = hairColor(keeper?.hair ?? heroes.tints[face.tint]), hair = hairOf(face.hair, ...hairs, !tall && !keeper);
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.scale.x = -1; // 연장과 무기는 오른손에 든다
  const group = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const pieces: Piece[] = [];
  const put = (bone: THREE.Object3D, bits: Bit[], m: Piece['m'] | BodyMat, tail?: THREE.Object3D) => void (bits.length && pieces.push({ bone, g: join(bits), m, tail }));
  const legs = createLegs(body, tall ? TALL.leg : 1, (bone, bits, kind) => put(bone, bits, kind && legging >= 2 ? METAL : CLOTH), (s) => [[...legBits(s, pants, C(fit?.boot ?? boot)), ...(full?.leg?.(s) ?? []), ...low.legSoft(s)], low.leg(s)]);
  const torso = group(body, 0, tall ? TALL.hip : 0.5, 0);
  if (tall) torso.scale.setScalar(TALL.torso);
  put(torso, [{ g: ball(24), c: pants, s: [0.182, 0.13, 0.15], p: [0, 0.01, 0] }, ...torsoBits(shirt, tone1), ...(full ? full.torso() : armor ? [] : keeper ? vestBits(...keeper.vest) : [...vestBits(), ...strapBits()]), ...gear.torso, ...low.hip], CLOTH);
  const pack = group(torso, 0, 0, 0), tress = group(torso, 0, 0, 0); // 몸보다 늦게 따라오는 가방과 머리카락 끝
  [pack.name, tress.name] = ['pack', 'tress'];
  if (!full && !armor && !keeper) put(pack, packBits(), CLOTH);
  put(torso, [...gear.torsoMetal, ...low.hipMetal], METAL);
  put(torso, gear.gems.map((p) => ({ g: ball(16), c: '#ffffff', s: [0.042, 0.042, 0.022], p })), glowOf(gear.gem));
  // 목에 두른 스카프
  const wrap = C(color);
  put(torso, [
    { g: new THREE.TorusGeometry(0.112, 0.048, seg(14, 4), seg(34)), c: (_x, y) => wrap.clone().multiplyScalar(0.7 + 0.35 * THREE.MathUtils.smoothstep(y, 0.45, 0.55)), s: [1.05, 0.96, 1], p: [0, 0.500, 0.0], r: [Math.PI / 2 + 0.10, 0.06, 0] },
    { g: new THREE.TorusGeometry(0.100, 0.040, seg(14, 4), seg(34)), c: wrap.clone().multiplyScalar(1.05), s: [1.05, 0.96, 1], p: [0, 0.545, 0.006], r: [Math.PI / 2 - 0.08, -0.08, 0] },
    { g: ball(14), c: wrap.clone().multiplyScalar(0.9), s: [0.052, 0.046, 0.04], p: [-0.095, 0.505, -0.085] },
  ], CLOTH);
  const arms = [-1, 1].map((s) => {
    const g = group(torso, s * 0.212, 0.405, 0);
    put(g, [...armBits(s, shirt, C(fit?.hand ?? tone1), tone1), ...(full?.arm?.(s) ?? [])], CLOTH);
    put(g, gear.arm(s), armor >= 2 ? METAL : CLOTH);
    put(g, gear.armSoft(s), CLOTH);
    return g;
  });
  const head = group(torso, 0, 0.545, 0);
  head.add(tress);
  if (tall) head.scale.setScalar(TALL.head);
  put(head, headBits(tone1), SKIN);
  if (tall) put(head, maskBits(C(color)), CLOTH);
  if (tall && !armor) put(torso, rigBits(), CLOTH);
  put(head, [...hair.low, ...((full ? full.bangs === false : armor === 2) ? [] : hair.bangs), ...(armor === 2 || full ? [] : hair.top)], HAIR, tress); // 모자 안에 들어가는 머리는 뺀다
  if (full) put(head, full.hat(), CLOTH);
  put(head, gear.head, CLOTH);
  put(head, gear.headMetal, METAL);
  const eyes = [-1, 1].map((s) => {
    const g = group(head, s * 0.118, 0.272, 0.272);
    g.rotation.y = s * 0.36;
    g.rotation.x = -0.03;
    put(g, eyeBits(s, heroes.eyes[face.eye], face.girl), EYE);
    return g;
  });
  // 활짝 웃을 때는 눈이 둥근 ^ 모양이 된다
  const joy = [-1, 1].map((s) => {
    const g = group(head, s * 0.118, 0.272, 0.292);
    g.rotation.y = s * 0.36;
    put(g, [{ g: strand([[-0.052, -0.018, -0.006], [-0.028, 0.022, 0.004], [0.028, 0.022, 0.004], [0.052, -0.018, -0.006]], 0.0125, 0.8, 0.35), c: '#2c1810' }], CLOTH);
    g.visible = false;
    return g;
  });
  const brows = [-1, 1].map((s) => {
    const g = group(head, s * 0.118, 0.375, 0.283);
    put(g, [{ g: strand([[-0.045, -s * 0.004 - 0.004, -0.008], [0, 0.008, 0.004], [0.045, s * 0.004 - 0.004, -0.008]], face.girl ? 0.0085 : 0.013, 0.7, 0.3), c: hairs[0] }], CLOTH);
    return g;
  });
  const smile = group(head, 0, 0, 0), laugh = group(head, 0, 0, 0);
  put(smile, [{ g: strand([[-0.046, 0.180, 0.278], [-0.02, 0.163, 0.289], [0.02, 0.163, 0.289], [0.046, 0.180, 0.278]], 0.0085, 0.9, 0.35), c: '#8e3a2c' }], CLOTH);
  put(laugh, [
    { g: ball(18), c: '#7a2a24', s: [0.052, 0.040, 0.014], p: [0, 0.166, 0.280], r: [0.2, 0, 0] }, { g: ball(12), c: '#f07a6a', s: [0.030, 0.018, 0.012], p: [0, 0.148, 0.286], r: [0.2, 0, 0] }, { g: rbox(0.062, 0.015, 0.01, 0.005), c: '#fffaf0', p: [0, 0.188, 0.287] },
  ], CLOTH);
  laugh.visible = false;

  // 주무기와 보조무기. 든 것은 두 손이 잡고, 안 든 주무기는 등에 멘다
  const guns = (opts.arms ?? []).map((a) => ({ ...gunModel(a.kind, a.tier), kind: a.kind }));
  for (const g of guns) g.root.scale.x = -1, torso.add(g.root); // 몸을 뒤집어 그리므로 총은 한 번 더 뒤집어 바로 세운다
  for (const { root: bone } of guns) for (const o of [...bone.children] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]) {
    if (o.isMesh) o.updateMatrix(), pieces.push({ bone, g: o.geometry.applyMatrix4(o.matrix), m: o.material });
    bone.remove(o);
  }
  // 손이 정해진 자리에 닿게 팔을 뻗는다
  const reach = (arm: THREE.Object3D, x: number, y: number, z: number) => {
    const d = new THREE.Vector3(x, y, z).sub(arm.position), len = d.length();
    arm.quaternion.setFromUnitVectors(DOWN, d.divideScalar(len || 1));
    arm.scale.y = Math.min(1.75, Math.max(0.7, len / 0.33));
  };
  let ready = 0; // 총을 겨눈 정도. 쏘거나 조준하면 올리고, 잠시 지나면 내린다
  const wield = (dt: number, d: Duel, dead: number, bob: number, curl: number) => {
    const g = guns[d.slot], other = guns[1 - d.slot], knife = g.kind === 'knife', pistol = g.kind === 'pistol';
    ready += (+(d.ads > 0 || d.shot < 1.2 || d.reload >= 0) - ready) * Math.min(1, dt * 12);
    const up = ready * (1 - dead), kick = Math.max(0, 1 - d.shot / 0.12), load = d.reload < 0 ? 0 : Math.sin(Math.min(1, d.reload * 1.1) * Math.PI);
    const aim = new THREE.Quaternion().setFromEuler(new THREE.Euler(-d.pitch * (1 - dead) + (knife ? 0 : (1 - up) * 0.6) - kick * 0.09 + load * 0.35 + d.swap * 0.9 + dead * 1.1, (1 - up) * (knife ? 0 : -0.45), knife ? 0 : load * 0.4, 'YXZ'));
    const turn = torso.quaternion.clone().invert().multiply(aim), at = new THREE.Vector3();
    if (knife) {
      const s = d.swing < 0 ? 0 : Math.sin(Math.min(1, d.swing * 1.15) * Math.PI), cut = d.swing < 0 ? 0 : THREE.MathUtils.smoothstep(d.swing, 0.1, 0.55);
      at.set(0.2 + (0.16 - 0.5 * cut) * s, 0.2 + (0.22 - 0.2 * cut) * s - 0.3 * dead, 0.24 + 0.24 * s);
      turn.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5 + 0.4 * s, -(0.5 - 1.6 * cut) * s, 0.5 * s)));
    } else {
      const f = pistol ? [0.045, -0.015, 0.4 - 0.12 * (1 - up)] : [0, -0.05, 0.2]; // 어깨를 축으로 겨눈다
      at.set(f[0], f[1] + bob * 0.4, f[2] - kick * 0.05).applyQuaternion(turn).add(new THREE.Vector3(pistol ? 0 : 0.135, 0.4 - 0.1 * (1 - up) - 0.25 * dead, pistol ? 0.02 : 0.03));
    }
    g.root.position.copy(at).lerp(HUG.at, curl);
    g.root.quaternion.copy(turn).slerp(HUG.turn, curl); // 구를 때는 가슴 앞에 가로로 안는다
    g.root.visible = true;
    g.root.updateMatrix();
    const hand = new THREE.Vector3(...g.marks.grip).applyMatrix4(g.root.matrix);
    reach(arms[1], hand.x, hand.y, hand.z - 0.02);
    if (knife) reach(arms[0], -0.2, 0.18 + 0.05 * bob, 0.24);
    else {
      hand.set(...g.marks.fore).applyMatrix4(g.root.matrix).lerp(new THREE.Vector3(-0.16, 0.06, 0.16), load); // 갈아 끼울 때 왼손이 허리의 탄창으로 간다
      reach(arms[0], hand.x, hand.y - 0.02, hand.z);
    }
    if (!other) return;
    other.root.visible = d.slot === 1 && other.kind !== 'pistol'; // 권총과 칼은 넣어 두면 보이지 않는다
    other.root.position.set(0.05, 0.16, armor && !full ? -0.24 : -0.36);
    other.root.quaternion.setFromEuler(BACK);
  };
  // 총구 자리(화면의 번쩍임과 총알 자국이 시작하는 곳)
  const muzzle = (slot: number, out: THREE.Vector3) => guns[slot].root.localToWorld(out.set(...guns[slot].marks.muzzle));
  // 등에 멘 괭이. 갈아엎을 때는 손으로 옮긴다
  const hoeBack = group(torso, 0.045, 0.33, ['long', 'wave', 'half'].includes(heroes.hairs[face.hair]) ? -0.44 : -0.345), hoeHand = group(arms[1], 0, -0.33, 0.30); // 등의 괭이는 긴 머리 바깥으로
  if (ownHoe) put(hoeBack, hoeBits(), CLOTH);
  if (!tall) put(hoeHand, keeper ? hammerBits() : hoeBits(), CLOTH); // 결투장에서는 괭이를 쓰지 않는다
  hoeBack.rotation.set(0.05, 0, -0.62);
  hoeBack.visible = ownHoe;
  hoeHand.rotation.set(keeper ? 2.4 : 1.35, 0, 0);
  hoeHand.visible = false;
  const prize = group(root, 0, 1.98, 0.12);

  const scarf = createScarf(color, torso), rig = fuse(root, pieces);
  const all = [root, ...rig.meshes, scarf.mesh];
  scene.add(...all);
  all.forEach((o) => o.traverse((c) => c.layers.enable(1)));

  // 구를 때 땅에 닿는 곳: [뼈, 위, 앞, 반지름]
  const spot = new THREE.Vector3(), touch: [THREE.Object3D, number, number, number][] = [
    [head, 0.2, 0, (armor || full ? 0.43 : 0.36) * (tall ? TALL.head * TALL.torso : 1)], [torso, 0.28, armor || tall ? -0.06 : -0.2, armor || tall ? 0.22 : 0.18], [torso, 0, 0, 0.2],
    ...legs.joints.flatMap(({ knee, ankle, sole }): typeof touch => [[knee, 0, 0.02, 0.1], [ankle, -sole, 0.11, 0], [ankle, -sole, -0.08, 0]]),
  ];
  let veiled = false;
  let walk = 0, cast = 0, tug = 0, act: Act | null = null, at = 0, blink = 2;
  // 무게: 몸은 발보다 조금 늦게 따라온다. 빨라지면 앞으로, 멈추면 뒤로, 돌면 안쪽으로 기울었다가 돌아오고, 내려서면 무릎이 눌렸다 펴진다
  const was = new THREE.Vector3(NaN), slow = new THREE.Vector2(), lean = [0, 0, 0], push = [0, 0, 0]; // 앞뒤, 좌우, 눌림
  let fell = 0, flying = 0;
  const weigh = (dt: number) => {
    const d = was.distanceTo(root.position) < 1 && dt > 0 ? 1 / dt : 0, [vx, vz] = [(root.position.x - was.x) * d || 0, (root.position.z - was.z) * d || 0];
    if (d && root.position.y === 0 && was.y > 0) push[2] += WEIGHT.land * fell;
    fell = d ? Math.max(0, (was.y - root.position.y) * d) : 0;
    was.copy(root.position);
    if (dt <= 0) return;
    const [c, s, k] = [Math.cos(root.rotation.y), Math.sin(root.rotation.y), Math.min(1, dt * WEIGHT.lag)], [ax, az] = [vx - slow.x, vz - slow.y];
    slow.x += ax * k; slow.y += az * k;
    const to = [(ax * s + az * c) * WEIGHT.lean, (ax * c - az * s) * WEIGHT.lean, 0];
    for (let n = Math.ceil(dt * 60), h = dt / n, i = 0; i < n; i++) to.forEach((aim, j) => {
      push[j] += ((THREE.MathUtils.clamp(aim, -WEIGHT.most, WEIGHT.most) - lean[j]) * (j < 2 ? WEIGHT.stiff : WEIGHT.give) - push[j] * (j < 2 ? WEIGHT.damp : WEIGHT.soak)) * h;
      lean[j] += push[j] * h;
    });
  };
  // 늦게 따라오는 것: 몸에 용수철로 매단 추. 추가 밀린 만큼 가방은 들썩이고 머리카락 끝은 뒤로 남는다
  const drag = (bone: THREE.Object3D, rest: V3, stiff: number, damp: number, most: number) => {
    const last = new THREE.Vector3(NaN), vel = new THREE.Vector3(), off = new THREE.Vector3(), now = new THREE.Vector3(), before = new THREE.Vector3(), flat = new THREE.Matrix4();
    return (dt: number) => {
      bone.parent!.localToWorld(now.set(...rest));
      const jump = !(last.distanceTo(now) < 1) || dt <= 0;
      if (jump) off.setScalar(0), vel.setScalar(0), before.setScalar(0);
      else {
        const speed = last.sub(now).divideScalar(-dt), steps = Math.ceil(dt * 90), h = dt / steps;
        vel.add(before); before.lerp(speed, Math.min(1, dt * 20)); vel.sub(before); // 매단 곳이 빨라진 만큼 뒤에 남는다
        for (let i = 0; i < steps; i++) vel.addScaledVector(off, -stiff * h).multiplyScalar(Math.max(0, 1 - damp * h)), off.addScaledVector(vel, h);
        off.clampLength(0, most);
      }
      last.copy(now);
      return now.copy(off).transformDirection(flat.copy(bone.parent!.matrixWorld).invert()).multiplyScalar(off.length());
    };
  };
  const packLag = drag(pack, [0, 0.25, -0.235], 420, 20, 0.05), hairLag = drag(tress, [0, 0.3, -0.3], 230, 13, 0.085);
  const smooth = THREE.MathUtils.smoothstep;
  const span: Record<Act, number> = { harvest: 0.75, plant: 0.7, plow: 0.8, hammer: 0.9, catch: 1.9, miss: 1.1, hurt: 0.26, roll: 0.45, die: 0.7, ride: 0.2, stand: 0 };
  // 행동 동작. 규칙은 이미 끝난 뒤라 움직이면 바로 끊긴다
  const play = (a: Act, item?: THREE.Object3D) => {
    if (act === 'die' && a !== 'stand') return; // 쓰러진 동안은 다른 동작을 하지 않는다
    if (a === 'hurt' && act === 'roll') return; // 구르는 중에는 움찔하지 않는다
    act = a === 'stand' ? null : a; at = 0;
    // 물고기는 가슴 앞에 안아 보이고, 작물은 머리 위로 든다
    if (a === 'catch') prize.position.set(0, 0.90, 0.44); else prize.position.set(0, ...(veiled ? [1.15, 0.8] : [1.9, 0.1]) as [number, number]);
    prize.clear();
    if (item) { item.traverse((c) => (c.layers.enable(1), c.userData.shown = true)); prize.add(item); }
  };
  const animate = (dt: number, t: number, moving: number, fishing: boolean, biting = false, duel?: Duel, air = false) => {
    const ease = (v: number, to: number, k: number) => v + (to - v) * Math.min(1, dt * k);
    walk = ease(walk, moving, 10); cast = ease(cast, +fishing, 9); tug = ease(tug, +biting, 12);
    const fight = !!act && FIGHT.includes(act);
    if (act === 'die' || act === 'ride') at = Math.min(1, at + dt / span[act]);
    else if (act && ((at += dt / span[act]) >= 1 || (moving && at > 0.15 && !fight))) { act = null; prize.clear(); }
    const on = act === 'die' || act === 'ride' ? 1 : act ? Math.min(1, at * (fight ? 10 : 6), (1 - at) * 6) : 0;
    const sway = legs.swing(), s = Math.sin(sway), fast = legs.run(), calm = (1 - walk) * (1 - cast) * (1 - on) * +!duel;
    const tide = (t * 1.75) % (Math.PI * 2), breath = Math.sin(tide + 0.45 * Math.sin(tide)); // 들숨은 빠르게, 날숨은 길게
    const load = Math.tanh(2.6 * Math.sin(t * 0.62)) * calm; // 선 채 몇 초마다 다른 발로 무게를 옮긴다
    let armL = -s * (0.5 + 0.45 * fast) * walk, armR = s * (0.5 + 0.45 * fast) * walk, zL = -0.17 - breath * 0.012, zR = 0.17 + breath * 0.012;
    let bend = (0.03 + 0.14 * fast) * walk, hop = 0, squat = 0, nod = Math.sin(t * 1.0) * 0.022 - 0.05 * walk, happy = 0;
    armL += (-1.12 + tug * Math.sin(t * 26) * 0.10 - armL) * cast; armR += (-1.28 + tug * Math.sin(t * 26) * 0.12 - armR) * cast;
    zL += (0.36 - zL) * cast; zR += (-0.34 - zR) * cast; bend += (-0.10 * tug - bend * 0) * cast;
    if (act === 'harvest') {
      const k = Math.sin(Math.min(1, at * 2.2) * Math.PI / 2), up = THREE.MathUtils.smoothstep(at, 0.42, 0.7);
      bend += (0.75 * k * (1 - up)) * on; squat = 0.13 * k * (1 - up) * on;
      armL += (-1.1 - 1.75 * up - armL) * on; armR += (-1.1 - 1.75 * up - armR) * on; zL += (0.12 - zL) * on; zR += (-0.12 - zR) * on;
      happy = up; prize.scale.setScalar(Math.max(0.01, up));
    } else if (act === 'plant') {
      const k = Math.sin(at * Math.PI);
      bend += 0.62 * k; squat = 0.16 * k; armR += (-1.0 + Math.sin(at * 16) * 0.35 - armR) * on; armL += (-0.7 - armL) * on;
    } else if (act === 'plow') {
      const swing = at < 0.4 ? at / 0.4 : 1 - THREE.MathUtils.smoothstep(at, 0.4, 0.58);
      armR += (-0.55 - 2.0 * swing - armR) * on; armL += (-0.65 - 1.9 * swing - armL) * on; zL += (0.42 - zL) * on; zR += (-0.12 - zR) * on;
      bend += (0.42 - 0.6 * swing) * on; squat = 0.06 * (1 - swing) * on;
    } else if (act === 'hammer') {
      // 대장장이: 한 손으로 들었다가 모루를 친다
      const up = smooth(at, 0.05, 0.45) * (1 - smooth(at, 0.5, 0.62));
      armR += (-1.25 - 1.3 * up - armR) * on; zR += (0.05 + 0.25 * up - zR) * on; armL += (-0.6 - armL) * on; bend += (0.16 - 0.12 * up) * on; nod += 0.12 * on;
    } else if (act === 'catch') {
      const up = THREE.MathUtils.smoothstep(at, 0.0, 0.16);
      armL += (-1.42 * up - armL) * on; armR += (-1.42 * up - armR) * on; zL += (0.02 - zL) * on; zR += (-0.02 - zR) * on;
      hop += Math.abs(Math.sin(at * Math.PI * 4)) * 0.13 * on * (1 - at); happy = on;
      prize.scale.setScalar(Math.max(0.01, up)); prize.rotation.set(0, 0, Math.sin(t * 16) * 0.10); prize.position.y = 0.90 + hop;
    } else if (act === 'miss') { nod += 0.38 * on; bend += 0.12 * on; armL += 0.1 * on; }
    let twist = 0, spin = 0, fall = 0, curl = 0;
    if (act === 'hurt') {
      const k = Math.sin(at * Math.PI);
      bend -= 0.32 * k; nod -= 0.25 * k; zL += 0.5 * k; zR -= 0.5 * k; armL -= 0.4 * k; armR -= 0.4 * k;
    } else if (act === 'roll') {
      // 앞구르기: 엉덩이를 축으로 한 바퀴 돈다
      spin = Math.PI * 2 * smooth(at, 0.02, 0.95); squat = 0.22 * smooth(at, 0, 0.25) * (1 - 0.3 * smooth(at, 0.7, 1)); // 몸을 공처럼 말고, 끝나면 웅크린 채 일어선다
      curl = smooth(at, 0, 0.22) * (1 - smooth(at, 0.74, 1)); bend += 1.7 * curl; nod += 0.7 * curl; lean[2] = squat; push[2] = 0;
      armL += (-1.6 - armL) * on; armR += (-1.6 - armR) * on; zL += (0.1 - zL) * on; zR += (-0.1 - zR) * on;
    } else if (act === 'die') {
      const k = 1 - (1 - at) ** 2;
      fall = -Math.PI / 2 * k; zL += 0.9 * k; zR -= 0.9 * k; armL -= 0.6 * k; armR -= 0.6 * k; nod -= 0.2 * k;
    }
    // 총을 어깨에 대면 왼쪽 어깨가 앞으로 나가게 몸을 튼다
    const gunned = duel && gunOf(opts.arms![duel.slot].kind) ? 1 : 0;
    if (duel) bend = act === 'hurt' ? bend * 0.5 : 0.1 + 0.06 * walk, twist = gunned ? (opts.arms![duel.slot].kind === 'pistol' ? 0.12 : 0.55) * (1 - +(act === 'die') * at) : -0.25;
    hoeHand.visible = act === 'plow' || act === 'hammer'; hoeBack.visible = ownHoe && !hoeHand.visible;
    weigh(dt);
    if (act !== 'ride') bend += (lean[0] + lean[2] * 0.9) * (duel ? 0.6 : 1), squat = act === 'roll' ? squat : squat + lean[2];
    if (act === 'ride') { armL = armR = -1.12 + Math.sin(t * 38) * 0.008; zL = 0.2; zR = -0.2; bend = 0.04; } // 트랙터 운전대를 잡고 앉는다
    flying = ease(flying, +air, 11);
    zL += 0.55 * flying + lean[2] * 1.3; zR -= 0.55 * flying + lean[2] * 1.3; bend += 0.1 * flying; // 공중에서는 팔을 벌려 균형을 잡는다
    const high = legs.step(root, dt, moving > 0, squat * 0.55, act === 'roll' || act === 'die' || act === 'ride', act === 'roll' ? squat * 1.4 * (1 - smooth(at, 0.7, 0.95)) : 0, hop, air ? smooth(root.position.y, 0.02, 0.45) : -1, load * 0.026);
    if (act === 'ride') legs.sit();
    arms[0].rotation.set(armL, 0, zL); arms[1].rotation.set(armR, 0, zR);
    body.position.set(0, high, 0);
    body.rotation.set(0, 0, 0);
    if (fall) { body.rotation.x = fall; body.position.y += 0.14 * -fall / (Math.PI / 2); }
    torso.rotation.set(bend, s * 0.10 * walk + twist, Math.cos(sway) * 0.035 * walk + lean[1] * (duel ? 0.6 : 1) + load * 0.035);
    torso.rotation.x -= breath * 0.014 * calm; torso.position.x = load * 0.026;
    const chest = tall ? TALL.torso : 1;
    torso.scale.set(chest * (1 + breath * 0.007 * calm), chest * (1 + breath * (0.008 + 0.004 * calm)), chest * (1 + breath * 0.022 * calm)); // 숨을 쉬면 가슴이 부풀고 어깨가 오른다
    arms.forEach((a, i) => { a.position.y = 0.405 + breath * 0.007 * calm; a.rotation.z -= load * 0.03; a.rotation.x += load * (i ? -0.05 : 0.05); });
    torso.scale.y *= 1 - 0.18 * curl; head.position.y = 0.545 * (1 - 0.3 * curl);
    head.rotation.set(nod - bend * 0.55 - (duel?.pitch ?? 0) * 0.5, -twist * +tall + Math.sin(t * 0.43) * +!duel * 0.16 * (1 - walk) * (1 - cast) * (1 - on) - s * 0.08 * walk, Math.sin(t * 0.6) * 0.02 - load * 0.045);
    if (duel) wield(dt, duel, act === 'die' ? at : 0, Math.sin(sway * 2) * 0.05 * walk, curl);
    if (spin) {
      // 머리(투구), 등, 엉덩이, 무릎, 발 가운데 가장 낮은 것이 늘 땅에 닿는다. 묻히지도 뜨지도 않는다
      body.rotation.x = spin; body.position.set(0, 0, -(high + torso.position.y) * Math.sin(spin));
      root.updateMatrixWorld(true);
      body.position.y = root.position.y - Math.min(...touch.map(([o, y, z, wide]) => spot.set(0, y, z).applyMatrix4(o.matrixWorld).y - wide));
    }
    blink = blink < -0.13 ? 2 + Math.random() * 3 : blink - dt;
    const lid = blink < 0 ? Math.abs(blink + 0.065) / 0.065 : 1;
    for (const e of eyes) { e.scale.y = (tall ? 0.66 : 1) * (act === 'die' ? 0.08 : act === 'hurt' ? 0.5 : Math.max(0.08, lid)); e.scale.x = tall ? 0.88 : 1; e.visible = happy <= 0.5; }
    for (const j of joy) j.visible = happy > 0.5;
    brows.forEach((b, i) => { b.position.y = (tall ? 0.338 : 0.375) + happy * 0.02 + tug * 0.008; b.rotation.z = (i ? -1 : 1) * (act === 'miss' ? 0.32 * on : tall ? -0.3 : -0.22 * tug); }); // 결투장에서는 눈썹에 힘을 준다
    laugh.visible = !tall && happy > 0.5; smile.visible = !tall && !laugh.visible;
    root.updateMatrixWorld(true);
    const p = packLag(dt), h = hairLag(dt);
    pack.position.set(p.x * 0.5, p.y, Math.min(0.006, p.z * 0.6)); pack.rotation.set(0, 0, 0);
    // 어깨끈이 닿는 곳(등 위쪽)을 축으로 까딱인다
    for (const [axis, angle] of [['x', p.y * 1.6 - p.z * 1.2], ['z', p.x * 1.8]] as const) pack.rotation[axis] = angle, axis === 'x' ? (pack.position.y += 0.42 * (1 - Math.cos(angle)) - 0.15 * Math.sin(angle), pack.position.z -= 0.42 * Math.sin(angle)) : (pack.position.x += 0.42 * Math.sin(angle));
    tress.position.copy(h);
    pack.updateMatrixWorld(true); tress.updateMatrixWorld(true);
    rig.follow();
    scarf.update(dt, t);
  };
  // 장비를 바꾸거나 결투장을 떠날 때 옛 모습을 그래픽 메모리에서도 치운다
  const dispose = () => (all.forEach(discard), rig.free());
  // 물에 비칠 수 없는 섬 안쪽에서는 비침 그림에서 뺀다(겉모습은 같다)
  let mirrored = true;
  const mirror = (on: boolean) => {
    if (on === mirrored) return;
    mirrored = on;
    all.forEach((o) => o.traverse((c) => (on ? c.layers.enable(1) : c.layers.disable(1))));
  };
  // 1인칭: 몸은 화면에서만 지우고 그림자는 남긴다. 거둔 작물은 눈앞에 들어 보인다
  const veil = (on: boolean) => {
    if (on === veiled) return;
    veiled = on;
    for (const o of [...rig.meshes, scarf.mesh]) {
      const show = (n: number) => () => o.geometry.setDrawRange(0, n);
      show(on ? 0 : Infinity)();
      [o.onBeforeShadow, o.onAfterShadow] = on ? [show(Infinity), show(0)] : [() => {}, () => {}];
    }
  };
  return { root, parts: all, body: rig.meshes, animate, play, dispose, mirror, veil, muzzle, pose: (): Pose => ({ act, at, walk, phase: legs.phase(), run: legs.run(), foot: legs.foot(), bob: Math.abs(Math.sin(legs.swing())) }) };
};
