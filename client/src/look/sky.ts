import * as THREE from 'three';
import { LITE } from './lite';
import look from '../../../data/look.json';
import { labCloud, labDome } from './lab';
import { rng, shared, skyGLSL } from './common';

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
uniform sampler3D uNoise; uniform vec3 uSun; varying vec2 vUv;
${skyGLSL}
const float R = 900.0; const float LO = 1.15; const float HI = 4.3;
float shell(vec3 d, float h){ float b = R * d.y; return -b + sqrt(b * b + 2.0 * R * h + h * h); }
float density(vec3 p, bool fine){
  float alt = length(p + vec3(0.0, R, 0.0)) - R;
  float h = (alt - LO) / (HI - LO);
  if (h < 0.0 || h > 1.0) return 0.0;
  float big = texture(uNoise, vec3(p.xz * 0.021, 0.37)).r;
  float cover = smoothstep(0.42, 0.66, big);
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
      vec3 amb = mix(vec3(0.30, 0.34, 0.47), vec3(0.50, 0.60, 0.80), h);
      vec3 col = vec3(1.0, 0.78, 0.55) * 1.7 * direct * powder * phase + amb * 0.6;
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

// 구름은 한 번만 정성껏 그려 그림으로 저장하고, 매 프레임에는 그 그림을 천천히 돌려 쓴다
export const createSky = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, q: { sky: number; cloudSteps: number }) => {
  const [W, H] = [q.sky, q.sky / 4];
  const target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    defines: { STEPS: q.cloudSteps },
    uniforms: { uNoise: { value: cloudNoise() }, uSun: shared.uSun },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: labCloud(bakeFrag), depthTest: false, depthWrite: false,
  }));
  quad.frustumCulled = false;
  const qs = new THREE.Scene();
  qs.add(quad);
  const qc = new THREE.Camera();

  const uniforms = { uClouds: { value: target.texture }, uSpin: { value: 0 }, ...shared };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, defines: LITE ? { LITE: 1 } : {}, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }', // 늘 가장 먼 곳
    fragmentShader: labDome(/* glsl */ `
      uniform sampler2D uClouds; uniform float uSpin; uniform vec3 uSun, uTint; uniform float uTime, uStorm, uBow, uFlash; varying vec3 vD;
      ${skyGLSL}
      float dots(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float lump(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(dots(i), dots(i + vec2(1.0, 0.0)), f.x), mix(dots(i + vec2(0.0, 1.0)), dots(i + vec2(1.0, 1.0)), f.x), f.y); }
      // 폭풍섬: 낮게 깔려 흘러가는 비구름. 물가 쪽 하늘에만 빛이 새어 든다
      vec3 stormy(vec3 c, vec3 d, float s){
        vec2 p = d.xz / (abs(d.y) + 0.14) * 1.2 + vec2(uTime * 0.03, 0.0);
        float n = 0.0, k = 0.5;
        for (int i = 0; i < 4; i++) { n += k * lump(p); p = p * 2.07 + 11.0; k *= 0.5; }
        vec3 roof = mix(vec3(0.035, 0.05, 0.08), vec3(0.42, 0.49, 0.58), smoothstep(0.22, 0.78, n));
        roof = mix(roof, mix(vec3(0.44, 0.54, 0.62), vec3(1.2, 0.86, 0.5), pow(s, 4.0)), exp(-max(d.y, 0.0) * 11.0) * 0.85);
        c = mix(c, roof, smoothstep(0.75 - uStorm * 0.75, 1.0 - uStorm * 0.75, n));
        c += vec3(0.5, 0.56, 0.8) * uFlash * (0.25 + n);
        // 무지개: 안쪽 보라에서 바깥쪽 빨강까지
        float a = acos(clamp(dot(d, normalize(vec3(0.34, -0.14, -0.93))), -1.0, 1.0)), t = (a - 0.56) / 0.07;
        vec3 hue = clamp(vec3(1.5 - abs(t - 1.0) * 2.6, 1.35 - abs(t - 0.55) * 3.2, 1.4 - abs(t - 0.18) * 3.4), 0.0, 1.0);
        return c + hue * smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.85, 1.0, t)) * smoothstep(-0.01, 0.06, d.y) * uBow;
      }
      void main(){
        vec3 d = normalize(vD);
        vec3 c = skyBase(d, uSun);
        float s = dot(d, uSun);
        vec2 cu = skyUv(d) + vec2(uSpin, 0.0), e = 1.3 / vec2(textureSize(uClouds, 0));
        #ifdef LITE
        vec4 cl = textureLod(uClouds, cu, 0.0);
        #else
        vec4 cl = textureLod(uClouds, cu, 0.0) * 0.28 + 0.12 * (textureLod(uClouds, cu + vec2(e.x, 0.0), 0.0) + textureLod(uClouds, cu - vec2(e.x, 0.0), 0.0) + textureLod(uClouds, cu + vec2(0.0, e.y), 0.0) + textureLod(uClouds, cu - vec2(0.0, e.y), 0.0))
          + 0.06 * (textureLod(uClouds, cu + e, 0.0) + textureLod(uClouds, cu - e, 0.0) + textureLod(uClouds, cu + vec2(e.x, -e.y), 0.0) + textureLod(uClouds, cu + vec2(-e.x, e.y), 0.0));
        #endif
        c += vec3(1.0, 0.86, 0.62) * smoothstep(0.99935, 0.9998, s) * 22.0;
        c = c * (1.0 - cl.a) + cl.rgb;
        if (uStorm > 0.0) c = stormy(c, d, max(s, 0.0));
        c *= uTint;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`),
  }));
  dome.renderOrder = 10; // 땅과 물건을 먼저 그려, 가려진 하늘은 계산하지 않는다
  dome.frustumCulled = false;
  scene.add(dome);

  // 하늘빛으로 물체를 비추는 주변광. 장소 분위기가 바뀌면 다시 만든다
  let light: THREE.WebGLRenderTarget | null = null;
  const pm = new THREE.PMREMGenerator(renderer); // 하나를 계속 쓴다. 섬을 옮길 때마다 새로 만들면 셰이더를 다시 준비하느라 멈칫한다
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(dome.geometry, dome.material));
  const relight = (early = false) => {
    if (tile < nx * ny && !early) return;
    light?.dispose(); // 그림만 지우면 그래픽 메모리에 남으므로 그린 판째로 지운다
    light = pm.fromScene(env, 0.02, 1, 1000);
    scene.environment = light.texture;
    scene.environmentIntensity = look.envPower;
  };
  const [nx, ny] = [8, 4];
  let tile = 0;
  renderer.initRenderTarget(target);
  relight(true); // 구름은 아직 없지만 주변광이 있어야 셰이더를 한 번만 준비한다. 다 그리면 다시 만든다
  const bakeStep = () => {
    if (tile >= nx * ny) return 1;
    const [w, h] = [W / nx, H / ny];
    const keep = renderer.autoClear;
    renderer.autoClear = false;
    target.scissorTest = true;
    target.scissor.set((tile % nx) * w, Math.floor(tile / nx) * h, w, h);
    target.viewport.set(0, 0, W, H);
    renderer.setRenderTarget(target);
    renderer.render(qs, qc);
    renderer.setRenderTarget(null);
    renderer.autoClear = keep;
    if (++tile === nx * ny) {
      relight();
      quad.geometry.dispose();
    }
    return tile / (nx * ny);
  };
  return { dome, uniforms, bakeStep, relight };
};
