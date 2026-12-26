import skins from '../data/skins.json';
import { bonus } from './enchant';
import type { Farm } from './farm';
import { worn } from './items';

export type SkinId = keyof typeof skins.list;
type Skin = { price: number; harvest?: number; wait?: number; rare?: number; land?: string };
export const skinIds = Object.keys(skins.list) as SkinId[];
export const skinOf = (id: SkinId): Skin => skins.list[id];

// 입은 스킨이 농사·낚시에 주는 이득(명세: 상한 30%, PvP에는 없음). 저장하지 않고 그때그때 계산하므로 벗으면 정확히 원래대로다
export const perk = (f: Farm, kind: 'harvest' | 'wait' | 'rare', land: string) => {
  const s = f.skin && skinOf(f.skin), mine = !s || (s.land && s.land !== land) ? 0 : s[kind] ?? 0;
  return Math.min(skins.cap, mine + (kind === 'rare' ? bonus(worn(f, 'armor')?.slots ?? [], 'sea') : 0)); // 갑옷의 '바다 행운'과 더해도 상한은 같다
};
export function buySkin(f: Farm, id: SkinId) {
  if (f.skins.includes(id) || f.money < skinOf(id).price) return false;
  f.money -= skinOf(id).price;
  f.skins.push(id);
  f.skin = id;
  return true;
}
export const wearSkin = (f: Farm, id: SkinId | null) => {
  if (id === null || f.skins.includes(id)) f.skin = id;
};
