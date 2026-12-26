import W from '../data/weapons.json';
import B from '../data/bot.json';
import C from '../data/combat.json';
import { aimTo, armOf, chestAt, headAt, neckAt, openTo, sees, type Fighter, type World } from './combat';
import { inside, seeThrough } from './move';

// PvP 봇: 상위 상태(대기·이동·전투·도망) + 전투 안에서는 점수로 행동을 고른다.
// 감지는 초당 5~10번, 처음 본 상대에게는 늦게 반응하고, 첫 발은 일부러 많이 빗나가며, 벽 너머는 보지 못한다.
// 솜씨(이지·노멀·하드)는 반응 속도와 조준 오차, 엄폐·구르기를 얼마나 자주 해내는지로 정한다(능력치는 안 올린다)
export type Skill = keyof typeof B.skill;
export type State = 'idle' | 'move' | 'fight' | 'flee';
export type Brain = {
  state: State; since: number; next: number; changes: number[]; skill: Skill;
  target?: string; react: number; spotted: number; seen?: { x: number; z: number; t: number };
  goal?: { x: number; z: number }; wait: number; side: number; sideUntil: number; fledAt: number;
  err: [number, number]; errTo: [number, number]; yaw: number; pitch: number; headShot: boolean; // 손떨림(지금·향하는 곳)과 지금 겨눈 쪽
  burstUntil: number; restUntil: number; lastHp: number; hurtAt: number; rollAt: number; hide?: { x: number; z: number };
  check: { x: number; z: number; t: number }; detour: number; detourUntil: number;
};
export const newBrain = (time: number, skill: Skill = 'normal'): Brain => ({
  skill, state: 'idle', since: time - B.dwell, next: time, changes: [], react: 0, spotted: 0, wait: 0, side: 1, sideUntil: 0, fledAt: -99,
  err: [0, 0], errTo: [0, 0], yaw: 0, pitch: 0, headShot: false, burstUntil: 0, restUntil: 0, lastHp: 100, hurtAt: -99, rollAt: 0,
  check: { x: 0, z: 0, t: time }, detour: 0, detourUntil: 0,
});

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const turnTo = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const visible = (w: World, f: Fighter, t: Fighter) => t.alive && t.shield <= 0 && t !== f && dist(f, t) < B.sight && sees(w, f, t);
// 처음 알아채는 것은 앞쪽에 보일 때, 가까이서 총을 쏠 때, 방금 맞아 둘러볼 때뿐이다(등 뒤로는 몰래 다가갈 수 있다)
const aware = (w: World, f: Fighter, b: Brain, t: Fighter) => visible(w, f, t) && (w.time - b.hurtAt < 1 || (t.id === b.target && !!b.seen && w.time - b.seen.t < B.recall)
  || (t.rest < 0.5 && dist(f, t) < B.hear) || (t.y === 0 && Math.hypot(t.vx, t.vz) > B.stepSpeed && dist(f, t) < B.stepHear * armOf(t).hush) || Math.abs(turnTo(0, Math.atan2(t.x - f.x, t.z - f.z) - f.face, 1)) < B.cone / 2);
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

// 상대에게서 가려지는 가장 가까운 자리(바위·기둥·벽 뒤)
const coverFrom = (w: World, f: Fighter, t: Fighter) => {
  let best: { x: number; z: number } | undefined, near = B.coverSight;
  for (const k of w.blocks) {
    const d = Math.hypot(k.x - t.x, k.z - t.z) || 1, r = (k.r ?? Math.min(k.w!, k.d!)) + B.coverGap;
    const p = { x: k.x + ((k.x - t.x) / d) * r, z: k.z + ((k.z - t.z) / d) * r };
    if (Math.abs(p.x) > w.limit || Math.abs(p.z) > w.limit || dist(f, p) >= near || inside(p, w.blocks) || openTo(w, t, { ...p, y: C.head.y })) continue;
    [best, near] = [p, dist(f, p)];
  }
  return best;
};
const rand = (w: World, [lo, hi]: number[]) => lo + w.rand() * (hi - lo);

// dt: 지난 생각 뒤 흐른 시간(손이 상대를 따라가는 빠르기)
export function botThink(w: World, f: Fighter, b: Brain, dt = 0.05) {
  const now = w.time, i = f.input, S = B.skill[b.skill];
  i.attack = i.roll = i.jump = i.reload = i.zoom = false;
  if (!f.alive) return;
  // 감지: 초당 5~10번
  if (now >= b.next) {
    b.next = now + B.thinkMin + w.rand() * (B.thinkMax - B.thinkMin);
    // 한 사람에게 우르르 몰리지 않게, 노리는 사람이 많은 상대일수록 멀리 있는 것처럼 여긴다
    const crowd = (t: Fighter) => w.fighters.filter((o) => o !== f && o.alive && o.foe === t.id).length * B.crowdGap;
    const keep = w.fighters.find((t) => t.id === b.target && visible(w, f, t) && !crowd(t));
    const near = keep ?? w.fighters.filter((t) => aware(w, f, b, t)).sort((a, c) => dist(f, a) + crowd(a) - dist(f, c) - crowd(c))[0];
    f.foe = near?.id;
    if (near) {
      if (near.id !== b.target || !b.seen || now - b.seen.t > 1) {
        b.react = now + B.reactMin + w.rand() * (B.reactMax - B.reactMin) + S.react - B.reactMin;
        b.spotted = b.react;
        b.headShot = w.rand() < S.head;
      }
      // 손떨림: 막 발견했을 때 크고, 겨눌수록 잦아든다. 상대가 빨리 움직이면 커진다
      const wild = 1 + B.wild * Math.exp(-Math.max(0, now - b.spotted) / B.settle) + B.moving * (Math.hypot(near.vx, near.vz) / 4);
      const a = w.rand() * Math.PI * 2, r = Math.sqrt(w.rand()) * S.aim * (Math.PI / 180) * wild;
      b.errTo = [Math.cos(a) * r, Math.sin(a) * r * 0.7];
      b.target = near.id;
      b.seen = { x: near.x, z: near.z, t: now };
    }
    const low = f.hp <= B.fleeHp;
    // 물러서기는 잠깐만: 끝없이 쫓고 쫓기지 않게 fleeMax초가 지나면 돌아서 싸운다
    const tired = b.state === 'flee' ? now - b.since > B.fleeMax : now - b.fledAt < B.fleeRest;
    if (b.state === 'flee') b.fledAt = now;
    if (near && low && !tired) go(b, 'flee', now);
    else if (near) go(b, 'fight', now);
    else if (b.state === 'flee' && b.seen && now - b.seen.t < B.fleeForget) { /* 아직 숨는 중 */ }
    else if (b.seen && now - b.seen.t < B.memory) {
      // 놓친 상대는 마지막 본 자리로 찾으러 간다
      b.goal = { x: b.seen.x, z: b.seen.z };
      go(b, 'move', now);
    } else if (b.state !== 'idle' && (b.state !== 'move' || !b.goal)) go(b, 'idle', now);
    // 숨을 자리: 갈아 끼우거나 물러설 때만 찾는다
    b.hide = near && (b.state === 'flee' || f.reload > 0.4) && w.rand() < Math.max(S.cover, b.hide ? 1 : 0) ? coverFrom(w, f, near) : undefined;
    // 2초 넘게 끼지 않게: 0.8초마다 얼마나 움직였는지 보고, 거의 그대로면 다른 길로
    if (now - b.check.t >= 0.8) {
      if ((b.state === 'move' || b.state === 'flee') && dist(f, b.check) < B.stuckMove && !b.hide) {
        b.goal = randomGoal(w);
        b.seen = undefined; // 막힌 길 너머의 마지막 본 자리로 되돌아가지 않게
        b.side = -b.side;
        b.detourUntil = 0;
      }
      b.check = { x: f.x, z: f.z, t: now };
    }
  }
  const t = w.fighters.find((x) => x.id === b.target), gun = armOf(f).gun, main = f.arms[0].gun!, other = f.arms[1].gun;
  let [mx, mz] = [0, 0];
  const idleLoad = () => { // 싸움이 없을 때 주무기를 들고 빈 탄창을 채운다
    i.slot = 0;
    i.reload = f.slot === 0 && f.ammo[0] < main.mag * 0.6;
  };
  if (b.state === 'idle') {
    // 대기: 잠깐 서 있다가 아무 데로나 걸어간다
    idleLoad();
    if (now >= b.wait) {
      b.goal = randomGoal(w);
      b.wait = now + B.idleMin + w.rand() * (B.idleMax - B.idleMin);
      go(b, 'move', now);
    }
  } else if (b.state === 'move' && b.goal) {
    idleLoad();
    if (dist(f, b.goal) < 1.2) {
      b.goal = undefined;
      b.seen = undefined;
      b.wait = now + B.idleMin;
      go(b, 'idle', now);
    } else [mx, mz] = steer(w, f, b, b.goal.x - f.x, b.goal.z - f.z);
    if (mx || mz) b.yaw = turnTo(b.yaw, Math.atan2(mx, mz), Math.min(1, 7 * dt));
    b.pitch *= Math.max(0, 1 - 5 * dt);
  } else if (t && (b.state === 'fight' || b.state === 'flee')) {
    const d = dist(f, t), [ux, uz] = [(t.x - f.x) / (d || 1), (t.z - f.z) / (d || 1)];
    const seen = visible(w, f, t), ready = seen && now >= b.react;
    // 무기 고르기: 코앞이면 칼, 탄창이 비었거나 주무기가 안 맞는 거리면 권총
    const dry = f.ammo[0] === 0, close = d < B.knifeFrom && !other;
    if (f.swap <= 0) {
      if (f.slot === 0) i.slot = +((dry && (close || (!!other && d < B.swapNear && f.ammo[1] > 0))) || (!!other && f.ammo[1] > 0 && (main.near > 20 ? d < 6 : main.near < 5 && d > main.range[1])));
      else i.slot = +(other ? f.ammo[1] > 0 && (dry || (main.near > 20 ? d < 9 : main.near < 5 && d > main.range[1] * 0.8)) : dry && close);
    }
    // 거리: 총마다 잘 맞는 거리에서 싸우고, 물러설 때는 멀어진다
    const want = b.state === 'flee' ? main.near + 12 : gun ? gun.near : W.knife.range * 0.7;
    // 좌우 회피: 일정하지 않은 간격으로 방향을 바꾼다
    if (now >= b.sideUntil) [b.side, b.sideUntil] = [w.rand() < 0.5 ? -1 : 1, now + rand(w, [B.strafeMin, B.strafeMax])];
    // 점수: 다가가기 / 물러서기 / 옆으로 돌기
    const gap = (d - want) / Math.max(3, want), scores = { in: gap * 1.6, out: -gap * 1.6 + (b.state === 'flee' ? 3 : 0), side: B.strafeWeight };
    const best = (Object.keys(scores) as (keyof typeof scores)[]).reduce((a, c) => (scores[c] > scores[a] ? c : a));
    const weave = best === 'side' ? 1 : 0.6 * S.strafe, ahead = best === 'in' ? 1 : best === 'out' ? -1 : 0.25 * Math.sign(gap);
    [mx, mz] = steer(w, f, b, ux * ahead + uz * b.side * weave, uz * ahead - ux * b.side * weave);
    if (best === 'side') [mx, mz] = [mx * S.strafe, mz * S.strafe];
    // 숨을 자리나 가까운 구급상자가 있으면 그리로 간다
    const pack = b.state === 'flee' ? (w.packs ?? []).filter((k) => now >= k.at && dist(f, k) < B.packSight).sort((a, c) => dist(f, a) - dist(f, c))[0] : undefined;
    const to = pack ?? b.hide;
    if (to) [mx, mz] = dist(f, to) > 0.3 ? steer(w, f, b, to.x - f.x, to.z - f.z) : [0, 0];
    // 조준: 손이 상대를 따라가는 데 시간이 걸리고 조금씩 흔들린다
    const k = Math.min(1, S.turn * dt), at = seen || !b.seen ? (b.headShot ? headAt(t) : openTo(w, f, chestAt(t)) ? chestAt(t) : openTo(w, f, neckAt(t)) ? neckAt(t) : headAt(t)) : { ...b.seen, y: 1.1 };
    b.err = [b.err[0] + (b.errTo[0] - b.err[0]) * k, b.err[1] + (b.errTo[1] - b.err[1]) * k];
    const [yaw, pitch] = aimTo(f, at);
    [b.yaw, b.pitch] = [turnTo(b.yaw, yaw + b.err[0], Math.min(1, k * 2.2)), b.pitch + (pitch + b.err[1] - b.pitch) * Math.min(1, k * 2.2)];
    if (gun) {
      i.zoom = seen && d > (gun.zoom < 20 ? 6 : B.zoomFrom);
      // 끊어 쏘기: 몇 발 쏘고 잠깐 쉰다. 느린 총은 다시 겨눌 틈을 둔다
      if (now >= b.burstUntil && now >= b.restUntil) {
        const pause = rand(w, B.pause) * S.rest * (gun.rate < 2 ? 2 : 1);
        [b.burstUntil, b.restUntil] = [now + rand(w, B.burst), 0];
        b.restUntil = b.burstUntil + pause;
      }
      const onIt = Math.abs(Math.atan2(Math.sin(yaw - b.yaw), Math.cos(yaw - b.yaw))) < 0.25;
      i.attack = ready && onIt && now < b.burstUntil && d < gun.range[1] * 1.15 && (gun.zoom >= 20 || d < 8 || f.ads > 0.9);
      if (!seen && f.ammo[f.slot] < gun.mag * 0.5) i.reload = true;
    } else i.attack = ready && d < W.knife.range + 0.6;
  }
  // 맞으면 솜씨만큼 옆으로 구른다
  if (f.hp < b.lastHp && t && w.rand() < S.roll) b.rollAt = now + S.react * (0.4 + w.rand() * 0.5);
  if (f.hp < b.lastHp) b.hurtAt = now;
  b.lastHp = f.hp;
  if (b.rollAt && now >= b.rollAt) {
    b.rollAt = 0;
    i.roll = f.rollCool <= 0;
  }
  [i.face, i.aim, i.mx, i.mz] = [b.yaw, b.pitch, mx, mz];
}
