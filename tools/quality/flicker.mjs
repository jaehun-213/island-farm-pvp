// E5 떨림: 카메라를 세운 60장과 천천히(한 장에 0.1도) 돌린 60장을 저장한다. 판정은 flicker.py
// node tools/quality/flicker.mjs <그림 폴더> <장소> [화질] [시각]
import { launch, open } from './stage.mjs';
import { mkdirSync } from 'fs';
const [dir, place, q = 'high', time = 'sunset'] = process.argv.slice(2), b = await launch(), p = await open(b, { q, search: 'time=' + time });
await p.evaluate(async (place) => {
  const g = window.game;
  if (g.place() !== place) { g.daytime.ahead(['easy', 'hard'].includes(place)); g.go(place); while (g.daytime.load() < 1); }
  if (g.fight?.me) g.fight.me.shield = 1e9;
  await window.__run(1500);
}, place);
const [W, N] = [+(process.env.W ?? 640), +(process.env.N ?? 60)];
await p.setViewportSize({ width: W, height: W * 9 / 16 });
const c = { home: [[6, 3, 7], -2.45], lobby: [[3, 3, 9], -2.9], hard: [[0, 2.6, 46], Math.PI] }[place];
mkdirSync(dir, { recursive: true });
for (const [name, turn] of [['still', 0], ['turn', 0.1 * Math.PI / 180]]) for (let i = 0; i < N; i++) {
  const a = c[1] + turn * i;
  await p.evaluate(async ([at, a]) => { window.__cam = { at, to: [at[0] + Math.sin(a) * 10, at[1] - 1.8, at[2] + Math.cos(a) * 10], fov: 50 }; await window.__run(16.7, 16.7); }, [c[0], a]);
  await p.screenshot({ path: `${dir}/${name}-${String(i).padStart(2, '0')}.png` });
}
console.log('오류', [...p.errors]);
await b.close();
