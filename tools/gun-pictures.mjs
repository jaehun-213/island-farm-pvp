// 대장간 무기 그림: 게임 속 총과 칼을 옆에서 찍는다. 다른 창에서 `npx vite client --port 4190`을 켜 두고
// node tools/gun-pictures.mjs  → client/public/guns/<무기><등급>.webp
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const out = 'client/public/guns', W = 320, H = 128;
mkdirSync(out, { recursive: true });
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 200, height: 100 } });
p.on('pageerror', (e) => console.log(e.message));
await p.goto('http://localhost:4190/?q=high');
await p.waitForFunction(() => window.game?.ready(), null, { timeout: 90000 });
const list = await p.evaluate(async ([W, H]) => {
  const g = window.game, { gunModel } = await import('/src/look/guns.ts'), r = g.renderer, V = g.camera.position.constructor;
  r.setAnimationLoop(null);
  let lamp;
  g.scene.traverse((o) => (o.isDirectionalLight && !lamp ? (lamp = o) : 0));
  const scene = new g.scene.constructor(), cam = new (Object.getPrototypeOf(g.camera).constructor)(20, W / H, 0.05, 20);
  scene.environment = g.scene.environment;
  scene.environmentIntensity = 1.5;
  for (const [x, y, z, k, c] of [[2, 3, 1.2, 4, '#ffe2bd'], [1.5, 0.4, -3, 2.2, '#9fc4ff']]) {
    const l = new lamp.constructor(c, k);
    l.position.set(x, y, z);
    scene.add(l);
  }
  const small = Object.assign(document.createElement('canvas'), { width: W, height: H }), out = [];
  r.setRenderTarget(null);
  r.setPixelRatio(1);
  r.setSize(W * 3, H * 3, false);
  r.toneMapping = 4;
  for (const kind of ['rifle', 'smg', 'shotgun', 'sniper', 'pistol', 'knife']) for (const tier of [1, 2, 3]) {
    const { root } = gunModel(kind, tier);
    scene.add(root);
    root.updateMatrixWorld(true);
    const [lo, hi] = [new V(9, 9, 9), new V(-9, -9, -9)], v = new V();
    root.traverse((o) => { const q = o.geometry?.attributes.position; if (q) for (let i = 0; i < q.count; i++) v.fromBufferAttribute(q, i).applyMatrix4(o.matrixWorld), lo.min(v), hi.max(v); });
    const mid = lo.clone().add(hi).multiplyScalar(0.5), size = hi.clone().sub(lo), t = Math.tan((10 * Math.PI) / 180), d = Math.max(size.z / 2 / 0.92 / t / (W / H), size.y / 2 / 0.86 / t) + 0.05;
    cam.position.copy(mid).add(new V(d * 0.97, d * 0.13, d * 0.2));
    cam.lookAt(mid);
    // 검은 바탕과 흰 바탕의 차이로 투명한 곳을 구한다
    const c = small.getContext('2d', { willReadFrequently: true });
    c.imageSmoothingQuality = 'high';
    const [a, b] = ['#000000', '#ffffff'].map((color) => { r.setClearColor(color, 1); r.render(scene, cam); c.drawImage(r.domElement, 0, 0, W, H); return c.getImageData(0, 0, W, H); });
    for (let i = 0; i < a.data.length; i += 4) {
      const t = 1 - (b.data[i] - a.data[i] + b.data[i + 1] - a.data[i + 1] + b.data[i + 2] - a.data[i + 2]) / 765;
      for (let k = 0; k < 3; k++) a.data[i + k] = t > 0.02 ? Math.min(255, a.data[i + k] / t) : 0;
      a.data[i + 3] = t * 255;
    }
    c.putImageData(a, 0, 0);
    out.push([kind + tier, small.toDataURL('image/webp', 0.86).split(',')[1]]);
    scene.remove(root);
  }
  return out;
}, [W, H]);
for (const [id, webp] of list) writeFileSync(`${out}/${id}.webp`, Buffer.from(webp, 'base64'));
await b.close();
