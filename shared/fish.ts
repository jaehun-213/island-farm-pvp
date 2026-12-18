import fish from '../data/fish.json';

// r: 0 이상 1 미만 난수. 확률표 누적 합으로 물고기를 고른다
export function rollFish(r: number) {
  let acc = 0;
  for (const f of fish.table) {
    acc += f.chance / 100;
    if (r < acc) return f.id;
  }
  return fish.table[0].id;
}

export const waitSeconds = (r: number) => fish.waitMin + r * (fish.waitMax - fish.waitMin);
