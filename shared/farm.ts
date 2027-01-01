import { gain } from './skills';
import type { SkinId } from './skins';
import type { Hero } from './heroes';
import crops from '../data/crops.json';
import farm from '../data/farm.json';
import { type LandId, expandCost, fieldOf, isReady, land, landIds } from './lands';
import { newRecord, type Record as PvpRecord } from './pvp';
import { pace } from './tower';

export type CropId = keyof typeof crops;
export type Tile = { crop: CropId; plantedAt: number } | null;
// 장비 하나: 종류, 등급(1~3), 추가 효과 칸 3개(인챈트용, 지금은 비어 있음)
export type Item = { id: string; kind: 'rifle' | 'smg' | 'shotgun' | 'sniper' | 'pistol' | 'knife' | 'top' | 'pants'; tier: 1 | 2 | 3; slots: (string | null)[]; found?: true }; // found: 봇에게서 주운 것(싸게 팔린다)
// 밭 하나: 넓힌 단계, 칸들, 개간이 끝나는 시각(null이면 아직 시작 전). 무인도 밭은 Farm 자체(land·tiles)에 있다
export type Field = { land: number; tiles: Tile[]; readyAt?: number | null };
export type Farm = {
  money: number; rod: number; land: number; seeds: Record<string, number>; inventory: Record<string, number>; tiles: Tile[];
  fields: Partial<Record<Exclude<LandId, 'home'>, Field>>; // 사막·화산섬·남극 밭
  bank: number; items: Item[]; equip: { main?: string; sub?: string; top?: string; pants?: string }; pvp: PvpRecord;
  storage: { items: Item[]; goods: Record<string, number> }; // 은행 보관함: 쓰러져도 떨어뜨리지 않는다
  story: { seen: string[]; deeds: string[] }; // 읽은 일지, 해 본 일(shared/story.ts)
  caught: Record<string, number>; // 물고기 도감: 여태 낚은 마릿수
  tractor: boolean; harvester: number | null; barn: Record<string, number>; barnUps: number; // 트랙터, 자동 수확기가 마지막으로 돈 시각, 창고(작물·물고기)와 창고를 넓힌 횟수(shared/auto.ts)
  tower: number; // 등대를 쌓은 층(shared/tower.ts)
  orders: { slot: number; done: string[] }; // 이번 시간에 건넨 주문(shared/orders.ts)
  shards: { day: string; n: number }; // 오늘 상점에서 산 인챈트 조각(shared/shop.ts)
  skins: SkinId[]; skin: SkinId | null; // 가진 스킨, 입은 스킨(shared/skins.ts)
  heroes: Hero[]; hero: number; // 만든 캐릭터들, 지금 쓰는 캐릭터(shared/heroes.ts)
  settled: boolean; // 능력이 스킨·인챈트에 있던 때의 값을 돌려받았는지(shared/skills.ts settle)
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
  story: { seen: [], deeds: [] },
  caught: {},
  tractor: false,
  harvester: null,
  barn: {},
  barnUps: 0,
  tower: 0,
  orders: { slot: 0, done: [] },
  shards: { day: '', n: 0 },
  skins: [],
  skin: null,
  heroes: [],
  hero: 0,
  settled: true,
  fields: {},
  equip: {},
  pvp: newRecord(),
  // 뒷줄은 다 자라 있어 시작하자마자 거두고, 나머지도 차례로 익는다
  tiles: farm.startGrown.map((k) => ({ crop: farm.startCrop as CropId, plantedAt: now - k * crops[farm.startCrop as CropId].growSeconds * 1000 })),
});

// 저장된 시각이 지금보다 뒤면(기기 시계를 되돌렸거나 시계가 다른 기기로 옮겼을 때) 지금으로 당긴다. 그냥 두면 그때까지 자라지도 열리지도 않는다
export function fixClock(f: Farm, now: number) {
  for (const id of landIds) {
    const fd = fieldOf(f, id);
    for (const t of fd?.tiles ?? []) if (t) t.plantedAt = Math.min(t.plantedAt, now);
    if (fd?.readyAt) fd.readyAt = Math.min(fd.readyAt, now + (land(id).openSeconds ?? 0) * 1000);
  }
  if (f.harvester !== null) f.harvester = Math.min(f.harvester, now);
  f.pvp.kills = f.pvp.kills.filter((k) => k.at <= now / 1000);
  f.pvp.deaths = f.pvp.deaths.filter((t) => t <= now / 1000);
  if (!f.pvp.deaths.length) delete f.pvp.until;
  return f;
}

// 0 새싹, 1 자라는 중(절반 지남), 2 다 자람. quick: 등대가 줄여 준 자라는 시간의 배율(tower.ts pace)
export function stageOf(tile: Tile, now: number, quick = 1) {
  if (!tile) return -1;
  const t = (now - tile.plantedAt) / 1000 / (crops[tile.crop].growSeconds * quick);
  return t >= 1 ? 2 : t >= 0.5 ? 1 : 0;
}

// 다 자랄 때까지 남은 초(다 자랐거나 빈 칸이면 0)
export const secondsLeft = (tile: Tile, now: number, quick = 1) =>
  tile ? Math.max(0, Math.ceil(crops[tile.crop].growSeconds * quick - (now - tile.plantedAt) / 1000)) : 0;

// 빈 칸에만 심고, 상점에서 산 씨앗 1개를 쓴다. 작물은 그 땅의 것만, 개간이 끝난 밭에만
export function plant(f: Farm, i: number, crop: CropId, now: number, at: LandId = 'home') {
  const fd = fieldOf(f, at);
  if (!fd || !isReady(fd, now) || crops[crop].land !== at || fd.tiles[i] !== null || !f.seeds[crop]) return false;
  f.seeds[crop]--;
  fd.tiles[i] = { crop, plantedAt: now };
  return true;
}

// 다 자란 작물 1개를 얻고 식물은 새싹부터 다시 자란다
// r: 0 이상 1 미만 난수. 능력 덕에 하나 더 나오면 2를 돌려준다
export function harvest(f: Farm, i: number, now: number, at: LandId = 'home', r = 1) {
  const tile = fieldOf(f, at)?.tiles[i] ?? null;
  if (stageOf(tile, now, pace(f)) !== 2) return 0;
  const n = r < gain(f, 'harvest') ? 2 : 1;
  f.inventory[tile!.crop] = (f.inventory[tile!.crop] ?? 0) + n;
  tile!.plantedAt = now;
  return n;
}

// 갈아엎기: 아직 새싹이면 뿌리째 캐서 다시 심을 수 있으므로 씨앗이 돌아온다. 더 자란 것은 돌아오지 않는다
export function plow(f: Farm, i: number, at: LandId = 'home', now = Date.now()) {
  const fd = fieldOf(f, at), tile = fd?.tiles[i];
  if (!fd || !tile || !isReady(fd, now)) return false;
  if (stageOf(tile, now, pace(f)) === 0) f.seeds[tile.crop] = (f.seeds[tile.crop] ?? 0) + 1;
  fd.tiles[i] = null;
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

// 땅 확장: 단계별 가격을 내고 빈 칸 8개가 늘어난다(값은 땅마다 data/lands.json)
export function expand(f: Farm, at: LandId = 'home', now = Date.now()) {
  const fd = fieldOf(f, at);
  const cost = fd && expandCost(at, fd.land);
  if (!fd || !isReady(fd, now) || cost === undefined || f.money < cost) return false;
  f.money -= cost;
  fd.land++;
  fd.tiles.push(...Array<Tile>(farm.expandTiles).fill(null));
  return true;
}
