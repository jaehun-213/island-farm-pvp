import * as THREE from 'three';
import { shared } from './common';
import { createMusic } from './music';
import musicCfg from '../../../data/music.json';
import weapons from '../../../data/weapons.json';

// 알갱이 효과 한 묶음: 물보라, 흙먼지, 수확 반짝임. 자리를 돌려 쓴다
type Puff = { at: THREE.Vector3; count: number; color: THREE.ColorRepresentation; size: number; speed: number; up: number; life: number; gravity: number; spread?: number };
export const createPuffs = (scene: THREE.Scene, max = 700) => {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
  const vel = new Float32Array(max * 3), life = new Float32Array(max), full = new Float32Array(max), grav = new Float32Array(max);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('tint', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const uniforms = { uScale: { value: 700 } };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec4 tint; attribute float size; uniform float uScale; varying vec4 vC; void main(){ vC = tint; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = min(size * uScale / max(-m.z, 0.3), 90.0); }',
    fragmentShader: 'varying vec4 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = vC.a * (1.0 - smoothstep(0.35, 1.0, r)); if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  points.frustumCulled = false;
  points.renderOrder = 8;
  scene.add(points);
  let next = 0;
  const c = new THREE.Color();
  const burst = (p: Puff) => {
    c.set(p.color);
    for (let k = 0; k < p.count; k++, next = (next + 1) % max) {
      const a = Math.random() * 6.283, s = Math.random(), sp = p.spread ?? 0.1;
      pos.set([p.at.x + (Math.random() - 0.5) * sp, p.at.y, p.at.z + (Math.random() - 0.5) * sp], next * 3);
      vel.set([Math.cos(a) * p.speed * s, p.up * (0.45 + Math.random() * 0.75), Math.sin(a) * p.speed * s], next * 3);
      col.set([c.r, c.g, c.b, 1], next * 4);
      size[next] = p.size * (0.5 + Math.random());
      life[next] = full[next] = p.life * (0.6 + Math.random() * 0.6);
      grav[next] = p.gravity;
    }
  };
  const update = (dt: number, height: number) => {
    uniforms.uScale.value = height;
    for (let i = 0; i < max; i++) {
      if (life[i] <= 0) { col[i * 4 + 3] = 0; continue; }
      life[i] -= dt;
      vel[i * 3 + 1] -= grav[i] * dt;
      for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
      col[i * 4 + 3] = Math.max(0, life[i] / full[i]) * 0.85;
    }
    geo.attributes.position.needsUpdate = geo.attributes.tint.needsUpdate = geo.attributes.size.needsUpdate = true;
  };
  return { burst, update };
};

// 공기 중 알갱이: 꽃가루(내 섬), 모래 먼지, 재, 눈. 색과 움직임은 장소 분위기(data/places.json)에서
export const createMotes = (scene: THREE.Scene, count: number) => {
  const p = new Float32Array(count * 3);
  for (let i = 0; i < p.length; i++) p[i] = Math.random();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uDot; uniform vec3 uPlayer, uMoteMove; varying float vA; void main(){
      vec3 box = vec3(13.0, 3.2, 13.0);
      vec3 q = position * box + uTime * uMoteMove * (0.7 + 0.6 * position.zxy) + vec3(0.0, sin(uTime * 0.4 + position.x * 30.0) * 0.25, 0.0);
      q = mod(q - vec3(uPlayer.x, 0.0, uPlayer.z), box) - vec3(6.5, 0.0, 8.0) + vec3(uPlayer.x, 0.15, uPlayer.z);
      vA = 0.35 + 0.65 * sin(uTime * (0.8 + position.y) + position.z * 40.0);
      vec4 m = viewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = max(clamp(26.0 / -m.z, 1.5, 7.0) * uDot, 1.0); }`,
    fragmentShader: 'varying float vA; uniform vec3 uMote; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uMote, max(vA, 0.0) * 0.55 * (1.0 - smoothstep(0.1, 1.0, r)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  pts.frustumCulled = false;
  pts.renderOrder = 9;
  scene.add(pts);
};

// 소리도 파일 없이 만든다. 브라우저 규칙상 첫 입력 뒤에 시작한다
type Air = { type: BiquadFilterType; hz: number; q: number; vol: number; every: number };
const places = musicCfg.places as Record<string, { air: Air[]; bird?: boolean; step: number }>;
export const createSound = () => {
  let ctx: AudioContext | null = null, out: GainNode, tune: GainNode, noise: AudioBuffer, music: ReturnType<typeof createMusic>;
  let volume = { music: 1, effects: 1 }, at = 'home', wind: { gain: AudioParam; stop: (at: number) => void } | null = null;
  const level = () => {
    if (!ctx) return;
    // 귀는 큰 소리의 차이를 덜 느끼므로 제곱해서 고르게 줄어드는 것처럼 들리게 한다
    out.gain.value = volume.effects ** 2 * musicCfg.master;
    tune.gain.value = volume.music ** 2 * musicCfg.master;
  };
  // 파도와 바람: 거른 잡음 여러 겹이 서로 다른 박자로 커졌다 작아진다
  const air = (layers: Air[]) => {
    const bus = ctx!.createGain(), nodes: AudioScheduledSourceNode[] = [];
    bus.connect(out);
    for (const { type, hz, q, vol, every } of layers) {
      const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain(), lfo = ctx!.createOscillator(), depth = ctx!.createGain();
      s.buffer = noise; s.loop = true;
      f.type = type; f.frequency.value = hz; f.Q.value = q;
      g.gain.value = vol * 0.6; lfo.frequency.value = every; depth.gain.value = vol * 0.5;
      lfo.connect(depth).connect(g.gain);
      s.connect(f).connect(g).connect(bus);
      s.start(0, Math.random() * 3); lfo.start();
      nodes.push(s, lfo);
    }
    return { gain: bus.gain, stop: (at: number) => nodes.forEach((n) => n.stop(at)) };
  };
  // 땅마다 다른 바람 소리로 서서히 바꾼다
  const blow = () => {
    const t = ctx!.currentTime, slow = musicCfg.fade / 3;
    wind?.gain.setTargetAtTime(0, t, slow);
    wind?.stop(t + musicCfg.fade * 2);
    wind = air(places[at].air);
    wind.gain.value = 0;
    wind.gain.setTargetAtTime(1, t, slow);
  };
  // 새소리: 새가 있는 곳에서만 가끔 두세 번 지저귄다
  const chirp = () => {
    const { every, hz, vol } = musicCfg.bird;
    setTimeout(chirp, every * (0.5 + Math.random()) * 1000);
    if (!places[at].bird || ctx!.state !== 'running') return;
    const top = hz * (0.85 + Math.random() * 0.3), n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const t = ctx!.currentTime + i * 0.17, o = ctx!.createOscillator(), g = ctx!.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(top * 0.8, t); o.frequency.exponentialRampToValueAtTime(top, t + 0.04); o.frequency.exponentialRampToValueAtTime(top * 0.7, t + 0.12);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.13);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.15);
    }
  };
  const start = () => {
    if (ctx) return void (ctx.state !== 'running' && !document.hidden && ctx.resume());
    try {
      ctx = new AudioContext();
    } catch { return; }
    out = ctx.createGain();
    // 여러 소리가 겹쳐도 찢어지지 않게 마지막에 눌러 준다
    const press = new DynamicsCompressorNode(ctx, { threshold: -10, ratio: 8, attack: 0.003, release: 0.2 });
    press.connect(ctx.destination);
    out.connect(press);
    tune = ctx.createGain();
    tune.connect(press);
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    air(musicCfg.waves as Air[]);
    level();
    music = createMusic(ctx, tune, noise);
    music.place(at);
    blow();
    setTimeout(chirp, musicCfg.bird.every * 500);
    setInterval(() => ctx!.state === 'running' && volume.music > 0 && music.fill(ctx!.currentTime + musicCfg.ahead), 60);
  };
  // 다른 앱이나 탭으로 가면 소리를 멈춘다
  document.addEventListener('visibilitychange', () => document.hidden ? ctx?.suspend() : ctx?.resume());
  const tone = (freqs: number[], gap: number, len: number, type: OscillatorType = 'triangle', vol = 0.18) => {
    if (!ctx) return;
    freqs.forEach((hz, i) => {
      const t = ctx!.currentTime + i * gap, o = ctx!.createOscillator(), g = ctx!.createGain();
      o.type = type; o.frequency.value = hz;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
      o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.05);
    });
  };
  const hiss = (hz: number, len: number, vol: number, wait = 0) => {
    if (!ctx) return;
    const t = ctx.currentTime + wait, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = 'bandpass'; f.frequency.value = hz * (0.9 + Math.random() * 0.2); f.Q.value = 0.8; // 매번 조금씩 다르게
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 3, len + 0.05);
  };
  // 뽁: 음이 빠르게 떨어지는 짧고 둔한 소리
  const pop = (hz: number, len: number, vol: number, wait = 0) => {
    if (!ctx) return;
    const t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(hz * 0.4, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  };
  // 쓱: 부풀었다 가라앉는 부드러운 소리. 갑자기 시작하지 않아 터지는 소리로 들리지 않는다
  const swell = (node: AudioScheduledSourceNode & { connect(to: AudioNode): AudioNode }, hz: AudioParam, from: number, to: number, len: number, vol: number, wait: number, filter?: AudioNode) => {
    const t = ctx!.currentTime + wait, g = ctx!.createGain();
    hz.setValueAtTime(from, t); hz.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueCurveAtTime(Float32Array.from({ length: 33 }, (_, i) => vol * Math.sin((i / 32) ** 0.7 * Math.PI) ** 2), t, len);
    (filter ? node.connect(filter) : node).connect(g).connect(out);
    node.start(t); node.stop(t + len + 0.02);
  };
  const rub = (from: number, to: number, len: number, vol: number, wait = 0) => {
    const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter();
    s.buffer = noise; s.loop = true; s.loopStart = Math.random() * 3; f.type = 'bandpass'; f.Q.value = 0.9;
    swell(s, f.frequency, from, to, len, vol, wait, f);
  };
  let pickAt = 0;
  return {
    start,
    setVolume: (to: typeof volume) => { volume = to; level(); },
    place: (id: string) => { at = id; if (ctx) { music.place(id); blow(); } },
    // 잎이 쓸리고(스윽) 흙에서 뿌리가 빠진다(쑥). 동전 같은 맑은 음도, 콩알탄처럼 갑자기 터지는 잡음도 쓰지 않는다. 이어서 거두면 뽑는 소리가 조금씩 높아진다
    // 트랙터는 한꺼번에 여러 칸을 거두므로 소리를 겹치지 않고, 잎이 쓸리는 소리만 잔잔하게 이어진다
    harvest: (run = 0, ride = false) => {
      if (!ctx || ctx.currentTime < pickAt) return;
      pickAt = ctx.currentTime + 0.12;
      const k = 0.92 + Math.random() * 0.16;
      rub(700 * k, 1500 * k, ride ? 0.34 : 0.24, ride ? 0.2 : 0.5);
      if (ride) return;
      const o = ctx.createOscillator(), up = 2 ** (Math.min(run, 9) / 12);
      rub(260, 480, 0.13, 0.5, 0.07);
      swell(o, o.frequency, 170 * up, 290 * up, 0.13, 0.16, 0.07);
    },
    tap: () => pop(520, 0.07, 0.14), // 능력 나무에서 고를 때
    cheer: () => { hiss(2600, 0.14, 0.25); tone([523, 784], 0.07, 0.22); }, // 등대 한 층, 개간 끝
    plant: () => { hiss(700, 0.16, 0.35); tone([330], 0, 0.14, 'sine', 0.14); },
    step: () => hiss(places[at].step, 0.07, 0.05),
    engine: (go: boolean) => { tone([go ? 74 : 58], 0, 0.09, 'sawtooth', 0.05); hiss(go ? 320 : 220, 0.07, 0.07); },
    cast: () => hiss(1700, 0.28, 0.14),
    splash: () => hiss(1100, 0.45, 0.32),
    bite: () => tone([880, 1175, 880, 1175], 0.08, 0.16, 'triangle', 0.14),
    caught: (rare = false) => tone(rare ? [523, 659, 784, 1047, 1319, 1568, 2093] : [523, 659, 784, 1047], 0.09, rare ? 0.6 : 0.35),
    missed: () => tone([330, 247], 0.13, 0.25, 'sine'),
    coin: () => tone([988, 1319], 0.07, 0.3, 'square', 0.05),
    // 전투: 총마다 다른 발사음(터지는 소리 + 낮은 울림 + 메아리), 갈아 끼우기, 칼, 맞힘 표시음, 맞음. far는 나와의 거리(m)
    gun: ({ crack, low, len, thump, vol, tail }: (typeof weapons.sounds)['rifle'], far = 0) => {
      if (!ctx) return;
      const t = ctx.currentTime, k = 1 / (1 + far * weapons.soundFar), dull = 1 / (1 + far * 0.05), wild = 0.94 + Math.random() * 0.12;
      for (const [top, end, long, loud] of [[crack * dull, low, len, vol * k], [700, 180, tail, vol * k * 0.22]]) {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = noise; f.type = 'lowpass'; f.Q.value = 0.7;
        f.frequency.setValueAtTime(top * wild, t); f.frequency.exponentialRampToValueAtTime(end, t + long);
        g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.0006, t + long);
        s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 3, long + 0.05);
      }
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(thump * wild, t); o.frequency.exponentialRampToValueAtTime(thump * 0.3, t + 0.1);
      g.gain.setValueAtTime(vol * k * 0.9, t); g.gain.exponentialRampToValueAtTime(0.0006, t + 0.13);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.15);
    },
    click: (hz = 2600) => { hiss(hz, 0.035, 0.3); tone([hz * 0.32], 0, 0.03, 'square', 0.03); },
    knife: () => { hiss(3800, 0.11, 0.2); hiss(1300, 0.16, 0.16); },
    whiz: () => hiss(5200, 0.09, 0.16),
    mark: (head = false) => head ? tone([2093, 2794], 0.03, 0.11, 'square', 0.05) : tone([1319], 0, 0.05, 'square', 0.045),
    hit: () => { hiss(420, 0.13, 0.6); tone([105, 70], 0.03, 0.15, 'square', 0.12); },
    heal: () => tone([523, 659, 784], 0.06, 0.28, 'sine', 0.13),
    streak: (n: number) => tone([523, 659, 784].map((f) => f * 2 ** (Math.min(n, 9) / 12)), 0.07, 0.34, 'triangle', 0.16), // 이어서 쓰러뜨릴수록 높아진다
    die: () => tone([392, 330, 262, 196], 0.13, 0.4, 'triangle', 0.16),
  };
};
