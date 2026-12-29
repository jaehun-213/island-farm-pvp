import data from '../data/heroes.json';
import type { Farm } from './farm';
import { worn } from './items';
import type { SkillId } from './skills';
import type { SkinId } from './skins';

// 캐릭터: 한 사람이 여럿 만들어 바꿔 가며 쓴다. 이름·모습·입은 장비와 스킨은 캐릭터마다 따로, 돈·땅·가진 물건은 함께 쓴다
export type Face = { girl: boolean; hair: number; tint: number; skin: number; eye: number; scarf: number }; // 숫자는 data/heroes.json 목록의 몇 번째인지
export type Hero = { name: string; face: Face; equip: Farm['equip']; skin: SkinId | null; skills?: SkillId[] }; // skills: 배운 능력(배운 차례대로). equip·skin은 쉬는 동안만 여기에 둔다. 쓰는 캐릭터의 것은 farm.equip·farm.skin이다

export const plainFace: Face = data.face;
export const faceOf = (f: Farm) => f.heroes[f.hero]?.face ?? plainFace;
// 머리 모양은 성별마다 따로 있다. 성별을 바꾸면 그 성별의 같은 자리에 있는 머리가 된다
export const hairsOf = (girl: boolean) => data.sexes[+girl];
export const withSex = (face: Face, girl: boolean): Face => {
  const mine = hairsOf(girl);
  return { ...face, girl, hair: mine.includes(face.hair) ? face.hair : mine[hairsOf(!girl).indexOf(face.hair)] };
};
export const cleanName = (s: string) => [...s.replace(/\s+/g, ' ').trim()].slice(0, data.nameMax).join('').trim();
// 첫 캐릭터는 무료, 다음부터는 갈수록 비싸다
export const heroPrice = (f: Farm) => (f.heroes.length ? data.price * data.grow ** (f.heroes.length - 1) : 0);

export function useHero(f: Farm, k: number) {
  const to = f.heroes[k], now = f.heroes[f.hero];
  if (!to || to === now) return false;
  Object.assign(now, { equip: f.equip, skin: f.skin });
  [f.hero, f.equip, f.skin] = [k, { ...to.equip }, to.skin];
  for (const s of ['main', 'sub', 'top', 'pants'] as const) if (!worn(f, s)) delete f.equip[s]; // 쉬는 동안 팔거나 맡기거나 잃은 장비
  return true;
}
// 새 캐릭터를 만들어 바로 쓴다. 첫 캐릭터는 지금까지의 장비와 스킨을 그대로 이어받는다
export function addHero(f: Farm, name: string, face: Face) {
  const price = heroPrice(f), clean = cleanName(name);
  if (!clean || f.money < price) return false;
  f.money -= price;
  f.heroes.push({ name: clean, face: { ...face }, equip: {}, skin: null });
  if (f.heroes.length > 1) useHero(f, f.heroes.length - 1);
  return true;
}
export function editHero(f: Farm, k: number, name: string, face: Face) {
  const h = f.heroes[k], clean = cleanName(name);
  if (!h || !clean) return false;
  Object.assign(h, { name: clean, face: { ...face } });
  return true;
}
// 쉬는 캐릭터가 입고 있는 장비면 그 캐릭터의 이름
export const wornBy = (f: Farm, id: string) => f.heroes.find((h, k) => k !== f.hero && Object.values(h.equip).includes(id))?.name;
