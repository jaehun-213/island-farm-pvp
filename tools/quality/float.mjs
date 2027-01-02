// C1 떠 있는 물체 `node tools/quality/float.mjs home lobby hard`: 모든 지상 물체를 이어진 덩어리로 나누고 밑면과 땅의 거리를 잰다
import { launch, open } from './stage.mjs';
import { readFileSync } from 'fs';
const b = await launch(), p = await open(b, { q: process.env.Q ?? 'high', search: 'time=day' });
await p.route('**/__three/*', (r) => r.fulfill({ contentType: 'text/javascript', body: readFileSync('node_modules/three/build/' + r.request().url().split('/').pop().split('?')[0]) }));
for (const place of process.argv.slice(2)) {
  const r = await p.evaluate(async (place) => {
    const T = await import('/__three/three.module.js'), g = window.game;
    if (place !== g.place()) g.daytime.ahead(['easy','normal','hard'].includes(place)), g.go(place);
    while (g.daytime.load() < 1);
    await window.__run(400);
    g.scene.updateMatrixWorld(true);
    const grounds = [], list = [];
    g.scene.traverse((o) => { if (o.isMesh && String(o.material.onBeforeCompile).includes('uLandSize')) grounds.push(o); });
    const wild = []; g.scene.traverse((o) => { if (o.isMesh && !grounds.includes(o) && o.geometry.index && o.material.type === 'MeshStandardMaterial' && !o.material.transparent && !o.isInstancedMesh && !o.isSkinnedMesh) { o.geometry.computeBoundingBox(); const z = o.geometry.boundingBox.getSize(new T.Vector3()); if (z.x > 60 && z.z > 30) wild.push(o); } });
    grounds.push(...wild);
    const shown = (o) => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };
    g.scene.traverse((o) => {
      if (!o.isMesh || grounds.includes(o) || !shown(o) || o.isSprite || o.material.transparent || o.material.type !== 'MeshStandardMaterial') return;
      if (o.isSkinnedMesh) return; let q = o; while (q) { if (q === g.player || q === g.camera) return; q = q.parent; }
      const inst = o.isInstancedMesh ? o.count : 1;
      if (inst > 400) return list.push({ grass: inst });
      list.push(o);
    });
    // 땅 높이 격자
    const ray = 0, dn = new T.Vector3(0, -1, 0);
    const cell = 1, grid = new Map(), v = [0, 1, 2].map(() => new T.Vector3());
    for (const t of grounds) { const tp = t.geometry.attributes.position, ti = t.geometry.index; if (!ti) continue;
      for (let i = 0; i < ti.count; i += 3) {
      const w = [0, 1, 2].map((k) => new T.Vector3().fromBufferAttribute(tp, ti.getX(i + k)).applyMatrix4(t.matrixWorld)), xs = w.map((q) => q.x), zs = w.map((q) => q.z);
      if (Math.min(...xs) > 70 || Math.max(...xs) < -70 || Math.min(...zs) > 70 || Math.max(...zs) < -70) continue;
      const x0 = Math.floor(Math.min(...xs)), x1 = Math.floor(Math.max(...xs)), z0 = Math.floor(Math.min(...zs)), z1 = Math.floor(Math.max(...zs));
      for (let x = x0; x <= x1 && x1 - x0 < 40; x++) for (let z = z0; z <= z1; z++) { const k = x + ',' + z; (grid.get(k) ?? grid.set(k, []).get(k)).push(w); }
    } }
    const a = new T.Vector3(), c = new T.Vector3(), d = new T.Vector3(), hit = new T.Vector3(), R = new T.Ray(new T.Vector3(), dn);
    const ground = (x, z) => {
      let best = -1e9; R.origin.set(x, 100, z);
      for (const w of grid.get(Math.floor(x) + ',' + Math.floor(z)) ?? []) if (R.intersectTriangle(w[0], w[1], w[2], false, hit)) best = Math.max(best, hit.y);
      return best;
    };
    const boxes = [], m = new T.Matrix4(), mi = new T.Matrix4(), p3 = new T.Vector3();
    for (const o of list) {
      if (o.grass) continue;
      const pos = o.geometry.attributes.position, idx = o.geometry.index, n = pos.count, up = new Int32Array(n);
      for (let i = 0; i < n; i++) up[i] = i;
      const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
      const key = new Map();
      for (let i = 0; i < n; i++) { const k = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`; const j = key.get(k); j === undefined ? key.set(k, i) : (up[find(i)] = find(j)); }
      const N = idx ? idx.count : n, at = (i) => idx ? idx.getX(i) : i;
      for (let i = 0; i < N; i += 3) { const r0 = find(at(i)); up[find(at(i + 1))] = r0; up[find(at(i + 2))] = r0; }
      for (let q = 0; q < (o.isInstancedMesh ? o.count : 1); q++) {
        m.copy(o.matrixWorld); if (o.isInstancedMesh) o.getMatrixAt(q, mi), m.multiply(mi);
        const parts = new Map();
        for (let i = 0; i < n; i++) {
          o.isSkinnedMesh ? p3.fromBufferAttribute(pos, i) && o.applyBoneTransform(i, p3) : p3.fromBufferAttribute(pos, i);
          p3.applyMatrix4(m);
          const f = find(i); let B = parts.get(f);
          if (!B) parts.set(f, B = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9, low: [], id: o.id, inst: o.isInstancedMesh, moving: o.name === 'moving' });
          if (p3.y < B.y0) B.y0 = p3.y, B.at = [p3.x, p3.z];
          B.x0 = Math.min(B.x0, p3.x); B.x1 = Math.max(B.x1, p3.x); B.y1 = Math.max(B.y1, p3.y); B.z0 = Math.min(B.z0, p3.z); B.z1 = Math.max(B.z1, p3.z);
        }
        boxes.push(...parts.values());
      }
    }
    // 상자가 겹치는(2cm) 덩어리를 한 물체로 묶는다
    const e = 0.02, up = boxes.map((_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    boxes.sort((a, b) => a.x0 - b.x0);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length && boxes[j].x0 <= boxes[i].x1 + e; j++) {
      const A = boxes[i], B = boxes[j];
      if (A.z0 <= B.z1 + e && B.z0 <= A.z1 + e && A.y0 <= B.y1 + e && B.y0 <= A.y1 + e) up[find(j)] = find(i);
    }
    const sets = new Map();
    boxes.forEach((B, i) => { const f = find(i); (sets.get(f) ?? sets.set(f, []).get(f)).push(B); });
    const out = [];
    for (const s of sets.values()) {
      let gap = 1e9, worst;
      for (const B of s) { const h = ground(...B.at), d = B.y0 - h; if (d < gap) gap = d, worst = B; }
      const q = s.reduce((a, B) => ({ x0: Math.min(a.x0, B.x0), x1: Math.max(a.x1, B.x1), y0: Math.min(a.y0, B.y0), y1: Math.max(a.y1, B.y1), z0: Math.min(a.z0, B.z0), z1: Math.max(a.z1, B.z1) }));
      out.push({ gap: +gap.toFixed(3), at: [+((q.x0 + q.x1) / 2).toFixed(1), +q.y0.toFixed(2), +((q.z0 + q.z1) / 2).toFixed(1)], size: [q.x1 - q.x0, q.y1 - q.y0, q.z1 - q.z0].map((v) => +v.toFixed(2)), n: s.length, ground: +ground(...worst.at).toFixed(2), ids: [...new Set(s.map((B) => B.id))].slice(0, 5), moving: s.some((B) => B.moving) });
    }
    const near = out.filter((o) => o.gap < 1e6); const off = out.filter((o) => o.gap >= 1e6 && o.size[0] + o.size[1] > 0.02 && o.at[1] > -0.35 && Math.hypot(o.at[0], o.at[2]) < 60);
    return { grounds: grounds.length, off, objects: near.length, parts: boxes.length, float: near.filter((o) => o.gap > 0.02).sort((a, b) => b.gap - a.gap), ok: out.filter((o) => o.gap <= 0.02).length, deep: out.filter((o) => o.gap < -0.5).length };
  }, place);
  console.log('==', place, '땅', r.grounds, r.objects, '부품', r.parts, '닿음', r.ok, '뜸', r.float.length);
  for (const f of r.float.slice(0, 26)) console.log(` +${f.gap} 자리(${f.at}) 크기(${f.size}) n${f.n}${f.moving ? ' 움직임' : ''}`);
  console.log(' 땅 밖(물 위)에서 밑면이 수면보다 높은 것', r.off.length, r.off.slice(0, 6).map((f) => `(${f.at})[${f.size}]`).join(' '));
}
console.log('오류', [...p.errors]);
await b.close();
