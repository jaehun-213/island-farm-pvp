// node tools/zone/hero.mjs <주소> <저장할 폴더> <빛> — 주인공만 가까이: 앞·뒤·얼굴, 서 있는 8초, 걷다 멈추는 순간(늦게 따라오는 가방과 머리)
import { chromium } from 'playwright';
const [url, out, mood = 'white', what = 'front,back,face,idle,walk'] = process.argv.slice(2);
const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 160, height: 90 } })).newPage();
p.on('pageerror', (e) => console.log(e.message));
await p.addInitScript(() => {
  const raf = requestAnimationFrame.bind(window); let n = 0;
  Object.assign(window, { __dt: 1e-4, __to: Infinity, __n: () => n, __set: (v) => { n = v; } });
  window.requestAnimationFrame = (f) => raf(function go() { if (n >= window.__to) return raf(go); f((n += window.__dt)); });
  window.__run = (ms, dt = 50) => new Promise((done) => { window.__dt = dt; window.__to = window.__n() + ms - 0.001; const k = setInterval(() => window.__n() >= window.__to && (clearInterval(k), setTimeout(done, 30)), 4); });
});
await p.goto(`${url}/?q=high&still`);
await p.waitForFunction(() => window.zone?.ready(), null, { timeout: 150000, polling: 200 });
await p.addStyleTag({ content: 'body>*:not(canvas){display:none!important}' });
await p.evaluate(async (m) => {
  window.__to = 0; await new Promise((r) => setTimeout(r, 60)); window.__set(40000);
  const at = [3, 0, 4.1], see = (a, d, y, to) => ({ at: [at[0] + Math.sin(0.55 + a) * d, y, at[2] + Math.cos(0.55 + a) * d], to: [at[0], to, at[2]] });
  Object.assign(window.zone.views, { front: see(0.25, 2.1, 1.05, 0.95), back: see(Math.PI - 0.35, 2.1, 1.15, 0.95), face: see(0.35, 1.25, 1.35, 1.3), idle: see(0, 2.6, 1.0, 0.95), walk: see(Math.PI / 2, 3.4, 1.0, 0.95) });
  window.zone.mood(m); window.zone.at('front'); await window.__run(900);
}, mood);
const snap = async (name, w = 960, h = 960) => { await p.setViewportSize({ width: w, height: h }); await p.evaluate(() => window.__run(50)); await p.screenshot({ path: `${out}/${mood}-${name}.png`, timeout: 170000 }); await p.setViewportSize({ width: 160, height: 160 }); };
for (const v of what.split(',')) {
  await p.evaluate((x) => window.zone.at(x), v);
  if (v === 'idle') for (let i = 0; i < 6; i++) { await p.evaluate(() => window.__run(1250)); await snap(`idle${i}`, 480, 640); }
  else if (v === 'walk') {
    await p.evaluate(() => window.zone.stand());
    await p.keyboard.down('KeyS');
    for (let i = 0; i < 6; i++) { if (i === 3) await p.keyboard.up('KeyS'); await p.evaluate(() => window.__run(100, 17)); await snap(`walk${i}`, 640, 640); }
  } else await snap(v);
}
await b.close();
