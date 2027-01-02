import { expect, test } from 'vitest';
import day from '../data/day.json';
import { clockFrom, copyLook, lightAt, type LookId, looksAt, mixLooks, timeAt } from './day';

const at = (t: number) => {
  const { from, to, k } = looksAt(t), l = lightAt(t, [0, 0, 0]);
  return { l, look: mixLooks(from, to, k, l.moon, copyLook(from)) as unknown as Record<string, number | number[]>, from, to, k };
};

test('처음 하는 사람은 노을에서 시작하고, 꺼 두어도 시간이 흐른다', () => {
  const now = 1.8e12, zero = clockFrom(now);
  expect(timeAt(now, zero)).toBeCloseTo(day.start);
  expect(looksAt(timeAt(now, zero))).toMatchObject({ from: 'sunset', to: 'sunset', k: 0, next: 'night' });
  expect(timeAt(now + day.minutes * 60000 * 3.25, zero)).toBeCloseTo((day.start + 0.25) % 1);
  expect(timeAt(now - 5e9, zero)).toBeGreaterThanOrEqual(0); // 기기 시계를 되돌려도 하늘이 깨지지 않는다
});

test('하루에 낮·노을·밤이 모두 오고, 다음에 올 하늘을 미리 안다', () => {
  const seen = new Set<LookId>();
  for (let i = 0; i < 1000; i++) {
    const a = looksAt(i / 1000), b = looksAt(((i + 1) % 1000) / 1000);
    if (a.from === a.to) seen.add(a.from);
    if (b.to !== a.to) expect(b.to).toBe(a.next); // 준비하지 않은 하늘이 갑자기 필요해지지 않는다
  }
  expect([...seen].sort()).toEqual(['dawn', 'day', 'night', 'sunset']);
});

test('어느 순간에도 빛과 색이 튀지 않는다', () => {
  const N = day.minutes * 60; // 1초마다
  let was = at(0);
  for (let i = 1; i <= N; i++) {
    const now = at((i % N) / N), up = Math.min(now.l.up, was.l.up);
    expect(Math.hypot(...now.l.dir)).toBeCloseTo(1);
    expect(now.l.dir[1]).toBeGreaterThan(-0.01); // 땅 밑에서 비추지 않는다
    if (now.l.moon !== was.l.moon) expect(up).toBeLessThan(0.02); // 해와 달은 빛이 꺼진 사이에 바뀐다
    else expect(Math.acos(Math.min(1, now.l.dir.reduce((s, v, j) => s + v * was.l.dir[j], 0)))).toBeLessThan(0.02);
    expect(Math.abs(now.l.up - was.l.up)).toBeLessThan(0.06);
    for (const key in now.look) {
      if (['disc', 'discSize', 'sunGlow', 'sunAmount'].includes(key)) continue;
      const [a, b] = [now.look[key], was.look[key]].map((v) => (Array.isArray(v) ? v : [v]));
      const range = Math.max(...Object.values(day.looks).flatMap((l) => (l as unknown as typeof now.look)[key]).map(Math.abs), 0.01);
      a.forEach((v, j) => expect(Math.abs(v - b[j]) / range).toBeLessThan(0.04));
    }
    was = now;
  }
});

test('세 시간대의 한가운데는 목표 모습과 같다', () => {
  for (const id of ['day', 'sunset', 'night'] as const) expect(mixLooks(id, id, 0, id === 'night', copyLook('dawn'))).toEqual(day.looks[id]);
});
