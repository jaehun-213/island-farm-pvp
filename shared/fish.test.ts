import { expect, test } from 'vitest';
import fish from '../data/fish.json';
import { rollFish, waitSeconds } from './fish';

test('확률표: 5종 50/30/13/6/1%, 장비 0%', () => {
  expect(fish.table.map((f) => f.chance)).toEqual([50, 30, 13, 6, 1, 0]);
  expect(fish.table.map((f) => f.price)).toEqual([5, 12, 30, 90, 400, 0]);
});

test('10,000번 모의 실행 결과가 표와 ±1%p 이내', () => {
  const N = 10_000;
  const count: Record<string, number> = {};
  for (let i = 0; i < N; i++) {
    const id = rollFish(Math.random());
    count[id] = (count[id] ?? 0) + 1;
  }
  for (const f of fish.table) expect(Math.abs(((count[f.id] ?? 0) / N) * 100 - f.chance)).toBeLessThanOrEqual(1);
  expect(count.equipment ?? 0).toBe(0);
});

test('대기 시간은 5~15초', () => {
  expect(waitSeconds(0)).toBe(5);
  expect(waitSeconds(0.999)).toBeLessThan(15);
});
