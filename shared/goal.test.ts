import { expect, test } from 'vitest';
import L from '../data/lands.json';
import ko from '../lang/ko.json';
import { buyHarvester, buyTractor } from './auto';
import { expand, newFarm } from './farm';
import { dexIds } from './fish';
import { goalOf } from './goal';
import { buyItem } from './items';
import { landIds, openLand, startDig } from './lands';
import { raiseTower, towerTop } from './tower';

test('다음 목표: 넓히기 3번 → 뱃길 → 개간 → … 순서로 끝까지 이어지고, 시킨 대로 하면 반드시 다음으로 넘어간다', () => {
  const f = newFarm(0);
  f.money = 100;
  expect(goalOf(f, 0)?.kind).toBe('harvest');
  f.story.deeds.push('harvest');
  expect(goalOf(f, 0)).toMatchObject({ kind: 'expand', land: 'home', stage: 1, n: 500, have: 100 });
  let now = 0;
  const seen: string[] = [];
  for (let i = 0; i < 140; i++) {
    const g = goalOf(f, now)!;
    if (g.kind === 'dex') break;
    seen.push(`${g.land}:${g.kind}`);
    // 다 모았을 때 어디로 갈지 알려 주는 글이 반드시 있다
    if (g.have >= g.n) expect(ko.goalReady).toHaveProperty(g.kind);
    if (g.kind === 'fish') f.story.deeds.push('fish');
    else if (g.kind === 'plant') f.tiles = f.tiles.map((t) => t ?? { crop: 'wheat', plantedAt: now });
    else if (g.kind === 'flower') f.story.deeds.push('iceflower');
    else if (g.kind === 'tractor') f.money = g.n, buyTractor(f);
    else if (g.kind === 'harvester') f.money = g.n, buyHarvester(f, now);
    else if (g.kind === 'tower') g.id ? (f.inventory[g.id] = g.n) : ((f.money = g.n), expect(raiseTower(f)).toBe(true));
    else if (g.kind === 'give') f.inventory[g.id!] = g.n;
    else if (g.kind === 'clear') now += L[g.land as 'desert'].openSeconds * 1000;
    else {
      f.money = g.n;
      if (g.kind === 'open') expect(openLand(f, g.land)).toBe(true);
      if (g.kind === 'dig') startDig(f, g.land, now);
      if (g.kind === 'expand') expand(f, g.land, now);
    }
  }
  expect(new Set(seen.map((s) => s.split(':')[0])).size).toBe(landIds.length);
  expect(seen.filter((s) => s === 'home:expand')).toHaveLength(3);
  expect(seen.slice(0, 4)).toEqual(['home:expand', 'home:fish', 'home:plant', 'home:expand']); // 처음에는 낚시와 새 칸 심기를 알려 준다
  expect(seen).toContain('volcano:give');
  // 남극 다음에는 빙하꽃, 트랙터, 자동 수확기, 등대 첫 층(작물 4가지와 돈)을 거쳐 폭풍섬으로 가고, 그 뒤에 등대를 마저 쌓는다
  expect(seen.slice(seen.indexOf('polar:flower'))).toEqual(['polar:flower', 'polar:tractor', 'polar:harvester', ...Array(5).fill('home:tower'), 'storm:give', 'storm:open', 'storm:dig', 'storm:clear', ...Array(3).fill('storm:expand'), ...Array(5 * (towerTop - 1)).fill('home:tower')]);
  f.caught = { goldfish: 1, carp: 3 };
  expect(goalOf(f, now)).toMatchObject({ kind: 'dex', n: dexIds.length, have: 2 });
  for (const id of dexIds) f.caught[id] = 1;
  expect(goalOf(f, now)).toBeNull();
});

test('첫 주무기 목표: 결투장에 다녀온 뒤 주무기가 없을 때만, 사면 원래 목표로 돌아간다. 보관함에 맡긴 것도 가진 것이다', () => {
  const f = newFarm(0);
  f.story.deeds.push('harvest');
  expect(goalOf(f, 0)?.kind).toBe('expand');
  f.story.deeds.push('down');
  expect(goalOf(f, 0)).toMatchObject({ kind: 'gun', n: 1000 });
  f.money = 1000;
  const it = buyItem(f, 'smg', 1)!;
  expect(goalOf(f, 0)?.kind).toBe('expand');
  f.items = [];
  f.storage.items.push(it);
  expect(goalOf(f, 0)?.kind).toBe('expand');
  f.storage.items = [];
  f.land = 3;
  expect(goalOf(f, 0)?.kind).not.toBe('gun');
});
