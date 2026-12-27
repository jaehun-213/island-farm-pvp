import { expect, test } from 'vitest';
import { harvest, newFarm, plant, plow } from './farm';
import { buyRod, buySeed, sellAll, sellPrice } from './shop';

test('판매→돈 증가→씨앗 구매→심기가 한 흐름으로 된다', () => {
  const f = newFarm(0);
  f.money = 0;
  for (let i = 0; i < 9; i++) harvest(f, i, 120_000);
  f.inventory.salmon = 1;
  expect(sellAll(f, 'wheat')).toBe(9);
  expect(sellAll(f, 'salmon')).toBe(1);
  expect(f.money).toBe(9 * 7 + 90);
  expect(f.inventory.wheat).toBe(0);
  expect(buySeed(f, 'carrot')).toBe(true);
  expect(f.money).toBe(9 * 7 + 90 - 50);
  plow(f, 0);
  expect(plant(f, 0, 'carrot', 0)).toBe(true);
});

test('판매가: 작물 7/35/160, 물고기 5/12/30/90/400', () => {
  expect(['wheat', 'carrot', 'pumpkin'].map(sellPrice)).toEqual([7, 35, 160]);
  expect(['minnow', 'carp', 'bass', 'salmon', 'goldfish'].map(sellPrice)).toEqual([5, 12, 30, 90, 400]);
});

test('돈이 모자라면 못 사고, 없는 물건은 못 판다', () => {
  const f = newFarm(0);
  f.money = 199;
  expect(buySeed(f, 'pumpkin')).toBe(false);
  expect(sellAll(f, 'pumpkin')).toBe(0);
  expect(f.money).toBe(199);
});

test('낚싯대는 2,000원 → 1만 → 5만 → 30만 → 150만 원 순서로 한 단계씩, 6단계가 끝', () => {
  const f = newFarm(0);
  f.money = 11_999;
  expect(buyRod(f)).toBe(true);
  expect(f.rod).toBe(1);
  expect(f.money).toBe(9_999);
  expect(buyRod(f)).toBe(false);
  f.money = 10_000;
  expect(buyRod(f)).toBe(true);
  expect(f.rod).toBe(2);
  f.money = 1_850_000;
  expect([buyRod(f), buyRod(f), buyRod(f)]).toEqual([true, true, true]);
  expect([f.rod, f.money]).toEqual([5, 0]);
  f.money = 1e9;
  expect(buyRod(f)).toBe(false);
});

test('씨앗 여러 개를 한 번에 산다', () => {
  const f = newFarm(0);
  f.money = 200 * 8 - 1;
  expect(buySeed(f, 'pumpkin', 8)).toBe(false); // 여덟 개 값이 안 되면 하나도 사지 않는다
  f.money += 1;
  expect(buySeed(f, 'pumpkin', 8)).toBe(true);
  expect([f.money, f.seeds.pumpkin]).toEqual([0, 8]);
});
