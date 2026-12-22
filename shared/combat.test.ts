import { expect, test } from 'vitest';
import items from '../data/items.json';
import { aimAt, lead, newFighter, stepWorld, type Fighter, type Weapon, type World } from './combat';
import { botThink, newBrain, type Brain } from './bot';
import { arenaLayout, rand } from './place';

const gear = (tier: number, weapon: Weapon) => ({ attack: items.tiers[tier - 1].attack, defense: items.tiers[tier - 1].defense, weapon });
const world = (fighters: Fighter[], seed = 1, peace = false): World => ({ fighters, arrows: [], blocks: [], limit: 40, time: 0, peace, rand: rand(seed) });
const face = (a: Fighter, b: Fighter) => Math.atan2(b.x - a.x, b.z - a.z);

// 두 사람이 마주 서서 쉬지 않고 공격할 때 한쪽이 쓰러지기까지 걸린 시간
const duel = (tier: number, weapon: Weapon, gap: number, seed: number) => {
  const a = newFighter('a', 'A', gear(tier, weapon), { x: 0, z: 0 }, 0), b = newFighter('b', 'B', gear(tier, weapon), { x: 0, z: gap }, 0);
  const w = world([a, b], seed);
  for (let t = 0; t < 30; t += 1 / 30) {
    for (const [f, o] of [[a, b], [b, a]]) Object.assign(f.input, { face: face(f, o), aim: 0.02, attack: true });
    if (stepWorld(w, 1 / 30).some((e) => e.type === 'kill')) return w.time;
  }
  return Infinity;
};

test('같은 등급끼리 쉬지 않고 싸우면 평균 5~8초에 쓰러진다(모의 100회씩)', () => {
  for (const tier of [1, 2, 3]) for (const [weapon, gap] of [['sword', 1.5], ['bow', 10]] as const) {
    const times = Array.from({ length: 100 }, (_, i) => duel(tier, weapon, gap, i + 1));
    const avg = times.reduce((s, t) => s + t, 0) / times.length;
    expect(avg, `${tier}등급 ${weapon}`).toBeGreaterThanOrEqual(5);
    expect(avg, `${tier}등급 ${weapon}`).toBeLessThanOrEqual(8);
  }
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
    Object.assign(a.input, { face: 0, aim: 0.03, attack: true });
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

// 봇 여럿을 PvP 섬에 풀어 놓고 오래 돌려 본다
const arenaRun = (seconds: number, seed: number) => {
  const map = arenaLayout(0.3);
  const fighters = map.spawns.slice(0, 6).map((s, i) => newFighter(`b${i}`, `봇${i}`, gear(1 + (i % 3), i % 2 ? 'bow' : 'sword'), s, 0, true));
  const w: World = { fighters, arrows: [], blocks: map.blocks, limit: map.size / 2 - 0.3, time: 0, peace: false, rand: rand(seed) };
  const brains = new Map<string, Brain>(fighters.map((f) => [f.id, newBrain(0)]));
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
      const wants = f.alive && (f.input.mx || f.input.mz);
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

// 사람 흉내: 다가가서 준비되면 친다(0.25초 반응), 가끔 옆으로 돌고, 상대가 휘두르면 가끔 구른다
const human = (w: World, f: Fighter, o: Fighter, memo: { seen: number; side: number; next: number }) => {
  const d = Math.hypot(o.x - f.x, o.z - f.z), [ux, uz] = [(o.x - f.x) / d, (o.z - f.z) / d];
  if (memo.seen < 0) memo.seen = w.time + w.rand() * 0.2; // 반응 0.2~0.4초
  if (w.time > memo.next) [memo.side, memo.next] = [w.rand() < 0.5 ? -1 : 1, w.time + 0.5 + w.rand()];
  const want = f.weapon === 'bow' ? 10 : 1.4, go = d > want + 0.3 ? 1 : d < want - 0.5 ? -1 : 0, side = go ? 0 : 0.8;
  const p = f.weapon === 'bow' ? lead(f, o) : o;
  Object.assign(f.input, {
    mx: ux * go + uz * memo.side * side, mz: uz * go - ux * memo.side * side, face: Math.atan2(p.x - f.x, p.z - f.z), aim: aimAt(d, 0) + (w.rand() - 0.5) * 0.04,
    attack: w.time - memo.seen > 0.2 && d < (f.weapon === 'bow' ? 30 : 2), roll: o.swing >= 0 && d < 2.6 && w.rand() < 0.06, jump: false,
  });
};

test('같은 장비의 사람(흉내) 상대로 봇 승률 40~60%(모의 200판)', () => {
  let wins = 0, games = 0;
  for (let i = 0; i < 200; i++) {
    const weapon: Weapon = i % 2 ? 'bow' : 'sword', tier = 1 + (i % 3);
    const bot = newFighter('bot', '봇', gear(tier, weapon), { x: 0, z: -8 }, 0, true), man = newFighter('man', '사람', gear(tier, weapon), { x: 0, z: 8 }, 0);
    const w = world([bot, man], i + 11);
    const brain = newBrain(0), memo = { seen: -1, side: 1, next: 0 };
    for (let t = 0; t < 180 && bot.alive && man.alive; t += 1 / 20) {
      botThink(w, bot, brain);
      human(w, man, bot, memo);
      stepWorld(w, 1 / 20);
    }
    if (bot.alive !== man.alive) [games, wins] = [games + 1, wins + +bot.alive];
  }
  console.log('봇 승률', wins / games, games);
  expect(games).toBeGreaterThan(180);
  expect(wins / games).toBeGreaterThanOrEqual(0.4);
  expect(wins / games).toBeLessThanOrEqual(0.6);
});
