import { expect, test } from 'vitest';
import W from '../data/weapons.json';
import { fair, full, type Kind } from './duel';

test.each(W.main)('%s: 같은 실력·같은 장비에서 모두 Ⅲ단계로 채운 쪽 승률 60%% 이하, 인챈트 없는 1등급 고수는 그런 3등급 초보를 55%% 넘게 이긴다', (k) => {
  const g = k as Kind, edge = fair([3, g, 'normal', 'pistol', full(k)], [3, g, 'normal', 'pistol'], 150);
  const skill = fair([1, g, 'hard', 'pistol'], [3, g, 'easy', 'pistol', full(k)], 60);
  console.log(k, 'Ⅲ단계 3칸 승률', edge.toFixed(3), '1등급 고수', skill.toFixed(3));
  expect(edge).toBeLessThanOrEqual(0.6);
  expect(skill).toBeGreaterThan(0.55);
}, 60_000);
