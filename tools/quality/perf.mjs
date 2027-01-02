// P1 대신 여기서 잴 수 있는 것: S1(낮·노을·밤)과 S6에서 한 장면의 자바스크립트 시간, 그리기 횟수, 삼각형, 그래픽 메모리에 든 수.
// soft는 그래픽카드 없이(소프트웨어 렌더러) 1920x1080 한 장을 그리는 시간이다. 그래픽카드의 빠르기가 아니며 고치기 전과 뒤를 견주는 데만 쓴다
// 쓰는 법: PORT=… node tools/quality/perf.mjs <나올 json> [화질] [장면…]
import { writeFileSync } from 'fs';
import { fight, hands, item, launch, open, SIZE } from './stage.mjs';
const [file, q = 'high', ...only] = process.argv.slice(2), out = {}, names = only.length ? only : ['S1-day', 'S1-sunset', 'S1-night', 'S6'];
const mid = (l, k) => +[...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * k))].toFixed(2);
await Promise.all([['S1-day', 'S1-night'], ['S1-sunset'], ['S6']].map((l) => l.filter((n) => names.includes(n))).map(async (list) => {
  if (!list.length) return;
  const b = await launch(), p = await open(b, { q, farm: { items: [item], equip: { main: 'x1' } } }), go = await hands(p);
  for (const name of list) {
    if (name === 'S6') await fight(p, go);
    else await p.evaluate(async (time) => {
      const g = window.game; g.daytime.stop({ day: 0.24, sunset: 0.55, night: 0.83 }[time]); while (g.daytime.load() < 1);
      g.player.position.set(0.35, 0, 1.2); Object.assign(g.turn, { yaw: 0.2, pitch: 0.02, zoom: 1 }); await window.__run(1500);
    }, name.slice(3));
    // 게임 시간 S1은 5초, S6은 10초를 돌리며 한 장면의 자바스크립트 시간을 잰다. 화소는 버리게 해(그리기 명령은 그대로) 빨리 끝낸다
    const js = await p.evaluate(async (n) => {
      const gl = window.game.renderer.getContext(), ms = [];
      const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => raf((n) => { const a = performance.now(); f(n); ms.push(performance.now() - a); });
      gl.enable(gl.RASTERIZER_DISCARD); await window.__run(500, 16.67); ms.length = 0;
      for (let i = 0; i < n; i++) { window.__hold?.(); await window.__run(500, 16.67); }
      gl.disable(gl.RASTERIZER_DISCARD); window.requestAnimationFrame = raf; return ms;
    }, name === 'S6' ? 20 : 10);
    await p.setViewportSize({ width: SIZE[0], height: SIZE[1] });
    const r = await p.evaluate(async () => {
      const g = window.game, r = g.renderer, gl = r.getContext(), px = new Uint8Array(4), ms = [];
      await window.__run(34, 17); r.info.autoReset = false;
      let calls = 0, tris = 0; const n = 4;
      for (let i = 0; i < n; i++) { r.info.reset(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); await window.__run(17, 17); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t); calls += r.info.render.calls; tris += r.info.render.triangles; }
      r.info.autoReset = true;
      return { calls: calls / n, tris: Math.round(tris / n), models: r.info.memory.geometries, textures: r.info.memory.textures, programs: r.info.programs.length, size: [gl.drawingBufferWidth, gl.drawingBufferHeight], ms };
    });
    await p.setViewportSize({ width: 160, height: 90 });
    const { ms, ...rest } = r;
    out[name] = { js: { frames: js.length, 중간: mid(js, 0.5), p95: mid(js, 0.95), p99: mid(js, 0.99) }, ...rest, soft: Math.round(mid(ms, 0.5)) };
    console.log(name, JSON.stringify(out[name]));
  }
  if (p.errors.size) out.errors = [...(out.errors ?? []), ...p.errors];
  await b.close();
}));
writeFileSync(file, JSON.stringify({ quality: q, ...Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]])) }, null, 1));
console.log('오류', out.errors ?? []);
