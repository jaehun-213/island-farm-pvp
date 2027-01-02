import { expect, test } from 'vitest';
import W from '../data/weapons.json';
import { fair, full, type Kind } from './duel';
import type { SkillId } from './skills';

// 결투 쪽 길 가운데 방향이 가장 다른 셋(체력, 장전, 달리기). 능력은 농사 쪽 길을 가도 되는 덤이라 이기는 까닭이 되면 안 된다
const paths: Record<string, SkillId[]> = { hp: ['body', 'medic', 'vigor', 'iron', 'titan'], gun: ['hand', 'swap', 'loader', 'clip', 'gunner'], run: ['foot', 'roll', 'dash', 'wind', 'gale'] };
test.each(W.main)('%s: 결투 능력을 끝까지 배운 쪽 승률 60%% 이하, 인챈트까지 다 붙여도 65%% 이하', (k) => {
  const g = k as Kind, plain = [3, g, 'normal', 'pistol'] as const;
  const won = Object.entries(paths).map(([p, skills]) => [p, fair([...plain, { skills }], [...plain], 100)] as const), both = fair([...plain, { ...full(k), skills: paths.hp }], [...plain], 400); // 150판씩이면 참값 62%가 우연히 65%를 넘기도 한다
  const skill = fair([1, g, 'hard', 'pistol'], [3, g, 'easy', 'pistol', { ...full(k), skills: paths.hp }], 40);
  console.log(k, won.map(([p, v]) => `${p} ${v.toFixed(3)}`).join(' '), '인챈트까지', both.toFixed(3), '1등급 고수', skill.toFixed(3));
  for (const [p, v] of won) expect(v, p).toBeLessThanOrEqual(0.6);
  expect(both).toBeLessThanOrEqual(0.65);
  expect(skill).toBeGreaterThan(0.55);
}, 120_000);
