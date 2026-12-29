import { expect, test } from 'vitest';
import data from '../data/heroes.json';
import { newFarm } from './farm';
import { addHero, cleanName, editHero, heroPrice, plainFace, useHero, wornBy } from './heroes';
import { buyItem, equipItem, newId, sellItem, stats } from './items';

const face = { ...plainFace, hair: 5 };
const rich = () => Object.assign(newFarm(0), { money: 1e7 });

test('첫 캐릭터는 무료이고 입던 장비와 스킨을 이어받는다. 다음부터는 갈수록 비싸다', () => {
  const f = Object.assign(newFarm(0), { money: 1000, skins: ['farmer'], skin: 'farmer' as const });
  equipItem(f, buyItem(f, 'rifle', 1)!.id);
  expect([f.money, heroPrice(f)]).toEqual([0, 0]);
  expect(addHero(f, '노을', face)).toBe(true);
  expect([f.heroes.length, f.hero, f.skin, stats(f).arms[0].kind]).toEqual([1, 0, 'farmer', 'rifle']);
  expect(heroPrice(f)).toBe(100_000);
  expect(addHero(f, '바다', face)).toBe(false); // 돈이 없다
  f.money = 400_000;
  expect(addHero(f, '바다', face)).toBe(true);
  expect(heroPrice(f)).toBe(300_000);
  expect(addHero(f, '별', face)).toBe(true);
  expect([f.money, heroPrice(f), f.hero]).toEqual([0, 900_000, 2]);
});

test('캐릭터를 바꾸면 입은 것만 바뀌고 돈과 가진 물건은 함께 쓴다', () => {
  const f = rich();
  addHero(f, '농부', face);
  const [gun, vest] = [buyItem(f, 'sniper', 3)!, buyItem(f, 'pants', 2)!];
  equipItem(f, gun.id);
  equipItem(f, vest.id);
  addHero(f, '전사', face);
  expect([f.equip, f.items.length, f.skin]).toEqual([{}, 2, null]);
  expect([wornBy(f, gun.id), wornBy(f, 'i99')]).toEqual(['농부', undefined]);
  expect(useHero(f, 1)).toBe(false); // 지금 쓰는 캐릭터
  expect(useHero(f, 9)).toBe(false);
  expect(useHero(f, 0)).toBe(true);
  expect(f.equip).toEqual({ main: gun.id, pants: vest.id });
});

test('쉬는 캐릭터의 장비를 팔아도, 새로 산 다른 장비가 그 자리에 잘못 입혀지지 않는다', () => {
  const f = rich();
  addHero(f, '하나', face);
  const gun = buyItem(f, 'rifle', 1)!;
  equipItem(f, gun.id);
  addHero(f, '둘', face);
  sellItem(f, gun.id);
  expect(newId(f)).not.toBe(gun.id);
  buyItem(f, 'pistol', 3);
  useHero(f, 0);
  expect(f.equip).toEqual({});
  useHero(f, 1);
  expect(f.heroes[0].equip).toEqual({});
});

test('이름은 빈칸을 다듬고 길이를 자르며, 빈 이름으로는 만들지도 고치지도 못한다', () => {
  const f = rich();
  expect(cleanName('  바다   소년  ')).toBe('바다 소년');
  expect([...cleanName('가나다라마바사아자차')]).toHaveLength(data.nameMax);
  expect(addHero(f, '   ', face)).toBe(false);
  addHero(f, '하나', face);
  expect(editHero(f, 0, ' ', plainFace)).toBe(false);
  expect(editHero(f, 0, '둘', plainFace)).toBe(true);
  expect(f.heroes[0]).toMatchObject({ name: '둘', face: plainFace });
});
