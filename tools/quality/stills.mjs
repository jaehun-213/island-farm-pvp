// 멈춘 장면 S1~S4를 찍는다: node tools/quality/stills.mjs <저장할 폴더> [이름…]
import { launch, open, shot } from './stage.mjs';
const [out, ...names] = process.argv.slice(2);
const S1 = { me: [0.35, 1.2], turn: { yaw: 0.2, pitch: 0.02, zoom: 1 } };
export const stills = {
  'S1-day': { time: 'day', ...S1 }, 'S1-sunset': { time: 'sunset', ...S1 }, 'S1-night': { time: 'night', ...S1 },
  'S2-day': { time: 'day', me: [0.35, 5.2], face: 0.5, cam: { at: [1.5, 1.35, 7.6], to: [0.35, 0.95, 5.2], fov: 40 } },
  'S2-sunset': { time: 'sunset', me: [0.35, 5.2], face: 0.5, cam: { at: [1.5, 1.35, 7.6], to: [0.35, 0.95, 5.2], fov: 40 } },
  'S3-day': { time: 'day', me: [0, 4], cam: { at: [3.2, 3.4, 8.6], to: [-5, 2.2, -40], fov: 52 } },
  'S3-sunset': { time: 'sunset', me: [0, 4], cam: { at: [3.2, 3.4, 8.6], to: [-5, 2.2, -40], fov: 52 } },
  'S4-sunset': { time: 'sunset', me: [1.2, 2.4], cam: { at: [3.1, 1.5, 7.6], to: [-0.3, 2.9, -1.6], fov: 52 } },
  'S4-night': { time: 'night', me: [1.2, 2.4], cam: { at: [3.1, 1.5, 7.6], to: [-0.3, 2.9, -1.6], fov: 52 } },
  'lobby-day': { time: 'day', place: 'lobby' }, 'lobby-night': { time: 'night', place: 'lobby' },
  'easy': { time: 'day', place: 'easy' }, 'hard': { time: 'day', place: 'hard' },
};
const b = await launch(), todo = names.length ? names : Object.keys(stills), p = await open(b);
for (const id of todo) {
  const s = stills[id], t0 = Date.now();
  const say = await p.evaluate(async (s) => {
    const g = window.game;
    window.__cam = null;
    g.daytime.stop({ day: 0.24, sunset: 0.55, night: 0.83 }[s.time]);
    if (g.place() !== (s.place ?? 'home')) g.daytime.ahead(['easy', 'normal', 'hard'].includes(s.place)), g.go(s.place ?? 'home');
    while (g.daytime.load() < 1);
    if (s.me) g.player.position.set(s.me[0], 0, s.me[1]);
    await window.__run(300);
    if (s.turn) Object.assign(g.turn, s.turn);
    if (!s.turn) g.player.rotation.y = s.face ?? Math.PI;
    window.__cam = s.cam ?? null;
    window.__set(40000); window.__seed();
    await window.__run(1500);
    return { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles };
  }, s);
  await shot(p, `${out}/${id}.png`, [1280, 720]);
  console.log(id, JSON.stringify(say), Date.now() - t0);
}
console.log('오류', [...p.errors]);
await b.close();
