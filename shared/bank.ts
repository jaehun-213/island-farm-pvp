import type { Farm } from './farm';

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
