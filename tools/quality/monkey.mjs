// 아무렇게나 누르는 손: 핸드폰의 조이스틱·단추·시점 끌기·창을 마구 누르며, 장면마다 어긋난 곳이 없는지 본다
// (다리가 몸 밑에 있는지, 몸이 꺼지지 않는지, 손을 떼면 멈추는지, 카메라와 화면이 멀쩡한지, 오류가 없는지)
// 쓰는 법: PORT=4199 node tools/quality/monkey.mjs <장소,장소> [장면 간격(1000분의 1초)] [게임 시간(초)] [씨앗]
import { launch, open } from './stage.mjs';
const [list = 'home', dt = 33, seconds = 50, seed = 1] = process.argv.slice(2), b = await launch();
const gear = [['x1', 'rifle', 3], ['x2', 'pistol', 2], ['x3', 'top', 3], ['x4', 'sniper', 1]].map(([id, kind, tier]) => ({ id, kind, tier, slots: [null, null, null] }));
for (const place of list.split(',')) {
  const p = await open(b, { q: 'min', search: 'time=day', touch: true, farm: { money: 1e6, items: gear, equip: { main: 'x1', side: 'x2', top: 'x3' } } });
  await p.evaluate(() => document.body.classList.remove('bare'));
  await p.setViewportSize({ width: 663, height: 390 });
  const out = await p.evaluate(async ([place, dt, seconds, seed]) => {
    const g = window.game, V = g.player.position.constructor, bad = {}, $ = (s) => document.querySelector(s), canvas = $('canvas'), shop = $('#shop');
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), pick = (a) => a[Math.floor(rnd() * a.length)];
    Element.prototype.setPointerCapture = () => {}; Element.prototype.hasPointerCapture = () => true;
    if (place !== 'home') { g.daytime.ahead(['easy', 'normal', 'hard'].includes(place)); g.go(place); while (g.daytime.load() < 1); }
    const say = (what, more) => { (bad[what] ??= { 번: 0, 처음: more }).번++; };
    const held = new Map(); let finger = 1, log = [];
    const send = (el, type, id, x, y) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: x, clientY: y }));
    const shown = (el) => el.getClientRects().length > 0;
    const down = (name, el, x, y) => { if (held.has(name) || !shown(el)) return; const r = el.getBoundingClientRect(), id = ++finger; x ??= r.x + r.width / 2; y ??= r.y + r.height / 2; held.set(name, { el, id, x, y }); send(el, 'pointerdown', id, x, y); log.push(name); };
    const move = (name, x, y) => { const h = held.get(name); if (h && shown(h.el)) send(h.el, 'pointermove', h.id, (h.x = x), (h.y = y)); };
    const up = (name) => { // 누르던 것이 사라졌으면 손가락은 그 밑에 있던 것에서 떨어진다
      const h = held.get(name); if (!h) return; held.delete(name);
      if (shown(h.el)) return send(h.el, rnd() < 0.9 ? 'pointerup' : 'pointercancel', h.id, h.x, h.y);
      send(h.el, 'lostpointercapture', h.id, h.x, h.y); send(shown(shop) ? shop : canvas, 'pointerup', h.id, h.x, h.y);
    };
    const pad = () => { const r = $('#pad').getBoundingClientRect(), a = rnd() * 7, k = (0.1 + rnd() * 1.1) * r.width / 2; return [r.x + r.width / 2 + Math.cos(a) * k, r.y + r.height / 2 + Math.sin(a) * k]; };
    const keys = ['Attack', 'Attack', 'Attack', 'Space', 'ShiftLeft', 'Aim', 'Reload', 'KeyE', 'KeyR', 'KeyF'];
    const acts = [
      () => (held.has('pad') ? up('pad') : down('pad', $('#pad'), ...pad())), () => move('pad', ...pad()), () => move('pad', ...pad()), () => move('pad', ...pad()), () => down('pad', $('#pad'), ...pad()), () => down('pad', $('#pad'), ...pad()),
      () => { const c = pick(keys); const el = $(`#buttons [data-code=${c}]`); el && (held.has(c) ? up(c) : down(c, el)); }, () => { for (const c of keys) rnd() < 0.5 && up(c); },
      () => down('look', canvas, 300 + rnd() * 200, 100 + rnd() * 150), () => { const h = held.get('look'); h && move('look', h.x + (rnd() - 0.5) * 120, h.y + (rnd() - 0.5) * 60); }, () => up('look'),
      () => rnd() < 0.25 && shown($('#arms button')) && pick([...document.querySelectorAll('#arms button')]).click(),
      () => rnd() < 0.1 && !shown(shop) && pick(['#set', '#log', '#pack'].map($)).click(), ...Array(3).fill(() => shown(shop) && $('#shop header button:last-child')?.click()),
      () => rnd() < 0.05 && dispatchEvent(new Event('blur')),
    ];
    const seen = new Map(), last = new V().copy(g.player.position); let next = 0, free = 0, gun = 0, shots = g.fight.me.shots, was = g.place(), n = 0, far = 0;
    const where = (t) => `${g.place()} ${(t / 1000).toFixed(1)}초 ${g.pose().act ?? ''} [${log.slice(-4)}]`;
    await window.__run(seconds * 1000, +dt, (t) => {
      const s = dt / 1000, me = g.player.position, now = g.place(); n++;
      if (t > next) next = t + 40 + rnd() * 360, pick(acts)();
      if (g.fight.me.alive && rnd() < 0.5) g.fight.me.hp = Math.max(g.fight.me.hp, 40);
      for (const v of [me.x, me.y, me.z, g.camera.position.x, g.camera.position.y, g.camera.position.z, g.turn.yaw]) if (!Number.isFinite(v)) say('수가 깨짐', where(t));
      if (now !== was) { was = now; last.copy(me); free = -1; }
      const gone = Math.hypot(me.x - last.x, me.z - last.z), idle = !held.has('pad') && !g.voyage() && !['roll', 'hurt', 'ride'].includes(g.pose().act) && g.fight.me.alive, from = `${last.x.toFixed(2)},${last.z.toFixed(2)}→${me.x.toFixed(2)},${me.z.toFixed(2)}`; last.copy(me); far += gone;
      free = idle ? free + s : 0; if (free > 0.6 && gone / s > 0.05) say('손을 뗐는데 움직임', `${where(t)} ${(gone / s).toFixed(2)}m/s ${from}`);
      gun = held.has('Attack') ? 0 : gun + s; if (gun > 0.8 && g.fight.me.shots !== shots) say('손을 뗐는데 쏨', where(t)); shots = g.fight.me.shots;
      if (!g.voyage() && g.camera.position.y < 0.1) say('카메라가 땅속', `${where(t)} ${g.camera.position.y.toFixed(2)}`);
      if (canvas.clientWidth !== document.body.clientWidth || Math.abs(g.camera.aspect - canvas.clientWidth / canvas.clientHeight) > 0.02) say('화면 크기가 어긋남', where(t));
      if ((visualViewport?.scale ?? 1) !== 1) say('페이지가 커짐', where(t));
      g.scene.updateMatrixWorld();
      const bodies = new Map();
      g.scene.traverseVisible((o) => { if (o.rotation.order === 'YZX' && o.children[0]?.children[0]) bodies.set(o.parent, [...(bodies.get(o.parent) ?? []), o]); });
      for (const [body, hips] of bodies) {
        let root = body; while (root.parent && root.parent !== g.scene) root = root.parent;
        const L = hips[0].position.y * root.scale.y, r = seen.get(body) ?? { x: root.position.x, z: root.position.z, back: 0, low: 0 }, [dx, dz] = [root.position.x - r.x, root.position.z - r.z], v = Math.hypot(dx, dz) / s, mine = root === g.player;
        const act = mine ? g.pose().act : null, bot = mine ? null : g.fight.bots().find((x) => Math.hypot(x.f.x - root.position.x, x.f.z - root.position.z) < 0.01), calm = mine ? !act && !g.voyage() && me.y === 0 : !!bot && bot.f.alive && !(bot.f.rolling > 0) && root.position.y === 0;
        const ends = hips.map((h) => [h, h.children[0].children[0]].map((o) => o.getWorldPosition(new V())));
        r.back = calm && v > 0.3 && v < 12 && ends.every(([a, e]) => ((e.x - a.x) * dx + (e.z - a.z) * dz) / (v * s) < -0.2 * L) ? r.back + s : 0;
        r.low = calm && ends.every(([a]) => a.y - root.position.y < L * 0.68) ? r.low + s : 0;
        if (r.back > 0.45) say('다리가 몸 뒤에 끌려옴', `${mine ? '나' : '봇'} ${where(t)} ${v.toFixed(2)}m/s`);
        if (r.low > 0.45) say('몸이 꺼진 채 걸음', `${mine ? '나' : '봇'} ${where(t)} ${((ends[0][0].y - root.position.y) / L).toFixed(2)}`);
        if (calm && ends.some(([, e]) => e.y - root.position.y < 0.1 * L)) say('발이 땅속', `${mine ? '나' : '봇'} ${where(t)}`);
        seen.set(body, Object.assign(r, { x: root.position.x, z: root.position.z }));
      }
    });
    return { 장면: n, 걸은거리: +far.toFixed(0), 끝난곳: g.place(), bad };
  }, [place, dt, +seconds, seed * 7919]);
  console.log(place, `${dt}ms`, JSON.stringify(out), [...p.errors].join(' | ') || '오류 없음');
  await p.close();
}
await b.close();
