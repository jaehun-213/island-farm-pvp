// B2 되풀이 무늬: 바닥만 남기고 위(16m)와 비스듬히 찍는다. 판정은 pixels.py repeat
// 쓰는 법: PORT=4199 node tools/quality/ground.mjs <그림 폴더> <home|lobby|easy|hard>
// 바닥 말고는 모두 숨기므로 나무가 서 있던 자리 안쪽에 그림자의 빈틈이 동그랗게 보인다. 게임에서는 나무 밑동에 가려 보이지 않는다
import { launch, open, shot } from './stage.mjs';
const [dir, place] = process.argv.slice(2), b = await launch(), p = await open(b, { q: 'high', search: 'time=day' });
await p.evaluate(async (place) => {
  const g = window.game;
  if (g.place() !== place) { g.daytime.ahead?.(['easy', 'hard'].includes(place)); g.go(place); while (g.daytime.load?.() < 1); }
  if (g.fight?.me) g.fight.me.shield = 1e9;
  window.__to = Infinity; await new Promise((r) => setTimeout(r, 1500)); window.__to = window.__n();
  g.scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isSprite) && !String(o.material.onBeforeCompile).includes('uLandSize')) o.visible = false; });
}, place);
let i = 0; const [x, z] = { home: [0, 0], lobby: [0, 12], hard: [0, 28], easy: [0, 28] }[place];
for (const [at, to] of [[[x, 16, z + 0.01], [x, 0, z]], [[x, 3, z + 9], [x, 0.3, z]]]) { await p.evaluate((c) => { window.__cam = c; }, { at, to, fov: 55 }); await shot(p, `${dir}/b-${place}-${i++}.png`, [960, 540]); }
await b.close();
