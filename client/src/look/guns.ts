import * as THREE from 'three';
import { LITE, seg, std } from './lite';
import { join, solid, type Bit } from './common';
import type { Arm } from '../../../shared/items';

// 총 5종과 칼. 옆모습 도면(z 앞뒤, y 위아래)을 두께만큼 밀어 내고 모서리를 깎아 만든다. 외부 모델은 쓰지 않는다
// 총구는 +z, 손잡이 위쪽이 원점, 길이는 미터
type P2 = [number, number];
type V3 = [number, number, number];
type Finish = { steel: string; dark: string; grip: string; wood: boolean; trim: string };
const finishes: Finish[] = [
  { steel: '#77706a', dark: '#4a4540', grip: '#4a3423', wood: true, trim: '#6f604a' }, // 낡은 것: 벗겨진 쇠와 닳은 나무
  { steel: '#4b5259', dark: '#23272b', grip: '#54301b', wood: true, trim: '#70777c' }, // 1등급: 푸른 쇠와 호두나무
  { steel: '#33383c', dark: '#17191b', grip: '#3b4133', wood: false, trim: '#7d858a' }, // 2등급: 검은 무광과 올리브 수지
  { steel: '#3b4549', dark: '#15191b', grip: '#123c40', wood: false, trim: '#a87c33' }, // 3등급: 건메탈과 청록, 금빛 장식
];
const WOOD = 1, STIPPLE = 2, STEEL = 0, ROUND = 0.4; // 재질 구분. join이 꼭짓점마다 실어 나르는 sway 칸을 빌려 쓴다

// 가까이서 보아도 밋밋하지 않게: 쇠에는 잔흠집, 나무에는 결, 손잡이에는 미끄럼 방지 무늬를 화소마다 계산한다
const worn = (m: THREE.MeshStandardMaterial) => {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; varying float vKind; varying vec3 vAt; varying float vSide;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = sway; vAt = position; vSide = abs(normal.x);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vKind; varying vec3 vAt; varying float vSide;
      float gh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float gn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(gh(i), gh(i + vec3(1,0,0)), f.x), mix(gh(i + vec3(0,1,0)), gh(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(gh(i + vec3(0,0,1)), gh(i + vec3(1,0,1)), f.x), mix(gh(i + vec3(0,1,1)), gh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grime = gn(vAt * 34.0), fine = gn(vAt * vec3(420.0, 420.0, 90.0));
        if (vKind > 1.5) { vec2 g = fract(vec2(vAt.y + vAt.z, vAt.y - vAt.z) * 190.0) - 0.5; diffuseColor.rgb *= 0.72 + 0.5 * smoothstep(0.42, 0.18, length(g)); }
        else if (vKind > 0.5) { float w = sin((vAt.y * 210.0 + gn(vAt * vec3(30.0, 30.0, 9.0)) * 9.0 + vAt.z * 26.0)); diffuseColor.rgb *= (0.78 + 0.22 * w) * (0.86 + 0.3 * fine); }
        else {
          diffuseColor.rgb *= 0.84 + 0.2 * grime + 0.14 * fine;
          float edge = vKind < 0.2 ? smoothstep(0.28, 0.5, vSide) * (1.0 - smoothstep(0.86, 0.97, vSide)) : 0.0; // 깎인 모서리는 칠이 벗겨져 밝다
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.43, 0.44), edge * (0.12 + 0.4 * smoothstep(0.4, 0.75, gn(vAt * vec3(90.0, 420.0, 330.0)))));
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (0.75 + 0.35 * grime + 0.3 * fine), 0.08, 1.0);`);
  };
  m.customProgramCacheKey = () => 'gun';
  return m;
};
const steelMat = worn(std({ vertexColors: true, metalness: 0.72, roughness: 0.4 }));
const softMat = worn(std({ vertexColors: true, metalness: 0, roughness: 0.6 }));
const glassMat = std({ color: '#16324a', metalness: 0.2, roughness: 0.06, emissive: '#0b2233', emissiveIntensity: 0.6 });
const dotMat = new THREE.MeshBasicMaterial({ color: '#ff3a26' });

type Part = Bit & { soft?: boolean; at?: 'slide' | 'mag' | 'stock' };
// stock: 개머리판. 1인칭에서는 눈앞을 가려 뺀다
// 옆모습 도면을 두께만큼 밀어 낸다. 모서리는 bevel만큼 깎고, 구멍을 뚫을 수 있다
const plate = (pts: P2[], wide: number, bevel = 0.003, holes: P2[][] = [], curve = false) => {
  const shape = curve ? new THREE.Shape(new THREE.SplineCurve([...pts, pts[0]].map(([z, y]) => new THREE.Vector2(z, y))).getPoints(seg(40, 14))) : new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([z, y]) => new THREE.Vector2(z, y))));
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.0005, wide - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: LITE ? 1 : 2, steps: 1, curveSegments: 6 });
  g.translate(0, 0, -(wide - bevel * 2) / 2);
  return g.rotateY(-Math.PI / 2);
};
// 총열처럼 굵기가 계단지는 둥근 막대: [앞뒤 자리, 반지름]을 이어 붙인다
const rod = (pts: P2[], n = 20) => pts.slice(1).map(([z, r], i) => {
  const [z0, r0] = pts[i], len = Math.max(0.0003, z - z0);
  return new THREE.CylinderGeometry(r, r0, len, seg(n, 8), 1, true).rotateX(Math.PI / 2).translate(0, 0, z0 + len / 2);
});
const box = (x: number, y: number, z: number, at: V3, bevel = 0.0015) => plate([[-z / 2, -y / 2], [z / 2, -y / 2], [z / 2, y / 2], [-z / 2, y / 2]], x, Math.min(bevel, x / 3, y / 3, z / 3)).translate(...at);
const slot = (z: number, y: number, len: number, h: number): P2[] => [[z, y - h / 2], [z + len, y - h / 2], [z + len + h * 0.35, y], [z + len, y + h / 2], [z, y + h / 2], [z - h * 0.35, y]];
const row = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
// 위쪽 홈 난 레일
const rail = (from: number, to: number, y: number, c: string): Part[] => [
  { g: box(0.016, 0.005, to - from, [0, y, (from + to) / 2], 0.0008), c },
  ...row(Math.floor((to - from) / (LITE ? 0.02 : 0.0105)), (i): Part => ({ g: box(0.021, 0.0055, 0.0055, [0, y + 0.0045, from + 0.005 + i * (LITE ? 0.02 : 0.0105)], 0.0008), c })),
];
const guard = (z: number, y: number, len: number, deep: number, c: string): Part => {
  const line = new THREE.SplineCurve([[z + 0.001, y + 0.003], [z + 0.002, y - deep * 0.7], [z + 0.014, y - deep], [z + len - 0.02, y - deep], [z + len - 0.004, y - deep * 0.68], [z + len - 0.001, y + 0.003]].map(([a, b]) => new THREE.Vector2(a, b)));
  const pts = line.getPoints(seg(18, 8)), n = pts.map((_, i) => line.getTangent(i / (pts.length - 1))), t = 0.0019;
  return { g: plate([...pts.map((p, i): P2 => [p.x - n[i].y * t, p.y + n[i].x * t]), ...pts.map((p, i): P2 => [p.x + n[i].y * t, p.y - n[i].x * t]).reverse()], 0.012, 0.0008), c };
};
const trigger = (z: number, y: number, c: string): Part => ({ g: plate([[z, y], [z + 0.008, y], [z + 0.0055, y - 0.012], [z + 0.011, y - 0.026], [z + 0.007, y - 0.027], [z, y - 0.013]], 0.006, 0.001), c });
const round = (g: THREE.BufferGeometry[], c: string, p: V3, more: Partial<Part> = {}): Part[] => g.map((one) => ({ g: one, c, p, sway: ROUND, ...more }));
const both = (x: number, make: (x: number) => Part): Part[] => [make(x), make(-x)]; // 양쪽 옆면에 같은 것
const groove = (x: number, y: number, z: number, h: number, len: number, c = '#0b0c0d', more: Partial<Part> = {}) => both(x, (at): Part => ({ g: plate(slot(z, y, len - h * 0.7, h), 0.0016, 0.0003).translate(at, 0, 0), c, sway: ROUND, ...more })); // 옆면에 판 홈
const lid = (r: number, z: number, y: number, c: string, more: Partial<Part> = {}): Part => ({ g: new THREE.CircleGeometry(r, seg(20, 8)).translate(0, y, z), c, ...more });
const screw = (z: number, y: number, x: number, c: string, r = 0.0035): Part[] => [-1, 1].map((s) => ({ g: new THREE.CylinderGeometry(r, r * 1.1, 0.002, 10).rotateZ(Math.PI / 2), c, p: [s * x, y, z] as V3, sway: ROUND }));

type Marks = { muzzle: V3; grip: V3; fore: V3; sight: number; eject: V3; stroke: number }; // stroke: 노리쇠가 물러나는 길이
type Plan = { parts: Part[]; marks: Marks; glass?: { r: number; at: V3; back?: boolean }[]; dot?: V3 };
type Kind = Arm['kind'];
const plans: Record<Kind, (f: Finish) => Plan> = {
  rifle: ({ steel, dark, grip, wood, trim }) => {
    const furn = wood ? WOOD : STEEL, magPts = (d: number): P2[] => row(8, (i): P2 => { const t = i / 7; return [0.108 + d + 0.055 * t * t, -0.005 - 0.175 * t + d * 0.42 * t]; });
    return {
      marks: { muzzle: [0, 0.074, 0.6], grip: [0, -0.045, -0.002], fore: [0, 0.035, 0.31], sight: 0.147, eject: [-0.026, 0.078, 0.06], stroke: 0.05 },
      dot: [0, 0.147, 0.079],
      parts: [
        // 아래 몸통, 위 몸통, 탄창 끼우는 곳
        { g: plate([[-0.062, 0.02], [-0.05, 0.052], [0.205, 0.052], [0.205, 0.022], [0.16, 0.014], [0.156, -0.026], [0.084, -0.022], [0.078, 0.004], [0.0, 0.0], [-0.04, 0.004]], 0.036, 0.004), c: dark },
        { g: plate([[-0.066, 0.052], [-0.066, 0.092], [-0.052, 0.104], [0.212, 0.104], [0.212, 0.052]], 0.04, 0.005), c: steel },
        { g: box(0.004, 0.02, 0.066, [-0.0195, 0.079, 0.065]), c: dark }, { g: box(0.006, 0.014, 0.054, [-0.0185, 0.079, 0.068]), c: trim, at: 'slide' }, // 탄피 나오는 곳과 노리쇠
        { g: box(0.004, 0.005, 0.09, [-0.021, 0.064, 0.07]), c: steel }, { g: box(0.005, 0.024, 0.04, [0.0195, 0.075, 0.1], 0.0015), c: dark }, ...row(3, (i): Part => ({ g: box(0.0052, 0.003, 0.034, [0.0202, 0.068 + i * 0.007, 0.1], 0.0006), c: steel })),
        { g: plate([[-0.074, 0.09], [-0.058, 0.09], [-0.054, 0.099], [-0.074, 0.1]], 0.044, 0.002), c: dark },
        ...screw(0.02, 0.028, 0.0185, trim), ...screw(0.19, 0.036, 0.0185, trim), ...screw(0.055, 0.03, 0.0185, dark, 0.006),
        { g: plate([...magPts(-0.029), ...magPts(0.029).reverse()], 0.024, 0.003), c: wood ? steel : dark, at: 'mag' },
        ...row(4, (i): Part => ({ g: box(0.0265, 0.004, 0.044, [0, -0.045 - i * 0.032, 0.112 + 0.055 * ((0.04 + i * 0.032) / 0.175) ** 2]), c: dark, at: 'mag' })),
        guard(0.012, 0.006, 0.068, 0.032, dark), trigger(0.036, 0.004, trim),
        { g: plate([[-0.012, 0.006], [0.018, 0.006], [0.014, -0.02], [0.0, -0.098], [-0.034, -0.1], [-0.04, -0.09], [-0.024, -0.035]], 0.03, 0.007, [], true), c: grip, soft: true, sway: wood ? WOOD : STIPPLE },
        // 개머리판
        ...round(rod([[-0.19, 0.0165], [-0.062, 0.0165]]), dark, [0, 0.074, 0], { at: 'stock' }),
        { g: plate([[-0.31, -0.045], [-0.31, 0.092], [-0.175, 0.098], [-0.115, 0.09], [-0.115, 0.055], [-0.17, 0.045], [-0.23, 0.012], [-0.275, -0.048]], 0.034, 0.009, [slot(-0.275, 0.032, 0.03, 0.026)], true), at: 'stock', c: grip, soft: true, sway: furn },
        { g: box(0.036, 0.142, 0.014, [0, 0.022, -0.315], 0.004), at: 'stock', c: '#1b1b1b', soft: true },
        // 총열 덮개: 옆에 구멍
        { g: plate([[0.212, 0.046], [0.212, 0.1], [0.452, 0.1], [0.46, 0.09], [0.46, 0.054], [0.44, 0.042], [0.23, 0.042]], 0.046, 0.009), c: wood ? grip : dark, soft: true, sway: furn },
        ...row(5, (i) => groove(0.0226, 0.074, 0.234 + i * 0.044, 0.011, 0.034)).flat(), ...row(4, (i) => groove(0.0226, 0.053, 0.25 + i * 0.05, 0.004, 0.036)).flat(),
        ...groove(0.0196, 0.092, -0.04, 0.0035, 0.23), ...groove(0.0176, 0.012, 0.09, 0.003, 0.06), ...both(0.0185, (x): Part => ({ g: plate([[-0.012, 0.028], [0.004, 0.033], [0.022, 0.03], [0.022, 0.025], [0.004, 0.024], [-0.012, 0.023]], 0.005, 0.0012).translate(x, 0, 0), c: trim })),
        ...both(0.018, (x): Part => ({ g: box(0.004, 0.034, 0.012, [x, 0.0, 0.074], 0.0015), c: steel })),
        ...round(rod([[0.46, 0.0085], [0.53, 0.0085], [0.5305, 0.0125], [0.545, 0.013], [0.598, 0.0125], [0.6, 0.0075]]), steel, [0, 0.074, 0]),
        ...row(3, (i): Part => ({ g: box(0.027, 0.004, 0.036, [0, 0.074, 0.572], 0.001).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0.074, 0).multiply(new THREE.Matrix4().makeRotationZ((i * Math.PI) / 3)).multiply(new THREE.Matrix4().makeTranslation(0, -0.074, 0))), c: '#090909', sway: ROUND })),
        lid(0.0075, 0.599, 0.074, '#050505'),
        ...rail(-0.05, 0.452, 0.106, dark),
        // 빨간 점 조준기
        { g: box(0.03, 0.014, 0.06, [0, 0.118, 0.055], 0.003), c: dark }, ...screw(0.055, 0.118, 0.016, trim, 0.004),
        { g: plate([[-0.022, 0], [0.022, 0], [0.022, 0.034], [0.014, 0.043], [-0.014, 0.043], [-0.022, 0.034]], 0.014, 0.002, [[[-0.0175, 0.004], [-0.0175, 0.032], [-0.012, 0.0385], [0.012, 0.0385], [0.0175, 0.032], [0.0175, 0.004]]]).rotateY(Math.PI / 2).translate(0, 0.125, 0.072), c: dark },
        { g: plate([[0.42, 0.108], [0.445, 0.108], [0.438, 0.122], [0.428, 0.122]], 0.012, 0.0015), c: dark },
      ],
    };
  },
  smg: ({ steel, dark, grip, wood, trim }) => {
    const furn = wood ? WOOD : STIPPLE;
    return {
      marks: { muzzle: [0, 0.066, 0.42], grip: [0, -0.045, 0], fore: [0, -0.02, 0.215], sight: 0.126, eject: [-0.026, 0.07, 0.07], stroke: 0.045 },
      parts: [
        { g: plate([[-0.06, 0.012], [-0.07, 0.05], [-0.064, 0.094], [0.185, 0.094], [0.196, 0.08], [0.196, 0.04], [0.15, 0.03], [0.146, -0.02], [0.096, -0.02], [0.092, 0.004], [-0.03, 0]], 0.04, 0.006), c: steel },
        { g: box(0.004, 0.02, 0.06, [-0.0195, 0.068, 0.07]), c: '#0c0c0c' }, { g: box(0.006, 0.014, 0.05, [-0.0185, 0.068, 0.072]), c: trim, at: 'slide' },
        ...row(7, (i): Part => ({ g: box(0.0425, 0.03, 0.0035, [0, 0.07, -0.05 + i * 0.009], 0.001), c: dark })), ...groove(0.0198, 0.034, -0.02, 0.0035, 0.19), ...screw(0.16, 0.055, 0.0205, trim), ...screw(0.0, 0.02, 0.0205, trim),
        { g: box(0.004, 0.0075, 0.1, [0.0195, 0.078, 0.11], 0.001), c: '#0b0b0b' }, { g: new THREE.CylinderGeometry(0.005, 0.0045, 0.022, 10).rotateZ(Math.PI / 2), c: trim, p: [0.03, 0.078, 0.14], at: 'slide', sway: ROUND },
        ...both(0.0205, (x): Part => ({ g: plate([[-0.008, 0.022], [0.006, 0.026], [0.022, 0.023], [0.022, 0.018], [-0.008, 0.017]], 0.004, 0.001).translate(x, 0, 0), c: trim })),
        // 곧고 긴 탄창
        { g: plate([[0.103, 0], [0.139, 0], [0.147, -0.19], [0.111, -0.193]], 0.022, 0.003), c: dark, at: 'mag' }, { g: box(0.027, 0.01, 0.045, [0, -0.193, 0.129]), c: grip, at: 'mag', soft: true },
        ...row(5, (i): Part => ({ g: box(0.0232, 0.006, 0.006, [0, -0.06 - i * 0.025, 0.122 + i * 0.001], 0.001), c: trim, at: 'mag' })),
        guard(0.012, 0.004, 0.066, 0.03, dark), trigger(0.036, 0.002, trim),
        { g: plate([[-0.012, 0.004], [0.018, 0.004], [0.014, -0.02], [0.004, -0.094], [-0.032, -0.097], [-0.036, -0.086], [-0.022, -0.035]], 0.031, 0.007, [], true), c: grip, soft: true, sway: furn },
        // 구멍 뚫린 총열 덮개
        ...round(rod([[0.196, 0.0205], [0.352, 0.0205], [0.356, 0.017], [0.3563, 0.0085]]), steel, [0, 0.066, 0]),
        ...row(LITE ? 0 : 5, (i) => row(6, (k): Part => ({ g: new THREE.CylinderGeometry(0.0052, 0.0052, 0.0012, 10).translate(0, 0.0206, 0).rotateZ((k * Math.PI) / 3 + (i % 2) * 0.52), c: '#080808', p: [0, 0.066, 0.215 + i * 0.027] }))).flat(),
        ...round(rod([[0.356, 0.0078], [0.385, 0.0078], [0.3853, 0.012], [0.418, 0.012], [0.42, 0.0062]]), dark, [0, 0.066, 0]), lid(0.0065, 0.4195, 0.066, '#050505'),
        // 앞 손잡이와 접는 개머리판
        { g: plate([[0.196, 0.046], [0.236, 0.046], [0.231, 0.03], [0.229, -0.052], [0.222, -0.06], [0.208, -0.06], [0.201, -0.052], [0.2, 0.03]], 0.028, 0.007), c: grip, soft: true, sway: furn },
        ...[-1, 1].map((s): Part => ({ g: box(0.005, 0.009, 0.19, [s * 0.017, 0.05, -0.155], 0.0015), c: dark, at: 'stock' })),
        { g: plate([[-0.262, -0.052], [-0.246, -0.052], [-0.24, 0.05], [-0.246, 0.088], [-0.262, 0.088]], 0.04, 0.005), at: 'stock', c: '#1c1c1c', soft: true },
        ...rail(-0.045, 0.18, 0.096, dark),
        // 가늠자와 고리 모양 가늠쇠
        { g: new THREE.TorusGeometry(0.0085, 0.002, 8, seg(20, 10)), c: dark, p: [0, 0.126, -0.025] }, { g: box(0.014, 0.017, 0.008, [0, 0.109, -0.025]), c: dark },
        { g: new THREE.TorusGeometry(0.0125, 0.0022, 8, seg(24, 10)), c: dark, p: [0, 0.126, 0.166] }, { g: box(0.01, 0.014, 0.008, [0, 0.107, 0.166]), c: dark }, { g: box(0.0022, 0.013, 0.003, [0, 0.1195, 0.166], 0.0005), c: trim },
      ],
    };
  },
  shotgun: ({ steel, dark, grip, wood, trim }) => {
    const furn = wood ? WOOD : STIPPLE;
    return {
      marks: { muzzle: [0, 0.078, 0.66], grip: [0, -0.035, -0.02], fore: [0, 0.028, 0.33], sight: 0.101, eject: [-0.026, 0.068, 0.06], stroke: 0.085 },
      parts: [
        { g: plate([[-0.07, 0.008], [-0.07, 0.07], [-0.055, 0.094], [0.155, 0.094], [0.162, 0.086], [0.162, 0.02], [0.13, 0.008], [0.0, 0.004]], 0.042, 0.007), c: steel },
        { g: box(0.004, 0.022, 0.075, [-0.0205, 0.068, 0.07]), c: '#0b0b0b' }, { g: box(0.006, 0.016, 0.064, [-0.0195, 0.068, 0.07]), c: trim, at: 'slide' },
        ...screw(-0.03, 0.035, 0.0215, trim), ...screw(0.12, 0.032, 0.0215, trim), ...groove(0.0208, 0.018, -0.02, 0.003, 0.15), ...groove(0.0208, 0.086, -0.04, 0.003, 0.18),
        guard(0.004, 0.008, 0.07, 0.034, dark), trigger(0.03, 0.006, trim),
        // 총열과 그 아래 탄창 관
        ...round(rod([[0.16, 0.0155], [0.2, 0.0135], [0.62, 0.0128], [0.6203, 0.0155], [0.656, 0.0155], [0.66, 0.0118]]), steel, [0, 0.078, 0]), lid(0.0115, 0.659, 0.078, '#050505'),
        ...round(rod([[0.16, 0.0135], [0.53, 0.0135], [0.5303, 0.0155], [0.552, 0.0155], [0.556, 0.01]]), dark, [0, 0.042, 0]), lid(0.0102, 0.556, 0.042, dark),
        { g: plate([[0.505, 0.03], [0.523, 0.03], [0.523, 0.09], [0.505, 0.09]], 0.034, 0.003), c: dark },
        // 당겨서 장전하는 앞덮개
        { g: plate([[0.235, 0.014], [0.225, 0.028], [0.225, 0.054], [0.24, 0.064], [0.4, 0.064], [0.412, 0.054], [0.412, 0.026], [0.402, 0.014]], 0.048, 0.01), c: grip, soft: true, sway: wood ? WOOD : STEEL, at: 'slide' },
        ...row(9, (i): Part => ({ g: box(0.0495, 0.036, 0.0045, [0, 0.038, 0.252 + i * 0.0165], 0.0015), c: '#1c1612', soft: true, at: 'slide' })),
        // 나무 개머리판(손잡이까지 한 덩어리)
        { g: plate([[-0.06, 0.012], [-0.066, 0.07], [-0.1, 0.062], [-0.16, 0.052], [-0.335, 0.06], [-0.345, 0.05], [-0.352, -0.07], [-0.342, -0.078], [-0.25, -0.052], [-0.15, -0.024], [-0.1, -0.03], [-0.062, -0.05], [-0.042, -0.05], [-0.03, -0.03], [-0.036, 0.006]], 0.038, 0.013, [], true), at: 'stock', c: grip, soft: true, sway: furn },
        { g: box(0.04, 0.136, 0.018, [0, -0.009, -0.358], 0.006), at: 'stock', c: '#201a18', soft: true },
        // 옆에 꽂은 산탄
        { g: box(0.006, 0.03, 0.1, [0.0225, 0.05, 0.05]), c: '#20201e', soft: true },
        ...row(4, (i): Part[] => [{ g: new THREE.CylinderGeometry(0.0095, 0.0095, 0.042, seg(14, 8)), c: '#a3261c', p: [0.034, 0.052, 0.014 + i * 0.024], soft: true }, { g: new THREE.CylinderGeometry(0.0102, 0.0102, 0.014, seg(14, 8)), c: '#cfa04a', p: [0.034, 0.026, 0.014 + i * 0.024] }]).flat(),
        ...rail(-0.045, 0.15, 0.095, dark),
        { g: box(0.004, 0.012, 0.006, [0, 0.095, 0.63]), c: trim }, { g: new THREE.SphereGeometry(0.0032, 10, 8), c: '#ff9a3c', p: [0, 0.101, 0.63], soft: true },
      ],
    };
  },
  sniper: ({ steel, dark, grip, wood, trim }) => {
    const furn = wood ? WOOD : STEEL;
    return {
      marks: { muzzle: [0, 0.07, 0.93], grip: [0, -0.05, -0.012], fore: [0, 0.012, 0.3], sight: 0.138, eject: [-0.026, 0.074, 0.06], stroke: 0.075 },
      glass: [{ r: 0.0235, at: [0, 0.138, 0.208] }, { r: 0.0165, at: [0, 0.138, -0.106], back: true }],
      parts: [
        ...round(rod([[-0.075, 0.017], [-0.07, 0.0205], [0.2, 0.0205], [0.206, 0.017]]), steel, [0, 0.07, 0]), lid(0.017, 0.205, 0.07, steel),
        { g: box(0.004, 0.018, 0.078, [-0.0195, 0.076, 0.065]), c: '#0a0a0a' },
        // 엄지 구멍이 난 총몸
        { g: plate([[-0.38, -0.06], [-0.38, 0.062], [-0.2, 0.07], [-0.13, 0.05], [-0.075, 0.062], [0.42, 0.062], [0.436, 0.05], [0.43, 0.018], [0.34, 0.004], [0.18, 0.002], [0.172, -0.012], [0.088, -0.012], [0.08, 0.002], [0.02, 0.002], [0.014, -0.02], [-0.004, -0.092], [-0.04, -0.094], [-0.052, -0.08], [-0.06, -0.05], [-0.12, -0.036], [-0.24, -0.052], [-0.36, -0.068]], 0.044, 0.012, [[[-0.125, -0.012], [-0.06, -0.018], [-0.045, 0.012], [-0.06, 0.034], [-0.11, 0.028], [-0.135, 0.008]]], true), c: grip, soft: true, sway: furn },
        { g: box(0.04, 0.02, 0.13, [0, 0.074, -0.265], 0.007), c: dark, soft: true, sway: STIPPLE }, ...screw(-0.25, 0.05, 0.023, trim, 0.007), ...row(4, (i) => groove(0.0217, 0.034, 0.24 + i * 0.042, 0.009, 0.032)).flat(), ...screw(0.02, 0.032, 0.022, trim, 0.005), ...screw(0.19, 0.032, 0.022, trim, 0.005),
        { g: box(0.046, 0.128, 0.018, [0, 0.0, -0.386], 0.005), at: 'stock', c: '#1b1b1b', soft: true },
        { g: plate([[0.092, 0], [0.166, 0], [0.168, -0.062], [0.096, -0.07]], 0.026, 0.003), c: dark, at: 'mag' },
        guard(0.014, 0.004, 0.068, 0.034, dark), trigger(0.04, 0.002, trim),
        // 노리쇠와 손잡이
        ...round(rod([[-0.12, 0.004], [-0.1197, 0.012], [-0.07, 0.012]]), trim, [0, 0.07, 0], { at: 'slide' }),
        { g: new THREE.CylinderGeometry(0.0055, 0.0055, 0.06, 12).rotateZ(1.1), c: trim, p: [-0.042, 0.058, -0.02], at: 'slide' }, { g: new THREE.SphereGeometry(0.0125, seg(18, 8), seg(12, 6)), c: dark, p: [-0.071, 0.043, -0.02], at: 'slide' },
        // 홈을 판 긴 총열과 소염기
        ...round(rod([[0.2, 0.0165], [0.3, 0.014], [0.82, 0.0105], [0.8203, 0.0165], [0.845, 0.0165], [0.8453, 0.012], [0.855, 0.012], [0.8553, 0.0165], [0.88, 0.0165], [0.8803, 0.012], [0.89, 0.012], [0.8903, 0.0165], [0.926, 0.0165], [0.93, 0.0078]]), steel, [0, 0.07, 0]), lid(0.008, 0.929, 0.07, '#050505'),
        ...row(LITE ? 0 : 6, (k): Part => ({ g: box(0.003, 0.002, 0.36, [0, 0.0122, 0.56], 0.0006).rotateZ((k * Math.PI) / 3), c: dark, p: [0, 0.07, 0] })),
        // 망원 조준경
        ...round(rod([[-0.115, 0.017], [-0.112, 0.0205], [-0.07, 0.0205], [-0.055, 0.0135], [0.075, 0.0135], [0.12, 0.0275], [0.205, 0.0275], [0.212, 0.0245]], 28), dark, [0, 0.138, 0]),
        ...round(rod([[-0.004, 0.0145], [-0.0037, 0.0175], [0.034, 0.0175], [0.0343, 0.0145]], 24), dark, [0, 0.138, 0]),
        { g: new THREE.CylinderGeometry(0.0095, 0.0105, 0.02, seg(18, 8)), c: trim, p: [0, 0.163, 0.015] }, { g: new THREE.CylinderGeometry(0.0095, 0.0105, 0.018, seg(18, 8)).rotateZ(-Math.PI / 2), c: trim, p: [-0.025, 0.138, 0.015] },
        ...[-0.035, 0.062].flatMap((z): Part[] => [{ g: new THREE.TorusGeometry(0.0155, 0.004, 8, seg(24, 10)).scale(1, 1, 2.2), c: steel, p: [0, 0.138, z] }, { g: box(0.02, 0.034, 0.016, [0, 0.106, z], 0.002), c: steel }]),
        ...rail(-0.06, 0.11, 0.09, dark),
        // 접은 두 다리 받침
        ...[-1, 1].flatMap((s): Part[] => [{ g: new THREE.CylinderGeometry(0.006, 0.0065, 0.2, 10).rotateX(Math.PI / 2), c: dark, p: [s * 0.015, 0.0, 0.5] }, { g: new THREE.CylinderGeometry(0.008, 0.008, 0.022, 10).rotateX(Math.PI / 2), c: '#161616', p: [s * 0.015, 0.0, 0.605], soft: true }]),
        { g: box(0.046, 0.022, 0.03, [0, 0.012, 0.405], 0.004), c: dark },
      ],
    };
  },
  pistol: ({ steel, dark, grip, wood, trim }) => ({
    marks: { muzzle: [0, 0.052, 0.17], grip: [0, -0.045, -0.004], fore: [0.012, -0.058, 0.012], sight: 0.0785, eject: [-0.02, 0.058, 0.05], stroke: 0.036 },
    parts: [
      // 슬라이드: 뒤쪽에 비스듬한 홈
      { g: plate([[-0.036, 0.032], [-0.04, 0.066], [-0.034, 0.071], [0.158, 0.071], [0.164, 0.064], [0.164, 0.036], [0.158, 0.032]], 0.0285, 0.004), c: steel, at: 'slide' },
      ...row(7, (i): Part => ({ g: plate([[-0.032 + i * 0.0068, 0.037], [-0.0292 + i * 0.0068, 0.037], [-0.0262 + i * 0.0068, 0.067], [-0.029 + i * 0.0068, 0.067]], 0.0296, 0.0006), c: dark, at: 'slide' })),
      { g: box(0.004, 0.014, 0.036, [-0.0135, 0.062, 0.052]), c: '#0b0b0b', at: 'slide' }, { g: box(0.02, 0.004, 0.034, [0, 0.0705, 0.052], 0.001), c: trim, at: 'slide' },
      ...round(rod([[0.15, 0.0072], [0.17, 0.0072], [0.1703, 0.0052]]), trim, [0, 0.052, 0]), lid(0.0055, 0.17, 0.052, '#050505'),
      ...round(rod([[0.14, 0.0042], [0.1645, 0.0042]], 12), dark, [0, 0.0385, 0]),
      // 몸통, 방아쇠울, 손잡이
      { g: plate([[-0.046, 0.026], [-0.034, 0.034], [0.153, 0.034], [0.156, 0.018], [0.15, 0.012], [0.088, 0.01], [0.03, 0.004], [-0.022, 0.0], [-0.036, 0.012]], 0.0265, 0.003), c: dark },
      ...row(3, (i): Part => ({ g: box(0.0275, 0.0035, 0.006, [0, 0.0125, 0.108 + i * 0.0125], 0.0008), c: steel })),
      guard(0.02, 0.012, 0.062, 0.036, dark), trigger(0.042, 0.01, trim),
      { g: plate([[-0.032, 0.012], [0.024, 0.012], [0.02, -0.018], [0.006, -0.092], [-0.046, -0.094], [-0.046, -0.082], [-0.032, -0.03]], 0.0285, 0.007), c: dark },
      { g: plate([[-0.026, -0.004], [0.014, -0.004], [0.012, -0.022], [-0.0, -0.082], [-0.038, -0.083], [-0.026, -0.035]], 0.0335, 0.005), c: grip, soft: true, sway: wood ? WOOD : STIPPLE }, ...screw(-0.012, -0.048, 0.017, trim, 0.0032), ...groove(0.0138, 0.058, 0.0, 0.0028, 0.14, '#0b0c0d', { at: 'slide' }),
      { g: plate([[-0.036, -0.09], [0.0, -0.088], [0.0, -0.1], [-0.05, -0.102], [-0.05, -0.094]], 0.03, 0.003), c: dark, at: 'mag' }, { g: box(0.02, 0.08, 0.034, [0, -0.05, -0.014]), c: steel, at: 'mag' },
      { g: plate([[-0.05, 0.036], [-0.042, 0.034], [-0.04, 0.052], [-0.052, 0.058], [-0.056, 0.053]], 0.008, 0.0015), c: trim },
      { g: box(0.007, 0.006, 0.022, [-0.0145, 0.027, 0.012]), c: trim }, { g: box(0.005, 0.007, 0.034, [-0.0145, 0.03, 0.058]), c: steel },
      // 가늠자와 가늠쇠의 점 셋
      ...[-1, 1].map((s): Part => ({ g: box(0.007, 0.0085, 0.007, [s * 0.0068, 0.0745, -0.026], 0.0008), c: dark, at: 'slide' })), { g: box(0.004, 0.0085, 0.008, [0, 0.0745, 0.148], 0.0008), c: dark, at: 'slide' },
      ...([[-0.0068, -0.0298], [0.0068, -0.0298], [0, 0.1437]] as P2[]).map(([x, z]): Part => ({ g: new THREE.SphereGeometry(0.0014, 8, 6), c: '#d8ffb0', p: [x, 0.0758, z], soft: true, at: 'slide' })),
    ],
  }),
  knife: ({ steel, dark, grip, wood, trim }) => ({
    marks: { muzzle: [0, 0, 0.2], grip: [0, 0, 0], fore: [0, 0, 0], sight: 0, eject: [0, 0, 0], stroke: 0 },
    parts: [
      // 날: 등은 두껍고 배로 갈수록 얇게 갈았다
      { g: plate([[0.062, -0.015], [0.062, 0.013], [0.17, 0.0155], [0.205, 0.009], [0.236, -0.004], [0.216, -0.0125], [0.18, -0.0175]], 0.0052, 0.0021), c: new THREE.Color(steel).lerp(new THREE.Color('#dfe6ea'), 0.62) },
      { g: plate([[0.064, -0.0165], [0.18, -0.019], [0.214, -0.0142], [0.237, -0.0045], [0.215, -0.0095], [0.18, -0.013], [0.064, -0.0105]], 0.0022, 0.0009), c: '#f2f6f8' },
      { g: box(0.006, 0.0036, 0.09, [0, 0.005, 0.115], 0.0012), c: dark },
      ...row(6, (i): Part => ({ g: box(0.0056, 0.004, 0.0035, [0, 0.0145, 0.072 + i * 0.0085], 0.0008), c: dark })),
      { g: plate([[0.05, -0.034], [0.062, -0.036], [0.062, 0.026], [0.052, 0.03]], 0.017, 0.003), c: trim },
      { g: plate([[-0.062, -0.013], [-0.055, 0.015], [-0.01, 0.0175], [0.052, 0.0145], [0.052, -0.014], [0.02, -0.0185], [-0.008, -0.0145], [-0.036, -0.0195]], 0.024, 0.008, [], true), c: grip, soft: true, sway: wood ? WOOD : STIPPLE },
      ...row(5, (i): Part => ({ g: box(0.0252, 0.034, 0.003, [0, -0.001, -0.04 + i * 0.0185], 0.001), c: dark, soft: true })),
      { g: plate([[-0.076, -0.013], [-0.076, 0.012], [-0.058, 0.0165], [-0.058, -0.017]], 0.022, 0.004), c: trim },
    ],
  }),
};

export type Gun = { root: THREE.Group; slide: THREE.Group; mag: THREE.Group; marks: Marks };
// live: 1인칭에서는 노리쇠와 탄창이 따로 움직이고, 멀리서 볼 때는 한 덩어리로 그린다
export const gunModel = (kind: Kind, tier: number, live = false): Gun => {
  const plan = plans[kind](finishes[tier]), root = new THREE.Group(), slide = new THREE.Group(), mag = new THREE.Group();
  root.add(slide, mag);
  for (const [to, name] of [[root, undefined], [slide, 'slide'], [mag, 'mag']] as const) for (const soft of [false, true]) {
    const bits = plan.parts.filter((p) => !!p.soft === soft && (live && p.at !== 'stock' ? p.at === name : !name));
    if (bits.length) to.add(solid(join(bits.map((b) => ({ ...b, sway: b.sway ?? (soft ? ROUND : STEEL) }))), soft ? softMat : steelMat));
  }
  for (const { r, at, back } of plan.glass ?? []) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, seg(28, 10)), glassMat);
    m.position.set(...at);
    if (back) m.rotation.y = Math.PI;
    root.add(m);
  }
  if (plan.dot && live) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.0009, 12), dotMat);
    m.position.set(...plan.dot);
    m.rotation.y = Math.PI;
    root.add(m);
  }
  return { root, slide, mag, marks: plan.marks };
};
