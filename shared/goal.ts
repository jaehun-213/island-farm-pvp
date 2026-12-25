import A from '../data/auto.json';
import L from '../data/lands.json';
import type { Farm } from './farm';
import { dexIds } from './fish';
import { digCost, expandCost, fieldOf, isReady, landIds, needsOf, type LandId } from './lands';

// 다음 목표 하나: 땅마다 뱃길 열기 → 개간 → 다음 땅에 필요한 단계까지 넓히기, 마지막은 빙하꽃 수확. 그 뒤로는 트랙터와 자동 수확기 장만, 물고기 도감 채우기
export type Goal = { kind: 'open' | 'give' | 'dig' | 'clear' | 'expand' | 'flower' | 'tractor' | 'harvester' | 'dex'; land: LandId; id?: string; stage?: number; n: number; have: number };
export const goalOf = (f: Farm, now: number): Goal | null => {
  for (const land of landIds) {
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
  if (!f.story.deeds.includes('iceflower')) return { kind: 'flower', land: 'polar', id: 'iceflower', n: 1, have: 0 };
  if (!f.tractor) return { kind: 'tractor', land: 'polar', n: A.tractor.price, have: f.money };
  if (f.harvester === null) return { kind: 'harvester', land: 'polar', n: A.harvester.price, have: f.money };
  const have = dexIds.filter((id) => f.caught[id]).length;
  return have < dexIds.length ? { kind: 'dex', land: 'home', n: dexIds.length, have } : null;
};
