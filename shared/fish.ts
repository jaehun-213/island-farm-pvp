import fish from '../data/fish.json';

// 낚싯대 단계별 확률표: 희귀 이상은 rareMul배, 나머지는 합이 100%가 되게 줄인다
export function chances(rod = 0) {
  const mul = fish.rods[rod].rareMul;
  const rare = fish.table.filter((f) => f.rare).reduce((s, f) => s + f.chance, 0);
  const commonScale = (100 - rare * mul) / (100 - rare);
  return fish.table.map((f) => ({ id: f.id, chance: f.chance * (f.rare ? mul : commonScale) }));
}

// r: 0 이상 1 미만 난수. 확률표 누적 합으로 물고기를 고른다
export function rollFish(r: number, rod = 0) {
  let acc = 0;
  const table = chances(rod);
  for (const f of table) {
    acc += f.chance / 100;
    if (r < acc) return f.id;
  }
  return table[0].id;
}

export const waitSeconds = (r: number, rod = 0) =>
  (fish.waitMin + r * (fish.waitMax - fish.waitMin)) * fish.rods[rod].waitMul;
