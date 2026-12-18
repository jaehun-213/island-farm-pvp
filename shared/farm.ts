import crops from '../data/crops.json';
import farm from '../data/farm.json';

export type CropId = keyof typeof crops;
export type Tile = { crop: CropId; plantedAt: number } | null;
export type Farm = { money: number; rod: number; seeds: Record<string, number>; inventory: Record<string, number>; tiles: Tile[] };

export const newFarm = (now: number): Farm => ({
  money: farm.startMoney,
  rod: 0,
  seeds: {},
  inventory: {},
  tiles: Array.from({ length: farm.size * farm.size }, () => ({ crop: farm.startCrop as CropId, plantedAt: now })),
});

// 0 새싹, 1 자라는 중(절반 지남), 2 다 자람
export function stageOf(tile: Tile, now: number) {
  if (!tile) return -1;
  const t = (now - tile.plantedAt) / 1000 / crops[tile.crop].growSeconds;
  return t >= 1 ? 2 : t >= 0.5 ? 1 : 0;
}

// 빈 칸에만 심고, 상점에서 산 씨앗 1개를 쓴다
export function plant(f: Farm, i: number, crop: CropId, now: number) {
  if (f.tiles[i] || !f.seeds[crop]) return false;
  f.seeds[crop]--;
  f.tiles[i] = { crop, plantedAt: now };
  return true;
}

// 다 자란 작물 1개를 얻고 식물은 새싹부터 다시 자란다
export function harvest(f: Farm, i: number, now: number) {
  const tile = f.tiles[i];
  if (stageOf(tile, now) !== 2) return false;
  f.inventory[tile!.crop] = (f.inventory[tile!.crop] ?? 0) + 1;
  tile!.plantedAt = now;
  return true;
}

// 갈아엎기: 씨앗값은 돌려주지 않는다
export function plow(f: Farm, i: number) {
  if (!f.tiles[i]) return false;
  f.tiles[i] = null;
  return true;
}
