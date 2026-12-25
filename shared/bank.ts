import type { Farm } from './farm';
import { wearing } from './items';

// 은행: 소지금 ↔ 은행 돈. 있는 만큼만 옮기고 옮긴 돈을 돌려준다. 합계는 늘 같다
const move = (amount: number, have: number) => Math.max(0, Math.min(Math.floor(amount), have));
export function deposit(f: Farm, amount: number) {
  const m = move(amount, f.money);
  f.money -= m;
  f.bank += m;
  return m;
}
export function withdraw(f: Farm, amount: number) {
  const m = move(amount, f.bank);
  f.bank -= m;
  f.money += m;
  return m;
}

// 보관함: 입지 않은 장비, 작물·물고기를 맡기고 찾는다. 옮기기만 하므로 개수는 늘 같다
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
const shift = (from: Record<string, number>, to: Record<string, number>, kind: string) => {
  const n = from[kind] ?? 0;
  delete from[kind];
  if (n > 0) to[kind] = (to[kind] ?? 0) + n;
  return n;
};
export const storeGoods = (f: Farm, kind: string) => shift(f.inventory, f.storage.goods, kind);
export const takeGoods = (f: Farm, kind: string) => shift(f.storage.goods, f.inventory, kind);
