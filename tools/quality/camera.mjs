// C4 카메라: 벽·건물 옆 여러 자리에서 주인공이 가려지는지, 뛰기·뒤집기·급회전·점프 때 카메라가 튀는지 잰다
// 쓰는 법: PORT=4190 node tools/quality/camera.mjs <장소>
import { launch, open } from './stage.mjs';
const [place] = process.argv.slice(2), b = await launch(), p = await open(b, { q: 'min', search: 'time=day', options: { duelFirst: false } });
await p.evaluate(async (place) => {
  const g = window.game, F = 1000 / 60;
  window.__key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true }));
  g.daytime.ahead(['easy', 'normal', 'hard'].includes(place)); g.go(place); while (g.daytime.load() < 1); await window.__run(600, F);
  if (g.fight.me) g.fight.me.shield = 1e6;
  window.__Ray = (await import('/@id/three')).Raycaster; // 개발 서버(npx vite --port 4190)에서만 된다: PORT=4190
}, place).catch((e) => console.log(e.message));
// 가려짐: 카메라에서 머리·가슴·발로 그은 선이 불투명한 물체에 막히는지. 물체의 상자가 아니라 진짜 면으로 본다
const hidden = await p.evaluate(async () => {
  const g = window.game, F = 1000 / 60, V = g.camera.position.constructor, me = g.player, arena = ['easy', 'normal', 'hard'].includes(g.place());
  const meshes = () => { const list = []; g.scene.traverse((o) => { let q = o, mine = false; while (q) { if (q === me) mine = true; q = q.parent; } if (o.isMesh && !o.isSkinnedMesh && o.visible && !mine && !o.material.transparent && o.geometry.attributes.position && !o.isSprite) list.push(o); }); return list; };
  const R = new (window.__Ray)();
  const at = []; const L = arena ? 34 : g.place() === 'lobby' ? 16 : 4.3;
  let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const res = { 본자리: 0, 가려짐: 0, 목록: [] };
  for (let i = 0; i < 60; i++) {
    g.player.position.set((rnd() * 2 - 1) * L, 0, (rnd() * 2 - 1) * L); g.turn.yaw = rnd() * 6.28; g.turn.pitch = 0.05 + rnd() * 0.35;
    await window.__run(700, F * 2);
    const list = meshes(), P = g.player.position; let bad = 0; const who = new Set();
    for (const h of [1.45, 0.9, 0.35]) {
      const to = new V(P.x, P.y + h, P.z), d = to.clone().sub(g.camera.position), far = d.length() - 0.35;
      R.set(g.camera.position, d.normalize()); R.far = far; R.near = 0.05;
      const hit = R.intersectObjects(list, false).find((x) => !x.object.name.match(/sky|sea/) );
      if (hit) { bad++; let q = hit.object; while (q.parent && q.parent !== g.scene && !q.name) q = q.parent; who.add((q.name || q.type) + ':' + (hit.object.geometry.type)); }
    }
    res.본자리++;
    if (bad >= 2) { res.가려짐++; res.목록.push([P.x.toFixed(1), P.z.toFixed(1), g.turn.yaw.toFixed(2), g.turn.pitch.toFixed(2), bad, ...who]); }
  }
  return res;
}).catch((e) => e.message);
console.log(place, JSON.stringify(hidden));
// 튐: 한 장면 사이 카메라가 움직인 거리가 앞뒤 장면의 평균보다 얼마나 큰지
const jumps = await p.evaluate(async () => {
  const g = window.game, F = 1000 / 60, out = {}, arena = ['easy', 'normal', 'hard'].includes(g.place()), k = window.__key;
  const rec = async (name, script) => {
    g.player.position.set(arena ? -30 : 0, 0, arena ? 30 : 6); g.turn.yaw = 0; g.turn.pitch = 0.15; await window.__run(900, F);
    const c = []; const each = () => c.push([...g.camera.position.toArray(), g.player.position.x, g.player.position.y, g.player.position.z]);
    for (const [f, ms] of script) { f(); await window.__run(ms, F, each); }
    const v = c.slice(1).map((q, i) => Math.hypot(...[0, 1, 2].map((j) => q[j] - c[i][j]))), a = v.slice(1).map((x, i) => Math.abs(x - v[i]));
    out[name] = { '가장 빠름 m/장면': +Math.max(...v).toFixed(3), '장면 사이 변화 m': +Math.max(...a).toFixed(3) };
  };
  await rec('달리기 출발·정지', [[() => { k('KeyW', 1); k('ShiftLeft', 1); }, 900], [() => { k('KeyW', 0); k('ShiftLeft', 0); }, 500]]);
  await rec('뒤집기', [[() => k('KeyD', 1), 500], [() => { k('KeyD', 0); k('KeyA', 1); }, 500], [() => k('KeyA', 0), 300]]);
  await rec('점프·착지', [[() => { k('Space', 1); k('Space', 0); }, 1200]]);
  if (arena) await rec('구르기', [[() => { k('KeyW', 1); k('KeyC', 1); k('KeyC', 0); }, 900], [() => k('KeyW', 0), 200]]);
  let spin = 0; await rec('급회전(0.25초에 반 바퀴)', Array.from({ length: 15 }, () => [() => { g.turn.yaw += Math.PI / 15; }, F]).concat([[() => {}, 300]]));
  return out;
}).catch((e) => e.message);
console.log(place, JSON.stringify(jumps));
console.log('오류', [...p.errors]);
await b.close();
