import { expect, test } from 'vitest';
import crops from '../data/crops.json';
import cfg from '../data/tower.json';
import { autoHarvest } from './auto';
import { type CropId, harvest, newFarm, secondsLeft, stageOf } from './farm';
import { type LandId, landIds } from './lands';
import { canRaise, canTower, pace, raiseTower, towerNeeds, towerTop } from './tower';

const ready = () => {
  const f = newFarm(0);
  f.fields.polar = { land: 3, readyAt: 0, tiles: [] };
  return f;
};
const pay = (f: ReturnType<typeof newFarm>) => { for (const q of towerNeeds(f)) q.kind === 'give' ? (f.inventory[q.id] = q.n) : (f.money = q.n); };

test('등대는 남극을 3단계까지 넓혀야 쌓고, 낼 것이 하나라도 모자라면 안 되며, 낸 만큼만 줄어든다', () => {
  const f = newFarm(0);
  pay(f);
  expect(canTower(f)).toBe(false);
  expect(raiseTower(f)).toBe(false);
  f.fields.polar = { land: 3, readyAt: 0, tiles: [] };
  for (const q of towerNeeds(f)) {
    pay(f);
    q.kind === 'give' ? f.inventory[q.id]-- : f.money--;
    expect(raiseTower(f)).toBe(false);
  }
  pay(f);
  f.money += 7;
  f.inventory.wheat += 5;
  expect(raiseTower(f)).toBe(true);
  expect([f.tower, f.money, f.inventory.wheat, f.inventory.berry]).toEqual([1, 7, 5, 0]);
});

test('열 층을 다 쌓으면 끝이고, 층마다 네 땅의 작물이 하나씩 들며 값은 늘 오른다', () => {
  const f = ready();
  for (let i = 0; i < towerTop; i++) {
    const lands = Object.keys(cfg.floors[i].give).map((id) => crops[id as CropId].land);
    expect(new Set(lands)).toEqual(new Set(landIds.filter((l) => l !== 'storm') as LandId[]));
    if (i) expect(cfg.floors[i].money).toBeGreaterThan(cfg.floors[i - 1].money);
    pay(f);
    expect(raiseTower(f)).toBe(true);
  }
  expect(towerTop).toBe(10);
  expect(towerNeeds(f)).toEqual([]);
  f.money = 1e12;
  expect(canRaise(f)).toBe(false);
  expect(raiseTower(f)).toBe(false);
  expect(f.tower).toBe(towerTop);
});

test('층마다 자라는 시간이 줄고, 보이는 단계·남은 시간·수확·자동 수확기가 모두 같은 시간을 쓴다', () => {
  const f = ready();
  for (const t of f.tiles) t!.plantedAt = 0;
  f.tower = towerTop;
  expect(pace(f)).toBeCloseTo(0.7);
  const grown = crops.wheat.growSeconds * 0.7 * 1000;
  expect(secondsLeft(f.tiles[0], 0, pace(f))).toBe(Math.ceil(grown / 1000));
  expect(stageOf(f.tiles[0], grown - 1, pace(f))).toBe(1);
  expect(harvest(f, 0, grown - 1)).toBe(0);
  expect(stageOf(f.tiles[0], grown, pace(f))).toBe(2);
  expect(harvest(f, 0, grown)).toBe(1);
  // 한 시간에 한 번 도는 수확기도: 천둥포도(60분)를 50분 전에 심었어도 거둔다
  const g = ready();
  g.tiles = [];
  g.fields.storm = { land: 0, readyAt: 0, tiles: [{ crop: 'grape', plantedAt: 600e3 }] };
  g.harvester = 0;
  expect(autoHarvest(structuredClone(g), 3600e3)).toBe(0);
  g.tower = towerTop;
  expect(autoHarvest(g, 3600e3)).toBe(1);
});
