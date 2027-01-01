import { expect, test } from 'vitest';
import crops from '../data/crops.json';
import fish from '../data/fish.json';
import ko from '../lang/ko.json';
import { chances, dexFrom, dexIds, fishTable, goldWidth, localFish, rollFish, waitSeconds } from './fish';
import { sellPrice } from './shop';

test('확률표: 5종 48/30/13/6/1%, 인챈트 조각 2%', () => {
  expect(fish.table.map((f) => f.chance)).toEqual([48, 30, 13, 6, 1, 2]);
  expect(fish.table.map((f) => f.price)).toEqual([6, 15, 40, 120, 1000, 0]);
});

test('낚싯대 6단계: 값은 오르고, 단계마다 더 빨리 물고 드문 물고기와 금빛 줄이 는다', () => {
  expect(fish.rods.map((r) => r.price)).toEqual([0, 2000, 10000, 50000, 300000, 1500000]);
  expect(fish.rods.map((r) => r.waitMul)).toEqual([1, 0.8, 0.6, 0.5, 0.4, 0.3]);
  expect(fish.rods.map((r) => r.rareMul)).toEqual([1, 1.3, 1.6, 1.8, 2, 2.2]);
  expect(fish.rods.map((_, i) => +(goldWidth(i) * 100).toFixed(1))).toEqual([6, 6, 6, 7.8, 9.6, 12]);
  expect(goldWidth(5)).toBeLessThan(fish.zoneWidth); // 초록 칸보다 좁아야 노리는 맛이 남는다
});

test('2단계 낚싯대 표: 희귀 이상 ×1.3, 합계 100%', () => {
  const c = Object.fromEntries(chances(1).map((f) => [f.id, f.chance]));
  expect(c.bass).toBeCloseTo(16.9);
  expect(c.salmon).toBeCloseTo(7.8);
  expect(c.goldfish).toBeCloseTo(1.3);
  expect(c.minnow).toBeCloseTo(44.31);
  expect(c.carp).toBeCloseTo(27.69);
  expect(c.shard).toBe(2);
});

// 고정 씨앗 난수(mulberry32): 매번 같은 결과라 테스트가 운에 따라 깨지지 않는다
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

test.each([0, 1, 2, 3, 4, 5])('낚싯대 %i단계: 10,000번 모의 실행이 표와 ±1퍼센트포인트 이내', (rod) => {
  const N = 10_000;
  const random = seeded(rod + 1);
  const count: Record<string, number> = {};
  for (let i = 0; i < N; i++) {
    const id = rollFish(random(), rod);
    count[id] = (count[id] ?? 0) + 1;
  }
  const table = chances(rod);
  expect(table.reduce((s, f) => s + f.chance, 0)).toBeCloseTo(100);
  for (const f of table) expect(Math.abs(((count[f.id] ?? 0) / N) * 100 - f.chance)).toBeLessThanOrEqual(1);
  // 인챈트 조각은 낚싯대가 좋아도, 스킨 덕이 상한이어도, 어느 땅에서나 2%
  for (const land of ['home', 'polar']) for (const luck of [0, 0.3]) {
    let shards = 0;
    for (let i = 0; i < N; i++) shards += +(rollFish(random(), rod, land, luck) === 'shard');
    expect(chances(rod, land, luck).at(-1)).toEqual({ id: 'shard', chance: 2 });
    expect(chances(rod, land, luck).reduce((s, f) => s + f.chance, 0)).toBeCloseTo(100);
    expect(Math.abs((shards / N) * 100 - 2)).toBeLessThanOrEqual(1);
  }
});

test('대기 시간: 기본 5~15초, 2단계 −20%, 3단계 −40%', () => {
  expect(waitSeconds(0)).toBe(5);
  expect(waitSeconds(0.999)).toBeLessThan(15);
  expect(waitSeconds(0, 1)).toBe(4);
  expect(waitSeconds(1, 1)).toBe(12);
  expect(waitSeconds(0, 2)).toBe(3);
  expect(waitSeconds(1, 2)).toBe(9);
});

test('도감은 21종이 한 번씩이고, 도감이 없던 저장은 가진 물고기로 시작한다', () => {
  expect(dexIds.length).toBe(21);
  expect(new Set(dexIds).size).toBe(21);
  expect(dexFrom({ carp: 2, wheat: 5 }, { carp: 1, goldfish: 1 })).toEqual({ carp: 3, goldfish: 1 });
});

test('땅마다 물고기가 다르고 확률은 같으며, 뒤의 땅일수록 비싸다. 황금물고기는 어디서나 낚인다', () => {
  const lands = ['home', 'desert', 'volcano', 'polar', 'storm'];
  expect(new Set(localFish.map((f) => f.id)).size).toBe(16);
  for (const f of localFish) {
    expect((ko.fish as Record<string, string>)[f.id]).toBeTruthy();
    expect(sellPrice(f.id)).toBe(f.price); // 어느 땅 가판대에서나 제값에 팔린다
  }
  for (const l of lands) {
    expect(chances(1, l).map((f) => f.chance)).toEqual(chances(1).map((f) => f.chance));
    expect(fishTable(l)[4].id).toBe('goldfish');
    expect(rollFish(0, 0, l)).toBe(fishTable(l)[0].id);
  }
  const worth = lands.map((l) => fishTable(l).reduce((s, f) => s + (f.price * f.chance) / 100, 0));
  for (let i = 1; i < 5; i++) expect(worth[i] / worth[i - 1]).toBeGreaterThan(1.9), expect(worth[i] / worth[i - 1]).toBeLessThan(3);
});

// 한 시간 수입 견주기: 낚시는 그 땅에 있을 때쯤의 낚싯대로 던지고 당기는 데 3초, 열에 여덟은 성공, 넷에 하나는 금빛 줄로 두 마리. 농사는 3단계까지 넓힌 33칸에 가장 버는 작물
test.each([['home', 2, 0.75], ['desert', 3, 0.9], ['volcano', 4, 0.9], ['polar', 5, 0.9], ['storm', 5, 0.9]] as const)('%s: 쉬지 않고 낚으면 그 땅 농사와 비슷하게 번다', (land, rod, least) => {
  const price = Object.fromEntries(fishTable(land).map((f) => [f.id, f.price]));
  const one = chances(rod, land).reduce((s, f) => s + (f.chance / 100) * price[f.id], 0);
  const fishing = (3600 / (waitSeconds(0.5, rod) + 3)) * 0.8 * 1.25 * one;
  const farming = 33 * Math.max(...Object.values(crops).filter((c) => c.land === land).map((c) => (c.sellPrice * 3600) / c.growSeconds));
  expect(fishing / farming).toBeGreaterThan(least);
  expect(fishing / farming).toBeLessThan(1.1);
});
