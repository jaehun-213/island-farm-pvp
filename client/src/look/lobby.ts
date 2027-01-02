import * as THREE from 'three';
import { LITE, seg, std } from './lite';
import palette from '../../../data/palette.json';
import { bevel, bulbs, C, join, main, paint, rng, shared, solid, type Bit } from './common';
import { boatModel } from './props';

// 로비 섬 건물(상점·대장간·은행·스킨샵), 부두, 분수, PvP 섬 폐허. 앞면이 +z를 본다
const mast = paint({ side: THREE.DoubleSide }, 0.01); // 카메라 바로 앞에 오면 비워 화면을 가리지 않는다
const fire = std({ color: '#ffc04a', emissive: '#ff8a1a', emissiveIntensity: 2.4 });
// 불꽃: 늘 카메라를 보는 판에 일렁이며 타오르는 겉불과 속불을 그린다. 밑은 화로 속에 잠겨 잘린 끝이 보이지 않는다
const flameMat = new THREE.ShaderMaterial({
  uniforms: shared, transparent: true, depthWrite: false,
  vertexShader: `varying vec3 vU; void main(){ vec3 o = modelMatrix[3].xyz; vec2 to = normalize(cameraPosition.xz - o.xz); vU = vec3(position.x / 0.5, position.y / 1.3, fract(dot(o.xz, vec2(0.37, 0.71))) * 40.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(o + vec3(to.y * position.x, position.y, -to.x * position.x), 1.0); }`,
  fragmentShader: `varying vec3 vU; uniform float uTime;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
    float n(vec2 p){ vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y); }
    float tongue(float wide, float tall, float k){ // 1이면 불 한가운데, 0이면 밖
      float y = vU.y / tall; vec2 q = vec2(vU.x * 2.3 + vU.z + k, vU.y * 2.6 - uTime * (2.3 + k * 0.4));
      float w = n(q) * 0.62 + n(q * 2.3 + 5.0) * 0.38, x = abs(vU.x + (w - 0.5) * 1.1 * y + sin(uTime * 3.1 + vU.z + k) * 0.10 * y);
      return smoothstep(0.0, 0.3, wide * (0.55 + 0.45 * smoothstep(0.0, 0.3, y)) * pow(max(1.0 - y, 0.0), 0.75) - x + (w - 0.5) * 0.75 * smoothstep(0.1, 0.9, y)); }
    void main(){ float a = tongue(0.66, 1.0, 0.0), b = tongue(0.46, 0.68, 3.0), c = tongue(0.27, 0.42, 7.0), root = smoothstep(0.0, 0.10, vU.y);
      vec3 col = mix(mix(vec3(1.5, 0.20, 0.02), vec3(2.2, 0.62, 0.06), a), vec3(2.6, 1.35, 0.30), b); col = mix(col, vec3(2.8, 2.1, 0.95), c);
      float alpha = max(a * 0.85, b) * root; if (alpha < 0.01) discard;
      gl_FragColor = vec4(col, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const flameGeo = new THREE.PlaneGeometry(1, 1.3).translate(0, 0.65, 0);
const cyl = (a: number, b: number, h: number, s = 10) => new THREE.CylinderGeometry(a, b, h, seg(s));
const box = (x: number, y: number, z: number, r = 0.02) => LITE ? new THREE.BoxGeometry(x, y, z) : bevel(x, y, z, r);
const ball = (n = 12) => new THREE.SphereGeometry(1, seg(n), Math.max(4, Math.round(seg(n) * 0.7)));

// 나무 간판: 글자는 그림으로 그려 판에 붙인다
export const sign = (text: string, w: number, h: number, ink = '#fff3d6', wood = '#6b4428') => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, Math.round((512 * h) / w)];
  const g = c.getContext('2d')!;
  g.fillStyle = wood;
  g.fillRect(0, 0, c.width, c.height);
  const r = rng(text.length * 7);
  for (let i = 0; i < 14; i++) {
    g.strokeStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`;
    g.lineWidth = 2 + r() * 4;
    g.beginPath();
    const y = r() * c.height;
    g.moveTo(0, y);
    g.bezierCurveTo(c.width * 0.3, y + (r() - 0.5) * 10, c.width * 0.7, y + (r() - 0.5) * 10, c.width, y);
    g.stroke();
  }
  g.font = `800 ${Math.round(c.height * 0.56)}px "Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.fillText(text, c.width / 2 + 3, c.height / 2 + 5, c.width * 0.9);
  g.fillStyle = ink;
  g.fillText(text, c.width / 2, c.height / 2 + 2, c.width * 0.9);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const o = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, roughness: 0.85 }));
  face.position.z = 0.031;
  const back = solid(join([{ g: box(w + 0.08, h + 0.08, 0.06), c: '#4a2e1a' }]), main);
  o.add(back, face);
  return o;
};

// 널빤지 틈으로 하늘이 새어 멀리서 반짝이지 않게 속에 어두운 판을 댄다
const behind = '#3a2417';
const planks = (bits: Bit[], r: () => number, W: number, H: number, z: number, y0: number, skip?: (x: number) => boolean, dark = false) => {
  if (!skip) bits.push({ g: new THREE.BoxGeometry(W - 0.02, H - 0.02, 0.03), c: behind, p: [0, y0 + H / 2, z] });
  const N = Math.round(W / 0.16);
  for (let i = 0; i < N; i++) {
    const x = -W / 2 + (i + 0.5) * (W / N);
    if (skip?.(x)) continue;
    bits.push({ g: box(W / N - 0.012, H, 0.07), c: C(dark ? '#8a5a34' : '#b07a48').lerp(C('#6a4226'), r()), p: [x, y0 + H / 2, z] });
  }
};
const sideWalls = (bits: Bit[], r: () => number, W: number, D: number, H: number, y0: number) => {
  for (const s of [-1, 1]) bits.push({ g: new THREE.BoxGeometry(0.03, H - 0.02, D - 0.02), c: behind, p: [s * W / 2, y0 + H / 2, 0] });
  for (const s of [-1, 1]) for (let i = 0, N = Math.round(D / 0.16); i < N; i++) bits.push({ g: box(0.07, H, D / N - 0.012), c: C('#a8723f').lerp(C('#6a4226'), r()), p: [s * W / 2, y0 + H / 2, -D / 2 + (i + 0.5) * (D / N)] });
};
const crates = (bits: Bit[], r: () => number, x: number, y: number, z: number, fill: string) => {
  bits.push({ g: box(0.5, 0.32, 0.4), c: C('#c89a62').lerp(C('#9c7040'), r()), p: [x, y + 0.16, z] });
  for (let i = 0; i < 9; i++) bits.push({ g: ball(8), c: C(fill).multiplyScalar(0.85 + r() * 0.3), s: 0.075, p: [x - 0.15 + (i % 3) * 0.15, y + 0.34 + r() * 0.03, z - 0.1 + Math.floor(i / 3) * 0.1] });
};
const barrel = (bits: Bit[], x: number, z: number, y = 0) => {
  bits.push({ g: new THREE.LatheGeometry([[0, 0], [0.24, 0], [0.29, 0.3], [0.24, 0.62], [0, 0.62]].map(([a, b]) => new THREE.Vector2(a, b)), seg(14)), c: '#9a6a3c', p: [x, y, z] });
  for (const h of [0.12, 0.5]) bits.push({ g: new THREE.TorusGeometry(0.265, 0.014, 5, seg(18)).rotateX(Math.PI / 2), c: '#4a4038', of: 'iron', p: [x, y + h, z] }); // 쇠테
};
// 비탈진 지붕 널판(줄마다 엇갈려 겹친다)
const shingles = (bits: Bit[], r: () => number, W: number, from: [number, number], to: [number, number], rows: number, colors: [string, string]) => {
  const [z0, y0] = from, [z1, y1] = to;
  const ang = Math.atan2(y1 - y0, z1 - z0);
  bits.push({ g: new THREE.BoxGeometry(W - 0.04, 0.02, Math.hypot(z1 - z0, y1 - y0)), c: behind, p: [0, (y0 + y1) / 2 - 0.05, (z0 + z1) / 2], r: [-ang, 0, 0] });
  for (let k = 0; k < rows; k++) {
    const t = (k + 0.5) / rows, len = Math.hypot(z1 - z0, y1 - y0) / rows * 1.25;
    const N = Math.round(W / 0.32);
    for (let i = 0; i < N; i++) {
      const x = -W / 2 + (i + 0.5 + (k % 2) * 0.5) * (W / N);
      if (x > W / 2) continue;
      bits.push({ g: box(W / N - 0.02, 0.04, len), c: C(colors[0]).lerp(C(colors[1]), r()), p: [x, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t], r: [-ang + 0.04, 0, (r() - 0.5) * 0.04] });
    }
  }
};

export type Building = 'shop' | 'smith' | 'bank' | 'skin';
// 건물 하나: { model, smoke: 굴뚝 연기 자리(대장간) }
export const buildingModel = (id: Building, label: string) => {
  const g = new THREE.Group();
  const bits: Bit[] = [];
  const r = rng(id.length * 31);
  let smoke: THREE.Vector3 | null = null;
  const glows: THREE.Object3D[] = [];
  const addSign = (text: string, w: number, h: number, x: number, y: number, z: number, ink?: string, wood?: string) => {
    const s = sign(text, w, h, ink, wood);
    s.position.set(x, y, z);
    g.add(s);
    return s;
  };
  if (id === 'shop') {
    const [W, D, H] = [5.0, 3.8, 2.5];
    bits.push({ g: box(W + 0.3, 0.25, D + 0.3), c: '#8a6038', p: [0, 0.125, 0] });
    planks(bits, r, W, H, -D / 2, 0.25);
    sideWalls(bits, r, W, D, H, 0.25);
    for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) bits.push({ g: cyl(0.09, 0.1, z > 0 ? 2.75 : 3.5), c: '#5f3c22', p: [x, z > 0 ? 1.37 : 1.75, z] });
    // 앞 계산대와 작물 상자
    bits.push({ g: box(W - 0.6, 0.95, 0.55), c: '#9a6a3c', p: [0, 0.72, D / 2 - 0.45] }, { g: box(W - 0.4, 0.07, 0.75), c: '#c4935c', p: [0, 1.22, D / 2 - 0.45] });
    [['#f5c84c', -1.6], [palette.orange, -0.6], ['#e8803a', 0.4], ['#d8402f', 1.4]].forEach(([c, x]) => crates(bits, r, +x, 1.25, D / 2 - 0.45, c as string));
    // 줄무늬 차양 지붕: 뒤가 높고 앞으로 내려온다
    const S = 14;
    for (let i = 0; i < S; i++) {
      const c = i % 2 ? '#fff4e0' : palette.shirt, w = (W + 0.8) / S, x = -(W + 0.8) / 2 + w * (i + 0.5);
      for (let k = 0; k < 8; k++) {
        const t = (k + 0.5) / 8;
        bits.push({ g: new THREE.BoxGeometry(w, 0.04, (D + 1.2) / 8 * 1.05), c, of: 'cloth', p: [x, 3.55 - 0.95 * t - 0.12 * Math.sin(t * Math.PI), -D / 2 - 0.2 + (D + 1.2) * t], r: [0.25, 0, 0] });
      }
      bits.push({ g: cyl(w / 2, w / 2, 0.03, 12), c, p: [x, 2.42, D / 2 + 0.98], r: [Math.PI / 2, 0, 0], sway: 0.01 });
    }
    barrel(bits, -W / 2 - 0.5, D / 2 - 0.3); barrel(bits, -W / 2 - 0.45, D / 2 - 1.0);
    bits.push({ g: ball(14), c: '#cdb184', of: 'cloth', s: [0.26, 0.32, 0.22], p: [W / 2 + 0.45, 0.3, D / 2 - 0.3] }, { g: ball(14), c: '#c4a676', of: 'cloth', s: [0.22, 0.28, 0.2], p: [W / 2 + 0.5, 0.26, D / 2 - 0.85] });
    addSign(label, 1.6, 0.5, 0, 1.94, D / 2 + 0.12);
    for (const x of [-0.65, 0.65]) bits.push({ g: cyl(0.012, 0.012, 0.56, 5), c: '#d8c39a', of: 'cloth', p: [x, 2.45, D / 2 + 0.12] }); // 간판을 차양에 매단 줄
  } else if (id === 'smith') {
    const [W, D] = [5.0, 3.8];
    bits.push({ g: box(W + 0.3, 0.2, D + 0.3), c: '#6e6660', of: 'stone', p: [0, 0.1, 0] });
    // 돌 아랫벽: 크기가 다른 돌을 엇갈려 쌓는다
    const stones = (x0: number, z0: number, len: number, alongX: boolean, rows: number) => {
      for (let k = 0; k < rows; k++) for (let u = -len / 2 + (k % 2) * 0.22; u < len / 2 - 0.1; u += 0.44) {
        const w = Math.min(0.42, len / 2 - u), p: [number, number, number] = alongX ? [x0 + u + w / 2, 0.32 + k * 0.24, z0] : [x0, 0.32 + k * 0.24, z0 + u + w / 2];
        bits.push({ g: box(alongX ? w - 0.03 : 0.3, 0.22, alongX ? 0.3 : w - 0.03, 0.05), c: C('#8f8880').lerp(C('#5a5550'), r()), of: 'stone', p });
      }
    };
    stones(0, -D / 2, W, true, 4); stones(-W / 2, 0, D, false, 4); stones(W / 2, 0, D, false, 4);
    planks(bits, r, W, 1.58, -D / 2, 1.12, undefined, true);
    sideWalls(bits, r, W, D, 1.58, 1.12);
    // 돌 사이로 안쪽이 비치지 않게 속을 채우고, 지붕 밑 세모난 틈은 널판으로 막는다
    bits.push({ g: box(W, 0.94, 0.2), c: '#4a4642', of: 'stone', p: [0, 0.66, -D / 2] });
    for (const s of [-1, 1]) {
      bits.push({ g: box(0.2, 0.94, D), c: '#4a4642', of: 'stone', p: [s * W / 2, 0.66, 0] });
      for (let i = 0, N = Math.round(D / 0.16); i < N; i++) {
        const z = -D / 2 + (i + 0.5) * (D / N), high = 1.17 - 1.25 * Math.abs(z) / (D / 2 + 0.5);
        if (high > 0.04) bits.push({ g: box(0.07, high, D / N - 0.012), c: C('#8a5a34').lerp(C('#5a3822'), r()), p: [s * W / 2, 2.66 + high / 2, z] });
      }
    }
    for (const x of [-W / 2, 0, W / 2]) bits.push({ g: box(0.16, 1.6, 0.16), c: '#3e2a1c', p: [x, 1.95, D / 2] }, { g: box(0.16, 2.7, 0.16), c: '#3e2a1c', p: [x, 1.4, -D / 2] });
    bits.push({ g: box(W + 0.2, 0.16, 0.18), c: '#3e2a1c', p: [0, 2.72, D / 2] });
    // 박공지붕(용마루가 좌우로)
    shingles(bits, r, W + 0.9, [D / 2 + 0.5, 2.6], [0, 3.85], 7, ['#5a3a28', '#2f2018']);
    shingles(bits, r, W + 0.9, [-D / 2 - 0.5, 2.6], [0, 3.85], 7, ['#5a3a28', '#2f2018']);
    bits.push({ g: box(W + 1.0, 0.14, 0.2), c: '#2a1c14', p: [0, 3.9, 0] });
    // 굴뚝
    for (let k = 0; k < 12; k++) bits.push({ g: box(0.62, 0.22, 0.62, 0.05), c: C('#8a8078').lerp(C('#4f4a46'), r()), of: 'stone', p: [-W / 2 + 0.7, 2.5 + k * 0.23, -D / 2 + 0.6], r: [0, (r() - 0.5) * 0.08, 0] });
    smoke = new THREE.Vector3(-W / 2 + 0.7, 5.3, -D / 2 + 0.6);
    // 화덕(빛나는 숯)과 모루
    for (let k = 0; k < 3; k++) bits.push({ g: box(1.3 - k * 0.1, 0.25, 1.0 - k * 0.1, 0.05), c: C('#6f6760').lerp(C('#4a4440'), r()), of: 'stone', p: [-1.4, 0.32 + k * 0.25, -0.6] });
    const coal = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.55), fire);
    coal.position.set(-1.4, 0.97, -0.6);
    glows.push(coal);
    bits.push({ g: cyl(0.32, 0.38, 0.82, 12), c: '#6a4a30', p: [1.4, 0.39, D / 2 + 0.7] });
    bits.push({ g: box(0.7, 0.16, 0.26, 0.03), c: '#3a3a40', of: 'iron', p: [1.4, 0.88, D / 2 + 0.7] }, { g: new THREE.ConeGeometry(0.13, 0.35, seg(8)).rotateZ(Math.PI / 2), c: '#3a3a40', of: 'iron', p: [1.85, 0.9, D / 2 + 0.7] }, { g: box(0.36, 0.2, 0.2), c: '#2e2e34', of: 'iron', p: [1.4, 0.72, D / 2 + 0.7] });
    // 벽에 건 검 두 자루
    for (const x of [0.8, 1.3]) bits.push({ g: box(0.06, 0.9, 0.02, 0.01), c: '#c9d2da', of: 'iron', p: [x, 2.0, -D / 2 + 0.05] }, { g: box(0.3, 0.05, 0.05, 0.01), c: '#6a4a2a', p: [x, 1.55, -D / 2 + 0.06] });
    barrel(bits, W / 2 + 0.5, D / 2 - 0.4);
    addSign(label, 1.6, 0.5, 0.9, 2.35, D / 2 + 0.12);
  } else if (id === 'bank') {
    const [W, D] = [4.8, 3.6];
    for (let k = 0; k < 3; k++) bits.push({ g: box(W + 0.9 - k * 0.2, 0.16, 4.76 - k * 0.16, 0.03), c: C('#d8cbb4').lerp(C('#bfae92'), k * 0.3), of: 'stone', p: [0, 0.08 + k * 0.16, 0.28 - k * 0.02] });
    // 돌벽: 큰 돌을 줄줄이
    for (let k = 0; k < 9; k++) for (const [len, z, x, alongX] of [[W, -D / 2, 0, true], [D, 0, -W / 2, false], [D, 0, W / 2, false], [W, D / 2, 0, true]] as const) {
      for (let u = -len / 2 + (k % 2) * 0.3; u < len / 2 - 0.05; u += 0.6) {
        const w = Math.min(0.58, len / 2 - u);
        if (alongX && z > 0 && Math.abs(u + w / 2) < 0.75 && k < 7) continue; // 문
        bits.push({ g: box(alongX ? w - 0.03 : 0.32, 0.3, alongX ? 0.32 : w - 0.03, 0.04), c: C('#e6d8be').lerp(C('#c3b294'), r()), of: 'stone', p: alongX ? [x + u + w / 2, 0.62 + k * 0.31, z] : [x, 0.62 + k * 0.31, z + u + w / 2] });
      }
    }
    // 돌 사이를 메운 속벽. 옆벽에는 창살을 낸 창과 꽃 상자(내 섬에서 오면 이 벽이 먼저 보인다)
    for (const s of [-1, 1]) {
      bits.push({ g: box(0.2, 2.8, D), c: '#a8977a', of: 'stone', p: [s * W / 2, 1.88, 0] }, { g: box((W - 1.5) / 2, 2.8, 0.2), c: '#a8977a', of: 'stone', p: [s * (W + 1.5) / 4, 1.88, D / 2] });
      for (const z of [-1, 1]) {
        bits.push({ g: box(0.14, 1.12, 0.86), c: '#efe4cf', of: 'stone', p: [s * (W / 2 + 0.14), 1.95, z * 0.82] }, { g: box(0.14, 0.94, 0.66), c: '#2b5560', of: 'gloss', p: [s * (W / 2 + 0.16), 1.95, z * 0.82] });
        for (const k of [-1, 0, 1]) bits.push({ g: cyl(0.018, 0.018, 0.96, 6), c: '#3a3430', of: 'iron', p: [s * (W / 2 + 0.25), 1.95, z * 0.82 + k * 0.17] });
        bits.push({ g: box(0.24, 0.16, 0.9), c: '#8a5a33', p: [s * (W / 2 + 0.27), 1.33, z * 0.82] });
        for (let i = 0; i < 9; i++) bits.push({ g: ball(7), c: ['#ff7f6e', '#ffd76a', '#4f8f38'][i % 3], s: 0.075, p: [s * (W / 2 + 0.25 + r() * 0.06), 1.45 + r() * 0.06, z * 0.82 - 0.36 + i * 0.09] });
      }
    }
    bits.push({ g: box(W, 2.8, 0.2), c: '#a8977a', of: 'stone', p: [0, 1.88, -D / 2] }, { g: box(1.5, 0.6, 0.2), c: '#a8977a', of: 'stone', p: [0, 2.98, D / 2] });
    bits.push({ g: box(1.4, 2.1, 0.08), c: '#2d6b6d', p: [0, 1.53, D / 2 - 0.05] }, { g: ball(8), c: palette.wheat, of: 'iron', s: 0.05, p: [-0.12, 1.45, D / 2 + 0.02] }, { g: ball(8), c: palette.wheat, of: 'iron', s: 0.05, p: [0.12, 1.45, D / 2 + 0.02] });
    // 앞 기둥 넷과 세모 지붕
    for (const x of [-1.9, -1.0, 1.0, 1.9]) {
      bits.push({ g: cyl(0.17, 0.2, 2.7, 16), c: (_x, y) => C('#f4ecdc').multiplyScalar(0.95 + 0.05 * Math.sin(y * 20)), of: 'stone', p: [x, 1.83, D / 2 + 0.4] });
      bits.push({ g: box(0.5, 0.14, 0.5), c: '#e6dac4', of: 'stone', p: [x, 3.24, D / 2 + 0.4] }, { g: box(0.48, 0.12, 0.48), c: '#e6dac4', of: 'stone', p: [x, 0.55, D / 2 + 0.4] });
    }
    bits.push({ g: box(W + 0.8, 0.3, D + 1.9), c: '#e9dfca', of: 'stone', p: [0, 3.46, 0.4] });
    // 앞에서 보면 세모인 지붕(앞뒤로 길게)
    const tri = new THREE.Shape([new THREE.Vector2(-(W + 1.0) / 2, 0), new THREE.Vector2((W + 1.0) / 2, 0), new THREE.Vector2(0, 1.05)]);
    const roof = new THREE.ExtrudeGeometry(tri, { depth: D + 2.1, bevelEnabled: false }).translate(0, 0, -(D + 2.1) / 2);
    bits.push({ g: roof, flat: true, c: (_x, _y, z) => C(z > (D + 2.1) / 2 - 0.02 ? '#e9dfca' : '#3f8f8a'), p: [0, 3.61, 0.4] });
    bits.push({ g: new THREE.CylinderGeometry(0.42, 0.42, 0.08, seg(28)).rotateX(Math.PI / 2), c: '#f2c14e', of: 'gloss', p: [0, 3.95, D / 2 + 1.47] }, { g: new THREE.CylinderGeometry(0.3, 0.3, 0.1, seg(28)).rotateX(Math.PI / 2), c: '#d9a536', of: 'gloss', p: [0, 3.95, D / 2 + 1.49] });
    for (const x of [-2.8, 2.8]) bits.push({ g: new THREE.LatheGeometry([[0, 0], [0.28, 0], [0.34, 0.25], [0.3, 0.55], [0.36, 0.6], [0, 0.6]].map(([a, b]) => new THREE.Vector2(a, b)), seg(16)), c: '#b4553e', of: 'gloss', p: [x, 0, D / 2 + 1.1] });
    addSign(label, 1.5, 0.45, 0, 2.95, D / 2 + 0.2, '#3a2a1e', '#f2c14e');
  } else {
    // 스킨샵: 줄무늬 천막
    const R = 2.0;
    bits.push({ g: cyl(R + 0.25, R + 0.3, 0.22, 6), c: '#8a6038', p: [0, 0.11, 0] });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; bits.push({ g: cyl(0.07, 0.08, 2.3), c: '#5f3c22', p: [Math.cos(a) * R, 1.27, Math.sin(a) * R] }); }
    const wallG = new THREE.CylinderGeometry(R - 0.05, R - 0.05, 2.0, 32, 1, true, Math.PI * 11 / 18, Math.PI * 16 / 9);
    bits.push({ g: wallG, flat: true, of: 'cloth', c: (x, _y, z) => C(Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 9)) % 2 ? '#f6e6c8' : '#8a4fc0'), p: [0, 1.22, 0] });
    const roofG = new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return new THREE.Vector2((R + 0.45) * (1 - t) ** 1.25, 2.3 + 1.7 * t - 0.25 * Math.sin(t * Math.PI)); }), 36);
    bits.push({ g: roofG, flat: true, of: 'cloth', c: (x, _y, z) => C(Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 9)) % 2 ? '#ffd76a' : '#8a4fc0'), p: [0, 0, 0] });
    bits.push({ g: cyl(0.025, 0.025, 0.8), c: '#5f3c22', p: [0, 4.3, 0] });
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; bits.push({ g: new THREE.ConeGeometry(0.16, 0.3, 3).rotateX(Math.PI), c: i % 2 ? '#ffd76a' : '#8a4fc0', p: [Math.cos(a) * (R + 0.42), 2.2, Math.sin(a) * (R + 0.42)], r: [0, -a, 0], sway: 0.01 }); }
    // 여러 색 스카프를 줄에 걸어 둔다(스카프 색 = 플레이어 색)
    ['#f0614c', '#4f8fe0', '#f2b52c', '#4fbf6a', '#a46be0', '#ff8fb0'].forEach((c, i) => bits.push({ g: new THREE.PlaneGeometry(0.16, 0.6, 1, 4).translate(0, -0.3, 0), c, p: [-0.9 + i * 0.36, 2.1, R + 0.05], r: [0.08, 0, (r() - 0.5) * 0.2], sway: (_x, y) => 0.04 * Math.max(0, 2.1 - y) }));
    bits.push({ g: cyl(0.014, 0.014, 2.1, 6), c: '#d8c39a', of: 'cloth', p: [0, 2.1, R + 0.05], r: [0, 0, Math.PI / 2] }); // 스카프를 건 줄과 기둥에 이은 막대
    for (const s of [-1, 1]) bits.push({ g: cyl(0.02, 0.02, 0.36, 6), c: '#5f3c22', p: [s * 1.02, 2.1, R - 0.12], r: [Math.PI / 2, 0, 0] });
    addSign(label, 1.4, 0.42, 0, 2.65, R + 0.15, '#fff3d6', '#5a2f7a');
  }
  g.add(solid(join(bits), main));
  for (const o of glows) g.add(o);
  // 등불 하나씩
  const hung = { shop: 2.69, smith: 2.76, bank: 3.31, skin: 2.42 }[id]; // 처마에 매단 등불
  const [lx, lz] = id === 'skin' ? [1.4, 1.6] : [2.2, 2.1];
  g.add(solid(join([{ g: cyl(0.012, 0.012, hung - 2.29, 5), c: '#3a3430', of: 'iron', p: [lx, (hung + 2.29) / 2, lz] }, ...lantern(lx, 2.1, lz)]), main));
  const light = new THREE.Mesh(ball(20), id === 'smith' ? bulbs.small : bulbs.hung);
  light.scale.set(0.085, 0.1, 0.085);
  light.position.set(lx, 2.1, lz);
  g.add(light);
  return { model: g, smoke };
};

// 등불: 쇠 갓과 밑받침, 살대 넷에 든 유리알
const lantern = (x: number, y: number, z: number): Bit[] => [
  { g: new THREE.LatheGeometry([[0, 0.205], [0.018, 0.2], [0.03, 0.165], [0.085, 0.12], [0.1, 0.1], [0.075, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)).reverse(), seg(18)), c: '#3a2c24', of: 'iron', p: [x, y, z] },
  { g: cyl(0.06, 0.075, 0.03, 18), c: '#3a2c24', of: 'iron', p: [x, y - 0.115, z] },
  ...[0, 1, 2, 3].map((i): Bit => ({ g: new THREE.TorusGeometry(0.105, 0.006, 5, seg(14), 2.1).rotateZ(-1.05).scale(0.93, 1.06, 1).rotateY(i * 1.571 + 0.5), c: '#3a2c24', of: 'iron', p: [x, y, z] })),
];

// 부두: 바다 쪽(+z)으로 뻗은 널빤지 길, 끝에는 등불과 깃발, 옆에는 매어 둔 배
export const dockModel = (len: number, wide: number, flag: string, label: string) => {
  const g = new THREE.Group();
  const r = rng(Math.round(len * 10) + flag.length);
  const bits: Bit[] = [];
  for (let z = 0.15; z < len; z += 0.24) bits.push({ g: box(wide, 0.06, 0.21, 0.01), c: C('#b98a5a').lerp(C('#7a5232'), r()), p: [(r() - 0.5) * 0.04, 0.16, z], r: [0, (r() - 0.5) * 0.03, 0] });
  for (const x of [-wide / 2 + 0.12, wide / 2 - 0.12]) bits.push({ g: box(0.12, 0.12, len, 0.01), c: '#5f3c22', p: [x, 0.08, len / 2] });
  for (let z = 1.2; z < len + 0.1; z += 1.6) for (const s of [-1, 1]) bits.push({ g: cyl(0.08, 0.09, 2.6, 8), c: '#5a3a22', p: [s * (wide / 2 + 0.02), -0.9, z] }, { g: cyl(0.085, 0.085, 0.06, 8), c: '#d8c8a0', p: [s * (wide / 2 + 0.02), -0.25, z] });
  // 밧줄 난간. 배를 매어 둔 쪽(+x)은 타고 내리게 틔워 둔다
  for (const s of [-1, 1]) for (let z = 1.2, end = len - (s > 0 ? 3 : 1.5); z < end; z += 1.6) {
    for (const at of z + 1.6 < end ? [z] : [z, z + 1.6]) bits.push({ g: cyl(0.05, 0.05, 0.8, 8), c: '#5a3a22', p: [s * (wide / 2 + 0.02), 0.55, at] });
    const rope = new THREE.TorusGeometry(0.8, 0.018, 5, 12, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI).scale(1, 0.22, 1);
    bits.push({ g: rope, c: '#d8c39a', of: 'cloth', p: [s * (wide / 2 + 0.02), 0.94, z + 0.8] });
  }
  // 끝 등불 기둥
  bits.push({ g: cyl(0.06, 0.07, 1.9, 8), c: '#4a3222', p: [wide / 2 - 0.15, 1.1, len - 0.2] }, { g: box(0.32, 0.04, 0.04), c: '#4a3222', p: [wide / 2 - 0.3, 2.08, len - 0.2] }, ...lantern(wide / 2 - 0.42, 1.86, len - 0.2));
  // 깃대와 깃발(목적지 색). 깃발은 카메라 높이(2.75)보다 훨씬 위라 화면을 가리지 않는다
  const fy = 3.9, flagBits: Bit[] = [{ g: cyl(0.035, 0.045, fy + 0.9, 8), c: '#e8dcc0', p: [-wide / 2 - 0.2, fy / 2 - 0.15, 0.4] }]; // 밑동은 모래 속까지 박는다
  // 끝이 갈라진 뱃사람 깃발: 바람에 물결치고, 가운데에 흰 줄
  const flagG = new THREE.PlaneGeometry(0.8, 0.42, 12, 9).translate(0.4, 0, 0);
  const fp = flagG.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const t = fp.getX(i) / 0.8, y = fp.getY(i) / 0.21;
    fp.setXYZ(i, t * (0.8 - 0.24 * (1 - Math.abs(y)) * t), fp.getY(i) * (1 - 0.25 * t) - 0.05 * t * t, Math.sin(t * 7) * 0.06 * t);
  }
  flagG.computeVertexNormals();
  const rows = Array.from(flagG.index!.array);
  for (const white of [true, false]) flagBits.push({ g: flagG.clone().setIndex(rows.filter((_, i) => (Math.floor(Math.floor(i / 72) / 3) === 1) === white)), c: white ? '#fff3dc' : flag, p: [-wide / 2 - 0.2, fy, 0.4], r: [0, Math.PI / 2, 0], sway: (x, _y, z) => 0.05 * Math.min(1, Math.hypot(x + wide / 2 + 0.2, z - 0.4) * 1.5) });
  g.add(solid(join(bits), main), solid(join(flagBits), mast));
  const light = new THREE.Mesh(ball(20), bulbs.small);
  light.scale.set(0.085, 0.1, 0.085);
  light.position.set(wide / 2 - 0.42, 1.86, len - 0.2);
  g.add(light);
  const s = sign(label, 1.1, 0.36);
  s.name = 'sign';
  // 섬 쪽에서도, 배에서 내릴 때도 읽힌다. 내린 사람 앞을 가리지 않게 길 옆으로 비켜 세운다
  const back = s.children[1].clone();
  back.position.z = -0.031;
  back.rotation.y = Math.PI;
  s.add(back);
  s.position.set(wide / 2 + 0.95, 0.85, 0.3);
  s.rotation.y = Math.PI;
  const post = solid(join([{ g: cyl(0.05, 0.05, 1.0, 6), c: '#5f3c22', p: [0, -0.62, 0] }]), main);
  s.add(post);
  g.add(s);
  const boat = boatModel();
  boat.position.set(wide / 2 + 0.75, -0.24, len - 1.6);
  boat.rotation.y = Math.PI / 2 + 0.06;
  g.add(boat);
  return { model: g, boat };
};

// 분수: 돌 물받이와 가운데 그릇
export const fountainModel = (R: number) => {
  const g = new THREE.Group();
  const r = rng(5);
  const bits: Bit[] = [];
  // 둥근 물받이 테두리: 돌 이음 자국을 색으로 넣는다
  const rim = new THREE.LatheGeometry([[R, 0], [R + 0.02, 0.45], [R - 0.04, 0.52], [R - 0.36, 0.52], [R - 0.42, 0.42], [R - 0.42, 0]].map(([a, b]) => new THREE.Vector2(a, b)), seg(48));
  const tone = Array.from({ length: 14 }, () => C('#efe4cf').lerp(C('#b9a98c'), r()));
  bits.push({ g: rim, of: 'stone', c: (x, _y, z) => { const a = (Math.atan2(z, x) / (Math.PI * 2) + 0.5) * 14; return a % 1 < 0.04 ? C('#8a7c64') : tone[Math.floor(a) % 14]; } });
  bits.push({ g: cyl(R - 0.3, R - 0.3, 0.1, 24), c: '#9a8c74', of: 'stone', p: [0, 0.05, 0] });
  bits.push({ g: new THREE.LatheGeometry([[0, 0], [0.32, 0], [0.22, 0.4], [0.18, 1.1], [0.62, 1.35], [0.66, 1.45], [0, 1.4]].map(([a, b]) => new THREE.Vector2(a, b)), seg(20)), c: '#e3d6bd', of: 'stone', p: [0, 0, 0] });
  bits.push({ g: ball(14), c: palette.wheat, of: 'iron', s: 0.14, p: [0, 1.6, 0] });
  g.add(solid(join(bits), main));
  const water = new THREE.Mesh(new THREE.CircleGeometry(R - 0.35, seg(28)).rotateX(-Math.PI / 2), std({ color: '#3fb6c0', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.85 }));
  water.position.y = 0.4;
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.58, seg(20)).rotateX(-Math.PI / 2), water.material);
  top.position.y = 1.42;
  g.add(water, top);
  return g;
};

// 등불 기둥, 나무 의자
export const lampPost = () => {
  const g = new THREE.Group();
  g.add(solid(join([
    { g: cyl(0.05, 0.07, 2.2, 8), c: '#3e2a1c', of: 'iron', p: [0, 1.1, 0] }, { g: box(0.4, 0.05, 0.05), c: '#3e2a1c', of: 'iron', p: [0.15, 2.15, 0] },
    ...lantern(0.3, 1.94, 0),
  ]), main));
  const l = new THREE.Mesh(ball(20), bulbs.post);
  l.scale.set(0.085, 0.1, 0.085);
  l.position.set(0.3, 1.94, 0);
  g.add(l);
  return g;
};
export const benchModel = () => solid(join([
  ...[0, 1, 2].map((i): Bit => ({ g: box(1.4, 0.05, 0.12), c: '#a8784a', p: [0, 0.45, -0.14 + i * 0.14] })),
  ...[0, 1].map((i): Bit => ({ g: box(1.4, 0.1, 0.04), c: '#9a6a3c', p: [0, 0.68 + i * 0.16, -0.26], r: [-0.15, 0, 0] })),
  ...[-0.6, 0.6].flatMap((x): Bit[] => [{ g: box(0.08, 0.45, 0.46), c: '#4a4038', of: 'iron', p: [x, 0.23, 0] }, { g: box(0.07, 0.56, 0.05), c: '#4a4038', of: 'iron', p: [x, 0.64, -0.235] }]), // 다리와 등받이를 받치는 기둥
]), main);

// PvP 섬 폐허: 무너진 돌벽(위가 들쭉날쭉), 기둥, 화로, 마른 나무
const stoneMat = paint({ roughness: 0.92 });
(stoneMat.defines ??= {}).PLAIN = ''; // 돌마다 빛나는 테두리가 서면 벽 앞의 사람이 묻힌다
export const wallModel = (w: number, d: number, seed: number, moss: number) => {
  const r = rng(seed);
  const bits: Bit[] = [];
  const alongX = w > d, len = Math.max(w, d) * 2, T = Math.min(w, d) * 2;
  // 큰 돌을 엇갈려 쌓고, 위쪽은 무너진 듯 들쭉날쭉. 돌마다 크기·색·각도가 조금씩 다르다
  const peak = 1.6 + r() * 0.9, dip = r() * 6;
  for (let k = 0; k < 6; k++) for (let u = -len / 2 + (k % 2) * 0.3; u < len / 2 - 0.08;) {
    const bw = Math.min(0.45 + r() * 0.4, len / 2 - u), y = 0.2 + k * 0.38;
    const top = Math.max(1.75, peak * (0.55 + 0.45 * Math.abs(Math.sin(u * 0.7 + dip))) + 0.2); // 총알을 막는 벽이므로 너머로 머리가 보이지 않게 쌓는다
    if (y < top) {
      const c = C('#ab9a7c').lerp(C('#857762'), r() * 0.85).lerp(C('#56703a'), Math.max(0, 1 - y / 1.2) * moss * r());
      const sx = bw - 0.04, sz = T * (0.88 + r() * 0.2);
      bits.push({ g: box(alongX ? sx : sz, 0.36 + r() * 0.04, alongX ? sz : sx, 0.07), c, p: alongX ? [u + bw / 2, y, (r() - 0.5) * 0.06] : [(r() - 0.5) * 0.06, y, u + bw / 2], r: [(r() - 0.5) * 0.05, (r() - 0.5) * 0.08, (r() - 0.5) * 0.06] });
    }
    u += bw;
  }
  // 발치에 떨어진 돌 조각과 이끼 덩이
  for (let i = 0; i < 5; i++) {
    const [a, b] = [(r() - 0.5) * len, (r() < 0.5 ? -1 : 1) * (T / 2 + 0.25 + r() * 0.5)];
    bits.push({ g: box(0.3 + r() * 0.25, 0.22, 0.28 + r() * 0.2, 0.07), c: C('#b09c7a').lerp(C('#6d604f'), r()), p: alongX ? [a, 0.1, b] : [b, 0.1, a], r: [r() * 0.6, r() * 3, r() * 0.6] });
  }
  return solid(join(bits), stoneMat);
};
export const pillarModel = (seed: number) => {
  const r = rng(seed);
  const bits: Bit[] = [{ g: box(1.0, 0.3, 1.0, 0.05), c: '#a79c88', of: 'stone', p: [0, 0.15, 0] }];
  const drums = 4 + Math.floor(r() * 4);
  // 세로 홈이 파인 기둥 토막
  const drum = new THREE.CylinderGeometry(0.4, 0.42, 0.5, seg(24), 1);
  const dp = drum.attributes.position;
  for (let i = 0; i < dp.count; i++) { const a = Math.atan2(dp.getZ(i), dp.getX(i)), k = 1 - 0.05 * Math.max(0, Math.cos(a * 12)); dp.setX(i, dp.getX(i) * k); dp.setZ(i, dp.getZ(i) * k); }
  drum.computeVertexNormals();
  for (let k = 0; k < drums; k++) bits.push({ g: drum, c: C('#d2c3a4').lerp(C('#8f8370'), r()), p: [(r() - 0.5) * 0.04, 0.55 + k * 0.5, 0], r: [0, r() * 3, (r() - 0.5) * 0.05] });
  if (drums > 6) bits.push({ g: box(1.0, 0.25, 1.0, 0.04), c: '#b4a990', of: 'stone', p: [0, 0.42 + drums * 0.5, 0] });
  return solid(join(bits), stoneMat);
};
export const brazierModel = () => {
  const g = new THREE.Group();
  g.add(solid(join([
    ...[0, 1, 2].map((i): Bit => ({ g: cyl(0.03, 0.03, 1.0, 6), c: '#2e2a28', of: 'iron', p: [Math.cos(i * 2.1) * 0.22, 0.5, Math.sin(i * 2.1) * 0.22], r: [Math.sin(i * 2.1) * 0.2, 0, -Math.cos(i * 2.1) * 0.2] })),
    { g: new THREE.LatheGeometry([[0.1, 0], [0.36, 0.08], [0.4, 0.3], [0.33, 0.3], [0.1, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), seg(16)), c: '#3a3430', of: 'iron', p: [0, 0.95, 0] },
    ...Array.from({ length: 9 }, (_, i): Bit => ({ g: ball(7), c: i % 3 ? '#2b1c16' : '#ff7a1e', s: [0.09, 0.055, 0.07], p: [Math.cos(i * 2.4) * 0.07 * Math.sqrt(i), 1.14 + (i % 2) * 0.03, Math.sin(i * 2.4) * 0.07 * Math.sqrt(i)], r: [0, i, 0] })), // 숯
  ]), main));
  const f = new THREE.Mesh(flameGeo, flameMat);
  f.name = 'flame'; // daytime.ts가 찾아 둘레를 비춘다
  f.position.y = 1.08;
  f.renderOrder = 7;
  g.add(f);
  return { model: g, flame: f };
};
export const deadTree = (seed: number) => {
  const r = rng(seed);
  const bits: Bit[] = [];
  const branch = (p: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const end = p.clone().addScaledVector(dir, len);
    const seg3 = new THREE.CylinderGeometry(rad * 0.7, rad, len, 6);
    seg3.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    const mid = p.clone().add(end).multiplyScalar(0.5);
    bits.push({ g: seg3, c: C('#4a3a30').lerp(C('#2a201a'), r()), p: [mid.x, mid.y, mid.z] });
    if (depth > 0) for (let i = 0; i < 2; i++) branch(end, dir.clone().add(new THREE.Vector3(r() - 0.5, 0.2, r() - 0.5).multiplyScalar(1.4)).normalize(), len * 0.68, rad * 0.65, depth - 1);
  };
  branch(new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0.1, 1, 0).normalize(), 1.7, 0.2, 3);
  return solid(join(bits), main);
};
