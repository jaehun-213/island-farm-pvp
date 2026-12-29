import { expect, test } from 'vitest';
import E from '../data/enchants.json';
import fish from '../data/fish.json';
import ko from '../lang/ko.json';
import { storeGoods, storeItem, takeGoods, takeItem } from './bank';
import { aimTo, chestAt, idle, newFighter, stepWorld, type Fighter } from './combat';
import { dropOnDeath, pickUp, receive } from './drop';
import { gear, world } from './duel';
import { bonus, costOf, enchant, enchantOf, enchantsFor, openSlots, readSlot, refusal, strip, type EnchantId } from './enchant';
import { newFarm, type Item } from './farm';
import { armOfTier, bodyOf, buyItem, damage, equipItem, sellItem, sellPriceOf, slotOf, stats, unequip } from './items';
import { sellAll } from './shop';

const all = Object.keys(E.list) as EnchantId[];
const rich = () => {
  const f = newFarm(0);
  f.money = 1e8;
  f.inventory = { shard: 999, date: 500, cactus: 500, pepper: 500, yam: 500, berry: 500, cabbage: 500 };
  return f;
};
const owned = (f: ReturnType<typeof newFarm>, kind: Item['kind'], tier: 1 | 2 | 3 = 3) => { const it = buyItem(f, kind, tier)!; equipItem(f, it.id); return it; };

test('기술 9종·능력치 5종이 세 단계씩 있고, 단계가 오를수록 세고, 이름과 설명이 있다', () => {
  expect([all.filter((id) => !enchantOf(id).power).length, all.filter((id) => enchantOf(id).power).length]).toEqual([9, 5]);
  for (const id of all) {
    const { by } = enchantOf(id);
    expect(by.length === 3 && by[0] < by[1] && by[1] < by[2], id).toBe(true);
    expect(ko.enchants[id][1]).toContain('#');
  }
  expect(enchantsFor('sniper')).toEqual(enchantsFor('pistol'));
  expect([enchantsFor('rifle').length, enchantsFor('knife').length, enchantsFor('top').length, enchantsFor('pants').length]).toEqual([6, 3, 3, 3]);
});

test('값: 돈·조각·작물. 능력치 인챈트는 돈 5배, 조각과 작물 3배', () => {
  expect([1, 2, 3].map((l) => costOf('kick', l))).toEqual([{ money: 2000, shards: 1, crops: [] }, { money: 15000, shards: 3, crops: [['desert', 20]] }, { money: 80000, shards: 8, crops: [['volcano', 20], ['polar', 10]] }]);
  expect([1, 2, 3].map((l) => costOf('might', l))).toEqual([{ money: 10000, shards: 3, crops: [] }, { money: 75000, shards: 9, crops: [['desert', 60]] }, { money: 400000, shards: 24, crops: [['volcano', 60], ['polar', 30]] }]);
});

test('붙이면 값을 딱 그만큼 내고(작물은 그 땅 것 아무거나, 싼 것부터), 단계를 올리면 새 값을 모두 낸다', () => {
  const f = newFarm(0), it = owned(Object.assign(f, { money: 57_000 }), 'rifle');
  f.inventory = { shard: 4, date: 12, cactus: 9, wheat: 5 };
  expect(enchant(f, it.id, 0, 'kick', 1)).toBe(true);
  expect(enchant(f, it.id, 0, 'kick', 2)).toBe(true);
  expect([f.money, f.inventory, it.slots]).toEqual([0, { shard: 0, date: 0, cactus: 1, wheat: 5 }, ['kick:2', null, null]]);
});

test('같은 효과 두 번, 잠긴 칸, 맞지 않는 효과, 능력치 두 개, 낮은 단계, 모자란 값은 거절되고 아무것도 줄지 않는다', () => {
  const f = rich(), it = owned(f, 'rifle', 2), knife = owned(f, 'knife');
  enchant(f, it.id, 0, 'might', 2);
  const before = JSON.stringify(f), no = (slot: number, id: EnchantId, level: number, item = it) => { expect(enchant(f, item.id, slot, id, level)).toBe(false); return refusal(f, item, slot, id, level); };
  expect([no(1, 'might', 3), no(2, 'kick', 1), no(-1, 'kick', 1), no(1, 'sharp', 1), no(1, 'solid', 1), no(0, 'kick', 1, knife), no(1, 'vital', 1), no(1, 'rapid', 3), no(0, 'might', 1), no(0, 'might', 2), no(0, 'kick', 1), no(1, 'kick', 4)])
    .toEqual(['twice', 'locked', 'locked', 'wrong', 'wrong', 'wrong', 'power', 'power', 'level', 'level', 'full', 'wrong']);
  expect(JSON.stringify(f)).toBe(before);
  for (const lack of [{ money: 79_999 }, { inventory: { ...f.inventory, shard: 7 } }, { inventory: { ...f.inventory, pepper: 0, yam: 19, dragon: 0 } }, { inventory: { ...f.inventory, berry: 4, cabbage: 5, iceflower: 0 } }]) {
    const poor = { ...f, ...lack };
    expect([enchant(poor, it.id, 1, 'mag', 3), refusal(poor, it, 1, 'mag', 3)]).toEqual([false, 'poor']);
  }
  expect(enchant(f, it.id, 1, 'mag', 3)).toBe(true);
  expect([1, 2, 3].map((tier) => openSlots({ ...it, tier: tier as 1 }))).toEqual([1, 2, 3]);
});

test('붙이고 떼거나 갈아입어도 능력치가 정확히 원래대로 돌아오고, 떼기는 무료이며 돌려받는 것이 없다', () => {
  const f = rich(), kinds = [owned(f, 'smg'), owned(f, 'knife'), owned(f, 'top'), owned(f, 'pants')], plain = JSON.stringify(stats(f));
  for (const it of kinds) for (const id of enchantsFor(it.kind)) for (const level of [1, 2, 3]) {
    expect(enchant(f, it.id, 1, id, level)).toBe(true);
    expect(JSON.stringify(stats(f)), id).not.toBe(plain);
    const on = JSON.stringify(stats(f)), had = [f.money, f.inventory.shard];
    unequip(f, slotOf(it.kind));
    equipItem(f, it.id);
    expect(JSON.stringify(stats(f))).toBe(on);
    strip(f, it.id, 1);
    expect([f.money, f.inventory.shard]).toEqual(had);
    expect(JSON.stringify(stats(f))).toBe(plain);
  }
  expect(strip(f, kinds[0].id, 1)).toBe(false); // 빈 칸
});

test('효과가 적힌 크기대로 듣는다. 탄창은 올림이다', () => {
  const at = (id: EnchantId) => enchantOf(id).by[2], g = armOfTier('smg', 1), on = (...s: string[]) => armOfTier('smg', 1, s);
  expect(on('mag:1').gun!.mag).toBe(Math.ceil(g.gun!.mag * (1 + E.list.mag.by[0])));
  expect(on('kick:3').gun!.kick[0]).toBeCloseTo(g.gun!.kick[0] * (1 - at('kick')));
  expect(on('barrel:3').gun!.range).toEqual([g.gun!.range[0] * (1 + at('barrel')), ...g.gun!.range.slice(1)]);
  expect(on('rapid:3').gun!.rate).toBeCloseTo(g.gun!.rate * (1 + at('rapid')));
  expect(on('vital:3').gun!.head).toBeCloseTo(g.gun!.head * (1 + at('vital')));
  const k = armOfTier('knife', 1), l = armOfTier('knife', 1, ['reach:3', 'swift:3']);
  expect([l.reach, l.cooldown]).toEqual([k.reach * (1 + at('reach')), k.cooldown * (1 - at('swift'))]);
  expect(bodyOf(3, ['helm:3', 'ward:3', 'brace:3', 'knee:3'])).toEqual({ ...bodyOf(3), head: 1 - at('helm'), blade: 1 - at('ward'), sway: 1 - at('brace'), heavy: 1 - at('knee') });
  expect(damage(100, 100, 46) * bodyOf(46, ['solid:3', 'solid:3']).guard).toBeCloseTo(damage(100, 100, 46 + 2 * at('solid'))); // 상의와 하의에 하나씩
  // 망가졌거나 없어진 효과는 빈 칸으로 본다
  expect([null, 'x', 'mag', 'mag:9', 'nope:1', 'reload:3'].map(readSlot)).toEqual([null, null, null, null, null, null]);
  expect(bonus(['mag:9', null], 'mag')).toBe(0);
});

test('싸움에서: 위력 4%는 피해 4%만큼만 세고(반올림으로 부풀지 않고), 덧판은 앞에서 맞은 칼 피해를 줄인다', () => {
  const fire = (on: string[], armor: string[] = [], seconds = 0.3) => {
    const a = newFighter('a', 'A', gear(3, 'smg', 'knife', { main: on, armor }), { x: 0, z: 0 }, 0), b = newFighter('b', 'B', gear(3), { x: 0, z: 5 }, 0), w = world([a, b]);
    const act = (f: Fighter, o: Partial<Fighter['input']>) => Object.assign(f.input, idle(), o);
    for (let i = 0; i < seconds * 60; i++) { const [face, aim] = aimTo(a, chestAt(b)); act(a, { face, aim, attack: true, zoom: true }); act(b, {}); stepWorld(w, 1 / 60); }
    return { a, b };
  };
  const plain = 100 - fire([]).b.hp;
  expect(Number.isInteger(plain)).toBe(true);
  expect((100 - fire(['might:3']).b.hp) / plain).toBeCloseTo(1 + E.list.might.by[2], 5);
  // 투구는 머리 피해만, 덧판은 앞에서 맞은 칼 피해만 줄인다
  const stab = (armor: string[], face = Math.PI) => {
    const a = newFighter('a', 'A', gear(3), { x: 0, z: 0 }, 0), b = newFighter('b', 'B', gear(3, 'rifle', 'pistol', { armor }), { x: 0, z: 1.2 }, face), w = world([a, b]);
    for (let i = 0; i < 60 && b.hp === 100; i++) { const [f, aim] = aimTo(a, chestAt(b)); Object.assign(a.input, idle(), { face: f, aim, slot: 1, attack: true }); Object.assign(b.input, idle(), { face }); stepWorld(w, 1 / 60); }
    return 100 - b.hp;
  };
  expect(stab(['ward:3']) / stab([])).toBeCloseTo(1 - E.list.ward.by[2]);
  expect(stab(['helm:3'])).toBe(stab([]));
});

test('인챈트 값은 팔 때 쳐 주지 않고, 조각은 팔리지 않으며 맡기고 찾을 수 있다', () => {
  const f = rich(), it = owned(f, 'rifle'), pay = sellPriceOf(it);
  enchant(f, it.id, 0, 'might', 3);
  unequip(f, 'main');
  storeItem(f, it.id);
  takeItem(f, it.id);
  expect(f.items[0].slots[0]).toBe('might:3');
  expect(sellItem(f, it.id)).toBe(pay);
  const n = f.inventory.shard;
  expect([sellAll(f, 'shard'), f.inventory.shard]).toEqual([0, n]);
  expect([storeGoods(f, 'shard'), f.inventory.shard, takeGoods(f, 'shard'), f.inventory.shard]).toEqual([n, undefined, n, n]);
  expect(fish.table.at(-1)!.id).toBe(E.shard);
});

test('쓰러지면 인챈트가 붙은 채로 조각과 함께 떨어뜨리고, 둘이 동시에 주워도 한 사람만 그대로 갖는다', () => {
  const f = rich(), it = owned(f, 'sniper');
  enchant(f, it.id, 0, 'might', 3);
  enchant(f, it.id, 1, 'barrel', 2);
  const shards = f.inventory.shard, d = dropOnDeath(f, 'normal', { x: 0, z: 0 }, 0, 'd')!, [a, b] = [newFarm(0), newFarm(0)];
  for (const [who, g] of [['a', a], ['b', b]] as const) { const loot = pickUp(d, who, 1); if (loot) receive(g, loot); }
  expect([f.items.length, a.items.length, b.items.length]).toEqual([0, 1, 0]);
  expect([a.items[0].slots, a.inventory.shard, b.inventory.shard]).toEqual([['might:3', 'barrel:2', null], shards, undefined]);
  expect(stats(a).arms[0].boost).toBe(1 + E.list.might.by[2]);
});
