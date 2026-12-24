import { expect, test } from 'vitest';
import items from '../data/items.json';
import C from '../data/combat.json';
import { aimAt, arrowSpeed, drawn, lead, newFighter, revive, stepWorld, type Event, type Fighter, type Weapon, type World } from './combat';
import { botThink, newBrain, type Brain, type Skill } from './bot';
import { arenaLayout, rand } from './place';

const gear = (tier: number, weapon: Weapon) => ({ attack: items.tiers[tier - 1].attack, defense: items.tiers[tier - 1].defense, weapon });
const world = (fighters: Fighter[], seed = 1, peace = false): World => ({ fighters, arrows: [], blocks: [], limit: 40, time: 0, peace, rand: rand(seed) });
const face = (a: Fighter, b: Fighter) => Math.atan2(b.x - a.x, b.z - a.z);

// 두 사람이 마주 서서 쉬지 않고 공격할 때 한쪽이 쓰러지기까지 걸린 시간
const duel = (tier: number, weapon: Weapon, gap: number, seed: number) => {
  const a = newFighter('a', 'A', gear(tier, weapon), { x: 0, z: 0 }, 0), b = newFighter('b', 'B', gear(tier, weapon), { x: 0, z: gap }, 0);
  const w = world([a, b], seed);
  for (let t = 0; t < 30; t += 1 / 30) {
    for (const [f, o] of [[a, b], [b, a]]) Object.assign(f.input, { mz: weapon === 'sword' ? Math.sign(o.z - f.z) : 0, face: face(f, o), aim: aimAt(gap, C.chest - C.weapons.bow.chest), attack: weapon !== 'bow' || f.draw < C.weapons.bow.full });
    if (stepWorld(w, 1 / 30).some((e) => e.type === 'kill')) return w.time;
  }
  return Infinity;
};

test('같은 등급끼리 쉬지 않고 싸우면 검은 평균 5~8초, 활(몸통만)은 7~11초에 쓰러진다(모의 100회씩)', () => {
  for (const tier of [1, 2, 3]) for (const [weapon, gap] of [['sword', 1.5], ['bow', 10]] as const) {
    const times = Array.from({ length: 100 }, (_, i) => duel(tier, weapon, gap, i + 1));
    const avg = times.reduce((s, t) => s + t, 0) / times.length;
    expect(avg, `${tier}등급 ${weapon}`).toBeGreaterThanOrEqual(weapon === 'bow' ? 7 : 5);
    expect(avg, `${tier}등급 ${weapon}`).toBeLessThanOrEqual(weapon === 'bow' ? 11 : 8);
  }
});

test('시간이 0초 흐른 장면에서도 위치와 속도가 깨지지 않는다(깨지면 화면이 검어진다)', () => {
  const a = newFighter('a', 'A', gear(1, 'sword'), { x: 0, z: 0 }, 0), w = world([a]);
  a.input.mx = 1;
  for (const dt of [0.02, 0]) stepWorld(w, dt);
  expect([a.x, a.z, a.vx, a.vz].every(Number.isFinite)).toBe(true);
});

test('로비(평화)에서는 공격해도 피해 0', () => {
  const a = newFighter('a', 'A', gear(3, 'sword'), { x: 0, z: 0 }, 0), b = newFighter('b', 'B', gear(1, 'sword'), { x: 0, z: 1.5 }, 0);
  const w = world([a, b], 1, true);
  for (let i = 0; i < 300; i++) {
    Object.assign(a.input, { face: face(a, b), attack: true });
    stepWorld(w, 1 / 30);
  }
  expect(b.hp).toBe(items.hp);
});

test('벽 너머로는 칼도 화살도 닿지 않고, 구르기 시작 직후는 맞지 않는다', () => {
  const a = newFighter('a', 'A', gear(1, 'bow'), { x: 0, z: 0 }, 0), b = newFighter('b', 'B', gear(1, 'sword'), { x: 0, z: 8 }, 0);
  const w = world([a, b]);
  w.blocks = [{ x: 0, z: 4, w: 2, d: 0.35 }];
  for (let i = 0; i < 200; i++) {
    Object.assign(a.input, { face: 0, aim: 0.03, attack: a.draw < 0.8 });
    stepWorld(w, 1 / 30);
  }
  expect(b.hp).toBe(items.hp);
  const c = newFighter('c', 'C', gear(1, 'sword'), { x: 0, z: 0 }, 0), d = newFighter('d', 'D', gear(1, 'sword'), { x: 0, z: 1.5 }, 0);
  const w2 = world([c, d]);
  Object.assign(c.input, { face: 0, attack: true });
  Object.assign(d.input, { roll: true, mx: 0, mz: 0, face: Math.PI });
  stepWorld(w2, 1 / 30);
  for (let i = 0; i < 6; i++) stepWorld(w2, 1 / 30);
  expect(d.hp).toBe(items.hp);
});

// 상대를 앞에 두고 원하는 순간에 한 입력만 넣어 본다
const scene = (wa: Weapon, wb: Weapon, gap: number) => {
  const a = newFighter('a', 'A', gear(1, wa), { x: 0, z: 0 }, 0), b = newFighter('b', 'B', gear(1, wb), { x: 0, z: gap }, 0);
  const w = world([a, b]), all: Event[] = [];
  const run = (sec: number, ia: Partial<Fighter['input']> = {}, ib: Partial<Fighter['input']> = {}) => {
    const n = Math.max(1, Math.round(sec * 60)), out: Event[] = [];
    for (let i = 0; i < n; i++) {
      Object.assign(a.input, { mx: 0, mz: 0, attack: false, roll: false, guard: false, face: face(a, b), aim: 0 }, ia);
      Object.assign(b.input, { mx: 0, mz: 0, attack: false, roll: false, guard: false, face: face(b, a), aim: 0 }, ib);
      out.push(...stepWorld(w, 1 / 60));
    }
    all.push(...out);
    return out;
  };
  return { a, b, w, run, all };
};
const hits = (e: Event[], to: string) => e.filter((x) => x.type === 'hit' && x.to === to) as Extract<Event, { type: 'hit' }>[];

test('검은 이어 치면 세 번째가 세고 멀리 밀어낸다. 맞은 사람이 휘두르던 것은 끊긴다', () => {
  const { a, b, run } = scene('sword', 'sword', 1.5);
  run(0.1, { attack: true });
  const first = hits(run(0.2, {}, { attack: true }), 'b'); // b는 늦게 휘둘러 끊긴다
  expect(first).toHaveLength(1);
  expect(hits(run(0.3), 'a')).toHaveLength(0);
  const rest = hits(run(2, { attack: true }), 'b');
  expect(rest.slice(0, 2).map((h) => h.heavy)).toEqual([false, true]);
  expect(rest[1].dmg).toBeGreaterThan(rest[0].dmg * 1.3);
  expect(b.z - a.z).toBeGreaterThan(1.9);
});

test('쳐내기: 맞기 직전에 막으면 다치지 않고 상대가 비틀거리며, 바로 이은 반격은 1.5배다. 너무 일찍 막으면 맞는다', () => {
  const ok = scene('sword', 'sword', 1.5);
  ok.run(0.12, { attack: true });
  const e = ok.run(0.2, {}, { guard: true });
  expect(e.some((x) => x.type === 'parry')).toBe(true);
  expect(ok.b.hp).toBe(items.hp);
  expect(ok.a.dazed).toBeGreaterThan(0.6);
  const back = hits(ok.run(0.5, { attack: true }, { attack: true }), 'a');
  expect(back[0].crit).toBe(true);
  expect(back[0].dmg).toBeGreaterThanOrEqual(Math.floor(14.4 * 0.9 * 0.85 * 1.5) - 1);
  expect(hits(ok.all, 'b')).toHaveLength(0); // 비틀거리는 동안은 공격하지 못한다
  const early = scene('sword', 'sword', 1.5);
  early.run(0.02, {}, { guard: true });
  early.run(0.35);
  expect(hits(early.run(0.4, { attack: true }), 'b')).toHaveLength(1);
});

test('완벽한 회피: 맞을 순간에 구르면 피하고 반격 기회가 생긴다. 그냥 구르면 생기지 않는다', () => {
  const s = scene('sword', 'sword', 1.5);
  s.run(0.12, { attack: true });
  s.run(0.03, {}, { roll: true, mx: 1 });
  s.run(0.2);
  expect(s.b.hp).toBe(items.hp);
  expect(s.b.crit).toBeGreaterThan(1);
  const idleRoll = scene('sword', 'sword', 6);
  idleRoll.run(0.5, {}, { roll: true, mx: 1 });
  expect(idleRoll.b.crit).toBe(0);
});

test('활: 다 당기면 훨씬 아프고, 머리는 1.5배, 쳐낸 화살은 쏜 사람에게 돌아간다', () => {
  const shot = (draw: number, dy: number, guard = false) => {
    const s = scene('bow', 'sword', 6), v = arrowSpeed(Math.min(1, draw / C.weapons.bow.full));
    const aim = aimAt(6, dy - C.weapons.bow.chest, v);
    s.run(draw, { attack: true, aim });
    s.run(0.05, { aim });
    s.run(0.8, {}, { guard });
    return s;
  };
  const [weak, full, head] = [shot(0.35, C.chest), shot(0.9, C.chest), shot(0.9, 1.5)].map((s) => hits(s.all, 'b')[0]);
  expect(full.dmg).toBeGreaterThan(weak.dmg * 1.5);
  expect([full.head, head.head]).toEqual([false, true]);
  expect(head.dmg).toBeGreaterThan(full.dmg * 1.2);
  const back = shot(0.9, C.chest, true);
  expect(back.b.hp).toBe(items.hp);
  expect(hits(back.all, 'a')).toHaveLength(1);
});

test('일어난 뒤 5초는 다치지 않고, 먼저 공격하면 바로 풀린다. 봇은 보호받지 않는다', () => {
  const hurt = (seconds: number, strikeBack: boolean, bot = false) => {
    const a = newFighter('a', 'A', gear(1, 'sword'), { x: 0, z: 0 }, 0), b = newFighter('b', 'B', gear(1, 'sword'), { x: 0, z: 1.2 }, 0, bot);
    const w = world([a, b]);
    revive(b, b, 0);
    for (let t = 0; t < seconds; t += 1 / 30) {
      Object.assign(a.input, { face: 0, attack: true });
      Object.assign(b.input, { face: 0, attack: strikeBack && t < 0.1 });
      stepWorld(w, 1 / 30);
    }
    return b.hp < items.hp;
  };
  expect(hurt(C.shield - 0.1, false)).toBe(false);
  expect(hurt(C.shield + 2, false)).toBe(true);
  expect(hurt(2, true)).toBe(true);
  expect(hurt(2, false, true)).toBe(true);
});

test('야자열매를 밟으면 35 회복하고 20초 뒤에 다시 생긴다. 쓰러뜨리면 25 회복한다', () => {
  const s = scene('sword', 'sword', 1.5);
  s.w.packs = [{ x: 0, z: 0, at: 0 }];
  s.a.hp = 20;
  s.run(0.02);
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
  const fighters = map.spawns.slice(0, 6).map((s, i) => newFighter(`b${i}`, `봇${i}`, gear(1 + (i % 3), i % 2 ? 'bow' : 'sword'), s, 0, true));
  const w: World = { fighters, arrows: [], blocks: map.blocks, limit: map.size / 2 - 0.3, time: 0, peace: false, rand: rand(seed) };
  const brains = new Map<string, Brain>(fighters.map((f, i) => [f.id, newBrain(0, (['easy', 'normal', 'hard'] as const)[i % 3])]));
  const stuck = new Map<string, { x: number; z: number; t: number }>();
  let worstStuck = 0, kills = 0;
  const changes = new Map<string, number[]>(fighters.map((f) => [f.id, []]));
  const last = new Map<string, string>();
  for (let t = 0; t < seconds; t += 1 / 20) {
    for (const f of fighters) {
      if (!f.alive && w.time - f.diedAt > 5) Object.assign(f, { alive: true, hp: items.hp, x: map.spawns[kills % 10].x, z: map.spawns[kills % 10].z }), stuck.delete(f.id);
      const b = brains.get(f.id)!;
      botThink(w, f, b);
      if (last.get(f.id) !== b.state) changes.get(f.id)!.push(w.time), last.set(f.id, b.state);
      // 움직이려는데 0.5m도 못 벗어난 시간
      const s = stuck.get(f.id);
      const wants = f.alive && (f.input.mx || f.input.mz) && f.swing < 0 && f.stun <= 0 && f.guardLock <= 0; // 칼을 맞대는 동안은 끼인 것이 아니다
      if (!s || !wants || Math.hypot(f.x - s.x, f.z - s.z) > 0.5) stuck.set(f.id, { x: f.x, z: f.z, t: w.time });
      else worstStuck = Math.max(worstStuck, w.time - s.t);
    }
    kills += stepWorld(w, 1 / 20).filter((e) => e.type === 'kill').length;
  }
  return { changes, worstStuck, kills };
};

test('봇: 상태가 1초에 2번 넘게 바뀌지 않고, 2초 넘게 끼지 않고, 서로 찾아 싸운다', () => {
  for (const seed of [1, 2, 3]) {
    const { changes, worstStuck, kills } = arenaRun(180, seed);
    for (const c of changes.values()) for (let i = 3; i < c.length; i++) expect(c[i] - c[i - 2]).toBeGreaterThanOrEqual(1 - 1e-9);
    expect(worstStuck).toBeLessThanOrEqual(2);
    expect(kills).toBeGreaterThan(3);
  }
});

// 봇끼리 1대1로 여러 판 붙여 왼쪽이 이긴 비율을 잰다
type Side = [tier: number, weapon: Weapon, skill: Skill];
const winRate = (a: Side, b: Side, n = 120) => {
  let [wins, games] = [0, 0];
  for (let i = 0; i < n; i++) {
    const make = (id: string, [tier, weapon]: Side, z: number) => newFighter(id, id, gear(tier, weapon), { x: 0, z }, 0, true);
    const x = make('x', a, -8), y = make('y', b, 8), w = world(i % 2 ? [x, y] : [y, x], i + 5), p = newBrain(0, a[2]), q = newBrain(0, b[2]);
    for (let t = 0; t < 120 && x.alive && y.alive; t += 1 / 20) botThink(w, x, p), botThink(w, y, q), stepWorld(w, 1 / 20);
    if (x.alive !== y.alive) [games, wins] = [games + 1, wins + +x.alive];
  }
  expect(games).toBeGreaterThan(n * 0.9);
  return wins / games;
};

test('장비보다 실력: 1등급 고수가 3등급 초보를 이기고, 실력이 같으면 두 등급 차이도 이길 수 있다', () => {
  for (const weapon of ['sword', 'bow'] as const) {
    expect(winRate([1, weapon, 'hard'], [3, weapon, 'easy']), `${weapon} 고수 대 초보`).toBeGreaterThan(0.6);
    const under = winRate([1, weapon, 'normal'], [3, weapon, 'normal']);
    expect(under, `${weapon} 같은 실력, 두 등급 아래`).toBeGreaterThan(0.12);
    expect(under, `${weapon} 장비 값은 한다`).toBeLessThan(0.45);
  }
}, 30_000);

test('칼과 활의 균형: 실력과 장비가 같으면 16m에서 시작해 어느 쪽도 65% 넘게 이기지 못한다. 칼이 활보다 빠르다', () => {
  for (const skill of ['easy', 'normal', 'hard'] as const) {
    const sword = winRate([1, 'sword', skill], [1, 'bow', skill]);
    expect(sword, `${skill} 칼`).toBeGreaterThan(0.35);
    expect(sword, `${skill} 칼`).toBeLessThan(0.65);
  }
  expect(C.weapons.sword.run / C.weapons.bow.run).toBeGreaterThan(1.3);
}, 30_000);

// 사람 흉내: 0.25~0.35초 반응, 다가가 이어 치고, 큰 베기는 가끔 막고, 맞으면 물러섰다가 다시 들어간다. 활은 다 당겨 쏘고 옆으로 움직인다
type Memo = { seen: number; side: number; next: number; poke: number; act: number; what: 'guard' | 'roll'; swings: number };
const human = (w: World, f: Fighter, o: Fighter, m: Memo) => {
  const d = Math.hypot(o.x - f.x, o.z - f.z), [ux, uz] = [(o.x - f.x) / d, (o.z - f.z) / d], bow = f.weapon === 'bow';
  if (m.seen < 0) m.seen = w.time + 0.2 + w.rand() * 0.2;
  if (w.time > m.next) [m.side, m.next] = [w.rand() < 0.5 ? -1 : 1, w.time + 0.4 + w.rand() * 0.8];
  if (f.stun > 0.3 && w.rand() < 0.3) m.poke = w.time + 0.4 + w.rand() * 0.8;
  if (o.swings !== m.swings && o.swing >= 0 && d < 3.1) {
    m.swings = o.swings;
    if (w.rand() < (o.chain === 2 ? 0.45 : 0.2)) [m.act, m.what] = [w.time + (o.chain === 2 ? 0.25 : 0.05) + w.rand() * 0.1, w.rand() < 0.4 ? 'guard' : 'roll'];
  }
  const now = m.act > 0 && w.time >= m.act;
  if (now) m.act = 0;
  const attack = w.time > m.poke && !now, want = bow ? 10 : attack ? 1.4 : 3.3, go = d > want + 0.3 ? 1 : d < want - 0.5 ? -1 : 0, side = go ? 0.3 : 0.8;
  const speed = arrowSpeed(drawn(f)), p = bow ? lead(f, o, speed) : o;
  Object.assign(f.input, {
    mx: ux * go + uz * m.side * side, mz: uz * go - ux * m.side * side, face: Math.atan2(p.x - f.x, p.z - f.z) + (bow ? (w.rand() - 0.5) * 0.09 : 0), aim: aimAt(d, C.chest - C.weapons.bow.chest, speed),
    attack: w.time > m.seen && (bow ? d < 30 && f.draw < 0.75 : attack && d < 2.9), roll: now && m.what === 'roll', guard: now && m.what === 'guard', jump: false,
  });
};

test('같은 장비의 사람(흉내) 상대로 노멀 봇 승률 40~60%(모의 200판), 이지 봇은 더 쉽다', () => {
  const rate = (skill: Skill) => {
    let [wins, games] = [0, 0];
    for (let i = 0; i < 200; i++) {
      const weapon: Weapon = i % 2 ? 'bow' : 'sword', tier = 1 + (i % 3);
      const bot = newFighter('bot', '봇', gear(tier, weapon), { x: 0, z: -8 }, 0, true), man = newFighter('man', '사람', gear(tier, weapon), { x: 0, z: 8 }, 0);
      const w = world([bot, man], i + 11), brain = newBrain(0, skill), memo: Memo = { seen: -1, side: 1, next: 0, poke: 0, act: 0, what: 'roll', swings: 0 };
      for (let t = 0; t < 180 && bot.alive && man.alive; t += 1 / 20) botThink(w, bot, brain), human(w, man, bot, memo), stepWorld(w, 1 / 20);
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
}, 30_000);
