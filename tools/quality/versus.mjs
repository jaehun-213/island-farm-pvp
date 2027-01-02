// P4 상대 비교: 핸드폰 크기 화면에서 5초 동안 몇 장을 그리는지 잰다. 예전 빌드와 새 빌드를 다른 포트에 켜 두고 견준다
// 그래픽카드가 없는 컴퓨터에서 잰 값은 화소 계산이 몇 배가 됐는지만 알려 준다(실제 기기 속도가 아니다)
// 쓰는 법: node tools/quality/versus.mjs <화질> <장소> <포트>…
import { launch } from './stage.mjs';
const [q, place, ...ports] = process.argv.slice(2), b = await launch();
for (const port of ports) {
  const p = await (await b.newContext({ viewport: { width: 740, height: 360 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true })).newPage();
  await p.addInitScript(() => { localStorage.setItem('island-story', 'off'); sessionStorage.setItem('island-started', '1'); });
  await p.goto(`http://127.0.0.1:${port}/?q=${q}`);
  await p.waitForFunction(() => window.game?.ready(), null, { timeout: 110000, polling: 200 });
  console.log(port, q, place, '1초에', await p.evaluate(async (place) => {
    const count = (ms) => new Promise((ok) => { let n = 0; const t = performance.now(), go = () => { n++; const d = performance.now() - t; d < ms ? requestAnimationFrame(go) : ok(+(n / d * 1000).toFixed(1)); }; requestAnimationFrame(go); });
    if (place !== 'home') window.game.go(place);
    await count(1500); return count(5000);
  }, place), '장');
  await p.close();
}
await b.close();
