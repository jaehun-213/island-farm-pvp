import C from '../data/combat.json';
import B from '../data/bot.json';
import { aimAt, lead, type Fighter, type World } from './combat';
import { inside, seeThrough } from './move';

// PvP 봇: 상위 상태(대기·이동·전투·도망) + 전투 안에서는 점수로 행동을 고른다.
// 감지는 초당 5~10번, 처음 본 상대에게는 0.2~0.4초 늦게 반응하고, 벽 너머는 보지 못한다
export type State = 'idle' | 'move' | 'fight' | 'flee';
export type Brain = {
  state: State; since: number; next: number; changes: number[];
  target?: string; react: number; seen?: { x: number; z: number; t: number };
  goal?: { x: number; z: number }; wait: number; side: number; sideUntil: number; dodged: number;
  aimErr: number; check: { x: number; z: number; t: number }; detour: number; detourUntil: number;
};
export const newBrain = (time: number): Brain => ({
  state: 'idle', since: time - B.dwell, next: time, changes: [], react: 0, wait: 0, side: 1, sideUntil: 0, dodged: -1,
  aimErr: 0, check: { x: 0, z: 0, t: time }, detour: 0, detourUntil: 0,
});

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const visible = (w: World, f: Fighter, t: Fighter) => t.alive && t !== f && dist(f, t) < B.sight && seeThrough(f, t, w.blocks);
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
  i.attack = i.roll = i.jump = false;
  if (!f.alive) return;
  // 감지: 초당 5~10번
  if (now >= b.next) {
    b.next = now + B.thinkMin + w.rand() * (B.thinkMax - B.thinkMin);
    const keep = w.fighters.find((t) => t.id === b.target && visible(w, f, t));
    const near = keep ?? w.fighters.filter((t) => visible(w, f, t)).sort((a, c) => dist(f, a) - dist(f, c))[0];
    if (near) {
      if (near.id !== b.target) b.react = now + B.reactMin + w.rand() * (B.reactMax - B.reactMin);
      b.aimErr = (w.rand() - 0.5) * 2 * B.aimError; // 손이 조금씩 흔들린다
      b.target = near.id;
      b.seen = { x: near.x, z: near.z, t: now };
    }
    const sees = !!near;
    const low = f.hp <= B.fleeHp;
    if (sees && low && dist(f, near) < B.fleeRange) go(b, 'flee', now);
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
    const want = b.state === 'flee' ? B.fleeRange + 4 : bow ? B.bowRange : Math.min(B.meleeRange, C.weapons[f.weapon].range * 0.85); // 맨손은 더 바짝 붙는다
    // 좌우 회피: 일정하지 않은 간격으로 방향을 바꾼다
    if (now >= b.sideUntil) [b.side, b.sideUntil] = [w.rand() < 0.5 ? -1 : 1, now + B.strafeMin + w.rand() * (B.strafeMax - B.strafeMin)];
    // 점수: 다가가기 / 물러서기 / 옆으로 돌기
    const close = (d - want) / Math.max(1, want);
    const scores = { in: close * 2, out: -close * 2 + (b.state === 'flee' ? 3 : 0), side: B.strafeWeight + (t.swing >= 0 ? 0.6 : 0) };
    const best = (Object.keys(scores) as (keyof typeof scores)[]).reduce((a, c) => (scores[c] > scores[a] ? c : a));
    const dir = best === 'in' ? [ux, uz] : best === 'out' ? [-ux, -uz] : [uz * b.side, -ux * b.side];
    const mix = best === 'side' ? 0.35 * Math.sign(close) : 0;
    [mx, mz] = steer(w, f, b, dir[0] + ux * mix, dir[1] + uz * mix);
    // 조준: 처음 본 뒤 반응 시간이 지나야 공격. 활은 오차가 있고 거리만큼 위로 든다
    const seen = visible(w, f, t);
    const p = bow ? lead(f, t) : t;
    i.face = Math.atan2(p.x - f.x, p.z - f.z) + (bow ? b.aimErr : 0);
    i.aim = bow ? aimAt(d, t.y - f.y) : 0;
    const reach = bow ? C.weapons.bow.range : C.weapons[f.weapon].range + 0.1;
    if (seen && now >= b.react && d < reach && (b.state === 'fight' || bow || d < B.meleeRange + 0.8)) i.attack = true; // 도망치는 궁수는 뒷걸음치며 쏜다
    // 구르기: 상대가 휘두르는 순간 가까우면, 또는 화살이 날아오면 가끔
    const swingNear = t.swing >= 0 && d < 2.6;
    // 곧 맞을 화살만 피한다(가장 가까이 지나갈 거리로 판단)
    const arrow = w.arrows.some((a) => {
      if (a.stuck || a.owner === f.id) return false;
      const [rx, rz] = [f.x - a.x, f.z - a.z], v2 = a.vx * a.vx + a.vz * a.vz || 1, k = (rx * a.vx + rz * a.vz) / v2;
      return k > 0 && k < B.arrowWarn && Math.hypot(rx - a.vx * k, rz - a.vz * k) < 0.6;
    });
    if ((swingNear || arrow) && b.dodged !== Math.floor(now * 2) && f.rollCool <= 0) {
      b.dodged = Math.floor(now * 2);
      if (w.rand() < B.rollChance) {
        i.roll = true;
        [mx, mz] = [uz * b.side, -ux * b.side];
      }
    }
  }
  i.mx = mx;
  i.mz = mz;
}
