import { expect, test } from 'vitest';
import crops from '../data/crops.json';
import items from '../data/items.json';
import pvp from '../data/pvp.json';
import { newFarm, type Farm, type Item } from './farm';
import { buyItem, damage, equipItem, fullDefense, priceOf, renew, sellItem, stats, unequip } from './items';
import { deposit, storeGoods, storeItem, takeGoods, takeItem, withdraw } from './bank';
import { plainFace } from './heroes';
import { dropOnDeath, receive } from './drop';

test('장비 가격 1,000 / 8,000 / 40,000원, 추가 효과 칸 3개는 비어 있다', () => {
  const f = newFarm(0);
  f.money = 49000;
  expect(buyItem(f, 'rifle', 1)).toMatchObject({ kind: 'rifle', tier: 1, slots: [null, null, null] });
  buyItem(f, 'sniper', 2);
  buyItem(f, 'top', 3);
  buyItem(f, 'pants', 3);
  expect(f.money).toBe(0);
  expect(buyItem(f, 'rifle', 1)).toBeNull(); // 돈이 모자라면 못 산다
  expect(new Set(f.items.map((i) => i.id)).size).toBe(4);
});

test('입고 벗으면 능력치가 정확히 원래대로', () => {
  const f = newFarm(0);
  f.money = 99999;
  const bare = stats(f);
  const s = buyItem(f, 'rifle', 2)!, a = buyItem(f, 'top', 1)!, c = buyItem(f, 'pants', 1)!, b = buyItem(f, 'sniper', 3)!;
  const k = buyItem(Object.assign(f, { money: 1000 }), 'knife', 1)!;
  for (const i of [s, a, c, k]) equipItem(f, i.id);
  expect(stats(f)).toMatchObject({ arms: [{ kind: 'rifle', tier: 2, attack: 106 }, { kind: 'knife', tier: 1, attack: 100 }], defense: 25 });
  equipItem(f, b.id); // 주무기는 하나만
  expect(stats(f).arms[0]).toMatchObject({ kind: 'sniper', attack: 117 });
  for (const x of ['main', 'sub', 'top', 'pants'] as const) unequip(f, x);
  expect(stats(f)).toEqual(bare);
  expect(bare.arms.map((x) => [x.kind, x.tier])).toEqual([['pistol', 0], ['knife', 0]]); // 빈손이어도 낡은 권총과 주머니칼은 있다
});

test('활과 검이 있던 저장은 돌격소총과 칼로 바뀌고, 입던 자리·등급·값이 그대로다', () => {
  const f = newFarm(0), old = (id: string, kind: string, tier: 1 | 2 | 3) => ({ id, kind, tier, slots: [null, null, null] }) as unknown as Item;
  f.items = [old('i1', 'bow', 3), old('i2', 'armor', 1)];
  f.storage.items = [old('i3', 'sword', 2)];
  f.equip = { weapon: 'i1', armor: 'i2' } as typeof f.equip;
  renew(renew(f));
  expect(f.equip).toEqual({ main: 'i1', top: 'i2', pants: 'i4' });
  expect([f.items[0], f.storage.items[0]]).toMatchObject([{ kind: 'rifle', tier: 3 }, { kind: 'knife', tier: 2 }]);
});

test('갑옷이 한 벌이던 저장은 같은 등급의 상의·하의로 나뉘고, 방어력·값·인챈트가 그대로다(쉬는 캐릭터와 보관함도)', () => {
  const f = newFarm(0), old = (id: string, tier: 1 | 2 | 3, slots: (string | null)[]) => ({ id, kind: 'armor', tier, slots }) as unknown as Item, face = plainFace;
  f.items = [old('i1', 3, ['solid:3', 'nimble:2', 'sea:1'])];
  f.storage.items = [Object.assign(old('i2', 2, ['aid:1', null, null]), { found: true })];
  f.heroes = [{ name: '가', face, equip: {}, skin: null }, { name: '나', face, equip: { armor: 'i1' } as Farm['equip'], skin: null }];
  f.equip = { armor: 'i1' } as Farm['equip'];
  renew(renew(f));
  expect(f.items).toEqual([{ id: 'i1', kind: 'top', tier: 3, slots: ['solid:3', 'nimble:2', 'sea:1'] }, { id: 'i3', kind: 'pants', tier: 3, slots: [null, null, null] }]); // 능력으로 옮긴 인챈트는 settle이 값을 돌려주고 비운다
  expect(f.storage.items).toMatchObject([{ id: 'i2', kind: 'top', tier: 2, found: true, slots: ['aid:1', null, null] }, { id: 'i4', kind: 'pants', tier: 2, found: true, slots: [null, null, null] }]);
  expect([f.equip, f.heroes[1].equip]).toEqual([{ top: 'i1', pants: 'i3' }, { top: 'i1', pants: 'i3' }]);
  expect(stats(f)).toMatchObject({ defense: 46, top: 3, pants: 3 });
  expect(([1, 2, 3] as const).map((t) => [fullDefense(t), priceOf(t, 'top') + priceOf(t, 'pants')])).toEqual([[25, 1000], [33, 8000], [46, 40000]]);
});

test('장비 차이: 3등급이 1등급을 때려도 맨몸 대결의 1.5배를 넘게 유리하지 않다', () => {
  const [lo, hi] = [items.tiers[0], items.tiers[2]];
  const edge = damage(20, hi.attack, fullDefense(1)) / damage(20, lo.attack, fullDefense(3));
  expect(edge).toBeGreaterThan(1.2);
  expect(edge).toBeLessThan(1.5);
});

test('방어력이 100이면 피해가 절반이고, 아무리 높아도 0이 되지 않는다', () => {
  expect(damage(100, 100, 100)).toBe(50);
  expect(damage(8, 100, 100000)).toBeGreaterThan(0);
});

test('은행: 맡기고 찾아도 소지금+은행 합계는 늘 같고, 있는 것보다 많이 옮길 수 없다', () => {
  const f = newFarm(0);
  f.money = 12345;
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1000; i++) {
    (r() < 0.5 ? deposit : withdraw)(f, Math.floor(r() * 20000) - 1000);
    expect(f.money + f.bank).toBe(12345);
    expect(f.money).toBeGreaterThanOrEqual(0);
    expect(f.bank).toBeGreaterThanOrEqual(0);
  }
  const had = f.money;
  expect(deposit(f, 1e9)).toBe(had);
  expect([f.money, f.bank]).toEqual([0, 12345]);
  expect(withdraw(f, 12345.7)).toBe(12345); // 원 단위만
});

test('입지 않은 장비만 산 값의 절반에 판다', () => {
  const f = newFarm(0);
  f.money = 9000;
  const s = buyItem(f, 'rifle', 2)!, a = buyItem(f, 'top', 1)!;
  equipItem(f, a.id);
  expect(sellItem(f, a.id)).toBe(0); // 입은 것은 못 판다
  expect(sellItem(f, s.id)).toBe(8000 * items.sellRate);
  expect(f.money).toBe(4400);
  expect(f.items.map((i) => i.id)).toEqual([a.id]);
});

test('봇에게서 주운 장비는 훨씬 싸게 팔리고, 보관함·떨어뜨림을 거쳐도 비싸지지 않는다. 노멀에서 주워 팔기가 농사를 넘지 않는다', () => {
  const f = newFarm(0);
  receive(f, { items: [{ id: 'b', kind: 'rifle', tier: 2, slots: [null, null, null], found: true }], goods: {}, money: 0 });
  unequip(f, 'main');
  storeItem(f, f.items[0].id);
  takeItem(f, f.storage.items[0].id);
  equipItem(f, f.items[0].id);
  receive(f, dropOnDeath(f, 'normal', { x: 0, z: 0 }, 0, 'd')!.loot);
  unequip(f, 'main');
  const before = f.money;
  expect(sellItem(f, f.items[0].id)).toBe(8000 * items.foundRate);
  expect(f.money).toBe(before + 400);
  // 봇 하나가 떨어뜨리는 장비의 평균 값 × 1분에 2명 × 60분 < 무인도 꽉 찬 호박밭 33칸의 1시간 수입 × 1.5
  const [lo, hi] = pvp.bots.tier.normal, mean = (items.tiers[lo - 1].price + items.tiers[hi - 1].price) / 2;
  expect(mean * 2 * pvp.botRate * items.foundRate * 120).toBeLessThan((crops.pumpkin.sellPrice * 3600 / crops.pumpkin.growSeconds) * 33 * 1.5);
});

test('보관함: 맡기고 찾아도 장비·조각 개수는 그대로, 작물·물고기는 못 맡기고(예전에 맡긴 것은 찾는다), 입은 것은 못 맡기고, 노멀에서 쓰러져도 보관함은 안전', () => {
  const f = newFarm(0);
  f.money = 2000;
  const s = buyItem(f, 'rifle', 1)!, a = buyItem(f, 'top', 1)!;
  equipItem(f, a.id);
  f.inventory = { shard: 5, goldfish: 1 };
  expect(storeItem(f, a.id)).toBe(false);
  expect(storeItem(f, s.id)).toBe(true);
  expect([storeGoods(f, 'shard', 3), storeGoods(f, 'shard'), storeGoods(f, 'goldfish')]).toEqual([3, 2, 0]);
  f.storage.goods.wheat = 5;
  expect(f.storage).toEqual({ items: [s], goods: { shard: 5, wheat: 5 } });
  const d = dropOnDeath(f, 'normal', { x: 0, z: 0 }, 0, 'd')!;
  expect(d.loot.items).toEqual([a]);
  expect(d.loot.goods).toEqual({ goldfish: 1 });
  expect(f.storage).toEqual({ items: [s], goods: { shard: 5, wheat: 5 } });
  expect(takeItem(f, s.id)).toBe(true);
  expect([takeGoods(f, 'wheat', 2), takeGoods(f, 'wheat'), takeGoods(f, 'shard')]).toEqual([2, 3, 5]);
  expect(f.items).toEqual([s]);
  expect(f.inventory).toEqual({ wheat: 5, shard: 5 });
  expect(f.storage).toEqual({ items: [], goods: {} });
  buyItem(Object.assign(f, { money: 1000 }), 'sniper', 1);
  storeItem(f, s.id);
  expect(new Set([...f.items, ...f.storage.items].map((i) => i.id)).size).toBe(2); // 번호가 겹치지 않는다
});
