import * as THREE from 'three';
import { LITE } from './lite';
import look from '../../../data/look.json';
import { copyLook, type Look, type LookId } from '../../../shared/day';
import { cloudGLSL, now, rng, shared, skyGLSL, sunDir } from './common';

// 구름용 3차원 무늬(뭉게뭉게한 세포 무늬). 사방으로 이어진다
const cloudNoise = (size = 48) => {
  const r = rng(21);
  const layers = [4, 8, 16].map((n) => ({ n, p: Float32Array.from({ length: n * n * n * 3 }, () => r()) }));
  const worley = (l: { n: number; p: Float32Array }, x: number, y: number, z: number) => {
    const n = l.n;
    const [fx, fy, fz] = [x * n, y * n, z * n];
    const [ix, iy, iz] = [Math.floor(fx), Math.floor(fy), Math.floor(fz)];
    let best = 9;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const o = (((iz + k + n) % n) * n * n + ((iy + j + n) % n) * n + ((ix + i + n) % n)) * 3;
      const [dx, dy, dz] = [ix + i + l.p[o] - fx, iy + j + l.p[o + 1] - fy, iz + k + l.p[o + 2] - fz];
      best = Math.min(best, dx * dx + dy * dy + dz * dz);
    }
    return 1 - Math.min(1, Math.sqrt(best));
  };
  const d = new Uint8Array(size ** 3 * 2);
  for (let z = 0, i = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const w = layers.map((l) => worley(l, x / size, y / size, z / size));
    d[i++] = (w[0] * 0.62 + w[1] * 0.26 + w[2] * 0.12) * 255;
    d[i++] = (w[1] * 0.6 + w[2] * 0.4) * 255;
  }
  const t = new THREE.Data3DTexture(d, size, size, size);
  t.format = THREE.RGFormat;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
};

const bakeFrag = /* glsl */ `
precision highp float; precision highp sampler3D;
uniform sampler3D uNoise; uniform vec3 uSun, uLit, uCloudLow, uCloudHigh; uniform vec2 uCover; uniform float uClear; varying vec2 vUv;
${skyGLSL}
const float R = 900.0; const float LO = 1.15; const float HI = 4.3;
float shell(vec3 d, float h){ float b = R * d.y; return -b + sqrt(b * b + 2.0 * R * h + h * h); }
float density(vec3 p, bool fine){
  float alt = length(p + vec3(0.0, R, 0.0)) - R;
  float h = (alt - LO) / (HI - LO);
  if (h < 0.0 || h > 1.0) return 0.0;
  float big = texture(uNoise, vec3(p.xz * 0.021, 0.37)).r;
  float cover = smoothstep(uCover.x, uCover.y, big - uClear * (1.0 - smoothstep(4.0, 15.0, length(p.xz))));
  float top = mix(0.18, 1.0, cover);
  float shape = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(top * 0.45, top, h));
  float n = texture(uNoise, p * vec3(0.085, 0.11, 0.085)).r;
  float d = n * shape - mix(0.72, 0.34, cover);
  if (d < 0.0) return 0.0;
  if (fine) d -= (1.0 - texture(uNoise, p * 0.42).g) * 0.13 + (1.0 - texture(uNoise, p * 1.35).g) * 0.05;
  return clamp(d * 5.0, 0.0, 1.0);
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  float az = (vUv.x - 0.5) * 6.2831853;
  float y = max(vUv.y * vUv.y, 0.0004);
  float c = sqrt(max(1.0 - y * y, 0.0));
  vec3 d = vec3(cos(az) * c, y, sin(az) * c);
  float t0 = shell(d, LO), t1 = min(shell(d, HI), t0 + 26.0);
  float dt = (t1 - t0) / float(STEPS);
  float t = t0 + dt * (0.25 + 0.5 * hash(gl_FragCoord.xy));
  float mu = dot(d, uSun);
  float phase = 0.55 + 1.5 * pow(max(mu, 0.0), 6.0) + 2.2 * pow(max(mu, 0.0), 40.0);
  float T = 1.0; vec3 L = vec3(0.0); float depth = 0.0, wsum = 0.0;
  for (int i = 0; i < STEPS; i++){
    vec3 p = d * t;
    float den = density(p, true);
    if (den > 0.0){
      float od = 0.0;
      for (int j = 1; j <= 5; j++) od += density(p + uSun * float(j) * float(j) * 0.045, j < 3) * float(j) * 0.09;
      float direct = exp(-od * 5.5) + 0.28 * exp(-od * 1.3);
      float powder = 1.0 - 0.55 * exp(-den * 5.0);
      float h = clamp((p.y + dot(p.xz, p.xz) / (2.0 * R) - LO) / (HI - LO), 0.0, 1.0);
      vec3 amb = mix(uCloudLow, uCloudHigh, h);
      vec3 col = uLit * direct * powder * phase + amb * 0.6;
      float a = 1.0 - exp(-den * dt * 9.0);
      L += T * a * col; depth += T * a * t; wsum += T * a;
      T *= 1.0 - a;
      if (T < 0.01) break;
    }
    t += dt;
  }
  float far = wsum > 0.0 ? depth / wsum : 0.0;
  float fade = exp(-far * 0.010) ;
  float a = (1.0 - T) * mix(0.5, 1.0, fade) * smoothstep(0.0, 0.035, y);
  vec3 col = wsum > 0.0 ? L / wsum : vec3(0.0);
  col = mix(skyBase(normalize(vec3(d.x, 0.02, d.z)), uSun) * 1.05, col, fade);
  gl_FragColor = vec4(col * a, a);
}`;

// 구름은 시간대마다 한 번만 정성껏 그려 그림으로 저장하고, 매 프레임에는 그 그림을 천천히 돌려 쓴다.
// 그림은 두 장만 둔다: 지금 보이는 것과 다음에 올 것. 다음 것은 보이지 않는 동안 조금씩 그린다
export const createSky = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, q: { sky: number; cloudSteps: number }) => {
  const [W, H] = [q.sky, q.sky / 4], [nx, ny] = look.bakeGrid, all = nx * ny;
  const slots = [0, 1].map(() => ({ id: '' as LookId | '', tile: 0, target: new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping }) }));
  const paintOf = { now: copyLook('sunset') }, one = (k: keyof Look) => ({ get value() { return paintOf.now[k]; } }), bakeSun = new THREE.Vector3();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    defines: { STEPS: q.cloudSteps },
    uniforms: {
      uNoise: { value: cloudNoise() }, uSun: { value: bakeSun }, uUp: { value: 1 }, uLit: one('cloudLit'), uCloudLow: one('cloudLow'), uCloudHigh: one('cloudHigh'), uCover: one('cover'), uClear: one('clear'),
      uZenith: one('zenith'), uMid: one('mid'), uHorizon: one('horizon'), uGlow: one('glow'), uLow: one('low'), uHalo: one('halo'), uSunGlow: one('sunGlow'), uSunAmount: one('sunAmount'),
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: bakeFrag, depthTest: false, depthWrite: false,
  }));
  quad.frustumCulled = false;
  const qs = new THREE.Scene();
  qs.add(quad);
  const qc = new THREE.Camera();

  const uniforms = { uClouds: { value: slots[0].target.texture }, uClouds2: { value: slots[1].target.texture }, uCloudMix: { value: 0 }, uSpin: { value: 0 }, ...shared };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, defines: LITE ? { LITE: 1 } : {}, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }', // 늘 가장 먼 곳
    fragmentShader: /* glsl */ `
      uniform float uSpin; uniform vec3 uSun, uTint, uDisc; uniform vec2 uDiscSize; uniform float uTime, uStorm, uBow, uFlash, uStars, uMoon, uDim; varying vec3 vD;
      ${skyGLSL} ${cloudGLSL}
      float dots(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float lump(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(dots(i), dots(i + vec2(1.0, 0.0)), f.x), mix(dots(i + vec2(0.0, 1.0)), dots(i + vec2(1.0, 1.0)), f.x), f.y); }
      // 폭풍섬: 낮게 깔려 흘러가는 비구름. 물가 쪽 하늘에만 빛이 새어 든다
      vec3 stormy(vec3 c, vec3 d, float s){
        vec2 p = d.xz / (abs(d.y) + 0.14) * 1.2 + vec2(uTime * 0.03, 0.0);
        float n = 0.0, k = 0.5;
        for (int i = 0; i < 4; i++) { n += k * lump(p); p = p * 2.07 + 11.0; k *= 0.5; }
        vec3 roof = mix(vec3(0.035, 0.05, 0.08), vec3(0.42, 0.49, 0.58), smoothstep(0.22, 0.78, n));
        roof = mix(roof, mix(vec3(0.44, 0.54, 0.62), vec3(1.2, 0.86, 0.5), pow(s, 4.0) * uUp), exp(-max(d.y, 0.0) * 11.0) * 0.85);
        c = mix(c, roof * uDim, smoothstep(0.75 - uStorm * 0.75, 1.0 - uStorm * 0.75, n));
        c += vec3(0.5, 0.56, 0.8) * uFlash * (0.25 + n);
        // 무지개: 안쪽 보라에서 바깥쪽 빨강까지
        float a = acos(clamp(dot(d, normalize(vec3(0.34, -0.14, -0.93))), -1.0, 1.0)), t = (a - 0.56) / 0.07;
        vec3 hue = clamp(vec3(1.5 - abs(t - 1.0) * 2.6, 1.35 - abs(t - 0.55) * 3.2, 1.4 - abs(t - 0.18) * 3.4), 0.0, 1.0);
        return c + hue * uDim * smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.85, 1.0, t)) * smoothstep(-0.01, 0.06, d.y) * uBow;
      }
      void main(){
        vec3 d = normalize(vD);
        vec3 c = skyBase(d, uSun);
        float s = dot(d, uSun);
        vec2 cu = skyUv(d) + vec2(uSpin, 0.0), e = 1.3 / vec2(textureSize(uClouds, 0));
        #ifdef LITE
        vec4 cl = cloudAt(cu, 0.0);
        #else
        vec4 cl = cloudAt(cu, 0.0) * 0.28 + 0.12 * (cloudAt(cu + vec2(e.x, 0.0), 0.0) + cloudAt(cu - vec2(e.x, 0.0), 0.0) + cloudAt(cu + vec2(0.0, e.y), 0.0) + cloudAt(cu - vec2(0.0, e.y), 0.0))
          + 0.06 * (cloudAt(cu + e, 0.0) + cloudAt(cu - e, 0.0) + cloudAt(cu + vec2(e.x, -e.y), 0.0) + cloudAt(cu + vec2(-e.x, e.y), 0.0));
        #endif
        // 해와 달. 달에는 얼룩이 있다
        c += uDisc * smoothstep(uDiscSize.x, uDiscSize.y, s) * min(uUp * 3.0, 1.0) * (uMoon > 0.5 ? 0.72 + 0.5 * lump(d.xy * 60.0 + 3.0) : 1.0);
        if (uStars > 0.02) { // 별과 은하수
          vec3 q = d * 260.0, i = floor(q); float h = fract(sin(dot(i, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float way = exp(-pow(dot(d, normalize(vec3(0.62, 0.42, 0.66))) * 3.2, 2.0)), dust = lump(d.xy * 7.0 + d.z * 5.0) * 0.6 + lump(d.xy * 19.0 - d.z * 13.0) * 0.4;
          vec3 night = vec3(0.75, 0.88, 1.1) * step(0.992 - way * 0.02, h) * smoothstep(0.36, 0.0, length(fract(q) - 0.5)) * (0.5 + 2.6 * fract(h * 517.0)) * smoothstep(0.01, 0.2, d.y);
          night += vec3(0.05, 0.075, 0.13) * way * smoothstep(0.25, 0.9, dust) * smoothstep(0.0, 0.25, d.y);
          c += night * uStars * uStars;
        }
        c = c * (1.0 - cl.a) + cl.rgb;
        if (uStorm > 0.0) c = stormy(c, d, max(s, 0.0));
        c *= uTint;
        gl_FragColor = vec4(c, 0.0); // 투명도 칸에는 "앞의 물건"을 적는다. 하늘과 물은 0(view.ts의 번짐이 읽는다)
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = 10; // 땅과 물건을 먼저 그려, 가려진 하늘은 계산하지 않는다
  dome.frustumCulled = false;
  scene.add(dome);

  // 하늘빛으로 물체를 비추는 주변광. 장소나 시각이 바뀌면 다시 만든다
  let light: THREE.WebGLRenderTarget | null = null;
  const pm = new THREE.PMREMGenerator(renderer); // 하나를 계속 쓴다. 섬을 옮길 때마다 새로 만들면 셰이더를 다시 준비하느라 멈칫한다
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(dome.geometry, dome.material));
  // 아래쪽은 하늘이 아니라 땅에서 되비친 빛이다. 수평선 색을 그대로 두면 물건의 아래가 위보다 밝아진다
  const bounce = new THREE.Color(), ground = new THREE.Mesh(new THREE.SphereGeometry(800, 24, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uBounce: { value: bounce } }, side: THREE.BackSide, transparent: true, depthWrite: false,
    vertexShader: 'varying float vY; void main(){ vY = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uBounce; varying float vY; void main(){ gl_FragColor = vec4(uBounce, smoothstep(0.0, -0.3, vY)); }',
  }));
  ground.renderOrder = 11;
  env.add(ground);
  const relight = () => {
    const k = (now.power * shared.uUp.value * sunDir.y) / Math.PI;
    bounce.setRGB(...([0, 1, 2].map((i) => ((now.fieldLo[i] + now.fieldHi[i] + now.sandLo[i] + now.sandHi[i]) / 4) * (now.sun[i] * k + (now.zenith[i] + now.mid[i] + now.horizon[i]) / 3)) as [number, number, number]));
    light = pm.fromScene(env, 0.02, 1, 1000);
    scene.environment = light.texture;
    // 다음부터는 같은 판에 다시 그린다. 새 판을 주면 모든 재질을 다시 확인하느라 멈칫한다
    (pm as unknown as { _allocateTarget: () => THREE.WebGLRenderTarget })._allocateTarget = () => light!;
  };
  for (const s of slots) renderer.initRenderTarget(s.target);
  relight(); // 구름은 아직 없지만 주변광이 있어야 셰이더를 한 번만 준비한다. 다 그리면 다시 만든다
  const slotOf = (id: LookId) => slots.find((s) => s.id === id);
  let seen: (typeof slots)[number][] = []; // 지금 화면에 보이는 그림
  // 그 시간대의 하늘을 그릴 자리를 잡는다. 화면이 가려진 때(hidden)가 아니면 지금 보이는 그림은 건드리지 않는다
  const prepare = (ids: LookId[], hidden = false) => {
    for (const id of ids) {
      if (slotOf(id)) continue;
      const free = slots.filter((x) => !ids.includes(x.id as LookId)), s = free.find((x) => !seen.includes(x)) ?? (hidden ? free[0] : null);
      if (s) [s.id, s.tile] = [id, 0];
    }
  };
  // 한 칸을 그린다. 그릴 것이 없으면 false
  const bake = (id: LookId) => {
    const s = slotOf(id);
    if (!s || s.tile === all) return false;
    if (s.tile === 0) paintOf.now = copyLook(id), bakeSun.fromArray(paintOf.now.dir).normalize();
    const [w, h] = [W / nx, H / ny], { target, tile } = s, keep = renderer.autoClear;
    renderer.autoClear = false;
    target.texture.generateMipmaps = tile === all - 1; // 작은 그림들은 다 그린 뒤 한 번만 만든다
    target.scissorTest = true;
    target.scissor.set((tile % nx) * w, Math.floor(tile / nx) * h, w, h);
    target.viewport.set(0, 0, W, H);
    renderer.setRenderTarget(target);
    renderer.render(qs, qc);
    renderer.setRenderTarget(null);
    renderer.autoClear = keep;
    s.tile++;
    return true;
  };
  const done = (id: LookId) => (slotOf(id)?.tile ?? 0) / all, ready = (id: LookId) => done(id) === 1;
  // 두 시간대를 섞어 보여 주고 섞은 정도를 돌려준다(보여 줄 것이 없으면 -1). 늦게 그려진 그림은 갑자기 바뀌지 않고 서서히 겹친다
  let m = 0;
  const show = (from: LookId, to: LookId, k: number, ease: number) => {
    const [a, b] = [ready(from) ? slotOf(from)! : null, ready(to) ? slotOf(to)! : null];
    if (!a && !b) return -1;
    m = a === b || !b ? 0 : !a ? 1 : m + Math.max(-ease, Math.min(ease, k - m));
    seen = m === 0 ? [a!] : m === 1 ? [b!] : [a!, b!];
    uniforms.uClouds.value = seen[0].target.texture;
    uniforms.uClouds2.value = seen.at(-1)!.target.texture;
    uniforms.uCloudMix.value = seen.length > 1 ? m : 0;
    return m;
  };
  return { dome, uniforms, bake, relight, prepare, show, ready, done };
};
