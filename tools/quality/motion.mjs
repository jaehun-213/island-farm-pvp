// D1 입력 반응, D2 프레임 속도와 무관한 움직임, D3 발 밀림, D4 무게감(속도·기울기·눌림을 장면마다)
// 쓰는 법: PORT=4190 node tools/quality/motion.mjs D1 a|b | D2 30 60 120 | D3 | D4
import { launch, open } from './stage.mjs';
const part = process.argv[2], b = await launch(), p = await open(b, { q: 'min', search: 'time=day', farm: { tiles: [], land: 3 } });
await p.evaluate(() => {
  const g = window.game;
  window.__key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true }));
  Object.defineProperty(document, 'pointerLockElement', { get: () => document.querySelector('canvas') }); // 마우스가 고정된 것으로 친다
  window.__mouse = (button, down) => dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', { button, bubbles: true }));
  window.__put = (x, z, yaw = 0) => { g.player.position.set(x, 0, z); g.turn.yaw = yaw; g.turn.pitch = 0.1; };
});
const D1 = async (which) => p.evaluate(async (which) => {
  const g = window.game, F = 1000 / 60, out = {};
  const state = { move: () => [g.player.position.x, g.player.position.z], jump: () => [g.player.position.y], roll: () => [g.fight.me.rolling], shot: () => [g.fight.me.shots + g.fight.me.ammo.join()], swap: () => [g.fight.me.slot], reload: () => [g.fight.me.reload], look: () => [g.camera.quaternion.y] };
  const test = async (name, key, place, prep, press, release, tap) => {
    if (which === 'a' ? place !== 'home' : place === 'home') return;
    if (g.place() !== place) { g.daytime.ahead(place !== 'home' && place !== 'lobby'); g.go(place); while (g.daytime.load() < 1); await window.__run(600, F); }
    const ns = []; let lost = 0;
    for (let i = 0; i < 20; i++) {
      if (prep) prep();
      await window.__run(F * (6 + i % 7), F);
      const a = String(state[key]());
      press(); if (tap) release();
      let n = 0;
      while (n < 30) { await window.__run(F, F); n++; if (String(state[key]()) !== a) break; }
      if (n >= 30) lost++; else ns.push(n);
      if (!tap) release();
      await window.__run(900, 90);
    }
    ns.sort((x, y) => x - y);
    out[name] = { 중간값: ns[ns.length >> 1], 최대: ns.at(-1), 사라짐: lost };
  };
  const k = window.__key, heal = () => { Object.assign(g.fight.me, { hp: 100, shield: 99, rollCool: 0 }); };
  await test('이동(W)', 'move', 'home', () => window.__put(0, 2), () => k('KeyW', 1), () => k('KeyW', 0));
  await test('점프(Space, 한 장면 안에 눌렀다 뗌)', 'jump', 'home', () => window.__put(0, 2), () => k('Space', 1), () => k('Space', 0), true);
  await test('구르기(C, 짧게)', 'roll', 'easy', () => { heal(); window.__put(0, 36, 0); }, () => k('KeyC', 1), () => k('KeyC', 0), true);
  await test('쏘기(마우스, 짧게)', 'shot', 'easy', () => { heal(); window.__put(0, 36, 0); g.fight.me.ammo = g.fight.me.ammo.map(() => 7); }, () => window.__mouse(0, 1), () => window.__mouse(0, 0), true);
  await test('무기 바꾸기(Q, 짧게)', 'swap', 'easy', heal, () => k('KeyQ', 1), () => k('KeyQ', 0), true);
  return out;
}, which);
const D2 = async (fps) => p.evaluate(async (fps) => {
  const g = window.game, F = 1000 / fps, r = {};
  const go = async (place) => { g.daytime.ahead(['easy', 'hard'].includes(place)); g.go(place); while (g.daytime.load() < 1); await window.__run(500, F); };
  await go('easy');
  const me = g.fight.me; Object.assign(me, { shield: 1e6 });
  const travel = async (codes, sec, sprint) => {
    window.__put(-38, 38, 0); me.x = -38; me.z = 38; await window.__run(400, F);
    const a = g.player.position.clone(); let path = 0, top = 0, last = a.clone();
    codes.forEach((c) => window.__key(c, 1));
    await window.__run(sec * 1000, F, () => { const q = g.player.position; path += Math.hypot(q.x - last.x, q.z - last.z); top = Math.max(top, q.y); last.copy(q); });
    codes.forEach((c) => window.__key(c, 0));
    await window.__run(300, F);
    return { 곧은거리: +Math.hypot(last.x - a.x, last.z - a.z).toFixed(4), 지난길: +path.toFixed(4), 높이: +top.toFixed(4) };
  };
  r.앞으로10초 = await travel(['KeyW'], 10);
  me.input.jump = false;
  const jump = async () => { let top = 0, t0 = window.__n(), air = 0; window.__key('Space', 1); window.__key('Space', 0); await window.__run(1200, F, () => { top = Math.max(top, g.player.position.y); if (g.player.position.y > 0) air += F; }); return [+top.toFixed(4), +air.toFixed(1)]; };
  r.점프 = await jump();
  const roll = async () => { me.rollCool = 0; window.__put(-38, 38, 0); await window.__run(300, F); const a = g.player.position.clone(); window.__key('KeyC', 1); window.__key('KeyC', 0); await window.__run(1000, F); return +g.player.position.distanceTo(a).toFixed(4); };
  r.구르기 = await roll();
  g.camera; await go('home');
  // 시점이 따라오는 정도: 1초 걷고 멈춘 뒤 0.2초의 카메라 자리
  window.__put(-3, 4, 0); await window.__run(800, F); window.__key('KeyD', 1); await window.__run(1000, F); window.__key('KeyD', 0);
  r.걷기1초 = +g.player.position.x.toFixed(4); await window.__run(200, F); r.카메라 = g.camera.position.toArray().map((v) => +v.toFixed(3));
  return r;
}, fps);
const D3 = async () => p.evaluate(async () => {
  const g = window.game, F = 1000 / 60, out = {}, V = g.camera.position.constructor;
  const measure = async (name, place, codes, arm) => {
    if (g.place() !== place) { g.daytime.ahead(place === 'easy'); g.go(place); while (g.daytime.load() < 1); await window.__run(600, F); }
    if (place === 'easy') g.fight.me.shield = 1e6, window.__put(-36, 30, 0.6); else window.__put(-3.5, 4.2, place === 'home' ? -0.8 : 0);
    const hips = []; g.player.traverse((o) => { if (o.rotation.order === 'YZX' && o.children.length) hips.push(o); });
    const tall = 0; const ankle = (h) => h.children.find((c) => c.position.y < -0.1).children.find((c) => c.position.y < -0.1);
    const sole = (h) => { const k = ankle(h), L = -k.position.y / 0.2; return [0.11, 0, -0.08].map((z) => k.localToWorld(new V(0, -0.085 * L, z))); };
    await window.__run(500, F);
    codes.forEach((c) => window.__key(c, 1)); await window.__run(500, F);
    const st = hips.map(() => null); let worst = 0, steps = 0, frames = 0; const speeds = [], ys = []; let last = g.player.position.clone();
    await window.__run(3200, F, () => {
      frames++; const q = g.player.position; speeds.push(Math.hypot(q.x - last.x, q.z - last.z) * 60); last.copy(q);
      hips.forEach((h, i) => {
        const pts = sole(h), low = Math.min(...pts.map((v) => v.y)) - q.y, flat = pts.filter((v) => v.y - q.y < 0.012);
        if (low > 0.012) { st[i] = null; return; }
        // 땅에 닿은 점(뒤꿈치→가운데→발끝)마다 처음 닿은 자리에서 얼마나 밀렸는지
        st[i] ??= (steps++, {});
        pts.forEach((v, k) => { if (v.y - q.y < 0.012) { const o = st[i][k] ??= v.clone(); worst = Math.max(worst, Math.hypot(v.x - o.x, v.z - o.z)); } else delete st[i][k]; });
      });
    });
    codes.forEach((c) => window.__key(c, 0)); await window.__run(400, F);
    out[name] = { 가장많이밀림cm: +(worst * 100).toFixed(2), 걸음: steps, 초속: +(speeds.reduce((a, b) => a + b) / speeds.length).toFixed(2) };
  };
  await measure('걷기', 'lobby', ['KeyW']);
  await measure('달리기', 'lobby', ['KeyW', 'ShiftLeft']);
  await measure('결투장 앞으로', 'easy', ['KeyW']);
  await measure('결투장 옆걸음', 'easy', ['KeyD']);
  await measure('결투장 뒷걸음', 'easy', ['KeyS']);
  await measure('결투장 비스듬히', 'easy', ['KeyW', 'KeyD']);
  return out;
});
const D4 = async () => p.evaluate(async () => {
  const g = window.game, F = 1000 / 60, out = {};
  const rec = async (place, script, name) => {
    if (g.place() !== place) { g.daytime.ahead(place === 'easy'); g.go(place); while (g.daytime.load() < 1); await window.__run(600, F); }
    if (place === 'easy') g.fight.me.shield = 1e6;
    window.__put(place === 'easy' ? -30 : -2, place === 'easy' ? 30 : 4, 0); await window.__run(600, F);
    const rows = []; let last = g.player.position.clone();
    const each = () => { const q = g.player.position, m = g.player.children[0]; rows.push([+(Math.hypot(q.x - last.x, q.z - last.z) * 60).toFixed(2), +q.y.toFixed(3), +g.player.rotation.y.toFixed(2), +(m?.rotation.x ?? 0).toFixed(3), +(m?.rotation.z ?? 0).toFixed(3), +(m?.scale.y ?? 1).toFixed(3), +(m?.position.y ?? 0).toFixed(3)]); last.copy(q); };
    for (const [codes, down, ms] of script) { codes.forEach((c) => window.__key(c, down)); await window.__run(ms, F, each); }
    out[name] = rows;
  };
  await rec('home', [[['KeyW', 'ShiftLeft'], 1, 400], [['KeyW', 'ShiftLeft'], 0, 300]], '달리기 출발→정지');
  await rec('home', [[['KeyD'], 1, 300], [['KeyD'], 0, 0], [['KeyA'], 1, 400], [['KeyA'], 0, 200]], '오른쪽→왼쪽');
  await rec('home', [[['Space'], 1, 20], [['Space'], 0, 1000]], '점프→착지');
  await rec('easy', [[['KeyW'], 1, 300], [['KeyW'], 0, 300]], '결투장 출발→정지');
  return out;
});
if (part === 'D1') console.log(await D1(process.argv[3]));
if (part === 'D2') for (const f of process.argv.slice(3).map(Number)) console.log(f, JSON.stringify(await D2(f)));
if (part === 'D3') console.log(await D3());
if (part === 'D4') for (const [k, v] of Object.entries(await D4())) { console.log(k, '[속도, 높이, 방향, 기울기x, 기울기z, 눌림, 몸높이]'); v.filter((_, i) => i < 14 || i % 4 === 0 || i > v.length - 22).forEach((r) => console.log(' ', r.join(' '))); }
console.log('오류', [...p.errors]);
await b.close();
