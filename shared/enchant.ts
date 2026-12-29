import E from '../data/enchants.json';
import crops from '../data/crops.json';
import type { CropId, Farm, Item } from './farm';
import { cropsOf, type LandId } from './lands';

// 인챈트: 장비 칸에 붙이는 효과. 칸에는 "효과:단계"로 적어 두고, 능력치는 저장하지 않고 입을 때마다 다시 셈한다(떼면 정확히 원래대로)
export type EnchantId = keyof typeof E.list;
type Enchant = { on: 'gun' | 'knife' | 'top' | 'pants' | 'armor'; by: number[]; power?: boolean }; // power: 능력치 인챈트(한 장비에 하나만)
export const enchantOf = (id: EnchantId) => E.list[id] as Enchant;
export const mark = (id: EnchantId, level: number) => `${id}:${level}`;
export const readSlot = (s: string | null): { id: EnchantId; level: number } | null => {
  const [id, level] = (s ?? '').split(':');
  return id in E.list && E.list[id as EnchantId].by[+level - 1] !== undefined ? { id: id as EnchantId, level: +level } : null;
};
// 그 장비에 붙일 수 있는 효과, 등급만큼 열린 칸 수, 붙어 있는 효과의 크기(없으면 0)
export const enchantsFor = (kind: Item['kind']) => {
  const fits = kind === 'top' || kind === 'pants' ? [kind, 'armor'] : [kind === 'knife' ? kind : 'gun'];
  return (Object.keys(E.list) as EnchantId[]).filter((id) => fits.includes(enchantOf(id).on));
};
export const openSlots = (it: Item) => Math.min(it.tier, it.slots.length);
export const bonus = (slots: Item['slots'], id: EnchantId) => slots.reduce((n, s) => { const e = readSlot(s); return e?.id === id ? n + enchantOf(id).by[e.level - 1] : n; }, 0);

// 값: 돈, 인챈트 조각, 그 땅의 작물 아무거나. 능력치 인챈트는 훨씬 비싸다
export type Cost = { money: number; shards: number; crops: [land: LandId, n: number][] };
export const costOf = (id: EnchantId, level: number): Cost => {
  const c = E.costs[level - 1], [m, g] = enchantOf(id).power ? [E.power.money, E.power.goods] : [1, 1];
  return { money: c.money * m, shards: c.shards * g, crops: Object.entries(c.crops).map(([l, n]) => [l as LandId, n * g]) };
};
export const cropCount = (f: Farm, land: LandId) => cropsOf(land).reduce((n, c) => n + (f.inventory[c] ?? 0), 0);

// 붙일 수 없으면 그 까닭을, 되면 빈 글자를 준다
export type Refusal = '' | 'locked' | 'wrong' | 'full' | 'twice' | 'power' | 'level' | 'poor';
export function refusal(f: Farm, item: Item, slot: number, id: EnchantId, level: number): Refusal {
  if (!(slot >= 0 && slot < openSlots(item))) return 'locked';
  if (!enchantsFor(item.kind).includes(id) || !enchantOf(id).by[level - 1]) return 'wrong';
  const now = readSlot(item.slots[slot]), rest = item.slots.filter((_, k) => k !== slot).map(readSlot);
  if (now && now.id !== id) return 'full'; // 다른 효과를 붙이려면 먼저 뗀다
  if (now && now.level >= level) return 'level';
  if (rest.some((e) => e?.id === id)) return 'twice';
  if (enchantOf(id).power && rest.some((e) => e && enchantOf(e.id).power)) return 'power';
  const c = costOf(id, level);
  return f.money < c.money || (f.inventory[E.shard] ?? 0) < c.shards || c.crops.some(([l, n]) => cropCount(f, l) < n) ? 'poor' : '';
}
// 붙이기·단계 올리기: 새 단계 값을 모두 낸다. 작물은 싼 것부터 쓴다
export function enchant(f: Farm, itemId: string, slot: number, id: EnchantId, level: number) {
  const item = f.items.find((i) => i.id === itemId);
  if (!item || refusal(f, item, slot, id, level)) return false;
  const c = costOf(id, level);
  f.money -= c.money;
  f.inventory[E.shard] -= c.shards;
  for (const [land, n] of c.crops) {
    let left = n;
    for (const k of cropsOf(land).sort((a: CropId, b: CropId) => crops[a].sellPrice - crops[b].sellPrice)) {
      const pay = Math.min(left, f.inventory[k] ?? 0);
      if (pay) f.inventory[k] -= pay;
      left -= pay;
    }
  }
  item.slots[slot] = mark(id, level);
  return true;
}
// 떼기: 무료, 낸 것은 돌려주지 않는다
export function strip(f: Farm, itemId: string, slot: number) {
  const item = f.items.find((i) => i.id === itemId);
  if (!item?.slots[slot]) return false;
  item.slots[slot] = null;
  return true;
}
