import * as THREE from 'three';
import { LITE } from './lite';
import type { Decor, Kit } from './land';
import { benchModel, brazierModel, buildingModel, deadTree, dockModel, fountainModel, lampPost, pillarModel, wallModel, type Building } from './lobby';
import { join, paint, rng, solid, type Bit } from './common';
import places from '../../../data/places.json';
import type { Dock, PlaceId, Ruin, lobbyLayout } from '../../../shared/place';

const flagColor: Record<PlaceId, string> = { home: '#f2c14e', lobby: '#f2c14e', easy: '#4fbf6a', normal: '#f08a24', hard: '#d9503c', desert: '#f2c14e', volcano: '#f2c14e', polar: '#f2c14e', storm: '#f2c14e' };
const faceAngle: Record<string, number> = { south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 };

// 부두는 걷는 땅 끝에서 바다 쪽으로 뻗는다. 매어 둔 배가 떠나는 배가 된다
export const putDock = (k: Kit, d: Dock, edge: number, label: string, length = places.dock.length, width = places.dock.width) => {
  const { model, boat } = dockModel(length, width, flagColor[d.to], label);
  k.put(model, d.ox ? d.ox * edge : d.x, d.oz ? d.oz * edge : d.z, Math.atan2(d.ox, d.oz), 1, 0);
  k.moored.push(boat);
  return boat;
};

// 둥근 디딤돌 길: from → to
const pathStones = (bits: Bit[], r: () => number, a: { x: number; z: number }, b: { x: number; z: number }) => {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  for (let t = 0; t < len; t += 0.5) {
    const [x, z] = [a.x + ((b.x - a.x) * t) / len + (r() - 0.5) * 0.25, a.z + ((b.z - a.z) * t) / len + (r() - 0.5) * 0.25];
    const g = new THREE.CylinderGeometry(1, 1, 1, LITE ? 7 : 11);
    bits.push({ g, c: new THREE.Color('#cbbd9f').lerp(new THREE.Color('#8f8470'), r()), s: [0.2 + r() * 0.09, 0.05, 0.18 + r() * 0.08], p: [x, 0.0, z], r: [0, r() * 3, 0] });
  }
};
const onPath = (x: number, z: number, paths: [{ x: number; z: number }, { x: number; z: number }][]) => paths.some(([a, b]) => {
  const [dx, dz] = [b.x - a.x, b.z - a.z], L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L));
  return Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < 0.55;
});

type Lobby = ReturnType<typeof lobbyLayout>;
export const lobbyPaths = (L: Lobby) => {
  const c = { x: 0, z: 0 }, R = places.lobby.fountain.r + 0.6;
  const from = (p: { x: number; z: number }) => { const d = Math.hypot(p.x, p.z) || 1; return { x: (p.x / d) * R, z: (p.z / d) * R }; };
  return [...L.docks, ...L.buildings.map((b) => b.door)].map((p) => [from(p), p] as [typeof c, typeof c]);
};
export const lobbyClear = (L: Lobby) => {
  const paths = lobbyPaths(L);
  return (x: number, z: number) => L.blocks.some((b) => (b.r !== undefined ? Math.hypot(x - b.x, z - b.z) < b.r + 0.3 : Math.abs(x - b.x) < b.w! + 0.4 && Math.abs(z - b.z) < b.d! + 0.4)) || onPath(x, z, paths);
};

export const lobbyDecor = (L: Lobby, names: Record<string, string>): Decor => (k) => {
  const blockers: THREE.Object3D[] = [], boats: THREE.Object3D[] = [], smoke: THREE.Vector3[] = [];
  for (const b of L.buildings) {
    const { model, smoke: s } = buildingModel(b.id as Building, names[b.id]);
    k.put(model, b.x, b.z, faceAngle[b.face], 1, 0);
    blockers.push(model);
    if (s) smoke.push(s.applyAxisAngle(new THREE.Vector3(0, 1, 0), faceAngle[b.face]).add(new THREE.Vector3(b.x, 0, b.z)));
  }
  for (const d of L.docks) boats.push(putDock(k, d, k.h, names[d.to]));
  k.put(fountainModel(places.lobby.fountain.r), places.lobby.fountain.x, places.lobby.fountain.z, 0, 1, 0);
  // 광장: 디딤돌 길, 등불, 의자
  const r = rng(17);
  const bits: Bit[] = [];
  for (const [a, b] of lobbyPaths(L)) pathStones(bits, r, a, b);
  k.group.add(Object.assign(solid(join(bits), paint({ roughness: 0.9 })), { castShadow: false }));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.52;
    k.put(lampPost(), Math.cos(a) * 4.2, Math.sin(a) * 4.2, -a, 1, 0);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    k.put(benchModel(), Math.cos(a) * 3.0, Math.sin(a) * 3.0, -a - Math.PI / 2, 1, 0);
  }
  // 해안의 야자수와 바위, 건물 옆 덤불
  const h = k.h;
  const nearDock = (x: number, z: number) => L.docks.some((d) => Math.hypot(x - (d.ox ? d.ox * h : d.x), z - (d.oz ? d.oz * h : d.z)) < 4);
  for (let i = 0, n = 0; i < 80 && n < 22; i++) {
    const t = r() * 4, side = Math.floor(t), u = (t - side) * 2 - 1, out = h + 1.2 + r() * 2.2;
    const [x, z] = [[u * h, -out], [out, u * h], [u * h, out], [-out, u * h]][side];
    if (nearDock(x, z)) continue;
    k.palm(x, z, n % 3, r() * 6, ++n);
  }
  for (let i = 0; i < 14; i++) {
    const a = r() * Math.PI * 2, d = h + 2 + r() * 3;
    const [x, z] = [Math.cos(a) * d * 1.05, Math.sin(a) * d * 1.05];
    if (!nearDock(x, z)) k.rock(x, z, 0.3 + r() * 0.7);
  }
  for (const b of L.buildings) for (const s of [-1, 1]) {
    const side = faceAngle[b.face] + (Math.PI / 2) * s;
    k.bush(b.x + Math.sin(side) * (Math.max(b.w, b.d) + 0.7), b.z + Math.cos(side) * (Math.max(b.w, b.d) + 0.7), 0.9, s + 3);
  }
  return { blockers, boats, smoke };
};

// PvP 섬: 폐허와 바위. 노멀·하드는 화로가 늘고, 하드는 야자수 대신 마른 나무
export const arenaDecor = (mode: PlaceId, ruins: Ruin[], dock: Dock, label: string): Decor => (k) => {
  const blockers: THREE.Object3D[] = [], flames: THREE.Object3D[] = [];
  const moss = mode === 'easy' ? 0.8 : mode === 'normal' ? 0.4 : 0.05;
  ruins.forEach((b, i) => {
    const o = b.kind === 'wall' ? k.put(wallModel(b.w!, b.d!, i + 3, moss), b.x, b.z, 0, 1, 0)
      : b.kind === 'pillar' ? k.put(pillarModel(i), b.x, b.z, 0, 1, 0)
      : k.rock(b.x, b.z, b.r! / 1.12);
    if (b.h) { // 총알을 막는 높이만큼 보이게
      const g = (o as THREE.Mesh).geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      o.scale.x = o.scale.z = b.r! / ((max.x - min.x + max.z - min.z) / 4);
      o.scale.y = (b.h - o.position.y) / max.y;
    }
    blockers.push(o);
  });
  const boats = [putDock(k, dock, k.h, label)];
  const r = rng(mode.length * 13);
  const pillars = ruins.filter((b) => b.kind === 'pillar');
  const fires = mode === 'easy' ? 3 : mode === 'normal' ? 6 : 10;
  for (let i = 0; i < Math.min(fires, pillars.length); i++) {
    const p = pillars[i];
    const { model, flame } = brazierModel();
    k.put(model, p.x + 1.0, p.z + 0.6, 0, 1, 0);
    flames.push(flame);
  }
  const h = k.h;
  for (let i = 0; i < 46; i++) {
    const t = r() * 4, side = Math.floor(t), u = (t - side) * 2 - 1, out = h + 1.5 + r() * 3;
    const [x, z] = [[u * h, -out], [out, u * h], [u * h, out], [-out, u * h]][side];
    if (Math.hypot(x - dock.x, z - dock.z) < 5) continue;
    if (mode === 'hard' || (mode === 'normal' && i % 2)) k.put(deadTree(i), x, z, r() * 6, 0.9 + r() * 0.5);
    else k.palm(x, z, i % 3, r() * 6, i + 1);
  }
  if (mode === 'easy') for (let i = 0; i < 24; i++) {
    const a = r() * Math.PI * 2, d = h * (0.2 + r() * 0.7), [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    if (ruins.every((b) => Math.hypot(b.x - x, b.z - z) > (b.r ?? Math.hypot(b.w!, b.d!)) + 1.5)) k.bush(x, z, 0.7 + r() * 0.5, i);
  }
  return { blockers, boats, flames };
};
