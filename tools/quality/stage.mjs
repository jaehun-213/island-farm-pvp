// 품질 검사(QUALITY_CHECK.md)의 고정 장면을 언제나 똑같이 만든다. 시계·난수·저장·카메라·해상도를 모두 고정한다.
// 먼저 `npx vite build`, 그다음 `npx vite preview --port 4199`를 켜 두고 stills.mjs 같은 도구를 돌린다
import { chromium } from 'playwright';
export const PORT = process.env.PORT ?? 4199;

// 33칸 밭: 가운데 줄은 호박, 양옆은 밀과 당근. 모두 다 자랐다
const farmOf = (now, more = {}) => {
  const tiles = Array.from({ length: 33 }, (_, i) => ({ crop: ['wheat', 'pumpkin', 'wheat', 'carrot'][i % 4], plantedAt: now - 1e8 }));
  const field = { land: 3, tiles: Array.from({ length: 33 }, () => null), readyAt: now - 1e6 };
  return { money: 1e5, rod: 2, land: 3, seeds: { wheat: 9 }, inventory: {}, tiles, fields: { desert: field, volcano: field, polar: field, storm: field }, bank: 0, items: [], equip: {}, ...more };
};
export const launch = () => chromium.launch();
export const open = async (b, { q = 'high', search = 'time=sunset', farm = {}, options = { duelFirst: false }, touch } = {}) => {
  const p = await (await b.newContext({ viewport: { width: 160, height: 90 }, hasTouch: !!touch, isMobile: !!touch })).newPage(), said = new Set();
  p.errors = said;
  p.on('pageerror', (e) => said.add(e.message));
  p.on('console', (m) => m.type() === 'error' && said.add(m.text().slice(0, 400)));
  await p.addInitScript(([farm, options]) => {
    let r = 7;
    Math.random = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    window.__seed = () => { r = 7; };
    localStorage.setItem('island-title', 'off'); localStorage.setItem('island-story', 'off'); localStorage.setItem('island-options', JSON.stringify(options));
    if (!localStorage.getItem('island-farm')) localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm }));
    // 가짜 시계: 한 장면에 __dt(1000분의 1초)씩만 흐르고, __to에서 멈춘다
    const raf = requestAnimationFrame.bind(window);
    let n = 0;
    Object.assign(window, { __dt: 0.02, __to: Infinity, __n: () => n, __set: (v) => { n = v; } });
    window.requestAnimationFrame = (f) => raf(function go() { if (n >= window.__to) return raf(go); f((n += window.__dt)); });
  }, [farmOf(Date.now(), farm), options]);
  await p.goto(`http://127.0.0.1:${PORT}/?q=${q}&${search}`);
  await p.waitForFunction(() => window.game?.ready(), null, { timeout: 110000, polling: 200 });
  await p.evaluate(async () => {
    const g = window.game, look = Object.getPrototypeOf(Object.getPrototypeOf(g.camera)).lookAt, V = g.camera.position.constructor;
    // 카메라를 정한 자리에 세운다. null이면 게임의 카메라로 돌아간다
    window.__cam = null;
    const fov = g.camera.fov;
    g.camera.lookAt = function (...a) {
      const c = window.__cam;
      if (this.fov !== (c?.fov ?? fov)) this.fov = c?.fov ?? fov, this.updateProjectionMatrix();
      if (!c) return look.apply(this, a);
      this.position.set(...c.at);
      look.call(this, new V(...c.to));
    };
    // ms 동안 dt 간격으로 흘려보낸다. each는 장면마다 부른다
    window.__run = (ms, dt = 50, each) => new Promise((done) => {
      window.__dt = dt; window.__to = window.__n() + ms - 0.001;
      const ch = new MessageChannel();
      let last = window.__n();
      ch.port1.onmessage = () => {
        if (window.__n() !== last) last = window.__n(), each?.(last);
        window.__n() >= window.__to ? setTimeout(done, 30) : ch.port2.postMessage(0);
      };
      ch.port2.postMessage(0);
    });
    window.__to = 0;
    await new Promise((r) => setTimeout(r, 60));
    window.__set(40000); window.__seed();
  });
  await p.addStyleTag({ content: 'body.bare>*:not(canvas){display:none!important}' });
  await p.evaluate(() => document.body.classList.add('bare'));
  return p;
};
export const shot = async (p, path, [w, h] = [1280, 720], settle = 100) => {
  await p.setViewportSize({ width: w, height: h });
  await p.evaluate((ms) => window.__run(ms), settle);
  await p.screenshot({ path, timeout: 90000 });
  await p.setViewportSize({ width: 160, height: 90 });
};
