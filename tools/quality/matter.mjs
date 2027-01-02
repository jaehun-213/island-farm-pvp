// B1 화면을 많이 차지하는 재질 10개, B3 그림(텍스처)의 1m당 점 수, B2·C2 위에서 본 바닥과 간격
// PORT=4190 node tools/quality/matter.mjs <그림 폴더> <장소>
import { launch, open, shot } from './stage.mjs';
const [dir, place] = process.argv.slice(2), b = await launch(), p = await open(b, { q: 'high', search: 'time=sunset' });
await p.evaluate(async (place) => {
  const g = window.game;
  if (g.place() !== place) { g.daytime.ahead(['easy', 'hard'].includes(place)); g.go(place); while (g.daytime.load() < 1); }
  if (g.fight?.me) g.fight.me.shield = 1e9;
  window.__to = Infinity; await new Promise((r) => setTimeout(r, 1500)); window.__to = window.__n();
}, place);
const table = await p.evaluate(() => {
  const g = window.game, r = g.renderer, by = new Map();
  g.scene.traverseVisible((o) => { if ((o.isMesh || o.isPoints) && o.material && o.layers.test(g.camera.layers)) for (const m of [o.material].flat()) if (m.visible) (by.get(m) ?? by.set(m, []).get(m)).push(o); });
  const list = [...by], keep = list.map(([m]) => [m, m.colorWrite, m.depthWrite]), out = [];
  const gl = r.getContext(), bg = g.scene.background;
  r.setRenderTarget(null); r.shadowMap.autoUpdate = false; r.autoClear = false; g.scene.background = null; r.setClearColor(0xff00ff, 1);
  // 모두의 깊이를 먼저 그린 뒤, 재질 하나씩 같은 깊이에 그려진 화소를 센다
  for (const [k] of list) k.colorWrite = false;
  r.clear(); r.render(g.scene, g.camera);
  for (const [k] of list) k.depthWrite = false;
  const count = (m) => {
    m.colorWrite = true; r.clear(true, false, false); r.render(g.scene, g.camera); m.colorWrite = false;
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    let n = 0; for (let i = 0; i < buf.length; i += 4) if (!(buf[i] > 250 && buf[i + 1] < 5 && buf[i + 2] > 250)) n++;
    return n;
  };
  const buf = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4), total = buf.length / 4;
  for (const [m, os] of list) {
    const n = count(m); if (n / total < 0.002) continue;
    const t = ['map', 'normalMap', 'roughnessMap', 'bumpMap'].filter((k) => m[k]).map((k) => `${k} ${m[k].image?.width}px ×${m[k].repeat?.x}`);
    out.push({ 이름: os.slice(0, 2).map((o) => o.name || o.parent?.name || o.geometry.type).join(','), 종류: m.type.replace('Mesh', '').replace('Material', ''), 화소: +(n / total * 100).toFixed(1), 색: m.color?.getHexString?.(), 거칠기: m.roughness, 금속: m.metalness, 그림: t.join(' '), 물체: os.length, 꼭짓점색: !!m.vertexColors, 키: (m.customProgramCacheKey?.() ?? '').slice(0, 40) });
  }
  for (const [m, c, d] of keep) m.colorWrite = c, m.depthWrite = d;
  g.scene.background = bg; r.shadowMap.autoUpdate = r.autoClear = true;
  return out.sort((a, b) => b.화소 - a.화소).slice(0, 16);
});
console.table(table);
// C2: 여러 번 찍어 낸 물체마다 이웃과의 간격, 방향, 크기
console.table(await p.evaluate(() => {
  const g = window.game, out = [];
  g.scene.traverse((o) => {
    if (!o.isInstancedMesh || o.count < 6 || !o.visible) return;
    const M = o.matrix.clone(), n = Math.min(o.count, 400), P = [], yaw = [], big = [];
    for (let i = 0; i < n; i++) { o.getMatrixAt(i, M); const e = M.elements; P.push([e[12], e[14]]); yaw.push(Math.atan2(e[8], e[10])); big.push(Math.hypot(e[4], e[5], e[6])); }
    const near = P.map((a, i) => Math.min(...P.map((b, j) => (i === j ? 1e9 : Math.hypot(a[0] - b[0], a[1] - b[1]))))), avg = (v) => v.reduce((a, b) => a + b, 0) / v.length, sd = (v) => Math.sqrt(avg(v.map((x) => (x - avg(v)) ** 2)));
    out.push({ 모양: (o.name || o.geometry.type).slice(0, 20), 개수: o.count, 간격m: +avg(near).toFixed(2), '간격 흩어짐': +(sd(near) / avg(near)).toFixed(2), '방향 흩어짐(rad)': +sd(yaw).toFixed(2), '크기 흩어짐': +(sd(big) / avg(big)).toFixed(2) });
  });
  return out.slice(0, 24);
}));
const cam = (c) => p.evaluate((c) => { window.__cam = c; }, c);
const views = { home: [[[0, 20, 0.01], [0, 0, 0]], [[6, 2, 6], [0, 0, 0]]], lobby: [[[0, 45, 0.01], [0, 0, 0]], [[0, 6, 14], [0, 0, 0]]], easy: [[[0, 75, 0.01], [0, 0, 0]], [[0, 4, 34], [0, 0.5, 20]]], hard: [[[0, 75, 0.01], [0, 0, 0]], [[0, 4, 34], [0, 0.5, 20]]] }[place] ?? [[[0, 20, 0.01], [0, 0, 0]]];
let i = 0;
for (const [at, to] of views) { await cam({ at, to, fov: 55 }); await shot(p, `${dir}/B2-${place}-${i++}.png`, [960, 540]); }
console.log('오류', [...p.errors]);
await b.close();
