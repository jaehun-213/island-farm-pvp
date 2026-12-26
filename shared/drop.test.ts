import { expect, test } from 'vitest';
import { newFarm } from './farm';
import { buyItem, equipItem, stats } from './items';
import { canEnter, dropOnDeath, pickUp, receive, mergeLoot } from './drop';

const rich = () => {
  const f = newFarm(0);
  f.money = 100_000;
  for (const k of ['rifle', 'armor', 'sniper'] as const) buyItem(f, k, 2);
  equipItem(f, f.items[0].id);
  equipItem(f, f.items[1].id);
  f.inventory = { wheat: 3, goldfish: 1 };
  f.bank = 5000;
  return f;
};
const total = (fs: ReturnType<typeof newFarm>[]) => ({
  money: fs.reduce((s, f) => s + f.money + f.bank, 0),
  items: fs.reduce((s, f) => s + f.items.length, 0),
  goods: fs.reduce((s, f) => s + Object.values(f.inventory).reduce((a, b) => a + b, 0), 0),
});

test('하드는 소지금 2만 원 이상이어야 들어간다', () => {
  const f = newFarm(0);
  f.money = 19_999;
  expect([canEnter(f, 'hard'), canEnter(f, 'normal'), canEnter(f, 'easy')]).toEqual([false, true, true]);
  f.money = 20_000;
  expect(canEnter(f, 'hard')).toBe(true);
});

test('이지는 잃는 것 없음, 노멀은 입은 장비와 가방, 하드는 들고 있는 돈까지. 은행과 입지 않은 장비는 안전', () => {
  const f = rich();
  expect(dropOnDeath(f, 'easy', { x: 0, z: 0 }, 0, 'd')).toBeNull();
  const n = dropOnDeath(f, 'normal', { x: 0, z: 0 }, 0, 'd')!;
  expect(n.loot.items.map((i) => i.kind).sort()).toEqual(['armor', 'rifle']);
  expect([n.loot.money, f.money, f.items.length, f.inventory]).toEqual([0, 76_000, 1, {}]);
  expect(stats(f).arms[0].tier).toBe(0);
  // 되찾으러 가다 빈손으로 또 쓰러져도 빈 짐이 먼저 떨어뜨린 짐을 가리지 않는다. 다 팔아 0개인 것도 짐이 아니다
  f.inventory = { wheat: 0 };
  expect(dropOnDeath(f, 'normal', { x: 0, z: 0 }, 1, 'd2')).toBeNull();
  const h = rich(), hd = dropOnDeath(h, 'hard', { x: 0, z: 0 }, 0, 'd')!;
  expect([hd.loot.money, h.money, h.bank]).toEqual([76_000, 0, 5000]);
});

test('결투 중에 꺼내 쓴 무기는 다시 넣어도 쓰러지면 떨어뜨리고, 꺼내지 않은 것은 남는다', () => {
  const f = rich(), used = buyItem(f, 'sniper', 1)!, kept = buyItem(f, 'smg', 1)!;
  const d = dropOnDeath(f, 'normal', { x: 0, z: 0 }, 0, 'd', new Set([used.id]))!;
  expect(d.loot.items.map((i) => i.kind).sort()).toEqual(['armor', 'rifle', 'sniper']);
  expect(f.items.map((i) => i.id)).toContain(kept.id);
});

test('두 사람이 동시에 주워도 한 사람만 갖고 복사되지 않는다. 60초가 지나면 사라진다', () => {
  const dead = rich(), a = newFarm(0), b = newFarm(0);
  const before = total([dead, a, b]);
  const d = dropOnDeath(dead, 'hard', { x: 1, z: 2 }, 100, 'd')!;
  const got = [pickUp(d, 'a', 110), pickUp(d, 'b', 110)];
  expect(got.filter(Boolean)).toHaveLength(1);
  if (got[0]) receive(a, got[0]);
  if (got[1]) receive(b, got[1]);
  expect(total([dead, a, b])).toEqual(before);
  expect(stats(a).arms[0].kind).toBe('rifle'); // 빈 자리라 바로 입는다
  const late = dropOnDeath(rich(), 'normal', { x: 0, z: 0 }, 0, 'e')!;
  expect(pickUp(late, 'a', 60)).toBeNull();
});

test('짐을 주워 간 봇이 쓰러지면 내 짐이 줄지도 늘지도 않고 그대로 다시 나온다', () => {
  const f = rich(), before = total([f]);
  const d = dropOnDeath(f, 'hard', { x: 0, z: 0 }, 0, 'd')!;
  const again = { ...d, at: 50, taken: null, loot: mergeLoot([{ items: [], goods: {}, money: 0 }, pickUp(d, 'bot1', 5)!]) };
  expect(pickUp(d, 'me', 51)).toBeNull();
  receive(f, pickUp(again, 'me', 100)!);
  expect(total([f])).toEqual(before);
});
