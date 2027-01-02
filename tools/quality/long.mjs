// P6 메모리와 장시간 실행: 게임 시간 15분을 돌리며 장소를 10바퀴 돈다. 바퀴마다 모델·텍스처·셰이더 수, 메모리, 한 장면의 계산 시간을 적는다
// 쓰는 법: node tools/quality/long.mjs [바퀴] [low]
import { chromium } from 'playwright';
import { open } from './stage.mjs';
const [rounds = 10, q = 'low'] = process.argv.slice(2), b = await chromium.launch({ args: ['--js-flags=--expose-gc', '--enable-precise-memory-info'] });
const item = { id: 'x1', kind: 'rifle', tier: 3, slots: [null, null, null] };
const p = await open(b, { q, farm: { items: [item], equip: { main: 'x1' } } });
await p.evaluate(() => {
  // 한 장면의 자바스크립트 시간(그래픽 명령 만들기까지)
  const raf = window.requestAnimationFrame;
  window.__js = [];
  window.requestAnimationFrame = (f) => raf((t) => { const a = performance.now(); f(t); window.__js.push(performance.now() - a); });
  window.__key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true }));
});
const places = ['lobby', 'hard', 'desert', 'home', 'volcano', 'easy', 'polar', 'storm', 'lobby', 'home'], each = (15 * 60 * 1000) / rounds / places.length;
for (let i = 0; i < rounds; i++) {
  const r = await p.evaluate(async ([places, each]) => {
    const g = window.game, { memory } = g.renderer.info;
    window.__js.length = 0;
    for (const pl of places) {
      g.daytime.ahead(['easy', 'normal', 'hard'].includes(pl)); g.go(pl);
      window.__key('KeyW', 1);
      for (let t = 0; t < each; t += 1500) { g.fight.me.hp = 100; g.turn.yaw += 0.9; await window.__run(1500, 50); }
      window.__key('KeyW', 0);
    }
    gc(); gc();
    const s = window.__js.sort((a, b) => a - b), at = (k) => +s[Math.floor(s.length * k)].toFixed(1);
    return { 장소: g.place(), 모델: memory.geometries, 텍스처: memory.textures, 셰이더: g.renderer.info.programs.length, MB: +(performance.memory.usedJSHeapSize / 1e6).toFixed(1), 물체: (() => { let n = 0; g.scene.traverse(() => n++); return n; })(), 화면글자: document.querySelectorAll('*').length, ms: [at(0.5), at(0.95), at(0.99)], 장면: s.length };
  }, [places, each]);
  console.log(i + 1, JSON.stringify(r));
}
console.log('오류', [...p.errors]);
await b.close();
