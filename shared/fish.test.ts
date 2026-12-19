import { expect, test } from 'vitest';
import fish from '../data/fish.json';
import { chances, rollFish, waitSeconds } from './fish';

test('확률표: 5종 50/30/13/6/1%, 장비 0%', () => {
  expect(fish.table.map((f) => f.chance)).toEqual([50, 30, 13, 6, 1, 0]);
  expect(fish.table.map((f) => f.price)).toEqual([5, 12, 30, 90, 400, 0]);
});

test('낚싯대 3단계: 무료 / 2,000원 / 1만 원', () => {
  expect(fish.rods.map((r) => r.price)).toEqual([0, 2000, 10000]);
});

test('2단계 낚싯대 표: 희귀 이상 ×1.3, 합계 100%', () => {
  const c = Object.fromEntries(chances(1).map((f) => [f.id, f.chance]));
  expect(c.bass).toBeCloseTo(16.9);
  expect(c.salmon).toBeCloseTo(7.8);
  expect(c.goldfish).toBeCloseTo(1.3);
  expect(c.minnow).toBeCloseTo(46.25);
  expect(c.carp).toBeCloseTo(27.75);
  expect(c.equipment).toBe(0);
});

// 고정 씨앗 난수(mulberry32): 매번 같은 결과라 테스트가 운에 따라 깨지지 않는다
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

test.each([0, 1, 2])('낚싯대 %i단계: 10,000번 모의 실행이 표와 ±1퍼센트포인트 이내', (rod) => {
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
  expect(count.equipment ?? 0).toBe(0);
});

test('대기 시간: 기본 5~15초, 2단계 −20%, 3단계 −40%', () => {
  expect(waitSeconds(0)).toBe(5);
  expect(waitSeconds(0.999)).toBeLessThan(15);
  expect(waitSeconds(0, 1)).toBe(4);
  expect(waitSeconds(1, 1)).toBe(12);
  expect(waitSeconds(0, 2)).toBe(3);
  expect(waitSeconds(1, 2)).toBe(9);
});
