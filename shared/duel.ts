import { botThink, newBrain, type Skill } from './bot';
import { newFighter, stepWorld, type Fighter, type World } from './combat';
import type { Item } from './farm';
import { armOfTier, bodyOf, fullDefense, type Arm } from './items';
import { arenaLayout, rand } from './place';
import { total, type SkillId } from './skills';

// 균형 검사용 모의 대결(게임은 쓰지 않는다)
export type Kind = Arm['kind'];
export type Slots = Item['slots'];
export type Charms = { main?: Slots; sub?: Slots; armor?: Slots; skills?: SkillId[] }; // armor: 상의와 하의에 붙인 것을 모두, skills: 배운 능력
export const gear = (tier: number, main: Kind = 'rifle', sub: Kind = 'knife', on: Charms = {}) => ({
  arms: [armOfTier(main, tier, on.main, total(on.skills ?? [])), armOfTier(sub, tier, on.sub, total(on.skills ?? []))], defense: fullDefense(tier), body: bodyOf(fullDefense(tier), on.armor, total(on.skills ?? [])),
});
export const world = (fighters: Fighter[], seed = 1, peace = false): World => ({ fighters, blocks: [], limit: 40, time: 0, peace, rand: rand(seed) });

// 봇끼리 1대1로 여러 판 붙여 왼쪽이 이긴 비율을 잰다. 바위가 있는 진짜 섬에서 싸운다
export type Side = [tier: number, main: Kind, skill: Skill, sub?: Kind, on?: Charms];
const map = arenaLayout(0.3);
export const winRate = (a: Side, b: Side, n = 100) => {
  let [wins, games] = [0, 0];
  for (let i = 0; i < n; i++) {
    const r = rand(i + 91), from = map.spawns[i % 10], to = map.spawns[(i + 1 + Math.floor(r() * 3)) % 10];
    const make = (id: string, [tier, main, , sub, on]: Side, at: { x: number; z: number }) => newFighter(id, id, gear(tier, main, sub, on), at, 0, true);
    const x = make('x', a, i % 2 ? from : to), y = make('y', b, i % 2 ? to : from), w = world(i % 2 ? [x, y] : [y, x], i + 5), p = newBrain(0, a[2]), q = newBrain(0, b[2]);
    w.blocks = map.blocks;
    for (let t = 0; t < 120 && x.alive && y.alive; t += 1 / 20) botThink(w, x, p, 1 / 20), botThink(w, y, q, 1 / 20), stepWorld(w, 1 / 20);
    if (x.alive !== y.alive) [games, wins] = [games + 1, wins + +x.alive];
  }
  if (games <= n * 0.8) throw new Error(`승부가 난 판이 너무 적다: ${games}/${n}`);
  return wins / games;
};
export const fair = (a: Side, b: Side, n: number) => (winRate(a, b, n) + 1 - winRate(b, a, n)) / 2; // 시작 자리를 바꿔 두 번

// 인챈트 균형(명세 7-1단계). 총마다 가장 센 조합은 18가지를 모두 붙여 보고 고른 것이다. 보조무기와 갑옷도 Ⅲ단계로 꽉 채운다
const best: Record<string, string[]> = { rifle: ['might:3', 'mag:3', 'barrel:3'], smg: ['might:3', 'mag:3', 'barrel:3'], shotgun: ['might:3', 'barrel:3', 'mag:3'], sniper: ['might:3', 'barrel:3', 'mag:3'] };
export const full = (main: string): Charms => ({ main: best[main], sub: ['might:3', 'barrel:3', 'mag:3'], armor: ['solid:3', 'helm:3', 'ward:3', 'solid:3', 'brace:3', 'knee:3'] });
