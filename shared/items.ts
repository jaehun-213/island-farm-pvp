import items from '../data/items.json';
import type { Farm, Item } from './farm';

// 장비: 검·활 3등급, 갑옷 3등급. 값과 능력치는 data/items.json에서만 읽는다
export type Kind = Item['kind'];
export const tierOf = (tier: number) => items.tiers[tier - 1];
export const priceOf = (tier: number) => tierOf(tier)?.price ?? Infinity;
export const newId = (f: Farm) => `i${[...f.items, ...f.storage.items].reduce((m, i) => Math.max(m, +i.id.slice(1) || 0), 0) + 1}`;

export function buyItem(f: Farm, kind: Kind, tier: 1 | 2 | 3) {
  const price = priceOf(tier);
  if (f.money < price) return null;
  f.money -= price;
  const item: Item = { id: newId(f), kind, tier, slots: Array(items.slots).fill(null) };
  f.items.push(item);
  return item;
}

// 입기: 무기는 검·활 중 하나만, 갑옷은 하나만
export function equipItem(f: Farm, id: string) {
  const item = f.items.find((i) => i.id === id);
  if (!item) return false;
  f.equip[item.kind === 'armor' ? 'armor' : 'weapon'] = id;
  return true;
}
export function unequip(f: Farm, slot: 'weapon' | 'armor') {
  delete f.equip[slot];
}
// 팔기: 입지 않은 장비만, 산 값의 sellRate만큼 받는다. 봇에게서 주운 것은 foundRate만큼
export const sellPriceOf = (i: Item) => Math.floor(priceOf(i.tier) * (i.found ? items.foundRate : items.sellRate));
export function sellItem(f: Farm, id: string) {
  const item = f.items.find((i) => i.id === id);
  if (!item || f.equip.weapon === id || f.equip.armor === id) return 0;
  f.items = f.items.filter((i) => i !== item);
  const pay = sellPriceOf(item);
  f.money += pay;
  return pay;
}
export const worn = (f: Farm, slot: 'weapon' | 'armor') => f.items.find((i) => i.id === f.equip[slot]);

// 지금 입은 장비로 정해지는 능력치(입고 벗을 때마다 처음부터 다시 계산한다)
export const stats = (f: Farm) => {
  const w = worn(f, 'weapon'), a = worn(f, 'armor');
  return { attack: w ? tierOf(w.tier).attack : items.fist, defense: a ? tierOf(a.tier).defense : 0, weapon: w?.kind ?? 'none', weaponTier: w?.tier ?? 0, armor: a?.tier ?? 0 };
};

// 피해 = 공격력 × K / (K + 방어력), ±10% 변동(roll 0~1). 반올림은 마지막에 한 번
export const damage = (attack: number, defense: number, roll: number) =>
  Math.max(1, Math.round(((attack * items.defenseHalf) / (items.defenseHalf + defense)) * (1 + items.variance * (roll * 2 - 1))));
