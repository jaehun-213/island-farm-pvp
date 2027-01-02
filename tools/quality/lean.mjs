// D4 몸의 기울기와 눌림: 캐릭터만 세워 출발·정지·회전·착지 때 몸통과 머리의 각도를 잰다
// 쓰는 법: 개발 서버(npx vite --port 4190)를 켜 두고 node tools/quality/lean.mjs
import { chromium } from 'playwright';
const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 200, height: 120 } })).newPage();
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CON', m.text().slice(0, 300)));
await p.goto('http://127.0.0.1:4190/?q=min&time=day');
const r = await p.evaluate(async () => {
  const THREE = await import('/@id/three');
  const { createPlayer } = await import('/src/look/character.ts');
  const sc = new THREE.Scene(), me = createPlayer(sc, {}), out = {};
  let root = me.root, head; root.traverse((o) => { if (o.isGroup && !head && Math.abs(o.position.y - 0.72) < 0.2 && o.parent !== root) head = o; });
  // 머리 대신 torso의 로컬 점(0,0.6,0)
  let torso; root.traverse((o) => { if (!torso && o.parent?.parent === root && Math.abs(o.position.y - 0.5) < 0.01 && o.isGroup) torso = o; });
  const V = new THREE.Vector3(), W = new THREE.Vector3();
  const tip = () => { root.updateMatrixWorld(true); torso.localToWorld(V.set(0, 0.6, 0)); torso.getWorldPosition(W); return [V.x - W.x, V.z - W.z, V.y - root.position.y].map((n) => +n.toFixed(3)); };
  let t = 0; const dt = 1 / 60;
  const run = (n, vx, vz, moving) => { const log = []; for (let i = 0; i < n; i++) { root.position.x += vx * dt; root.position.z += vz * dt; if (vx || vz) root.rotation.y = Math.atan2(vx, vz); me.animate(dt, t += dt, moving, false); if (i % 4 === 0) log.push(tip()); } return log; };
  run(60, 0, 0, 0); out.still = tip();
  out.start = run(30, 0, 3.75, 1).map((a) => a[1]); run(60, 0, 3.75, 1); out.steady = tip();
  out.stop = run(40, 0, 0, 0).map((a) => a[1]); run(60, 0, 0, 0);
  run(60, 0, 3.75, 1);
  // 오른쪽(+x)으로 원을 그리며 돈다
  const c = []; for (let i = 0, a = 0; i < 60; i++) { a += 3 * dt; root.position.x += Math.sin(a) * 3.75 * dt; root.position.z += Math.cos(a) * 3.75 * dt; root.rotation.y = a; me.animate(dt, t += dt, 1, false); if (i % 10 === 0) { const q = tip(), cs = Math.cos(a), sn = Math.sin(a); c.push([(q[0] * cs - q[1] * sn).toFixed(3), (q[0] * sn + q[1] * cs).toFixed(3)]); } }
  out.turnRight_side_fwd = c;
  run(90, 0, 0, 0); const hip = () => { torso.getWorldPosition(W); return +(W.y - root.position.y).toFixed(3); };
  let vy = 4.2; const l = []; do { root.position.y = Math.max(0, root.position.y + vy * dt); vy -= 11 * dt; me.animate(dt, t += dt, 0, false); } while (root.position.y > 0);
  for (let i = 0; i < 40; i++) { if (i % 3 === 0) l.push([hip(), tip()[1]]); me.animate(dt, t += dt, 0, false); } out.land = l;
  return out;
});
console.log(JSON.stringify(r)); await b.close();
