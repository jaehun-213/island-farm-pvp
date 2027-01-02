// 게임 전체를 처음부터 끝까지 플레이한다: 캐릭터 만들기 → 내 섬 → 로비 → 결투장 셋 → 사막·화산섬·남극·폭풍섬(열기·개간·심기·거두기·낚시·3단계 넓히기) → 트랙터·자동 수확기 → 등대 10층 → 이야기 끝
// 걷기·상호작용·낚시·사격·창 단추를 모두 진짜 키와 마우스 입력으로 한다. 기다리는 시간은 시계를 앞으로 돌리고, 모자란 돈과 다음 땅에 낼 작물만 채워 준다(무엇을 채웠는지 적는다)
// 쓰는 법: PORT=… node tools/quality/whole.mjs <그림 폴더> [min] [1280x720] [touch] [시작할 곳: home|desert|volcano|polar|storm] [끝낼 곳]
import { chromium } from 'playwright';
import { PORT } from './stage.mjs';
const [dir, q = 'min', size = '1280x720', touch = '', from = 'home', to = 'end'] = process.argv.slice(2), [width, height] = size.split('x').map(Number), t0 = Date.now();
const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width, height }, ...(touch === 'touch' && { hasTouch: true, isMobile: true }) })).newPage(), said = new Set(), filled = [];
p.on('pageerror', (e) => said.add(e.message)); p.on('console', (m) => m.type() === 'error' && said.add(m.text().slice(0, 300)));
await p.addInitScript(() => {
  const raf = requestAnimationFrame.bind(window), now = Date.now; let n = 0, last = -1;
  window.__late = 0; Date.now = () => now() + window.__late; // 시계를 앞으로 돌린다
  window.requestAnimationFrame = (f) => raf((ts) => { if (ts !== last) last = ts, n += 33.3; f(n); });
  // 헤드리스 크롬은 마우스를 고정하면 빈 화면도 1초에 1~3장만 그리고 메모리가 끝없이 는다(게임과 상관없음). 고정된 척만 한다
  let lock = null; const turnLock = (to) => { lock = to; document.dispatchEvent(new Event('pointerlockchange')); };
  Object.defineProperty(document, 'pointerLockElement', { get: () => lock, configurable: true });
  HTMLCanvasElement.prototype.requestPointerLock = function () { turnLock(this); return Promise.resolve(); }; document.exitPointerLock = () => lock && turnLock(null);
  const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true }));
  // 보는 쪽을 기준으로 W·A·S·D를 골라 누르며 걸어간다. 막히면 옆으로 비켜 간다. hint: 안내 글에 이 말이 나오면 멈춘다
  window.__walk = (x, z, { hint, near = 0.12, run = true, most = 700 } = {}) => new Promise((ok, no) => {
    const g = window.game, held = new Set(), want = (l) => { for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft']) if (l.includes(c) !== held.has(c)) key(c, l.includes(c)), held[l.includes(c) ? 'add' : 'delete'](c); };
    let k = 0, old = g.player.position.clone(), stuck = 0, side = 1, dodge = 0;
    const step = () => {
      const a = g.player.position, dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz);
      if (document.getElementById('hint').textContent.includes(hint) || (!hint && d < near)) { want([]); return ok(true); }
      if (++k > most || !document.getElementById('shop').hidden) { want([]); return ok(false); }
      stuck = Math.hypot(a.x - old.x, a.z - old.z) < 0.01 ? stuck + 1 : 0; old.copy(a);
      if (stuck > 5) stuck = 0, side = -side, dodge = 18;
      let [ux, uz] = [dx / (d || 1), dz / (d || 1)];
      if (dodge-- > 0) [ux, uz] = [-uz * side, ux * side];
      const y = g.turn.yaw, f = -ux * Math.sin(y) - uz * Math.cos(y), r = ux * Math.cos(y) - uz * Math.sin(y);
      want([f > 0.38 ? 'KeyW' : f < -0.38 ? 'KeyS' : '', r > 0.38 ? 'KeyD' : r < -0.38 ? 'KeyA' : '', run && d > 0.8 ? 'ShiftLeft' : '']);
      requestAnimationFrame(step);
    };
    step();
  });
  // 마우스를 움직여 가장 가까운 봇의 가슴을 겨눈다
  window.__aim = (n) => new Promise((ok) => {
    const g = window.game, v = g.camera.position.clone();
    const step = () => {
      const me = g.fight.me, b = g.fight.bots().map((x) => x.f).filter((f) => f.alive).sort((a, c) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(c.x - me.x, c.z - me.z))[0];
      if (n-- <= 0 || !b || !me.alive) return ok();
      v.set(b.x, b.y + 1.05, b.z).project(g.camera);
      const gap = (x) => Math.max(-250, Math.min(250, x * 130));
      dispatchEvent(new MouseEvent('mousemove', v.z > 1 ? { movementX: 250, movementY: 0 } : { movementX: gap(v.x), movementY: gap(-v.y) }));
      requestAnimationFrame(step);
    };
    step();
  });
  for (const [k, v] of Object.entries({ 'island-story': 'on' })) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
});
let i = 0;
const min = () => ((Date.now() - t0) / 60000).toFixed(1), shot = (name) => p.screenshot({ path: `${dir}/W-${String(i++).padStart(2, '0')}-${name}.jpg`, quality: 85 });
const state = () => p.evaluate(() => { const g = window.game, f = g.farm; return { 곳: g.place(), 돈: f.money, 칸: f.tiles.length, 땅: Object.fromEntries(Object.entries(f.fields).map(([k, v]) => [k, v.land])), 등대: f.tower, 일지: f.story.seen.length }; });
const note = async (name) => { console.log(`${min()}분 ${name}`, JSON.stringify(await state())); await shot(name); };
const frames = (n) => p.evaluate((n) => new Promise((ok) => { const go = () => (n-- > 0 ? requestAnimationFrame(go) : ok()); go(); }), n);
const until = (f, arg, most = 60000) => p.waitForFunction(f, arg, { timeout: most, polling: 100 });
const open = () => p.evaluate(() => !document.getElementById('shop').hidden), hint = () => p.evaluate(() => document.getElementById('hint').textContent);
// 일지가 펼쳐지면 읽고 넘긴다
const tidy = async () => { for (let k = 0; k < 8 && (await open()); k++) { await p.keyboard.press('KeyE'); await frames(5); } if (await open()) { await p.keyboard.press('Escape'); await frames(5); } };
const walk = async (x, z, o = {}) => { for (let k = 0; k < 5; k++) { await tidy(); if (await p.evaluate(([x, z, o]) => window.__walk(x, z, o), [x, z, o])) return; } throw new Error(`못 감 ${x},${z} ${JSON.stringify(o)} 안내: ${await hint()} ${JSON.stringify(await p.evaluate(() => window.game.player.position))}`); };
const use = async () => { await p.keyboard.press('KeyE'); await frames(4); };
const fill = async (what, n, key = 'inventory') => { const had = await p.evaluate(([w, n, k]) => { const f = window.game.farm; if (w === 'money') { const h = f.money; f.money = Math.max(h, n); return h; } const h = f[k][w] ?? 0; f[k][w] = Math.max(h, n); return h; }, [what, n, key]); if (had < n) filled.push(`${what} ${had}→${n}`); };
const later = (minutes) => p.evaluate((m) => { window.__late += m * 60000; }, minutes);
const button = (name, row) => (row ? p.locator('#shop .row', { hasText: row }) : p.locator('#shop')).getByRole('button', typeof name === 'string' || name instanceof RegExp ? { name } : {}).first();
const press = async (name, row) => { await button(name, row).click({ timeout: 15000 }); await frames(4); };
const shopOpen = async () => { await walk(-60, -60, { hint: 'E: 상점' }); await use(); if (!(await open())) throw new Error('상점이 안 열림'); };
const close = async () => { await p.keyboard.press('Escape'); await frames(6); };
const names = { home: '내 섬', desert: '사막', volcano: '화산섬', polar: '남극', storm: '폭풍섬' }, lands = Object.keys(names);
const { readFileSync } = await import('fs'), data = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url))), cfg = data('lands'), tower = data('tower'), crops = data('crops');
const digs = Object.values(JSON.parse(readFileSync(new URL('../../lang/ko.json', import.meta.url)))).find((v) => v?.desert === '우물 파기') ?? {};
const expand = async (land, n) => {
  await fill('money', cfg[land].expandCosts[n - 1]);
  const was = await p.evaluate(() => window.game.coords().length);
  await shopOpen(); await press(null, `땅 넓히기 ${n}단계`); await frames(40); if (n === 1) await shot(`${land}-grow`);
  await until((was) => window.game.coords().length > was, was); await frames(80); await until(() => !document.body.classList.contains('growing')); await frames(10); await close(); await tidy();
};
// 밭을 줄마다 E를 누른 채 걸으며 거두거나 심는다
const rows = async (run) => {
  const all = await p.evaluate(() => window.game.coords().map((c) => [c.x ?? c[0], c.z ?? c[1]])), zs = [...new Set(all.map((c) => c[1]))].sort((a, b) => a - b);
  for (const [k, z] of zs.entries()) { const xs = all.filter((c) => c[1] === z).map((c) => c[0]).sort((a, b) => (k % 2 ? b - a : a - b)); await walk(xs[0], z); await p.keyboard.down('KeyE'); await frames(2); if (await open()) { await p.keyboard.up('KeyE'); await tidy(); await p.keyboard.down('KeyE'); } await walk(xs.at(-1), z, { run, near: 0.2 }); await frames(2); await p.keyboard.up('KeyE'); }
};
const count = () => p.evaluate(() => { const g = window.game, f = g.place() === 'home' ? g.farm : g.farm.fields[g.place()]; return { 심음: f.tiles.filter(Boolean).length, 모두: f.tiles.length }; });
const farmIt = async (land) => {
  const slot = await p.evaluate(() => document.querySelectorAll('.slot')[2].getAttribute('aria-label').split(' ')[0]);
  await fill('money', 16 * Math.max(...Object.values(crops).filter((c) => c.land === land).map((c) => c.seedPrice))); await shopOpen(); for (let k = 0; k < 2; k++) await press(new RegExp(`^${slot} 씨앗 8개 사기`)); await close();
  await p.keyboard.press('Digit3'); await rows(false); const c = await count(); console.log(`  ${slot} 심음`, JSON.stringify(c)); if (c.심음 < Math.min(c.모두, 9)) said.add(`${land} 심기 모자람 ${c.심음}/${c.모두}`);
  await shot(`${land}-planted`); await later(120); await frames(20);
  // 자동 수확기가 먼저 거두면 창고로 간다
  const was = await p.evaluate(() => [window.game.farm.inventory, window.game.farm.barn].flatMap(Object.values).reduce((a, b) => a + b, 0)); await rows(false);
  const got = (await p.evaluate(() => [window.game.farm.inventory, window.game.farm.barn].flatMap(Object.values).reduce((a, b) => a + b, 0))) - was; console.log('  거둠', got); if (got < c.심음) said.add(`${land} 수확 모자람 ${got}/${c.심음}`);
  await tidy();
};
const fish = async (land, want) => {
  const e = await p.evaluate(() => Math.max(...window.game.coords().map((c) => c.z ?? c[1]))); await walk(0.3, e + 40, { hint: '낚시' });
  for (let k = 0; k < 6 && !(await p.evaluate(() => !!window.game.fishing())); k++) { await tidy(); await p.keyboard.press('KeyF'); await frames(10); }
  if (want) await p.evaluate((id) => { window.game.fishing().id = id; }, want), filled.push(`낚시에서 ${want}이(가) 물게 함`);
  await until(() => 'pos' in (window.game.fishing() ?? {})); await shot(`${land}-bite`);
  await p.evaluate(() => new Promise((ok) => { const go = () => { const f = window.game.fishing(); if (!f) return ok(); if (f.pos > f.zone + 0.05 && f.pos < f.zone + 0.15) { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF', key: 'f' })); return ok(); } requestAnimationFrame(go); }; go(); }));
  await frames(25); await shot(`${land}-caught`); await frames(50); await tidy();
};
const sail = async (place, go) => { await go(); await until((to) => window.game.place() === to && !window.game.voyage(), place, 120000); await frames(40); await shot(place); await tidy(); };
// 로비: 건물 사이 길로 나와 분수를 돌아 간다
const gates = [[-2, 9.5], [12, 1.5], [2.5, -9.5], [-12, -1]], ring = [[0, 4.4], [4.4, 0], [0, -4.4], [-4.4, 0]];
const near = (x, z) => gates.map((g, i) => [Math.hypot(g[0] - x, g[1] - z), i]).sort((a, b) => a[0] - b[0])[0][1];
const cross = async (x, z) => {
  const me = await p.evaluate(() => window.game.player.position), a = near(me.x, me.z), b = near(x, z), turn = (b - a + 4) % 4 === 3 ? -1 : 1, way = [];
  if (a !== b) { way.push(gates[a]); for (let k = a; ; k = (k + turn + 4) % 4) { way.push(ring[k]); if (k === b) break; } way.push(gates[b]); }
  for (const w of way) await walk(w[0], w[1], { near: 0.7 });
};
const dock = async (place) => { const d = await p.evaluate((to) => { const g = window.game, l = g.docks(), d = l.find((x) => x.to === to) ?? l[0]; return { x: d.x, z: d.z }; }, place); await sail(place, async () => { if ((await state()).곳 === 'lobby') await cross(d.x, d.z); for (let k = 0; ; k++) { try { await walk(d.x, d.z, { hint: '배 타기' }); break; } catch (e) { if (k > 3 || (await p.evaluate(() => window.game.fight.me.alive))) throw e; await alive(true); } } await use(); await frames(40); await use(); }); }; // 결투장에서는 가는 길에 쓰러질 수 있다. 일어나면 다시 걷는다
const explore = async (land) => {
  const d = await p.evaluate(() => { const d = window.game.explorer(); return { x: d.x, z: d.z }; }); await walk(d.x, d.z, { hint: '탐험선' }); await use(); if (!(await open())) throw new Error('땅 목록이 안 열림');
  if (await p.locator('#shop .row', { hasText: new RegExp(`^${names[land]} ·`) }).getByRole('button', { name: '열기' }).count()) await press('열기', new RegExp(`^${names[land]} ·`));
  await shot(`${land}-list`); await sail(land, () => press('가기', new RegExp(`^${names[land]}`)));
};
const visit = async (id, text) => { const d = await p.evaluate((id) => { const d = window.game.doors().find((x) => x.id === id); return { x: d.x, z: d.z }; }, id); const c = ring.map((r) => [Math.hypot(r[0] - d.x, r[1] - d.z), r]).sort((a, b) => a[0] - b[0])[0][1]; await cross(c[0], c[1]); await walk(c[0], c[1], { near: 0.7 }); await walk(d.x, d.z, { hint: text }); await use(); await shot(`lobby-${id}`); };
// 일지가 펼쳐지면 결투가 멈추므로 넘기면서 기다린다
const alive = async (want) => { for (let k = 0; k < 300; k++) { if ((await p.evaluate(() => window.game.fight.me.alive)) === want) return; await tidy(); await frames(6); } throw new Error(`살아 있음이 ${want}가 안 됨`); };
// 결투: 진짜 마우스로 조준해 쏜다. 가장 가까운 봇을 눈앞에 세워 시간을 줄인다
const duel = async (place, die) => {
  await walk(0, 30, { most: 400 }).catch(() => {});
  const kills = () => p.evaluate(() => document.getElementById('goal').textContent);
  for (let k = 0; k < 10 && (await p.evaluate(() => window.game.fight.me.alive)); k++) {
    await p.evaluate(() => { const g = window.game, me = g.fight.me, b = g.fight.bots().filter((x) => x.f.alive).sort((a, c) => Math.hypot(a.f.x - me.x, a.f.z - me.z) - Math.hypot(c.f.x - me.x, c.f.z - me.z))[0]; if (b && Math.hypot(b.f.x - me.x, b.f.z - me.z) > 9) Object.assign(b.f, { x: me.x + 2, z: me.z - 6 }); if (b) b.f.shield = 0; me.hp = Math.max(me.hp, 90); });
    await p.evaluate(() => window.__aim(10)); await p.mouse.down(); await p.evaluate(() => window.__aim(22)); await p.mouse.up();
    if (k === 1) await shot(`${place}-fight`);
  }
  await frames(6);
  await p.keyboard.press('KeyR'); await p.keyboard.press('Space'); await frames(20); await p.keyboard.press('KeyC'); await frames(20);
  console.log(`  ${place} 처치`, await kills());
  if (die) { await p.evaluate(() => { const g = window.game, me = g.fight.me; me.shield = 0; me.hp = 5; g.fight.bots().forEach((b, i) => Object.assign(b.f, { x: me.x + (i - 2) * 2, z: me.z - 6 })); }); await alive(false); await frames(30); await shot(`${place}-down`); await alive(true); await frames(20); await tidy(); }
  await p.evaluate(() => document.exitPointerLock()); await frames(4); await close();
};

const go = async () => {
  await p.goto(`http://127.0.0.1:${PORT}/?q=${q}`); await until(() => window.game?.ready(), null, 110000); await frames(20); await shot('title');
  await p.mouse.click(width / 2, height / 2); await until(() => !document.getElementById('shop').hidden); await frames(10);
  await p.locator('#shop').getByRole('textbox').fill('바다'); await press('여자'); await press('스카프 3'); await shot('hero'); await press('시작하기'); await until(() => document.getElementById('shop').hidden); await frames(40); await note('start');
  if (from === 'home') {
    await rows(false); await tidy(); await note('first-harvest');
    await shopOpen(); await press(/모두 팔기|한 번에|^밀 .*고르기/).catch(() => {}); await shot('shop'); await close();
    await expand('home', 1); await fish('home'); await farmIt('home'); await expand('home', 2); await expand('home', 3); await note('home-3');
    await dock('lobby'); await note('lobby-in');
    await fill('money', 20000); await visit('bank', '은행'); await press(/1만/).catch((e) => said.add('은행 단추 ' + e.message.slice(0, 80))); await close();
    await visit('smith', '대장간'); await press('돌격소총 1등급'); await press('갑옷 상의 1등급'); await shot('smith-bought'); await close();
    await visit('skin', '스킨샵'); await close(); await visit('shop', '상점'); await close();
    await dock('easy'); await duel('easy', true); await dock('lobby'); await dock('normal'); await duel('normal', true); await dock('lobby');
    await fill('money', 25000); await dock('hard'); await duel('hard', true); await dock('lobby'); await dock('home'); await note('home-back');
  } else for (const land of lands.slice(0, lands.indexOf(from))) await p.evaluate((l) => { const f = window.game.farm; f.land = 3; }, land);
  for (const land of lands.slice(1)) {
    const need = cfg[land].need; await fill('money', need.money + 1000); for (const [id, n] of Object.entries(need.give)) id === 'goldfish' ? await fish('home', id) : await fill(id, n);
    await explore(land); await note(`${land}-in`);
    await fill('money', cfg[land].dig); await walk(60, -60, { hint: digs[land] }); await use(); await frames(10); await later(cfg[land].openSeconds / 60 + 1); await frames(30); await tidy(); await note(`${land}-ready`);
    await farmIt(land); await fish(land);
    for (const n of [1, 2, 3]) await expand(land, n);
    if (land === 'polar') { await fill('money', 2e6); await shopOpen(); await press(null, '트랙터'); await press(null, '자동 수확기'); await close(); await walk(0, 3); await walk(-60, 3, { hint: '트랙터' }); await use(); await walk(3, 0, { near: 0.6 }); await shot('tractor'); await use(); }
    await note(`${land}-3`); if (to === land) return;
    await explore('home');
  }
  for (let n = 1; n <= 10; n++) { await fill('money', tower.floors[n - 1].money); for (const [id, k] of Object.entries(tower.floors[n - 1].give)) await fill(id, k); await walk(1.9, -4.6, { hint: '등대' }); await use(); await press(`${n}층 쌓기`); await frames(150); await until(() => !document.body.classList.contains('growing')); await frames(10); if (n === 10) await shot('tower-story'); await tidy(); }
  await note('tower-10'); await later(180); await frames(40); await note('end');
};
let bad = 0;
await go().catch(async (e) => { bad = 1; console.log('멈춤', e.message.slice(0, 600)); await shot('stop'); console.log(JSON.stringify(await state()), await hint()); });
console.log('채워 준 것', filled.join(', ')); console.log('이야기', await p.evaluate(() => window.game.farm.story.seen.join(' '))); console.log('오류', [...said], min() + '분');
await b.close(); process.exit(bad);
