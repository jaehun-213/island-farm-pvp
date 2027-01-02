// 기준서에 늘어난 항목의 사진: A6 불빛, A7 회색·거울 공, A8 빛줄기, B5 젖은 면, C5 회색 모양, E6 색 보정, E7 물결, E8 물보라. 개발 서버(npx vite --port 4190)에서 돌린다
// PORT=4190 node tools/quality/more.mjs <그림 폴더> <A6|A7|A8|B5|C5|E6|E7|E8>
import { EXT, fight, hands, item, launch, open, shot } from './stage.mjs';
const [dir, part] = process.argv.slice(2), b = await launch(), p = await open(b, { q: 'high', farm: { items: [item], equip: { main: 'x1' } } }), go = await hands(p), W = [960, 540];
await p.evaluate(async () => {
  // 게임이 쓰는 바로 그 모듈을 받아 후처리를 하나씩 끈다(시각을 섞는 코드가 장면마다 다시 쓰므로 읽을 때 끼어든다)
  const url = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.includes('/src/look/common.ts')).pop(), c = window.__common = await import(url), { now } = c;
  const kind = { bloom: 'bloom', rays: 'rays', sat: 'grade', curve: 'grade', vignette: 'grade', dark: 'grade', light: 'grade', ripple: 'ripple' };
  window.__post = { rays: 1, bloom: 1, grade: 1, ripple: 1 };
  for (const [k, by] of Object.entries(kind)) { let v = now[k]; const none = k === 'sat' ? 1 : Array.isArray(v) ? [0, 0, 0] : 0; Object.defineProperty(now, k, { get: () => (window.__post[by] ? v : Array.isArray(none) ? [...none] : none), set: (x) => { v = x; }, configurable: true }); }
  window.__time = async (t) => { const g = window.game; g.daytime.stop({ day: 0.24, sunset: 0.55, night: 0.83, dawn: 0.02 }[t]); while (g.daytime.load() < 1); await window.__run(4000, 200); };
});
const time = (t) => p.evaluate((t) => window.__time(t), t), cam = (at, to, fov = 50) => p.evaluate((c) => { window.__cam = c; }, { at, to, fov }), off = (...l) => p.evaluate((l) => { for (const k in window.__post) window.__post[k] = l.includes(k) ? 0 : 1; }, l);
const snap = async (n, size = W, ms = 1) => { await p.evaluate(async () => { await window.__run(2, 1); }); await shot(p, `${dir}/${n}.${EXT}`, size, ms); }, put = (x, z) => p.evaluate(([x, z]) => { window.game.player.position.set(x, 0, z); }, [x, z]);
if (part === 'A6') {
  await put(0, 2); await time('night');
  for (const [n, at, to, where] of [['hut', [4.4, 1.9, -1.2], [6.4, 1.1, -5.2]], ['lobby', [3, 2.2, 9], [-5, 1.6, -2], 'lobby'], ['hard', [3, 2, 33], [-2, 1, 22], 'hard']]) {
    if (where) await go(where), where === 'lobby' ? await time('night') : 0;
    await cam(at, to, 55); await p.evaluate(() => window.__run(1500, 50));
    await off(); await snap(`A6-${n}`); await off('bloom'); await snap(`A6-${n}-nobloom`);
  }
} else if (part === 'A7') {
  await put(0.35, 1.2);
  await p.evaluate(() => {
    const g = window.game, c = window.__common; Object.assign(g.turn, { yaw: 0.2, pitch: 0.02, zoom: 1 });
    [[-0.75, 0.9, 0], [1.35, 0.03, 1]].forEach(([x, rough, metal]) => { let m; g.scene.traverse((o) => { if (!m && o.material?.type === 'MeshStandardMaterial') m = new o.material.constructor({ color: metal ? '#ffffff' : '#808080', roughness: rough, metalness: metal }); }); const V = g.player.position, o = c.solid(c.bevel(0.1, 0.1, 0.1, 0.01), m); o.geometry = c.ball ? c.ball(40) : o.geometry; window.__ballOf?.(o); o.position.set(x, 1.75, 1.6); o.scale.setScalar(0.34); o.frustumCulled = false; g.scene.add(o); (window.__balls ??= []).push(o); });
  });
  await p.evaluate(() => { // 공 모양은 장면에 있는 둥근 모양의 생성자를 빌려 만든다
    let S; window.game.scene.traverse((o) => { if (o.geometry?.type === 'SphereGeometry') S ??= o.geometry.constructor; });
    for (const o of window.__balls) o.geometry = new S(1, 48, 32);
  });
  for (const t of ['dawn', 'day', 'sunset', 'night']) { await time(t); await snap(`A7-${t}`, W, 100); }
} else if (part === 'A8') {
  await put(1.2, 2.4); await time('sunset');
  for (const [n, at, to] of [['open', [3.1, 1.5, 7.6], [-0.3, 2.9, -1.6]], ['behind', [5.2, 1.6, -0.6], [1.9, 2.9, -9.8]], ['half', [4.4, 1.6, 0.4], [1.1, 2.9, -8.8]]]) { await cam(at, to, 52); await off(); await snap(`A8-${n}`); await off('rays'); await snap(`A8-${n}-norays`); }
} else if (part === 'B5') {
  await put(-3.2, 7.4); await time('sunset');
  for (const [i, a] of [[0, -0.55], [1, -0.25], [2, 0.05]]) { const at = [-1.5, 0.55, 10.6]; await cam(at, [at[0] + Math.sin(a) * 10, -0.35, at[2] - Math.cos(a) * 10], 50); await snap(`B5-wet-${i}`, W, 30); }
  for (const [i, a] of [[0, -0.2], [1, 0.35], [2, 0.9]]) { const at = [-14, 0.5, 13]; await cam(at, [at[0] + Math.sin(a) * 10 + 4, 0.2, at[2] - Math.cos(a) * 10], 50); await snap(`B5-sea-${i}`, W, 30); }
} else if (part === 'C5') {
  await time('day');
  await p.evaluate(() => { const g = window.game; let M; g.scene.traverse((o) => { if (o.material?.type === 'MeshStandardMaterial') M ??= o.material.constructor; }); window.__gray = () => { g.scene.overrideMaterial = new M({ color: '#9a9a9a', roughness: 1, side: 2 }); g.scene.traverse((o) => { if (o.material?.transparent || o.isPoints || o.isSprite) o.visible = false; }); }; });
  await put(0, 4); await cam([3.2, 3.4, 8.6], [-5, 2.2, -40], 52); await snap('C5-S3-color'); await p.evaluate(() => window.__gray()); await snap('C5-S3'); await cam([12, 2.4, 3], [6, 0, -3], 50); await snap('C5-rocks');
  await p.evaluate(() => { window.game.scene.overrideMaterial = null; }); await go('hard'); await p.evaluate(() => window.__gray()); await cam([6, 2.6, 36], [-3, 1, 20], 55); await snap('C5-hard');
} else if (part === 'E6') {
  await put(0.35, 1.2); await p.evaluate(() => Object.assign(window.game.turn, { yaw: 0.2, pitch: 0.02, zoom: 1 }));
  for (const t of ['day', 'sunset', 'night']) { await time(t); await off(); await snap(`E6-S1-${t}`); await off('grade'); await snap(`E6-S1-${t}-off`); }
  await off(); await fight(p, go); await snap('E6-S6'); await off('grade'); await snap('E6-S6-off');
} else if (part === 'E7') {
  await put(0, 2); await time('day');
  const views = { low: [[30, 1.1, 22], [70, 0.2, 40]], top: [[36, 14, 26], [40, 0, 29]] };
  for (const [n, [at, to]] of Object.entries(views)) { await cam(at, to, 55); for (let i = 0; i < 5; i++) { await p.evaluate(() => window.__run(2000, 100)); await snap(`E7-${n}-${i}`, [640, 360]); } await off('ripple'); await snap(`E7-${n}-noripple`, [640, 360]); await off(); }
  await p.evaluate(() => window.game.scene.traverse((o) => { if (o.material?.uniforms?.uRipples) { o.material.vertexShader = o.material.vertexShader.replace('vAmp = mix(0.03, 1.0,', 'vAmp = mix(0.0, 0.0,'); o.material.needsUpdate = true; } }));
  for (const [n, [at, to]] of Object.entries(views)) { await cam(at, to, 55); await snap(`E7-${n}-noswell`, [640, 360]); }
} else if (part === 'E8') {
  await time('sunset');
  await cam([2, 0.9, 12], [-4, 0.1, -12], 40); for (let i = 0; i < 3; i++) { await p.evaluate(() => window.__run(1700, 100)); await snap(`E8-back-${i}`, [640, 360]); } // 해를 마주 본 물가의 파도
  await p.evaluate(async () => { const g = window.game; window.__cam = null; g.player.position.set(0, 0, g.half?.() ?? 4.4); await window.__run(200); window.__key('KeyF', 1); window.__key('KeyF', 0); });
  const at = await p.evaluate(() => window.game.player.position.toArray()); await cam([at[0] + 1.6, 1.1, at[2] + 1.6], [at[0], -0.2, at[2] + 4.2], 45);
  for (const [i, ms] of [17, 50, 100, 150, 250, 400, 1000, 3000].entries()) { await p.evaluate((ms) => window.__run(ms, 17), ms); await snap(`E8-cast-${i}`, [480, 270]); }
}
console.log(part, '오류', [...p.errors]); await b.close();
