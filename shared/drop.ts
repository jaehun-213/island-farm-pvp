import P from '../data/pvp.json';
import type { Farm, Item } from './farm';
import { equipItem, newId, slotOf, wearing, worn } from './items';

// 노멀·하드에서 쓰러지면 떨어뜨리는 것. 떨어진 꾸러미는 60초 동안 남고, 먼저 주운 한 사람만 갖는다
export type Loot = { items: Item[]; goods: Record<string, number>; money: number };
export type Drop = { id: string; x: number; z: number; at: number; loot: Loot; taken: string | null };

export const canEnter = (f: Farm, mode: string) => mode !== 'hard' || f.money >= P.hardEntry;

// 노멀: 입은 장비 + 가방의 작물·물고기. 하드: 거기에 들고 있는 돈 전부. 은행 돈과 입지 않은 장비는 안전
// drawn: 이번 결투에서 꺼내 쓴 무기. 쓰러지기 전에 싼 총으로 바꿔 잃지 않는 꾀를 막으려고 함께 떨어뜨린다
export function dropOnDeath(f: Farm, mode: string, at: { x: number; z: number }, now: number, id: string, drawn?: Set<string>): Drop | null {
  if (mode !== 'normal' && mode !== 'hard') return null;
  const items = f.items.filter((i) => wearing(f, i.id) || drawn?.has(i.id));
  const loot: Loot = { items, goods: Object.fromEntries(Object.entries(f.inventory).filter(([, n]) => n > 0)), money: mode === 'hard' ? f.money : 0 };
  if (!items.length && !loot.money && !Object.keys(loot.goods).length) return null; // 잃을 것이 없으면 짐도 없다
  f.items = f.items.filter((i) => !items.includes(i));
  f.equip = {};
  f.inventory = {};
  f.money -= loot.money;
  return { id, x: at.x, z: at.z, at: now, loot, taken: null };
}

export const alive = (d: Drop, now: number) => !d.taken && now - d.at < P.dropSeconds;

// 줍기: 이미 누가 주웠거나 60초가 지났으면 아무것도 없다(동시에 눌러도 한 사람만)
export function pickUp(d: Drop, who: string, now: number) {
  if (!alive(d, now)) return null;
  d.taken = who;
  return d.loot;
}

// 남의 짐을 주워 간 사람이 쓰러지면 그 짐까지 한 꾸러미로 떨어뜨린다
export const mergeLoot = (all: Loot[]): Loot => all.reduce((a, b) => {
  const goods = { ...a.goods };
  for (const [k, n] of Object.entries(b.goods)) goods[k] = (goods[k] ?? 0) + n;
  return { items: [...a.items, ...b.items], goods, money: a.money + b.money };
}, { items: [], goods: {}, money: 0 });

// 주운 것을 내 것으로: 장비는 새 번호를 붙여 넣고, 빈 자리면 바로 입는다
export function receive(f: Farm, loot: Loot) {
  for (const it of loot.items) {
    const mine = { ...it, id: newId(f) };
    f.items.push(mine);
    if (!worn(f, slotOf(it.kind))) equipItem(f, mine.id);
  }
  for (const [k, n] of Object.entries(loot.goods)) f.inventory[k] = (f.inventory[k] ?? 0) + n;
  f.money += loot.money;
}
