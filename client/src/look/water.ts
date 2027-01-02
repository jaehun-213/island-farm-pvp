import * as THREE from 'three';
import { LITE } from './lite';
import look from '../../../data/look.json';
import { cloudGLSL, now, shared, skyGLSL, swash, swashGLSL } from './common';

// 큰 물결 6개: 방향 xy, 파장, 높이. 셰이더와 배(rise)가 같은 표를 쓴다. 방향과 길이를 고루 섞고, 물마루마다 옆으로 휘고 끊겨(BEND) 긴 줄이 되풀이되지 않는다
const WAVES = [[0.42, 0.91, 34.0, 0.40], [-0.64, 0.77, 21.0, 0.26], [0.93, 0.36, 13.5, 0.15], [-0.97, 0.22, 8.3, 0.085], [0.18, -0.98, 5.3, 0.045], [0.71, 0.70, 3.4, 0.024]], BEND = [1.15, 0.37, 0.45];
const waves = /* glsl */ `
// x=높이, yz=기울기
vec3 swell(vec2 p, float t, float amp){
  vec3 o = vec3(0.0);
  vec4 w[6];
  ${WAVES.map((w, i) => `w[${i}] = vec4(${w.map((x) => x.toFixed(3))});`).join(' ')}
  for (int i = 0; i < 6; i++){
    float k = 6.2831853 / w[i].z, f = float(i);
    vec2 side = vec2(-w[i].y, w[i].x);
    float across = dot(side, p) * k * ${BEND[1]} + f * 2.1 + t * 0.11, bend = sin(across);
    float ph = dot(w[i].xy, p) * k - t * sqrt(9.8 * k) * 0.75 + bend * ${BEND[0]};
    float s = 0.5 + 0.5 * sin(ph), high = w[i].w * (1.0 - ${BEND[2]} + ${BEND[2]} * sin(across * 1.73 + 1.3));
    o.x += high * (s * s * 2.0 - 0.75);
    o.yz += (w[i].xy + side * cos(across) * ${(BEND[0] * BEND[1]).toFixed(4)}) * high * k * 2.0 * s * cos(ph);
  }
  return o * amp;
}
// 해안으로 밀려오는 파도: 해안까지 거리 d를 따라 다가오며 앞면이 가팔라진다
vec3 breaker(float d, vec2 p, float t){ // x: 높이, y: 물마루에 얼마나 가까운가, z: 물마루가 지나간 뒤의 시간
  float set = 0.62 + 0.38 * sin(p.x * 0.21 + p.y * 0.17 + t * 0.13);
  float ph = d / 8.5 + t * 0.105 + sin(p.x * 0.16) * 0.10 + sin(p.y * 0.19 + 1.0) * 0.10;
  float x = fract(ph);
  float c = x < 0.30 ? smoothstep(0.0, 0.30, x) : 1.0 - smoothstep(0.30, 1.0, x);
  c = c * c;
  return vec3(c * set * 0.62 * smoothstep(1.2, 5.0, d) * (1.0 - smoothstep(9.0, 24.0, d)), c * set, x);
}
float shore(sampler2D m, vec2 p, float size){
  vec2 q = clamp(p, -0.5 * size, 0.5 * size); // 그림 밖은 가장자리 값에 더 나간 거리를 더한다. 뚝 끊기면 바다에 접힌 줄이 생긴다
  return max(texture2D(m, q / size + 0.5).g + length(p - q), length(p) - size * 0.5);
}`;
// 위 셰이더가 그리는 물의 높이를 그대로 계산한다. edge: 해안까지 거리를 알려 주는 함수
const rise = (x: number, z: number, t: number, edge: (x: number, z: number) => number, size: number) => {
  const [a, b] = [x, z].map((v) => THREE.MathUtils.clamp(v, -size / 2, size / 2)), d = Math.max(edge(a, b) + Math.hypot(x - a, z - b), Math.hypot(x, z) - size / 2), step = THREE.MathUtils.smoothstep;
  let y = 0;
  WAVES.forEach(([a, b, long, high], i) => {
    const k = (Math.PI * 2) / long, across = (a * z - b * x) * k * BEND[1] + i * 2.1 + t * 0.11;
    y += high * (1 - BEND[2] + BEND[2] * Math.sin(across * 1.73 + 1.3)) * ((0.5 + 0.5 * Math.sin((a * x + b * z) * k - t * Math.sqrt(9.8 * k) * 0.75 + Math.sin(across) * BEND[0])) ** 2 * 2 - 0.75);
  });
  const ph = d / 8.5 + t * 0.105 + Math.sin(x * 0.16) * 0.1 + Math.sin(z * 0.19 + 1) * 0.1, u = ph - Math.floor(ph);
  const crest = (u < 0.3 ? step(u, 0, 0.3) : 1 - step(u, 0.3, 1)) ** 2 * (0.62 + 0.38 * Math.sin(x * 0.21 + z * 0.17 + t * 0.13));
  return y * (0.03 + 0.97 * step(d, 2, 26)) + crest * 0.62 * step(d, 1.2, 5) * (1 - step(d, 9, 24)) + swash(x, z, t) * (1 - step(d, 1.5, 3.2));
};

export const createWater = (level: number, clouds: Record<string, THREE.IUniform>, pattern: THREE.Texture, detail: number) => {
  // 가까울수록 촘촘한 둥근 그물
  const [rings, segs] = [Math.round(150 * detail), Math.round(176 * detail)];
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const r = 6 * (Math.exp((i / rings) * 5) - 1);
    for (let j = 0; j < segs; j++) pos.push(Math.cos((j / segs) * Math.PI * 2) * r, 0, Math.sin((j / segs) * Math.PI * 2) * r);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
    const [a, b] = [i * segs + j, i * segs + ((j + 1) % segs)];
    idx.push(a, b, a + segs, b, b + segs, a + segs);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const uniforms = { ...shared, uClouds: clouds.uClouds, uClouds2: clouds.uClouds2, uCloudMix: clouds.uCloudMix, uSpin: clouds.uSpin, uPattern: { value: pattern }, uLand: { value: null as THREE.Texture | null }, uLandSize: { value: 1 }, uLevel: { value: level }, uMirror: { value: null as THREE.Texture | null }, uMirrorOn: { value: 0 }, uMirrorMat: { value: new THREE.Matrix4() } };
  const mat = new THREE.ShaderMaterial({
    uniforms, defines: LITE ? { LITE: 1 } : {}, transparent: true, depthWrite: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, // 색은 보통처럼 섞고, "앞의 물건" 표시는 지운다
    vertexShader: /* glsl */ `
      uniform float uTime; uniform sampler2D uLand; uniform float uLandSize; uniform mat4 uMirrorMat; varying vec4 vM; varying vec3 vW; varying vec2 vP; varying float vH; varying float vAmp;
      ${waves} ${swashGLSL}
      void main(){
        vec2 p = position.xz;
        float d = shore(uLand, p, uLandSize);
        vAmp = mix(0.03, 1.0, smoothstep(2.0, 26.0, d));
        vec3 s = swell(p, uTime, vAmp);
        s.x += breaker(d, p, uTime).x + swash(p, uTime).x * (1.0 - smoothstep(1.5, 3.2, d));
        vH = s.x; vP = p;
        vec4 w = modelMatrix * vec4(p.x, s.x, p.y, 1.0);
        vW = w.xyz; vM = uMirrorMat * w;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uLandSize, uLevel, uSpin; uniform vec4 uWake, uPlop; uniform sampler2D uLand, uPattern; uniform vec3 uSun, uSunColor, uTint, uShallow, uWaterMid, uDeep, uCap, uFoam; uniform vec2 uTight; uniform float uSpark, uRipples; uniform float uStorm; uniform sampler2D uMirror; uniform float uMirrorOn; varying vec4 vM;
      varying vec3 vW; varying vec2 vP; varying float vH; varying float vAmp;
      ${waves} ${swashGLSL} ${skyGLSL} ${cloudGLSL}
      vec2 ripple(vec2 p, float s, vec2 v){ return texture2D(uPattern, p * s + v * uTime).rg * 2.0 - 1.0; }
      void main(){
        vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam / dist;
        vec2 inside = clamp(vP, -0.5 * uLandSize, 0.5 * uLandSize);
        float depth = max(vW.y - texture2D(uLand, inside / uLandSize + 0.5).r + length(vP - inside), 0.0);
        vec3 sw = swell(vP, uTime, vAmp);
        float d0 = shore(uLand, vP, uLandSize), b0 = 0.0; vec3 br = vec3(0.0);
        if (d0 < 25.0) {
          br = breaker(d0, vP, uTime); b0 = br.x;
          #ifndef LITE
          sw.y += (breaker(shore(uLand, vP + vec2(0.3, 0.0), uLandSize), vP + vec2(0.3, 0.0), uTime).x - b0) / 0.3;
          sw.z += (breaker(shore(uLand, vP + vec2(0.0, 0.3), uLandSize), vP + vec2(0.0, 0.3), uTime).x - b0) / 0.3;
          #endif
        }
        // 잔물결 세 겹
        vec2 g = ripple(vP, 0.035, vec2(0.006, 0.010)) * 0.34 + ripple(vP.yx, 0.09, vec2(-0.017, 0.013)) * 0.30 + ripple(vP, 0.31, vec2(0.035, -0.05)) * 0.20;
        // 바람이 훑는 자리: 잔물결이 이는 곳과 잔잔한 곳이 크고 작은 얼룩으로 섞인다. 먼바다가 한 가지 줄무늬로 되풀이되지 않는다
        vec2 far2 = mat2(0.86, 0.51, -0.51, 0.86) * vP;
        float gust = texture2D(uPattern, far2 * vec2(0.0031, 0.0052) + uTime * 0.0006).a * 0.6 + texture2D(uPattern, far2.yx * vec2(0.0113, 0.0079) - uTime * 0.0011).a * 0.4;
        gust = smoothstep(0.36, 0.64, gust);
        g *= mix(1.0, 0.45 + 1.0 * gust, vAmp);
        sw.yz *= mix(1.0, mix(0.55, 1.1, gust), smoothstep(30.0, 160.0, dist));
        g *= uRipples * mix(0.42, 0.72, vAmp) * smoothstep(0.0, 0.5, depth + 0.12);
        // 물에 떨어진 자리에서 퍼지는 동그란 물결
        float age = uTime - uPlop.z, stir = 0.0;
        if (uPlop.w * step(0.0, age) > 0.0 && age < 6.0) {
          vec2 o = vP - uPlop.xy; float r = length(o) + 0.001, front = age * 0.62;
          g += o / r * sin((r - front) * 26.0 / (1.0 + age * 0.45)) * exp(-pow((r - front * 0.75) / (0.07 + age * 0.24), 2.0) - age * 0.8) * uPlop.w * 3.2;
          stir = uPlop.w * (1.0 - smoothstep(0.03, 0.2 + age * 0.1, r)) * (1.0 - smoothstep(0.3, 5.5, age));
        }
        float farK = exp(-dist * 0.004);
        vec3 N = normalize(vec3(-sw.y - g.x * mix(0.55, 1.0, farK), 1.0, -sw.z - g.y * mix(0.55, 1.0, farK)));
        // 비스듬히 볼 때 등 돌린 물결은 앞 물결에 가려 보이지 않는다. 뚝 자르면 조각난 얼룩이 생겨, 보이는 쪽으로 부드럽게 돌려세운다
        float nv = dot(N, V), seen = 0.5 * (nv + sqrt(nv * nv + 0.012));
        N = normalize(N + V * (seen - nv)); nv = min(seen, 1.0);
        // 한 화소에 든 수많은 잔물결의 평균 반사(거친 수면의 프레넬). 거울 같은 식을 그대로 쓰면 반사가 흑백으로 갈린다
        float F = 0.02 + 0.98 * pow(1.0 - nv, 3.6) / 1.9;
        vec3 R = reflect(-V, N); R.y = 0.5 * (R.y + sqrt(R.y * R.y + 0.006)); R = normalize(R);
        vec4 cl = cloudAt(skyUv(R) + vec2(uSpin, 0.0), mix(9.0, 6.8, farK)); // 잔물결이 여러 방향의 하늘을 섞어 비추므로 흐린 구름 그림을 읽는다. 또렷하면 조각난 얼룩이 된다
        vec3 refl = min((skyBase(R, uSun) * (1.0 - cl.a) + cl.rgb) * 0.80, uCap);
        if (uMirrorOn > 0.5) {
          vec2 ahead = normalize(-V.xz); // 물결이 기운 쪽을 화면의 가로·세로로 옮긴다
          vec4 mir = texture2D(uMirror, clamp(vM.xy / vM.w + vec2(dot(N.xz, vec2(-ahead.y, ahead.x)) * 0.10, -dot(N.xz, ahead) * 0.16), 0.002, 0.998));
          refl = mix(refl, mir.rgb / max(mir.a, 0.001), clamp(mir.a, 0.0, 1.0));
        }
        // 물속 색: 얕으면 옥빛, 깊으면 남색
        vec3 body = mix(uShallow, uWaterMid, smoothstep(0.2, 2.4, depth));
        body = mix(body, uDeep, smoothstep(1.6, 6.0, depth) * 0.92);
        // 물마루에 햇빛이 비쳐 드는 효과
        float back = pow(max(dot(-V, normalize(vec3(uSun.x, 0.12, uSun.z))), 0.0), 3.0) * uUp;
        float crest = smoothstep(0.05, 0.75, vH);
        body += uShallow * 0.75 * (crest * (0.25 + 0.95 * back) * vAmp + smoothstep(0.10, 0.5, b0) * (0.35 + 0.9 * back));
        body *= 0.86 + 0.25 * N.y;
        // 시선이 닿을 바닥의 깊이까지 본다. 바로 아래만 보면 비탈이 꺾여 내려가는 곳에서 바닥이 가로줄로 끊겨 보인다
        vec2 hit = vP - V.xz / max(V.y, 0.25) * min(depth, 2.0) * 1.8;
        float reach = max(depth, vW.y - texture2D(uLand, clamp(hit, -0.5 * uLandSize, 0.5 * uLandSize) / uLandSize + 0.5).r);
        float alpha = max(1.0 - exp(-reach / max(V.y, 0.35) * 0.85), smoothstep(1.8, 4.0, reach)); // 깊은 곳은 바닥이 비치지 않는다
        // 해 반짝임
        float rl = max(dot(R, uSun), 0.0);
        float tight = mix(uTight.x, uTight.y, farK);
        vec3 spec = uSunColor * (min(pow(rl, tight) * 6.0, 3.2) + pow(rl, 40.0) * 0.12) * uSpark * vec3(1.0, 0.92, 0.80);
        #ifndef LITE
        // 먼 물에 비친 해와 달은 한 덩어리로 타지 않고 잔물결마다 잘게 부서진 길이 된다. 조각의 크기는 멀어도 화면에서 비슷하다
        if (rl > 0.7 && dist > 8.0) {
          vec2 sd = normalize(uSun.xz), up = vec2(dot(vP, vec2(-sd.y, sd.x)), dot(vP, sd)); float lv = log2(dist), at0 = exp2(floor(lv));
          vec4 wide = vec4(0.20 * at0, 0.030 * at0 * at0, 0.40 * at0, 0.12 * at0 * at0); vec2 drift = vec2(0.011, 0.03) * uTime;
          float bits = mix(textureLod(uPattern, up / wide.xy + drift, 0.0).a + textureLod(uPattern, up / wide.xy * 1.7 - drift, 0.0).a, textureLod(uPattern, up / wide.zw + drift, 0.0).a + textureLod(uPattern, up / wide.zw * 1.7 - drift, 0.0).a, fract(lv));
          spec *= mix(1.0, 1.45 * smoothstep(0.96, 1.22, bits), smoothstep(8.0, 26.0, dist));
        }
        #endif
        // 거품: 레이스처럼 얽힌 그물을 세 크기로 겹친다
        float soft = texture2D(uPattern, vP * 0.06 + uTime * 0.004).a;
        float net = texture2D(uPattern, vP * 0.16 + g * 0.05 + vec2(uTime * 0.012, 0.0)).b;
        float net2 = texture2D(uPattern, vP * 0.43 - g * 0.04 - vec2(0.0, uTime * 0.02)).b;
        float lace = net * 0.6 + net2 * 0.4, fizz = lace;
        float foam = smoothstep(0.50, 0.86, vH + (soft - 0.5) * 0.9) * vAmp * smoothstep(0.42, 0.85, lace) * 0.8 * farK;
        if (d0 < 26.0) { // 물가의 거품
        #ifndef LITE
        fizz = lace * 0.55 + texture2D(uPattern, vP.yx * 1.21 + g * 0.05).b * 0.45 * (1.0 - smoothstep(8.0, 30.0, dist)) + 0.2 * smoothstep(8.0, 30.0, dist);
        #endif
        vec3 run = swash(vP, uTime);
        float fresh = 1.0 - smoothstep(0.1, 0.62, run.z), near = 1.0 - smoothstep(1.7, 2.7, d0);
        // 모래를 타고 오르는 물 끝: 오를 때는 도톰한 거품이 앞장서고, 물러나면 얇게 끊기다 사라진다
        float lip = 1.0 - smoothstep(0.0, (0.012 + 0.05 * fresh) * (0.35 + 1.5 * soft), depth);
        foam = max(foam, smoothstep(0.5, 0.85, lip * (0.45 + 0.4 * fresh) + fizz * 0.62 * step(0.001, lip)) * (0.35 + 0.65 * fresh));
        // 물러나는 물 위에 남아 그물처럼 흩어지는 거품
        foam = max(foam, near * smoothstep(0.66 - 0.3 * fresh, 0.95 - 0.22 * fresh, fizz + 0.1 * (soft - 0.5)) * (0.25 + 0.6 * fresh) * (1.0 - smoothstep(0.1, 0.45, depth)));
        // 부서지는 물마루와 뒤로 끌리는 거품. 얕은 곳에서는 작은 물결도 부서진다
        float inshore = smoothstep(0.9, 1.7, d0) * (1.0 - smoothstep(4.5, 11.0, d0));
        float roll = inshore * smoothstep(0.34, 0.72, br.y + (soft - 0.5) * 0.45 + (lace - 0.5) * 0.25);
        foam = max(foam, roll * smoothstep(0.3, 0.68, fizz + roll * 0.32));
        float wash = smoothstep(0.9, 1.7, d0) * (1.0 - smoothstep(3.5, 9.0, d0)) * smoothstep(0.24, 0.32, br.z) * (1.0 - smoothstep(0.35, 0.95, br.z));
        // 물마루 사이에 늘 떠 있는 옅은 거품 줄기: 흐름을 따라 길게 늘어지고 군데군데만 있다
        float idle = smoothstep(1.2, 3.0, d0) * (1.0 - smoothstep(10.0, 26.0, d0)) * smoothstep(0.46, 0.66, soft * 0.5 + texture2D(uPattern, vP.yx * 0.021 + 0.3).a * 0.5);
        foam = max(foam, idle * smoothstep(0.6, 0.9, lace * 0.75 + fizz * 0.25) * 0.42);
        foam = max(foam, wash * smoothstep(0.78 - 0.26 * wash, 0.98 - 0.16 * wash, lace * 0.7 + fizz * 0.3 + 0.1 * (soft - 0.5)) * 0.75);
        }
        // 배가 지나간 자리: 뒤로 벌어지는 두 줄과 가운데 소용돌이
        float go = length(uWake.zw);
        if (go > 0.02) {
          vec2 dir = uWake.zw / go, off = vP - uWake.xy;
          float back2 = 0.9 - dot(off, dir), side = abs(off.x * dir.y - off.y * dir.x);
          float fade = smoothstep(0.0, 0.5, back2) * (1.0 - smoothstep(0.0, 1.5 + 6.5 * go, back2)) * smoothstep(0.02, 0.35, go);
          float out2 = 0.34 + back2 * 0.26, sway = (soft - 0.5) * (0.25 + back2 * 0.3) + (lace - 0.5) * 0.22; // 물살은 곧은 줄이 아니라 흐트러지며 벌어진다
          float arm = 1.0 - smoothstep(0.0, 0.12 + back2 * 0.10, abs(side - out2 + sway));
          float churn = 1.0 - smoothstep(0.10, 0.45 + back2 * 0.12, side + sway * 0.6), within = 1.0 - smoothstep(out2 * 0.6, out2, side);
          foam = max(foam, fade * smoothstep(0.25, 0.9, max(max(arm, churn * 0.85), within * 0.55) * (0.35 + lace * 1.15)));
        }
        foam = max(foam, smoothstep(0.3, 0.75, stir * (0.45 + lace)) * 0.9);
        foam *= step(0.0005, depth);
        vec3 col = mix(body, refl, F) + spec * (1.0 - foam);
        alpha = max(alpha, max(F, clamp(dot(spec, vec3(0.33)), 0.0, 1.0)));
        col = mix(col, (uFoam + uSunColor * 0.30 * (0.6 + 0.8 * clamp(N.y - 0.5, 0.0, 1.0))) * (0.8 + 0.3 * lace), foam);
        alpha = max(alpha, foam * 0.94);
        vec3 hz = skyBase(normalize(vec3(-V.x, 0.012, -V.z)), uSun);
        col = mix(col, hz, 1.0 - exp(-pow(dist * ${look.haze.toFixed(5)}, 1.35)));
        // 비구름 아래 바다는 옥빛을 잃고 잿빛 섞인 청록이 된다
        col = mix(col, dot(col, vec3(0.3, 0.5, 0.2)) * vec3(0.62, 0.86, 0.98), uStorm * 0.75);
        alpha = max(alpha, uStorm * 0.8 * smoothstep(0.02, 0.5, depth));
        alpha *= smoothstep(0.0, 0.025, depth); // 물 끝은 모래에 스며들듯 옅어진다
        gl_FragColor = vec4(col * uTint, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = level;
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  // 바다 바닥: 섬 둘레 땅이 끝난 뒤에도 물 아래로 하늘이 비치지 않게 깊은 물색 판을 깐다
  const bed = new THREE.Mesh(new THREE.CircleGeometry(880, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.006, 0.12, 0.17), fog: false }));
  const tone = () => bed.material.color.fromArray(now.bed);
  bed.position.y = look.beach.floor + 0.05 - level;
  mesh.add(bed);
  // 물에 비친 섬: 물 아래로 뒤집은 카메라로 한 번 더 찍는다(1번 층 물체만)
  let mirror: THREE.WebGLRenderTarget | null = null;
  const cam = new THREE.PerspectiveCamera();
  cam.layers.set(1);
  const look3 = new THREE.Vector3(), clear = new THREE.Color(), plane = new THREE.Plane(), up = new THREE.Vector3(0, 1, 0), clip = new THREE.Vector4();
  const setMirror = (w: number, h: number) => {
    mirror?.dispose();
    mirror = w > 1 ? new THREE.WebGLRenderTarget(Math.round(w), Math.round(h), { type: THREE.HalfFloatType }) : null;
    uniforms.uMirror.value = mirror?.texture ?? null;
    uniforms.uMirrorOn.value = mirror ? 1 : 0;
  };
  const drawMirror = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera, rest = false) => {
    if (!mirror || rest) return;
    // 충분히 빠를 때는 두 장면에 한 번만 찍는다. 찍은 자리(uMirrorMat)에 맞춰 비추므로 시점이 움직여도 어긋나지 않는다
    eye.updateMatrixWorld();
    eye.getWorldDirection(look3);
    cam.projectionMatrix.copy(eye.projectionMatrix);
    cam.projectionMatrixInverse.copy(eye.projectionMatrixInverse);
    cam.position.set(eye.position.x, 2 * level - eye.position.y, eye.position.z);
    cam.up.set(0, 1, 0);
    cam.lookAt(cam.position.x + look3.x, cam.position.y - look3.y, cam.position.z + look3.z);
    cam.updateMatrixWorld();
    // 물 위에 있는 것만 비친다. 가까운 면을 수면에 맞춰 기울여, 말뚝의 물속 부분이 먼바다에 얼룩으로 뜨지 않게 한다
    plane.set(up, 0.06 - level).applyMatrix4(cam.matrixWorldInverse);
    const e = cam.projectionMatrix.elements, c = clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    c.multiplyScalar(2 / (c.x * (Math.sign(c.x) + e[8]) / e[0] + c.y * (Math.sign(c.y) + e[9]) / e[5] - c.z + c.w * (1 + e[10]) / e[14]));
    [e[2], e[6], e[10], e[14]] = [c.x, c.y, c.z + 1, c.w];
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    uniforms.uMirrorMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.getClearColor(clear);
    const alpha = renderer.getClearAlpha();
    renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(mirror);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, alpha);
    renderer.shadowMap.autoUpdate = shadows;
  };
  return { mesh, tone, setMirror, drawMirror, rise: (x: number, z: number, t: number, edge: (x: number, z: number) => number) => level + rise(x, z, t, edge, uniforms.uLandSize.value), setLand: (t: THREE.Texture, size: number) => { uniforms.uLand.value = t; uniforms.uLandSize.value = size; } };
};
