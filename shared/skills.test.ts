import { expect, test } from 'vitest';
import C from '../data/combat.json';
import crops from '../data/crops.json';
import S from '../data/skills.json';
import ko from '../lang/ko.json';
import { harvest, newFarm, type Farm } from './farm';
import { chances, goldWidth } from './fish';
import { addHero, plainFace, useHero } from './heroes';
import { bodyOf, stats } from './items';
import { choices, gain, learn, priceOfSkill, reachable, settle, skillIds, skillOf, skillsOf, total, type SkillId } from './skills';
import { worth } from './shop';

const start = (money = 1e9) => { const f = newFarm(0); addHero(f, '노을', plainFace); f.money = money; return f; };
const walk = (f: Farm, path: SkillId[]) => path.every((id) => learn(f, id));

test('나무: 첫 줄은 5가지, 그 뒤로는 늘 다음 줄의 2~5가지로 이어지고, 어디서 시작해도 끝까지 가며, 갈수록 비싸다', () => {
  expect(choices([])).toHaveLength(5);
  for (const id of skillIds) {
    const { step, next, gives } = skillOf(id);
    if (step === S.prices.length) expect(next, id).toEqual([]);
    else expect(next.length >= 2 && next.length <= 5 && next.every((n) => skillOf(n).step === step + 1), id).toBe(true);
    if (step > 1) expect(skillIds.some((p) => skillOf(p).next.includes(id)), id).toBe(true);
    expect(ko.skills[id]).toBeTruthy();
    for (const g of Object.keys(gives)) expect(ko.gains[g as 'hp']).toContain('#');
  }
  for (let k = 1; k < S.prices.length; k++) expect(S.prices[k]).toBeGreaterThan(S.prices[k - 1]);
});

test('배우기: 이어진 것만, 돈이 있을 때만, 한 줄에 하나만 배우고, 지나온 갈래는 닫힌다', () => {
  const f = start(S.prices[0] + S.prices[1]);
  expect(learn(f, 'medic')).toBe(false); // 첫 줄부터
  expect([learn(f, 'body'), learn(f, 'farm'), learn(f, 'body'), learn(f, 'reap')]).toEqual([true, false, false, false]);
  expect([learn(f, 'medic'), f.money, skillsOf(f)]).toEqual([true, 0, ['body', 'medic']]);
  expect([learn(f, 'vigor'), priceOfSkill('vigor')]).toEqual([false, S.prices[2]]); // 돈이 모자란다
  const open = reachable(skillsOf(f));
  expect([open.has('titan'), open.has('lord'), open.has('breath')]).toEqual([true, false, false]);
  expect(learn(newFarm(0), 'farm')).toBe(false); // 캐릭터를 만들기 전
});

test('캐릭터마다 따로 배우고, 바꾸면 그 캐릭터의 능력만 듣는다', () => {
  const f = start(), plain = JSON.stringify(stats(f));
  expect(walk(f, ['body', 'medic', 'vigor', 'iron', 'titan'])).toBe(true);
  expect(choices(skillsOf(f))).toEqual([]);
  const strong = JSON.stringify(stats(f));
  expect(strong).not.toBe(plain);
  addHero(f, '파도', plainFace);
  useHero(f, 1);
  expect([JSON.stringify(stats(f)), skillsOf(f)]).toEqual([plain, []]);
  useHero(f, 0);
  expect(JSON.stringify(stats(f))).toBe(strong);
});

test('적힌 크기대로 듣는다: 농사·낚시·결투', () => {
  const farmer = start(), grown = crops.wheat.growSeconds * 1000, more = 0.05;
  learn(farmer, 'farm');
  expect([gain(farmer, 'harvest'), harvest(farmer, 0, grown, 'home', more - 0.01), harvest(farmer, 1, grown, 'home', more + 0.01)]).toEqual([more, 2, 1]);
  learn(farmer, 'trade');
  expect([worth(farmer, 'wheat', 100), worth(farmer, 'minnow', 100), worth(newFarm(0), 'wheat', 100)]).toEqual([Math.floor(700 * (1 + gain(farmer, 'sell')) + 1e-6), 500, 700]);
  expect(goldWidth(1, 0.3)).toBeCloseTo(goldWidth(1) * 1.3);
  const luck = total(['fish', 'eye', 'pearl', 'jewel', 'sea']).rare!, all = chances(2, 'home', luck);
  expect(all.reduce((n, c) => n + c.chance, 0)).toBeCloseTo(100);
  expect(all.find((c) => c.id === 'shard')!.chance).toBe(chances(0).find((c) => c.id === 'shard')!.chance); // 조각은 늘 2%
  expect(all.every((c) => c.chance >= 0)).toBe(true);
  expect(bodyOf(0, [], { hp: 5, roll: 0.1, pack: 0.25, kill: 4, stride: 0.1, run: 0.02 })).toEqual({ ...bodyOf(), hp: 105, roll: C.roll.cooldown * 0.9, pack: Math.round(C.packs.heal * 1.25), kill: C.killHeal + 4, stride: C.stroll * 1.12 });
  expect(newFarm(0).settled).toBe(true);
});

test('예전 저장: 스킨 값과 능력으로 옮긴 인챈트에 낸 것을 한 번만 돌려주고, 옷과 다른 인챈트는 그대로다', () => {
  const f = newFarm(0);
  Object.assign(f, { money: 0, settled: false, skins: ['farmer', 'pirate'], skin: 'pirate' });
  f.items = [{ id: 'i1', kind: 'rifle', tier: 3, slots: ['reload:2', 'might:3', null] }];
  f.storage.items = [{ id: 'i2', kind: 'top', tier: 3, slots: ['tough:1', null, null] }];
  expect(settle(f)).toEqual({ money: 5000 + 30000 + 2000 + 15000 + 10000, shards: 1 + 3 + 3 });
  expect([f.money, f.inventory.shard, f.inventory.date]).toEqual([62000, 7, 20]);
  expect([f.items[0].slots, f.storage.items[0].slots, f.skins, f.skin]).toEqual([[null, 'might:3', null], [null, null, null], ['farmer', 'pirate'], 'pirate']);
  expect([settle(f), f.money]).toEqual([{ money: 0, shards: 0 }, 62000]);
});
