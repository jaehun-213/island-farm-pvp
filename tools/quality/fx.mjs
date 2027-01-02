// S5 빠른 동작, S6 가장 무거운 장면, E2 입자 모양, E3 물을 찍는다
// 쓰는 법: node tools/quality/fx.mjs <그림 폴더> fight|land|water|boat [high]
import { EXT, fight, hands, item, launch, open, shot } from './stage.mjs';
const [dir, name, q = 'high'] = process.argv.slice(2), [part, half] = name.split(':'), b = await launch(); // land:0과 land:1은 S5의 앞 반과 뒤 반. 둘로 나눠 함께 돌리면 빠르다
const p = await open(b, { q, search: ['water', 'boat'].includes(part) ? 'time=day' : 'time=sunset', farm: { items: [item], equip: { main: 'x1' } }, options: { duelFirst: false } });
const go = await hands(p);
if (part === 'fight') {
  await fight(p, go);
  for (let i = 0; i < 4; i++) { await p.evaluate(async () => { window.__hold(); await window.__run(34, 17); }); await shot(p, `${dir}/S6-${i}.${EXT}`, undefined, 17); }
} else if (part === 'land') {
  // S5: 로비에서 달리기 → 점프 → 착지 → 꺾기 → 구르기 → 뒤로 돌아 달리기 → 멈춤. 5초를 1초에 12장씩, 착지하는 순간은 0.2초를 모든 장면 그대로
  await go('lobby');
  await p.evaluate(async () => { const g = window.game; g.daytime.stop(0.24); while (g.daytime.load() < 1); g.player.position.set(4.5, 0, 12.3); g.turn.yaw = 1.57; g.turn.pitch = 0.1; window.__seed(); await window.__run(900, 30); });
  const F = 1000 / 60, keys = { 0: [['KeyW', 1], ['ShiftLeft', 1]], 12: [['Space', 1], ['Space', 0]], 22: [['KeyW', 0], ['KeyD', 1]], 30: [['KeyC', 1], ['KeyC', 0]], 40: [['KeyD', 0], ['KeyA', 1]], 52: [['KeyA', 0], ['ShiftLeft', 0]] };
  await p.setViewportSize({ width: 640, height: 360 });
  let down = false, near = 0;
  for (let i = 0; i < 60; i++) {
    for (const [k, d] of keys[i] ?? []) await p.evaluate(([k, d]) => window.__key(k, d), [k, d]);
    const mine = !half || (half === '0') === (i < 30);
    for (let j = 0; j < 5; j++) {
      // 찍지 않는 장면은 화소를 버려(움직임 계산은 그대로) 빨리 지나간다
      const y = await p.evaluate(async ([F, draw]) => { const gl = window.game.renderer.getContext(); gl[draw ? 'disable' : 'enable'](gl.RASTERIZER_DISCARD); await window.__run(F, F); return [window.game.player.position.y, window.game.fight.me.vy]; }, [F, mine && (j > 2 || down && near < 13)]);
      if (y[0] > 0.25) down = true;
      if (down && y[0] < 0.25 && y[1] < 0 && !near) near = 1;
      if (near && near < 13 && mine) await p.screenshot({ path: `${dir}/S5-land-${String(near++).padStart(2, '0')}.${EXT}`, quality: EXT === 'jpg' ? 90 : undefined });
    }
    if (mine) await p.screenshot({ path: `${dir}/S5-${String(i).padStart(2, '0')}.${EXT}`, quality: EXT === 'jpg' ? 90 : undefined });
  }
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
