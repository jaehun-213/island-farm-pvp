import fish from '../data/fish.json';

// 그 땅에서 낚이는 것. 사막·화산섬·남극은 앞의 네 자리가 그 땅 물고기로 바뀌고 확률은 그대로다
const locals = fish.lands as Record<string, (typeof fish.lands)['desert'] | undefined>;
export const fishTable = (land = 'home') => fish.table.map((f, i) => ({ ...f, ...locals[land]?.[i] }));
export const localFish = Object.values(fish.lands).flat();

// 물고기 도감: 땅마다 네 종, 황금물고기는 어디서나. 인챈트 조각은 뺀다
export const dex: Record<string, { id: string; price: number }[]> = { ...Object.fromEntries(['home', ...Object.keys(fish.lands)].map((l) => [l, fishTable(l).slice(0, 4)])), any: [fish.table[4]] };
export const dexIds = Object.values(dex).flat().map((f) => f.id);
// 도감이 없던 저장은 지금 가지고 있는 물고기로 시작한다
export const dexFrom = (...bags: Record<string, number>[]) =>
  Object.fromEntries(dexIds.map((id) => [id, bags.reduce((n, b) => n + (b[id] ?? 0), 0)]).filter(([, n]) => n));

// 낚싯대 단계별 확률표(luck은 스킨 덕): 희귀 이상은 rareMul배, 나머지는 합이 100%가 되게 줄인다. 인챈트 조각(fixed)은 늘 그대로다
export function chances(rod = 0, land = 'home', luck = 0) {
  const mul = fish.rods[rod].rareMul * (1 + luck);
  const rare = fish.table.filter((f) => f.rare).reduce((s, f) => s + f.chance, 0);
  const rest = 100 - fish.table.filter((f) => f.fixed).reduce((s, f) => s + f.chance, 0);
  const commonScale = (rest - rare * mul) / (rest - rare);
  return fishTable(land).map((f) => ({ id: f.id, chance: f.chance * (f.fixed ? 1 : f.rare ? mul : commonScale) }));
}

// r: 0 이상 1 미만 난수. 확률표 누적 합으로 물고기를 고른다
export function rollFish(r: number, rod = 0, land = 'home', luck = 0) {
  let acc = 0;
  const table = chances(rod, land, luck);
  for (const f of table) {
    acc += f.chance / 100;
    if (r < acc) return f.id;
  }
  return table[0].id;
}

// 막대의 금빛 줄 폭(두 마리). 좋은 낚싯대일수록 넓다
export const goldWidth = (rod = 0, more = 0) => fish.goldWidth * fish.rods[rod].goldMul * (1 + more); // more: 능력으로 넓어진 몫

export const waitSeconds = (r: number, rod = 0) =>
  (fish.waitMin + r * (fish.waitMax - fish.waitMin)) * fish.rods[rod].waitMul;
