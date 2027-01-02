// G 속도감: 서 있기 → 걷기 → 달리기 → 급정지와 배(보통·빠르게)에서 화각·카메라 거리·소리를 장면마다 적고, 거리별로 화면에서 움직인 화소를 잰다
// 쓰는 법: PORT=4190 node tools/quality/speed.mjs <그림 폴더> <foot|boat [1]|roll>
import { EXT, hands, item, launch, open, shot } from './stage.mjs';
const [dir, part] = process.argv.slice(2), b = await launch(), p = await open(b, { q: part === 'foot' ? 'high' : part === 'boat' ? 'mid' : 'min', search: 'time=day', farm: { items: [item], equip: { main: 'x1' } }, options: { duelFirst: false, music: 0 } }), go = await hands(p), F = 1000 / 60;
await p.evaluate(() => {
  const V = window.game.camera.position.constructor; let was = null;
  // 이어지는 소리(배·트랙터)의 크기와 빠르기 목표값. 소리 장치는 진짜 시계로 가므로 게임이 주문한 값을 적는다
  window.__held = []; const old = AudioParam.prototype.setTargetAtTime;
  AudioParam.prototype.setTargetAtTime = function (v, ...a) { window.__held.push(v); return old.call(this, v, ...a); };
  window.__log = []; window.__note = (name) => { const g = window.game, q = g.player.position, c = g.camera; window.__log.push([name, was ? +(Math.hypot(q.x - was.x, q.z - was.z) * 60).toFixed(2) : 0, +c.fov.toFixed(2), +c.position.distanceTo(new V(q.x, q.y + 1, q.z)).toFixed(3)]); was = q.clone(); };
  // 지금 카메라에서 본 자리들이 화면(1920 너비)의 어디에 있는지
  window.__at = (l) => l.map((w) => { const v = new V(...w).project(window.game.camera); return [v.x * 960, v.y * 540]; });
});
await p.evaluate(() => { Element.prototype.requestFullscreen = async () => {}; }); await p.mouse.click(80, 45); await p.waitForTimeout(1200);
const run = (name, ms) => p.evaluate(([name, ms, F]) => window.__run(ms, F, () => window.__note(name)), [name, ms, F]), key = (k, d) => p.evaluate(([k, d]) => window.__key(k, d), [k, d]);
const show = async () => {
  const log = await p.evaluate(() => window.__log.splice(0)), by = {};
  for (const [n, v, fov, d] of log) (by[n] ??= []).push([v, fov, d]);
  let last = null, jump = [0, 0];
  for (const [, , fov, d] of log) { if (last) jump = [Math.max(jump[0], Math.abs(fov - last[0])), Math.max(jump[1], Math.abs(d - last[1]))]; last = [fov, d]; }
  for (const n in by) { const l = by[n], e = l.at(-1); console.log(n.padEnd(8), '끝 빠르기', e[0], '화각', e[1], '거리', e[2], '| 화각 처음·가운데', l[0][1], l[l.length >> 1][1]); }
  console.log('한 장면에 가장 크게 바뀐 화각', jump[0].toFixed(2), '도, 거리', jump[1].toFixed(3), 'm');
};
if (part === 'foot') {
  await go('lobby');
  for (const how of ['걷기', '달리기']) {
    await p.evaluate(async () => { const g = window.game; g.player.position.set(-1.5, 0, 15); Object.assign(g.turn, { yaw: 0, pitch: 0.12, zoom: 1 }); await window.__run(600, 30); window.__log.length = 0; });
    await run('서 있기', 300);
    if (how === '달리기') await key('ShiftLeft', 1);
    await key('KeyW', 1); await run(how, 700);
    const names = ['가까운 땅(2m)', '등불 높이(8m)', '먼 산(150m)'];
    const at = await p.evaluate(async (F) => { const g = window.game, c = g.camera.position, f = (d, x, y) => [c.x + x, y, c.z - d], l = [f(3.2, 1.6, 0), f(9, 3, 2), f(150, 40, 12)], a = window.__at(l); await window.__run(200, F, () => window.__note('사이')); const b = window.__at(l); return a.map((v, i) => Math.hypot(v[0] - b[i][0], v[1] - b[i][1])); }, F);
    console.log(how, '0.2초 동안 움직인 화소:', names.map((n, i) => `${n} ${at[i].toFixed(0)}`).join(', '));
    for (let i = 0; i < 3; i++) { await shot(p, `${dir}/G1-${how === '걷기' ? 'walk' : 'run'}-${i}.${EXT}`, [640, 360], 50); }
    await key('KeyW', 0); await key('ShiftLeft', 0); await run('멈춤', 700); await show();
  }
} else if (part === 'boat') {
  for (const fast of [+(process.argv[4] ?? 0)]) { // 1이면 E로 빨리 간다
    await go('home'); await p.evaluate(async () => { const g = window.game; const d = g.docks()[0]; g.player.position.set(d.x, 0, d.z); await window.__run(300, 30); window.__log.length = 0; window.__held.length = 0; });
    await key('KeyE', 1); await key('KeyE', 0); await p.evaluate(async () => { while (window.game.voyage().leg !== 'sailOut') await window.__run(50, 50); window.__log.length = 0; });
    if (fast) await key('KeyE', 1), await key('KeyE', 0);
    for (let i = 0; i < 6; i++) { await run(`배 ${i}`, fast ? 120 : 240); if (i % 2) await shot(p, `${dir}/G1-boat${fast}-${i}.${EXT}`, [480, 270], 17); }
    await key('KeyE', 0); await run('끝', 1200);
    await show(); const h = await p.evaluate(() => window.__held.splice(0)); console.log(fast ? '빠르게' : '보통', '이어지는 소리의 주문값(빠르기, 크기)', h.filter((v) => v > 0).filter((_, i) => i % 24 < 2).map((v) => v.toFixed(2)).join(' '));
  }
} else {
  await go('easy'); await p.evaluate(async () => { const g = window.game; Object.assign(g.fight.me, { x: 0, z: 30, shield: 1e6 }); g.player.position.set(0, 0, 30); g.turn.yaw = 0; await window.__run(500, 30); window.__log.length = 0; });
  await key('KeyW', 1); await run('앞으로', 500); await key('KeyC', 1); await key('KeyC', 0); await run('구르기', 500); await run('뒤', 500); await key('KeyW', 0); await run('멈춤', 500); await show();
}
console.log('오류', [...p.errors]); await b.close();
