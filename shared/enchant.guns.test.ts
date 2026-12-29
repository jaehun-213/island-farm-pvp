import { expect, test } from 'vitest';
import W from '../data/weapons.json';
import { fair, full, type Kind } from './duel';

test.each(['normal', 'hard'] as const)('%s 솜씨: 주무기마다 가장 센 Ⅲ단계 조합을 붙여도 어느 주무기도 평균 62%% 넘게 이기지 못한다', (skill) => {
  const won: Record<string, number[]> = Object.fromEntries(W.main.map((k) => [k, []]));
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    const [a, b] = [W.main[i], W.main[j]], r = fair([3, a as Kind, skill, 'pistol', full(a)], [3, b as Kind, skill, 'pistol', full(b)], 100);
    won[a].push(r);
    won[b].push(1 - r);
  }
  const avg = Object.entries(won).map(([k, v]) => [k, v.reduce((a, b) => a + b) / v.length] as const);
  console.log(skill, avg.map(([k, v]) => `${k} ${v.toFixed(3)}`).join(' '));
  for (const [k, v] of avg) expect(v, k).toBeLessThanOrEqual(0.62);
}, 120_000);
