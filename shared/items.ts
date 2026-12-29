import items from '../data/items.json';
import W from '../data/weapons.json';
import C from '../data/combat.json';
import { bonus, enchantOf, readSlot } from './enchant';
import type { Farm, Item } from './farm';

// 장비: 총 5종과 칼, 갑옷 상의·하의가 3등급씩. 값과 능력치는 data/items.json에서만 읽는다
export type Kind = Item['kind'];
export const tierOf = (tier: number) => items.tiers[tier - 1];
export type Piece = 'top' | 'pants';
export const isArmor = (k: Kind): k is Piece => k === 'top' || k === 'pants';
export const priceOf = (tier: number, kind: Kind) => (tierOf(tier)?.price ?? Infinity) * (isArmor(kind) ? items.pieces[kind] : 1);
export const defenseOf = (kind: Piece, tier = 0) => tierOf(tier)?.defense[kind] ?? 0;
export const fullDefense = (tier: number) => defenseOf('top', tier) + defenseOf('pants', tier); // 상하의를 같은 등급으로 갖춰 입은 방어력
export type Slot = 'main' | 'sub' | Piece;
export type GunKind = keyof typeof W.guns;
export type Gun = { damage: number; pellets?: number; rate: number; mag: number; reload: number; range: number[]; head: number; run: number; spread: { hip: number; ads: number; move: number; shot: number; max: number; calm: number }; kick: number[]; zoom: number; near: number };
export const gunOf = (kind: string): Gun | undefined => W.guns[kind as GunKind];
// 인챈트까지 셈한 무기. tier 0 = 처음부터 가진 낡은 무기, gun: 총의 수치(칼은 없다), swap·ads: 바꿔 들기·조준에 걸리는 초, hush: 발소리가 들리는 거리의 배수, boost: 피해 인챈트의 배수
export type Arm = { kind: Exclude<Kind, Piece>; tier: number; attack: number; run: number; swap: number; ads: number; hush: number; boost: number; gun?: Gun };
// 몸: 최대 체력, 받는 피해의 배수(단단함), 구르기 대기, 구급상자·쓰러뜨리기 회복
export type Body = { hp: number; guard: number; roll: number; pack: number; kill: number };
export const slotOf = (k: Kind): Slot => (isArmor(k) ? k : W.sub.includes(k) ? 'sub' : 'main');
export const wearing = (f: Farm, id: string) => Object.values(f.equip).includes(id);
// 쉬는 캐릭터가 입던 번호도 피한다. 판 장비의 번호를 다시 쓰면 엉뚱한 장비를 입은 것이 된다
export const newId = (f: Farm) => `i${[...f.items, ...f.storage.items].map((i) => i.id).concat(f.heroes.flatMap((h) => Object.values(h.equip))).reduce((m, id) => Math.max(m, +id.slice(1) || 0), 0) + 1}`;

export function buyItem(f: Farm, kind: Kind, tier: 1 | 2 | 3) {
  const price = priceOf(tier, kind);
  if (f.money < price) return null;
  f.money -= price;
  const item: Item = { id: newId(f), kind, tier, slots: Array(items.slots).fill(null) };
  f.items.push(item);
  return item;
}

// 입기: 주무기·보조무기·상의·하의 자리마다 하나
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
export const sellPriceOf = (i: Item) => Math.floor(priceOf(i.tier, i.kind) * (i.found ? items.foundRate : items.sellRate));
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
// 능력치는 늘 원래 수치에서 새로 셈하고 data는 건드리지 않는다
export const armOfTier = (kind: Arm['kind'], tier: number, slots: Item['slots'] = []): Arm => {
  const g = gunOf(kind), b = (id: Parameters<typeof bonus>[1]) => bonus(slots, id), quick = 1 - b('quick');
  return {
    kind, tier, attack: tier ? tierOf(tier).attack : items.free, run: (g ?? W.knife).run * (1 + b('light')), swap: W.swap * quick, ads: W.adsSeconds * quick, hush: 1 - b('hush'), boost: 1 + b('might') + b('sharp'),
    gun: g && { ...g, rate: g.rate * (1 + b('rapid')), mag: Math.ceil(g.mag * (1 + b('mag'))), reload: g.reload * (1 - b('reload')), head: g.head * (1 + b('vital')), kick: g.kick.map((k) => k * (1 - b('kick'))), range: [g.range[0] * (1 + b('barrel')), ...g.range.slice(1)] },
  };
};
// 몸은 방어력과, 상의·하의에 붙은 인챈트를 모두 모은 것으로 정해진다
const guardOf = (defense: number, more: number) => { const k = items.defenseHalf + defense; return k / (k + more); };
export const bodyOf = (defense = 0, slots: Item['slots'] = []): Body => ({ hp: items.hp + bonus(slots, 'tough'), guard: guardOf(defense, bonus(slots, 'solid')), roll: C.roll.cooldown * (1 - bonus(slots, 'nimble')), pack: Math.round(C.packs.heal * (1 + bonus(slots, 'aid'))), kill: C.killHeal + bonus(slots, 'breath') });
export const stats = (f: Farm) => {
  const [top, pants] = [worn(f, 'top'), worn(f, 'pants')], defense = defenseOf('top', top?.tier) + defenseOf('pants', pants?.tier);
  const arms = (['main', 'sub'] as const).map((s, k) => {
    const w = worn(f, s);
    return w ? armOfTier(w.kind as Arm['kind'], w.tier, w.slots) : armOfTier(W.free[k] as Arm['kind'], 0);
  });
  return { arms, defense, top: top?.tier ?? 0, pants: pants?.tier ?? 0, body: bodyOf(defense, [...(top?.slots ?? []), ...(pants?.slots ?? [])]) };
};

// 활과 검이 있던 때의 저장: 활은 돌격소총, 검은 칼로 바꾸고 입던 자리도 옮긴다(등급과 값은 그대로)
export function renew(f: Farm) {
  for (const i of [...f.items, ...f.storage.items]) i.kind = (W.old as Record<string, Kind>)[i.kind] ?? i.kind;
  const old = f.equip as { weapon?: string };
  const id = old.weapon;
  delete old.weapon;
  if (id) equipItem(f, id);
  // 갑옷이 한 벌이던 때의 저장: 상의로 바꾸고 같은 등급의 하의를 함께 준다. 하의에 맞는 인챈트는 하의로 옮긴다
  for (const list of [f.items, f.storage.items]) for (const i of [...list]) if ((i.kind as string) === 'armor') {
    const goes = (s: string | null) => { const e = readSlot(s); return !!e && enchantOf(e.id).on === 'pants'; }, moved = i.slots.filter(goes);
    const pants: Item = { ...i, id: newId(f), kind: 'pants', slots: i.slots.map((_, k) => moved[k] ?? null) };
    Object.assign(i, { kind: 'top', slots: i.slots.map((s) => (goes(s) ? null : s)) });
    list.splice(list.indexOf(i) + 1, 0, pants);
    for (const e of [f.equip, ...f.heroes.map((h) => h.equip)] as (Farm['equip'] & { armor?: string })[]) if (e.armor === i.id) Object.assign(e, { top: i.id, pants: pants.id });
  }
  for (const e of [f.equip, ...f.heroes.map((h) => h.equip)] as { armor?: string }[]) delete e.armor;
  return f;
}

// 피해 = 무기 피해 × 공격력% × K / (K + 방어력). 반올림은 맞은 총알을 모두 더한 뒤 한 번
export const damage = (amount: number, attack: number, defense: number) => (amount * (attack / 100) * items.defenseHalf) / (items.defenseHalf + defense);
