import enchants from '../data/enchants.json';
import type { Farm } from './farm';
import { wearing } from './items';

// 은행: 소지금 ↔ 은행 돈. 있는 만큼만 옮기고 옮긴 돈을 돌려준다. 합계는 늘 같다
export const amount = (n: number, have = 0) => Math.max(0, Math.min(Math.floor(n), have));
export function deposit(f: Farm, n: number) {
  const m = amount(n, f.money);
  f.money -= m;
  f.bank += m;
  return m;
}
export function withdraw(f: Farm, n: number) {
  const m = amount(n, f.bank);
  f.bank -= m;
  f.money += m;
  return m;
}

// 보관함: 입지 않은 장비와 인챈트 조각을 맡기고 찾는다. 작물·물고기는 창고(auto.ts)에 넣는다. 옮기기만 하므로 개수는 늘 같다
export function storeItem(f: Farm, id: string) {
  const item = f.items.find((i) => i.id === id);
  if (!item || wearing(f, id)) return false;
  f.items = f.items.filter((i) => i !== item);
  f.storage.items.push(item);
  return true;
}
export function takeItem(f: Farm, id: string) {
  const item = f.storage.items.find((i) => i.id === id);
  if (!item) return false;
  f.storage.items = f.storage.items.filter((i) => i !== item);
  f.items.push(item);
  return true;
}
export const shift = (from: Record<string, number>, to: Record<string, number>, kind: string, n = Infinity) => {
  const m = amount(n, from[kind]);
  if (m) (from[kind] -= m), (to[kind] = (to[kind] ?? 0) + m);
  if (!from[kind]) delete from[kind];
  return m;
};
export const storeGoods = (f: Farm, kind: string, n?: number) => (kind === enchants.shard ? shift(f.inventory, f.storage.goods, kind, n) : 0);
export const takeGoods = (f: Farm, kind: string, n?: number) => shift(f.storage.goods, f.inventory, kind, n);
