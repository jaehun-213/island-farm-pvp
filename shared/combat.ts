import C from '../data/combat.json';
import items from '../data/items.json';
import { damage } from './items';
import { inside, seeThrough, step } from './move';
import type { Block } from './place';

// 전투 한 판의 상태와 규칙. 사람도 봇도 같은 입력(Input)으로 움직이고, 맞았는지는 여기서만 판정한다(나중에 서버가 그대로 쓴다)
export type Weapon = 'none' | 'sword' | 'bow';
export type Input = { mx: number; mz: number; face: number; aim: number; attack: boolean; roll: boolean; jump: boolean };
export type Fighter = {
  id: string; name: string; bot: boolean; color: string;
  x: number; z: number; y: number; vy: number; vx: number; vz: number; face: number; aim: number;
  hp: number; attack: number; defense: number; weapon: Weapon; armor: number; tier: number;
  cool: number; swing: number; rolling: number; rollX: number; rollZ: number; rollCool: number;
  alive: boolean; spawnedAt: number; diedAt: number; input: Input;
};
export type Arrow = { x: number; y: number; z: number; vx: number; vy: number; vz: number; owner: string; life: number; stuck: number };
export type Event =
  | { type: 'swing' | 'shoot' | 'roll' | 'jump'; who: string }
  | { type: 'hit'; from: string; to: string; dmg: number }
  | { type: 'kill'; from: string; to: string }
  | { type: 'thud'; x: number; y: number; z: number };
export type World = { fighters: Fighter[]; arrows: Arrow[]; blocks: Block[]; limit: number; time: number; peace: boolean; rand: () => number };

export const idle = (): Input => ({ mx: 0, mz: 0, face: 0, aim: 0, attack: false, roll: false, jump: false });
export const newFighter = (id: string, name: string, gear: { attack: number; defense: number; weapon: Weapon; armor?: number; tier?: number }, at: { x: number; z: number }, time: number, bot = false, color = '#f0614c'): Fighter => ({
  id, name, bot, color, x: at.x, z: at.z, y: 0, vy: 0, vx: 0, vz: 0, face: Math.atan2(-at.x, -at.z), aim: 0,
  hp: items.hp, attack: gear.attack, defense: gear.defense, weapon: gear.weapon, armor: gear.armor ?? 0, tier: gear.tier ?? 0,
  cool: 0, swing: -1, rolling: 0, rollX: 0, rollZ: 0, rollCool: 0, alive: true, spawnedAt: time, diedAt: 0, input: idle(),
});
export const revive = (f: Fighter, at: { x: number; z: number }, time: number) =>
  Object.assign(f, { x: at.x, z: at.z, y: 0, vy: 0, hp: items.hp, alive: true, spawnedAt: time, cool: 0, swing: -1, rolling: 0, input: idle() });

const safe = (f: Fighter) => f.rolling > C.roll.seconds - C.roll.safe; // 구르기 시작 직후는 맞지 않는다
const angleTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

const hurt = (w: World, from: Fighter, to: Fighter, out: Event[]) => {
  if (!to.alive || safe(to)) return;
  const dmg = w.peace ? 0 : damage(from.attack, to.defense, w.rand());
  to.hp = Math.max(0, to.hp - dmg);
  out.push({ type: 'hit', from: from.id, to: to.id, dmg });
  if (to.hp > 0) return;
  to.alive = false;
  to.diedAt = w.time;
  out.push({ type: 'kill', from: from.id, to: to.id });
};

export function stepWorld(w: World, dt: number) {
  const out: Event[] = [];
  w.time += dt;
  for (const f of w.fighters) {
    if (!f.alive) continue;
    const i = f.input;
    f.cool -= dt;
    f.rollCool -= dt;
    f.face = i.face;
    f.aim = i.aim;
    // 구르기: 움직이던 쪽(없으면 보는 쪽)으로 짧게 미끄러진다
    if (i.roll && f.rollCool <= 0 && f.rolling <= 0 && f.swing < 0) {
      const len = Math.hypot(i.mx, i.mz);
      [f.rollX, f.rollZ] = len > 0.1 ? [i.mx / len, i.mz / len] : [Math.sin(f.face), Math.cos(f.face)];
      f.rolling = C.roll.seconds;
      f.rollCool = C.roll.cooldown;
      out.push({ type: 'roll', who: f.id });
    }
    if (i.jump && f.y === 0 && f.rolling <= 0) {
      f.vy = C.jump.speed;
      out.push({ type: 'jump', who: f.id });
    }
    const rolling = f.rolling > 0;
    f.rolling = Math.max(0, f.rolling - dt);
    const p = rolling
      ? step(f, { x: f.rollX, z: f.rollZ }, dt, C.roll.distance / C.roll.seconds, w.limit, w.blocks, C.radius)
      : step(f, { x: i.mx, z: i.mz }, dt, C.move * Math.min(1, Math.hypot(i.mx, i.mz)), w.limit, w.blocks, C.radius);
    [f.vx, f.vz] = [(p.x - f.x) / dt, (p.z - f.z) / dt]; // 보이는 움직임(조준할 때 앞질러 겨눈다)
    [f.x, f.z] = [p.x, p.z];
    if (f.y > 0 || f.vy > 0) {
      f.vy -= C.jump.gravity * dt;
      f.y = Math.max(0, f.y + f.vy * dt);
      if (f.y === 0) f.vy = 0;
    }
    // 공격: 휘두르기(검·맨손)는 잠깐 뒤에 판정, 활은 잠깐 당긴 뒤 화살이 날아간다
    const wp = C.weapons[f.weapon];
    if (i.attack && f.cool <= 0 && !rolling && f.swing < 0) {
      f.cool = wp.cooldown;
      f.swing = wp.windup;
      out.push({ type: f.weapon === 'bow' ? 'shoot' : 'swing', who: f.id });
    }
    if (f.swing >= 0 && (f.swing -= dt) < 0) {
      if (f.weapon === 'bow') {
        const b = C.weapons.bow, [s, c] = [Math.sin(f.face), Math.cos(f.face)];
        w.arrows.push({ x: f.x + s * 0.4, y: f.y + b.chest, z: f.z + c * 0.4, vx: s * Math.cos(f.aim) * b.speed, vy: Math.sin(f.aim) * b.speed, vz: c * Math.cos(f.aim) * b.speed, owner: f.id, life: b.life, stuck: 0 });
      } else {
        const m = wp as typeof C.weapons.sword;
        for (const t of w.fighters) {
          if (t === f || !t.alive) continue;
          const d = Math.hypot(t.x - f.x, t.z - f.z);
          if (d > m.range + C.radius || Math.abs(t.y - f.y) > 1.2) continue;
          if (Math.abs(angleTo(f.face, Math.atan2(t.x - f.x, t.z - f.z))) > m.arc / 2) continue;
          if (seeThrough(f, t, w.blocks)) hurt(w, f, t, out);
        }
      }
    }
  }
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
      const t = w.fighters.find((t) => t.alive && t.id !== a.owner && Math.hypot(t.x - a.x, t.z - a.z) < C.radius + 0.12 && a.y > t.y && a.y < t.y + C.height);
      if (t) {
        const from = w.fighters.find((f) => f.id === a.owner);
        if (from) hurt(w, from, t, out);
        a.life = 0;
      }
    }
  }
  w.arrows = w.arrows.filter((a) => a.life > 0);
  return out;
}

// 활 조준: 거리와 높이 차로 위로 들 각도를 계산한다(봇과 조준 보조가 쓴다)
// 움직이는 상대는 화살이 닿을 때쯤 있을 자리를 겨눈다
export const lead = (f: { x: number; z: number }, t: Fighter) => {
  const k = Math.hypot(t.x - f.x, t.z - f.z) / C.weapons.bow.speed;
  return { x: t.x + t.vx * k, z: t.z + t.vz * k };
};
export const aimAt = (dx: number, dy: number) => {
  const b = C.weapons.bow, t = dx / b.speed;
  return Math.atan2(dy + 0.5 * b.gravity * t * t, dx);
};
