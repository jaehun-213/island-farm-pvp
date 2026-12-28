// 항해일지 삽화용 장면을 게임 안에서 꾸며 찍는다. 다른 창에서 `npx vite --port 4190`을 켜 두고
// node tools/story-pictures/stage.mjs <저장할 폴더> [이름…]  → 다음은 paint.py
import { chromium } from 'playwright';
import { scenes } from './scenes.mjs';
const [out, ...names] = process.argv.slice(2);
const b = await chromium.launch();
for (const id of names.length ? names : Object.keys(scenes)) {
  const s = scenes[id], c = await b.newContext({ viewport: { width: 80, height: 60 } }), p = await c.newPage();
  p.on('pageerror', (e) => console.log(id, e.message));
  await p.addInitScript((s) => { localStorage.setItem('island-story', 'off'); localStorage.setItem('island-title', 'off'); localStorage.setItem('island-options', '{"duelFirst":false}'); const now = Date.now();
    const L = { home: 'wheat', desert: 'melon', volcano: 'pepper', polar: 'iceflower', storm: 'grape' }, f = s.farm ?? {};
    const t = (l) => Array.from({ length: f.n ?? 9 }, () => f.empty ? null : { crop: f.crop ?? L[l], plantedAt: now - (f.age ?? 1e8) });
    const F = (l) => ({ land: 0, tiles: t(l), readyAt: f.wild ? null : now - 1e6 });
    localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: { tower: f.tower ?? 0, money: 1e5, rod: 0, land: 0, seeds: {}, inventory: {}, tiles: t('home'), fields: { desert: F('desert'), volcano: F('volcano'), polar: { ...F('polar'), land: f.tower ? 3 : 0 }, storm: F('storm') }, bank: 0, items: [], equip: {} } })); }, s);
  await p.goto('http://localhost:4190/?q=high'); await p.waitForFunction(() => window.game?.ready(), null, { timeout: 90000 });
  await p.addStyleTag({ content: 'body>*:not(canvas){display:none!important}' });
  if (s.at !== 'home') await p.evaluate((l) => window.game.go(l), s.at);
  await p.evaluate(async (s) => {
    const g = window.game, ch = await import('/src/look/character.ts'), V = g.camera.position.constructor;
    g.player.visible = false; { const k = g.scene.children.indexOf(g.player); for (const o of g.scene.children.slice(k + 1, k + 4)) if (o.isMesh && !o.frustumCulled) o.visible = false; }
    const me = s.me ?? s.look; g.player.position.set(me[0], 0, me[2] ?? me[1]);
    for (const a of s.actors) {
      const o = ch.createPlayer(g.scene, a.opts ?? {}); o.root.position.set(...a.p); o.root.rotation.y = a.r ?? 0;
      if (a.act) o.play(a.act, a.fish ? g.fishModel(a.fish) : undefined);
      let t = 3; for (let k = a.t ?? 1; k > 0; k -= 0.02) o.animate(0.02, t += 0.02, a.walk ?? 0, !!a.cast, false, a.opts?.arms && !a.act ? { slot: 0, ads: 0, reload: -1, swing: -1, swap: 0, shot: 9, pitch: 0 } : undefined);
    }
    const look = Object.getPrototypeOf(Object.getPrototypeOf(g.camera)).lookAt;
    g.camera.lookAt = function () { this.fov = s.fov ?? 40; this.updateProjectionMatrix(); this.position.set(...s.cam); look.call(this, new V(...s.look)); };
  }, s);
  await p.setViewportSize({ width: 640, height: 480 }); await p.evaluate((n) => new Promise((r) => { const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); }), s.wait ?? 14);
  await p.evaluate(() => window.game.renderer.setAnimationLoop(null));
  await p.screenshot({ path: `${out}/${id}.png`, timeout: 60000 }); await c.close();
}
await b.close();
