import items from '../data/items.json';
import W from '../data/weapons.json';
import type { Farm, Item } from './farm';

// 장비: 총 5종과 칼 3등급, 갑옷 3등급. 값과 능력치는 data/items.json에서만 읽는다
export type Kind = Item['kind'];
export const tierOf = (tier: number) => items.tiers[tier - 1];
export const priceOf = (tier: number) => tierOf(tier)?.price ?? Infinity;
export type Slot = 'main' | 'sub' | 'armor';
export type Arm = { kind: Exclude<Kind, 'armor'>; tier: number; attack: number }; // tier 0 = 처음부터 가진 낡은 무기
export const slotOf = (k: Kind): Slot => (k === 'armor' ? 'armor' : W.sub.includes(k) ? 'sub' : 'main');
export const wearing = (f: Farm, id: string) => Object.values(f.equip).includes(id);
export const newId = (f: Farm) => `i${[...f.items, ...f.storage.items].reduce((m, i) => Math.max(m, +i.id.slice(1) || 0), 0) + 1}`;

export function buyItem(f: Farm, kind: Kind, tier: 1 | 2 | 3) {
  const price = priceOf(tier);
  if (f.money < price) return null;
  f.money -= price;
  const item: Item = { id: newId(f), kind, tier, slots: Array(items.slots).fill(null) };
  f.items.push(item);
  return item;
}

// 입기: 주무기·보조무기·갑옷 자리마다 하나
export function equipItem(f: Farm, id: string) {
  const item = f.items.find((i) => i.id === id);
  if (!item) return false;
  f.equip[slotOf(item.kind)] = id;
  return true;
}
export function unequip(f: Farm, slot: Slot) {
  delete f.equip[slot];
}
// 팔기: 입지 않은 장비만, 산 값의 sellRate만큼 받는다. 봇에게서 주운 것은 foundRate만큼
export const sellPriceOf = (i: Item) => Math.floor(priceOf(i.tier) * (i.found ? items.foundRate : items.sellRate));
export function sellItem(f: Farm, id: string) {
  const item = f.items.find((i) => i.id === id);
  if (!item || wearing(f, id)) return 0;
  f.items = f.items.filter((i) => i !== item);
  const pay = sellPriceOf(item);
  f.money += pay;
  return pay;
}
export const worn = (f: Farm, slot: Slot) => f.items.find((i) => i.id === f.equip[slot]);

// 지금 입은 장비로 정해지는 능력치(입고 벗을 때마다 처음부터 다시 계산한다). 빈 무기 자리는 낡은 권총과 주머니칼
export const armOfTier = (kind: Arm['kind'], tier: number): Arm => ({ kind, tier, attack: tier ? tierOf(tier).attack : items.free });
export const stats = (f: Farm) => {
  const a = worn(f, 'armor');
  const arms = (['main', 'sub'] as const).map((s, k) => {
    const w = worn(f, s);
    return w ? armOfTier(w.kind as Arm['kind'], w.tier) : armOfTier(W.free[k] as Arm['kind'], 0);
  });
  return { arms, defense: a ? tierOf(a.tier).defense : 0, armor: a?.tier ?? 0 };
};

// 활과 검이 있던 때의 저장: 활은 돌격소총, 검은 칼로 바꾸고 입던 자리도 옮긴다(등급과 값은 그대로)
export function renew(f: Farm) {
  for (const i of [...f.items, ...f.storage.items]) i.kind = (W.old as Record<string, Kind>)[i.kind] ?? i.kind;
  const old = f.equip as { weapon?: string };
  const id = old.weapon;
  delete old.weapon;
  if (id) equipItem(f, id);
  return f;
}

// 피해 = 무기 피해 × 공격력% × K / (K + 방어력). 반올림은 맞은 총알을 모두 더한 뒤 한 번
export const damage = (amount: number, attack: number, defense: number) => (amount * (attack / 100) * items.defenseHalf) / (items.defenseHalf + defense);
