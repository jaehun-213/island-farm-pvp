import crops from '../data/crops.json';
import cfg from '../data/orders.json';
import type { CropId, Farm } from './farm';
import { gain } from './skills';
import { cropsOf, fieldOf, isReady, landIds } from './lands';

// 상점의 작물 주문: 한 시간마다 셋씩 바뀐다. 값은 그 땅에서 가장 버는 작물을 같은 시간 키운 값보다 조금 비싸서, 싼 작물도 몇 칸 키워 둘 까닭이 된다
export type Order = { id: CropId; n: number; pay: number; done: boolean };
const every = cfg.minutes * 60e3;
const perHour = (id: CropId) => (3600 / crops[id].growSeconds) * crops[id].sellPrice; // 한 칸이 한 시간에 버는 돈
export const nextOrders = (now: number) => every - (now % every);
export function ordersOf(f: Farm, now: number): Order[] {
  const slot = Math.floor(now / every);
  const all = landIds.filter((l) => isReady(fieldOf(f, l), now)).flatMap((land) => {
    const ids = cropsOf(land), hours = Math.max(1, Math.round(fieldOf(f, land)!.tiles.length * cfg.share)); // 땅의 1할이 한 시간 키우는 만큼
    const best = Math.max(...ids.map(perHour));
    return ids.map((id) => ({ id, n: Math.round((hours * 3600) / crops[id].growSeconds), pay: Math.round((hours * best * cfg.pay * (1 + gain(f, 'order'))) / 10) * 10, done: f.orders.slot === slot && f.orders.done.includes(id) }));
  });
  // 때마다 다르되 같은 때에는 늘 같은 순서로 고른다
  const mix = (id: string) => [...`${slot}${id}`].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 9973;
  return all.sort((a, b) => mix(a.id) - mix(b.id)).slice(0, cfg.count);
}
export function deliver(f: Farm, id: string, now: number) {
  const o = ordersOf(f, now).find((q) => q.id === id);
  if (!o || o.done || (f.inventory[id] ?? 0) < o.n) return false;
  const slot = Math.floor(now / every);
  f.orders = { slot, done: [...(f.orders.slot === slot ? f.orders.done : []), id] };
  f.inventory[id] -= o.n;
  f.money += o.pay;
  return true;
}
