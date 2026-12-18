import { expect, test } from 'vitest';
import crops from '../data/crops.json';
import { type CropId, harvest, newFarm, plant, plow, stageOf } from './farm';

test('시작하면 9칸 모두 밀이 심어져 있다', () => {
  const f = newFarm(0);
  expect(f.tiles).toHaveLength(9);
  expect(f.tiles.every((t) => t?.crop === 'wheat')).toBe(true);
});

test.each(Object.keys(crops) as CropId[])('%s: 심기→3단계 성장→수확→새싹→인벤토리', (crop) => {
  const f = newFarm(0);
  const grow = crops[crop].growSeconds * 1000;
  plow(f, 0);
  const money = f.money;
  expect(plant(f, 0, crop, 0)).toBe(true);
  expect(f.money).toBe(money - crops[crop].seedPrice);
  expect(stageOf(f.tiles[0], 0)).toBe(0);
  expect(stageOf(f.tiles[0], grow * 0.6)).toBe(1);
  expect(harvest(f, 0, grow * 0.9)).toBe(false);
  expect(stageOf(f.tiles[0], grow)).toBe(2);
  expect(harvest(f, 0, grow)).toBe(true);
  expect(f.inventory[crop]).toBe(1);
  expect(f.tiles[0]?.crop).toBe(crop);
  expect(stageOf(f.tiles[0], grow)).toBe(0);
  expect(f.money).toBe(money - crops[crop].seedPrice);
});

test('심어진 칸에는 못 심고, 갈아엎으면 비고 환불은 없다', () => {
  const f = newFarm(0);
  expect(plant(f, 0, 'carrot', 0)).toBe(false);
  const money = f.money;
  expect(plow(f, 0)).toBe(true);
  expect(f.tiles[0]).toBeNull();
  expect(f.money).toBe(money);
});

test('돈이 모자라면 못 심는다', () => {
  const f = newFarm(0);
  f.money = 100;
  plow(f, 0);
  expect(plant(f, 0, 'pumpkin', 0)).toBe(false);
  expect(f.tiles[0]).toBeNull();
});

test('시간이 지난 만큼 자라 있다(닫았다 다시 연 경우)', () => {
  const f = newFarm(0);
  expect(stageOf(f.tiles[0], 3 * 60 * 1000)).toBe(2);
});
