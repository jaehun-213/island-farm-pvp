import C from '../data/combat.json';
import P from '../data/places.json';

// 장소: 내 섬(과 다른 땅 4곳), 로비 섬, PvP 섬 3곳. 모양과 막힌 곳은 서버도 같은 값을 쓰도록 여기서 계산한다
export type PlaceId = 'home' | 'lobby' | 'easy' | 'normal' | 'hard' | 'desert' | 'volcano' | 'polar' | 'storm';
export type Side = 'north' | 'south' | 'east' | 'west';
// 막힌 곳: r이 있으면 둥근 기둥, 없으면 가로 w·세로 d의 절반 크기 상자
export type Block = { x: number; z: number; r?: number; w?: number; d?: number; h?: number }; // h: 총알을 막는 높이(없으면 combat.json wallHeight)
// 부두: 사람이 서는 자리(x, z)와 바다 쪽 방향(ox, oz)
export type Dock = { to: PlaceId; x: number; z: number; ox: number; oz: number };

export const isArena = (p: PlaceId) => p === 'easy' || p === 'normal' || p === 'hard';
// 밭이 있는 섬: 무인도(내 섬)·사막·화산섬·남극·폭풍섬
export const isFarm = (p: PlaceId) => p === 'home' || p === 'desert' || p === 'volcano' || p === 'polar' || p === 'storm';
const out: Record<Side, [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
export const dockAt = (edge: number, side: Side, at: number, to: PlaceId): Dock => {
  const [ox, oz] = out[side];
  return { to, x: ox ? ox * edge : at, z: oz ? oz * edge : at, ox, oz };
};

export const lobbyLayout = (radius: number) => {
  const L = P.lobby, h = L.size / 2;
  const buildings = L.buildings.map((b) => {
    const [fx, fz] = out[b.face as Side];
    const [w, d] = fx ? [b.d / 2, b.w / 2] : [b.w / 2, b.d / 2];
    // 문 앞: 건물 앞면에서 한 걸음 나온 곳
    const door = { x: b.x + fx * (Math.abs(fx) * w + 0.9), z: b.z + fz * (Math.abs(fz) * d + 0.9) };
    return { ...b, w, d, door };
  });
  const blocks: Block[] = [...buildings.map(({ x, z, w, d }) => ({ x, z, w, d })), { ...L.fountain }, ...L.keepers.map(({ x, z }) => ({ x, z, r: L.keeperRadius }))];
  const docks = L.docks.map((d) => dockAt(h - radius, d.side as Side, d.at, d.to as PlaceId));
  return { size: L.size, buildings, blocks, docks };
};

// 고정 씨앗 난수: 서버와 모든 사람이 같은 지도를 본다
export const rand = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// PvP 섬: 폐허(무너진 벽과 기둥)와 바위를 흩어 놓는다. 부활 자리와 부두 둘레는 비운다
export type Ruin = Block & { kind: 'wall' | 'pillar' | 'rock' };
export const arenaLayout = (radius: number) => {
  const A = P.arena, h = A.size / 2, r = rand(A.seed);
  const dock = dockAt(h - radius, A.dock.side as Side, A.dock.at, 'lobby');
  const spawns = Array.from({ length: A.spawns }, (_, i) => {
    const a = (i / A.spawns) * Math.PI * 2 + 0.3;
    return { x: Math.cos(a) * h * 0.78, z: Math.sin(a) * h * 0.78 };
  });
  const keep = [...spawns, { x: dock.x, z: dock.z }];
  const ruins: Ruin[] = [];
  const size = (b: Block) => b.r ?? Math.hypot(b.w!, b.d!);
  const free = (b: Block, gap: number) => Math.abs(b.x) < h - 2 && Math.abs(b.z) < h - 2
    && keep.every((k) => Math.hypot(k.x - b.x, k.z - b.z) > A.keepClear + size(b))
    && ruins.every((o) => Math.hypot(o.x - b.x, o.z - b.z) > size(o) + size(b) + gap);
  // 폐허 자리: 네모난 건물 터의 벽 네 면을 군데군데 끊어 드나들 수 있게 한다
  for (let s = 0, tries = 0; s < A.sites && tries < 200; tries++) {
    const [W, D] = A.siteSize;
    const c = { x: (r() * 2 - 1) * (h - W), z: (r() * 2 - 1) * (h - W), r: Math.hypot(W, D) / 2 };
    if (!free(c, A.gap * 2)) continue;
    s++;
    const T = 0.35;
    for (const [x, z, w, d] of [[0, -D / 2, W / 2, T], [0, D / 2, W / 2, T], [-W / 2, 0, T, D / 2], [W / 2, 0, T, D / 2]]) {
      // 벽 한 면을 두 조각으로 나누고 가운데를 비운다(문). 가끔 한 조각은 무너져 없다
      const along = w > d ? 'x' : 'z', len = Math.max(w, d), hole = 1.1 + r() * 0.8, cut = (r() - 0.5) * len * 0.6;
      for (const sgn of [-1, 1]) {
        const a = sgn < 0 ? -len : cut + hole / 2, b = sgn < 0 ? cut - hole / 2 : len, half = (b - a) / 2;
        if (half < 0.4 || r() < 0.18) continue;
        const mid = (a + b) / 2;
        ruins.push(along === 'x'
          ? { kind: 'wall', x: c.x + x + mid, z: c.z + z, w: half, d: T }
          : { kind: 'wall', x: c.x + x, z: c.z + z + mid, w: T, d: half });
      }
    }
    for (const [sx, sz] of [[-1, -1], [1, 1]]) if (r() < 0.8) ruins.push({ kind: 'pillar', x: c.x + sx * (W / 2 + 1.2), z: c.z + sz * (D / 2 + 1.2), r: 0.45 });
  }
  for (let k = 0, tries = 0; k < A.rocks && tries < 2000; tries++) {
    const b: Ruin = { kind: 'rock', x: (r() * 2 - 1) * h, z: (r() * 2 - 1) * h, r: A.rockSize[0] + r() * (A.rockSize[1] - A.rockSize[0]) };
    b.h = b.r! * (A.rockTall[0] + (A.rockTall[1] - A.rockTall[0]) * Math.abs((b.x * 3.7) % 1)); // 보이는 높이 그대로 총알을 막는다
    if (free(b, A.gap)) ruins.push(b), k++;
  }
  // 체력을 채우는 야자열매 자리: 가운데 하나와 둘레에 고르게. 숨을 곳 없는 빈터에 둔다
  const packs = Array.from({ length: C.packs.count }, (_, i) => {
    const a = (i / (C.packs.count - 1)) * Math.PI * 2 + 0.8, R = i === C.packs.count - 1 ? 0 : h * 0.45;
    for (let k = 0; ; k++) {
      const t = k * 2.4, p = { x: Math.cos(a) * R + Math.cos(t) * k * 0.25, z: Math.sin(a) * R + Math.sin(t) * k * 0.25 };
      if (ruins.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > size(o) + 1.2)) return p;
    }
  });
  return { size: A.size, ruins, blocks: ruins as Block[], dock, spawns, packs };
};
