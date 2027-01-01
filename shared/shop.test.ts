import { expect, test } from 'vitest';
import { autoHarvest } from './auto';
import { type CropId, harvest, newFarm, plant, plow } from './farm';
import { buyRod, buySeed, buyShard, sell, sellPrice, sellSeed, shardCost } from './shop';

test('판매→돈 증가→씨앗 구매→심기가 한 흐름으로 된다', () => {
  const f = newFarm(0);
  f.money = 0;
  for (let i = 0; i < 9; i++) harvest(f, i, 120_000);
  f.inventory.salmon = 1;
  expect(sell(f, 'wheat')).toBe(9);
  expect(sell(f, 'salmon')).toBe(1);
  expect(f.money).toBe(9 * 7 + 120);
  expect(f.inventory.wheat).toBe(0);
  f.inventory.carrot = 5;
  expect([sell(f, 'carrot', 2), f.inventory.carrot, sell(f, 'carrot', 99), sell(f, 'carrot', 1)]).toEqual([2, 3, 3, 0]); // 고른 개수만큼만
  f.money -= 5 * 35;
  expect(buySeed(f, 'carrot')).toBe(true);
  expect(f.money).toBe(9 * 7 + 120 - 50);
  plow(f, 0);
  expect(plant(f, 0, 'carrot', 0)).toBe(true);
});

test('남은 씨앗은 고른 만큼 산 값의 절반에 팔리고, 사서 되팔아 돈을 벌 수 없다', () => {
  const f = newFarm(0);
  f.money = 400;
  buySeed(f, 'pumpkin', 2);
  expect([sellSeed(f, 'pumpkin', 1), f.money, f.seeds.pumpkin]).toEqual([1, 100, 1]);
  expect([sellSeed(f, 'pumpkin', 9), f.money, sellSeed(f, 'pumpkin', 1), sellSeed(f, 'carrot', 1), f.money]).toEqual([1, 200, 0, 0, 200]);
});

test('판매가: 작물 7/35/160, 물고기 6/15/40/120/1000', () => {
  expect(['wheat', 'carrot', 'pumpkin'].map(sellPrice)).toEqual([7, 35, 160]);
  expect(['minnow', 'carp', 'bass', 'salmon', 'goldfish'].map(sellPrice)).toEqual([6, 15, 40, 120, 1000]);
});

test('돈이 모자라면 못 사고, 없는 물건은 못 판다', () => {
  const f = newFarm(0);
  f.money = 199;
  expect(buySeed(f, 'pumpkin')).toBe(false);
  expect(sell(f, 'pumpkin')).toBe(0);
  expect(f.money).toBe(199);
});

test('인챈트 조각은 50만 원부터 하나 살 때마다 1.2배(깔끔한 값), 자정에 처음 값으로. 돈이 모자라면 못 사고 되팔 수 없다', () => {
  const f = newFarm(0), noon = Date.UTC(2026, 11, 30, 3), day = 24 * 3600e3, paid: number[] = [];
  f.money = 1e9;
  for (let i = 0; i < 20; i++) {
    paid.push(shardCost(f, noon) / 10_000);
    expect(buyShard(f, noon)).toBe(true);
  }
  expect(paid).toEqual([50, 60, 70, 90, 100, 120, 150, 180, 210, 260, 310, 370, 450, 530, 640, 770, 920, 1100, 1300, 1600]);
  expect([f.money, f.inventory.shard]).toEqual([1e9 - paid.reduce((a, b) => a + b) * 10_000, 20]);
  expect(sell(f, 'shard')).toBe(0);
  f.money = 600_000;
  expect(buyShard(f, noon)).toBe(false);
  expect(buyShard(f, noon + day)).toBe(true); // 50만
  expect(buyShard(f, noon + day)).toBe(false);
  expect([f.money, f.inventory.shard]).toEqual([100_000, 21]);
});

// 남극까지 33칸씩 넓히고 창고를 세 번 넓힌 자동 수확기를 하루 놔두면 818만 원. 낚시 한 시간만큼만 사져서 낚시가 쓸모 있다
test('자동 수확기의 하루 수입으로 사는 조각은 7개다', () => {
  const f = newFarm(0), rows = (crop: CropId) => Array.from({ length: 33 }, () => ({ crop, plantedAt: 0 })), day = 24 * 3600e3;
  f.tiles = rows('pumpkin');
  f.fields = { desert: { land: 3, readyAt: 1, tiles: rows('melon') }, volcano: { land: 3, readyAt: 1, tiles: rows('dragon') }, polar: { land: 3, readyAt: 1, tiles: rows('iceflower') } };
  [f.harvester, f.barnUps] = [0, 3];
  autoHarvest(f, day);
  f.money = Object.entries(f.barn).reduce((sum, [id, n]) => sum + n * sellPrice(id), 0);
  expect(f.money).toBe(8_181_360);
  let n = 0;
  while (buyShard(f, day)) n++;
  expect(n).toBe(7);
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
