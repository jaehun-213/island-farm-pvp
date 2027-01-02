// S5 빠른 동작, S6 가장 무거운 장면, E2 입자 모양, E3 물을 찍는다
// 쓰는 법: node tools/quality/fx.mjs <그림 폴더> fight|land|water|boat [high]
import { launch, open, shot } from './stage.mjs';
const [dir, part, q = 'high'] = process.argv.slice(2), b = await launch();
const item = { id: 'x1', kind: 'rifle', tier: 3, slots: [null, null, null] };
const p = await open(b, { q, search: ['water', 'boat'].includes(part) ? 'time=day' : 'time=sunset', farm: { items: [item], equip: { main: 'x1' } }, options: { duelFirst: false } });
await p.evaluate(() => {
  window.__key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true }));
  window.__cv = document.querySelector('canvas');
  Object.defineProperty(document, 'pointerLockElement', { get: () => window.__cv, configurable: true }); // 마우스가 고정된 것으로 보게 한다
});
const go = (place) => p.evaluate(async (place) => { const g = window.game; g.daytime.ahead(['easy', 'normal', 'hard'].includes(place)); g.go(place); while (g.daytime.load() < 1); await window.__run(600, 30); }, place);
if (part === 'fight') {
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
  for (let i = 0; i < 4; i++) { await p.evaluate(async () => { window.__hold(); await window.__run(34, 17); }); await shot(p, `${dir}/S6-${i}.png`, [1280, 720], 17); }
} else if (part === 'land') {
  // S5: 달리다 뛰고 내려서는 1.2초와 흙먼지
  await p.evaluate(async () => { const g = window.game; g.player.position.set(-3, 0, 5.4); g.turn.yaw = -1.2; g.turn.pitch = 0.1; await window.__run(900, 30); window.__key('KeyW', 1); window.__key('ShiftLeft', 1); await window.__run(500, 17); window.__key('Space', 1); window.__key('Space', 0); });
  for (let i = 0; i < 12; i++) { await p.evaluate(() => window.__run(50, 17)); await shot(p, `${dir}/S5-${String(i).padStart(2, '0')}.png`, [640, 360], 17); }
} else if (part === 'boat') {
  // E3: 배가 지나간 자리와 뱃머리, 해를 마주 본 물
  await p.evaluate(async () => {
    const g = window.game, d = g.docks()[0]; g.player.position.set(d.x, 0, d.z); await window.__run(100);
    window.__key('KeyE', 1); window.__key('KeyE', 0);
    while (!g.voyage()?.leg.startsWith('sail')) await window.__run(200, 50);
    window.__off = (side, up, back) => { const v = g.voyage(), s = g.player.position; window.__cam = { at: [s.x + v.dock.ox * back - v.dock.oz * side, up, s.z + v.dock.oz * back + v.dock.ox * side], to: [s.x, -0.2, s.z], fov: 50 }; };
  });
  for (const [n, c] of Object.entries({ side: [4, 0.9, 0], back: [1.5, 2.2, -4.5], top: [0.5, 7, -2] })) {
    await p.evaluate(async (c) => { const f = () => window.__off(...c); f(); await window.__run(500, 25, f); }, c);
    await shot(p, `${dir}/E3-boat-${n}.png`, [960, 540], 17);
    console.log(n, await p.evaluate(() => { const g = window.game, v = g.voyage(); return { leg: v?.leg, t: +v?.t.toFixed(2), 사람: g.player.position.toArray().map((x) => +x.toFixed(2)) }; }));
  }
} else {
  const cams = { shallow: { at: [7.5, 1.6, 7.5], to: [13, -0.5, 9], fov: 50 }, deep: { at: [14, 2.2, 10], to: [40, 0, 20], fov: 50 }, down: { at: [11, 9, 9], to: [12, 0, 9.01], fov: 50 }, graze: { at: [12, 0.7, 9], to: [60, 0.6, 22], fov: 50 } };
  for (const [n, c] of Object.entries(cams)) { await p.evaluate(async (c) => { window.__cam = c; window.__set(50000); await window.__run(600, 30); }, c); await shot(p, `${dir}/E3-${n}.png`, [960, 540]); }
}
console.log('오류', [...p.errors]);
await b.close();
