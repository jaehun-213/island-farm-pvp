// 쓰는 법: node tools/quality/events.mjs land | dust | duel [shot|hit]
// D1 쏘기 반응, D5 사건의 일치(착지·맞힘·맞음에서 화면·입자·소리가 시작되는 장면), E1 발먼지가 나오는 자리와 양
import { launch, open } from './stage.mjs';
const b = await launch(), p = await open(b, { q: 'min', search: 'time=day', farm: { tiles: [], land: 3 }, options: { duelFirst: false, music: 0 } });
await p.mouse.click(80, 45); await p.waitForTimeout(1500);
await p.evaluate(() => {
  const g = window.game, start = AudioBufferSourceNode.prototype.start;
  window.__log = []; window.__f = 0;
  AudioBufferSourceNode.prototype.start = function (when = 0, ...a) { if (!this.loop) window.__log.push(['소리', window.__f, Math.round((when - this.context.currentTime) * 1000), +this.buffer.duration.toFixed(2)]); return start.call(this, when, ...a); };
  window.__key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true }));
  window.__mouse = (type, button) => dispatchEvent(new MouseEvent(type, { button }));
});
const part = process.argv[2];
if (part === 'land') console.log('착지', JSON.stringify(await p.evaluate(async () => {
  const g = window.game, F = 1000 / 60, out = {}, log = window.__log;
  let puff; g.scene.traverse((o) => { if (o.isPoints && o.geometry.attributes.more) puff = o; });
  const ver = () => puff.geometry.attributes.position.version, hips = []; g.player.traverse((o) => { if (o.rotation.order === 'YZX' && o.children.length) hips.push(o); });
  for (const [name, high] of [['작은 착지(0.25m)', 0.25], ['점프 착지', 0]]) {
    g.player.position.set(0, 0, 2); await window.__run(800, F);
    const rows = []; let v = ver(), y = 0, cam = g.camera.position.y, hip = hips[0]?.getWorldPosition(new g.camera.position.constructor()).y;
    log.length = 0; window.__f = 0;
    if (high) { g.fight.me.y = high; g.fight.me.vy = 0; } else { window.__key('Space', 1); window.__key('Space', 0); }
    await window.__run(1300, F, () => { window.__f++; const q = hips[0].getWorldPosition(new g.camera.position.constructor()).y - g.player.position.y; rows.push([window.__f, +g.player.position.y.toFixed(3), ver() - v, +q.toFixed(3)]); v = ver(); });
    const up = rows.findIndex((r) => r[1] > 0.02), land = rows.find((r, i) => i > up && r[1] <= 0.001)?.[0];
    out[name] = { 닿은장면: land, 먼지: rows.filter((r) => r[2] && Math.abs(r[0] - land) < 12).map((r) => r[0]), 소리: log.filter((l) => l[1] > 5).map((l) => l.slice(1)), 몸낮아짐: rows.find((r) => r[0] >= land && r[3] < rows[0][3] - 0.01)?.[0], 가장낮음: Math.min(...rows.filter((r) => r[0] >= land).map((r) => r[3])), 서있을때: rows[0][3] };
  }
  return out;
})));
if (part === 'dust') console.log('발먼지', JSON.stringify(await p.evaluate(async () => {
  const g = window.game, F = 1000 / 60, out = {};
  let puff; g.scene.traverse((o) => { if (o.isPoints && o.geometry.attributes.more) puff = o; });
  const at = puff.geometry.attributes.position, V = g.camera.position.constructor;
  for (const [name, codes] of [['걷기', ['KeyW']], ['달리기', ['KeyW', 'ShiftLeft']], ['멈춤', []]]) {
    g.player.position.set(0, 0, 3.6); g.turn.yaw = 0; await window.__run(900, F);
    codes.forEach((c) => window.__key(c, 1)); await window.__run(300, F);
    let old = at.array.slice(), n = 0, steps = 0, far = 0;
    await window.__run(1200, F, () => { const a = at.array; let c = 0; for (let i = 0; i < a.length; i += 3) if (Math.hypot(a[i] - old[i], a[i + 2] - old[i + 2]) > 0.2) { const f = g.pose().foot, d = Math.hypot(a[i] - f.x, a[i + 2] - f.z); if (a[i + 1] < 0.4 && Math.hypot(a[i] - g.player.position.x, a[i + 2] - g.player.position.z) < 2) { c++; far = Math.max(far, d); } } if (c) steps++; n += c; old = a.slice(); });
    codes.forEach((c) => window.__key(c, 0));
    out[name] = { 걸음: steps, 알갱이: n, '디딘 발에서 가장 먼 것 cm': +(far * 100).toFixed(1) };
  }
  return out;
})));
if (part === 'duel') {
await p.evaluate(async () => { const g = window.game; g.daytime.ahead(true); g.go('easy'); while (g.daytime.load() < 1); await window.__run(600, 1000 / 60); });
await p.evaluate(() => document.querySelector('canvas').requestPointerLock?.()).catch(() => {});
await p.mouse.click(80, 45); await p.waitForTimeout(500);
console.log('잠금', await p.evaluate(() => !!document.pointerLockElement));
if (process.argv[3] !== 'hit') console.log('쏘기', JSON.stringify(await p.evaluate(async () => {
  const g = window.game, F = 1000 / 60, me = g.fight.me, ns = []; let lost = 0;
  for (let i = 0; i < 20; i++) {
    g.fight.bots().forEach((b) => { b.brain.next = 1e9; Object.assign(b.f, { x: 30, z: 30 }); });
    Object.assign(me, { hp: 100 }); me.ammo[me.slot] = 20; await window.__run(500 + F * (i % 7), F);
    const a = me.ammo[me.slot]; window.__mouse('mousedown', 0); window.__mouse('mouseup', 0);
    let n = 0; while (n < 30) { await window.__run(F, F); n++; if (me.ammo[me.slot] !== a) break; }
    n >= 30 ? lost++ : ns.push(n);
  }
  ns.sort((x, y) => x - y); return { 중간값: ns[ns.length >> 1], 최대: ns.at(-1), 사라짐: lost };
})));
if (process.argv[3] !== 'shot') console.log('맞힘·맞음', JSON.stringify(await p.evaluate(async () => {
  const g = window.game, F = 1000 / 60, me = g.fight.me, log = window.__log, out = {};
  let puff; g.scene.traverse((o) => { if (o.isPoints && o.geometry.attributes.more) puff = o; });
  const at = puff.geometry.attributes.size, ver = () => at.array.reduce((a, x) => a + x, 0), bot = g.fight.bots()[0], cross = document.querySelector('#hit') ?? document.querySelector('#cross');
  const hold = () => { g.fight.bots().forEach((b, i) => { b.brain.next = 1e9; Object.assign(b.f, { x: i ? 35 : me.x, z: i ? 35 - i * 2 : me.z - 8, vx: 0, vz: 0, shield: 0 }); }); Object.assign(me, { hp: 100, shield: 0 }); g.turn.yaw = 0; g.turn.pitch = 0.05; };
  const wait = async (n) => { for (let i = 0; i < n; i++) { hold(); await window.__run(F, F); window.__f++; } }, ids = new Map();
  await wait(40);
  // 내가 맞는 순간: 바로 앞의 봇이 나를 쏘게 둔다
  log.length = 0; window.__f = 0; let hp = bot.f.hp, v = ver(), first = {}; window.__mouse('mousedown', 0);
  for (let i = 0; i < 40 && !first.피; i++) { hold(); hp = bot.f.hp; await window.__run(F, F); window.__f++; if (Math.abs(ver() - v) > 0.3 && !first.입자) first.입자 = window.__f; v = ver(); if (bot.f.hp < hp) first.피 = window.__f; }
  window.__mouse('mouseup', 0); first.소리 = log.slice(0, 8).map((l) => l.slice(1)); out.맞힘 = first;
  const hurt = [...document.querySelectorAll('#hurt')][0];
  log.length = 0; window.__f = 0; const got = {}; g.fight.bots()[0].brain.next = 0; let mine = 100;
  for (let i = 0; i < 400 && !got.피; i++) { Object.assign(me, { shield: 0, hp: 100 }); Object.assign(bot.f, { x: me.x, z: me.z - 6, shield: 0 }); const o = +getComputedStyle(hurt).opacity; await window.__run(F, F); window.__f++; if (me.hp < 100) { got.피 = window.__f; got.붉은화면 = +getComputedStyle(hurt).opacity > o ? window.__f : null; got.소리 = log.filter((l) => l[1] >= window.__f - 2).map((l) => l.slice(1)); } }
  out.맞음 = got;
  return out;
})));
}
console.log('오류', [...p.errors]);
await b.close();
