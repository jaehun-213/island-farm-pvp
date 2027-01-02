// 처음부터 끝까지의 플레이 + P2 끊김: 새 저장으로 켜서 캐릭터 만들기 → 수확 → 팔기 → 땅 넓히기 → 낚시 → 로비 → 총 사기 → 결투 → 쓰러짐 → 내 섬까지
// 진짜 단추와 키로만 움직이고(걷는 거리만 줄인다), 한 장면의 자바스크립트 시간과 그때 새로 생긴 셰이더·텍스처·모델을 적는다
// 쓰는 법: node tools/quality/play.mjs <그림 폴더> [low] [why]
// why를 붙이면 12ms 넘게 이어진 계산마다 무엇이 오래 걸렸는지 적는다(함수 이름이 남는 개발 서버 4190에서 볼 것. 재는 일 자체가 느리게 하므로 시간은 why 없이 잰다)
import { chromium } from 'playwright';
import { PORT } from './stage.mjs';
const [dir, q = 'low', why] = process.argv.slice(2), b = await chromium.launch(), said = new Set();
const p = await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage();
p.on('pageerror', (e) => said.add(e.message)); p.on('console', (m) => m.type() === 'error' && said.add(m.text().slice(0, 300)));
await p.addInitScript(() => {
  const raf = requestAnimationFrame.bind(window);
  let n = 0, inside = 0, hand = 0; // hand: 지난 장면 뒤에 단추와 키가 쓴 시간. 그만큼 다음 장면이 늦어진다
  const timed = (f) => f && function (...a) { if (inside++) { try { return f.apply(this, a); } finally { inside--; } } const t = performance.now(); try { return f.apply(this, a); } finally { inside--; hand += performance.now() - t; } };
  const add = EventTarget.prototype.addEventListener, click = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'onclick');
  EventTarget.prototype.addEventListener = function (e, f, o) { return add.call(this, e, this instanceof Window || this instanceof Node ? timed(f) : f, o); };
  Object.defineProperty(HTMLElement.prototype, 'onclick', { ...click, set(f) { click.set.call(this, timed(f)); } });
  window.__at = '불러오기'; window.__rows = []; window.__dt = 33.3;
  // 같은 장면에 불린 것을 모두 더한다
  let cur;
  const count = () => { const i = window.game?.renderer?.info; return i && [i.programs?.length, i.memory.textures, i.memory.geometries]; };
  const end = () => { const c = count(); if (cur?.was && window.game.ready()) window.__rows.push([cur.at + (cur.hand > cur.ms / 2 ? '(누름)' : ''), +cur.ms.toFixed(1), ...c.map((x, i) => x - cur.was[i])]); };
  window.requestAnimationFrame = (f) => raf((ts) => {
    if (cur?.ts !== ts) { end(); cur = { ts, ms: hand, hand, at: window.__at, was: cur?.now ?? count() }; hand = 0; n += window.__dt; }
    const a = performance.now();
    f(n);
    cur.ms += performance.now() - a; cur.now = count();
  });
});
await p.goto(`http://127.0.0.1:${PORT}/?q=${q}`);
await p.waitForFunction(() => window.game?.ready(), null, { timeout: 110000, polling: 200 });
let i = 0;
const c = why && await p.context().newCDPSession(p), slow = [];
let part;
const cut = async (next) => {
  if (!why) return;
  if (part) {
    const { profile: { nodes, samples, timeDeltas: dt } } = await c.send('Profiler.stop'), of = new Map(nodes.map((n) => [n.id, n])), up = new Map(nodes.flatMap((n) => (n.children ?? []).map((k) => [k, n.id])));
    const name = (n) => `${n.callFrame.functionName || '(이름 없음)'} ${n.callFrame.url.split('/').pop().split('?')[0]}:${n.callFrame.lineNumber + 1}`;
    let ms = 0, self = {}, all = {};
    const end = () => { const top = (o, k) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, k).map(([n, v]) => `${v.toFixed(1)} ${n}`); if (ms > 12) slow.push([part, ms, top(self, 4), top(all, 12)]); ms = 0; self = {}; all = {}; };
    samples.forEach((id, i) => {
      const n = of.get(id), t = (dt[i + 1] ?? 0) / 1000;
      if (/^\((idle|root|program)\)$/.test(n.callFrame.functionName)) { if (t > 0.5) end(); return; }
      ms += t; self[name(n)] = (self[name(n)] ?? 0) + t;
      const seen = new Set(); for (let k = id; k; k = up.get(k)) seen.add(name(of.get(k)));
      for (const k of seen) if (!/^\(root\)/.test(k)) all[k] = (all[k] ?? 0) + t;
    });
    end();
  } else { await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 500 }); }
  if (next) await c.send('Profiler.start');
  part = next;
};
const at = async (name) => { await cut(name); await p.evaluate((n) => { window.__at = n; }, name); }, shot = (name) => p.screenshot({ path: `${dir}/P-${String(i++).padStart(2, '0')}-${name}.png` });
const frames = (n) => p.evaluate((n) => new Promise((ok) => { const go = () => (n-- > 0 ? requestAnimationFrame(go) : ok()); go(); }), n);
const until = async (f, arg, most = 60000) => p.waitForFunction(f, arg, { timeout: most, polling: 100 });
const farm = () => p.evaluate(() => { const f = window.game.farm; return { 돈: f.money, 밀: f.inventory.wheat ?? 0, 칸: f.tiles.length, 장비: f.items.map((x) => x.kind + x.tier), 낚음: f.caught }; });
const go = (x, z) => p.evaluate(([x, z]) => { const me = window.game.fight.me; window.game.player.position.set(x, 0, z); Object.assign(me, { x, z }); }, [x, z]);
const click = (name, exact = false) => p.locator('#shop').getByRole('button', { name, exact }).first().evaluate((x) => x.click());
// 일지가 펼쳐져 있으면 E로 넘긴 뒤 누른다(사람도 그렇게 한다)
const tidy = async () => { for (let k = 0; k < 6 && (await p.evaluate(() => !document.getElementById('shop').hidden)); k++) { await p.keyboard.press('e'); await frames(4); } };
const use = async (key = 'e') => { await frames(3); await tidy(); await p.keyboard.press(key); };
const cv = async () => { await p.evaluate(() => { const c = document.querySelector('canvas'); Object.defineProperty(document, 'pointerLockElement', { get: () => c, configurable: true }); }); };
const note = async (name) => { console.log(name, JSON.stringify(await farm())); await shot(name); };
await at('타이틀'); await frames(20); await shot('title');
await p.keyboard.press('Enter'); await until(() => !document.getElementById('shop').hidden);
await at('캐릭터 만들기'); await frames(10); await p.locator('#shop').getByRole('textbox').fill('바다'); await click('스카프 4', true); await frames(15); await note('hero');
await click('시작하기'); await until(() => document.getElementById('shop').hidden); await at('첫 섬'); await frames(40); await note('start');
// 밀 거두기: 뒷줄 세 칸
await at('수확');
for (const x of [-1, 0, 1]) { await go(x, -1); await use(); await frames(20); }
await note('harvest');
await at('상점'); await p.evaluate(() => { window.game.farm.money += 3000; }); // 땅값만큼만 보태 시간을 줄인다
await go(-1.9, -1.2); await use(); await frames(8); await note('shop');
const names = await p.locator('#shop').getByRole('button').evaluateAll((l) => l.map((x) => x.textContent.trim().slice(0, 30))); console.log('상점 단추', names.join(' | '));
await p.evaluate(() => [...document.querySelectorAll('#shop button')].find((x) => x.textContent.trim() === '500')?.click());
await at('땅 넓히기'); await frames(70); await shot('grow'); await until(() => window.game.farm.tiles.length > 9); await frames(60); await p.keyboard.press('Escape'); await frames(5); await note('grown');
await at('낚시'); await p.evaluate(async () => { const g = window.game; Object.assign(g.fight.me, { x: 0, z: 3.2 }); g.player.position.set(0, 0, 3.2); }); // 일지가 늦게 펼쳐지면 F가 먹지 않으므로 다시 누른다
for (let k = 0; k < 4 && !(await p.evaluate(() => window.game.fishing())); k++) { await use('f'); await frames(30); }
await until(() => window.game.fishing()); await p.evaluate(() => { const f = window.game.fishing(); if (f.id === 'shard') f.id = 'minnow'; if ('wait' in f) f.wait = Math.min(f.wait, 2.6); }); await until(() => 'pos' in (window.game.fishing() ?? {})); await shot('bite');
await p.evaluate(() => { const f = window.game.fishing(); f.pos = f.zone + 0.1; }); await p.keyboard.press('f'); await frames(25); await note('fish'); await frames(60);
await at('배(로비로)'); const d = await p.evaluate(() => window.game.docks()[0]); await go(d.x, d.z); await use(); await frames(70); await shot('sail');
await until(() => window.game.place() === 'lobby' && !window.game.voyage()); await at('로비'); await frames(40); await note('lobby'); await tidy();
await at('대장간'); const s = await p.evaluate(() => window.game.doors().find((x) => x.id === 'smith')); await go(s.x, s.z); await use(); await frames(8); await shot('smith');
await p.evaluate(() => [...document.querySelectorAll('#shop button')].find((x) => /1,000/.test(x.textContent))?.click()); await frames(5); await note('bought'); await p.keyboard.press('Escape'); await frames(4);
await at('배(결투장으로)'); const e = await p.evaluate(() => window.game.docks().find((x) => x.to === 'easy')); await go(e.x, e.z); await use(); await until(() => window.game.place() === 'easy' && !window.game.voyage());
await at('결투장'); await cv(); await frames(60); await tidy(); await frames(4); await note('arena');
await p.keyboard.down('w'); await frames(40); await p.keyboard.up('w');
await at('사격'); await p.mouse.down(); await frames(50); await p.mouse.up(); await shot('fire'); await p.keyboard.press('r'); await frames(20); await p.keyboard.press('Space'); await frames(20); await p.keyboard.press('c'); await frames(20);
await at('싸움'); await p.evaluate(() => { const g = window.game, me = g.fight.me; me.shield = 0; g.fight.bots().forEach((b, i) => Object.assign(b.f, { x: me.x + (i - 2) * 3, z: me.z - 9 })); }); await frames(20); await shot('fight');
for (let k = 0; k < 40 && (await p.evaluate(() => window.game.fight.me.alive)); k++) await frames(20);
await at('쓰러짐'); await frames(40); await note('dead');
await tidy(); await at('배(내 섬으로)'); await p.keyboard.press('h'); await until(() => window.game.place() === 'home' && !window.game.voyage()); await at('돌아온 섬'); await frames(30); await note('home');
await cut();
for (const [n, ms, self, all] of slow.sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(`\n${n} ${ms.toFixed(1)}ms\n  함수 자신: ${self.join(' | ')}\n  안쪽까지: ${all.join(' | ')}`);
const rows = await p.evaluate(() => window.__rows), by = {};
for (const r of rows) (by[r[0]] ??= []).push(r);
for (const [k, l] of Object.entries(by)) { const s = l.map((r) => r[1]).sort((a, b) => a - b); console.log(k.padEnd(10), '장면', l.length, '중간', s[s.length >> 1], '최대', s.at(-1), '셰이더+', l.reduce((a, r) => a + r[2], 0), '텍스처+', l.reduce((a, r) => a + r[3], 0), '모델+', l.reduce((a, r) => a + r[4], 0)); }
console.log('가장 느린 10장면 [때, ms, 셰이더, 텍스처, 모델]'); for (const r of rows.sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(JSON.stringify(r));
console.log('오류', [...said]);
await b.close();
