// F3 편의: 화면 흔들림·번쩍임·소리·진동을 모두 끄고도 맞음·맞힘·쓰러짐·입질을 눈으로 알 수 있는지 찍는다
// 쓰는 법: node tools/quality/quiet.mjs <그림 폴더>
import { launch, open } from './stage.mjs';
const [dir] = process.argv.slice(2), b = await launch(), item = { id: 'x1', kind: 'rifle', tier: 3, slots: [null, null, null] };
const p = await open(b, { q: 'low', search: 'time=sunset', farm: { items: [item], equip: { main: 'x1' } }, options: { duelFirst: false, shake: false, flash: false, effects: 0, music: 0, buzz: false } });
await p.evaluate(() => { document.body.classList.remove('bare'); const cv = document.querySelector('canvas'); Object.defineProperty(document, 'pointerLockElement', { get: () => cv, configurable: true }); window.__key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true })); });
const snap = async (name) => { await p.setViewportSize({ width: 960, height: 540 }); await p.evaluate(() => window.__run(17, 17)); await p.screenshot({ path: `${dir}/F3-${name}.png` }); };
await p.setViewportSize({ width: 960, height: 540 });
// 입질
await p.evaluate(async () => { const g = window.game; g.player.position.set(0, 0, 4.3); await window.__run(200); window.__key('KeyF', 1); window.__key('KeyF', 0); await window.__run(1500); g.fishing().wait = 0.05; await window.__run(300); });
await snap('bite');
await p.evaluate(async () => { const g = window.game; window.__key('KeyW', 1); await window.__run(300); window.__key('KeyW', 0); g.daytime.ahead(true); g.go('hard'); await window.__run(600); Object.assign(g.fight.me, { x: 0, z: 30, shield: 0 }); g.turn.yaw = 0; await window.__run(100); });
// 맞음: 봇 하나를 오른쪽에 세워 맞을 때까지
console.log('맞음', await p.evaluate(async () => {
  const g = window.game, me = g.fight.me, cam = []; let n = 0;
  g.fight.bots().forEach((b, i) => Object.assign(b.f, i ? { x: 30, z: -30, hp: 1e4 } : { x: 6, z: 26, hp: 100, shield: 0 }));
  me.hp = 100;
  while (me.hp === 100 && n++ < 400) { me.shield = 0; const b = g.fight.bots()[0].f; Object.assign(b, { x: 6, z: 26, hp: 100 }); await window.__run(50, 25); }
  let base = g.camera.rotation.z; await window.__run(300, 17, () => cam.push(Math.abs(g.camera.rotation.z - base)));
  return { 체력: me.hp, '카메라 기울기 변화': Math.max(...cam), 기다린장면: n };
}));
await snap('hurt');
// 맞힘과 쓰러뜨림
await p.evaluate(async () => { const g = window.game, me = g.fight.me, b = g.fight.bots()[0].f; Object.assign(b, { x: me.x, z: me.z - 5, hp: 400, shield: 0 }); me.hp = 100; g.turn.yaw = 0; g.turn.pitch = 0; dispatchEvent(new MouseEvent('mousedown', { button: 0 })); for (let i = 0; i < 8; i++) { Object.assign(b, { x: me.x, z: me.z - 5 }); me.hp = 100; await window.__run(50, 25); } });
await snap('hit');
await p.evaluate(async () => { const g = window.game, me = g.fight.me, b = g.fight.bots()[0].f; b.hp = 1; for (let i = 0; i < 12 && b.alive; i++) { Object.assign(b, { x: me.x, z: me.z - 5 }); me.hp = 100; await window.__run(50, 25); } dispatchEvent(new MouseEvent('mouseup', { button: 0 })); });
await snap('kill');
await p.evaluate(async () => { const g = window.game, me = g.fight.me; let n = 0; while (me.alive && n++ < 400) { me.shield = 0; me.hp = 1; const b = g.fight.bots().find((x) => x.f.alive); if (b) Object.assign(b.f, { x: me.x + 5, z: me.z - 4 }); await window.__run(50, 25); } await window.__run(600); });
await snap('dead');
console.log('오류', [...p.errors]);
await b.close();
