// node tools/looks/shot.mjs a,b,c 1280 720 1.5 high <저장할 폴더>
// 대표 장면을 똑같은 카메라·시간·난수로 찍는다. `npx vite build`와 `npx vite preview --port 4199`를 켜 두고
import { chromium } from 'playwright';
const [looks, w = 960, h = 540, dpr = 1, q = 'high', out = '.'] = process.argv.slice(2);
const b = await chromium.launch();
await Promise.all(looks.split(',').map(async (id) => {
  const p = await (await b.newContext({ viewport: { width: 160, height: 90 }, deviceScaleFactor: +dpr })).newPage(); p.on('pageerror', (e) => console.log(id, e.message)); p.on('console', (m) => m.type() === 'error' && console.log(id, m.text().slice(0, 600)));
  await p.addInitScript(() => {
    let r = 7; Math.random = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    localStorage.setItem('island-title', 'off'); localStorage.setItem('island-story', 'off');
const raf = requestAnimationFrame.bind(window); let n = 0; window.__to = Infinity; window.__n = () => n; window.__set = (v) => (n = v); window.requestAnimationFrame = (f) => raf(function go() { if (n >= window.__to) return raf(go); f(n += window.__dt); }); window.__dt = 0.02; window.__seed = () => (r = 7);
  });
  await p.goto(`http://127.0.0.1:4199/?q=${q}&look=${id}`); await p.waitForFunction(() => window.game?.ready?.(), null, { timeout: 200000, polling: 300 });
  await p.addStyleTag({ content: 'body>*:not(canvas){display:none!important}#bench{display:none!important}' });
  const info = await p.evaluate(async (s) => {
    const g = window.game;
    window.__until = (to) => new Promise((r) => { window.__to = to; const k = setInterval(() => { g.turn.yaw = s.yaw; if (window.__n() >= to) { clearInterval(k); setTimeout(r, 50); } }, 1); });
    window.__to = 0; await new Promise((r) => setTimeout(r, 60)); g.turn.yaw = s.yaw; window.__dt = 50; window.__seed(); window.__set(40000); await window.__until(42000);
    return JSON.stringify({ cam: g.camera.position.toArray().map((v) => +v.toFixed(2)), info: g.renderer.info.render });
  }, { at: [0.35, 0, 1.2], yaw: 0.2, pitch: 0.02, zoom: 1 });
  await p.setViewportSize({ width: +w, height: +h }); await p.evaluate(() => window.__until(42200));
  await p.screenshot({ path: `${out}/${id}.png`, timeout: 60000 }); console.log(id, info);
}));
await b.close();
