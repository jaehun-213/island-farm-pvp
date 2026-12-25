import { expect, test } from 'vitest';
import { newFarm } from './farm';
import { cropsOf } from './lands';
import { deliver, nextOrders, ordersOf } from './orders';
import { sellPrice } from './shop';

const H = 3600e3;
test('작물 주문: 셋씩 나오고, 그냥 파는 것보다 비싸며, 한 번만 건넬 수 있고, 한 시간 뒤에 새로 바뀐다', () => {
  const f = newFarm(0), now = 1000 * H + 5000;
  const list = ordersOf(f, now);
  expect(list).toHaveLength(3);
  for (const o of list) expect(o.pay).toBeGreaterThan(o.n * sellPrice(o.id) * 1.4);
  expect(list.find((o) => o.id === 'wheat')).toMatchObject({ n: 30, pay: 960 });
  expect(deliver(f, 'wheat', now)).toBe(false);
  f.inventory.wheat = 35;
  f.money = 0;
  expect(deliver(f, 'wheat', now)).toBe(true);
  expect([f.money, f.inventory.wheat]).toEqual([960, 5]);
  f.inventory.wheat = 30;
  expect(deliver(f, 'wheat', now)).toBe(false);
  expect(ordersOf(f, now).filter((o) => o.done)).toHaveLength(1);
  expect(deliver(f, 'wheat', now + nextOrders(now))).toBe(true);
});

test('작물 주문: 개간이 끝난 땅의 작물만 나오고, 여러 땅이면 때마다 달라진다', () => {
  const f = newFarm(0);
  f.fields.desert = { land: 0, tiles: Array(9).fill(null), readyAt: 0 };
  f.fields.volcano = { land: 0, tiles: Array(9).fill(null), readyAt: null };
  const seen = new Set<string>();
  for (let k = 0; k < 60; k++) for (const o of ordersOf(f, k * H)) seen.add(o.id);
  expect([...seen].sort()).toEqual([...cropsOf('home'), ...cropsOf('desert')].sort());
});
