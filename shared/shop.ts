import crops from '../data/crops.json';
import enchants from '../data/enchants.json';
import farm from '../data/farm.json';
import fish from '../data/fish.json';
import { amount } from './bank';
import type { CropId, Farm } from './farm';
import { localFish } from './fish';
import { dayOf } from './pvp';
import { gain } from './skills';

// 가격은 항상 data에서 다시 계산한다(화면이 보낸 값은 쓰지 않음)
export const sellPrice = (id: string) =>
  crops[id as CropId]?.sellPrice ?? [...fish.table, ...localFish].find((f) => f.id === id)?.price ?? 0;
// 지금 캐릭터가 n개를 팔 때 받는 돈(능력으로 더 받는 몫까지)
export const worth = (f: Farm, id: string, n: number) => Math.floor(n * sellPrice(id) * (1 + gain(f, id in crops ? 'sell' : 'catch')) + 1e-6);

// n개를 판다(개수를 안 주면 모두)
export function sell(f: Farm, id: string, n = Infinity) {
  const m = amount(n, f.inventory[id]);
  if (!m || !sellPrice(id)) return 0;
  f.money += worth(f, id, m);
  f.inventory[id] -= m;
  return m;
}

export function buySeed(f: Farm, crop: CropId, n = 1) {
  const price = crops[crop].seedPrice * n;
  if (f.money < price) return false;
  f.money -= price;
  f.seeds[crop] = (f.seeds[crop] ?? 0) + n;
  return true;
}

// 남은 씨앗 팔기: 산 값의 절반
export const seedWorth = (crop: string, n: number) => Math.floor(crops[crop as CropId].seedPrice * n * farm.seedRate);
export function sellSeed(f: Farm, crop: string, n: number) {
  const m = amount(n, f.seeds[crop]);
  if (!m) return 0;
  f.money += seedWorth(crop, m);
  f.seeds[crop] -= m;
  return m;
}

// 인챈트 조각: 낚시로 안 나올 때 돈으로 산다. 하나 살 때마다 값이 times배로 오르고 자정에 처음 값으로 돌아온다. 되팔 수는 없다
const S = enchants.shop;
const bought = (f: Farm, now: number) => (f.shards.day === dayOf(now / 1000) ? f.shards.n : 0);
// 다음 하나의 값: 앞 두 자리만 남긴다(적어도 round 단위)
export const shardCost = (f: Farm, now: number) => {
  const p = S.price * S.times ** bought(f, now), unit = Math.max(S.round, 10 ** (Math.floor(Math.log10(p)) - 1));
  return Math.round(p / unit) * unit;
};
export function buyShard(f: Farm, now: number) {
  const cost = shardCost(f, now);
  if (f.money < cost) return false;
  f.money -= cost;
  f.inventory[enchants.shard] = (f.inventory[enchants.shard] ?? 0) + 1;
  f.shards = { day: dayOf(now / 1000), n: bought(f, now) + 1 };
  return true;
}

// 낚싯대는 한 단계씩 올린다
export function buyRod(f: Farm) {
  const next = fish.rods[f.rod + 1];
  if (!next || f.money < next.price) return false;
  f.money -= next.price;
  f.rod++;
  return true;
}
