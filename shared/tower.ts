import cfg from '../data/tower.json';
import { type Farm } from './farm';
import { fieldOf, type LandId, type Need } from './lands';

// 등대(남극 다음의 할 거리): 내 섬에 층층이 쌓는다. 층마다 돈과 네 땅의 작물을 내고, 한 층마다 모든 땅의 작물이 조금씩 빨리 자란다
export const towerTop = cfg.floors.length;
export const canTower = (f: Farm) => (fieldOf(f, cfg.need.land as LandId)?.land ?? -1) >= cfg.need.stage;
// 작물이 자라는 데 걸리는 시간의 배율(1이면 그대로)
export const pace = (f: Farm, floors = f.tower) => 1 - cfg.faster * floors;
// 다음 층에 낼 것. 다 쌓았으면 빈 목록
export const towerNeeds = (f: Farm): Need[] => {
  const next = cfg.floors[f.tower];
  if (!next) return [];
  return [
    ...Object.entries(next.give).map(([id, n]): Need => ({ kind: 'give', id, n, have: f.inventory[id] ?? 0 })),
    { kind: 'money', id: 'money', n: next.money, have: f.money },
  ];
};
export const canRaise = (f: Farm) => canTower(f) && f.tower < towerTop && towerNeeds(f).every((q) => q.have >= q.n);
export function raiseTower(f: Farm) {
  if (!canRaise(f)) return false;
  for (const q of towerNeeds(f)) q.kind === 'give' ? (f.inventory[q.id] -= q.n) : (f.money -= q.n);
  f.tower++;
  return true;
}
