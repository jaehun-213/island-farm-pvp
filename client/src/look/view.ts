import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import look from '../../../data/look.json';
import { now, shared, sunDir } from './common';
import { createTune } from '../../../shared/tune';
import { gpu, LITE } from './lite';

export type Level = keyof typeof look.quality;
const order: Level[] = ['min', 'low', 'mid', 'high'];

// 처음 화질: ?q=high|mid|low|min 로 고정할 수 있고, 다음은 지난번에 버튼으로 고른 것, 아니면 그래픽카드 이름을 보고 고른다
const KEY = 'island-quality';
export const forgetLevel = () => { try { localStorage.removeItem(KEY); } catch {} };
export const pickLevel = (): { level: Level; fixed: boolean } => {
  const asked = new URLSearchParams(location.search).get('q') as Level;
  if (order.includes(asked)) return { level: asked, fixed: true };
  let kept: Level | null = null;
  try { kept = localStorage.getItem(KEY) as Level; } catch {}
  if (kept && order.includes(kept)) return { level: kept, fixed: true };
  if (LITE) return { level: 'min', fixed: false };
  const phone = matchMedia('(pointer: coarse)').matches;
  return { level: phone || /intel.*(hd|uhd)/i.test(gpu) ? 'mid' : 'high', fixed: false };
};

// 마무리: 빛줄기 → 빛 번짐 → 색 다듬기. 앞의 둘은 절반 크기로 그리고, 화면 전체는 마지막에 한 번만 칠한다
const quadVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// 계산이 깨진 화소(NaN)가 하나라도 있으면 빛 번짐이 그것을 퍼뜨려 화면 전체가 검게 된다. 여기서 걸러 낸다
const safe = 'vec3 safe(vec3 c){ return any(isnan(c)) || any(isinf(c)) ? vec3(0.0) : clamp(c, 0.0, 100.0); }';
const createFinish = (renderer: THREE.WebGLRenderer, samples: number, post: boolean) => {
  const flat = { type: THREE.HalfFloatType, depthBuffer: false };
  const shot = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, resolveDepthBuffer: false }), beams = new THREE.WebGLRenderTarget(1, 1, flat);
  const uniforms = { tDiffuse: { value: shot.texture }, uBeams: { value: beams.texture }, uAt: { value: new THREE.Vector2() }, uDot: { value: new THREE.Vector2() }, uPower: { value: 0 }, uBloom: { value: null as THREE.Texture | null }, uSat: shared.uSat, uCurve: shared.uCurve, uDark: shared.uDark, uLight: shared.uLight, uVignette: shared.uVignette };
  // 해 쪽으로 밝은 화소를 번지게 한다
  const rays = new THREE.ShaderMaterial({ uniforms, vertexShader: quadVert, depthTest: false, depthWrite: false, fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uAt; varying vec2 vUv; ${safe}
    void main(){
      vec3 sum = vec3(0.0);
      vec2 stepv = (uAt - vUv) * 0.85 / 22.0;
      float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453), w = 1.0;
      for (int i = 0; i < 22; i++) {
        vec2 q = vUv + stepv * (float(i) + j);
        float k = (1.0 - smoothstep(0.02, 0.34, length((q - uAt) * vec2(1.6, 1.0)))) * smoothstep(uAt.y - 0.24, uAt.y - 0.12, q.y) * w;
        if (k > 0.0) sum += min(max(safe(textureLod(tDiffuse, clamp(q, 0.0, 1.0), 0.0).rgb) - 0.70, 0.0), vec3(1.2)) * k;
        w *= 0.965;
      }
      gl_FragColor = vec4(sum / 22.0 * vec3(1.0, 0.80, 0.55), 1.0);
    }` });
  const last = new THREE.ShaderMaterial({ uniforms, vertexShader: quadVert, depthTest: false, depthWrite: false, fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, uBeams, uBloom; uniform float uPower, uSat, uCurve, uVignette; uniform vec3 uDark, uLight; uniform vec2 uDot; varying vec2 vUv; ${safe}
    // 밝은 하늘 앞의 모서리는 여러 점으로 나눠 그려도(MSAA) 계단이 남는다. 화면에 보일 밝기로 모서리를 찾아 그 방향으로만 섞는다(FXAA)
    const float KEEP = 0.14; // 앞의 물건에 남길 번짐. 하늘과 물의 빛이 앞의 물건까지 덮으면 허옇게 녹는다
    vec3 tone(vec2 uv){ vec3 c = safe(texture2D(tDiffuse, uv).rgb); return c / (1.0 + max(c.r, max(c.g, c.b))); }
    vec3 shot(){
      const vec3 L = vec3(0.299, 0.587, 0.114); vec3 m = tone(vUv);
      float M = sqrt(dot(m, L)), a = sqrt(dot(tone(vUv + uDot * vec2(-1.0, 1.0)), L)), b = sqrt(dot(tone(vUv + uDot), L)), c = sqrt(dot(tone(vUv - uDot), L)), d = sqrt(dot(tone(vUv + uDot * vec2(1.0, -1.0)), L));
      float lo = min(M, min(min(a, b), min(c, d))), hi = max(M, max(max(a, b), max(c, d)));
      if (hi - lo > max(0.05, hi * 0.14)) {
        vec2 dir = vec2(c + d - a - b, a + c - b - d);
        dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + c + d) * 0.03, 0.008)), -6.0, 6.0) * uDot;
        vec3 near = 0.5 * (tone(vUv - dir / 6.0) + tone(vUv + dir / 6.0)), wide = near * 0.5 + 0.25 * (tone(vUv - dir * 0.5) + tone(vUv + dir * 0.5));
        float W = sqrt(dot(wide, L)); m = W < lo || W > hi ? near : wide;
      }
      return m / max(1.0 - max(m.r, max(m.g, m.b)), 0.01);
    }
    void main(){
      gl_FragColor = vec4(shot(), 1.0);
      ${post ? `float front = clamp(texture2D(tDiffuse, vUv).a, 0.0, 1.0); vec4 glow = texture2D(uBloom, vUv);
      gl_FragColor.rgb += texture2D(uBeams, vUv).rgb * uPower * mix(1.0, KEEP, front) + glow.rgb * mix(1.0, max(KEEP, min(glow.a / max(dot(glow.rgb, vec3(0.299, 0.587, 0.114)), 1e-4), 1.0)), front);` : ''}
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      ${post ? `
      vec3 c = gl_FragColor.rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSat);
      c = mix(c, c * c * (3.0 - 2.0 * c), uCurve);
      c += mix(uDark, uLight, smoothstep(0.15, 0.9, l));
      vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * uVignette;
      gl_FragColor.rgb = c;` : ''}
    }` });
  const bloom = new UnrealBloomPass(new THREE.Vector2(), now.bloom, look.bloom.radius, now.bloomCut);
  const { materialHighPassFilter: bright, compositeMaterial: mix, renderTargetBright, renderTargetsHorizontal: H, renderTargetsVertical: V } = bloom;
  Object.assign(bright.uniforms, uniforms);
  // 투명도 칸에는 앞의 물건이 낸 빛(등불, 창문)의 밝기를 따로 담아 함께 번지게 한다
  bright.fragmentShader = `uniform sampler2D uBeams; uniform float uPower; ${safe}
    vec4 lit(vec4 s){ vec3 c = safe(s.rgb); return vec4(c, dot(c, vec3(0.299, 0.587, 0.114)) * clamp(s.a, 0.0, 1.0)); }` + bright.fragmentShader.replace('texture2D( tDiffuse, vUv )', 'lit(texture2D(tDiffuse, vUv)) + vec4(texture2D(uBeams, vUv).rgb * uPower, 0.0)');
  for (const m of bloom.separableBlurMaterials) m.fragmentShader = m.fragmentShader.replaceAll('vec3 diffuseSum', 'vec4 diffuseSum').replaceAll('vec3 sample', 'vec4 sample').replaceAll(').rgb', ')').replace('vec4( diffuseSum, 1.0 )', 'diffuseSum');
  mix.fragmentShader = mix.fragmentShader.replace('vec3 bloom =', 'vec4 bloom =').replace(/ \* bloomTintColors\[ \d \]/g, '').replaceAll(', vUv ).rgb', ', vUv )').replace('vec4( bloom, bloomAlpha )', 'bloom');
  if (!mix.fragmentShader.includes('gl_FragColor = bloom;') || !bloom.separableBlurMaterials[0].fragmentShader.includes('gl_FragColor = diffuseSum;')) throw new Error('three.js의 빛 번짐 계산이 바뀌었다');
  mix.uniforms.bloomRadius.value = bloom.radius;
  uniforms.uBloom.value = H[0].texture;
  const quad = new FullScreenQuad();
  const run = (m: THREE.Material, to: THREE.WebGLRenderTarget | null) => {
    quad.material = m;
    renderer.setRenderTarget(to);
    quad.render(renderer);
  };
  return {
    shot,
    setSize(w: number, h: number) {
      shot.setSize(w, h);
      uniforms.uDot.value.set(1 / w, 1 / h);
      beams.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
      bloom.setSize(w, h);
    },
    draw(scene: THREE.Scene, camera: THREE.Camera, at: THREE.Vector3, power: number) {
      renderer.setRenderTarget(shot);
      renderer.render(scene, camera);
      if (post) {
        uniforms.uAt.value.set(at.x * 0.5 + 0.5, at.y * 0.5 + 0.5);
        uniforms.uPower.value = power;
        if (power > 0) run(rays, beams); // 해가 보이지 않으면 건너뛴다
        bright.uniforms.luminosityThreshold.value = now.bloomCut;
        mix.uniforms.bloomStrength.value = now.bloom;
        run(bright, renderTargetBright);
        bloom.separableBlurMaterials.forEach((m, i) => {
          for (const [from, to, x] of [[i ? V[i - 1] : renderTargetBright, H[i], 1], [H[i], V[i], 0]] as const) {
            m.uniforms.colorTexture.value = from.texture;
            m.uniforms.direction.value.set(x, 1 - x);
            run(m, to);
          }
        });
        run(mix, H[0]);
      }
      run(last, null);
    },
    dispose() { for (const o of [shot, beams, rays, last, bloom, quad]) o.dispose(); }, // 남으면 화질을 바꿀 때마다 그래픽 메모리에 쌓인다
  };
};

export const createView = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, onLevel: (l: Level) => void, water: { setMirror(w: number, h: number): void; drawMirror(r: THREE.WebGLRenderer, s: THREE.Scene, c: THREE.PerspectiveCamera, rest?: boolean): void }) => {
  const at = new THREE.Vector3(), size = new THREE.Vector2();
  let { level, fixed } = pickLevel();
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = look.exposure;
  const smooth = LITE || renderer.getContextAttributes()?.antialias; // 화면 자체가 계단을 다듬는지. 아니면 낮은 화질도 마무리를 거쳐 다듬는다
  let finish: ReturnType<typeof createFinish> | null = null;
  scene.matrixWorldAutoUpdate = false;
  let [w, h] = [1, 1], drawn = false;
  // 핸드폰은 알아볼 수 없게 깨지는 최저까지는 스스로 내리지 않는다
  const phone = matchMedia('(pointer: coarse)').matches, tune = createTune(order.indexOf(level), phone ? 1 : 0);
  tune.now.fixed = fixed;
  const setRatio = () => {
    const q = look.quality[level], k = (phone ? q.touchRatio : q.pixelRatio) * look.scales[tune.now.scale];
    renderer.setPixelRatio(k < 1 ? k : Math.min(devicePixelRatio, k));
  };
  const apply = () => {
    const q = look.quality[level];
    setRatio();
    finish?.dispose();
    finish = q.post || !smooth ? createFinish(renderer, q.msaa, q.post) : null;
    onLevel(level);
    resize(w, h);
  };
  const resize = (nw: number, nh: number) => {
    [w, h] = [nw, nh];
    renderer.setSize(w, h);
    shared.uDot.value = renderer.getPixelRatio() / look.quality.high.pixelRatio;
    renderer.getDrawingBufferSize(size);
    finish?.setSize(size.x, size.y);
    const m = look.quality[level].mirror;
    water.setMirror(m && w * m, m && h * m);
    if (drawn) render(); // 크기나 화질을 바꾸면 화면이 지워진다. 빈 화면이 나가기 전에 바로 그린다
  };
  const render = (rest = false) => {
    drawn = true;
    scene.updateMatrixWorld(); // 물에 비친 그림과 화면이 함께 쓴다. 그릴 때마다 다시 하지 않는다
    water.drawMirror(renderer, scene, camera, rest);
    if (!finish) { // 마무리가 없으면 하늘과 물이 비워 둔 투명도 칸을 채운다. 안 채우면 그 자리에 뒤의 쪽 바탕이 비친다
      renderer.render(scene, camera);
      const gl = renderer.getContext();
      gl.colorMask(false, false, false, true); renderer.clear(true, false, false); gl.colorMask(true, true, true, true);
      return;
    }
    at.copy(camera.position).addScaledVector(sunDir, 500).project(camera);
    const seen = at.z < 1 ? Math.max(0, 1 - Math.max(0, Math.max(Math.abs(at.x), Math.abs(at.y)) - 0.9) * 2) : 0;
    finish.draw(scene, camera, at, seen * now.rays * shared.uUp.value);
  };
  return {
    // 셰이더를 뒤에서 한꺼번에 준비한다. 첫 장면을 그리며 하나씩 하면 그동안 화면이 굳는다
    async warm(thin: THREE.Mesh[] = [], ghostOf?: (o: THREE.Mesh) => THREE.Material) {
      renderer.setRenderTarget(finish?.shot ?? null); // 그릴 곳에 따라 셰이더가 다르다
      const jobs: Promise<unknown>[] = [renderer.compileAsync(scene, camera)];
      for (const o of thin) {
        const solid = o.material;
        o.material = ghostOf!(o);
        jobs.push(renderer.compileAsync(o, camera, scene));
        o.material = solid;
      }
      const done = Promise.all(jobs);
      renderer.setRenderTarget(null);
      await Promise.race([done.catch(() => {}), new Promise((r) => setTimeout(r, look.warmSeconds * 1000))]);
    },
    hold: tune.hold,
    settle: tune.settle,
    get cap() { return tune.now.cap; },
    levels: order,
    get level() { return level; },
    apply, resize, render,
    // 1초마다. 기기 빠르기를 다시 재야 하면 true
    report(fps: number) {
      const old = level, say = tune.report(fps);
      if (say !== 'step') return say === 'probe';
      level = order[tune.now.level];
      if (level !== old) apply();
      else setRatio(), resize(w, h);
    },
    change(by: number) {
      tune.now.fixed = true;
      tune.now.scale = 0;
      level = order[tune.now.level = THREE.MathUtils.clamp(tune.now.level + by, 0, order.length - 1)];
      try { localStorage.setItem(KEY, level); } catch {}
      apply();
    },
  };
};
