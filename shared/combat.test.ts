import { expect, test } from 'vitest';
import items from '../data/items.json';
import W from '../data/weapons.json';
import C from '../data/combat.json';
import { aimTo, chestAt, falloff, gunOf, headAt, idle, kickOf, newFighter, revive, sees, stepWorld, toWall, type Event, type Fighter, type GunKind, type World } from './combat';
import { armOfTier, damage, type Arm } from './items';
import { botThink, newBrain, type Brain, type Skill } from './bot';
import { arenaLayout, rand } from './place';

type Kind = Arm['kind'];
const guns = Object.keys(W.guns) as GunKind[];
const gear = (tier: number, main: Kind = 'rifle', sub: Kind = 'knife') => ({ arms: [armOfTier(main, tier), armOfTier(sub, tier)], defense: tier ? items.tiers[tier - 1].defense : 0 });
const world = (fighters: Fighter[], seed = 1, peace = false): World => ({ fighters, blocks: [], limit: 40, time: 0, peace, rand: rand(seed) });
// 앞에 가만히 선 상대를 두고 원하는 입력만 넣어 본다
const scene = (main: Kind, gap: number, tier = 1) => {
  const a = newFighter('a', 'A', gear(tier, main), { x: 0, z: 0 }, 0), b = newFighter('b', 'B', gear(tier), { x: 0, z: gap }, 0);
  const w = world([a, b]);
  const run = (sec: number, ia: Partial<Fighter['input']> = {}, ib: Partial<Fighter['input']> = {}, head = false, fps = 60) => {
    const out: Event[] = [];
    for (let i = 0; i < Math.round(sec * fps); i++) {
      const [face, aim] = aimTo(a, head ? headAt(b) : chestAt(b));
      Object.assign(a.input, idle(), { face, aim }, ia);
      Object.assign(b.input, idle(), { face: Math.PI }, ib);
      out.push(...stepWorld(w, 1 / fps));
    }
    return out;
  };
  return { a, b, w, run };
};
const hits = (e: Event[], to = 'b') => e.filter((x) => x.type === 'hit' && x.to === to) as Extract<Event, { type: 'hit' }>[];
const shots = (e: Event[]) => e.filter((x) => x.type === 'shoot').length;

// 탄퍼짐 없이 다 맞힐 때 쓰러뜨리는 시간
const ttk = (kind: GunKind, d: number, head: boolean, tier = 1) => {
  const g = gunOf(kind)!, one = Math.round(damage(g.damage * falloff(g, d) * (head ? g.head : 1), items.tiers[tier - 1].attack, items.tiers[tier - 1].defense) * (g.pellets ?? 1));
  return { shots: Math.ceil(items.hp / one), sec: (Math.ceil(items.hp / one) - 1) / g.rate };
};
test('총마다 잘 맞는 거리에서 몸통만 맞히면 0.6~1.6초, 머리를 맞히면 더 빨리 쓰러뜨린다. 저격총은 머리 한 발이다', () => {
  for (const kind of guns) for (const tier of [1, 2, 3]) {
    const g = W.guns[kind], body = ttk(kind, g.near, false, tier), head = ttk(kind, g.near, true, tier);
    if (tier === 1) console.log(kind, `${g.near}m`, '몸통', body.shots, body.sec.toFixed(2), '머리', head.shots, head.sec.toFixed(2), '20m', ttk(kind, 20, false).sec.toFixed(2));
    expect(body.sec, `${kind} ${tier}등급`).toBeGreaterThanOrEqual(0.6);
    expect(body.sec, `${kind} ${tier}등급`).toBeLessThanOrEqual(1.6);
    if (kind !== 'shotgun') expect(head.sec, `${kind} ${tier}등급 머리`).toBeLessThan(body.sec);
  }
  expect(ttk('sniper', 40, true).shots).toBe(1);
  expect(ttk('sniper', 40, false).shots).toBe(2);
});

test('가까이서는 산탄총·기관단총이, 멀리서는 소총·저격총이 빠르다', () => {
  const at = (d: number) => [...guns].sort((a, b) => ttk(a, d, false).sec - ttk(b, d, false).sec);
  expect(at(3).indexOf('smg')).toBeLessThan(at(3).indexOf('sniper'));
  expect(at(30).slice(0, 2).sort()).toEqual(['rifle', 'sniper']);
  expect(at(30).at(-1)).toBe('shotgun');
});

test('초당 발수는 화면이 30·60·144번 그려져도 같고, 쉬는 동안을 모아 두지 않는다', () => {
  for (const kind of guns) for (const fps of [30, 60, 144]) {
    const s = scene(kind, 5);
    s.b.alive = false;
    const g = W.guns[kind], sec = Math.min(2, (g.mag - 1) / g.rate);
    s.run(1, {}, {}, false, fps); // 쉰 시간
    expect(Math.abs(shots(s.run(sec, { attack: true }, {}, false, fps)) - sec * g.rate), `${kind} ${fps}`).toBeLessThanOrEqual(1.01);
  }
});

test('탄창이 비면 저절로 갈아 끼우고, 그동안은 못 쏜다. R로 미리 갈 수 있고, 바꿔 들면 멈춘다', () => {
  const s = scene('rifle', 5), g = W.guns.rifle;
  s.b.alive = false;
  expect(shots(s.run(g.mag / g.rate + 0.5, { attack: true }))).toBe(g.mag);
  expect(s.a.reload).toBeGreaterThan(0);
  s.run(g.reload);
  expect(s.a.ammo[0]).toBe(g.mag);
  s.run(0.3, { attack: true });
  s.run(0.1, { reload: true });
  expect(s.a.reload).toBeGreaterThan(0);
  const left = s.a.ammo[0];
  s.run(0.1, { slot: 1 });
  expect([s.a.slot, s.a.reload, s.a.ammo[0]]).toEqual([1, 0, left]);
});

test('벽 뒤는 맞지 않고, 코앞의 벽에 쏘면 그 벽에 맞는다. 자기 몸과 구급상자는 총알을 막지 않는다', () => {
  const s = scene('rifle', 8);
  s.w.blocks = [{ x: 0, z: 4, w: 2, d: 0.35 }];
  expect(hits(s.run(1, { attack: true }))).toHaveLength(0);
  s.w.blocks = [{ x: 0, z: 1, w: 2, d: 0.1 }];
  const e = s.run(0.05, { attack: true }).find((x) => x.type === 'shoot') as Extract<Event, { type: 'shoot' }>;
  expect(e.ends[0]).toMatchObject({ on: 'wall' });
  expect(e.ends[0].z).toBeCloseTo(0.9, 1);
  const open = scene('rifle', 8);
  open.w.packs = [{ x: 0, z: 4, at: 0 }];
  expect(hits(open.run(1, { attack: true, zoom: true })).length).toBeGreaterThan(3);
});

test('머리를 겨누면 머리에 맞고 더 아프다. 조준하면 덜 퍼지고, 움직이거나 이어 쏘면 더 퍼진다', () => {
  const part = (head: boolean) => { const s = scene('rifle', 8); s.run(0.3, { zoom: true }); return hits(s.run(0.02, { zoom: true, attack: true }, {}, head))[0]; };
  expect([part(false).head, part(true).head]).toEqual([false, true]);
  expect(part(true).dmg).toBeGreaterThan(part(false).dmg * 1.6);
  const rate = (o: Partial<Fighter['input']>, warm = 0.3) => { let n = 0, all = 0; for (let k = 0; k < 12; k++) { const s = scene('rifle', 20); s.w.rand = rand(k + 1); s.b.hp = 1e9; s.run(warm, { zoom: o.zoom }); const e = s.run(1.2, { attack: true, ...o }); n += hits(e).length; all += shots(e); } return n / all; };
  expect(rate({ zoom: true })).toBeGreaterThan(rate({}) + 0.15);
  expect(rate({ mx: 1 })).toBeLessThan(rate({}) + 0.02);
  // 튀는 모양은 늘 같다
  expect(kickOf('rifle', 5)).toEqual(kickOf('rifle', 5));
});

test('칼은 세 번, 등 뒤에서는 한 번에 쓰러뜨린다. 구르는 상대는 몸이 낮아 머리 쪽 총알이 빗나간다', () => {
  const s = scene('rifle', 1.2), front = s.run(1.6, { slot: 1, attack: true });
  expect(hits(front).length).toBe(3);
  expect(s.b.alive).toBe(false);
  const t = scene('rifle', 1.2), behind = t.run(0.7, { slot: 1, attack: true }, { face: 0 });
  expect(hits(behind)[0].back).toBe(true);
  expect(t.b.alive).toBe(false);
  const r = scene('sniper', 6);
  r.run(0.4, { zoom: true });
  r.b.rolling = 0.4;
  const [face, aim] = aimTo(r.a, { x: 0, y: C.head.y, z: 6 });
  Object.assign(r.a.input, { face, aim, attack: true, zoom: true });
  expect(hits(stepWorld(r.w, 1 / 60))).toHaveLength(0);
});

test('로비(평화)에서는 공격해도 총이 나가지 않는다', () => {
  const s = scene('rifle', 3);
  s.w.peace = true;
  expect(shots(s.run(2, { attack: true }))).toBe(0);
  expect(s.b.hp).toBe(items.hp);
});

test('시간이 0초 흐른 장면에서도 위치와 속도가 깨지지 않는다(깨지면 화면이 검어진다)', () => {
  const s = scene('rifle', 9);
  s.a.input.mx = 1;
  for (const dt of [0.02, 0]) stepWorld(s.w, dt);
  expect([s.a.x, s.a.z, s.a.vx, s.a.vz].every(Number.isFinite)).toBe(true);
});

test('일어난 뒤 5초는 다치지 않고, 먼저 공격하면 바로 풀린다. 봇은 보호받지 않는다', () => {
  const hurt = (seconds: number, strikeBack: boolean, bot = false) => {
    const s = scene('smg', 3);
    s.b.bot = bot;
    revive(s.b, s.b, 0);
    s.run(0.1, { attack: true }, { attack: strikeBack });
    s.run(seconds, { attack: true });
    return s.b.hp < items.hp;
  };
  expect(hurt(C.shield - 0.3, false)).toBe(false);
  expect(hurt(C.shield + 2, false)).toBe(true);
  expect(hurt(2, true)).toBe(true);
  expect(hurt(2, false, true)).toBe(true);
});

test('구급상자를 밟으면 35 회복하고 20초 뒤에 다시 생긴다. 쓰러뜨리면 25 회복한다', () => {
  const s = scene('rifle', 3);
  s.w.packs = [{ x: 0, z: 0, at: 0 }];
  s.a.hp = 20;
  s.run(0.05);
  expect(s.a.hp).toBe(20 + C.packs.heal);
  s.run(5);
  expect(s.a.hp).toBe(20 + C.packs.heal);
  s.b.hp = 1;
  s.run(0.4, { attack: true });
  expect(s.b.alive).toBe(false);
  expect(s.a.hp).toBe(20 + C.packs.heal + C.killHeal);
  s.a.hp = 10;
  s.run(16);
  expect(s.a.hp).toBe(10 + C.packs.heal);
});

// 봇 여럿을 PvP 섬에 풀어 놓고 오래 돌려 본다
const arenaRun = (seconds: number, seed: number) => {
  const map = arenaLayout(0.3);
  const fighters = map.spawns.slice(0, 6).map((s, i) => newFighter(`b${i}`, `봇${i}`, gear(1 + (i % 3), W.main[i % 4] as Kind, i % 2 ? 'pistol' : 'knife'), s, 0, true));
  const w: World = { fighters, blocks: map.blocks, limit: map.size / 2 - 0.3, time: 0, peace: false, rand: rand(seed), packs: map.packs.map((p) => ({ ...p, at: 0 })) };
  const brains = new Map<string, Brain>(fighters.map((f, i) => [f.id, newBrain(0, (['easy', 'normal', 'hard'] as const)[i % 3])]));
  const stuck = new Map<string, { x: number; z: number; t: number }>();
  let worstStuck = 0, kills = 0;
  const changes = new Map<string, number[]>(fighters.map((f) => [f.id, []])), last = new Map<string, string>(), by: Record<string, number> = {};
  for (let t = 0; t < seconds; t += 1 / 20) {
    for (const f of fighters) {
      if (!f.alive && w.time - f.diedAt > 5) revive(f, map.spawns[kills % 10], w.time), stuck.delete(f.id);
      const b = brains.get(f.id)!;
      botThink(w, f, b, 1 / 20);
      if (last.get(f.id) !== b.state) changes.get(f.id)!.push(w.time), last.set(f.id, b.state);
      // 움직이려는데 0.5m도 못 벗어난 시간(숨어 있거나 맞서 싸우는 동안은 빼고)
      const s = stuck.get(f.id), wants = f.alive && b.state === 'move' && (f.input.mx || f.input.mz);
      if (!s || !wants || Math.hypot(f.x - s.x, f.z - s.z) > 0.5) stuck.set(f.id, { x: f.x, z: f.z, t: w.time });
      else worstStuck = Math.max(worstStuck, w.time - s.t);
    }
    for (const e of stepWorld(w, 1 / 20)) if (e.type === 'kill') kills++, (by[e.kind] = (by[e.kind] ?? 0) + 1);
  }
  return { changes, worstStuck, kills, by };
};

test('봇: 상태가 1초에 2번 넘게 바뀌지 않고, 2초 넘게 끼지 않고, 서로 찾아 싸운다', () => {
  for (const seed of [1, 2, 3]) {
    const { changes, worstStuck, kills, by } = arenaRun(180, seed);
    console.log('3분 결투', kills, by);
    for (const c of changes.values()) for (let i = 3; i < c.length; i++) expect(c[i] - c[i - 2]).toBeGreaterThanOrEqual(1 - 1e-9);
    expect(worstStuck).toBeLessThanOrEqual(2);
    expect(kills).toBeGreaterThan(8);
  }
});

// 봇끼리 1대1로 여러 판 붙여 왼쪽이 이긴 비율을 잰다. 바위가 있는 진짜 섬에서 싸운다
type Side = [tier: number, main: Kind, skill: Skill, sub?: Kind];
const map = arenaLayout(0.3);
const winRate = (a: Side, b: Side, n = 100, gap = 0) => {
  let [wins, games] = [0, 0];
  for (let i = 0; i < n; i++) {
    const r = rand(i + 91), from = map.spawns[i % 10], to = gap ? { x: from.x * 0.6, z: from.z * 0.6 } : map.spawns[(i + 1 + Math.floor(r() * 3)) % 10];
    const make = (id: string, [tier, main, , sub]: Side, at: { x: number; z: number }) => newFighter(id, id, gear(tier, main, sub), at, 0, true);
    const x = make('x', a, i % 2 ? from : to), y = make('y', b, i % 2 ? to : from), w = world(i % 2 ? [x, y] : [y, x], i + 5), p = newBrain(0, a[2]), q = newBrain(0, b[2]);
    w.blocks = map.blocks;
    for (let t = 0; t < 120 && x.alive && y.alive; t += 1 / 20) botThink(w, x, p, 1 / 20), botThink(w, y, q, 1 / 20), stepWorld(w, 1 / 20);
    if (x.alive !== y.alive) [games, wins] = [games + 1, wins + +x.alive];
  }
  expect(games).toBeGreaterThan(n * 0.8);
  return wins / games;
};

test('장비보다 실력: 1등급 고수가 3등급 초보를 이기고, 실력이 같으면 두 등급 차이도 이길 수 있다', () => {
  for (const main of ['rifle', 'smg', 'shotgun', 'sniper'] as const) {
    const [skill, under] = [winRate([1, main, 'hard'], [3, main, 'easy']), winRate([1, main, 'normal'], [3, main, 'normal'])];
    console.log(main, '1등급 고수 대 3등급 초보', skill.toFixed(2), '같은 실력 두 등급 아래', under.toFixed(2));
    expect(skill, `${main} 고수 대 초보`).toBeGreaterThan(0.6);
    expect(under, `${main} 같은 실력, 두 등급 아래`).toBeGreaterThan(0.12);
    expect(under, `${main} 장비 값은 한다`).toBeLessThan(0.48);
  }
}, 60_000);

test('총의 균형: 실력과 장비가 같으면 어느 주무기도 다른 주무기들을 평균 62% 넘게 이기거나 38%보다 못 이기지 않는다', () => {
  for (const skill of ['normal', 'hard'] as const) {
    const won: Record<string, number[]> = Object.fromEntries(W.main.map((k) => [k, []]));
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const r = winRate([1, W.main[i] as Kind, skill], [1, W.main[j] as Kind, skill]);
      won[W.main[i]].push(r);
      won[W.main[j]].push(1 - r);
    }
    const avg = Object.fromEntries(Object.entries(won).map(([k, v]) => [k, v.reduce((a, b) => a + b) / v.length]));
    console.log(skill, JSON.stringify(won, (_k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)), avg);
    for (const [k, v] of Object.entries(avg)) expect(v, `${skill} ${k}`).toBeGreaterThan(0.38), expect(v, `${skill} ${k}`).toBeLessThan(0.62);
  }
}, 60_000);

// 사람 흉내: 0.25초쯤 늦게 반응하고, 겨눈 곳이 조금씩 흔들리고, 옆으로 움직이며 끊어 쏜다
const human = (w: World, f: Fighter, o: Fighter, m: { seen: number; side: number; next: number; err: number[]; rest: number }) => {
  const d = Math.hypot(o.x - f.x, o.z - f.z), [ux, uz] = [(o.x - f.x) / d, (o.z - f.z) / d], g = gunOf(f.arms[0].kind)!;
  if (w.time > m.next) [m.side, m.next, m.err] = [w.rand() < 0.5 ? -1 : 1, w.time + 0.3 + w.rand() * 0.6, [w.rand() - 0.5, w.rand() - 0.5]];
  if (m.seen < 0) m.seen = w.time + 0.25 + w.rand() * 0.2;
  const [face, aim] = aimTo(f, chestAt(o)), wobble = 0.1 * (1 + 1.5 * Math.exp(-(w.time - m.seen))), go = d > g.near * 1.2 ? 1 : d < g.near * 0.6 ? -1 : 0;
  Object.assign(f.input, idle(), { mx: ux * go + uz * m.side * 0.8, mz: uz * go - ux * m.side * 0.8, face: face + m.err[0] * wobble, aim: aim + m.err[1] * wobble * 0.7, zoom: d > 12, attack: w.time > m.seen && Math.sin(w.time * 7) > -0.4 && d < g.range[1] });
};

test('같은 장비의 사람(흉내) 상대로 노멀 봇 승률 40~60%(모의 200판), 이지 봇은 더 쉽고 하드 봇은 더 어렵다', () => {
  const rate = (skill: Skill) => {
    let [wins, games] = [0, 0];
    for (let i = 0; i < 200; i++) {
      const g = gear(1 + (i % 3), W.main[i % 4] as Kind);
      const bot = newFighter('bot', '봇', g, { x: 0, z: -10 }, 0, true), man = newFighter('man', '사람', g, { x: 0, z: 10 }, 0);
      const w = world([bot, man], i + 11), brain = newBrain(0, skill), memo = { seen: -1, side: 1, next: 0, err: [0, 0], rest: 0 };
      for (let t = 0; t < 60 && bot.alive && man.alive; t += 1 / 20) botThink(w, bot, brain, 1 / 20), human(w, man, bot, memo), stepWorld(w, 1 / 20);
      if (bot.alive !== man.alive) [games, wins] = [games + 1, wins + +bot.alive];
    }
    expect(games).toBeGreaterThan(180);
    return wins / games;
  };
  const [easy, normal, hard] = (['easy', 'normal', 'hard'] as const).map(rate);
  console.log('봇 승률', { easy, normal, hard });
  expect(normal).toBeGreaterThanOrEqual(0.4);
  expect(normal).toBeLessThanOrEqual(0.6);
  expect(easy).toBeLessThan(normal - 0.1);
  expect(hard).toBeGreaterThan(normal);
}, 60_000);

test('낮은 바위는 보이는 높이까지만 막는다: 너머로 상체가 보이면 맞고, 다리는 안 맞고, 높은 바위 뒤는 안 맞는다', () => {
  const shoot = (h: number, y: number) => {
    const { a, b, w } = scene('sniper', 10);
    w.blocks = [{ x: 0, z: 7, r: 1, h }];
    const [face, aim] = aimTo(a, { x: 0, y, z: 10 });
    Object.assign(a.input, idle(), { face, aim, zoom: true });
    for (let i = 0; i < 30; i++) stepWorld(w, 1 / 60);
    a.input.attack = true;
    return [sees(w, a, b), hits(stepWorld(w, 1 / 60)).length];
  };
  expect(shoot(1.1, 1.4)).toEqual([true, 1]);
  expect(shoot(1.1, 0.5)).toEqual([true, 0]);
  expect(shoot(2, 1.4)).toEqual([false, 0]);
});

test('뛰어올라 벽 너머로 쏘아도 벽 윗부분을 뚫지 않는다', () => {
  for (const block of [{ x: 0, z: 0, w: 2, d: 0.4 }, { x: 0, z: 0, r: 0.4 }]) {
    const down = (dy: number) => toWall({ x: 0, y: 2.44, z: -0.75, dx: 0, dy, dz: Math.sqrt(1 - dy * dy) }, [block], 20);
    expect(down(-0.35)).toBeCloseTo((2.44 - C.wallHeight) / 0.35, 3); // 윗면에 닿는다
    expect(down(-0.6)).toBeLessThan(0.6); // 앞면에 닿는다
    expect(down(-0.05)).toBe(20); // 넘어간다
  }
});

test('봇은 등 뒤에서 걸어오는 상대를 모르고, 앞에 있거나 총소리가 나거나 맞으면 알아챈다', () => {
  const notices = (z: number, set: (bot: Fighter, foe: Fighter) => void = () => {}) => {
    const bot = newFighter('b', 'B', gear(1), { x: 0, z: 0 }, 0, true), foe = newFighter('f', 'F', gear(1), { x: 0, z }, 0), w = world([bot, foe]), brain = newBrain(0);
    bot.face = 0;
    botThink(w, bot, brain); // 체력을 기억한다
    set(bot, foe);
    bot.foe = undefined;
    for (let i = 0; i < 2; i++) (w.time += 0.3), botThink(w, bot, brain);
    return bot.foe === 'f';
  };
  expect(notices(8)).toBe(true);
  expect(notices(-8)).toBe(false);
  expect(notices(-8, (_, foe) => (foe.rest = 0))).toBe(true);
  expect(notices(-8, (bot) => (bot.hp -= 20))).toBe(true);
});
