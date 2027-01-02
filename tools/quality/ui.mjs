// 글자 검사(F1): 모든 창과 화면 글자를 크기마다 찍고, 잘림·겹침·글자 자리를 적는다. 대비는 contrast.py가 잰다
// 다른 창에서 `npx vite --port 4190`을 켜 두고: node tools/quality/ui.mjs <폴더> <이름:폭x높이[:touch]>…
import { launch } from './stage.mjs';
import { writeFileSync } from 'fs';
const [out, ...sizes] = process.argv.slice(2), b = await launch();
const gear = (id, kind, tier, slots = []) => ({ id, kind, tier, slots: [...slots, null, null, null].slice(0, 3) });
const face = { girl: false, hair: 0, tint: 0, skin: 1, eye: 0, scarf: 0 };
const farm = (now) => ({
  money: 123456789, rod: 3, land: 3, bank: 7654321, seeds: { wheat: 9, carrot: 12, pumpkin: 3 }, settled: true, tower: 4, tractor: true, harvester: now - 1e6, barn: { wheat: 312, carrot: 41, iceflower: 9, minnow: 4 }, barnUps: 1,
  inventory: { wheat: 130, carrot: 24, pumpkin: 41, melon: 33, pepper: 12, iceflower: 31, goldfish: 2, shard: 37 },
  tiles: Array.from({ length: 33 }, (_, i) => ({ crop: ['wheat', 'pumpkin', 'carrot'][i % 3], plantedAt: now - (i % 2 ? 1e8 : 3e4) })),
  fields: Object.fromEntries(['desert', 'volcano', 'polar', 'storm'].map((l) => [l, { land: 3, tiles: Array.from({ length: 33 }, () => null), readyAt: now - 1e6 }])),
  items: [gear('i1', 'rifle', 3, ['power:3', 'mag:2']), gear('i2', 'pistol', 2), gear('i3', 'top', 3), gear('i4', 'pants', 1), gear('i5', 'sniper', 1), gear('i6', 'sniper', 1), gear('i7', 'knife', 2), gear('i8', 'shotgun', 2)], equip: { main: 'i1', sub: 'i2', top: 'i3', pants: 'i4' },
  storage: { items: [gear('i9', 'smg', 2)], goods: { shard: 12, wheat: 30 } }, caught: { minnow: 31, goldfish: 2 }, skins: ['farmer', 'pirate'], skin: 'pirate', story: { seen: ['wake', 'reap'], deeds: ['reap'] },
  heroes: [{ name: '노을항해사하나둘', face, equip: {}, skin: null, skills: [] }, { name: '둘째', face: { ...face, girl: true, hair: 5 }, equip: {}, skin: null }], hero: 0,
});
for (const spec of sizes) {
  const [name, wh, touch] = spec.split(':'), [width, height] = wh.split('x').map(Number);
  const p = await (await b.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch, userAgent: touch ? 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36' : undefined })).newPage();
  p.on('pageerror', (e) => console.log(name, '오류', e.message));
  await p.route('**/src/main.ts*', async (r) => {
    const res = await r.fetch();
    await r.fulfill({ response: res, body: (await res.text()).replace(/\/\/# sourceMappingURL[^]*$/, '') + `
;window.__ui = { open: openShop, bench: (v) => { bench = v; chosen = 'i1'; openShop(true, 'smith'); }, charm: () => { openCharm(farm.items[0], 1); openShop(true, 'enchant'); }, draft: () => { openShop(true, 'hero'); startDraft(0); renderShop(); }, page: showPage, hit: () => { mineFeed(); } };` });
  });
  await p.addInitScript(([f]) => { localStorage.setItem('island-title', 'off'); localStorage.setItem('island-story', 'off'); if (!localStorage.getItem('island-farm')) localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: f })); const raf = requestAnimationFrame.bind(window); window.__go = true; window.requestAnimationFrame = (f) => raf(function go(t) { window.__go ? f(t) : raf(go); }); }, [farm(Date.now())]);
  await p.goto('http://127.0.0.1:4190/?q=min&time=' + (process.env.T ?? 'day'));
  await p.waitForFunction(() => window.game?.ready() && window.__ui, null, { timeout: 110000, polling: 250 });
  await p.addStyleTag({ content: '*{animation-duration:.001s!important}' }); // 창이 떠오르는 동안 찍으면 뒤가 비쳐 대비가 틀리게 나온다
  const run = (n) => p.evaluate((n) => new Promise((done) => { window.__go = true; let k = n; const f = () => (k-- > 0 ? requestAnimationFrame(f) : (window.__go = false, setTimeout(done, 20))); f(); }), n);
  const snap = async (id) => {
    const texts = await p.evaluate(() => {
      const list = [], W = innerWidth, H = innerHeight, walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const skip = (e) => { for (let q = e; q && q !== document.body; q = q.parentElement) { const s = getComputedStyle(q); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.15) return true; } return false; };
      while (walk.nextNode()) {
        const n = walk.currentNode, e = n.parentElement, text = n.textContent.trim();
        if (!text || ['SCRIPT', 'STYLE'].includes(e.tagName) || skip(e)) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        const q = r.getBoundingClientRect(); if (q.width < 1 || q.height < 1) continue;
        // 가리는 부모: 스크롤되지 않는데 글자가 밖으로 나가면 잘린 것이다
        let cut = '', out = false, box = { l: 0, t: 0, r: W, b: H };
        for (let a = e; a && a !== document.documentElement; a = a.parentElement) {
          const s = getComputedStyle(a), c = a.getBoundingClientRect();
          for (const [ax, lo, hi, cl, ch] of [['X', q.left, q.right, c.left, c.right], ['Y', q.top, q.bottom, c.top, c.bottom]]) {
            const o = s['overflow' + ax];
            if (o === 'visible') continue;
            if (/auto|scroll/.test(o)) { if (hi <= cl + 1 || lo >= ch - 1) out = true; else if (lo < cl - 1 || hi > ch + 1) out ||= 'half'; }
            else if (lo < cl - 1.5 || hi > ch + 1.5) cut = `${a.id || a.className || a.tagName} ${ax} ${Math.round(Math.max(cl - lo, hi - ch))}px`;
          }
        }
        if (out === true) continue;
        if (!out && (q.left < -1 || q.top < -1 || q.right > W + 1 || q.bottom > H + 1) && !e.closest('#rotate')) cut ||= `화면 밖 (${[q.left, q.top, q.right, q.bottom].map(Math.round)})`;
        let alpha = 1; for (let q = e; q && q !== document.documentElement; q = q.parentElement) alpha *= +getComputedStyle(q).opacity;
        const s = getComputedStyle(e), at = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
        const under = getComputedStyle(e).pointerEvents !== 'none' && at && !e.contains(at) && !at.contains(e) ? `${at.id || at.className || at.tagName}` : '';
        if (out) cut = ''; // 스크롤하면 보인다
        list.push({ text: text.slice(0, 40), x: q.left, y: q.top, w: q.width, h: q.height, size: parseFloat(s.fontSize), ink: s.color, alpha, bold: +s.fontWeight >= 700, cut, half: out === 'half', under, off: !!e.closest(':disabled, .off, [aria-disabled=true]'), where: e.closest('[id]')?.id ?? '', cls: e.className || e.tagName });
      }
      return list;
    });
    await p.screenshot({ path: `${out}/${name}-${id}.png` });
    const st = await p.addStyleTag({ content: '*,*::before,*::after{-webkit-text-fill-color:transparent!important;transition:none!important}' });
    await p.screenshot({ path: `${out}/${name}-${id}.bg.png` });
    await st.evaluate((e) => e.remove());
    writeFileSync(`${out}/${name}-${id}.json`, JSON.stringify(texts));
  };
  const scenes = {
    home: async () => { await p.evaluate(() => { const g = window.game; g.player.position.set(0, 0, 0); }); await run(4); },
    lobby: async () => { await p.evaluate(() => window.game.go('lobby')); await run(5); },
    hard: async () => { await p.evaluate(() => { window.game.go('hard'); }); await run(6); },
    dead: async () => { await p.evaluate(() => { const g = window.game, m = g.fight.me, b = g.fight.bots()[0]; m.shield = 0; m.hp = 1; window.__kill = true; Object.assign(b.f ?? b, { x: m.x + 1, z: m.z - 2 }); }); await run(12); },
    shop: () => p.evaluate(() => window.__ui.open(true, 'shop')), barn: () => p.evaluate(() => window.__ui.open(true, 'barn')), smith: () => p.evaluate(() => window.__ui.bench('buy')), gear: () => p.evaluate(() => window.__ui.bench('mine')),
    enchant: () => p.evaluate(() => window.__ui.charm()), bank: () => p.evaluate(() => window.__ui.open(true, 'bank')), lands: () => p.evaluate(() => window.__ui.open(true, 'lands')), tower: () => p.evaluate(() => window.__ui.open(true, 'tower')),
    page: () => p.evaluate(() => window.__ui.page('wake')), log: () => p.evaluate(() => window.__ui.open(true, 'log')), dex: () => p.evaluate(() => window.__ui.open(true, 'dex')), set: () => p.evaluate(() => window.__ui.open(true, 'set')),
    bag: () => p.evaluate(() => window.__ui.open(true, 'bag')), hero: () => p.evaluate(() => window.__ui.open(true, 'hero')), draft: () => p.evaluate(() => window.__ui.draft()), skill: () => p.evaluate(() => window.__ui.open(true, 'skill')), skin: () => p.evaluate(() => window.__ui.open(true, 'skin')),
  };
  const wins = ['shop', 'barn', 'smith', 'gear', 'enchant', 'bank', 'lands', 'tower', 'page', 'log', 'dex', 'set', 'bag', 'hero', 'draft', 'skill', 'skin'];
  for (const id of ['home', ...wins]) { if (process.env.ONLY && !process.env.ONLY.split(',').includes(id)) continue; await scenes[id](); if (id === 'home') ; else await p.waitForTimeout(120); await snap(id); }
  await p.evaluate(() => window.__ui.open(false));
  for (const id of ['lobby', 'hard']) { if (process.env.ONLY && !process.env.ONLY.split(',').includes(id)) continue; await scenes[id](); await snap(id); }
  console.log(name, '찍음');
  await p.context().close();
}
await b.close();
