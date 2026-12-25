// 스킨샵 그림: 스킨마다 어울리는 섬에 세워 찍는다. 다른 창에서 `npx vite --port 4190`을 켜 두고
// node tools/skin-pictures.mjs [이름…]  → client/public/skins/<이름>.webp
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const places = { none: 'home', farmer: 'home', angler: 'home', pirate: 'home', nomad: 'desert', miner: 'volcano', polar: 'polar' };
const names = process.argv.slice(2), out = 'client/public/skins';
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
for (const id of names.length ? names : Object.keys(places)) {
  const p = await b.newPage({ viewport: { width: 100, height: 120 } });
  p.on('pageerror', (e) => console.log(id, e.message));
  await p.addInitScript(() => { localStorage.setItem('island-story', 'off'); const now = Date.now(), tiles = Array.from({ length: 9 }, () => null), f = { land: 0, tiles, readyAt: now - 1e6 };
    localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: { money: 1, rod: 0, land: 0, seeds: {}, inventory: {}, tiles, fields: { desert: f, volcano: f, polar: f } } })); });
  await p.goto('http://localhost:4190/?q=high');
  await p.waitForFunction(() => window.game?.ready(), null, { timeout: 90000 });
  await p.addStyleTag({ content: 'body>*:not(canvas){display:none!important}' });
  await p.evaluate((at) => at !== 'home' && window.game.go(at), places[id]);
  await p.evaluate(async (id) => {
    const g = window.game, [ch, sk] = [await import('/src/look/character.ts'), await import('/src/look/skins.ts')], V = g.camera.position.constructor;
    const k = g.scene.children.indexOf(g.player); // 주인공과 스카프를 숨긴다
    g.player.visible = false;
    for (const o of g.scene.children.slice(k + 1, k + 4)) if (o.isMesh && !o.frustumCulled) o.visible = false;
    g.player.position.set(0, 0, 0);
    const o = ch.createPlayer(g.scene, { outfit: sk.outfits[id] });
    o.root.position.set(0, 0, 0.6);
    o.root.rotation.y = -0.5;
    for (let k = 0, t = 3; k < 100; k++) o.animate(0.02, t += 0.02, 0, false);
    const look = Object.getPrototypeOf(Object.getPrototypeOf(g.camera)).lookAt;
    g.camera.lookAt = function () { this.fov = 25; this.updateProjectionMatrix(); this.position.set(-0.15, 1.35, 5.1); look.call(this, new V(0, 0.98, 0.6)); };
  }, id);
  await p.setViewportSize({ width: 480, height: 576 });
  await p.evaluate((n) => new Promise((r) => { const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); }), 14);
  await p.evaluate(() => window.game.renderer.setAnimationLoop(null));
  const png = (await p.screenshot({ timeout: 60000 })).toString('base64');
  const webp = await p.evaluate(async (png) => {
    const img = Object.assign(new Image(), { src: `data:image/png;base64,${png}` });
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: 240, height: 288 }), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, 240, 288);
    return c.toDataURL('image/webp', 0.85).split(',')[1];
  }, png);
  writeFileSync(`${out}/${id}.webp`, Buffer.from(webp, 'base64'));
  await p.close();
}
await b.close();
