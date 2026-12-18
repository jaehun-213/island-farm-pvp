import { expect, test } from 'vitest';
import { step } from './move';

test('입력 방향으로 속도만큼 움직인다', () => {
  expect(step({ x: 0, z: 0 }, { x: 0, z: -1 }, 0.5, 3, 2)).toEqual({ x: 0, z: -1.5 });
});

test('대각선도 같은 속도', () => {
  const p = step({ x: 0, z: 0 }, { x: 1, z: 1 }, 0.1, 3, 2);
  expect(Math.hypot(p.x, p.z)).toBeCloseTo(0.3);
});

test('섬 가장자리에서 멈춘다', () => {
  expect(step({ x: 1.9, z: 0 }, { x: 1, z: 0 }, 1, 3, 2).x).toBe(2);
});

test('입력이 없으면 제자리', () => {
  expect(step({ x: 1, z: 1 }, { x: 0, z: 0 }, 1, 3, 2)).toEqual({ x: 1, z: 1 });
});
