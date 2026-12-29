import E from '../data/enchants.json';
import S from '../data/skills.json';
import skins from '../data/skins.json';
import { cropsOf, type LandId } from './lands';
import type { Farm } from './farm';

// 능력 나무: 캐릭터마다 한 길을 따라 돈으로 배운다. 고른 능력에 이어진 것만 다음에 고를 수 있고 되돌리지 못한다. 수치는 data/skills.json
export type SkillId = keyof typeof S.list;
// harvest 수확 덤, sell 작물 값, order 주문 값, stride 섬에서 걷기, wait 입질, rare 드문 물고기, gold 금빛 줄, catch 물고기 값
// hp 체력, run 달리기, reload 재장전, quick 바꿔 들기·조준, roll 구르기 대기, pack 구급상자, kill 쓰러뜨린 뒤 회복, hush 발소리
export type Gain = 'harvest' | 'sell' | 'order' | 'stride' | 'wait' | 'rare' | 'gold' | 'catch' | 'hp' | 'run' | 'reload' | 'quick' | 'roll' | 'pack' | 'kill' | 'hush';
export type Gains = Partial<Record<Gain, number>>;
type Skill = { step: number; gives: Gains; next: SkillId[] };
export const skillIds = Object.keys(S.list) as SkillId[];
export const skillOf = (id: SkillId) => S.list[id] as Skill;
export const priceOfSkill = (id: SkillId) => S.prices[skillOf(id).step - 1];

export const skillsOf = (f: Farm): SkillId[] => f.heroes[f.hero]?.skills ?? [];
// 지금 고를 수 있는 것: 아직 없으면 첫 줄, 있으면 마지막에 배운 것에 이어진 것
export const choices = (learned: SkillId[]) => (learned.length ? skillOf(learned.at(-1)!).next : skillIds.filter((id) => skillOf(id).step === 1));
// 지금 길에서 언젠가 닿을 수 있는 것(고를 수 있는 것도 넣는다). 나머지는 닫힌 길이다
export const reachable = (learned: SkillId[]) => {
  const open = new Set(choices(learned));
  for (const id of open) skillOf(id).next.forEach((n) => open.add(n)); // 도는 동안 더한 것도 이어서 돈다
  return open;
};
export function learn(f: Farm, id: SkillId) {
  const h = f.heroes[f.hero];
  if (!h || !choices(skillsOf(f)).includes(id) || f.money < priceOfSkill(id)) return false;
  f.money -= priceOfSkill(id);
  h.skills = [...skillsOf(f), id];
  return true;
}
// 배운 능력을 모두 더한 것. 저장하지 않고 그때그때 셈한다
export const total = (ids: SkillId[]) => ids.reduce<Gains>((sum, id) => { for (const [k, v] of Object.entries(skillOf(id).gives) as [Gain, number][]) sum[k] = (sum[k] ?? 0) + v; return sum; }, {});
export const gain = (f: Farm, kind: Gain) => total(skillsOf(f))[kind] ?? 0;

// 능력이 스킨과 인챈트에 있던 때의 저장: 스킨 값과, 능력으로 옮겨 간 인챈트에 낸 돈·조각·작물을 한 번 돌려준다(옷은 그대로 남는다)
export function settle(f: Farm) {
  const back = { money: 0, shards: 0 };
  if (f.settled) return back;
  f.settled = true;
  for (const id of f.skins) back.money += skins.list[id]?.price ?? 0;
  const give = (id: string, n: number) => { f.inventory[id] = (f.inventory[id] ?? 0) + n; };
  for (const it of [...f.items, ...f.storage.items]) it.slots = it.slots.map((s) => {
    const [id, level] = (s ?? '').split(':');
    if (!(id in E.moved)) return s;
    const [m, g] = E.moved[id as keyof typeof E.moved] ? [E.power.money, E.power.goods] : [1, 1];
    for (const c of E.costs.slice(0, +level)) {
      back.money += c.money * m;
      back.shards += c.shards * g;
      for (const [land, n] of Object.entries(c.crops)) give(cropsOf(land as LandId)[0], n * g);
    }
    return null;
  });
  f.money += back.money;
  if (back.shards) give(E.shard, back.shards);
  return back;
}
