import L from '../data/lands.json';
import type { Farm } from './farm';
import { digCost, expandCost, fieldOf, isReady, landIds, needsOf, type LandId } from './lands';

// 다음 목표 하나: 땅마다 뱃길 열기 → 개간 → 다음 땅에 필요한 단계까지 넓히기, 마지막은 빙하꽃 수확
export type Goal = { kind: 'open' | 'give' | 'dig' | 'clear' | 'expand' | 'flower'; land: LandId; id?: string; stage?: number; n: number; have: number };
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
  return f.story.deeds.includes('iceflower') ? null : { kind: 'flower', land: 'polar', id: 'iceflower', n: 1, have: 0 };
};
