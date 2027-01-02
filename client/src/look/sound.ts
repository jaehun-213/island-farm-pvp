import musicCfg from '../../../data/music.json';
import list from '../../../data/sounds.json';
import weapons from '../../../data/weapons.json';
import { now } from './common';
import { createMusic } from './music';

// 효과음: 진짜 녹음(CC0)을 잘라 겹쳐 만든 파일(client/public/sounds, tools/sounds.py)을 튼다. 음악은 코드로 연주한다
type Loop = keyof typeof list.loops;
type Once = keyof typeof list.takes;
type Air = { loop: string; vol: number; rate: number; every: number; lp?: number };
const places = musicCfg.places as Record<string, { air: Air[]; birds?: string[]; step: string }>;
const windows: Record<string, Once> = { shop: 'shop', barn: 'door', smith: 'hammer', enchant: 'hammer', bank: 'vault', skin: 'wear', bag: 'bag', lands: 'page', story: 'page', log: 'page', dex: 'page', tower: 'page', skill: 'page' };

// 브라우저 규칙상 첫 입력 뒤에 시작한다
export const createSound = () => {
  let ctx: AudioContext | null = null, out: GainNode, tune: GainNode, music: ReturnType<typeof createMusic>;
  let volume = { music: 1, effects: 1 }, at = 'home', wind: { gain: AudioParam; stop: (at: number) => void } | null = null;
  const level = () => {
    if (!ctx) return;
    // 귀는 큰 소리의 차이를 덜 느끼므로 제곱해서 고르게 줄어드는 것처럼 들리게 한다
    out.gain.value = volume.effects ** 2 * musicCfg.master;
    tune.gain.value = volume.music ** 2 * musicCfg.master;
  };
  const files = new Map<string, Promise<AudioBuffer | null>>(), ready: Partial<Record<Once, AudioBuffer[]>> = {};
  const load = (file: string) => {
    if (!files.has(file)) files.set(file, fetch(`sounds/${file}.mp3`).then((r) => r.arrayBuffer()).then((b) => ctx!.decodeAudioData(b)).catch(() => (files.delete(file), null)));
    return files.get(file)!;
  };
  // 여섯 개씩 차례로 받는다. 자주 쓰는 밭일·낚시 소리가 먼저다
  const loadAll = () => {
    const queue = Object.entries(list.takes).flatMap(([id, n]) => Array.from({ length: n }, (_, k) => [id as Once, k] as const));
    const next = async () => {
      for (let q = queue.shift(); q; q = queue.shift()) {
        const buf = await load(q[0] + q[1]);
        if (buf) (ready[q[0]] ??= []).push(buf);
      }
    };
    for (let i = 0; i < 6; i++) next();
  };
  // 한 번 나는 소리. 벌을 번갈아 쓰고 빠르기를 조금씩 바꿔 똑같이 되풀이되지 않게 한다. far: 멀수록 작고 둔하다(m)
  const play = (id: Once, { vol = 1, rate = 1, wait = 0, far = 0, side = 0 } = {}) => {
    const from = ready[id];
    if (!ctx || !from || ctx.state !== 'running') return;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = from[0];
    from.push(from.shift()!);
    s.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
    g.gain.value = (vol * (0.9 + Math.random() * 0.15)) / (1 + far * weapons.soundFar);
    if (far > 5) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 16000 / (1 + far * weapons.soundDull);
      s.connect(f).connect(g);
    } else s.connect(g);
    if (side) { // 왼쪽(-1)과 오른쪽(1)
      const p = ctx.createStereoPanner();
      p.pan.value = side;
      g.connect(p).connect(out);
    } else g.connect(out);
    s.start(ctx.currentTime + wait);
  };
  const around = async (id: Loop, rate: number) => {
    const buf = await load(`${id}0`);
    if (!buf) return null;
    const s = ctx!.createBufferSource();
    s.buffer = buf; s.loop = true; s.loopStart = list.pad / 2; s.loopEnd = list.pad / 2 + list.loops[id];
    s.playbackRate.value = rate;
    return s;
  };
  // 파도와 바람: 이어지는 녹음 여러 겹이 서로 다른 박자로 커졌다 작아진다
  const air = (layers: Air[]) => {
    const bus = ctx!.createGain(), nodes: AudioScheduledSourceNode[] = [];
    let end = Infinity;
    bus.connect(out);
    for (const { loop, vol, rate, every, lp } of layers) around(loop as Loop, rate).then((s) => {
      if (!s || ctx!.currentTime > end) return;
      const g = ctx!.createGain(), f = ctx!.createBiquadFilter(), lfo = ctx!.createOscillator(), depth = ctx!.createGain();
      f.type = 'lowpass'; f.frequency.value = lp ?? 18000;
      g.gain.value = vol * 0.75; lfo.frequency.value = every; depth.gain.value = vol * 0.35;
      lfo.connect(depth).connect(g.gain);
      s.connect(f).connect(g).connect(bus);
      s.start(0, s.loopStart + Math.random() * list.loops[loop as Loop]); lfo.start();
      nodes.push(s, lfo);
      if (end < Infinity) for (const n of [s, lfo]) n.stop(end);
    });
    return { gain: bus.gain, stop: (at: number) => { end = at; nodes.forEach((n) => n.stop(at)); } };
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
  // 새소리와 갈매기 울음: 새가 있는 곳에서만 가끔
  const chirp = () => {
    setTimeout(chirp, musicCfg.bird.every * (0.5 + Math.random()) * 1000);
    const birds = places[at].birds;
    if (birds && now.stars < 0.5) play(birds[Math.floor(Math.random() * birds.length)] as Once, { vol: 0.5 + Math.random() * 0.6 });
  };
  // 소리 장치를 여는 것만으로 한 장면이 걸리기도 해서, 나머지는 그다음에 만든다(타이틀을 누르는 순간 멈칫하지 않게)
  let opened: AudioContext | null = null;
  const start = () => {
    if (opened) return void (opened.state !== 'running' && !document.hidden && opened.resume());
    try {
      opened = new AudioContext();
    } catch { return; }
    setTimeout(build);
  };
  const build = () => {
    ctx = opened!;
    out = ctx.createGain();
    // 여러 소리가 겹쳐도 찢어지지 않게 마지막에 눌러 준다
    const press = new DynamicsCompressorNode(ctx, { threshold: -10, ratio: 8, attack: 0.003, release: 0.2 });
    // 그래도 1을 넘는 꼭대기는 부드럽게 눌러 찢어지지 않게 한다(0.75까지는 그대로)
    const half = new GainNode(ctx, { gain: 0.5 }), soft = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 4097 }, (_, i) => { const v = i / 1024 - 2, a = Math.abs(v); return a < 0.75 ? v : Math.sign(v) * (0.75 + 0.22 * Math.tanh((a - 0.75) / 0.22)); }) });
    press.connect(half).connect(soft).connect(ctx.destination);
    out.connect(press);
    tune = ctx.createGain();
    tune.connect(press);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    level();
    music = createMusic(ctx, tune, noise); // 잡음은 음악의 북소리에 쓴다
    music.place(at);
    loadAll();
    air(musicCfg.waves);
    blow();
    setTimeout(chirp, musicCfg.bird.every * 500);
    setInterval(() => ctx!.state === 'running' && volume.music > 0 && music.fill(ctx!.currentTime + musicCfg.ahead), 60);
  };
  // 다른 앱이나 탭으로 가면 소리를 멈춘다
  document.addEventListener('visibilitychange', () => document.hidden ? ctx?.suspend() : ctx?.resume());
  // 나무 건반(마림바): 맑은 바탕음 위에 네 배, 열 배 높은 소리가 먼저 사라진다
  const keys = (freqs: number[], gap: number, len: number, vol = 0.18) => {
    if (!ctx) return;
    freqs.forEach((hz, i) => {
      for (const [up, loud, short] of [[1, 1, 1], [3.93, 0.3, 0.3], [9.2, 0.1, 0.12]]) {
        const t = ctx!.currentTime + i * gap, o = ctx!.createOscillator(), g = ctx!.createGain();
        o.frequency.value = hz * up;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * loud, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + len * short);
        o.connect(g).connect(out); o.start(t); o.stop(t + len * short + 0.03);
      }
    });
  };
  // 누르고 있는 동안 이어지는 소리(트랙터, 뱃길). 부르기를 그치면 저절로 잦아든다
  const held: Partial<Record<Loop, { s: AudioBufferSourceNode; g: AudioParam } | null>> = {};
  const hold = (id: Loop, vol: number, rate = 1) => {
    if (!ctx || ctx.state !== 'running' || held[id] === null) return;
    const h = held[id], t = ctx.currentTime;
    if (!h) {
      held[id] = null; // 받는 중
      return void around(id, rate).then((s) => {
        if (!s) return;
        const g = ctx!.createGain();
        g.gain.value = 0;
        s.connect(g).connect(out); s.start();
        s.onended = () => delete held[id];
        held[id] = { s, g: g.gain };
        s.stop(ctx!.currentTime + 2);
      });
    }
    h.s.playbackRate.setTargetAtTime(rate, t, 0.15);
    h.g.cancelScheduledValues(t);
    h.g.setTargetAtTime(vol, t, 0.12);
    h.g.setTargetAtTime(0, t + 0.4, 0.15);
    h.s.stop(t + 2);
  };
  let farmAt = 0, creakAt = 0, casingAt = 0;
  const farm = (id: Once, rate = 1, rest = 0.09) => {
    if (!ctx || ctx.currentTime < farmAt) return; // 여러 칸을 함께 거둬도 소리는 겹치지 않는다
    farmAt = ctx.currentTime + rest;
    play(id, { rate, side: Math.random() * 0.5 - 0.25 }); // 귀 가까이에서 좌우로 조금씩 옮겨 다닌다
  };
  return {
    start,
    setVolume: (to: typeof volume) => { volume = to; level(); },
    heat: (to: number) => music?.heat(to),
    place: (id: string) => { at = id; if (ctx) { music.place(id); blow(); } },
    // 수확은 이어서 거둘수록 조금씩 높아진다. 트랙터는 잎 쓸리는 소리만 잔잔하게 잇는다
    harvest: (run = 0, ride = false) => ride ? farm('mow', 1, 0.36) : farm('harvest', 1 + Math.min(run, 9) * 0.012),
    plant: () => farm('plant'),
    plow: () => farm('plow'),
    tile: () => farm('tile'), // 새 흙칸이 솟을 때
    tap: () => play('tap'),
    open: (win: string) => play(windows[win] ?? 'tap'),
    close: () => play('close'),
    wear: () => play('wear'),
    cheer: () => { play('hammer'); play('hammer', { wait: 0.24 }); setTimeout(keys, 450, [523, 784], 0.1, 0.6, 0.2); }, // 등대 한 층, 개간 끝
    step: (side: number, run: number) => play(places[at].step as Once, { side: side * musicCfg.feet, vol: 0.85 + 0.3 * run, rate: 0.97 + 0.08 * run }), // 뛸수록 세고 짧게 디딘다
    jump: () => play('jump'),
    land: (k = 1) => play('land', { vol: 0.45 + 0.55 * k }),
    roll: (far = 0) => play('roll', { far }),
    engine: (go: boolean) => hold('engine', go ? 0.9 : 0.6, go ? 1.2 : 0.85),
    // 뱃길: 낮은 물살이 부풀었다 잦아들고, 물결이 뱃전을 치고, 가끔 나무가 삐걱댄다
    sail: (go: number) => {
      hold('hull', 0.5 + 0.5 * go, 0.86 + 0.24 * go); // 빠를수록 크고 높게
      if (!ctx || ctx.currentTime < creakAt) return;
      if (creakAt) play('creak');
      creakAt = ctx.currentTime + 2.4 + Math.random() * 3;
    },
    board: () => { play('wood'); play('wood', { wait: 0.22 }); play('splash', { vol: 0.5, wait: 0.35 }); },
    anvil: (far: number) => play('anvil', { far }),
    cast: () => play('cast'),
    splash: () => play('splash'),
    plop: (far: number) => play('plop', { far }), // 물고기가 뛰어올랐다 떨어진다
    bite: () => play('bite'),
    caught: (rare = false) => keys(rare ? [523, 659, 784, 1047, 1319, 1568, 2093] : [523, 659, 784, 1047], 0.09, rare ? 0.9 : 0.6, 0.16),
    missed: () => { play('missed'); keys([330, 247], 0.14, 0.4, 0.09); },
    coin: () => play('coin'),
    // 전투. far는 나와의 거리(m)
    gun: (kind: keyof typeof weapons.guns, far = 0) => {
      play(kind, { far });
      if (far || !ctx || ctx.currentTime < casingAt) return;
      casingAt = ctx.currentTime + 0.25;
      play('casing', { wait: kind === 'sniper' || kind === 'shotgun' ? 0.75 : 0.45 }); // 탄피가 떨어진다
      if (kind === 'sniper' || kind === 'shotgun') play('loaded', { vol: 0.6, wait: 0.38, rate: 1.1 }); // 다음 총알을 당겨 넣는다
    },
    thunder: () => play('thunder'),
    reload: (far = 0) => play('reload', { far }),
    loaded: () => play('loaded'),
    swap: (far = 0) => play('swap', { far }),
    knife: (far = 0) => play('knife', { far }),
    whiz: () => play('whiz'),
    mark: (head = false) => play(head ? 'head' : 'mark'),
    hit: () => play('hit'),
    heal: () => { play('heal'); keys([523, 659, 784], 0.07, 0.4, 0.07); },
    streak: (n: number) => keys([523, 659, 784].map((f) => f * 2 ** (Math.min(n, 9) / 12)), 0.07, 0.5, 0.16), // 이어서 쓰러뜨릴수록 높아진다
    die: (far = 0) => play('die', { far }),
  };
};
