import { expect, test } from 'vitest';
import crops from '../data/crops.json';
import { cropsOf, fieldOf } from './lands';
import { type CropId, expand, fixClock, harvest, islandSize, newFarm, plant, plow, secondsLeft, stageOf, tileCoords } from './farm';

test('시작하면 9칸 모두 밀이 심어져 있다', () => {
  const f = newFarm(0);
  expect(f.tiles).toHaveLength(9);
  expect(f.tiles.every((t) => t?.crop === 'wheat')).toBe(true);
  expect(f.tiles.map((t) => stageOf(t, 0))).toEqual([2, 2, 2, 1, 1, 1, 0, 0, 0]); // 뒷줄은 바로 거둘 수 있다
});

test.each(Object.keys(crops) as CropId[])('%s: 심기→3단계 성장→수확→새싹→인벤토리', (crop) => {
  const f = newFarm(0), at = crops[crop].land as 'home';
  if (at !== 'home') f.fields[at as 'desert'] = { land: 0, tiles: Array(9).fill(null) };
  const fd = fieldOf(f, at)!;
  const grow = crops[crop].growSeconds * 1000;
  plow(f, 0, at, 0);
  f.seeds[crop] = 1;
  expect(cropsOf(at)).toContain(crop);
  expect(plant(f, 0, crop, 0, at)).toBe(true);
  expect(f.seeds[crop]).toBe(0);
  expect(stageOf(fd.tiles[0], 0)).toBe(0);
  expect(stageOf(fd.tiles[0], grow * 0.6)).toBe(1);
  expect(harvest(f, 0, grow * 0.9, at)).toBe(0);
  expect(stageOf(fd.tiles[0], grow)).toBe(2);
  expect(harvest(f, 0, grow, at)).toBe(1);
  expect(f.inventory[crop]).toBe(1);
  expect(fd.tiles[0]?.crop).toBe(crop);
  expect(stageOf(fd.tiles[0], grow)).toBe(0);
  expect(f.seeds[crop]).toBe(0); // 수확해도 씨앗은 안 나온다
});

test('심어진 칸에는 못 심고, 갈아엎으면 비고 환불은 없다', () => {
  const f = newFarm(0);
  f.seeds.carrot = 1;
  expect(plant(f, 0, 'carrot', 0)).toBe(false);
  const money = f.money;
  expect(plow(f, 0)).toBe(true);
  expect(f.tiles[0]).toBeNull();
  expect(f.money).toBe(money);
});

test('새싹을 갈아엎으면 씨앗이 돌아오고, 반 넘게 자란 것은 돌아오지 않는다', () => {
  const f = newFarm(0);
  for (const t of f.tiles) t!.plantedAt = 0;
  plow(f, 0, 'home', 59_000);
  expect(f.seeds.wheat).toBe(1);
  plow(f, 1, 'home', 60_000);
  plow(f, 2, 'home', 999_000);
  plow(f, 0, 'home', 0); // 빈 칸
  expect(f.seeds.wheat).toBe(1);
});

test('씨앗이 없으면 못 심는다', () => {
  const f = newFarm(0);
  plow(f, 0);
  expect(plant(f, 0, 'pumpkin', 0)).toBe(false);
  expect(f.tiles[0]).toBeNull();
});

test('시간이 지난 만큼 자라 있다(닫았다 다시 연 경우)', () => {
  const f = newFarm(0);
  expect(stageOf(f.tiles[0], 3 * 60 * 1000)).toBe(2);
});

test('땅 확장: 500 / 1,500 / 4,000원 뒤로 2배씩 끝없이, 1회 8칸, 새 칸에 심을 수 있다', () => {
  const f = newFarm(0);
  f.money = 6000;
  expect(expand(f)).toBe(true);
  expect(f.money).toBe(5500);
  expect(f.tiles).toHaveLength(17);
  expect(expand(f)).toBe(true);
  expect(f.money).toBe(4000);
  expect(expand(f)).toBe(true);
  expect(f.money).toBe(0);
  expect(f.tiles).toHaveLength(33);
  expect(f.land).toBe(3);
  f.money = 8000;
  expect(expand(f)).toBe(true); // 4단계부터는 직전 값의 2배, 상한 없음
  expect(f.money).toBe(0);
  expect(f.tiles).toHaveLength(41);
  f.seeds.pumpkin = 1;
  expect(plant(f, 40, 'pumpkin', 0)).toBe(true);
});

test('돈이 모자라면 확장되지 않는다', () => {
  const f = newFarm(0);
  f.money = 499;
  expect(expand(f)).toBe(false);
  expect(f.tiles).toHaveLength(9);
});

test('칸 좌표: 겹치지 않고, 처음 9칸은 가운데 3x3, 1단계 확장은 위쪽 줄부터', () => {
  const c = tileCoords(33);
  expect(new Set(c.map(String)).size).toBe(33);
  expect(c.slice(0, 9).every(([x, z]) => Math.abs(x) <= 1 && Math.abs(z) <= 1)).toBe(true);
  expect(c.slice(9, 14)).toEqual([[-2, -2], [-1, -2], [0, -2], [1, -2], [2, -2]]);
  expect(c.slice(9, 25).every(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) === 2)).toBe(true);
});

test('처음은 5m이고, 땅을 살 때마다 반드시 커진다', () => {
  const sizes = Array.from({ length: 21 }, (_, k) => islandSize(9 + 8 * k));
  expect(sizes.slice(0, 5).map((s) => +s.toFixed(2))).toEqual([5, 7, 8, 9, 9.67]);
  sizes.slice(1).forEach((s, k) => expect(s).toBeGreaterThan(sizes[k]));
});

test('밭 둘레로 1칸이 남아 가판대·구조물과 겹치지 않는다', () => {
  for (let count = 9; count <= 1009; count += 8) {
    const far = Math.max(...tileCoords(count).flat().map(Math.abs));
    const stall = (islandSize(count) - 1) / 2; // 가판대 중심은 섬 모서리 칸
    expect(stall - far).toBeGreaterThanOrEqual(1);
  }
});

test('남은 시간: 밀은 심은 지 30초면 90초 남고, 다 자라면 0', () => {
  const t = { crop: 'wheat' as const, plantedAt: 0 };
  expect(secondsLeft(t, 30_000)).toBe(90);
  expect(secondsLeft(t, 200_000)).toBe(0);
  expect(secondsLeft(null, 0)).toBe(0);
});

test('시계를 되돌리면 앞날에 심은 작물과 개간은 지금부터 다시 센다', () => {
  const year = 365 * 86400e3, f = newFarm(year);
  f.fields.desert = { land: 0, tiles: [{ crop: 'date', plantedAt: year }], readyAt: year };
  f.harvester = year;
  f.pvp.deaths = [year / 1000];
  fixClock(f, 0);
  expect(stageOf(f.tiles[0], crops.wheat.growSeconds * 1000)).toBe(2);
  expect(f.fields.desert).toEqual({ land: 0, tiles: [{ crop: 'date', plantedAt: 0 }], readyAt: 5 * 60e3 });
  expect([f.harvester, f.pvp.deaths]).toEqual([0, []]);
  const same = newFarm(5);
  expect(fixClock(structuredClone(same), 10)).toEqual(same); // 평소에는 그대로
});
