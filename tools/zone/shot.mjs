// node tools/zone/shot.mjs <주소> <저장할 폴더> [빛,…] [자리,…] [1280x720] — 같은 시각·난수·카메라로 시험 구역을 찍는다
import { chromium } from 'playwright';
const [url, out, moods = 'sunset,night,white', views = 'field,hero,house,shore,whole', size = '1280x720', search = ''] = process.argv.slice(2), [w, h] = size.split('x').map(Number);
const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 160, height: 90 } })).newPage(), said = new Set();
p.on('pageerror', (e) => said.add(e.message)); p.on('console', (m) => m.type() === 'error' && said.add(m.text().slice(0, 500)));
await p.addInitScript(() => { // 가짜 시계: 한 장면에 __dt(1000분의 1초)씩만 흐르고 __to에서 멈춘다
  const raf = requestAnimationFrame.bind(window); let n = 0;
  Object.assign(window, { __dt: 1e-4, __to: Infinity, __n: () => n, __set: (v) => { n = v; } });
  window.requestAnimationFrame = (f) => raf(function go() { if (n >= window.__to) return raf(go); f((n += window.__dt)); });
  window.__run = (ms, dt = 50) => new Promise((done) => { window.__dt = dt; window.__to = window.__n() + ms - 0.001; const k = setInterval(() => window.__n() >= window.__to && (clearInterval(k), setTimeout(done, 30)), 4); });
});
await p.goto(`${url}/?q=high&still${search}`);
await p.waitForFunction(() => window.zone?.ready(), null, { timeout: 150000, polling: 200 });
await p.addStyleTag({ content: 'body>*:not(canvas){display:none!important}' });
await p.evaluate(async () => { window.__to = 0; await new Promise((r) => setTimeout(r, 60)); window.__set(40000); window.zone.at('whole'); await window.__run(900); }); // 눈을 깜빡이기(2초) 전에 찍는다
for (const mood of moods.split(',')) {
  if (process.env.NOLAMP) await p.evaluate(() => window.zone.lamps(false));
  await p.evaluate(async (m) => { window.zone.mood(m); await window.__run(300); }, mood);
  for (const view of views.split(',')) {
    await p.evaluate(async ({ v, at }) => { window.__set(at); window.zone.at(v); }, { v: view, at: +(process.env.AT ?? 41200) });
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(() => window.__run(150));
    await p.screenshot({ path: `${out}/${mood}-${view}.png`, timeout: 170000 });
    await p.setViewportSize({ width: 160, height: 90 });
  }
}
if (process.env.INFO) console.log(JSON.stringify(await p.evaluate(() => ({ calls: game.renderer.info.render.calls, tris: game.renderer.info.render.triangles }))));
if (said.size) console.log('오류', [...said]);
await b.close();
