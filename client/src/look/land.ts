import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LITE, std } from './lite';
import look from '../../../data/look.json';
import palette from '../../../data/palette.json';
import { bushModel, hutModel, beachBits, pebbles } from './props';
import { fbm, join, noise2, paint, rippleGLSL, rng, shared, skyGLSL, solid, swashGLSL, windGLSL, type Bit } from './common';

const B = look.beach;
const col = (c: THREE.ColorRepresentation, k = 1) => new THREE.Color(c).multiplyScalar(k);
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

// 섬 모양: 걷는 땅(n x n)은 평평하고, 바깥은 굴곡진 모래사장이 물속으로 내려간다
export const islandShape = (n: number, lobes?: number[][]) => {
  const h = n / 2;
  const box = (x: number, z: number) => {
    const [dx, dz] = [Math.abs(x) - h + 0.8, Math.abs(z) - h + 0.8];
    return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - 0.8;
  };
  lobes ??= [[-h - 1.0, -h - 0.7, 1.9], [h + 2.3, -h - 1.9, 3.1], [h + 1.3, h * 0.35, 0.9]];
  const edge = (x: number, z: number) => {
    let d = box(x, z);
    for (const [a, b, r] of lobes!) d = smin(d, Math.hypot(x - a, z - b) - r, 1.6);
    return d <= 0 ? d : d + (fbm(x * 0.35 + 40, z * 0.35 + 11, 3) - 0.45) * 1.5 * Math.min(1, d / 1.2);
  };
  const height = (x: number, z: number, d = edge(x, z)) => {
    const s = Math.max(0, d - B.flat);
    return Math.max(B.floor, -(B.slope * s + B.curve * s * s));
  };
  // 풀이 덮은 정도(0~1): 풀밭이 모래 쪽으로 혀처럼 뻗고 모래가 안으로 파고든다. 걷는 땅 안쪽은 늘 풀밭이다
  const cover = (x: number, z: number, d = edge(x, z)) => 1 - THREE.MathUtils.smoothstep(d + (fbm(x * 0.6 + 9, z * 0.6 + 3, 3) - 0.47) * 1.9 * Math.min(1, Math.max(0, d + 0.5)) + (noise2(x * 2.4, z * 2.4 + 7) - 0.5) * 0.3, 0.02, 0.78);
  return { edge, height, lobes, cover };
};
export type Shape = ReturnType<typeof islandShape>;
// 섬 위 소품을 놓는 도구: 장소마다(내 섬, 로비, PvP) 다른 소품 함수가 이것으로 섬을 꾸민다
export type Kit = {
  shape: Shape; h: number; level: number; group: THREE.Group;
  put: (o: THREE.Object3D, x: number, z: number, ry?: number, s?: number, y?: number) => THREE.Object3D;
  pattern: THREE.Texture;
  moored: THREE.Object3D[]; // 매어 둔 배. 바위는 배 밑을 비켜 놓는다
  rock: (x: number, z: number, s: number, tall?: number, bare?: boolean) => THREE.Object3D; // bare: 이끼 없는 바위
  palm: (x: number, z: number, kind: number, ry: number, n?: number) => THREE.Object3D; // n: 몇 번째 나무. 저마다 키와 기운 쪽이 다르다
  bush: (x: number, z: number, s: number, kind?: number) => THREE.Object3D;
};
export type Decor = (k: Kit) => { blockers?: THREE.Object3D[]; boats?: THREE.Object3D[]; smoke?: THREE.Vector3[]; flames?: THREE.Object3D[]; beach?: number[]; tick?: (time: number) => boolean | void } | void; // beach: 해변에 둘 작은 소품 종류(없으면 모두)

// 늘 가려지는 깊은 바닥의 삼각형을 뺀다: 세 꼭짓점이 모두 bottom보다 낮은 것
const dropDeep = (g: THREE.BufferGeometry, bottom: number) => {
  const at = Array.from(g.index!.array), y = g.attributes.position;
  g.setIndex(at.filter((_, i) => { const t = i - (i % 3); return [0, 1, 2].some((k) => y.getY(at[t + k]) > bottom); }));
};

export const createLand = (scene: THREE.Scene, pattern: THREE.Texture, level: number, detail: number) => {
  const group = new THREE.Group();
  scene.add(group);

  // 모래·풀밭 바닥
  const uniforms = { ...shared, uPattern: { value: pattern }, uLand: { value: null as THREE.Texture | null }, uLandSize: { value: 1 }, uLevel: { value: level } };
  const ground = std({ roughness: 0.95 });
  ground.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform sampler2D uPattern, uLand; uniform float uLandSize, uLevel, uTime, uDry, uRipple, uUp; uniform vec3 uBed, uSandLo, uSandHi, uFieldLo, uFieldHi; float wet, film; vec2 bent;' + rippleGLSL + swashGLSL)
      .replace('#include <color_fragment>', `
        vec2 q = vWP.xz; float cover = texture2D(uLand, q / uLandSize + 0.5).b;
        vec2 qr = mat2(0.8, 0.6, -0.6, 0.8) * q; float wide = texture2D(uPattern, qr * 0.027).a;
        vec4 n1 = texture2D(uPattern, q * 0.11);
        bent = vec2(n1.a, wide) * vec2(0.35, 1.5); // 타일 무늬가 줄지어 되풀이되지 않게, 큰 얼룩을 따라 자리를 휜다
        vec4 n2 = texture2D(uPattern, (q + bent) * 0.53), n3 = texture2D(uPattern, (qr + bent) * 1.9);
        vec3 sand = mix(uSandLo, uSandHi, n1.a * 0.6 + n2.a * 0.5);
        sand *= 0.88 + 0.24 * n3.a;
        float close = 1.0 - smoothstep(5.0, 16.0, length(vViewPosition)), high = vWP.y - uLevel;
        #ifdef STANDARD
        { vec4 n4 = texture2D(uPattern, (q.yx + bent) * 6.3); // 모래알과 조개 부스러기
          sand *= 1.0 + close * ((n4.a - 0.5) * 0.35 - 0.3 * smoothstep(0.62, 0.7, n4.a) + 0.35 * smoothstep(0.36, 0.29, n4.a)); }
        // 밀물이 두고 간 마른 해초 줄
        float wrack = exp(-pow((high - 0.2 - (n1.a - 0.5) * 0.16) / 0.022, 2.0)) * smoothstep(0.42, 0.6, n3.b * 0.5 + n2.a * 0.6);
        sand = mix(sand, sand * vec3(0.34, 0.27, 0.2), wrack * 0.6);
        #endif
        vec3 soilG = mix(uFieldLo, uFieldHi, n2.a) * (0.72 + 0.56 * wide);
        // 넓은 섬(로비·결투장)은 밟혀 드러난 흙이 군데군데 있다
        soilG = mix(soilG, mix(uSandLo, uFieldLo, 0.45) * (0.5 + 0.4 * n3.a), 0.7 * smoothstep(0.5, 0.62, n1.a * 0.55 + n2.a * 0.2 + wide * 0.25) * smoothstep(30.0, 44.0, uLandSize));
        soilG = mix(soilG, vec3(0.16, 0.12, 0.05) * (0.8 + 0.4 * n1.a), uDry);
        float gm = smoothstep(0.22, 0.62, cover + (n2.a - 0.5) * 0.55 + (n3.a - 0.5) * 0.4);
        vec3 c = mix(sand, soilG, gm);
        c = mix(c, c * vec3(0.62, 0.52, 0.4), 2.4 * gm * (1.0 - gm)); // 풀뿌리가 얽힌 거뭇한 흙이 사이를 잇는다
        // 젖은 모래: 이번 물결이 닿은 데까지 짙다. 물이 막 빠진 자리는 하늘이 비칠 만큼 번들거리다 스며든다
        vec3 run = swash(q, uTime);
        wet = 1.0 - smoothstep(-0.015, 0.05, high - run.y - (n2.a - 0.5) * 0.035);
        film = (1.0 - smoothstep(-0.01, 0.012, high - run.y)) * (1.0 - smoothstep(0.3, 0.95, run.z + (n2.a - 0.5) * 0.5));
        c *= mix(vec3(1.0), vec3(0.52, 0.47, 0.41), wet);
        // 가장 높이 올라온 자리에 남은 거품 줄이 터지며 사라진다
        float left = exp(-pow((high - run.y + (n3.a - 0.5) * 0.02) / 0.007, 2.0)) * smoothstep(0.12, 0.17, run.z) * (1.0 - smoothstep(0.3, 0.9, run.z + (n3.b - 0.5) * 0.5));
        c = mix(c, uSandHi * 1.05, left * 0.8);
        float under = max(-high, 0.0);
        // 물속 바닥: 해초가 자란 어두운 자리와, 수면이 모은 햇빛 그물
        c = mix(c, uFieldLo * 0.9 + 0.02, 0.75 * smoothstep(0.35, 0.9, under) * smoothstep(0.52, 0.66, n1.a * 0.5 + n2.a * 0.3 + wide * 0.3));
        vec2 flow = (texture2D(uPattern, q * 0.09 + uTime * 0.006).rg - 0.5) * 0.16;
        float ca = min(texture2D(uPattern, q * 0.31 + flow + vec2(uTime * 0.016, uTime * 0.01)).b, texture2D(uPattern, qr * 0.37 - flow - vec2(uTime * 0.013, -uTime * 0.015)).b);
        c *= 1.0 + 3.4 * ca * ca * smoothstep(0.02, 0.3, under) * exp(-under * 0.75) * uUp;
        c *= exp(-under * vec3(0.85, 0.12, 0.17));
        diffuseColor.rgb = c;`)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uBed, smoothstep(1.2, 5.0, under));\n#include <opaque_fragment>') // 땅이 끝나는 곳이 바다 밑 판과 이어져 보이게
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.62, wet), 0.1, film);')
      .replace('#include <normal_fragment_maps>', `
        { vec2 r1 = texture2D(uPattern, (vWP.xz + bent) * 0.42).rg - 0.5, r2 = texture2D(uPattern, (mat2(0.8, 0.6, -0.6, 0.8) * vWP.xz + bent) * 1.3).rg - 0.5;
          vec2 b = ((r1 * 0.55 + r2 * 0.4) * (1.0 - uRipple * 0.5) + ripple(vWP.xz, length(vViewPosition)) * uRipple * (1.0 - smoothstep(0.0, 0.3, -vWP.y))) * (1.0 - wet * 0.45) * (1.0 - film * 0.9);
          normal = normalize(normal + (viewMatrix * vec4(-b.x, 0.0, -b.y, 0.0)).xyz); }`);
  };
  let landTex: THREE.DataTexture | null = null;

  // 풀: 잎 한 장을 수천 번 찍어 그린다
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.22, -0.1, 0, 0.22, -0.1, 0, -0.42, 0.4, 0.05, 0.42, 0.4, 0.05, -0.25, 0.75, 0.17, 0.25, 0.75, 0.17, 0, 1, 0.34], 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 7 }, () => [0, 1, 0.25]).flat(), 3));
  blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]);
  const plainBlade = new THREE.BufferGeometry().setIndex([0, 1, 2, 1, 3, 2, 2, 3, 6]); // 먼 구역의 풀잎: 같은 점 가운데 다섯만 잇는다
  for (const k of ['position', 'normal']) plainBlade.setAttribute(k, blade.getAttribute(k));
  const grassMat = std({ roughness: 0.85, side: THREE.DoubleSide });
  grassMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec3 uPlayer; varying float vH, vFar; ${windGLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vH = position.y;`)
      .replace('#include <project_vertex>', `
        vec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float tall = wp.y - root.y;
        wp.xyz += windAt(root, uTime) * vec3(1.0, 0.0, 1.0) * tall * position.y * 0.55;
        vec2 away = root.xz - uPlayer.xz; float pd = length(away);
        float push = (1.0 - smoothstep(0.12, 0.5, pd)) * position.y;
        wp.xz += away / max(pd, 0.05) * push * 0.16; wp.y -= tall * push * 0.65;
        vec4 mvPosition = viewMatrix * wp; vFar = 0.65 * smoothstep(4.0, 15.0, -mvPosition.z); // 먼 잎은 밑동과 끝의 밝기 차이를 줄여 자글거리지 않는다
        gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = wp;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vH, vFar; uniform vec3 uSun; uniform vec3 uSunColor, uGrass; uniform float uDry;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(mix(0.30, 1.15, vH), 0.74, vFar) * uGrass;\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.42, 0.2) * (diffuseColor.g + 0.1), uDry);')
      .replace('#include <opaque_fragment>', `
        { vec3 sv = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
          float back = pow(max(dot(-normalize(vViewPosition), sv), 0.0), 1.5);
          float lit = clamp(dot(reflectedLight.directDiffuse, vec3(1.2)) * 3.0, 0.15, 1.0);
          outgoingLight += diffuseColor.rgb * uSunColor * mix(vH, 0.52, vFar) * lit * vec3(0.95, 1.0, 0.35) * (0.18 + 0.75 * back); }
        #include <opaque_fragment>`);
  };
  let grass: THREE.InstancedMesh[] = [], flowers: THREE.InstancedMesh | null = null, soft: THREE.InstancedMesh | null = null;
  // 작은 물건 밑의 둥근 그늘. 가운데가 진하고 가장자리로 갈수록 옅다
  const shadeGeo = new THREE.RingGeometry(0, 1, 12, 3).rotateX(-Math.PI / 2), shadeMat = new THREE.MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, vertexColors: true });
  shadeMat.onBeforeCompile = (s) => { // 해의 반대쪽으로 조금 치우친다
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSun;').replace('#include <project_vertex>', 'vec4 mvPosition = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\nmvPosition.xz -= uSun.xz / max(uSun.y, 0.35) * 0.02;\nmvPosition = viewMatrix * mvPosition;\ngl_Position = projectionMatrix * mvPosition;');
  };
  shadeGeo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: shadeGeo.attributes.position.count }, (_, i) => [0, 0, 0, [0.5, 0.42, 0.18, 0][Math.floor(i / 13)]]).flat(), 4));

  const leafMat = paint({ roughness: 0.6, side: THREE.DoubleSide }, 0.55);
  const paintMat = rockMat(level), flowerMat = paint(); // 한 번에 찍어 그리는 들꽃이 재질을 나눠 쓰면 매 장면 다시 준비하느라 느리다
  const rockGeo = makeRock(true), bareGeo = makeRock(false);
  for (const g of [rockGeo, bareGeo]) g.computeBoundingBox();
  const palmGeos = [makePalm(3, 4.4, 1.3), makePalm(8, 3.6, -1.0), makePalm(12, 5.0, 0.8)];
  const flowerGeo = join([
    { g: new THREE.CylinderGeometry(0.006, 0.008, 0.2, 4), c: palette.grassDark, p: [0, 0.1, 0] },
    ...Array.from({ length: 6 }, (_, i): Bit => ({ g: new THREE.SphereGeometry(0.024, 6, 2), c: '#ffffff', s: [1, 0.35, 0.62], p: [Math.cos(i * 1.047) * 0.028, 0.2, Math.sin(i * 1.047) * 0.028], r: [0, -i * 1.047, 0] })),
    { g: new THREE.SphereGeometry(0.014, 6, 3), c: palette.wheat, p: [0, 0.206, 0] },
  ]);

  let grassKeep = 1;
  const setGrass = (k: number) => {
    grassKeep = k;
    for (const g of grass) g.count = Math.floor(g.userData.full * k);
  };

  // 가까운 구역의 풀만 굽은 잎으로 그린다
  const setEye = (eye: THREE.Vector3) => {
    for (const g of grass) g.geometry = eye.distanceTo(g.boundingSphere!.center) - g.boundingSphere!.radius < look.grass.near ? blade : plainBlade;
  };

  // 섬이 커지는 장면: 새 섬을 예전 크기만큼 줄였다가 편다
  const stretch = (k: number) => group.scale.set(k, 1, k);

  // n: 걷는 땅 한 변, clear: 풀을 심지 않을 곳, decor: 소품 놓기
  // 땅을 넓힐 때 화면이 굳지 않게 여러 장면에 나눠 짓는다(yield마다 쉴 수 있다). 다 지은 다음에 옛 섬과 바꾼다
  function* build(n: number, clear: (x: number, z: number) => boolean, decor: Decor, lobes?: number[][]) {
    const next = new THREE.Group();
    const shape = islandShape(n, lobes);
    const size = n + B.margin * 2;
    // 높이와 해안까지 거리를 그림으로 저장해 물 셰이더가 얕은 곳을 안다
    const T = detail < 0.3 ? 128 : 256;
    const data = new Uint16Array(T * T * 4);
    for (let o = 0; o < data.length; o += 4) {
      if (o % (T * 64) === 0) yield;
      const i = (o / 4) % T, j = (o / 4 - i) / T, [x, z] = [((i + 0.5) / T - 0.5) * size, ((j + 0.5) / T - 0.5) * size], d = shape.edge(x, z);
      data[o] = THREE.DataUtils.toHalfFloat(shape.height(x, z, d));
      data[o + 1] = THREE.DataUtils.toHalfFloat(d);
      data[o + 2] = THREE.DataUtils.toHalfFloat(shape.cover(x, z, d));
    }
    const tex = new THREE.DataTexture(data, T, T, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    yield;
    const g = new THREE.PlaneGeometry(size, size, Math.round(B.grid * detail), Math.round(B.grid * detail)).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, shape.height(p.getX(i), p.getZ(i)) - 0.012);
    g.computeVertexNormals();
    dropDeep(g, B.floor + 0.05); // 이보다 깊은 곳은 바다 밑 원판(water.ts)이 가린다
    // 화면에 보이는 땅은 삼각형을 이은 면이라 계산한 높이와 조금 다르다. 작은 소품은 그 면에 맞춰 놓는다
    const N = Math.round(B.grid * detail), cell = size / N, corner = (i: number, j: number) => shape.height(i * cell - size / 2, j * cell - size / 2) - 0.012;
    const surface = (x: number, z: number) => {
      const [u, v] = [(x + size / 2) / cell, (z + size / 2) / cell], [i, j] = [Math.floor(u), Math.floor(v)], [a, b] = [u - i, v - j], [d, c] = [corner(i + 1, j), corner(i, j + 1)];
      if (a + b < 1) { const o = corner(i, j); return o + a * (d - o) + b * (c - o); }
      const o = corner(i + 1, j + 1);
      return o + (1 - a) * (c - o) + (1 - b) * (d - o);
    };
    const terrain = new THREE.Mesh(g, ground);
    terrain.receiveShadow = true;
    terrain.renderOrder = 5; // 풀과 물건을 먼저 그려, 가려진 땅은 계산하지 않는다
    next.add(terrain);

    // 풀 심기
    const r = rng(5);
    const half = n / 2 + 4;
    const spots: [number, number, number][] = [], tufts = new Map<string, [number, number, number]>(); // 포기의 자리와 잎 수
    const want = look.grass.perTile;
    const tries = Math.floor(half * half * 4 * want);
    for (let i = 0; i < tries && spots.length < look.grass.max; i++) {
      if (i % 3000 === 0) yield;
      let [x, z] = [(r() * 2 - 1) * half, (r() * 2 - 1) * half];
      if (clear(x, z)) continue;
      const d = shape.edge(x, z);
      const lush = noise2(x * 1.7 + 3, z * 1.7);
      const full = d > 1.02 ? 0 : shape.cover(x, z, d);
      if (full < 0.06 + 0.5 * r() * r()) continue;
      if (full < 0.5) { // 모래 위에서는 한 장씩 꽂히지 않고 크고 작은 포기로 모여 난다
        const [i, j] = [Math.floor(x / 0.3), Math.floor(z / 0.3)], big = noise2(i * 7.7 + 3, j * 4.9);
        if (big < 0.36) continue;
        const [cx, cz] = [(i + 0.15 + 0.7 * noise2(i * 5.3, j * 3.7)) * 0.3, (j + 0.15 + 0.7 * noise2(i * 2.9 + 40, j * 6.1)) * 0.3];
        [x, z] = [cx + (x / 0.3 - i - 0.5) * 0.17 * big, cz + (z / 0.3 - j - 0.5) * 0.17 * big];
        tufts.set(`${i},${j}`, [cx, cz, (tufts.get(`${i},${j}`)?.[2] ?? 0) + 1]);
      }
      spots.push([x, z, full]);
    }
    // 풀은 구역별로 나눠, 화면 밖 구역은 그리지 않는다
    const patch = Math.min(look.grass.cell, half / 1.5), cellOf = ([x, z]: [number, number, number]) => `${Math.floor(x / patch)},${Math.floor(z / patch)}`; // 작은 섬은 잘게 나눈다
    const cells = new Map<string, number>();
    for (const s of spots) cells.set(cellOf(s), (cells.get(cellOf(s)) ?? 0) + 1);
    const parts = new Map([...cells].map(([k, n]) => [k, Object.assign(new THREE.InstancedMesh(blade, grassMat, n), { count: 0, userData: { full: n } })]));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), at3 = new THREE.Vector3(), size3 = new THREE.Vector3();
    const [dark, green, dry] = [palette.grassDark, palette.grass, palette.wheat].map((hex) => new THREE.Color(hex)); // 잎마다 새로 만들면 섬에 닿을 때 멈칫한다
    for (let i = 0; i < spots.length; i++) {
      if (i % 2000 === 0) yield;
      const [x, z, full] = spots[i];
      const lush = noise2(x * 1.7 + 3, z * 1.7), lone = full < 0.5; // lone: 모래 위의 포기. 잎이 길고 바깥으로 벌어진다
      const tall = look.grass.height * (0.55 + lush * 0.9) * (0.7 + r() * 0.6) * (lone ? 0.75 + r() * 0.75 : 0.6 + 0.4 * full), lean = lone ? 1.15 : 0.5;
      m.compose(at3.set(x, shape.height(x, z) - 0.01, z), q.setFromEuler(e.set((r() - 0.5) * lean, r() * 6.28, (r() - 0.5) * lean)), size3.set(0.017 + r() * 0.012, tall, tall));
      const part = parts.get(cellOf(spots[i]))!, at = part.count++;
      part.setMatrixAt(at, m);
      const t = noise2(x * 0.8 + 50, z * 0.8) * 0.7 + r() * 0.4;
      c.copy(dark).lerp(green, t).lerp(dry, Math.max(0, r() - 0.9) * 1.4 + 0.22 * (1 - full));
      part.setColorAt(at, c);
    }
    const leaves = [...parts.values()];
    for (const g of leaves) {
      g.receiveShadow = true;
      g.computeBoundingSphere();
      g.boundingSphere!.radius += look.grass.height * 2; // 바람에 흔들리는 만큼
      next.add(g);
    }

    // 들꽃
    const fl = spots.filter(([x, z, full]) => full > 0.75 && noise2(x * 2.3 + 90, z * 2.3) > 0.62).filter((_, i) => i % 38 === 0).slice(0, 120);
    const buds = new THREE.InstancedMesh(flowerGeo, flowerMat, Math.max(1, fl.length));
    buds.count = LITE ? Math.floor(fl.length / 3) : fl.length;
    fl.forEach(([x, z], i) => {
      const s = 0.75 + r() * 0.6;
      m.compose(new THREE.Vector3(x, 0, z), q.setFromEuler(e.set((r() - 0.5) * 0.4, r() * 6, (r() - 0.5) * 0.4)), new THREE.Vector3(s, s, s));
      buds.setMatrixAt(i, m);
      buds.setColorAt(i, c.set(['#ffffff', '#ffd9e2', '#fff0b0'][i % 3]));
    });
    buds.castShadow = buds.receiveShadow = true;
    next.add(buds);
    yield;

    const h = n / 2;
    const put = (o: THREE.Object3D, x: number, z: number, ry = 0, sc = 1, y = shape.height(x, z)) => {
      o.position.set(x, y, z);
      o.rotation.y = ry;
      o.scale.setScalar(sc);
      next.add(o);
      return o;
    };
    const rr = rng(33);
    const rocks: [number, number, number][] = [], shoals: { x: number; z: number; wide: Float32Array }[] = [], SIDES = 16, sideOf = (x: number, z: number) => Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 1) * SIDES) % SIDES;
    const kit: Kit = {
      shape, h, level, group: next, put, pattern, moored: [],
      rock: (x, z, sz, tall = 1, bare = false) => {
        for (const b of kit.moored) {
          const { x: bx, z: bz } = b.getWorldPosition(at3), far = Math.hypot(x - bx, z - bz) || 1, gap = Math.max(far, 1.25 + sz * 0.7);
          [x, z] = [bx + ((x - bx) / far) * gap, bz + ((z - bz) / far) * gap];
        }
        rocks.push([x, z, sz]);
        const shapeOf = bare ? bareGeo : rockGeo, o = put(solid(shapeOf, paintMat), x, z, rr() * 6, 1, Math.max(shape.height(x, z), level - sz * 0.35) + sz * 0.12);
        o.scale.set(sz * (0.9 + rr() * 0.4), sz * (0.6 + rr() * 0.35) * tall, sz * (0.9 + rr() * 0.3));
        // 물속 바위는 꼭대기는 그대로 두고 밑동을 바다 밑까지 늘인다(물에 떠 보이지 않게)
        const { min, max } = shapeOf.boundingBox!, top = o.position.y + max.y * o.scale.y, low = shape.height(x, z) - 0.15;
        if (o.position.y + min.y * o.scale.y > low) o.scale.y = (top - low) / (max.y - min.y), o.position.y = top - max.y * o.scale.y;
        // 물속으로 갈수록 울퉁불퉁 넓어진다. 곧은 벽으로 내려가면 물속에 유리병이 선 것처럼 보인다
        if (low < level - 0.1) {
          const g = ((o as THREE.Mesh).geometry = shapeOf.clone()), p = g.attributes.position, wide = new Float32Array(SIDES); // wide: 물가에서 방향마다 바위의 반지름
          for (let i = 0; i < p.count; i++) {
            const d = Math.min(Math.max(0, level - o.position.y - p.getY(i) * o.scale.y), 2.5), k = 1 + (d * (0.5 + 0.5 * noise2(p.getX(i) * 2.5 + x, p.getZ(i) * 2.5 + z))) / sz;
            if (d > 0 && d < 0.3) at3.set(p.getX(i) * o.scale.x, 0, p.getZ(i) * o.scale.z).applyAxisAngle(o.up, o.rotation.y), wide[sideOf(at3.x, at3.z)] = Math.max(wide[sideOf(at3.x, at3.z)], Math.hypot(at3.x, at3.z));
            p.setX(i, p.getX(i) * k), p.setZ(i, p.getZ(i) * k);
          }
          g.computeVertexNormals();
          shoals.push({ x, z, wide: wide.map((w, i) => w || Math.max(...wide.map((v, j) => (Math.abs(((i - j + SIDES * 1.5) % SIDES) - SIDES / 2) < 2 ? v : 0)))) });
        }
        return o;
      },
      palm: (x, z, k, ry, n = 0) => {
        const o = put(solid(palmGeos[k], leafMat), x, z, ry, n ? 0.84 + 0.36 * ((n * 0.618) % 1) : 1, shape.height(x, z) - 0.05);
        o.rotation.x = n ? 0.24 * ((n * 0.377) % 1 - 0.5) : 0;
        return o;
      },
      bush: (x, z, sz, k = 0) => put(bushModel(k % 3), x, z, k * 1.9, sz, shape.height(x, z) - 0.08 * sz),
    };
    const made = decor(kit) || {};
    yield;
    // 물에 잠긴 바위도 물 셰이더가 아는 바닥 높이에 넣는다. 바위 둘레의 물이 얕고 맑아지고 거품이 둘린다
    for (const { x, z, wide } of shoals) {
      const far = Math.max(...wide) + 2, cellOf = (v: number) => Math.floor((v / size + 0.5) * T);
      for (let j = Math.max(0, cellOf(z - far)); j <= Math.min(T - 1, cellOf(z + far)); j++) for (let i = Math.max(0, cellOf(x - far)); i <= Math.min(T - 1, cellOf(x + far)); i++) {
        const [px, pz] = [((i + 0.5) / T - 0.5) * size - x, ((j + 0.5) / T - 0.5) * size - z], o = (j * T + i) * 4, y = level + (wide[sideOf(px, pz)] * 0.88 - Math.hypot(px, pz)) / 0.75;
        if (y > THREE.DataUtils.fromHalfFloat(data[o])) data[o] = THREE.DataUtils.toHalfFloat(y);
      }
    }
    tex.needsUpdate = true;
    const br = rng(71);
    const shades: THREE.Matrix4[] = [], slope = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), many = Math.max(1, n / 7), litter = made.beach ?? [0, 1, 2, 3, 4];
    for (let i = 0, k = 0; i < 900 * many && k < (LITE ? 12 : 46) * many; i++) {
      const [x, z] = [(br() * 2 - 1) * (h + 3), (br() * 2 - 1) * (h + 3)];
      const d = shape.edge(x, z);
      if (d < 0.72 || d > 1.22) continue;
      const o = put(beachBits(litter[k % litter.length]), x, z, br() * 6, 0.7 + br() * 0.7, surface(x, z) - 0.006) as THREE.Mesh;
      slope.set(surface(x - 0.1, z) - surface(x + 0.1, z), 0.2, surface(x, z - 0.1) - surface(x, z + 0.1)).normalize();
      o.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(up, slope)); // 비탈에 눕힌다
      const { min, max } = (o.geometry.computeBoundingBox(), o.geometry.boundingBox!), kind = litter[k % litter.length];
      for (const [cx, cz, w, l] of kind === 2 ? pebbles.map(({ s, p }) => [p[0], p[2], s[0], s[2]]) : [[(min.x + max.x) / 2, (min.z + max.z) / 2, (max.x - min.x) / 2, (max.z - min.z) / 2]]) shades.push(new THREE.Matrix4().compose(at3.set(cx, 0, cz).multiplyScalar(o.scale.x).applyQuaternion(o.quaternion).add(o.position).addScaledVector(slope, 0.012), o.quaternion, size3.set(w * 1.3 + 0.03, 1, l * 1.3 + 0.03).multiplyScalar(o.scale.x)));
      k++;
    }
    // 모래에 놓인 작은 소품과 풀 포기 밑의 그늘. 그림자 지도에는 너무 작아 따로 깐다
    for (const [x, z, n] of tufts.values()) if (n > 2) shades.push(m.compose(at3.set(x, surface(x, z) + 0.008, z), q.setFromUnitVectors(up, slope.set(surface(x - 0.1, z) - surface(x + 0.1, z), 0.2, surface(x, z - 0.1) - surface(x, z + 0.1)).normalize()), size3.set(0.05 + Math.min(n, 12) * 0.007, 1, 0.05 + Math.min(n, 12) * 0.007)).clone());
    const under = new THREE.InstancedMesh(shadeGeo, shadeMat, shades.length);
    shades.forEach((m, i) => under.setMatrixAt(i, m));
    under.renderOrder = 1;
    next.add(under);
    // 큰 물체만 물에 비치고, 아주 작은 소품(조개·조약돌)은 그림자를 드리우지 않는다
    yield;
    next.updateMatrixWorld(true);
    next.traverse((o) => {
      if (o === terrain || o instanceof THREE.InstancedMesh || !(o instanceof THREE.Mesh)) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const r = o.geometry.boundingSphere!.radius * o.matrixWorld.getMaxScaleOnAxis();
      const inland = h - Math.max(Math.abs(o.matrixWorld.elements[12]), Math.abs(o.matrixWorld.elements[14])); // 물가에서 섬 안쪽으로 들어온 거리
      if (r > LOOK.mirrorSize && inland < LOOK.mirrorInland) o.layers.enable(1);
      if (r < LOOK.shadowSize) o.castShadow = false;
    });
    const moving = [...(made.boats ?? []), ...(made.flames ?? []), ...next.children.filter((o) => o.name === 'moving')];
    batch(next, new Set<THREE.Object3D>([terrain, ...(made.blockers ?? []), ...moving]));
    for (const b of made.blockers ?? []) batch(b, new Set(moving)); // 건물은 카메라가 피해야 하므로 건물마다 따로 합친다
    // 파도가 부딪히는 바위: 물보라가 튀는 자리
    const wetRocks = rocks.filter(([x, z]) => shape.height(x, z) < level - 0.1).map(([x, z, s]) => ({ at: new THREE.Vector3(x, level, z).addScaledVector(new THREE.Vector3(x, 0, z).normalize(), s * 0.8), was: 9 })); // 바다 쪽 물가
    yield;
    next.traverse((o) => { if (o instanceof THREE.Mesh && !within(o, next, new Set(moving))) o.updateMatrix(), (o.matrixAutoUpdate = false); }); // 움직이지 않는 것은 자리를 매 장면 다시 계산하지 않는다
    const split = pack(next, made.blockers ?? [], new Set(moving));
    next.traverse((o) => { if (o.castShadow && !(o instanceof THREE.InstancedMesh) && !within(o, next, new Set(moving))) o.layers.enable(2); }); // 먼 그림자 지도에 담을 것(main.ts의 farShadow)
    yield;
    group.traverse((o) => { // 떠나온 섬의 모양과 글씨 그림을 그래픽 메모리에서 내린다(다시 쓰면 저절로 다시 올라간다)
      if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments) || o instanceof THREE.InstancedMesh) return; // LineSegments: 폭풍섬의 비
      o.geometry.dispose();
      o.material.map?.dispose();
    });
    group.clear();
    landTex?.dispose();
    for (const g of grass) g.dispose();
    flowers?.dispose();
    soft?.dispose();
    [landTex, grass, flowers, soft] = [tex, leaves, buds, under];
    setGrass(grassKeep);
    uniforms.uLand.value = tex;
    uniforms.uLandSize.value = size;
    group.add(...next.children);
    return { shape, tex, size, wetRocks, split, blockers: made.blockers ?? [], boats: made.boats ?? [], smoke: made.smoke ?? [], tick: made.tick };
  }
  const rebuild = (...a: Parameters<typeof build>) => { // 장소를 바꿀 때는 화면이 어두우므로 한 번에 짓는다
    const work = build(...a);
    for (;;) { const s = work.next(); if (s.done) return s.value; }
  };
  return { build, rebuild, setGrass, setEye, stretch };
};

const LOOK = look.batch;
// 같은 재질의 소품을 구역별로 한 덩어리로 합쳐 한 번에 그린다(그리기 횟수가 줄어 핸드폰에서 빨라진다).
// keep에 든 것(카메라가 피하는 건물, 떠나는 배, 흔들리는 불꽃)과 그 안쪽은 따로 둔다
const batch = (group: THREE.Object3D, keep: Set<THREE.Object3D>) => {
  for (const list of merge(group, [group], keep).values()) for (const o of list) o.removeFromParent();
};
// 카메라가 피하는 건물과 바위도 평소에는 합쳐 그리고, 비쳐 보이게 할 것이 낀 덩어리만 원래 조각으로 되돌린다
const pack = (group: THREE.Object3D, blockers: THREE.Object3D[], keep: Set<THREE.Object3D>) => {
  const owner = new Map<THREE.Object3D, THREE.Object3D>();
  for (const b of blockers) b.traverse((o) => owner.set(o, b));
  const parts = [...merge(group, blockers, keep)].map(([one, list]) => ({ one, list, of: list.map((o) => owner.get(o)!) }));
  return (fading: Set<THREE.Object3D>) => {
    for (const { one, list, of } of parts) {
      const apart = fading.size > 0 && of.some((b) => fading.has(b));
      if (one.visible !== apart && list[0].visible === apart) continue;
      one.visible = !apart;
      for (const o of list) o.visible = apart;
    }
  };
};
const within = (o: THREE.Object3D | null, group: THREE.Object3D, some: Set<THREE.Object3D>): boolean => !!o && o !== group && (some.has(o) || within(o.parent, group, some));
// from 아래의 물체를 재질과 구역이 같은 것끼리 합친 덩어리 → 그 조각들
const merge = (group: THREE.Object3D, from: THREE.Object3D[], keep: Set<THREE.Object3D>) => {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert();
  const bins = new Map<string, THREE.Mesh[]>(), made = new Map<THREE.Mesh, THREE.Mesh[]>();
  const at = new THREE.Vector3();
  for (const f of from) f.traverse((o) => {
    if (o === group || !(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || Array.isArray(o.material) || within(o, group, keep)) return;
    const g = o.geometry as THREE.BufferGeometry;
    at.setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv);
    const key = [o.material.uuid, o.castShadow, o.receiveShadow, o.layers.mask, !!g.index, Object.keys(g.attributes).sort().join(), Math.floor(at.x / LOOK.cell), Math.floor(at.z / LOOK.cell)].join('|');
    bins.set(key, [...(bins.get(key) ?? []), o]);
  });
  const m = new THREE.Matrix4();
  for (const list of bins.values()) {
    if (list.length < 2) continue;
    const merged = mergeGeometries(list.map((o) => o.geometry.clone().applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld))));
    if (!merged) continue;
    const [first] = list;
    const one = new THREE.Mesh(merged, first.material);
    Object.assign(one, { castShadow: first.castShadow, receiveShadow: first.receiveShadow, customDepthMaterial: first.customDepthMaterial });
    one.layers.mask = first.layers.mask;
    group.add(one);
    made.set(one, list);
  }
  return made;
};

// 바위: 세 방향에서 무늬를 비추어 울퉁불퉁한 결과 금을 새긴다. 물가에는 젖은 띠
const rockMat = (level: number) => {
  const m = paint({ roughness: 0.94 }), before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uPattern; uniform vec3 uBed, uSandLo, uSandHi;').replace('#include <normal_fragment_maps>', `
      { vec3 up = normalize((vec4(normal, 0.0) * viewMatrix).xyz), at = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz, k = pow(abs(up), vec3(4.0)), bump = vec3(0.0); k /= k.x + k.y + k.z;
        float tone = 0.0, crack = 0.0;
        for (int i = 0; i < 2; i++) { float size = i == 0 ? 0.37 : 1.3, much = i == 0 ? 0.6 : 0.4;
          vec4 a = texture2D(uPattern, at.zy * size), b = texture2D(uPattern, at.xz * size), c = texture2D(uPattern, at.xy * size);
          bump += much * (k.x * vec3(0.0, a.g - 0.5, a.r - 0.5) + k.y * vec3(b.r - 0.5, 0.0, b.g - 0.5) + k.z * vec3(c.r - 0.5, c.g - 0.5, 0.0));
          tone += much * dot(k, vec3(a.a, b.a, c.a)); if (i == 0) crack = dot(k, vec3(a.b, b.b, c.b)); }
        float wet = 1.0 - smoothstep(0.04, 0.16, at.y - ${level.toFixed(3)} + (tone - 0.5) * 0.12);
        diffuseColor.rgb *= (0.62 + 0.76 * tone) * (1.0 - 0.45 * smoothstep(0.72, 0.98, crack)) * mix(1.0, 0.5, wet);
        // 물속 밑동은 깊어질수록 모래에 묻힌다
        float under = max(${level.toFixed(3)} - at.y, 0.0), sunk = smoothstep(0.3, 1.8, under) * (0.6 + 0.4 * tone);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(uSandLo, uSandHi, 0.5) * vec3(0.5, 0.47, 0.42), sunk) * exp(-under * vec3(0.95, 0.12, 0.16));
        #ifdef STANDARD
          roughnessFactor = mix(roughnessFactor, 0.35, wet); // 최저 화질의 재질에는 거칠기가 없다
        #endif
        normal = normalize(mix(normal - (viewMatrix * vec4(bump, 0.0)).xyz * 1.5, viewMatrix[1].xyz, sunk)); }`)
      .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, uBed, smoothstep(1.2, 5.0, ${level.toFixed(3)} - cameraPosition.y + (vec4(vViewPosition, 0.0) * viewMatrix).y));\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'rock';
  return m;
};
const makeRock = (mossy: boolean) => {
  const g = new THREE.IcosahedronGeometry(1, LITE ? 3 : 7);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // 평평하게 깎인 면을 여러 개 만들어 바위 느낌을 낸다
    let k = 1;
    for (let j = 0; j < 13; j++) {
      const a = j * 2.4, y = 1 - (j / 12) * 2, rr = Math.sqrt(Math.max(0, 1 - y * y));
      const d = v.x * Math.cos(a) * rr + v.y * y + v.z * Math.sin(a) * rr;
      const cut = 0.74 + noise2(j * 3.1, 5.5) * 0.2;
      if (d > 0) k = Math.min(k, cut / d);
    }
    const n = fbm(v.x * 3 + v.y * 2 + 9, v.z * 3 - v.y * 2 + 4, 4);
    v.multiplyScalar(k * (0.95 + n * 0.16));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  // 이음새 없이 부드러운 면
  const key = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  g.computeVertexNormals();
  const sum = new Map<string, THREE.Vector3>();
  for (let i = 0; i < p.count; i++) sum.set(key(i), (sum.get(key(i)) ?? new THREE.Vector3()).add(v.fromBufferAttribute(g.attributes.normal, i)));
  for (let i = 0; i < p.count; i++) { v.copy(sum.get(key(i))!).normalize(); g.attributes.normal.setXYZ(i, v.x, v.y, v.z); }
  const [dark, pale, moss] = [col('#5d564f'), col('#a89c8b'), col('#66803a')];
  return join([{ g, c: (x, y, z) => {
    const t = fbm(x * 4 + 3, z * 4 + y * 3, 4);
    return dark.clone().lerp(pale, t * 1.1).lerp(moss, mossy ? THREE.MathUtils.smoothstep(y + (t - 0.5) * 0.9, 0.5, 0.75) * 0.75 : 0).multiplyScalar(0.6 + 0.4 * THREE.MathUtils.smoothstep(y, -0.6, 0.4));
  } }]);
};

const makePalm = (seed: number, H: number, lean: number) => {
  const r = rng(seed);
  const at = (t: number) => new THREE.Vector3(lean * t * t, H * t - 0.1, 0.25 * lean * Math.sin(t * 2.2));
  const bits: Bit[] = [];
  const [bark, barkDark] = [col('#8d7356'), col('#5c4733')];
  const N = 26;
  for (let i = 0; i < N; i++) {
    const [a, b] = [at(i / N), at((i + 1) / N)];
    const t = i / N, rad = 0.155 * (1 - t * 0.45) + 0.09 * Math.exp(-t * 14);
    const seg = new THREE.CylinderGeometry(rad * 1.1, rad * 0.94, a.distanceTo(b) * 1.06, 8, 1, true);
    const dir = b.clone().sub(a).normalize();
    seg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    const mid = a.add(b).multiplyScalar(0.5);
    bits.push({ g: seg, c: bark.clone().lerp(barkDark, (i % 2) * 0.12 + r() * 0.4), p: [mid.x, mid.y, mid.z], sway: (_x, y) => 0.012 * (Math.max(0, y) / H) ** 2 });
  }
  const top = at(1);
  // 잎: 휘어진 줄기 양쪽으로 가는 잎 조각
  const [g1, g2, dry] = [col('#2f6b1e'), col('#8dbb3c'), col('#b59a4a')];
  const F = 13;
  for (let f = 0; f < F; f++) {
    const ang = (f / F) * Math.PI * 2 * 1.618 * 2 + r() * 0.3;
    const up = 0.75 - (f / F) * 1.0 + r() * 0.2;
    const len = 1.75 + r() * 0.5;
    const rib = (t: number) => {
      const out = len * t * (1 - 0.13 * t);
      return new THREE.Vector3(Math.cos(ang) * out, up * len * t * 0.75 - 1.25 * t * t * (1.0 - up * 0.25), Math.sin(ang) * out);
    };
    const pos: number[] = [], cs: THREE.Color[] = [], sw: number[] = [];
    const M = LITE ? 13 : 24;
    const side = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang));
    const isDry = f === F - 1;
    for (let i = 1; i <= M; i++) {
      const t = i / M;
      const c0 = rib(t), fwd = rib(t + 0.03).sub(c0).normalize();
      const L = 0.62 * Math.sin(Math.PI * Math.min(1, 0.14 + t * 0.86)) ** 0.8 + 0.09;
      for (const sgn of [-1, 1]) {
        const dir = side.clone().multiplyScalar(sgn).addScaledVector(fwd, 0.65 + 1.6 * t ** 3).normalize(), hang = Math.min(1, L / 0.5); // 끝의 짧은 잎은 앞을 보고 덜 처진다. 똑같이 처지면 잎 끝이 세로로 잘려 보인다
        const mid = c0.clone().addScaledVector(dir, L * 0.5).add(new THREE.Vector3(0, (-0.03 - 0.03 * r()) * hang, 0));
        const tip = c0.clone().addScaledVector(dir, L).add(new THREE.Vector3(0, (-0.20 - 0.12 * r()) * hang, 0));
        // 잎 조각을 줄기에서 45도쯤 비틀어 단다. 납작하게 달면 줄기 쪽에서 볼 때 실처럼 가늘어져 점으로 끊긴다
        const w = LITE ? fwd.clone().multiplyScalar(0.055) : new THREE.Vector3().crossVectors(dir, fwd).normalize().multiplyScalar(sgn * -0.028).addScaledVector(fwd, 0.026);
        const [a, b, m1, m2] = [c0.clone().sub(w), c0.clone().add(w), mid.clone().sub(w), mid.clone().add(w)];
        for (const [v, k] of [[a, 0], [b, 0], [m1, 0.5], [b, 0], [m2, 0.5], [m1, 0.5], [m1, 0.5], [m2, 0.5], [tip, 1]] as [THREE.Vector3, number][]) {
          pos.push(v.x, v.y, v.z);
          cs.push((isDry ? dry.clone() : g1.clone().lerp(g2, 0.25 + 0.55 * t * (0.5 + k * 0.5) + r() * 0.08)).multiplyScalar(0.7 + 0.3 * t));
          sw.push(0.03 + 0.10 * t * t + 0.03 * k);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    // 잎 윗면이 하늘을 보게 해 빛을 고르게 받는다
    const nn = g.attributes.normal, v = new THREE.Vector3();
    for (let i = 0; i < nn.count; i++) { v.fromBufferAttribute(nn, i); if (v.y < 0) v.negate(); v.y += 0.4; v.normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
    let k1 = 0, k2 = 0;
    bits.push({ g, c: () => cs[k1++], sway: () => sw[k2++], p: [top.x, top.y, top.z] });
  }
  for (let i = 0; i < 4; i++) bits.push({ g: new THREE.SphereGeometry(0.115, 8, 5), c: i % 2 ? '#6b4a26' : '#7f8f35', p: [top.x + Math.cos(i * 1.7) * 0.16, top.y - 0.13, top.z + Math.sin(i * 1.7) * 0.16], sway: 0.012 });
  return join(bits);
};

// 먼 섬: 산 모양 땅을 수평선에 세운다. 안개가 섞여 멀어 보인다
export const createFarIslands = (scene: THREE.Scene, detail: number) => {
  const mat = std({ vertexColors: true, roughness: 1 });
  // 땅마다 먼 섬 색도 바꾼다: 사막은 누렇게, 화산섬은 검게, 남극은 눈 덮인 산
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFar = vec3(modelMatrix[3][0], 0.0, modelMatrix[3][2]) + position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vFar; uniform vec3 uSun, uTint, uFarTint; uniform float uFarSnow, uFarGray, uStorm; ${skyGLSL}
      float dot1(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
      float lump(vec2 p){ vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(dot1(i), dot1(i + vec2(1.0, 0.0)), f.x), mix(dot1(i + vec2(0.0, 1.0)), dot1(i + 1.0), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { // 숲: 나무 뭉치마다 밝기가 다르고 해를 등진 쪽이 어둡다. 물가에는 들쭉날쭉한 모래밭
        vec2 q = vFar.xz + vFar.y * vec2(0.5, 0.3), to = normalize(uSun.xz + 1e-4);
        float wide = lump(q * 0.05), mid = lump(q * 0.16), small = lump(q * 0.4), side = mid + small - lump(q * 0.16 + to * 0.3) - lump(q * 0.4 + to * 0.45);
        float wood = smoothstep(0.0, 0.05, diffuseColor.g - diffuseColor.r);
        diffuseColor.rgb *= mix(0.75 + 0.5 * mid, (0.45 + 0.45 * wide + 0.35 * mid + 0.35 * small) * clamp(1.0 + side * 0.9, 0.5, 1.6), wood);
        diffuseColor.rgb = mix(vec3(0.68, 0.55, 0.36), diffuseColor.rgb, smoothstep(0.9, 2.3, vFar.y + (mid + small - 1.0) * 1.3));
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(1.0, 1.2, 0.4))), uFarGray) * uFarTint, vec3(0.9, 0.94, 1.0), uFarSnow * smoothstep(0.5, 5.0, vFar.y)); }`)
      .replace('#include <opaque_fragment>', `
      { // 공기: 멀수록, 낮을수록 그쪽 하늘빛에 잠긴다(가까운 것보다 진하고 어두우면 거리가 거꾸로 읽힌다)
        vec3 d = vFar - cameraPosition; float far = length(d);
        vec3 air = skyBase(normalize(vec3(d.x, 0.03 * far, d.z)), uSun) * uTint; air = mix(air, vec3(dot(air, vec3(0.333))), uStorm * 0.8);
        gl_FragColor = vec4(mix(outgoingLight, air, mix(0.34, 0.62, smoothstep(330.0, 620.0, far)) * (1.0 - 0.3 * smoothstep(0.0, 70.0, vFar.y))), 1.0); }`);
  };
  const make = (x: number, z: number, R: number, H: number, seed: number) => {
    const N = Math.round(110 * detail);
    const g = new THREE.PlaneGeometry(R * 2, R * 2, N, N).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [u, v] = [p.getX(i) / R, p.getZ(i) / R];
      const warp = fbm(u * 2 + seed, v * 2, 3) - 0.5;
      const e = Math.max(0, 1 - Math.hypot(u * (1 + warp * 0.5), v + warp * 0.35) * 1.12);
      let ridge = 0, a = 0.55, fx = u * 2.3 + seed, fy = v * 2.3 + seed * 2;
      for (let o = 0; o < 6; o++, a *= 0.5, fx *= 2.05, fy *= 2.05) ridge += a * (1 - Math.abs(noise2(fx, fy) * 2 - 1));
      p.setY(i, H * Math.pow(e, 1.15) * (0.30 + ridge * 0.95) - 2.0);
    }
    g.computeVertexNormals();
    const c = new Float32Array(p.count * 3);
    const [forest, light, rock] = [col('#1f4a1c'), col('#5f8a35'), col('#6e6257')];
    for (let i = 0; i < p.count; i++) {
      const steep = 1 - g.attributes.normal.getY(i);
      const t = fbm(p.getX(i) * 0.13, p.getZ(i) * 0.13, 4);
      const k = forest.clone().lerp(light, t).lerp(rock, THREE.MathUtils.smoothstep(steep + (t - 0.5) * 0.4, 0.42, 0.62));
      c.set([k.r, k.g, k.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    dropDeep(g, -1.99);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, -0.3, z);
    m.layers.enable(1);
    scene.add(m);
  };
  make(185, -350, 125, 78, 3.3);
  make(20, -560, 80, 34, 8.1);
  make(-300, -420, 100, 40, 5.7);
  make(-420, 60, 110, 60, 1.9);
};

// 내 섬 소품: 야자수·바위·오두막·덤불·나무배. 모두 걷는 땅 바깥이라 게임 규칙에는 영향이 없다
export const homeDecor: Decor = ({ h, put, rock, palm, bush }) => {
  ([[-h - 1.35, -h - 1.1, 0, 0.4], [h + 0.35, -h - 2.7, 2, 2.6], [h + 4.4, -h - 1.0, 1, 0.9], [h + 3.9, -h - 3.6, 0, 2.2]] as const).forEach(([x, z, k, ry]) => palm(x, z, k, ry));
  for (const [x, z, s] of [[h + 0.3, -h - 2.0, 0.3], [h + 4.9, -h - 2.2, 0.55], [h + 5.4, -h - 1.4, 0.32], [-h - 2.6, -h - 1.6, 0.55], [-h - 3.2, -h - 0.9, 0.3], [-h - 1.5, h * 0.3, 0.3], [-h - 1.9, h * 0.3 + 0.4, 0.17], [h + 2.7, -h * 0.3, 0.4], [h + 7.6, -h - 6.4, 1.1], [h + 1.0, -h - 7.2, 0.75], [h + 9.0, -h - 5.6, 0.6], [-h - 6, -h - 5.5, 1.3], [-h - 7.3, -h - 4.7, 0.7], [h * 0.3, -h - 2.3, 0.16], [-h * 0.5, -h - 1.35, 0.1]]) rock(x, z, s);
  const hut = put(hutModel(), h + 2.35, -h - 1.75, -0.32);
  // 나룻배·탐험선은 모든 밭 섬이 같이 쓰는 farmBoats(biomes.ts)가 놓는다
  [[h + 0.95, -h - 1.5, 0.9], [h + 3.7, -h - 0.75, 0.8], [h + 3.95, -h - 1.6, 1.05], [-h - 0.75, -h - 1.55, 0.85], [-h - 1.95, -h - 0.55, 0.7], [h + 1.0, -h * 0.3, 0.6], [h + 0.9, -h - 3.3, 0.8]].forEach(([x, z, s], i) => bush(x, z, s, i));
  return { blockers: [hut] };
};
