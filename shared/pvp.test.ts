import { expect, test } from 'vitest';
import { botCount, dayOf, deathWait, killReward, newRecord, noPay, waitLeft } from './pvp';

const T = 1_800_000_000; // 아무 날 오후
const kill = (r = newRecord(), victim = 'a', at = T, o = {}) => killReward(r, victim, at, { victimSpawnedAt: 0, ...o });

test('킬 하나에 100원', () => expect(kill()).toBe(100));

test('같은 상대를 10분 안에 다시 죽이면 50% → 25% → 0%, 10분이 지나면 다시 100%', () => {
  const r = newRecord();
  expect([0, 60, 120, 180].map((s) => kill(r, 'a', T + s))).toEqual([100, 50, 25, 0]);
  expect(kill(r, 'b', T + 200)).toBe(100); // 다른 상대는 따로
  expect(kill(r, 'a', T + 181 + 600)).toBe(100);
});

test('친구는 25%, 봇은 50%', () => {
  expect(kill(newRecord(), 'f', T, { friend: true })).toBe(25);
  expect(kill(newRecord(), 'b', T, { bot: true })).toBe(50);
});

test('부활 뒤 30초 안의 상대를 죽이면 0원', () => {
  expect(kill(newRecord(), 'a', T, { victimSpawnedAt: T - 29 })).toBe(0);
  expect(kill(newRecord(), 'a', T, { victimSpawnedAt: T - 30 })).toBe(100);
});

test('하루 이지 수입은 5,000원까지, 다음 날(한국 자정) 다시', () => {
  const r = newRecord();
  let sum = 0;
  for (let i = 0; i < 60; i++) sum += kill(r, `p${i}`, T + i);
  expect(sum).toBe(5000);
  expect(kill(r, 'x', T + 86400)).toBe(100);
  expect(dayOf(Date.UTC(2026, 0, 1, 14, 59) / 1000)).toBe('2026-01-01'); // 한국 23:59
  expect(dayOf(Date.UTC(2026, 0, 1, 15, 0) / 1000)).toBe('2026-01-02'); // 한국 0:00
});

test('보상이 0원이면 까닭을 바르게 알려 준다', () => {
  const r = newRecord();
  for (let i = 0; i < 4; i++) kill(r, 'a', T + i);
  expect(noPay(r, T + 3, 0)).toBe('again'); // 같은 상대 네 번째
  expect(noPay(r, T + 3, T)).toBe('protected');
  for (let i = 0; i < 60; i++) kill(r, `p${i}`, T + i);
  expect(noPay(r, T + 60, 0)).toBe('capped');
});

test('사망 대기: 10초, 4분 안에 또 죽으면 늘 30초, 4분 동안 안 죽으면 처음으로', () => {
  const r = newRecord();
  expect([0, 100, 200, 300, 400].map((s) => deathWait(r, T + s))).toEqual([10, 30, 30, 30, 30]);
  expect(deathWait(r, T + 400 + 240)).toBe(10);
});

test('쓰러진 채 떠나면 남은 대기 시간만큼 결투장에 못 들어가고, 지나면 들어간다', () => {
  const r = newRecord();
  expect(waitLeft(r, T)).toBe(0);
  deathWait(r, T);
  expect([0, 4, 9.5, 10, 60].map((s) => waitLeft(r, T + s))).toEqual([10, 6, 1, 0, 0]);
  deathWait(r, T + 60);
  expect(waitLeft(r, T + 65)).toBe(25);
});

test('사람이 6명보다 적으면 모자란 만큼 봇', () => {
  expect([1, 5, 6, 12].map(botCount)).toEqual([5, 1, 0, 0]);
});
