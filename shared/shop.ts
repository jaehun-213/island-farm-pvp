import crops from '../data/crops.json';
import fish from '../data/fish.json';
import type { CropId, Farm } from './farm';
import { localFish } from './fish';

// 가격은 항상 data에서 다시 계산한다(화면이 보낸 값은 쓰지 않음)
export const sellPrice = (id: string) =>
  crops[id as CropId]?.sellPrice ?? [...fish.table, ...localFish].find((f) => f.id === id)?.price ?? 0;

export function sellAll(f: Farm, id: string) {
  const n = f.inventory[id] ?? 0;
  if (!n || !sellPrice(id)) return 0;
  f.inventory[id] = 0;
  f.money += n * sellPrice(id);
  return n;
}

export function buySeed(f: Farm, crop: CropId, n = 1) {
  const price = crops[crop].seedPrice * n;
  if (f.money < price) return false;
  f.money -= price;
  f.seeds[crop] = (f.seeds[crop] ?? 0) + n;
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
