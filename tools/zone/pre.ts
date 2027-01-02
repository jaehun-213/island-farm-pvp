// 게임보다 먼저 돈다: 저장을 흉내 내고(진짜 저장은 건드리지 않는다), 낮을 형태를 살피는 흰빛으로 바꾼다
import day from '@day';

const query = new URLSearchParams(location.search), kept = new Map<string, string>();
// 밭: 왼쪽은 다 자란 밀, 가운데는 호박과 그 둘레의 자라는 것, 오른쪽은 어린 작물
const at = Date.now(), old = at - 1e8, half = (minutes: number) => at - minutes * 60000 * 0.6;
const rows: Record<string, [string, number]> = { W: ['wheat', old], w: ['wheat', half(2)], P: ['pumpkin', old], p: ['pumpkin', half(15)], C: ['carrot', old], c: ['carrot', half(5)], s: ['wheat', at], S: ['pumpkin', at] };
const plan = ['WWWPpCs', 'WWWPPcS', 'WWWpPCs', 'WWWPPcw', 'WWwPPCw', 'WWWpPcs', 'WWWPPCS']; // 위가 북쪽(z -3). 칸은 x -3~3
const coords = (() => { // shared/farm.ts tileCoords와 같은 차례
  const out: number[][] = [], turn = (x: number, z: number) => (Math.atan2(x, -z) + Math.PI / 4 + 2 * Math.PI) % (2 * Math.PI);
  for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) out.push([x, z]);
  for (let r = 2; out.length < 33; r++) {
    const ring: number[][] = [];
    for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) if (Math.max(Math.abs(x), Math.abs(z)) === r) ring.push([x, z]);
    out.push(...ring.sort((a, b) => turn(a[0], a[1]) - turn(b[0], b[1])));
  }
  return out.slice(0, 33);
})();
const tiles = coords.map(([x, z]) => { const [crop, plantedAt] = rows[plan[z + 3][x + 3]]; return { crop, plantedAt }; });
const face = { girl: false, hair: 0, tint: 0, skin: 1, eye: 0, scarf: 0 };
kept.set('island-farm', JSON.stringify({ version: 1, farm: { money: 500, rod: 0, land: 3, seeds: {}, inventory: {}, tiles, fields: {}, bank: 0, items: [], equip: {}, heroes: [{ name: '탐험가', face, equip: {}, skin: null }], hero: 0, settled: true } }));
for (const k of ['island-title', 'island-story']) kept.set(k, 'off');
kept.set('island-options', JSON.stringify({ duelFirst: false, music: 0, effects: 0, buzz: false }));
kept.set('island-quality', query.get('q') ?? 'high');
Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void (k.startsWith('island-farm') || kept.set(k, v)), removeItem: (k: string) => void kept.delete(k) } });
if (query.has('still')) { let r = 7; Math.random = () => ((r = (r * 16807) % 2147483647) / 2147483647); }
Object.assign(Element.prototype, { requestFullscreen: undefined, webkitRequestFullscreen: undefined }); // 바깥 페이지의 단추가 가려지지 않게

// 흰빛: 해와 하늘이 흰색에 가깝고, 번짐·빛줄기·색 다듬기·윤곽빛·등불이 없다. 모양과 재질만 보인다
Object.assign(day.looks.day, {
  dir: [0.62, 0.66, 0.42], sun: [1, 1, 1], power: 3.4, env: 0.9, fill: 0, fillColor: [1, 1, 1], exposure: 1, rays: 0, haze: 0.0008, bloom: 0, bloomCut: 50, halo: 0, sunGlow: [0, 0, 0],
  fog: [0.62, 0.68, 0.74], mote: [0, 0, 0], zenith: [0.3, 0.38, 0.5], mid: [0.46, 0.53, 0.62], horizon: [0.68, 0.73, 0.78], glow: [0.7, 0.74, 0.78], cloudLit: [1.05, 1.05, 1.05], cloudLow: [0.6, 0.62, 0.66], cloudHigh: [0.8, 0.82, 0.86],
  sandLo: day.looks.sunset.sandLo, sandHi: day.looks.sunset.sandHi, fieldLo: day.looks.sunset.fieldLo, fieldHi: day.looks.sunset.fieldHi, grass: [1, 1, 1], leaf: 0.3,
  shallow: day.looks.sunset.shallow, waterMid: day.looks.sunset.waterMid, deep: day.looks.sunset.deep, cap: [0.8, 0.85, 0.9], foam: [0.9, 0.92, 0.94], bed: day.looks.sunset.bed, spark: 0.1,
  sat: 1, curve: 0, dark: [0, 0, 0], light: [0, 0, 0], vignette: 0, rim: [0, 0, 0], lamp: 0, dim: 1,
});
