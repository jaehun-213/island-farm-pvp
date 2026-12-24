import C from '../data/combat.json';
import B from '../data/bot.json';
import { aimAt, arrowSpeed, drawn, lead, stepOf, type Fighter, type World } from './combat';
import { inside, seeThrough } from './move';

// PvP 봇: 상위 상태(대기·이동·전투·도망) + 전투 안에서는 점수로 행동을 고른다.
// 감지는 초당 5~10번, 처음 본 상대에게는 0.2~0.4초 늦게 반응하고, 벽 너머는 보지 못한다.
// 솜씨(이지·노멀·하드)는 반응 속도, 쳐내기·구르기·빈틈 노리기를 얼마나 자주 해내는지로 정한다(능력치는 안 올린다)
export type Skill = keyof typeof B.skill;
export type State = 'idle' | 'move' | 'fight' | 'flee';
export type Brain = {
  state: State; since: number; next: number; changes: number[];
  target?: string; react: number; seen?: { x: number; z: number; t: number };
  goal?: { x: number; z: number }; wait: number; side: number; sideUntil: number; skill: Skill;
  reply?: { what: 'guard' | 'roll'; at: number }; seenSwings: number; seenArrow?: object; pokeAt: number; stopChain: boolean; saw: boolean; go: boolean; stunned: number; handAt: number; back: number; lastChain: number; shootAt: number; fledAt: number; headShot: boolean;
  aimErr: number; check: { x: number; z: number; t: number }; detour: number; detourUntil: number;
};
export const newBrain = (time: number, skill: Skill = 'normal'): Brain => ({
  skill, seenSwings: 0, pokeAt: time, stopChain: false, saw: false, go: false, stunned: 0, handAt: 0, back: -1, lastChain: 0, shootAt: 0, fledAt: -99, headShot: false,
  state: 'idle', since: time - B.dwell, next: time, changes: [], react: 0, wait: 0, side: 1, sideUntil: 0,
  aimErr: 0, check: { x: 0, z: 0, t: time }, detour: 0, detourUntil: 0,
});

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const visible = (w: World, f: Fighter, t: Fighter) => t.alive && t.shield <= 0 && t !== f && dist(f, t) < B.sight && seeThrough(f, t, w.blocks);
const randomGoal = (w: World) => ({ x: (w.rand() * 2 - 1) * w.limit * 0.85, z: (w.rand() * 2 - 1) * w.limit * 0.85 });

// 상태는 최소 dwell초 머문 뒤에만 바꾼다(1초에 2번 넘게 바뀌지 않게)
const go = (b: Brain, s: State, now: number) => {
  if (b.state === s || now - b.since < B.dwell) return;
  b.state = s;
  b.since = now;
  b.changes.push(now);
  if (b.changes.length > 20) b.changes.shift();
};

// 가려는 쪽이 막혀 있으면 조금씩 돌려 본다. 정한 우회 쪽은 잠깐 유지해 좌우로 떨지 않게 한다
const steer = (w: World, f: Fighter, b: Brain, dx: number, dz: number) => {
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return [0, 0];
  const base = Math.atan2(dx / len, dz / len);
  const free = (a: number) => {
    const p = { x: f.x + Math.sin(a) * B.probe, z: f.z + Math.cos(a) * B.probe };
    return Math.abs(p.x) < w.limit && Math.abs(p.z) < w.limit && !inside(p, w.blocks) && seeThrough(f, p, w.blocks);
  };
  if (w.time < b.detourUntil && free(base + b.detour)) return [Math.sin(base + b.detour), Math.cos(base + b.detour)];
  for (const k of [0, 0.5, 1.0, 1.5, 2.1, 2.8]) for (const s of k ? [b.side, -b.side] : [1]) {
    if (!free(base + k * s)) continue;
    if (k) [b.detour, b.detourUntil] = [k * s, w.time + B.detourHold];
    return [Math.sin(base + k * s), Math.cos(base + k * s)];
  }
  return [Math.sin(base + Math.PI), Math.cos(base + Math.PI)];
};

export function botThink(w: World, f: Fighter, b: Brain) {
  const now = w.time, i = f.input;
  const S = B.skill[b.skill], drawing = i.attack && f.weapon === 'bow';
  i.attack = i.roll = i.jump = i.guard = false;
  if (!f.alive) return;
  // 감지: 초당 5~10번
  if (now >= b.next) {
    b.next = now + B.thinkMin + w.rand() * (B.thinkMax - B.thinkMin);
    // 한 사람에게 우르르 몰리지 않게, 이미 crowd명이 노리는 상대는 멀리 있는 것처럼 여긴다
    const crowd = (t: Fighter) => w.fighters.filter((o) => o !== f && o.alive && o.foe === t.id).length >= B.crowd ? B.crowdGap : 0;
    const keep = w.fighters.find((t) => t.id === b.target && visible(w, f, t) && !crowd(t));
    const near = keep ?? w.fighters.filter((t) => visible(w, f, t)).sort((a, c) => dist(f, a) + crowd(a) - dist(f, c) - crowd(c))[0];
    f.foe = near?.id;
    if (near) {
      if (near.id !== b.target) b.react = now + B.reactMin + w.rand() * (B.reactMax - B.reactMin);
      b.aimErr = (w.rand() - 0.5) * 2 * S.aim; // 손이 조금씩 흔들린다
      b.target = near.id;
      b.seen = { x: near.x, z: near.z, t: now };
    }
    const sees = !!near;
    const low = f.hp <= B.fleeHp;
    // 거리 벌리기는 잠깐만: 끝없이 쫓고 쫓기지 않게 fleeMax초가 지나면 돌아서 싸운다
    const tired = b.state === 'flee' ? now - b.since > B.fleeMax : now - b.fledAt < B.fleeRest;
    if (b.state === 'flee') b.fledAt = now;
    if (sees && low && !tired && !(near.weapon === 'bow' && f.weapon !== 'bow') && dist(f, near) < B.fleeRange) go(b, 'flee', now);
    else if (sees) go(b, 'fight', now);
    else if (b.state === 'flee' && b.seen && now - b.seen.t < B.fleeForget) { /* 아직 도망 */ }
    else if (b.seen && now - b.seen.t < B.memory) {
      // 놓친 상대는 마지막 본 자리로 찾으러 간다
      b.goal = { x: b.seen.x, z: b.seen.z };
      go(b, 'move', now);
    } else if (b.state !== 'idle' && (b.state !== 'move' || !b.goal)) go(b, 'idle', now);
    // 2초 넘게 끼지 않게: 1초마다 얼마나 움직였는지 보고, 거의 그대로면 다른 길로
    if (now - b.check.t >= 1) {
      const wants = b.state === 'move' || b.state === 'flee';
      if (wants && dist(f, b.check) < B.stuckMove) {
        b.goal = randomGoal(w);
        b.side = -b.side;
        b.detourUntil = 0;
      }
      b.check = { x: f.x, z: f.z, t: now };
    }
  }
  const t = w.fighters.find((x) => x.id === b.target);
  let [mx, mz] = [0, 0];
  if (b.state === 'idle') {
    // 대기: 잠깐 서 있다가 아무 데로나 걸어간다
    if (now >= b.wait) {
      b.goal = randomGoal(w);
      b.wait = now + B.idleMin + w.rand() * (B.idleMax - B.idleMin);
      go(b, 'move', now);
    }
  } else if (b.state === 'move' && b.goal) {
    if (dist(f, b.goal) < 1.2) {
      b.goal = undefined;
      b.seen = undefined;
      b.wait = now + B.idleMin;
      go(b, 'idle', now);
    } else [mx, mz] = steer(w, f, b, b.goal.x - f.x, b.goal.z - f.z);
    if (mx || mz) i.face = Math.atan2(mx, mz);
  } else if (t && (b.state === 'fight' || b.state === 'flee')) {
    const d = dist(f, t), [ux, uz] = [(t.x - f.x) / (d || 1), (t.z - f.z) / (d || 1)];
    const bow = f.weapon === 'bow';
    const range = bow ? 0 : C.weapons[f.weapon as 'sword'].range, seen = visible(w, f, t), ready = seen && now >= b.react;
    // 빈틈: 비틀거리거나, 헛쳐서 아직 다시 칠 수 없는 상대
    const open = t.dazed > 0.15 || (t.weapon !== 'bow' && t.swing < 0 && t.cool > 0.35 && t.chain === 0);
    if (f.chain !== b.lastChain) {
      b.lastChain = f.chain;
      if (f.chain === 2) b.stopChain = w.rand() > S.finish; // 세 번째 베기를 아껴 상대의 쳐내기를 헛치게 하기도 한다
      if (f.chain === 0) [b.stopChain, b.pokeAt] = [false, now + B.pokeMin + w.rand() * (B.pokeMax - B.pokeMin)];
    }
    if (open && !b.saw) b.go = w.rand() < S.punish; // 빈틈을 본 순간 한 번만 노릴지 정한다
    b.saw = open;
    // 맞고 움찔한 뒤: 마구 휘두르며 맞바꾸지 않고, 솜씨만큼 물러서거나 피하거나 막는다
    if (f.stun > 0 && b.stunned <= 0 && !bow) {
      const r = w.rand();
      if (r < S.calm) {
        b.pokeAt = now + B.pokeMin + w.rand() * (B.pokeMax - B.pokeMin);
        if (r < S.guard) b.reply = { what: 'guard', at: now + 0.2 + w.rand() * 0.2 };
        else if (r < S.guard + S.roll) b.reply = { what: 'roll', at: now + S.react * (0.5 + w.rand()) };
      } else b.pokeAt = now;
    }
    if (f.stun > 0 && b.stunned <= 0 && bow && w.rand() < B.escape) b.reply = { what: 'roll', at: now + S.react * w.rand() }; // 활은 붙잡히면 굴러 벗어난다
    b.stunned = f.stun;
    const far = t.weapon === 'bow'; // 활을 든 상대에게는 맴돌지 않고 파고든다
    const mine = !bow && (f.chain > 0 || (open && b.go) || now >= b.pokeAt || far); // 내가 칠 차례
    // 거리: 칠 차례가 아니면 칼끝이 닿지 않는 곳에서 맴돈다
    const want = b.state === 'flee' ? B.fleeRange + 4 : bow ? B.bowRange : mine ? Math.min(B.meleeRange, range * 0.85) : B.hover;
    // 좌우 회피: 일정하지 않은 간격으로 방향을 바꾼다
    if (now >= b.sideUntil) [b.side, b.sideUntil] = [w.rand() < 0.5 ? -1 : 1, now + (B.strafeMin + w.rand() * (B.strafeMax - B.strafeMin)) * (t.weapon === 'bow' ? 0.6 : 1)];
    // 점수: 다가가기 / 물러서기 / 옆으로 돌기
    const close = (d - want) / Math.max(1, want);
    const scores = { in: close * 2, out: -close * 2 + (b.state === 'flee' ? 3 : 0), side: B.strafeWeight };
    const best = (Object.keys(scores) as (keyof typeof scores)[]).reduce((a, c) => (scores[c] > scores[a] ? c : a));
    const dir = best === 'in' ? [ux, uz] : best === 'out' ? [-ux, -uz] : [uz * b.side, -ux * b.side];
    const mix = best === 'side' ? 0.35 * Math.sign(close) : 0;
    [mx, mz] = steer(w, f, b, dir[0] + ux * mix, dir[1] + uz * mix);
    // 활을 든 상대에게는 지그재그로 다가가 예측 사격을 빗나가게 한다
    if (far && best === 'in' && d > 3) [mx, mz] = steer(w, f, b, ux + uz * b.side * S.calm, uz - ux * b.side * S.calm);
    // 도망칠 때 가까운 야자열매가 있으면 그리로 간다
    const pack = b.state === 'flee' && (w.packs ?? []).filter((k) => now >= k.at && dist(f, k) < B.packSight).sort((a, c) => dist(f, a) - dist(f, c))[0];
    // 상대가 휘두르는데 끝자락이면 한 걸음 물러서 헛치게 만든다
    if (t.swing >= 0 && !bow && f.swing < 0 && b.back === t.swings) [mx, mz] = steer(w, f, b, -ux, -uz);
    if (pack) [mx, mz] = steer(w, f, b, pack.x - f.x, pack.z - f.z);
    // 조준: 활은 오차가 있고 거리만큼 위로 든다. 가끔 머리를 노린다
    const speed = arrowSpeed(drawn(f)), p = bow ? lead(f, t, speed) : t;
    i.face = Math.atan2(p.x - f.x, p.z - f.z) + (bow ? b.aimErr : 0);
    i.aim = bow ? aimAt(d, t.y - f.y + (b.headShot ? (C.head.from + C.height) / 2 : C.chest) - C.weapons.bow.chest, speed) : 0;
    if (bow) {
      // 당겼다가 정한 만큼 차면 놓는다
      if (!drawing) [b.shootAt, b.headShot] = [S.draw * (0.7 + w.rand() * 0.3) * (d < 5 ? 0.5 : 1), w.rand() < S.head];
      i.attack = ready && d < C.weapons.bow.range && f.draw < b.shootAt * C.weapons.bow.full;
    } else {
      // 닿는 거리에 들어온 뒤 손이 나가기까지 조금씩 다르다
      const near = d < range + C.radius - 0.2 + stepOf(f).lunge * 0.8; // 내딛는 만큼 멀리서도 친다
      if (!near || !mine) b.handAt = now + w.rand() * S.react * 0.7;
      i.attack = ready && mine && near && !b.stopChain && f.guardLock <= 0 && (f.chain > 0 || now >= b.handAt) && !(t.swing >= 0 && f.chain === 0 && w.rand() < S.calm);
    }
    // 막을지 피할지는 휘두름·화살을 볼 때마다 한 번 정하고, 반응 시간이 지난 뒤에 한다. 빠른 베기는 보고 막기 어려워 짐작으로 한다
    const swung = t.swings !== b.seenSwings && t.swing >= 0;
    b.seenSwings = t.swings;
    let flight = 0; // 화살이 닿기까지 남은 시간
    const arrow = w.arrows.find((a) => {
      if (a.stuck || a.owner === f.id || a.passed === f.id || a === b.seenArrow) return false;
      const [rx, rz] = [f.x - a.x, f.z - a.z], v2 = a.vx * a.vx + a.vz * a.vz || 1, k = (rx * a.vx + rz * a.vz) / v2;
      return k > 0 && (flight = k) < B.arrowWarn && Math.hypot(rx - a.vx * k, rz - a.vz * k) < 0.6;
    });
    const lands = swung && d < C.weapons[t.weapon as 'sword'].range + C.radius + 0.1 + stepOf(t).lunge ? stepOf(t).windup : arrow ? flight : 0;
    if (arrow) b.seenArrow = arrow;
    if (lands && ready && (swung || flight > S.react)) { // 너무 가까이서 쏜 화살은 보고 반응할 수 없다
      const r = w.rand(), slowK = swung && t.chain < 2 ? B.guess : 1; // 앞의 두 번은 짐작
      if (w.rand() < S.calm) b.back = t.swings;
      const guard = bow ? 0 : S.guard;
      const what = r < guard * slowK ? 'guard' : r < (guard + S.roll) * slowK ? 'roll' : null;
      // 쳐내기는 맞기 직전에, 반응이 늦으면 늦게(그러면 맞는다)
      if (what) b.reply = { what, at: now + Math.max(t.chain < 2 && swung ? 0 : S.react, lands - 0.2 - w.rand() * 0.08) };
    }
    if (b.reply && now >= b.reply.at) {
      if (b.reply.what === 'guard') i.guard = true;
      else {
        i.roll = true;
        const k = far && !bow && d > range ? 1 : 0; // 활을 든 상대에게는 앞쪽으로 비켜 구르며 다가간다
        [mx, mz] = [uz * b.side + ux * k, -ux * b.side + uz * k];
      }
      b.reply = undefined;
      i.attack = false;
    }
  }
  i.mx = mx;
  i.mz = mz;
}
