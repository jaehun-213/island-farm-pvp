import { expect, test } from 'vitest';
import palette from '../../data/palette.json';

test('색상표는 16색 이하', () => {
  expect(Object.keys(palette).length).toBeLessThanOrEqual(16);
});
