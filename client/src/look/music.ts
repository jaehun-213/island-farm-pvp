import cfg from '../../../data/music.json';

// 배경 음악도 파일 없이 연주한다. 곡(화음·가락·북)은 data/music.json에 음 높이 번호(60 = 가온 다)로 적혀 있다
type Song = { bpm: number; volume: number; chords: number[][]; bass: (number | null)[]; pluck: (number | null)[]; drums: { kick?: number[]; snare?: number[]; hat?: number[] }; leads: number[][][] };
const songs = cfg.songs as Record<string, Song>;
const places = cfg.places as Record<string, { song: string; shift: number }>;
const STEPS = 8; // 한 마디를 8분음표 8개로 센다

export const createMusic = (ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer) => {
  let name = '', shift = 0, bus: GainNode | null = null, step = 0, next = 0, heat = 0;
  // 결투장의 곡은 세 겹이다: 늘 흐르는 바탕, 상대가 보이면 더해지는 북, 맞붙으면 더해지는 가락. 소리는 미리 예약하므로 겹의 크기를 바꿔야 그 순간에 맞는다
  type Layer = 'base' | 'drums' | 'lead';
  let layers: Record<Layer, GainNode> | null = null, layer: Layer = 'base';
  const H = cfg.heat;
  const fresh = (s: Song) => {
    bus = ctx.createGain();
    bus.gain.value = s.volume;
    bus.connect(out);
    layers = Object.fromEntries((['base', 'drums', 'lead'] as const).map((l) => { const g = ctx.createGain(); g.gain.value = s.drums.kick ? H[l][heat] : 1; g.connect(bus!); return [l, g]; })) as Record<Layer, GainNode>;
  };

  const note = (midi: number, at: number, len: number, vol: number, type: OscillatorType, soft = 0.01, cut = 0) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = 440 * 2 ** ((midi + shift - 69) / 12);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + soft);
    g.gain.exponentialRampToValueAtTime(0.0005, at + len);
    if (cut) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = cut;
      o.connect(f).connect(g);
    } else o.connect(g);
    g.connect(layers![layer]);
    o.start(at); o.stop(at + len + 0.02);
  };
  const brush = (at: number, hz: number, len: number, vol: number) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = 'highpass'; f.frequency.value = hz;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0005, at + len);
    s.connect(f).connect(g).connect(layers!.drums); s.start(at, (step * 0.37) % 3, len + 0.02);
  };
  const kick = (at: number) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, at); o.frequency.exponentialRampToValueAtTime(42, at + 0.11);
    g.gain.setValueAtTime(0.55, at); g.gain.exponentialRampToValueAtTime(0.0005, at + 0.2);
    o.connect(g).connect(layers!.drums); o.start(at); o.stop(at + 0.22);
  };

  // 8분음표 하나만큼의 소리를 예약한다
  const playStep = (s: Song, at: number, beat: number) => {
    const i = step % STEPS, bar = Math.floor(step / STEPS), chord = s.chords[bar % s.chords.length];
    const fast = !!s.drums.kick;
    const b = s.bass[i], p = s.pluck[i];
    if (b !== null) note(chord[0] + b, at, fast ? beat * 0.9 : beat * 3.6, fast ? 0.2 : 0.2, fast ? 'sawtooth' : 'triangle', 0.01, fast ? 520 : 0);
    if (p !== null) note(chord[p], at, fast ? beat * 0.8 : beat * 3, fast ? 0.07 : 0.13, 'triangle', 0.005);
    if (i === 0 && !fast) for (const n of chord.slice(1, 4)) note(n, at, beat * STEPS * 1.15, 0.035, 'sawtooth', beat * 3, 900);
    const lead = s.leads[Math.floor(bar / s.chords.length) % s.leads.length][bar % s.chords.length];
    layer = 'lead';
    if (lead?.[i]) {
      let hold = 1;
      while (i + hold < STEPS && !lead[i + hold]) hold++;
      if (fast) note(lead[i], at, beat * Math.min(hold, 3) * 1.1, 0.075, 'square', 0.01, 2400);
      else { note(lead[i], at, beat * hold * 1.5, 0.12, 'sine', 0.05); note(lead[i] + 12, at, beat * hold, 0.02, 'sine', 0.05); }
    }
    layer = 'base';
    if (s.drums.kick?.[i]) kick(at);
    if (s.drums.snare?.[i]) brush(at, 1400, 0.14, 0.2);
    if (s.drums.hat?.[i]) brush(at, 7000, 0.045, 0.09);
  };

  return {
    // 장소에 맞는 곡으로 바꾼다. 같은 곡이면 이어서 연주하고, 다르면 앞 곡을 서서히 줄인다
    place: (id: string) => {
      const to = places[id];
      if (to.song === name && to.shift === shift) return;
      const t = ctx.currentTime, old = bus;
      if (old) {
        old.gain.setValueAtTime(old.gain.value, t);
        old.gain.linearRampToValueAtTime(0, t + cfg.fade);
        setTimeout(() => old.disconnect(), cfg.fade * 1000 + 200);
      }
      ({ song: name, shift } = to);
      fresh(songs[name]);
      step = 0;
      next = t + (old ? cfg.fade : 0.1);
    },
    // 0 평소, 1 긴장(상대가 보임), 2 절정(맞붙음). 올라갈 때는 바로, 잦아들 때는 천천히. 절정에 들어서는 순간에는 북을 한 번 세게 친다
    heat: (to: number) => {
      if (to === heat || !layers || !songs[name].drums.kick) return void (heat = to);
      const t = ctx.currentTime, up = to > heat;
      for (const l of ['base', 'drums', 'lead'] as const) { const g = layers[l].gain; g.cancelScheduledValues(t); g.setTargetAtTime(H[l][to], t, up ? H.rise : H.fall); }
      if (up && to === 2) kick(t), brush(t, 2600, 0.9, 0.22);
      heat = to;
    },
    // until까지의 소리를 미리 예약한다. 화면이 멈칫해 늦었으면 지난 박자는 건너뛴다
    fill: (until: number) => {
      const s = songs[name];
      if (!s) return;
      const beat = 60 / s.bpm / 2;
      while (next < until) {
        if (next >= ctx.currentTime) playStep(s, next, beat);
        step++;
        next += beat;
      }
    },
  };
};
