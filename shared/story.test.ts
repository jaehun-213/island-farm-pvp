import { expect, test } from 'vitest';
import ko from '../lang/ko.json';
import crops from '../data/crops.json';
import { newFarm } from './farm';
import { landIds, openLand, startDig } from './lands';
import { deed, nextPage, pageIds, readPage } from './story';

// 읽을 쪽이 없을 때까지 넘기고, 읽은 순서를 돌려준다
const read = (f: ReturnType<typeof newFarm>, place: string, now = 0) => {
  const out: string[] = [];
  for (let id; (id = nextPage(f, place, now)); readPage(f, id)) out.push(id);
  return out;
};

test('모든 쪽에 제목·글·다음 목표가 있고, 폰 화면에 들어갈 만큼 짧다', () => {
  expect(Object.keys(ko.story).sort()).toEqual([...pageIds].sort());
  for (const p of Object.values(ko.story)) {
    expect(p.text.join('').length).toBeLessThan(170);
    expect(p.title && p.next && p.when).toBeTruthy();
  }
});

test('모든 쪽에 삽화 파일이 있고, 안 쓰는 삽화는 없다', () => {
  expect(Object.keys(import.meta.glob('../client/public/story/*.webp')).map((f) => f.split('/').pop()).sort()).toEqual(pageIds.map((id) => `${id}.webp`).sort());
});

test('이야기는 게임 순서대로 한 번씩만 열리고, 빙하꽃을 거두면 선장을 만나고, 폭풍섬에서 끝난다', () => {
  const f = newFarm(0), log: string[] = [];
  const go = (place: string, now = 0) => log.push(...read(f, place, now));
  go('home');
  deed(f, 'harvest'); go('home');
  deed(f, 'harvest'); go('home');
  deed(f, 'fish'); go('home');
  go('lobby');
  f.land = 3; go('home');
  [f.money, f.inventory.melon, f.inventory.goldfish, f.inventory.iceflower] = [1e12, 99, 1, 30];
  for (const id of ['desert', 'volcano', 'polar', 'storm'] as const) {
    expect(openLand(f, id)).toBe(true);
    go(id, 1e12); // 개간을 시작하기 전에는 '다 됐다'는 쪽이 열리지 않는다
    expect(log.at(-1)).toBe(id);
    startDig(f, id, 0);
    go(id, 1e12);
    f.fields[id]!.land = 3;
    if (id === 'polar') deed(f, 'iceflower'), go('polar', 1e12);
  }
  expect(log).toEqual(['wake', 'harvest', 'fish', 'lobby', 'ship', 'desert', 'desertDone', 'volcano', 'volcanoDone', 'polar', 'polarDone', 'end', 'storm', 'stormDone']);
  expect(crops.iceflower.land).toBe('polar');
});

test('결투장 이야기는 농사 이야기와 상관없이 따로 열린다', () => {
  const f = newFarm(0);
  readPage(f, 'wake');
  expect(read(f, 'easy')).toEqual(['easy']);
  deed(f, 'down'); deed(f, 'kill');
  expect(read(f, 'easy')).toEqual(['kill', 'down']);
  deed(f, 'champion');
  expect(read(f, 'hard')).toEqual(['hard', 'champion']);
});
