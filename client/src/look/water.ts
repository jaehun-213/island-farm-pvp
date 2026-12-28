import * as THREE from 'three';
import { LITE } from './lite';
import look from '../../../data/look.json';
import { shared, skyGLSL } from './common';

const waves = /* glsl */ `
// 큰 물결 5개: 방향 xy, 파장, 높이. x=높이, yz=기울기
vec3 swell(vec2 p, float t, float amp){
  vec3 o = vec3(0.0);
  vec4 w[5];
  w[0] = vec4(0.30, 0.95, 31.0, 0.52); w[1] = vec4(-0.45, 0.89, 19.0, 0.27); w[2] = vec4(0.82, 0.57, 10.5, 0.12);
  w[3] = vec4(-0.90, 0.43, 6.3, 0.055); w[4] = vec4(0.10, -0.99, 3.9, 0.03);
  for (int i = 0; i < 5; i++){
    float k = 6.2831853 / w[i].z;
    float ph = dot(w[i].xy, p) * k - t * sqrt(9.8 * k) * 0.75;
    float s = max(0.5 + 0.5 * sin(ph), 0.0);
    float s2 = pow(s, 1.8);
    o.x += w[i].w * (s2 * 2.0 - 0.9);
    o.yz += w[i].xy * w[i].w * k * 1.8 * pow(s, 0.8) * cos(ph);
  }
  return o * amp;
}
// 해안으로 밀려오는 파도: 해안까지 거리 d를 따라 다가오며 앞면이 가팔라진다
float breaker(float d, vec2 p, float t){
  float set = 0.62 + 0.38 * sin(p.x * 0.21 + p.y * 0.17 + t * 0.13);
  float ph = d / 8.5 + t * 0.105 + sin(p.x * 0.16) * 0.10 + sin(p.y * 0.19 + 1.0) * 0.10;
  float x = fract(ph);
  float c = x < 0.30 ? smoothstep(0.0, 0.30, x) : 1.0 - smoothstep(0.30, 1.0, x);
  c = c * c;
  return c * set * 0.62 * smoothstep(1.2, 5.0, d) * (1.0 - smoothstep(9.0, 24.0, d));
}
float shore(sampler2D m, vec2 p, float size){
  vec2 uv = p / size + 0.5;
  float d = (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) ? 60.0 : texture2D(m, uv).g;
  return max(d, length(p) - size * 0.5);
}`;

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
  const uniforms = { ...shared, uClouds: clouds.uClouds, uSpin: clouds.uSpin, uPattern: { value: pattern }, uLand: { value: null as THREE.Texture | null }, uLandSize: { value: 1 }, uLevel: { value: level }, uMirror: { value: null as THREE.Texture | null }, uMirrorOn: { value: 0 }, uMirrorMat: { value: new THREE.Matrix4() } };
  const mat = new THREE.ShaderMaterial({
    uniforms, defines: LITE ? { LITE: 1 } : {}, transparent: true, depthWrite: true, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform sampler2D uLand; uniform float uLandSize; uniform mat4 uMirrorMat; varying vec4 vM; varying vec3 vW; varying vec2 vP; varying float vH; varying float vAmp;
      ${waves}
      void main(){
        vec2 p = position.xz;
        float d = shore(uLand, p, uLandSize);
        vAmp = mix(0.03, 1.0, smoothstep(2.0, 26.0, d));
        vec3 s = swell(p, uTime, vAmp);
        s.x += breaker(d, p, uTime);
        vH = s.x; vP = p;
        vec4 w = modelMatrix * vec4(p.x, s.x + sin(uTime * 0.9) * 0.018, p.y, 1.0);
        vW = w.xyz; vM = uMirrorMat * w;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uLandSize, uLevel, uSpin; uniform vec4 uWake; uniform sampler2D uLand, uPattern, uClouds; uniform vec3 uSun, uSunColor, uTint; uniform float uStorm; uniform sampler2D uMirror; uniform float uMirrorOn; varying vec4 vM;
      varying vec3 vW; varying vec2 vP; varying float vH; varying float vAmp;
      ${waves} ${skyGLSL}
      vec2 ripple(vec2 p, float s, vec2 v){ return texture2D(uPattern, p * s + v * uTime).rg * 2.0 - 1.0; }
      void main(){
        vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam / dist;
        vec2 uv = vP / uLandSize + 0.5;
        vec2 land = vec2(-6.0, 60.0);
        if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) land = texture2D(uLand, uv).rg;
        float depth = max(vW.y - land.x, 0.0);
        vec3 sw = swell(vP, uTime, vAmp);
        float d0 = shore(uLand, vP, uLandSize), b0 = 0.0;
        if (d0 < 25.0) {
          b0 = breaker(d0, vP, uTime);
          #ifndef LITE
          sw.y += (breaker(shore(uLand, vP + vec2(0.3, 0.0), uLandSize), vP + vec2(0.3, 0.0), uTime) - b0) / 0.3;
          sw.z += (breaker(shore(uLand, vP + vec2(0.0, 0.3), uLandSize), vP + vec2(0.0, 0.3), uTime) - b0) / 0.3;
          #endif
        }
        // 잔물결 세 겹
        vec2 g = ripple(vP, 0.035, vec2(0.006, 0.010)) * 0.34 + ripple(vP.yx, 0.09, vec2(-0.017, 0.013)) * 0.30 + ripple(vP, 0.31, vec2(0.035, -0.05)) * 0.20;
        g *= mix(0.42, 0.72, vAmp) * smoothstep(0.0, 0.5, depth + 0.12);
        float farK = exp(-dist * 0.004);
        vec3 N = normalize(vec3(-sw.y - g.x * mix(0.55, 1.0, farK), 1.0, -sw.z - g.y * mix(0.55, 1.0, farK)));
        float nv = clamp(dot(N, V), 0.02, 1.0);
        float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
        F *= mix(0.72, 1.0, farK);
        vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.015; R = normalize(R);
        vec4 cl = textureLod(uClouds, skyUv(R) + vec2(uSpin, 0.0), mix(5.0, 2.8, farK));
        vec3 refl = min((skyBase(R, uSun) * (1.0 - cl.a) + cl.rgb) * 0.80, vec3(0.95, 0.80, 0.66));
        if (uMirrorOn > 0.5) {
          vec4 mir = texture2D(uMirror, clamp(vM.xy / vM.w + N.xz * vec2(0.10, 0.16), 0.002, 0.998));
          refl = mix(refl, mir.rgb / max(mir.a, 0.001), clamp(mir.a, 0.0, 1.0));
        }
        // 물속 색: 얕으면 옥빛, 깊으면 남색
        vec3 shallow = vec3(0.035, 0.44, 0.42), midC = vec3(0.006, 0.21, 0.27), deep = vec3(0.002, 0.060, 0.115);
        vec3 body = mix(shallow, midC, smoothstep(0.2, 2.4, depth));
        body = mix(body, deep, smoothstep(1.6, 6.0, depth) * 0.92);
        // 물마루에 햇빛이 비쳐 드는 효과
        float back = pow(max(dot(-V, normalize(vec3(uSun.x, 0.12, uSun.z))), 0.0), 3.0);
        float crest = smoothstep(0.05, 0.75, vH);
        body += vec3(0.015, 0.34, 0.29) * (crest * (0.25 + 0.95 * back) * vAmp + smoothstep(0.10, 0.5, b0) * (0.35 + 0.9 * back));
        body *= 0.86 + 0.25 * N.y;
        float path = depth / max(V.y, 0.35);
        float alpha = max(1.0 - exp(-path * 0.85), smoothstep(2.2, 4.5, depth)); // 깊은 곳은 바닥이 비치지 않는다
        // 해 반짝임
        float rl = max(dot(R, uSun), 0.0);
        float tight = mix(90.0, 420.0, farK);
        vec3 spec = uSunColor * (min(pow(rl, tight) * 6.0, 3.2) + pow(rl, 40.0) * 0.10) * vec3(1.0, 0.92, 0.80);
        // 거품: 해안에 밀려오는 띠 + 물마루
        float soft = texture2D(uPattern, vP * 0.06 + uTime * 0.004).a;
        float net = texture2D(uPattern, vP * 0.16 + g * 0.05 + vec2(uTime * 0.012, 0.0)).b;
        float net2 = texture2D(uPattern, vP * 0.43 - g * 0.04 - vec2(0.0, uTime * 0.02)).b;
        float lace = net * 0.6 + net2 * 0.4;
        float edge = 1.0 - smoothstep(0.0, 0.05 + soft * 0.07, depth);
        float ph = fract(uTime * 0.11 + soft * 0.9);
        float at = mix(1.15, 0.03, ph);
        float band = smoothstep(0.24, 0.0, abs(depth - at)) * smoothstep(0.0, 0.25, ph) * (1.0 - smoothstep(0.86, 1.0, ph));
        float trail = smoothstep(at, at + 0.9, depth) * (1.0 - smoothstep(at + 0.4, at + 1.5, depth)) * smoothstep(0.0, 0.3, ph);
        float foam = smoothstep(0.55, 1.0, edge * 0.8 + lace * 0.42 * step(0.001, edge)) * 0.9;
        foam = max(foam, smoothstep(0.55, 0.95, band * 0.55 + lace * 0.62 * band));
        foam = max(foam, trail * smoothstep(0.62, 0.92, lace) * 0.55);
        float cap = smoothstep(0.50, 0.86, vH + (soft - 0.5) * 0.9) * vAmp;
        foam = max(foam, cap * smoothstep(0.42, 0.85, lace) * 0.8 * farK);
        // 부서지는 물마루와 뒤로 끌리는 거품
        float roll = smoothstep(0.22, 0.46, b0 + (soft - 0.5) * 0.22) * (1.0 - smoothstep(4.5, 11.0, d0));
        foam = max(foam, roll * smoothstep(0.25, 0.62, lace + roll * 0.25));
        float wash = smoothstep(0.03, 0.2, b0) * (1.0 - smoothstep(3.0, 9.0, d0));
        foam = max(foam, wash * smoothstep(0.60, 0.9, lace) * 0.6);
        // 배가 지나간 자리: 뒤로 벌어지는 두 줄과 가운데 소용돌이
        float go = length(uWake.zw);
        if (go > 0.02) {
          vec2 dir = uWake.zw / go, off = vP - uWake.xy;
          float back2 = 0.9 - dot(off, dir), side = abs(off.x * dir.y - off.y * dir.x);
          float fade = smoothstep(0.0, 0.5, back2) * (1.0 - smoothstep(0.0, 1.5 + 6.5 * go, back2)) * smoothstep(0.02, 0.35, go);
          float arm = 1.0 - smoothstep(0.0, 0.14 + back2 * 0.06, abs(side - 0.42 - back2 * 0.28));
          float churn = 1.0 - smoothstep(0.12, 0.5, side);
          foam = max(foam, fade * smoothstep(0.25, 0.8, max(arm, churn * 0.8) * (0.45 + lace)));
        }
        foam *= step(0.0005, depth);
        vec3 col = mix(body, refl, F) + spec * (1.0 - foam);
        alpha = max(alpha, max(F, clamp(dot(spec, vec3(0.33)), 0.0, 1.0)));
        col = mix(col, (vec3(0.62, 0.74, 0.84) + uSunColor * 0.30 * (0.6 + 0.8 * clamp(N.y - 0.5, 0.0, 1.0))) * (0.8 + 0.3 * lace), foam);
        alpha = max(alpha, foam * 0.94);
        vec3 hz = skyBase(normalize(vec3(-V.x, 0.012, -V.z)), uSun);
        col = mix(col, hz, 1.0 - exp(-pow(dist * ${look.haze.toFixed(5)}, 1.35)));
        // 비구름 아래 바다는 옥빛을 잃고 잿빛 섞인 청록이 된다
        col = mix(col, dot(col, vec3(0.3, 0.5, 0.2)) * vec3(0.62, 0.86, 0.98), uStorm * 0.75);
        alpha = max(alpha, uStorm * 0.8 * smoothstep(0.02, 0.5, depth));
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
  bed.position.y = look.beach.floor + 0.05 - level;
  mesh.add(bed);
  // 물에 비친 섬: 물 아래로 뒤집은 카메라로 한 번 더 찍는다(1번 층 물체만)
  let mirror: THREE.WebGLRenderTarget | null = null;
  const cam = new THREE.PerspectiveCamera();
  cam.layers.set(1);
  const look3 = new THREE.Vector3(), clear = new THREE.Color();
  let skipped = true, last = 0;
  const setMirror = (w: number, h: number) => {
    skipped = true;
    mirror?.dispose();
    mirror = w > 1 ? new THREE.WebGLRenderTarget(Math.round(w), Math.round(h), { type: THREE.HalfFloatType }) : null;
    uniforms.uMirror.value = mirror?.texture ?? null;
    uniforms.uMirrorOn.value = mirror ? 1 : 0;
  };
  const drawMirror = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera) => {
    if (!mirror) return;
    // 충분히 빠를 때는 두 장면에 한 번만 찍는다. 찍은 자리(uMirrorMat)에 맞춰 비추므로 시점이 움직여도 어긋나지 않는다
    const now = performance.now(), quick = now - last < look.halfGap;
    last = now;
    if ((skipped = quick && !skipped)) return;
    eye.updateMatrixWorld();
    eye.getWorldDirection(look3);
    cam.projectionMatrix.copy(eye.projectionMatrix);
    cam.projectionMatrixInverse.copy(eye.projectionMatrixInverse);
    cam.position.set(eye.position.x, 2 * level - eye.position.y, eye.position.z);
    cam.up.set(0, 1, 0);
    cam.lookAt(cam.position.x + look3.x, cam.position.y - look3.y, cam.position.z + look3.z);
    cam.updateMatrixWorld();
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
  return { mesh, setMirror, drawMirror, setLand: (t: THREE.Texture, size: number) => { uniforms.uLand.value = t; uniforms.uLandSize.value = size; } };
};
