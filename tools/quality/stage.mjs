// 품질 검사(QUALITY_CHECK.md)의 고정 장면을 언제나 똑같이 만든다. 시계·난수·저장·카메라·해상도를 모두 고정한다.
// 먼저 `npx vite build`, 그다음 `npx vite preview --port 4199`를 켜 두고 stills.mjs 같은 도구를 돌린다
import { chromium } from 'playwright';
export const PORT = process.env.PORT ?? 4199;
export const SIZE = (process.env.SIZE ?? '1280x720').split('x').map(Number), EXT = process.env.EXT ?? 'png'; // run.mjs는 1920x1080, jpg로 찍는다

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
  await p.addInitScript(([farm, options, dt]) => {
    let r = 7;
    window.WebSocket = class { addEventListener() {} send() {} close() {} }; // 개발 서버에서 찍는 동안 소스를 고쳐도 다시 열리지 않게
    Math.random = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    window.__seed = () => { r = 7; };
    localStorage.setItem('island-title', 'off'); localStorage.setItem('island-story', 'off'); localStorage.setItem('island-options', JSON.stringify(options));
    if (!localStorage.getItem('island-farm')) localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm }));
    // 가짜 시계: 한 장면에 __dt(1000분의 1초)씩만 흐르고, __to에서 멈춘다
    const raf = requestAnimationFrame.bind(window);
    let n = 0;
    Object.assign(window, { __dt: dt, __to: Infinity, __n: () => n, __set: (v) => { n = v; } });
    window.requestAnimationFrame = (f) => raf(function go() { if (n >= window.__to) return raf(go); f((n += window.__dt)); });
  }, [farmOf(Date.now(), farm), options, touch ? 20 : 1e-4]); // 핸드폰은 너무 촘촘한 장면을 건너뛰므로 시계가 가야 열린다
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
export const shot = async (p, path, [w, h] = SIZE, settle = 100) => {
  await p.setViewportSize({ width: w, height: h });
  await p.evaluate((ms) => window.__run(ms), settle);
  await p.screenshot({ path, timeout: 170000, ...(path.endsWith('jpg') && { quality: 92 }) });
  await p.setViewportSize({ width: 160, height: 90 });
};

// S6에서 쓰는 총과, 진짜 키·마우스를 누르는 손. 장소로 가는 함수를 돌려준다
export const item = { id: 'x1', kind: 'rifle', tier: 3, slots: [null, null, null] };
export const hands = async (p) => {
  await p.evaluate(() => {
  window.__key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true }));
  window.__cv = document.querySelector('canvas');
  Object.defineProperty(document, 'pointerLockElement', { get: () => window.__cv, configurable: true }); // 마우스가 고정된 것으로 보게 한다
});
  return (place) => p.evaluate(async (place) => { const g = window.game; g.daytime.ahead(['easy', 'normal', 'hard'].includes(place)); g.go(place); while (g.daytime.load() < 1); await window.__run(600, 30); }, place);
};
export const fight = async (p, go) => {
  await go('hard');
  // 봇 다섯이 둘레에서 함께 쏘고, 나도 이어 쏘고, 맞고, 벽과 바닥에 먼지가 인다
  await p.evaluate(async () => {
    const g = window.game, me = g.fight.me; window.__seed();
    Object.assign(me, { x: 0, z: 30, shield: 0, hp: 1e5 }); g.player.position.set(0, 0, 30); g.turn.yaw = 0; g.turn.pitch = 0.12;
    window.__hold = () => { Object.assign(me, { hp: 1e5 }); me.ammo[me.slot] = 20; g.fight.bots().forEach((b, i) => { b.f.hp = 1e4; b.f.ammo = b.f.ammo.map(() => 20); if (Math.hypot(b.f.x - me.x, b.f.z - me.z) > 13) Object.assign(b.f, { x: me.x - 5 + i * 2.5, z: me.z - 5 - (i % 2) * 3 }); }); };
    for (let i = 0; i < 20; i++) { window.__hold(); await window.__run(50, 25); }
    dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
    for (let i = 0; i < 24; i++) { window.__hold(); await window.__run(50, 25); }
  });
};
