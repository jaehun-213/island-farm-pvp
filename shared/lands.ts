import L from '../data/lands.json';
import crops from '../data/crops.json';
import farmCfg from '../data/farm.json';
import type { CropId, Farm, Field } from './farm';

// 땅(스테이지): 무인도 → 사막 → 화산섬 → 남극 → 폭풍섬. 앞 땅을 다 넓히고 조건을 채워야 다음 땅을 연다
export type LandId = keyof typeof L;
type Land = { expandCosts: number[]; need?: { land: number; money: number; give: Record<string, number> }; dig?: number; openSeconds?: number; endless?: number };
export const land = (id: LandId) => L[id] as Land;
export const landIds = Object.keys(L) as LandId[];
export const isLand = (id: string): id is LandId => id in L;
export const cropsOf = (id: LandId) => (Object.keys(crops) as CropId[]).filter((c) => crops[c].land === id);
export const fieldOf = (f: Farm, id: LandId): Field | undefined => (id === 'home' ? f : f.fields[id]);
// 개간(우물 파기·용암 식히기·얼음 녹이기)이 끝나야 밭을 쓴다. readyAt이 null이면 아직 시작도 안 했다
export const isReady = (fd: Field | undefined, now: number) => !!fd && fd.readyAt !== null && now >= (fd.readyAt ?? 0);

// 땅 넓히기 값: 정해 둔 단계 뒤로는 매번 endless 배씩 비싸지며 끝없이 넓힌다
export const expandCost = (id: LandId, stage: number) => {
  const { expandCosts: c, endless } = land(id);
  return stage < c.length ? c[stage] : endless ? c[c.length - 1] * endless ** (stage - c.length + 1) : undefined;
};

// 들어가는 조건: 바로 앞 땅의 넓히기 단계, 낼 돈, 낼 물건(가방에서 꺼낸다)
export type Need = { kind: 'land' | 'money' | 'give'; id: string; n: number; have: number };
export const needsOf = (f: Farm, id: LandId): Need[] => {
  const need = land(id).need;
  if (!need) return [];
  const prev = landIds[landIds.indexOf(id) - 1];
  return [
    { kind: 'land', id: prev, n: need.land, have: fieldOf(f, prev)?.land ?? -1 },
    ...Object.entries(need.give).map(([k, n]): Need => ({ kind: 'give', id: k, n, have: f.inventory[k] ?? 0 })),
    { kind: 'money', id: 'money', n: need.money, have: f.money },
  ];
};
export const canOpen = (f: Farm, id: LandId) => !fieldOf(f, id) && needsOf(f, id).every((n) => n.have >= n.n);

// 땅 열기: 돈과 물건을 내면 배가 갈 수 있다. 도착하면 아무것도 자라지 않는 빈 땅이다
export const openLand = (f: Farm, id: LandId) => {
  if (!canOpen(f, id)) return false;
  const { need } = land(id);
  f.money -= need!.money;
  for (const [k, n] of Object.entries(need!.give)) f.inventory[k] -= n;
  f.fields[id as Exclude<LandId, 'home'>] = { land: 0, readyAt: null, tiles: Array(farmCfg.size ** 2).fill(null) };
  return true;
};

// 개간: 그 땅에 가서 돈을 따로 내야 시작한다(사막은 우물을 파야 심을 수 있다)
export const digCost = (id: LandId) => land(id).dig ?? 0;
export const startDig = (f: Farm, id: LandId, now: number) => {
  const fd = fieldOf(f, id);
  if (!fd || fd.readyAt !== null || f.money < digCost(id)) return false;
  f.money -= digCost(id);
  fd.readyAt = now + (land(id).openSeconds ?? 0) * 1000;
  return true;
};
