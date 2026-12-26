import P from '../data/pvp.json';

// PvP 이지 규칙. 시각은 초 단위(서버 시각). 같은 계산을 나중에 서버가 그대로 쓴다
export type Record = { day: string; earned: number; kills: { victim: string; at: number }[]; deaths: number[]; best?: number; until?: number }; // until: 쓰러져 기다리는 시간이 끝나는 때
export const newRecord = (): Record => ({ day: '', earned: 0, kills: [], deaths: [] });

// 서버 자정 기준 날짜(한국 시각)
export const dayOf = (t: number) => new Date((t + P.dayOffsetHours * 3600) * 1000).toISOString().slice(0, 10);

// 킬 보상: 100원 × 반복(10분 안 같은 상대 50→25→0%) × 친구 25% × 봇 50%. 부활 30초 안의 상대는 0원. 하루 5,000원까지
export function killReward(r: Record, victim: string, now: number, o: { friend?: boolean; bot?: boolean; victimSpawnedAt: number }) {
  if (r.day !== dayOf(now)) [r.day, r.earned] = [dayOf(now), 0];
  r.kills = r.kills.filter((k) => now - k.at < P.repeatWindow);
  const again = r.kills.filter((k) => k.victim === victim).length;
  r.kills.push({ victim, at: now });
  if (now - o.victimSpawnedAt < P.protectSeconds) return 0;
  const rate = P.repeatRates[Math.min(again, P.repeatRates.length - 1)] * (o.friend ? P.friendRate : 1) * (o.bot ? P.botRate : 1);
  const pay = Math.min(Math.round(P.killReward * rate), P.dailyCap - r.earned);
  r.earned += pay;
  return pay;
}

// 방금 받은 보상이 0원인 까닭(killReward 바로 뒤에 부른다)
export const noPay = (r: Record, now: number, victimSpawnedAt: number) =>
  now - victimSpawnedAt < P.protectSeconds ? 'protected' : r.earned >= P.dailyCap ? 'capped' : 'again';

// 사망 대기: 10초. 4분 안에 또 죽으면 늘 30초. 4분 동안 안 죽으면 처음으로
export function deathWait(r: Record, now: number) {
  let streak = 0;
  for (let i = r.deaths.length - 1, last = now; i >= 0 && last - r.deaths[i] < P.waitChain; last = r.deaths[i--]) streak++;
  r.deaths = [...r.deaths.filter((t) => now - t < P.waitChain * P.waits.length), now];
  const wait = P.waits[Math.min(streak, P.waits.length - 1)];
  r.until = now + wait;
  return wait;
}
// 쓰러진 채 결투장을 떠나면 남은 시간만큼은 어느 결투장에도 못 들어간다
export const waitLeft = (r: Record, now: number) => Math.max(0, Math.ceil((r.until ?? 0) - now));

export const isFriend = (name: string) => P.friends.includes(name);
// 사람이 6명보다 적으면 모자란 만큼 봇이 들어온다
export const botCount = (people: number) => Math.max(0, P.fillTo - people);
