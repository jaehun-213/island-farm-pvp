import { expect, test } from 'vitest';
import crops from '../data/crops.json';
import skins from '../data/skins.json';
import ko from '../lang/ko.json';
import { harvest, newFarm } from './farm';
import { chances } from './fish';
import { stats } from './items';
import { buySkin, perk, skinIds, skinOf, wearSkin } from './skins';

test('스킨 6종: 돈이 있어야 사고, 두 번 사지 않으며, 산 것만 입는다', () => {
  const f = newFarm(0);
  expect(skinIds).toHaveLength(6);
  for (const id of skinIds) expect(ko.skins[id]).toBeTruthy();
  expect(buySkin(f, 'farmer')).toBe(false);
  f.money = skinOf('farmer').price + 1;
  expect(buySkin(f, 'farmer')).toBe(true);
  expect([f.money, f.skin]).toEqual([1, 'farmer']);
  f.money = 1e9;
  expect(buySkin(f, 'farmer')).toBe(false);
  wearSkin(f, 'pirate');
  expect(f.skin).toBe('farmer');
});

test('능력은 농사·낚시에만 30%까지이고, 벗으면 정확히 원래대로다', () => {
  const f = newFarm(0), grown = crops.wheat.growSeconds * 1000, fight = stats(f);
  for (const s of Object.values(skins.list)) for (const k of ['harvest', 'wait', 'rare'] as const) expect((s as Record<string, number>)[k] ?? 0).toBeLessThanOrEqual(skins.cap);
  f.skins = [...skinIds];
  for (const id of skinIds) { wearSkin(f, id); expect(stats(f)).toEqual(fight); } // PvP 능력치 없음
  wearSkin(f, 'nomad');
  expect([perk(f, 'harvest', 'desert'), perk(f, 'harvest', 'home')]).toEqual([0.3, 0]); // 그 땅에서만
  wearSkin(f, 'farmer');
  expect(harvest(f, 0, grown, 'home', 0.05)).toBe(2);
  expect(harvest(f, 1, grown, 'home', 0.15)).toBe(1);
  wearSkin(f, null);
  expect(harvest(f, 2, grown, 'home', 0)).toBe(1);
  expect(f.inventory.wheat).toBe(4);
  const sum = (luck: number) => chances(2, 'home', luck).reduce((n, c) => n + c.chance, 0);
  expect(sum(0.3)).toBeCloseTo(100);
  expect(chances(2, 'home', 0.3)[4].chance).toBeCloseTo(chances(2)[4].chance * 1.3);
});
