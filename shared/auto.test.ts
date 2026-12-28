import { expect, test } from 'vitest';
import cfg from '../data/auto.json';
import { autoHarvest, barnCap, barnCount, barnPrice, buyHarvester, buyTractor, emptyBarn, growBarn, nextAuto, underTractor } from './auto';
import { newFarm, tileCoords } from './farm';

const H = 3600e3;
const rich = () => Object.assign(newFarm(0), { money: 1e7 });

test('트랙터는 남극을 연 뒤에만 한 번 산다', () => {
  const f = rich();
  expect(buyTractor(f)).toBe(false);
  f.fields.polar = { land: 0, tiles: [], readyAt: null };
  expect(buyTractor(f)).toBe(true);
  expect(buyTractor(f)).toBe(false);
  expect(f.money).toBe(1e7 - cfg.tractor.price);
});

test('트랙터 수확대는 앞쪽 세 칸 폭만 걸린다', () => {
  const coords = tileCoords(25);
  const hit = underTractor(coords, 0, -cfg.tractor.reach, 0).map((i) => coords[i]);
  expect(hit.every(([, z]) => z === 0)).toBe(true);
  expect(hit.map(([x]) => x).sort((a, b) => a - b)).toEqual([-1, 0, 1]);
  // 옆을 보면 세로 세 칸
  expect(underTractor(coords, -cfg.tractor.reach, 0, Math.PI / 2).map((i) => coords[i][0])).toEqual([0, 0, 0]);
});

test('자동 수확기: 3시간 뒤에 들어오면 3회분이 창고에 있고, 식물은 남아 다시 자란다', () => {
  const f = rich();
  expect(buyHarvester(f, 0)).toBe(true);
  expect(buyHarvester(f, 0)).toBe(false);
  expect(autoHarvest(f, H - 1)).toBe(0);
  expect(autoHarvest(f, 3 * H + 5)).toBe(27); // 밀 9칸 × 3회
  expect(f.barn).toEqual({ wheat: 27 });
  expect(f.tiles.every((t) => t!.plantedAt === 3 * H)).toBe(true);
  expect(nextAuto(f, 3 * H + 5)).toBe(H - 5);
  expect(autoHarvest(f, 3 * H + 6)).toBe(0); // 같은 시간에 두 번 세지 않는다
  expect(emptyBarn(f)).toBe(27);
  expect([f.inventory.wheat, barnCount(f)]).toEqual([27, 0]);
});

test('자동 수확기: 창고가 차면 멈추고 작물은 밭에 남는다. 개간이 안 끝난 땅은 거두지 않는다', () => {
  const f = rich();
  buyHarvester(f, 0);
  f.barn = { wheat: cfg.harvester.cap - 4 };
  f.fields.desert = { land: 0, readyAt: null, tiles: [{ crop: 'date', plantedAt: 0 }] };
  expect(autoHarvest(f, H)).toBe(4);
  expect(f.tiles.filter((t) => t!.plantedAt === 0).length).toBe(5);
  expect(autoHarvest(f, 1000 * H)).toBe(0);
  emptyBarn(f);
  expect(autoHarvest(f, 1001 * H)).toBe(9);
});

test('창고 넓히기: 수확기를 산 뒤, 살 때마다 들어가는 개수와 다음 값이 두 배가 된다', () => {
  const f = rich();
  expect(growBarn(f)).toBe(false);
  buyHarvester(f, 0);
  f.barn = { wheat: cfg.harvester.cap };
  expect(autoHarvest(f, H)).toBe(0);
  const before = f.money;
  expect(growBarn(f)).toBe(true);
  expect(growBarn(f)).toBe(true);
  expect([before - f.money, barnCap(f), barnPrice(f)]).toEqual([cfg.barn.price * 3, cfg.harvester.cap * 4, cfg.barn.price * 4]);
  expect(f.barn).toEqual({ wheat: cfg.harvester.cap }); // 든 것은 그대로
  expect(autoHarvest(f, 2 * H)).toBe(9);
  f.money = barnPrice(f) - 1;
  expect(growBarn(f)).toBe(false);
});
