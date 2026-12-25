import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import look from '../../../data/look.json';
import { shared, sunDir } from './common';

export type Level = keyof typeof look.quality;
const order: Level[] = ['min', 'low', 'mid', 'high'];

// 처음 화질: ?q=high|mid|low|min 로 고정할 수 있고, 다음은 지난번에 버튼으로 고른 것, 아니면 그래픽카드 이름을 보고 고른다
const KEY = 'island-quality';
export const forgetLevel = () => { try { localStorage.removeItem(KEY); } catch {} };
export const pickLevel = (renderer: THREE.WebGLRenderer): { level: Level; fixed: boolean } => {
  const asked = new URLSearchParams(location.search).get('q') as Level;
  if (order.includes(asked)) return { level: asked, fixed: true };
  let kept: Level | null = null;
  try { kept = localStorage.getItem(KEY) as Level; } catch {}
  if (kept && order.includes(kept)) return { level: kept, fixed: true };
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return { level: 'min', fixed: false };
  const phone = matchMedia('(pointer: coarse)').matches;
  return { level: phone || /intel.*(hd|uhd)/i.test(name) ? 'mid' : 'high', fixed: false };
};

// 빛줄기: 해 쪽으로 밝은 화소를 번지게 한다
const rays = {
  uniforms: { tDiffuse: { value: null }, uAt: { value: new THREE.Vector2(0.5, 0.5) }, uPower: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uAt; uniform float uPower; varying vec2 vUv;
    // 계산이 깨진 화소(NaN)가 하나라도 있으면 빛 번짐이 그것을 퍼뜨려 화면 전체가 검게 된다. 여기서 걸러 낸다
    vec3 safe(vec3 c){ return any(isnan(c)) || any(isinf(c)) ? vec3(0.0) : clamp(c, 0.0, 100.0); }
    void main(){
      vec4 base = vec4(safe(texture2D(tDiffuse, vUv).rgb), 1.0);
      vec3 sum = vec3(0.0);
      if (uPower > 0.001) {
        vec2 stepv = (uAt - vUv) * 0.85 / 22.0;
        float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453), w = 1.0;
        for (int i = 0; i < 22; i++) {
          vec2 q = vUv + stepv * (float(i) + j);
          vec3 c = safe(texture2D(tDiffuse, clamp(q, 0.0, 1.0)).rgb);
          float near = 1.0 - smoothstep(0.02, 0.34, length((q - uAt) * vec2(1.6, 1.0)));
          sum += min(max(c - 0.70, 0.0), vec3(1.2)) * near * smoothstep(uAt.y - 0.24, uAt.y - 0.12, q.y) * w;
          w *= 0.965;
        }
      }
      gl_FragColor = vec4(base.rgb + sum / 22.0 * uPower * vec3(1.0, 0.80, 0.55), base.a);
    }`,
};

const grade = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.06);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
      c += mix(vec3(-0.004, 0.004, 0.016), vec3(0.018, 0.006, -0.014), smoothstep(0.15, 0.9, l));
      vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.38;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export const createView = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, onLevel: (l: Level) => void, water: { setMirror(w: number, h: number): void; drawMirror(r: THREE.WebGLRenderer, s: THREE.Scene, c: THREE.PerspectiveCamera): void }) => {
  let rayPass: ShaderPass | null = null;
  const at = new THREE.Vector3();
  let { level, fixed } = pickLevel(renderer);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = look.exposure;
  let composer: EffectComposer | null = null;
  let [w, h] = [1, 1], drawn = false;
  const apply = () => {
    const q = look.quality[level];
    renderer.setPixelRatio(q.pixelRatio < 1 ? q.pixelRatio : Math.min(devicePixelRatio, q.pixelRatio));
    composer?.passes.forEach((p) => p.dispose()); // 빛 번짐이 쓰던 그래픽 메모리까지 내린다. 남으면 화질을 바꿀 때마다 쌓인다
    composer?.dispose();
    composer = rayPass = null;
    if (q.post) {
      composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: q.msaa }));
      composer.addPass(new RenderPass(scene, camera));
      rayPass = new ShaderPass(rays);
      composer.addPass(rayPass);
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), look.bloom.strength, look.bloom.radius, look.bloom.threshold));
      composer.addPass(new OutputPass());
      composer.addPass(new ShaderPass(grade));
    }
    onLevel(level);
    resize(w, h);
  };
  const resize = (nw: number, nh: number) => {
    [w, h] = [nw, nh];
    renderer.setSize(w, h);
    shared.uDot.value = renderer.getPixelRatio() / look.quality.high.pixelRatio;
    composer?.setPixelRatio(renderer.getPixelRatio());
    composer?.setSize(w, h);
    const m = look.quality[level].mirror;
    water.setMirror(m && w * m, m && h * m);
    if (drawn) render(); // 크기나 화질을 바꾸면 화면이 지워진다. 빈 화면이 나가기 전에 바로 그린다
  };
  const render = () => {
    drawn = true;
    water.drawMirror(renderer, scene, camera);
    if (!composer) return renderer.render(scene, camera);
    at.copy(camera.position).addScaledVector(sunDir, 500).project(camera);
    const seen = at.z < 1 ? Math.max(0, 1 - Math.max(0, Math.max(Math.abs(at.x), Math.abs(at.y)) - 0.9) * 2) : 0;
    rayPass!.uniforms.uAt.value.set(at.x * 0.5 + 0.5, at.y * 0.5 + 0.5);
    rayPass!.uniforms.uPower.value = seen * look.rays;
    composer.render();
  };
  let slow = 0, wait = 0;
  return {
    hold() { [slow, wait] = [0, look.holdSeconds]; },
    levels: order,
    get level() { return level; },
    apply, resize, render,
    // 1초마다: 3초 내리 느리면 한 단계 낮춘다
    report(fps: number) {
      if (wait > 0) return void wait--; // 장소를 옮긴 직후는 섬을 짓느라 잠깐 느리므로 세지 않는다
      slow = fps < look.minFps ? slow + 1 : 0;
      const i = order.indexOf(level);
      if (!fixed && slow >= 3 && i > 0) {
        slow = 0;
        level = order[i - 1];
        apply();
      }
    },
    change(by: number) {
      fixed = true;
      level = order[THREE.MathUtils.clamp(order.indexOf(level) + by, 0, order.length - 1)];
      try { localStorage.setItem(KEY, level); } catch {}
      apply();
    },
  };
};
