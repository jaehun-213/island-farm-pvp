import crops from '../data/crops.json';
import farm from '../data/farm.json';
import { newRecord, type Record as PvpRecord } from './pvp';

export type CropId = keyof typeof crops;
export type Tile = { crop: CropId; plantedAt: number } | null;
// 장비 하나: 종류, 등급(1~3), 추가 효과 칸 3개(인챈트용, 지금은 비어 있음)
export type Item = { id: string; kind: 'sword' | 'bow' | 'armor'; tier: 1 | 2 | 3; slots: (string | null)[] };
export type Farm = {
  money: number; rod: number; land: number; seeds: Record<string, number>; inventory: Record<string, number>; tiles: Tile[];
  bank: number; items: Item[]; equip: { weapon?: string; armor?: string }; pvp: PvpRecord;
  storage: { items: Item[]; goods: Record<string, number> }; // 은행 보관함: 쓰러져도 떨어뜨리지 않는다
};

export const newFarm = (now: number): Farm => ({
  money: farm.startMoney,
  rod: 0,
  land: 0,
  seeds: {},
  inventory: {},
  bank: 0,
  items: [],
  storage: { items: [], goods: {} },
  equip: {},
  pvp: newRecord(),
  tiles: Array.from({ length: farm.size * farm.size }, () => ({ crop: farm.startCrop as CropId, plantedAt: now })),
});

// 0 새싹, 1 자라는 중(절반 지남), 2 다 자람
export function stageOf(tile: Tile, now: number) {
  if (!tile) return -1;
  const t = (now - tile.plantedAt) / 1000 / crops[tile.crop].growSeconds;
  return t >= 1 ? 2 : t >= 0.5 ? 1 : 0;
}

// 다 자랄 때까지 남은 초(다 자랐거나 빈 칸이면 0)
export const secondsLeft = (tile: Tile, now: number) =>
  tile ? Math.max(0, Math.ceil(crops[tile.crop].growSeconds - (now - tile.plantedAt) / 1000)) : 0;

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

// 칸 번호 → [x, z]. 처음은 가운데 정사각형(줄 순서), 그 뒤는 바깥 테두리를
// 왼쪽 위 모서리부터 시계 방향으로 한 바퀴씩 돈다
export function tileCoords(count: number) {
  const half = (farm.size - 1) / 2;
  const out: [number, number][] = [];
  for (let z = -half; z <= half; z++) for (let x = -half; x <= half; x++) out.push([x, z]);
  const turn = (x: number, z: number) => (Math.atan2(x, -z) + Math.PI / 4 + 2 * Math.PI) % (2 * Math.PI);
  for (let r = half + 1; out.length < count; r++) {
    const ring: [number, number][] = [];
    for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) if (Math.max(Math.abs(x), Math.abs(z)) === r) ring.push([x, z]);
    out.push(...ring.sort((a, b) => turn(...a) - turn(...b)));
  }
  return out.slice(0, count);
}

// 걷는 섬의 한 변(m). 밭 둘레로 늘 1칸 이상 남고, 땅을 살 때마다 반드시 커진다.
// 밭의 바깥 테두리 r번째 줄은 r번에 나눠 채우므로, 다음 줄까지 늘어날 2m를 r로 나눠 조금씩 키운다
export function islandSize(count: number) {
  let r = (farm.size - 1) / 2;
  while ((2 * r + 1) ** 2 < count) r++;
  const inside = r > (farm.size - 1) / 2 ? (2 * r - 1) ** 2 : count - farm.expandTiles;
  const bought = Math.ceil((count - inside) / farm.expandTiles);
  return 2 * r + 1 + 2 * farm.margin + (2 * (bought - 1)) / r;
}

// 땅 확장: 단계별 가격을 내고 빈 칸 8개가 늘어난다
export function expand(f: Farm) {
  const cost = farm.expandCosts[f.land];
  if (cost === undefined || f.money < cost) return false;
  f.money -= cost;
  f.land++;
  f.tiles.push(...Array<Tile>(farm.expandTiles).fill(null));
  return true;
}
