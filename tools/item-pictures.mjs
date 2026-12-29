// 창에 쓰는 물건 그림: 게임 속 작물·물고기·갑옷·도구를 투명한 바탕에 찍는다. 다른 창에서 `npx vite --port 4190`을 켜 두고
// node tools/item-pictures.mjs [이름의 앞부분]  → client/public/items/<이름>.webp
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const out = 'client/public/items', S = 144;
mkdirSync(out, { recursive: true });
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 100, height: 100 } });
p.on('pageerror', (e) => console.log(e.message));
await p.goto(`http://localhost:${process.env.PORT ?? 4190}/?q=high`);
await p.waitForFunction(() => window.game?.ready(), null, { timeout: 90000 });
const list = await p.evaluate(async ([S, root, only]) => {
  const g = window.game, r = g.renderer, V = g.camera.position.constructor;
  const [models, ch, mach, crops, fish, heroes] = await Promise.all(['/src/look/models.ts', '/src/look/character.ts', '/src/look/machines.ts', root + '/data/crops.json', root + '/data/fish.json', root + '/data/heroes.json'].map((u) => import(u)));
  r.setAnimationLoop(null);
  let lamp;
  g.scene.traverse((o) => (o.isDirectionalLight && !lamp ? (lamp = o) : 0));
  const scene = new g.scene.constructor(), cam = new (Object.getPrototypeOf(g.camera).constructor)(18, 1, 0.05, 60);
  scene.environment = g.scene.environment;
  scene.environmentIntensity = 0.95;
  for (const [x, y, z, k, c] of [[-2, 3, 3, 3.6, '#ffe6c4'], [3, 1, -2, 2.4, '#9fc4ff']]) { const l = new lamp.constructor(c, k); l.position.set(x, y, z); scene.add(l); }
  r.setRenderTarget(null); r.setPixelRatio(1); r.setSize(S * 3, S * 3, false); r.toneMapping = 4;
  const Group = g.player.constructor, box = (root) => {
    root.updateMatrixWorld(true);
    const lo = new V(9, 9, 9), hi = new V(-9, -9, -9), v = new V();
    root.traverse((o) => { const q = o.geometry?.attributes.position; if (q && o.visible) for (let i = 0; i < q.count; i++) v.fromBufferAttribute(q, i).applyMatrix4(o.matrixWorld), lo.min(v), hi.max(v); });
    return [lo, hi];
  };
  const grab = (color) => { r.setClearColor(color, 1); r.render(scene, cam); const c = Object.assign(document.createElement('canvas'), { width: S, height: S }).getContext('2d'); c.imageSmoothingQuality = 'high'; c.filter = 'saturate(1.25)'; c.drawImage(r.domElement, 0, 0, S, S); return c.getImageData(0, 0, S, S); };
  const pics = [];
  const shoot = (id, dir, fill, frame) => {
    if (!id.startsWith(only)) return; // 검은 바탕과 흰 바탕의 차이로 투명한 곳을 구한다
    const [lo, hi] = frame ?? box(scene), mid = lo.clone().add(hi).multiplyScalar(0.5);
    const q = new V(...dir).normalize(), up = new V(0, 1, 0), side = up.clone().cross(q).normalize(), top = q.clone().cross(side);
    let w = 0;
    for (const x of [lo.x, hi.x]) for (const y of [lo.y, hi.y]) for (const z of [lo.z, hi.z]) { const c = new V(x, y, z).sub(mid); w = Math.max(w, Math.abs(c.dot(side)), Math.abs(c.dot(top))); }
    cam.position.copy(mid).addScaledVector(q, w / fill / Math.tan((9 * Math.PI) / 180) + (hi.z - lo.z) / 2);
    cam.lookAt(mid);
    const a = grab('#000000'), b = grab('#ffffff'), o = document.createElement('canvas').getContext('2d');
    o.canvas.width = o.canvas.height = S;
    for (let i = 0; i < a.data.length; i += 4) {
      const t = 1 - (b.data[i] - a.data[i] + b.data[i + 1] - a.data[i + 1] + b.data[i + 2] - a.data[i + 2]) / 765;
      for (let k = 0; k < 3; k++) a.data[i + k] = t > 0.02 ? Math.min(255, a.data[i + k] / t) : 0;
      a.data[i + 3] = t * 255;
    }
    o.putImageData(a, 0, 0);
    pics.push([id, o.canvas.toDataURL('image/webp', 0.9).split(',')[1]]);
  };
  const one = (id, root, dir = [0.5, 0.45, 1], fill = 0.9, frame) => { scene.add(root); shoot(id, dir, fill, frame); scene.remove(root); };
  for (const id of Object.keys(crops.default)) { const o = models.cropPrize(id); o.rotation.z = -0.25; one(id, o); }
  const fishes = ['minnow', 'carp', 'bass', 'salmon', 'goldfish', 'shard', ...Object.values(fish.default.lands).flat().map((f) => f.id)];
  for (const id of fishes) { const o = ch.fishModel(id); if (id !== 'shard') o.rotation.set(0, 0, 0.3); one(id, o, id === 'shard' ? [0.3, 0.2, 1] : [0.25, 0.25, 1], 0.95); }
  one('tractor', mach.tractorModel().root, [1, 0.5, 1.1]);
  one('barn', mach.barnModel().root, [0.5, 0.35, 1]);
  const tower = mach.towerModel(10); beams = [];
  tower.update(1, 10, 1);
  tower.root.traverse((o) => o.geometry?.type === 'CylinderGeometry' && o.geometry.parameters.height > 20 && beams.push(o)); // 등불 빛줄기는 빼고
  beams.forEach((o) => o.removeFromParent());
  one('tower', tower.root, [0.5, 0.3, 1], 0.95);
  for (const tier of [1, 2, 3]) for (const part of ['top', 'pants']) {
    const before = [...scene.children], me = ch.createPlayer(scene, { [part]: tier });
    me.root.rotation.y = 0.45;
    if (part === 'pants') for (const o of [...scene.children]) if (!before.includes(o) && o !== me.root) scene.remove(o); // 스카프 끝만 덩그러니 나오지 않게
    for (let k = 0, t = 3; k < 80; k++) me.animate(0.02, (t += 0.02), 0, false);
    shoot(part + tier, [0, 0.12, 1], 1, part === 'top' ? [new V(-0.62, 0.62, -0.4), new V(0.62, 1.95, 0.4)] : [new V(-0.36, -0.03, -0.3), new V(0.36, 0.69, 0.3)]);
    for (const o of [...scene.children]) if (!before.includes(o)) scene.remove(o);
  }
  // 머리 모양 16가지: 머리만. 얼굴 색은 기본, 묶은 머리가 보이게 조금 옆에서
  for (const [sex, list] of heroes.default.sexes.entries()) for (const hair of list) {
    const before = [...scene.children], me = ch.createPlayer(scene, { face: { girl: sex === 1, hair, tint: 0, skin: 1, eye: 0, scarf: 0 } });
    me.root.rotation.y = [5, 6, 7, 11, 13].includes(hair) ? 0.95 : 0.5;
    for (let k = 0, t = 3; k < 80; k++) me.animate(0.02, (t += 0.02), 0, false);
    shoot(`hair${hair}`, [0, 0.08, 1], 1, [new V(-0.52, 0.93, -0.4), new V(0.52, 1.97, 0.4)]);
    for (const o of [...scene.children]) if (!before.includes(o)) scene.remove(o);
  }
  return pics;
}, [S, `/@fs${process.cwd()}`, process.argv[2] ?? '']).catch((e) => (console.log(e.message), []));
for (const [id, webp] of list) writeFileSync(`${out}/${id}.webp`, Buffer.from(webp, 'base64'));
console.log(list.length);
await b.close();
