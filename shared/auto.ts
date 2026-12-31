import cfg from '../data/auto.json';
import { shift } from './bank';
import { type Farm, stageOf } from './farm';
import { fieldOf, isReady, type LandId, landIds } from './lands';
import { sellPrice } from './shop';
import { pace } from './tower';

// 자동화(명세 7단계): 트랙터는 타고 지나간 줄을, 자동 수확기는 60분마다 모든 땅의 다 자란 작물을 거둔다
export const canTractor = (f: Farm) => !!fieldOf(f, cfg.tractor.land as LandId);
export function buyTractor(f: Farm) {
  if (f.tractor || !canTractor(f) || f.money < cfg.tractor.price) return false;
  f.money -= cfg.tractor.price;
  return (f.tractor = true);
}
export function buyHarvester(f: Farm, now: number) {
  if (f.harvester !== null || f.money < cfg.harvester.price) return false;
  f.money -= cfg.harvester.price;
  f.harvester = now;
  return true;
}

// 트랙터 앞 수확대에 걸리는 칸들. face는 보는 쪽(0 = +z)
export const underTractor = (coords: number[][], x: number, z: number, face: number) => {
  const { wide, reach } = cfg.tractor, [s, c] = [Math.sin(face), Math.cos(face)];
  return coords.flatMap(([tx, tz], i) => {
    const along = (tx - x) * s + (tz - z) * c, side = (tx - x) * c - (tz - z) * s;
    return Math.abs(side) < wide / 2 && Math.abs(along - reach) < 0.5 ? [i] : [];
  });
};

export const barnCount = (f: Farm) => Object.values(f.barn).reduce((a, b) => a + b, 0);
// 창고 넓히기: 살 때마다 들어가는 개수와 다음 값이 두 배가 되고, 끝이 없다
export const barnCap = (f: Farm) => cfg.harvester.cap * cfg.barn.times ** f.barnUps;
export const barnPrice = (f: Farm) => cfg.barn.price * cfg.barn.times ** f.barnUps;
export function growBarn(f: Farm) {
  if (f.money < barnPrice(f)) return false;
  f.money -= barnPrice(f);
  f.barnUps++;
  return true;
}
const every = cfg.harvester.minutes * 60e3;
export const nextAuto = (f: Farm, now: number) => (f.harvester === null ? 0 : Math.max(0, f.harvester + every - now));
// 지난 60분 횟수만큼 거둔다(접속하지 않은 동안도). 창고가 차면 멈추고 작물은 밭에 남는다. 이번에 넣은 개수를 돌려준다
export function autoHarvest(f: Farm, now: number) {
  if (f.harvester === null) return 0;
  const from = barnCount(f), cap = barnCap(f), times = Math.floor((now - f.harvester) / every);
  let n = from;
  for (let k = 1; k <= times && n < cap; k++) {
    const at = f.harvester + k * every;
    for (const id of landIds) {
      const fd = fieldOf(f, id);
      if (!isReady(fd, at)) continue;
      for (const t of fd!.tiles) {
        if (n >= cap) break;
        if (!t || stageOf(t, at, pace(f)) !== 2) continue;
        f.barn[t.crop] = (f.barn[t.crop] ?? 0) + 1;
        t.plantedAt = at;
        n++;
      }
    }
  }
  if (times > 0) f.harvester += times * every;
  return n - from;
}
// 가방의 작물·물고기를 창고에 넣고(자리가 남은 만큼), 꺼낸다. 옮긴 개수를 돌려준다
export const barnRoom = (f: Farm) => Math.max(0, barnCap(f) - barnCount(f));
export const putBarn = (f: Farm, id: string, n = Infinity) => (sellPrice(id) ? shift(f.inventory, f.barn, id, Math.min(n, barnRoom(f))) : 0);
export const takeBarn = (f: Farm, id: string, n?: number) => shift(f.barn, f.inventory, id, n);
