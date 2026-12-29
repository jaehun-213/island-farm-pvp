import { expect, test } from 'vitest';
import ko from '../lang/ko.json';
import { newFarm } from './farm';
import { stats } from './items';
import { skillsOf, total } from './skills';
import { buySkin, skinIds, skinOf, wearSkin } from './skins';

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

test('스킨은 모습만 바꾼다: 입고 벗어도 싸움·농사·낚시 능력이 그대로다', () => {
  const f = newFarm(0), plain = JSON.stringify([stats(f), total(skillsOf(f))]);
  f.skins = [...skinIds];
  for (const id of [...skinIds, null]) { wearSkin(f, id); expect(JSON.stringify([stats(f), total(skillsOf(f))])).toBe(plain); }
});
