// 잎·흙 소리. 진짜 소리가 그렇듯 아주 짧은 스침(알갱이) 수백 개를 겹쳐 만든다. 잡음 한 덩어리를 거르기만 하면 바람이나 터지는 소리로 들린다
export type Recipe = {
  len: number; // 초
  // hz: 알갱이마다 고르는 높이, ms: 알갱이 길이, rate: 1초에 몇 개, vol: 가장 클 때의 세기, wild: 알갱이끼리의 세기 차이, shape: [초, 세기]
  grains: { hz: number[]; ms: number[]; rate: number; vol: number; wild: number; shape: number[][] }[];
  thuds: { at: number; hz: number[]; len: number; rise: number; vol: number }[]; // 흙이 눌리는 낮고 둔한 울림
};

const between = ([a, b]: number[], k: number) => a * (b / a) ** k;
const level = (shape: number[][], t: number) => {
  const i = shape.findIndex(([at]) => at > t);
  if (i < 1) return 0;
  const [[t0, a], [t1, b]] = [shape[i - 1], shape[i]], k = (t - t0) / (t1 - t0);
  return a + (b - a) * k * k * (3 - 2 * k);
};

export const cook = ({ len, grains, thuds }: Recipe, rate: number, rnd = Math.random) => {
  const out = new Float32Array(Math.ceil(len * rate));
  for (const g of grains) {
    const lay = new Float32Array(out.length);
    for (let n = g.rate * len; n > 0; n--) {
      const at = rnd() * len, loud = level(g.shape, at);
      if (!loud) continue;
      const size = Math.round((between(g.ms, rnd()) / 1000) * rate), from = Math.round(at * rate), hz = between(g.hz, rnd());
      const amp = loud * Math.exp((rnd() + rnd() - 1) * 2 * g.wild), w = (2 * Math.PI * hz) / rate, r = Math.exp(-w * 0.35);
      const [c1, c2] = [2 * r * Math.cos(w), -r * r];
      let y1 = 0, y2 = 0, x2 = 0, x1 = 0, seed = (rnd() * 4294967296) | 0;
      const end = Math.min(size, lay.length - from), bell = 1 / (size * size / 4);
      for (let i = 0; i < end; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0; // Math.random보다 훨씬 빠른 잡음
        const x = seed / 2147483648, y = (1 - r) * (x - x2) + c1 * y1 + c2 * y2, swell = i * (size - i) * bell; // 그 높이 둘레만 남긴 잡음
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        lay[from + i] += y * amp * swell * swell;
      }
    }
    // 가장 큰 10ms의 세기를 vol에 맞춘다
    const step = Math.round(rate / 100);
    let top = 0;
    for (let i = 0, sum = 0; i < lay.length; i++) {
      sum += lay[i] * lay[i];
      if (i % step === step - 1) (top = Math.max(top, Math.sqrt(sum / step))), (sum = 0);
    }
    if (top) for (let i = 0; i < out.length; i++) out[i] += (lay[i] / top) * g.vol;
  }
  for (const { at, hz, len: long, rise, vol } of thuds) {
    let turn = 0;
    for (let i = 0, from = Math.round(at * rate), n = Math.round(long * rate); i < n && from + i < out.length; i++) {
      const t = i / rate, up = Math.min(1, t / rise);
      turn += (2 * Math.PI * between(hz, i / n)) / rate;
      out[from + i] += Math.sin(turn) * vol * up * up * (3 - 2 * up) * (1 - i / n) ** 2;
    }
  }
  return out;
};
