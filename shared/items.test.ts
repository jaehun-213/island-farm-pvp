import { expect, test } from 'vitest';
import crops from '../data/crops.json';
import items from '../data/items.json';
import pvp from '../data/pvp.json';
import { newFarm } from './farm';
import { buyItem, damage, equipItem, sellItem, stats, unequip } from './items';
import { deposit, storeGoods, storeItem, takeGoods, takeItem, withdraw } from './bank';
import { dropOnDeath, receive } from './drop';

test('장비 가격 1,000 / 8,000 / 40,000원, 추가 효과 칸 3개는 비어 있다', () => {
  const f = newFarm(0);
  f.money = 49000;
  expect(buyItem(f, 'sword', 1)).toMatchObject({ kind: 'sword', tier: 1, slots: [null, null, null] });
  buyItem(f, 'bow', 2);
  buyItem(f, 'armor', 3);
  expect(f.money).toBe(0);
  expect(buyItem(f, 'sword', 1)).toBeNull(); // 돈이 모자라면 못 산다
  expect(new Set(f.items.map((i) => i.id)).size).toBe(3);
});

test('입고 벗으면 능력치가 정확히 원래대로', () => {
  const f = newFarm(0);
  f.money = 99999;
  const bare = stats(f);
  const s = buyItem(f, 'sword', 2)!, a = buyItem(f, 'armor', 1)!, b = buyItem(f, 'bow', 3)!;
  equipItem(f, s.id); equipItem(f, a.id);
  expect(stats(f)).toMatchObject({ attack: 19, defense: 25, weapon: 'sword' });
  equipItem(f, b.id); // 무기는 하나만
  expect(stats(f)).toMatchObject({ attack: 21, weapon: 'bow' });
  unequip(f, 'weapon'); unequip(f, 'armor');
  expect(stats(f)).toEqual(bare);
});

test('같은 등급끼리는 6~8대에 쓰러진다(변동 끝까지 포함)', () => {
  for (const t of items.tiers) for (const roll of [0, 0.5, 1]) {
    const hits = Math.ceil(items.hp / damage(t.attack, t.defense, roll));
    expect(hits).toBeGreaterThanOrEqual(6);
    expect(hits).toBeLessThanOrEqual(8);
  }
});

test('장비 차이: 3등급이 1등급을 때려도 맨몸 대결의 1.5배를 넘게 유리하지 않다', () => {
  const [lo, hi] = [items.tiers[0], items.tiers[2]];
  const edge = damage(hi.attack, lo.defense, 0.5) / damage(lo.attack, hi.defense, 0.5);
  expect(edge).toBeGreaterThan(1.2);
  expect(edge).toBeLessThan(1.5);
});

test('피해 변동은 ±10%, 방어력이 아무리 높아도 0이 되지 않는다', () => {
  expect(damage(100, 0, 0)).toBe(90);
  expect(damage(100, 0, 1)).toBe(110);
  expect(damage(100, 100, 0.5)).toBe(50);
  expect(damage(8, 100000, 0)).toBe(1);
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
  const s = buyItem(f, 'sword', 2)!, a = buyItem(f, 'armor', 1)!;
  equipItem(f, a.id);
  expect(sellItem(f, a.id)).toBe(0); // 입은 것은 못 판다
  expect(sellItem(f, s.id)).toBe(8000 * items.sellRate);
  expect(f.money).toBe(4000);
  expect(f.items.map((i) => i.id)).toEqual([a.id]);
});

test('봇에게서 주운 장비는 훨씬 싸게 팔리고, 보관함·떨어뜨림을 거쳐도 비싸지지 않는다. 노멀에서 주워 팔기가 농사를 넘지 않는다', () => {
  const f = newFarm(0);
  receive(f, { items: [{ id: 'b', kind: 'sword', tier: 2, slots: [null, null, null], found: true }], goods: {}, money: 0 });
  unequip(f, 'weapon');
  storeItem(f, f.items[0].id);
  takeItem(f, f.storage.items[0].id);
  equipItem(f, f.items[0].id);
  receive(f, dropOnDeath(f, 'normal', { x: 0, z: 0 }, 0, 'd')!.loot);
  unequip(f, 'weapon');
  const before = f.money;
  expect(sellItem(f, f.items[0].id)).toBe(8000 * items.foundRate);
  expect(f.money).toBe(before + 400);
  // 봇 하나가 떨어뜨리는 장비의 평균 값 × 1분에 2명 × 60분 < 무인도 꽉 찬 호박밭 33칸의 1시간 수입 × 1.5
  const [lo, hi] = pvp.bots.tier.normal, mean = (items.tiers[lo - 1].price + items.tiers[hi - 1].price) / 2;
  expect(mean * 2 * pvp.botRate * items.foundRate * 120).toBeLessThan((crops.pumpkin.sellPrice * 3600 / crops.pumpkin.growSeconds) * 33 * 1.5);
});

test('보관함: 맡기고 찾아도 장비·작물 개수는 그대로, 입은 것은 못 맡기고, 노멀에서 쓰러져도 보관함은 안전', () => {
  const f = newFarm(0);
  f.money = 2000;
  const s = buyItem(f, 'sword', 1)!, a = buyItem(f, 'armor', 1)!;
  equipItem(f, a.id);
  f.inventory = { wheat: 5, goldfish: 1 };
  expect(storeItem(f, a.id)).toBe(false);
  expect(storeItem(f, s.id)).toBe(true);
  expect(storeGoods(f, 'wheat')).toBe(5);
  expect(f.storage).toEqual({ items: [s], goods: { wheat: 5 } });
  const d = dropOnDeath(f, 'normal', { x: 0, z: 0 }, 0, 'd')!;
  expect(d.loot.items).toEqual([a]);
  expect(d.loot.goods).toEqual({ goldfish: 1 });
  expect(f.storage).toEqual({ items: [s], goods: { wheat: 5 } });
  expect(takeItem(f, s.id)).toBe(true);
  expect(takeGoods(f, 'wheat')).toBe(5);
  expect(f.items).toEqual([s]);
  expect(f.inventory).toEqual({ wheat: 5 });
  expect(f.storage).toEqual({ items: [], goods: {} });
  buyItem(Object.assign(f, { money: 1000 }), 'bow', 1);
  storeItem(f, s.id);
  expect(new Set([...f.items, ...f.storage.items].map((i) => i.id)).size).toBe(2); // 번호가 겹치지 않는다
});
