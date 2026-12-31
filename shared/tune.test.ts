import { expect, test } from 'vitest';
import look from '../data/look.json';
import { createTune } from './tune';

const run = (t: ReturnType<typeof createTune>, fps: number, seconds: number, cap = 60) => {
  for (let i = 0; i < seconds; i++) if (t.report(fps) === 'probe') t.settle(cap);
};

test('저전력 모드로 30번에 묶인 핸드폰은 화질과 해상도를 낮추지 않는다', () => {
  const t = createTune(2, 1);
  run(t, 30, 60, 30);
  expect(t.now).toMatchObject({ level: 2, scale: 0, cap: 30 });
  run(t, 15, 10, 30); // 묶인 것보다도 느리면 그때는 낮춘다
  expect(t.now.scale).toBeGreaterThan(0);
});

test('느리면 해상도부터 한 칸씩 줄이고, 핸드폰은 정해 둔 화질 아래로 내려가지 않는다', () => {
  const t = createTune(2, 1), seen = [`${t.now.level}/${t.now.scale}`];
  for (let i = 0; i < 90; i++) {
    run(t, 30, 1);
    if (seen.at(-1) !== `${t.now.level}/${t.now.scale}`) seen.push(`${t.now.level}/${t.now.scale}`);
  }
  expect(seen).toEqual(['2/0', '2/1', '2/2', '1/0', '1/1', '1/2']);
});

test('한 번 느렸다가 넉넉해지면 되돌아오고, 되돌리자마자 또 느리면 거기서 멈춘다', () => {
  const t = createTune(2, 1);
  run(t, 30, 5);
  expect(t.now.scale).toBe(1);
  run(t, 60, look.calmSeconds + 1);
  expect(t.now.scale).toBe(0);
  run(t, 30, 5);
  expect(t.now.scale).toBe(1);
  run(t, 60, 120);
  expect(t.now.scale).toBe(1);
});

test('직접 고른 화질은 스스로 바꾸지 않고, 저전력 모드를 끄면 다시 60번을 기준으로 본다', () => {
  const t = createTune(3, 0);
  t.now.fixed = true;
  run(t, 10, 60);
  expect(t.now).toMatchObject({ level: 3, scale: 0 });
  const p = createTune(2, 1);
  run(p, 30, 10, 30);
  run(p, 58, 2);
  expect(p.now.cap).toBe(60);
});
