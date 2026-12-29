import skins from '../data/skins.json';
import type { Farm } from './farm';

// 스킨: 겉모습만 바꾼다(능력은 shared/skills.ts)
export type SkinId = keyof typeof skins.list;
export const skinIds = Object.keys(skins.list) as SkinId[];
export const skinOf = (id: SkinId) => skins.list[id];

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
