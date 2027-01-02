// A1 빛의 방향, A3 그늘의 색, E4 후처리, B1 재질 표. 개발 서버(npx vite --port 4190)에서 돌린다
// PORT=4190 node tools/quality/light.mjs <그림 폴더> <day|sunset|night> <A1|E4>
import { launch, open, shot } from './stage.mjs';
const [dir, time, part] = process.argv.slice(2), b = await launch(), p = await open(b, { q: 'high', search: `time=${time}` });
const V = await p.evaluate(async () => {
  // 게임이 쓰는 바로 그 모듈을 받는다(소스를 고친 뒤에는 주소 뒤에 시각이 붙어, 그냥 부르면 다른 모듈이 온다)
  const url = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.includes('/src/look/common.ts')).pop();
  const c = window.__common = await import(url), g = window.game, T = window.__T = {};
  g.scene.traverse((o) => { for (const m of [o.material ?? []].flat()) T[m.type] ??= m.constructor; if (o.isDirectionalLight && o.castShadow) window.__sun ??= o; });
  await window.__run(300);
  const s = window.__sun, d = s.position.clone().sub(s.target.position).normalize();
  return { light: d.toArray(), sky: c.sunDir.toArray() };
});
const deg = (a, b) => +(Math.acos(Math.min(1, a.reduce((s, v, i) => s + v * b[i], 0))) * 180 / Math.PI).toFixed(2);
console.log(time, '그림자 빛과 하늘의 해·달 사이 각도(도)', deg(V.light, V.sky), '높이', +(Math.asin(V.sky[1]) * 180 / Math.PI).toFixed(1), '방위', +(Math.atan2(V.sky[0], V.sky[2]) * 180 / Math.PI).toFixed(1));
const cam = (c) => p.evaluate((c) => { window.__cam = c; }, c);
const [x, y, z] = V.sky, flat = Math.hypot(x, z);
if (part === 'A1') {
// 해를 바라본 그림: 한가운데에 해가 있어야 한다
await cam({ at: [x / flat * 9, 2.4, z / flat * 9], to: [x / flat * 9 + x * 100, 2.4 + y * 100, z / flat * 9 + z * 100], fov: 40 });
await shot(p, `${dir}/A1-${time}-sun.png`, [640, 360]);
// 같은 방위의 물을 내려다본 그림: 반짝임이 한가운데 세로줄에 모여야 한다
await cam({ at: [x / flat * 14, 5, z / flat * 14], to: [x / flat * 60, 0, z / flat * 60], fov: 50 });
await shot(p, `${dir}/A1-${time}-glint.png`, [640, 360]);
// 모래에 막대를 세워 위에서 본다: 막대가 있을 때와 없을 때의 차이가 그림자다
const stick = (on) => p.evaluate((on) => {
  const g = window.game;
  if (on) {
    const c = window.__common, o = window.__stick = c.solid(c.bevel(0.1, 1, 0.1, 0.01), c.paint());
    o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.position.set(-3.2, 0.5, 4.9); g.scene.add(o);
  } else window.__stick.visible = false;
}, on);
await cam({ at: [-3.2, 12, 4.901], to: [-3.2, 0, 4.9], fov: 40 });
await stick(true); await shot(p, `${dir}/A1-${time}-stick.png`, [640, 640], 400);
await p.evaluate(() => window.__run(3, 1)); await stick(false); await p.evaluate(() => window.__run(6, 1)); await shot(p, `${dir}/A1-${time}-bare.png`, [640, 640], 3);
} else {
// E4: 후처리를 하나씩
await p.evaluate(() => {
  // 시각을 섞는 코드가 장면마다 다시 쓰므로, 읽을 때 끼어들어 끈다
  const { now } = window.__common, kind = { bloom: 'bloom', rays: 'rays', sat: 'grade', curve: 'grade', vignette: 'grade', dark: 'grade', light: 'grade' };
  for (const [k, by] of Object.entries(kind)) { let v = now[k]; const none = k === 'sat' ? 1 : Array.isArray(v) ? [0, 0, 0] : 0; Object.defineProperty(now, k, { get: () => (window.__post[by] ? v : Array.isArray(none) ? [...none] : none), set: (x) => { v = x; }, configurable: true }); }
  const run = window.__run; window.__post = { rays: 1, bloom: 1, grade: 1 }; window.__run = (ms, dt = 1) => run(ms, dt);
});
const post = (on) => p.evaluate((on) => { window.__post = on; }, on);
await cam({ at: [3.4, 2.7, 8.2], to: [0.2, 1.3, 0], fov: 45 });
for (const [name, on] of Object.entries({ off: {}, rays: { rays: 1 }, bloom: { bloom: 1 }, grade: { grade: 1 }, all: { rays: 1, bloom: 1, grade: 1 } })) { await post(on); await shot(p, `${dir}/E4-${time}-${name}.png`, [640, 360], 1); }
}
console.log('오류', [...p.errors]);
await b.close();
