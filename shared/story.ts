import pages from '../data/story.json';
import type { Farm } from './farm';
import { fieldOf, isReady, type LandId } from './lands';

// 이야기: 노을 선장의 항해일지. 게임을 막지 않고, 어떤 일을 처음 했을 때 한 쪽씩 열린다.
// 조건: start | deed:한 일 | place:장소 | land:땅:넓힌 단계 | ready:땅(그 땅에서 개간이 끝남)
export type PageId = keyof typeof import('../lang/ko.json')['story'];
export const pageIds = pages.map((p) => p.id as PageId);

const met = (f: Farm, when: string, place: string, now: number) => {
  const [kind, id, n] = when.split(':');
  if (kind === 'deed') return f.story.deeds.includes(id);
  if (kind === 'place') return place === id;
  if (kind === 'land') return (fieldOf(f, id as LandId)?.land ?? 0) >= +n;
  if (kind === 'ready') return place === id && isReady(fieldOf(f, id as LandId), now);
  return true;
};
export const nextPage = (f: Farm, place: string, now: number) =>
  pages.find((p) => !f.story.seen.includes(p.id) && met(f, p.when, place, now))?.id as PageId | undefined;
export const readPage = (f: Farm, id: PageId) => void (f.story.seen.includes(id) || f.story.seen.push(id));
// 처음 해 본 일을 적어 둔다
export const deed = (f: Farm, id: string) => void (f.story.deeds.includes(id) || f.story.deeds.push(id));
