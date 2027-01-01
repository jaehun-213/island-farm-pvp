import A from '../data/auto.json';
import L from '../data/lands.json';
import W from '../data/weapons.json';
import type { Farm } from './farm';
import { priceOf } from './items';
import { dexIds } from './fish';
import { digCost, expandCost, fieldOf, isReady, landIds, needsOf, type LandId } from './lands';
import { canTower, towerNeeds } from './tower';

// 다음 목표 하나: 땅마다 뱃길 열기 → 개간 → 다음 땅에 필요한 단계까지 넓히기. 남극 뒤에는 빙하꽃 수확과 트랙터·자동 수확기 장만, 등대 첫 층이 먼저이고 폭풍섬으로 이어진다. 그 뒤에는 등대를 끝까지 쌓고, 끝은 물고기 도감 채우기
export type Goal = { kind: 'harvest' | 'fish' | 'plant' | 'gun' | 'open' | 'give' | 'dig' | 'clear' | 'expand' | 'flower' | 'tractor' | 'harvester' | 'tower' | 'dex'; land: LandId; id?: string; stage?: number; n: number; have: number };
// 등대의 다음 층: 모자란 작물부터, 다 모았으면 돈
const towerGoal = (f: Farm): Goal => {
  const needs = towerNeeds(f), q = needs.find((x) => x.have < x.n) ?? needs[needs.length - 1];
  return { kind: 'tower', land: 'home', id: q.kind === 'give' ? q.id : undefined, stage: f.tower + 1, n: q.n, have: q.have };
};
export const goalOf = (f: Farm, now: number): Goal | null => {
  // 결투장에 다녀왔는데 주무기가 없으면 첫 총부터. 섬을 다 넓힌 뒤에는 농사만 하는 사람을 붙잡지 않는다
  const gun = (i: { kind: string }) => W.main.includes(i.kind);
  if (f.land < L.home.expandCosts.length && f.story.deeds.some((d) => d === 'kill' || d === 'down') && ![...f.items, ...f.storage.items].some(gun)) return { kind: 'gun', land: 'home', n: priceOf(1, 'rifle'), have: f.money };
  // 처음 하는 사람: 거두기 → 땅 넓히기 1단계 → 낚시 → 새 칸에 심기. 두 번째로 넓힌 뒤에는 붙잡지 않는다
  if (!f.land && !f.story.deeds.includes('harvest')) return { kind: 'harvest', land: 'home', n: 1, have: 1 };
  if (f.land === 1 && !f.story.deeds.includes('fish')) return { kind: 'fish', land: 'home', n: 1, have: 1 };
  if (f.land === 1 && f.tiles.includes(null)) return { kind: 'plant', land: 'home', n: 1, have: 1 };
  for (const land of landIds) {
    if (land === 'storm') {
      if (!f.story.deeds.includes('iceflower')) return { kind: 'flower', land: 'polar', id: 'iceflower', n: 1, have: 0 };
      if (!f.tractor) return { kind: 'tractor', land: 'polar', n: A.tractor.price, have: f.money };
      if (f.harvester === null) return { kind: 'harvester', land: 'polar', n: A.harvester.price, have: f.money };
      if (canTower(f) && !f.tower) return towerGoal(f);
    }
    const fd = fieldOf(f, land);
    if (!fd) {
      const needs = needsOf(f, land).filter((q) => q.kind !== 'land');
      const q = needs.find((x) => x.have < x.n) ?? needs[needs.length - 1];
      return { kind: q.kind === 'give' ? 'give' : 'open', land, id: q.id, n: q.n, have: q.have };
    }
    if (fd.readyAt === null) return { kind: 'dig', land, n: digCost(land), have: f.money };
    if (!isReady(fd, now)) return { kind: 'clear', land, n: 1, have: 0 };
    if (fd.land < L[land].expandCosts.length) return { kind: 'expand', land, stage: fd.land + 1, n: expandCost(land, fd.land)!, have: f.money };
  }
  if (towerNeeds(f).length) return towerGoal(f);
  const have = dexIds.filter((id) => f.caught[id]).length;
  return have < dexIds.length ? { kind: 'dex', land: 'home', n: dexIds.length, have } : null;
};
