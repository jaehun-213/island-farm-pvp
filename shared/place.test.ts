import { expect, test } from 'vitest';
import { arenaLayout, lobbyLayout } from './place';
import { pushOut, seeThrough, step } from './move';
import P from '../data/places.json';
import M from '../data/music.json';

test('로비: 부두 4곳(내 섬, 이지·노멀·하드)과 건물 4채', () => {
  const l = lobbyLayout(0.3);
  expect(l.docks.map((d) => d.to).sort()).toEqual(['easy', 'hard', 'home', 'normal']);
  expect(l.buildings.map((b) => b.id).sort()).toEqual(['bank', 'shop', 'skin', 'smith']);
  // 문 앞은 막히지 않고 섬 안에 있다
  for (const b of l.buildings) {
    expect(pushOut(b.door, l.blocks, 0.3)).toEqual(b.door);
    expect(Math.abs(b.door.x)).toBeLessThan(l.size / 2);
  }
});

test('PvP 섬: 약 80m, 부활 자리와 부두는 비어 있고 숨을 곳이 많다', () => {
  const a = arenaLayout(0.3);
  expect(a.size).toBe(80);
  expect(a.ruins.filter((r) => r.kind === 'wall').length).toBeGreaterThan(10);
  expect(a.ruins.filter((r) => r.kind === 'rock').length).toBe(P.arena.rocks);
  for (const s of [...a.spawns, a.dock]) expect(pushOut(s, a.blocks, 0.6)).toEqual(s);
  expect(arenaLayout(0.3)).toEqual(a); // 언제나 같은 지도
});

test('막힌 곳: 둥근 바위와 벽을 뚫고 지나가지 못한다', () => {
  const rock = { x: 0, z: 0, r: 1 }, wall = { x: 5, z: 0, w: 0.3, d: 2 };
  let p = { x: -3, z: 0 };
  for (let i = 0; i < 100; i++) p = step(p, { x: 1, z: 0 }, 0.05, 3, 20, [rock], 0.3);
  expect(p.x).toBeLessThanOrEqual(-1.3 + 1e-9);
  p = { x: 3, z: 0.5 };
  for (let i = 0; i < 100; i++) p = step(p, { x: 1, z: 0 }, 0.05, 3, 20, [wall], 0.3);
  expect(p.x).toBeCloseTo(4.4);
});

test('벽 너머는 보이지 않는다', () => {
  const wall = { x: 0, z: 0, w: 0.3, d: 2 };
  expect(seeThrough({ x: -3, z: 0 }, { x: 3, z: 0 }, [wall])).toBe(false);
  expect(seeThrough({ x: -3, z: 3 }, { x: 3, z: 3 }, [wall])).toBe(true);
  expect(seeThrough({ x: -3, z: 0 }, { x: 3, z: 0 }, [{ x: 0, z: 0, r: 1 }])).toBe(false);
});

test('음악: 모든 장소에 곡이 있고, PvP 곡이 섬 곡보다 빠르며, 악보에 빈 마디가 없다', () => {
  const songs = M.songs as Record<string, { bpm: number; chords: number[][]; leads: number[][][] }>;
  const bpm = (id: string) => songs[(M.places as Record<string, { song: string }>)[id].song].bpm;
  for (const pvp of ['easy', 'normal', 'hard']) for (const calm of ['home', 'desert', 'volcano', 'polar', 'storm', 'lobby']) expect(bpm(pvp)).toBeGreaterThan(bpm(calm) * 1.5);
  for (const s of Object.values(songs)) for (const lead of s.leads) if (lead.length) {
    expect(lead).toHaveLength(s.chords.length);
    for (const bar of lead) expect(bar).toHaveLength(8);
  }
});

test('바탕 소리: 장소마다 바람과 발소리가 있고, 새소리는 내 섬과 로비에서만 난다', () => {
  const all = Object.entries(M.places as Record<string, { air: { vol: number }[]; step: number; bird?: boolean }>);
  for (const [, p] of all) {
    expect(p.air.length).toBeGreaterThan(0);
    expect(p.step).toBeGreaterThan(0);
  }
  expect(all.filter(([, p]) => p.bird).map(([id]) => id)).toEqual(['home', 'lobby']);
});
