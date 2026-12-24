import C from '../data/combat.json';
import items from '../data/items.json';
import { damage } from './items';
import { inside, seeThrough, step } from './move';
import type { Block } from './place';

// 전투 한 판의 상태와 규칙. 사람도 봇도 같은 입력(Input)으로 움직이고, 맞았는지는 여기서만 판정한다(나중에 서버가 그대로 쓴다)
export type Weapon = 'none' | 'sword' | 'bow';
export type Input = { mx: number; mz: number; face: number; aim: number; attack: boolean; roll: boolean; jump: boolean; guard: boolean };
export type Fighter = {
  id: string; name: string; bot: boolean; color: string;
  x: number; z: number; y: number; vy: number; vx: number; vz: number; face: number; aim: number;
  hp: number; attack: number; defense: number; weapon: Weapon; armor: number; tier: number;
  cool: number; swing: number; rolling: number; rollX: number; rollZ: number; rollCool: number;
  chain: number; chainLeft: number; swings: number; // 몇 번째 베기인지, 이어 칠 수 있게 남은 시간, 휘두른 횟수
  draw: number; // 활을 당긴 시간
  stun: number; dazed: number; pushX: number; pushZ: number; pushLeft: number; // 움찔(공격 못 함), 쳐내기에 당해 비틀거림(아무것도 못 함), 밀려남
  guard: number; guardLock: number; guardCool: number; dodged: boolean; crit: number; shield: number; // 쳐내기, 이번 구르기로 피했는지, 반격 기회, 도착·부활 보호
  alive: boolean; spawnedAt: number; diedAt: number; input: Input; foe?: string; // foe: 봇이 노리는 상대
};
export type Arrow = { x: number; y: number; z: number; vx: number; vy: number; vz: number; owner: string; life: number; stuck: number; power: number; passed?: string };
export type Pack = { x: number; z: number; at: number }; // at: 다시 생기는 시각
export type Event =
  | { type: 'swing'; who: string; step: number }
  | { type: 'shoot' | 'roll' | 'jump' | 'guard' | 'dodge'; who: string }
  | { type: 'hit'; from: string; to: string; dmg: number; crit: boolean; head: boolean; heavy: boolean }
  | { type: 'parry'; from: string; to: string } // to가 from의 공격을 쳐냈다
  | { type: 'heal'; who: string; hp: number; pack: boolean }
  | { type: 'kill'; from: string; to: string }
  | { type: 'thud'; x: number; y: number; z: number };
export type World = { fighters: Fighter[]; arrows: Arrow[]; blocks: Block[]; limit: number; time: number; peace: boolean; rand: () => number; packs?: Pack[] };

export const idle = (): Input => ({ mx: 0, mz: 0, face: 0, aim: 0, attack: false, roll: false, jump: false, guard: false });
const calm = () => ({
  y: 0, vy: 0, cool: 0, swing: -1, rolling: 0, rollCool: 0, chain: 0, chainLeft: 0, draw: 0, stun: 0, dazed: 0, pushX: 0, pushZ: 0, pushLeft: 0,
  guard: 0, guardLock: 0, guardCool: 0, dodged: false, crit: 0, shield: 0, alive: true, input: idle(),
});
export const newFighter = (id: string, name: string, gear: { attack: number; defense: number; weapon: Weapon; armor?: number; tier?: number }, at: { x: number; z: number }, time: number, bot = false, color = '#f0614c'): Fighter => ({
  id, name, bot, color, x: at.x, z: at.z, vx: 0, vz: 0, face: Math.atan2(-at.x, -at.z), aim: 0,
  hp: items.hp, attack: gear.attack, defense: gear.defense, weapon: gear.weapon, armor: gear.armor ?? 0, tier: gear.tier ?? 0,
  rollX: 0, rollZ: 0, swings: 0, spawnedAt: time, diedAt: 0, ...calm(),
});
export const revive = (f: Fighter, at: { x: number; z: number }, time: number) => Object.assign(f, calm(), { x: at.x, z: at.z, hp: items.hp, spawnedAt: time, shield: f.bot ? 0 : C.shield });

const safe = (f: Fighter) => f.rolling > C.roll.seconds - C.roll.safe; // 구르기 시작 직후는 맞지 않는다
const angleTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const stepOf = (f: Fighter) => (C.weapons[f.weapon as 'sword'].chain[f.chain]);
// 당긴 정도(0~1)와 그때의 화살 속도
export const drawn = (f: { draw: number }) => Math.min(1, f.draw / C.weapons.bow.full);
export const arrowSpeed = (k: number) => C.weapons.bow.speed[0] + (C.weapons.bow.speed[1] - C.weapons.bow.speed[0]) * k;

type Blow = { from: Fighter; to: Fighter; power: number; head: boolean; heavy: boolean; stun: number; push: number; crit: boolean; dx: number; dz: number };
// 구르기로 흘렸는지(완벽한 회피면 반격 기회), 쳐냈는지, 맞는지
const meets = (to: Fighter, dx: number, dz: number, out: Event[]): 'dodge' | 'parry' | 'hit' => {
  if (to.shield > 0) return 'dodge';
  if (safe(to)) {
    if (!to.dodged) {
      to.dodged = true;
      to.crit = C.crit.seconds;
      out.push({ type: 'dodge', who: to.id });
    }
    return 'dodge';
  }
  return to.guard > 0 && Math.abs(angleTo(to.face, Math.atan2(-dx, -dz))) < C.guard.arc / 2 ? 'parry' : 'hit';
};
const parried = (to: Fighter, from: Fighter, out: Event[]) => {
  Object.assign(to, { crit: C.crit.seconds, guard: 0, guardLock: 0, cool: 0 }); // 쳐내면 바로 반격할 수 있다
  out.push({ type: 'parry', from: from.id, to: to.id });
};
const heal = (f: Fighter, hp: number, pack: boolean, out: Event[]) => {
  const got = Math.min(hp, items.hp - f.hp);
  if (got <= 0) return;
  f.hp += got;
  out.push({ type: 'heal', who: f.id, hp: got, pack });
};
const strike = (w: World, b: Blow, out: Event[]) => {
  const { from, to } = b;
  if (!to.alive) return;
  const dmg = w.peace ? 0 : Math.max(1, Math.round(damage(from.attack, to.defense, w.rand()) * b.power * (b.crit ? C.crit.power : 1) * (b.head ? C.head.power : 1)));
  to.hp = Math.max(0, to.hp - dmg);
  out.push({ type: 'hit', from: from.id, to: to.id, dmg, crit: b.crit, head: b.head, heavy: b.heavy });
  // 맞으면 움찔한다: 휘두르던 것과 당기던 활이 끊긴다(화살은 끊지 않는다)
  to.stun = Math.max(to.stun, b.stun);
  if (b.push) [to.swing, to.chain, to.draw] = [-1, 0, 0];
  if (b.push) [to.pushX, to.pushZ, to.pushLeft] = [b.dx * b.push / C.pushSeconds, b.dz * b.push / C.pushSeconds, C.pushSeconds];
  if (to.hp > 0) return;
  to.alive = false;
  to.diedAt = w.time;
  out.push({ type: 'kill', from: from.id, to: to.id });
  if (from.alive) heal(from, C.killHeal, false, out);
};

export function stepWorld(w: World, dt: number) {
  const out: Event[] = [], blows: Blow[] = [], cuts: Fighter[] = [];
  w.time += dt;
  for (const f of w.fighters) {
    if (!f.alive) continue;
    for (const k of ['cool', 'rollCool', 'guard', 'guardLock', 'guardCool', 'stun', 'dazed', 'crit', 'chainLeft', 'pushLeft', 'shield'] as const) f[k] = Math.max(0, f[k] - dt);
    const i = f.dazed > 0 ? { ...f.input, mx: 0, mz: 0, attack: false, roll: false, jump: false, guard: false, face: f.face } : f.input;
    const bow = f.weapon === 'bow';
    f.face = i.face;
    f.aim = i.aim;
    if (i.attack) f.shield = 0; // 먼저 공격하면 보호가 풀린다
    if (f.chainLeft <= 0 && f.swing < 0 && f.cool <= 0) f.chain = 0;
    // 구르기: 움직이던 쪽(없으면 보는 쪽)으로 짧게 미끄러진다. 움찔한 동안에도 할 수 있다.
    // 앞의 두 베기는 닿기 전에 구르기·막기로 거둘 수 있다(속임수). 큰 베기는 거둘 수 없다
    const held = f.swing >= 0 && f.chain === 2;
    if (i.roll && f.rollCool <= 0 && f.rolling <= 0 && !held && f.guard <= 0) {
      const len = Math.hypot(i.mx, i.mz);
      [f.rollX, f.rollZ] = len > 0.1 ? [i.mx / len, i.mz / len] : [Math.sin(f.face), Math.cos(f.face)];
      Object.assign(f, { rolling: C.roll.seconds, rollCool: C.weapons[f.weapon].roll, swing: -1, dodged: false, draw: 0, guardLock: 0 });
      out.push({ type: 'roll', who: f.id });
    }
    // 쳐내기: 아주 잠깐만 막는다. 빗나가면 잠시 빈틈이 생긴다. 활은 두 손을 써서 못 막고 거리와 구르기로 버틴다
    if (i.guard && !bow && f.guardCool <= 0 && f.rolling <= 0 && !held) {
      Object.assign(f, { swing: -1, guard: C.guard.seconds, guardLock: C.guard.seconds + C.guard.recover, guardCool: C.guard.cooldown, draw: 0 });
      out.push({ type: 'guard', who: f.id });
    }
    if (i.jump && f.y === 0 && f.rolling <= 0) {
      f.vy = C.jump.speed;
      out.push({ type: 'jump', who: f.id });
    }
    const rolling = f.rolling > 0;
    f.rolling = Math.max(0, f.rolling - dt);
    const slow = Math.min(f.swing >= 0 ? C.slow.swing : 1, f.draw > 0 ? C.slow.draw : 1, f.stun > 0 || f.guardLock > 0 ? C.slow.stun : 1);
    // 뒷걸음은 느리다: 쏘면서 끝없이 달아날 수 없게 한다
    const back = Math.max(0, -(i.mx * Math.sin(f.face) + i.mz * Math.cos(f.face)) / (Math.hypot(i.mx, i.mz) || 1));
    let p = rolling
      ? step(f, { x: f.rollX, z: f.rollZ }, dt, C.roll.distance / C.roll.seconds, w.limit, w.blocks, C.radius)
      : step(f, { x: i.mx, z: i.mz }, dt, C.move * C.weapons[f.weapon].run * slow * (1 - (1 - C.slow.back) * back) * Math.min(1, Math.hypot(i.mx, i.mz)), w.limit, w.blocks, C.radius);
    // 베면서 앞으로 내딛는다(상대 코앞에서는 멈춘다)
    if (f.swing >= 0 && !w.fighters.some((t) => t !== f && t.alive && Math.hypot(t.x - p.x, t.z - p.z) < C.lungeStop)) {
      const m = stepOf(f);
      p = step(p, { x: Math.sin(f.face), z: Math.cos(f.face) }, dt, m.lunge / m.windup, w.limit, w.blocks, C.radius);
    }
    if (f.pushLeft > 0) p = step(p, { x: f.pushX, z: f.pushZ }, dt, Math.hypot(f.pushX, f.pushZ), w.limit, w.blocks, C.radius);
    if (dt > 0) [f.vx, f.vz] = [(p.x - f.x) / dt, (p.z - f.z) / dt]; // 보이는 움직임(조준할 때 앞질러 겨눈다)
    [f.x, f.z] = [p.x, p.z];
    if (f.y > 0 || f.vy > 0) {
      f.vy -= C.jump.gravity * dt;
      f.y = Math.max(0, f.y + f.vy * dt);
      if (f.y === 0) f.vy = 0;
    }
    const free = f.cool <= 0 && !rolling && f.stun <= 0 && f.guardLock <= 0 && f.dazed <= 0;
    if (bow) {
      // 활: 누르고 있으면 당기고, 놓으면 쏜다. 오래 당길수록 빠르고 아프다
      const b = C.weapons.bow;
      if (i.attack && (f.draw > 0 || free) && !rolling && f.dazed <= 0) f.draw += dt;
      else if (f.draw > 0) {
        const k = drawn(f), v = arrowSpeed(k), [s, c] = [Math.sin(f.face), Math.cos(f.face)];
        if (f.draw >= b.min && f.dazed <= 0) {
          w.arrows.push({ x: f.x + s * 0.4, y: f.y + b.chest, z: f.z + c * 0.4, vx: s * Math.cos(f.aim) * v, vy: Math.sin(f.aim) * v, vz: c * Math.cos(f.aim) * v, owner: f.id, life: b.life, stuck: 0, power: b.power[0] + (b.power[1] - b.power[0]) * k });
          f.cool = b.cooldown;
          out.push({ type: 'shoot', who: f.id });
        }
        f.draw = 0;
      }
    } else if (i.attack && free && f.swing < 0) {
      // 검·맨손: 이어 치면 1 → 2 → 3번째(느리지만 세고 멀리 밀어낸다)
      const m = stepOf(f);
      f.cool = m.cooldown;
      f.swing = m.windup;
      f.swings++;
      out.push({ type: 'swing', who: f.id, step: f.chain });
    }
    if (f.swing >= 0 && (f.swing -= dt) < 0) cuts.push(f);
  }
  // 베기 판정은 모두 움직인 뒤 한꺼번에 한다(같은 순간에 벤 둘은 서로 맞는다)
  for (const f of cuts) {
    const m = C.weapons[f.weapon as 'sword'], s = stepOf(f), crit = f.crit > 0;
    let met = false, stopped = false;
    for (const t of w.fighters) {
      if (t === f || !t.alive) continue;
      const [dx, dz] = [t.x - f.x, t.z - f.z], d = Math.hypot(dx, dz) || 1;
      if (d > m.range + C.radius || Math.abs(t.y - f.y) > 1.2) continue;
      if (Math.abs(angleTo(f.face, Math.atan2(dx, dz))) > m.arc / 2 || !seeThrough(f, t, w.blocks)) continue;
      const r = meets(t, dx / d, dz / d, out);
      if (r === 'dodge') continue;
      met = true;
      if (r === 'parry') {
        stopped = true;
        parried(t, f, out);
      } else blows.push({ from: f, to: t, power: s.power, head: false, heavy: f.chain === m.chain.length - 1, stun: s.stun, push: s.push, crit, dx: dx / d, dz: dz / d });
    }
    if (met && crit) f.crit = 0;
    if (!met) f.cool += m.whiff; // 헛치면 빈틈이 길어지고 처음부터 다시 친다
    f.chain = met && !stopped ? (f.chain + 1) % m.chain.length : 0;
    f.chainLeft = f.cool + m.chainWait;
    if (stopped) [f.dazed, f.cool] = [C.guard.daze, C.guard.daze];
  }
  for (const b of blows) strike(w, b, out);
  // 서로 겹치지 않게 살짝 밀어낸다
  const alive = w.fighters.filter((f) => f.alive);
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
    const [a, b] = [alive[i], alive[j]], d = Math.hypot(b.x - a.x, b.z - a.z), gap = C.radius * 2 - d;
    if (gap <= 0) continue;
    const [ux, uz] = d > 1e-4 ? [(b.x - a.x) / d, (b.z - a.z) / d] : [1, 0];
    [a.x, a.z, b.x, b.z] = [a.x - (ux * gap) / 2, a.z - (uz * gap) / 2, b.x + (ux * gap) / 2, b.z + (uz * gap) / 2];
  }
  // 화살: 조금씩 나눠 움직여 얇은 벽이나 사람을 뚫고 지나가지 않게 한다
  const b = C.weapons.bow;
  for (const a of w.arrows) {
    if (a.stuck) { a.life -= dt; continue; }
    a.life -= dt;
    const n = Math.max(1, Math.ceil((Math.hypot(a.vx, a.vy, a.vz) * dt) / 0.25));
    for (let k = 0; k < n && !a.stuck && a.life > 0; k++) {
      const h = dt / n;
      a.vy -= b.gravity * h;
      a.x += a.vx * h; a.y += a.vy * h; a.z += a.vz * h;
      const blocked = a.y <= 0 || Math.abs(a.x) > w.limit + 6 || Math.abs(a.z) > w.limit + 6
        || (a.y < C.wallHeight && inside(a, w.blocks));
      if (blocked) {
        a.stuck = 1;
        a.life = 3;
        out.push({ type: 'thud', x: a.x, y: a.y, z: a.z });
        break;
      }
      const t = w.fighters.find((t) => t.alive && t.id !== a.owner && t.id !== a.passed && Math.hypot(t.x - a.x, t.z - a.z) < C.radius + 0.12 && a.y > t.y && a.y < t.y + C.height);
      const from = t && w.fighters.find((f) => f.id === a.owner);
      if (!t || !from) continue;
      const v = Math.hypot(a.vx, a.vz) || 1, r = meets(t, a.vx / v, a.vz / v, out);
      if (r === 'dodge') a.passed = t.id; // 구르는 몸을 스쳐 지나간다
      else if (r === 'parry') {
        // 쳐낸 화살은 쏜 사람에게 되돌아간다
        parried(t, from, out);
        const [dx, dz] = [from.x - a.x, from.z - a.z], d = Math.hypot(dx, dz) || 1, s = Math.hypot(a.vx, a.vy, a.vz), up = aimAt(d, from.y + C.chest - a.y, s);
        Object.assign(a, { owner: t.id, passed: t.id, vx: (dx / d) * Math.cos(up) * s, vz: (dz / d) * Math.cos(up) * s, vy: Math.sin(up) * s, life: b.life });
      } else {
        strike(w, { from, to: t, power: a.power, head: a.y > t.y + C.head.from, heavy: false, stun: b.stun, push: 0, crit: from.crit > 0, dx: a.vx / v, dz: a.vz / v }, out);
        from.crit = 0;
        a.life = 0;
      }
    }
  }
  w.arrows = w.arrows.filter((a) => a.life > 0);
  // 야자열매: 밟으면 체력이 차고, 잠시 뒤 다시 생긴다
  for (const k of w.packs ?? []) {
    if (w.time < k.at) continue;
    const f = w.fighters.find((f) => f.alive && f.hp < items.hp && Math.hypot(f.x - k.x, f.z - k.z) < C.packs.range);
    if (!f) continue;
    k.at = w.time + C.packs.seconds;
    heal(f, C.packs.heal, true, out);
  }
  return out;
}

// 활 조준: 거리와 높이 차로 위로 들 각도를 계산한다(봇과 조준 보조가 쓴다)
// 움직이는 상대는 화살이 닿을 때쯤 있을 자리를 겨눈다
export const lead = (f: { x: number; z: number }, t: Fighter, speed = arrowSpeed(1), part = 1) => {
  const k = (Math.hypot(t.x - f.x, t.z - f.z) / speed) * part;
  return { x: t.x + t.vx * k, z: t.z + t.vz * k };
};
export const aimAt = (dx: number, dy: number, speed = arrowSpeed(1)) => {
  const b = C.weapons.bow, t = dx / speed;
  return Math.atan2(dy + 0.5 * b.gravity * t * t, dx);
};
