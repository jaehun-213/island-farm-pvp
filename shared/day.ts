import day from '../data/day.json';

// 시간의 흐름: 하루의 어디쯤인지(0~1)로 두 모습을 섞는 정도와 해·달의 방향을 계산한다
export type LookId = keyof typeof day.looks;
export type Look = (typeof day.looks)['day'];
const length = day.minutes * 60000, plan = day.plan as [number, LookId][];
const smooth = (k: number) => k * k * (3 - 2 * k);

// 처음 하는 사람의 시계가 노을에서 시작하도록 맞추는 값. 기기에 한 번 적어 두고 계속 쓴다
export const clockFrom = (now: number) => now - day.start * length;
export const timeAt = (now: number, zero: number) => ((((now - zero) % length) + length) % length) / length;

// 지금 섞을 두 모습과 정도, 그다음에 올 모습(하늘 그림을 미리 그려 둔다)
export const looksAt = (t: number) => {
  const i = Math.max(1, plan.findIndex(([at]) => at > t)), [a, from] = plan[i - 1], [b, to] = plan[i];
  return { from, to, k: from === to ? 0 : smooth((t - a) / (b - a)), next: from === to ? plan[i + 1]?.[1] ?? plan[1][1] : to };
};

// 그 모습이 이어지는 동안의 한가운데(확인용으로 시각을 멈출 때)
export const middleOf = (id: LookId) => { const i = plan.findIndex(([, x], k) => x === id && plan[k + 1]?.[1] === id); return (plan[i][0] + plan[i + 1][0]) / 2; };

// 해나 달의 방향과 세기. 바뀌는 순간에는 둘 다 세기가 0이라 그림자가 튀지 않는다
export const lightAt = (t: number, out: number[] = [0, 1, 0]) => {
  for (const p of day.path) for (const at of [t, t - 1]) {
    const last = p.at.length - 1;
    if (at < p.at[0] || at >= p.at[last]) continue;
    const i = p.at.findIndex((x) => x > at), k = (at - p.at[i - 1]) / (p.at[i] - p.at[i - 1]);
    for (let j = 0; j < 3; j++) out[j] = p.dir[i - 1][j] + (p.dir[i][j] - p.dir[i - 1][j]) * k;
    const n = Math.hypot(out[0], out[1], out[2]);
    for (let j = 0; j < 3; j++) out[j] /= n;
    return { dir: out, moon: p.body === 'moon', up: smooth(Math.min(1, (at - p.at[0]) / day.rise, (p.at[last] - at) / day.rise)) };
  }
  throw new Error(`하늘에 아무것도 없는 시각: ${t}`);
};

// 두 모습을 섞는다. 해와 달의 모양은 서로 섞지 않고 떠 있는 쪽 것을 쓴다
const BODY = ['disc', 'discSize', 'sunGlow', 'sunAmount'];
type Flat = Record<string, number | number[]>;
const flat = (id: LookId) => day.looks[id] as unknown as Flat;
export const mixLooks = (from: LookId, to: LookId, k: number, moon: boolean, out: Look) => {
  const [a, b, o] = [flat(from), flat(to), out as unknown as Flat];
  const sky = moon ? flat('night') : from === 'night' ? b : to === 'night' ? a : null;
  for (const key in a) {
    const [x, y] = sky && BODY.includes(key) ? [sky[key], sky[key]] : [a[key], b[key]];
    if (typeof x === 'number') o[key] = x + ((y as number) - x) * k;
    else for (let i = 0; i < x.length; i++) (o[key] as number[])[i] = x[i] + ((y as number[])[i] - x[i]) * k;
  }
  return out;
};
export const copyLook = (id: LookId): Look => structuredClone(day.looks[id]) as Look;
