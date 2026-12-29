import items from '../data/items.json';
import W from '../data/weapons.json';
import C from '../data/combat.json';
import { bonus } from './enchant';
import type { Farm, Item } from './farm';
import { skillsOf, total, type Gains } from './skills';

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
// 인챈트와 능력까지 셈한 무기. tier 0 = 처음부터 가진 낡은 무기, gun: 총의 수치(칼은 없다), swap·ads: 바꿔 들기·조준에 걸리는 초, hush: 발소리가 들리는 거리의 배수, boost: 피해 인챈트의 배수, reach·cooldown: 칼이 닿는 거리와 다시 휘두르기까지의 초
export type Arm = { kind: Exclude<Kind, Piece>; tier: number; attack: number; run: number; swap: number; ads: number; hush: number; boost: number; reach: number; cooldown: number; gun?: Gun };
// 몸: 최대 체력, 받는 피해의 배수(단단함), 머리 피해와 앞에서 맞은 칼 피해의 배수, 움직이며 쏠 때 퍼지는 배수, 조준하고 걸을 때 느려지는 배수, 구르기 대기, 구급상자·쓰러뜨리기 회복
export type Body = { hp: number; guard: number; head: number; blade: number; sway: number; heavy: number; roll: number; pack: number; kill: number; stride: number };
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
export const armOfTier = (kind: Arm['kind'], tier: number, slots: Item['slots'] = [], gains: Gains = {}): Arm => {
  const g = gunOf(kind), b = (id: Parameters<typeof bonus>[1]) => bonus(slots, id), quick = 1 - (gains.quick ?? 0);
  return {
    kind, tier, attack: tier ? tierOf(tier).attack : items.free, run: (g ?? W.knife).run * (1 + (gains.run ?? 0)), swap: W.swap * quick, ads: W.adsSeconds * quick, hush: 1 - (gains.hush ?? 0), boost: 1 + b('might') + b('sharp'),
    reach: W.knife.range * (1 + b('reach')), cooldown: W.knife.cooldown * (1 - b('swift')),
    gun: g && { ...g, rate: g.rate * (1 + b('rapid')), mag: Math.ceil(g.mag * (1 + b('mag'))), reload: g.reload * (1 - (gains.reload ?? 0)), head: g.head * (1 + b('vital')), kick: g.kick.map((k) => k * (1 - b('kick'))), range: [g.range[0] * (1 + b('barrel')), ...g.range.slice(1)] },
  };
};
// 몸은 방어력과, 상의·하의에 붙은 인챈트를 모두 모은 것과, 캐릭터가 배운 능력으로 정해진다
const guardOf = (defense: number, more: number) => { const k = items.defenseHalf + defense; return k / (k + more); };
export const bodyOf = (defense = 0, slots: Item['slots'] = [], gains: Gains = {}): Body => ({
  hp: items.hp + (gains.hp ?? 0), guard: guardOf(defense, bonus(slots, 'solid')), head: 1 - bonus(slots, 'helm'), blade: 1 - bonus(slots, 'ward'), sway: 1 - bonus(slots, 'brace'), heavy: 1 - bonus(slots, 'knee'),
  roll: C.roll.cooldown * (1 - (gains.roll ?? 0)), pack: Math.round(C.packs.heal * (1 + (gains.pack ?? 0))), kill: C.killHeal + (gains.kill ?? 0), stride: C.stroll * (1 + (gains.stride ?? 0) + (gains.run ?? 0)),
});
export const stats = (f: Farm) => {
  const gains = total(skillsOf(f)), [top, pants] = [worn(f, 'top'), worn(f, 'pants')], defense = defenseOf('top', top?.tier) + defenseOf('pants', pants?.tier);
  const arms = (['main', 'sub'] as const).map((s, k) => {
    const w = worn(f, s);
    return w ? armOfTier(w.kind as Arm['kind'], w.tier, w.slots, gains) : armOfTier(W.free[k] as Arm['kind'], 0, [], gains);
  });
  return { arms, defense, top: top?.tier ?? 0, pants: pants?.tier ?? 0, body: bodyOf(defense, [...(top?.slots ?? []), ...(pants?.slots ?? [])], gains) };
};

// 활과 검이 있던 때의 저장: 활은 돌격소총, 검은 칼로 바꾸고 입던 자리도 옮긴다(등급과 값은 그대로)
export function renew(f: Farm) {
  for (const i of [...f.items, ...f.storage.items]) i.kind = (W.old as Record<string, Kind>)[i.kind] ?? i.kind;
  const old = f.equip as { weapon?: string };
  const id = old.weapon;
  delete old.weapon;
  if (id) equipItem(f, id);
  // 갑옷이 한 벌이던 때의 저장: 상의로 바꾸고 같은 등급의 하의를 함께 준다
  for (const list of [f.items, f.storage.items]) for (const i of [...list]) if ((i.kind as string) === 'armor') {
    const pants: Item = { ...i, id: newId(f), kind: 'pants', slots: i.slots.map(() => null) };
    i.kind = 'top';
    list.splice(list.indexOf(i) + 1, 0, pants);
    for (const e of [f.equip, ...f.heroes.map((h) => h.equip)] as (Farm['equip'] & { armor?: string })[]) if (e.armor === i.id) Object.assign(e, { top: i.id, pants: pants.id });
  }
  for (const e of [f.equip, ...f.heroes.map((h) => h.equip)] as { armor?: string }[]) delete e.armor;
  return f;
}

// 피해 = 무기 피해 × 공격력% × K / (K + 방어력). 반올림은 맞은 총알을 모두 더한 뒤 한 번
export const damage = (amount: number, attack: number, defense: number) => (amount * (attack / 100) * items.defenseHalf) / (items.defenseHalf + defense);
