// P3 그리기 호출: 물체·그림자·반사·마무리별 횟수와 삼각형, 되풀이해 그리는 모양, 화면 밖을 거르지 않는 것
// 쓰는 법: node tools/quality/draws.mjs <day|sunset|night> <장소>
import { launch, open } from './stage.mjs';
const b = await launch(), p = await open(b, { q: 'high', search: 'time=' + (process.argv[2] ?? 'day') });
const place = process.argv[3] ?? 'home';
await p.setViewportSize({ width: 320, height: 180 });
const r = await p.evaluate(async (place) => {
  const g = window.game, r = g.renderer, out = {};
  g.daytime.stop(0.24);
  if (place !== 'home') g.daytime.ahead(['easy','normal','hard'].includes(place)), g.go(place);
  while (g.daytime.load() < 1);
  if (place === 'home') { g.player.position.set(0.35, 0, 1.2); Object.assign(g.turn, { yaw: 0.2, pitch: 0.02, zoom: 1 }); }
  await window.__run(800);
  // 그리기 목록
  const draws = [], old = r.renderBufferDirect;
  r.renderBufferDirect = function (cam, sc, geo, mat, obj, group) {
    const t = r.getRenderTarget(), n = geo.index ? geo.index.count : geo.attributes.position.count, inst = obj.isInstancedMesh ? obj.count : geo.isInstancedBufferGeometry ? geo.instanceCount : 1;
    const c0 = r.info.render.calls;
    old.call(r, cam, sc, geo, mat, obj, group);
    let name = [], q = obj; while (q && q !== g.scene) { if (q.name) name.unshift(q.name); q = q.parent; }
    draws.push({ pass: mat.isMeshDepthMaterial || mat.isMeshDistanceMaterial || mat.colorWrite === false && cam.isOrthographicCamera && sc !== g.scene ? 'shadow' : cam.isOrthographicCamera && geo.attributes.position.count < 7 ? 'post' : t ? `${t.width}x${t.height}` : 'screen', obj: name.join('/') || obj.type, geo: geo.id, mat: mat.uuid.slice(0, 6), mtype: mat.type, mname: mat.name, tris: (Math.min(n, geo.drawRange.count, group?.count ?? Infinity) / 3) * inst, inst, culled: obj.frustumCulled, trans: mat.transparent });
  };
  r.info.autoReset = false; r.info.reset();
  await window.__run(50);
  out.info = { ...r.info.render, mem: { ...r.info.memory }, programs: r.info.programs.length };
  r.info.autoReset = true;
  r.renderBufferDirect = old;
  out.draws = draws;
  return out;
}, place);
const by = (k) => { const m = {}; for (const d of r.draws) { const x = m[k(d)] ??= { n: 0, tris: 0 }; x.n++; x.tris += d.tris; } return Object.entries(m).sort((a, b) => b[1].n - a[1].n); };
console.log(place, r.info, [...p.errors]);
console.log('pass', by((d) => d.pass));
console.log('같은 모양+재질', by((d) => `${d.pass}|${d.geo}|${d.mat}|${d.obj}`).filter((x) => x[1].n > 1).slice(0, 12));
console.log('같은 재질', by((d) => `${d.pass}|${d.mat}|${d.mtype}|${d.mname}`).filter((x) => x[1].n > 2).slice(0, 15));
console.log('tris', by((d) => `${d.pass}|${d.obj}|${d.mtype}|${d.mname}`).sort((a, b) => b[1].tris - a[1].tris).slice(0, 14));
console.log('안 거르는 것', by((d) => `${d.pass}|${d.obj}|${d.mtype}|cull=${d.culled}`).filter((x) => x[0].endsWith('false')));
await b.close();
