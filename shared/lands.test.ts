import { expect, test } from 'vitest';
import crops from '../data/crops.json';
import L from '../data/lands.json';
import fish from '../data/fish.json';
import { type CropId, expand, harvest, newFarm, plant, plow } from './farm';
import { canOpen, cropsOf, digCost, expandCost, fieldOf, isReady, landIds, needsOf, openLand, startDig } from './lands';
import { sellPrice } from './shop';

const FULL = 33; // 땅마다 3번 넓혀 꽉 찬 밭
const perHour = (c: CropId) => (crops[c].sellPrice * 3600) / crops[c].growSeconds; // 칸 하나가 1시간에 버는 돈(바로바로 수확)
const best = (id: (typeof landIds)[number]) => Math.max(...cropsOf(id).map(perHour)) * FULL;

test('땅마다 작물이 3종이고, 작물은 자기 땅에만 심는다', () => {
  for (const id of landIds) expect(cropsOf(id)).toHaveLength(3);
  const f = newFarm(0);
  plow(f, 0, 'home', 0);
  f.seeds.melon = 1;
  expect(plant(f, 0, 'melon', 0)).toBe(false);
});

test('땅은 순서대로만 열린다: 앞 땅을 3단계까지 넓혀야 한다', () => {
  const f = newFarm(0);
  f.money = 1e9;
  expect(canOpen(f, 'desert')).toBe(false);
  for (let k = 0; k < 3; k++) expect(expand(f, 'home', 0)).toBe(true);
  expect(canOpen(f, 'volcano')).toBe(false); // 사막을 건너뛸 수 없다
  expect(canOpen(f, 'desert')).toBe(true);
});

test('사막 열기: 처음엔 텅 비어 있고, 따로 돈을 내고 우물을 다 파야 심을 수 있다', () => {
  const f = newFarm(0);
  f.land = 3;
  f.money = L.desert.need.money + digCost('desert') - 1;
  expect(openLand(f, 'desert')).toBe(true);
  const fd = fieldOf(f, 'desert')!;
  expect(fd).toMatchObject({ land: 0, readyAt: null });
  expect(fd.tiles).toEqual(Array(9).fill(null));
  f.seeds.date = 1;
  expect(isReady(fd, 1e15)).toBe(false); // 우물을 파지 않으면 언제까지나 못 심는다
  expect(plant(f, 0, 'date', 0, 'desert')).toBe(false);
  expect(startDig(f, 'desert', 0)).toBe(false); // 돈이 1원 모자란다
  f.money += 1;
  expect(startDig(f, 'desert', 0)).toBe(true);
  expect(f.money).toBe(0);
  f.money = 1e9;
  expect(startDig(f, 'desert', 0)).toBe(false); // 두 번 내지 않는다
  const ready = L.desert.openSeconds * 1000;
  expect(plant(f, 0, 'date', ready - 1, 'desert')).toBe(false);
  expect(plant(f, 0, 'date', ready, 'desert')).toBe(true);
  expect(harvest(f, 0, ready + crops.date.growSeconds * 1000, 'desert')).toBe(1);
  expect(f.inventory.date).toBe(1);
  expect(openLand(f, 'desert')).toBe(false); // 한 번만 연다
});

test('화산섬은 수박 30개, 남극은 황금물고기 1마리, 폭풍섬은 빙하꽃 30개를 내야 한다(가방에서 빠진다)', () => {
  const f = newFarm(0);
  f.money = 1e9;
  f.fields.desert = { land: 3, tiles: [] };
  f.inventory.melon = 29;
  expect(needsOf(f, 'volcano').find((n) => n.kind === 'give')).toMatchObject({ id: 'melon', n: 30, have: 29 });
  expect(canOpen(f, 'volcano')).toBe(false);
  f.inventory.melon = 31;
  expect(openLand(f, 'volcano')).toBe(true);
  expect(f.inventory.melon).toBe(1);
  f.fields.volcano!.land = 3;
  expect(canOpen(f, 'polar')).toBe(false);
  f.inventory.goldfish = 1;
  expect(openLand(f, 'polar')).toBe(true);
  expect(f.inventory.goldfish).toBe(0);
  f.fields.polar!.land = 3;
  f.inventory.iceflower = 29;
  expect(canOpen(f, 'storm')).toBe(false);
  f.inventory.iceflower = 30;
  expect(openLand(f, 'storm')).toBe(true);
  expect(f.inventory.iceflower).toBe(0);
});

test('땅 넓히기 값은 땅마다 따로이고, 정해 둔 3단계 뒤로는 모든 땅이 상한 없이 매번 2배가 된다', () => {
  expect([0, 1, 2, 3, 4].map((s) => expandCost('home', s))).toEqual([500, 1500, 4000, 8000, 16000]);
  expect([3, 4].map((s) => expandCost('desert', s))).toEqual([100000, 200000]);
  expect(expandCost('volcano', 3)).toBe(800000);
  for (const id of landIds) expect(expandCost(id, 40)).toBeGreaterThan(0);
  expect([3, 4, 10].map((s) => expandCost('polar', s))).toEqual([5e6, 1e7, 2.5e6 * 2 ** 8]);
  const f = newFarm(0);
  f.money = 1e12;
  f.fields.polar = { land: 0, tiles: Array(9).fill(null) };
  for (let k = 0; k < 6; k++) expect(expand(f, 'polar', 0)).toBe(true);
  expect(f.fields.polar.tiles).toHaveLength(9 + 6 * 8);
});

test('물가: 칸당 시간 수입은 다음 땅이 2~3배, 땅 안에서는 오래 걸리는 작물이 더 번다', () => {
  for (let k = 1; k < landIds.length; k++) {
    const r = best(landIds[k]) / best(landIds[k - 1]);
    expect(r).toBeGreaterThan(2);
    expect(r).toBeLessThan(3);
  }
  for (const id of landIds) {
    const [a, b, c] = cropsOf(id);
    expect(perHour(a)).toBeLessThan(perHour(b));
    expect(perHour(b)).toBeLessThan(perHour(c));
    for (const x of cropsOf(id)) expect(crops[x].sellPrice).toBeLessThan(crops[x].seedPrice); // 씨앗값은 한 번 수확으로 못 건진다
  }
});

test('들어가는 값(뱃길 + 개간): 앞 땅들을 꽉 채워 벌면 사막 1~2시간, 화산섬 3~5시간, 남극 6~9시간', () => {
  const hours: number[] = [];
  for (let k = 1; k < landIds.length; k++) {
    const id = landIds[k], need = L[id as 'desert'].need;
    const cost = need.money + digCost(id) + Object.entries(need.give as Record<string, number>).reduce((s, [g, n]) => s + n * (sellPrice(g) || fish.table.find((x) => x.id === g)!.price), 0);
    hours.push(cost / landIds.slice(0, k).reduce((s, p) => s + best(p), 0));
  }
  expect(hours[0]).toBeGreaterThan(1); expect(hours[0]).toBeLessThan(2);
  expect(hours[1]).toBeGreaterThan(3); expect(hours[1]).toBeLessThan(5);
  expect(hours[2]).toBeGreaterThan(6); expect(hours[2]).toBeLessThan(9);
});
