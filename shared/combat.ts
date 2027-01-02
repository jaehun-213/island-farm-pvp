import C from '../data/combat.json';
import W from '../data/weapons.json';
import { bodyOf, damage, gunOf, type Arm, type Body, type Gun, type GunKind } from './items';
import { seeThrough, step } from './move';
import type { Block } from './place';

// 전투 한 판의 상태와 규칙. 사람도 봇도 같은 입력(Input)으로 움직이고, 맞았는지는 여기서만 판정한다(나중에 서버가 그대로 쓴다)
export { gunOf, type Gun, type GunKind };
// face·aim: 눈에서 쏘는 쪽(좌우·위아래). slot: 바꿔 들 무기(0 주무기, 1 보조무기)
export type Input = { mx: number; mz: number; face: number; aim: number; attack: boolean; zoom: boolean; reload: boolean; slot: number; roll: boolean; jump: boolean; pace: number }; // pace: 섬과 로비에서 걷기(data/scene.json walk)와 달리기(1)
export type Fighter = {
  id: string; name: string; bot: boolean; color: string;
  x: number; z: number; y: number; vy: number; vx: number; vz: number; face: number; aim: number;
  gx: number; gz: number; // 걸음의 속도(1초에 m). 바라는 속도로 빠르게 따라간다
  hp: number; defense: number; armor: number; body: Body; arms: Arm[]; slot: number; ammo: number[];
  cool: number; reload: number; swap: number; bloom: number; ads: number; shots: number; rest: number; // 다시 쏠 때까지, 갈아 끼우는 중, 바꿔 드는 중, 벌어진 탄퍼짐(도), 조준한 정도(0~1), 이어 쏜 수, 마지막으로 쏜 뒤
  swing: number; swings: number; rolling: number; rollX: number; rollZ: number; rollCool: number; shield: number;
  alive: boolean; spawnedAt: number; diedAt: number; input: Input; foe?: string; // foe: 봇이 노리는 상대
};
export type Pack = { x: number; z: number; at: number }; // at: 다시 생기는 시각
export type End = { x: number; y: number; z: number; on: 'wall' | 'body' | 'air' };
export type Event =
  | { type: 'swing' | 'roll' | 'jump' | 'reload' | 'swap'; who: string }
  | { type: 'land'; who: string; speed: number } // speed: 떨어지던 빠르기
  | { type: 'shoot'; who: string; kind: GunKind; nth: number; ends: End[] }
  | { type: 'hit'; from: string; to: string; kind: Arm['kind']; dmg: number; head: boolean; back: boolean; at: End }
  | { type: 'heal'; who: string; hp: number; pack: boolean }
  | { type: 'kill'; from: string; to: string; kind: Arm['kind']; head: boolean };
export type World = { fighters: Fighter[]; blocks: Block[]; limit: number; time: number; peace: boolean; rand: () => number; packs?: Pack[] };

export const idle = (): Input => ({ mx: 0, mz: 0, face: 0, aim: 0, attack: false, zoom: false, reload: false, slot: 0, roll: false, jump: false, pace: 1 });
export const armOf = (f: Fighter) => f.arms[f.slot];
export const magOf = (a: Arm) => a.gun?.mag ?? 0;
const calm = (arms: Arm[]) => ({
  y: 0, vy: 0, gx: 0, gz: 0, cool: 0, reload: 0, swap: 0, bloom: 0, ads: 0, shots: 0, rest: 9, swing: -1, rolling: 0, rollCool: 0, shield: 0, slot: 0, ammo: arms.map(magOf), alive: true, input: idle(),
});
export const newFighter = (id: string, name: string, gear: { arms: Arm[]; defense: number; armor?: number; body?: Body }, at: { x: number; z: number }, time: number, bot = false, color = '#f0614c', body = gear.body ?? bodyOf()): Fighter => ({
  id, name, bot, color, x: at.x, z: at.z, vx: 0, vz: 0, face: Math.atan2(-at.x, -at.z), aim: 0,
  hp: body.hp, body, defense: gear.defense, armor: gear.armor ?? 0, arms: gear.arms,
  rollX: 0, rollZ: 0, swings: 0, spawnedAt: time, diedAt: 0, ...calm(gear.arms),
});
export const revive = (f: Fighter, at: { x: number; z: number }, time: number) => Object.assign(f, calm(f.arms), { x: at.x, z: at.z, hp: f.body.hp, spawnedAt: time, shield: f.bot ? 0 : C.shield });

const rad = Math.PI / 180;
const angleTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
// 멀수록 약해지는 정도: 가까이는 그대로, 먼 거리부터는 바닥값
export const falloff = (g: Gun, d: number) => 1 - (1 - g.range[2]) * Math.max(0, Math.min(1, (d - g.range[0]) / (g.range[1] - g.range[0])));
// 지금 쏘면 벌어지는 각도(도). 조준하면 좁고, 움직이거나 뛰거나 이어 쏘면 넓다
export const spreadOf = (f: Fighter) => {
  const g = armOf(f).gun;
  if (!g) return 0;
  const run = Math.min(1, Math.hypot(f.vx, f.vz) / C.move) + (f.y > 0 ? 1.5 : 0);
  return g.spread.hip + (g.spread.ads - g.spread.hip) * f.ads + g.spread.move * f.body.sway * run * (1 - 0.6 * f.ads) + f.bloom * (1 - 0.45 * f.ads);
};
// 이어 쏠 때 총구가 튀는 모양(도, 위·옆). 늘 같아서 손에 익히면 눌러 잡을 수 있다
export const kickOf = (g: Gun, nth: number): [number, number] => {
  const [up, side] = g.kick;
  return [up * (nth < 8 ? 1 : 0.45), side * Math.sin(nth * 0.85) * Math.min(1, nth / 4)];
};

export type Ray = { x: number; y: number; z: number; dx: number; dy: number; dz: number };
export const eyeOf = (f: Fighter) => ({ x: f.x, y: f.y + (f.rolling > 0 ? C.roll.top * 0.8 : C.eye), z: f.z });
const rayOf = (f: Fighter, yaw: number, pitch: number): Ray => ({ ...eyeOf(f), dx: Math.sin(yaw) * Math.cos(pitch), dy: Math.sin(pitch), dz: Math.cos(yaw) * Math.cos(pitch) });
// 선이 몸(원기둥)과 머리(공)에 닿는 거리. 안 닿으면 Infinity
const toBody = (r: Ray, f: Fighter): { d: number; head: boolean } => {
  const low = f.rolling > 0, [ox, oz] = [r.x - f.x, r.z - f.z];
  let head = Infinity, body = Infinity;
  if (!low) {
    const oy = r.y - f.y - C.head.y, b = ox * r.dx + oy * r.dy + oz * r.dz, c = ox * ox + oy * oy + oz * oz - C.head.radius ** 2, q = b * b - c;
    if (q >= 0 && -b - Math.sqrt(q) > 0) head = -b - Math.sqrt(q);
  }
  const top = f.y + (low ? C.roll.top : C.body.top), a = r.dx * r.dx + r.dz * r.dz, b = ox * r.dx + oz * r.dz, c = ox * ox + oz * oz - C.body.radius ** 2, q = b * b - a * c;
  if (a > 1e-9 && q >= 0) {
    const t = (-b - Math.sqrt(q)) / a, y = r.y + r.dy * t;
    if (t > 0 && y > f.y && y < top) body = t;
    else if (r.dy < 0 && y >= top) { // 어깨 위로 들어온 총알
      const k = (top - r.y) / r.dy;
      if (k > 0 && Math.hypot(ox + r.dx * k, oz + r.dz * k) < C.body.radius) body = k;
    }
  }
  return head <= body ? { d: head, head: true } : { d: body, head: false };
};
// 선이 벽·기둥·바위·땅에 닿는 거리. 장면마다 수백 번 부르므로 배열을 만들지 않는다
export const toWall = (r: Ray, blocks: Block[], most: number) => {
  let best = r.dy < 0 ? Math.min(most, -r.y / r.dy) : most;
  for (const k of blocks) {
    let t = Infinity, end = -Infinity; // 들어가는 곳, 나오는 곳
    if (k.r !== undefined) {
      const ox = r.x - k.x, oz = r.z - k.z, a = r.dx * r.dx + r.dz * r.dz, b = ox * r.dx + oz * r.dz, c = ox * ox + oz * oz - k.r * k.r, q = b * b - a * c;
      if (a > 1e-9 && q >= 0) (t = (-b - Math.sqrt(q)) / a), (end = (-b + Math.sqrt(q)) / a);
      if (k.h && t < best) { // 바위는 위로 갈수록 어깨가 둥글다. 둥근 몸에 닿을 때까지 조금씩 나아간다
        end = Math.min(best, end);
        while (t < end && (Math.hypot(ox + r.dx * t, oz + r.dz * t) / (k.r * C.rock.wide)) ** C.rock.round + (Math.max(0, r.y + r.dy * t) / k.h) ** C.rock.round > 1) t += 0.05;
        if (t >= end) continue;
      }
    } else {
      const dx = r.dx || 1e-9, dz = r.dz || 1e-9, x0 = (k.x - k.w! - r.x) / dx, x1 = (k.x + k.w! - r.x) / dx, z0 = (k.z - k.d! - r.z) / dz, z1 = (k.z + k.d! - r.z) / dz;
      const t0 = Math.max(Math.min(x0, x1), Math.min(z0, z1)), t1 = Math.min(Math.max(x0, x1), Math.max(z0, z1));
      if (t0 <= t1) (t = t0), (end = t1);
    }
    if (!k.h && r.y + r.dy * t >= C.wallHeight) t = r.dy < 0 ? (C.wallHeight - r.y) / r.dy : Infinity; // 벽보다 높이서 내려오는 총알은 윗면에 닿는다
    if (t > 0 && t < best && (k.h || t <= end)) best = t;
  }
  return best;
};
// 눈에서 그 점이 보이는지. 낮은 바위 너머는 보인다
export const openTo = (w: World, f: Fighter, p: { x: number; y: number; z: number }) => {
  const e = eyeOf(f), [dx, dy, dz] = [p.x - e.x, p.y - e.y, p.z - e.z], d = Math.hypot(dx, dy, dz) || 1;
  return toWall({ ...e, dx: dx / d, dy: dy / d, dz: dz / d }, w.blocks, d) >= d - 1e-6;
};
export const sees = (w: World, f: Fighter, t: Fighter) => openTo(w, f, headAt(t)) || openTo(w, f, chestAt(t));
// 총알 하나: 가장 먼저 닿는 것. 쏜 사람은 뺀다
export const trace = (w: World, from: Fighter, r: Ray, most = 90) => {
  let d = toWall(r, w.blocks, most), to: Fighter | null = null, head = false;
  for (const t of w.fighters) {
    if (t === from || !t.alive) continue;
    const h = toBody(r, t);
    if (h.d < d) [d, to, head] = [h.d, t, h.head];
  }
  return { d, to, head };
};

const heal = (f: Fighter, hp: number, pack: boolean, out: Event[]) => {
  const got = Math.min(hp, f.body.hp - f.hp);
  if (got <= 0) return;
  f.hp += got;
  out.push({ type: 'heal', who: f.id, hp: got, pack });
};
type Blow = { from: Fighter; to: Fighter; kind: Arm['kind']; amount: number; boost: number; head: boolean; back: boolean; at: End };
const strike = (w: World, { from, to, kind, amount, boost, head, back, at }: Blow, out: Event[]) => {
  if (!to.alive || to.shield > 0) return;
  // 인챈트 몫은 반올림한 뒤에 곱해 소수로 남긴다. 함께 반올림하면 4%가 사라지거나 9%로 부푼다
  const dmg = Math.max(1, Math.round(amount)) * boost;
  to.hp = Math.max(0, to.hp - dmg);
  out.push({ type: 'hit', from: from.id, to: to.id, kind, dmg: Math.round(dmg), head, back, at });
  if (to.hp > 0) return;
  to.alive = false;
  to.diedAt = w.time;
  out.push({ type: 'kill', from: from.id, to: to.id, kind, head });
  if (from.alive) heal(from, from.body.kill, false, out);
};

// 걸음의 속도는 한 번에 바뀌지 않는다. 0.1초쯤에 붙고 줄어들며, 장면이 길든 짧든 간 거리가 같게 정확히 더한다
const drive = (f: Fighter, tx: number, tz: number, dt: number) => {
  const [ax, az] = [f.gx, f.gz], [dx, dz] = [tx - ax, tz - az];
  const need = Math.hypot(dx, dz) / (Math.hypot(tx, tz) < Math.hypot(ax, az) ? C.brake : C.push), t = Math.min(dt, need), k = need > 0 ? t / need : 1;
  [f.gx, f.gz] = [ax + dx * k, az + dz * k];
  return { x: ((ax + f.gx) / 2) * t + tx * (dt - t), z: ((az + f.gz) / 2) * t + tz * (dt - t) };
};
// 구르기: 처음에 빠르게 튀어 나가 걷는 빠르기로 끝난다. u(0~1)까지 간 거리의 몫
const tumble = (u: number) => u + C.roll.burst * u * (1 - u);

export function stepWorld(w: World, dt: number) {
  const out: Event[] = [], blows: Blow[] = [];
  w.time += dt;
  for (const f of w.fighters) {
    if (!f.alive) continue;
    for (const k of ['rollCool', 'shield'] as const) f[k] = Math.max(0, f[k] - dt);
    const i = f.input, attack = i.attack && !w.peace;
    [f.face, f.aim] = [i.face, i.aim];
    if (attack) f.shield = 0; // 먼저 공격하면 보호가 풀린다
    // 바꿔 들기: 갈아 끼우던 것은 멈춘다
    if (i.slot !== f.slot && f.arms[i.slot]) {
      Object.assign(f, { slot: i.slot, swap: f.arms[i.slot].swap, reload: 0, ads: 0, bloom: 0, shots: 0, swing: -1, cool: 0 });
      out.push({ type: 'swap', who: f.id });
    }
    if (i.roll && f.rollCool <= 0 && f.rolling <= 0) {
      const len = Math.hypot(i.mx, i.mz);
      [f.rollX, f.rollZ] = len > 0.1 ? [i.mx / len, i.mz / len] : [Math.sin(f.face), Math.cos(f.face)];
      Object.assign(f, { rolling: C.roll.seconds, rollCool: f.body.roll, swing: -1, ads: 0 });
      out.push({ type: 'roll', who: f.id });
    }
    if (i.jump && f.y === 0 && f.rolling <= 0) {
      f.vy = C.jump.speed;
      out.push({ type: 'jump', who: f.id });
    }
    const rolling = f.rolling > 0, rolled = 1 - f.rolling / C.roll.seconds, arm = armOf(f), g = arm.gun;
    f.rolling = Math.max(0, f.rolling - dt);
    const zooming = !!g && i.zoom && !rolling && f.reload <= 0 && f.swap <= 0 && !w.peace;
    f.ads = Math.max(0, Math.min(1, f.ads + ((zooming ? 1 : -1) * dt) / arm.ads));
    const slow = Math.min(f.swing >= 0 ? C.slow.swing : 1, 1 - (1 - C.slow.ads) * f.body.heavy * f.ads);
    const back = Math.max(0, -(i.mx * Math.sin(f.face) + i.mz * Math.cos(f.face)) / (Math.hypot(i.mx, i.mz) || 1));
    const run = w.peace ? f.body.stride * i.pace : arm.run;
    const pace = C.move * run * slow * (1 - (1 - C.slow.back) * back * +!w.peace) / Math.max(1, Math.hypot(i.mx, i.mz));
    if (rolling) {
      const end = (C.roll.distance / C.roll.seconds) * (1 - C.roll.burst);
      [f.gx, f.gz] = [f.rollX * end, f.rollZ * end];
    }
    const far = rolling ? C.roll.distance * (tumble(1 - f.rolling / C.roll.seconds) - tumble(rolled)) : 0;
    const go = rolling ? { x: f.rollX * far, z: f.rollZ * far } : drive(f, i.mx * pace, i.mz * pace, dt);
    let p = step(f, go, 1, Math.hypot(go.x, go.z), w.limit, w.blocks, C.radius);
    // 칼을 휘두르며 앞으로 내딛는다(상대 코앞에서는 멈춘다)
    if (f.swing >= 0 && !w.fighters.some((t) => t !== f && t.alive && Math.hypot(t.x - p.x, t.z - p.z) < C.lungeStop))
      p = step(p, { x: Math.sin(f.face), z: Math.cos(f.face) }, dt, W.knife.lunge / W.knife.windup, w.limit, w.blocks, C.radius);
    if (dt > 0) [f.vx, f.vz] = [(p.x - f.x) / dt, (p.z - f.z) / dt];
    [f.x, f.z] = [p.x, p.z];
    if (f.y > 0 || f.vy > 0) {
      f.y = Math.max(0, f.y + f.vy * dt - (C.jump.gravity * dt * dt) / 2); // 장면이 길든 짧든 같은 높이로 뛴다
      f.vy -= C.jump.gravity * dt;
      if (f.y === 0) out.push({ type: 'land', who: f.id, speed: -f.vy }), (f.vy = 0);
    }
    f.swap = Math.max(0, f.swap - dt);
    f.cool -= dt;
    f.rest += dt;
    if (g) {
      f.bloom = Math.max(0, f.bloom - g.spread.calm * dt * (f.rest < 1.5 / g.rate ? 0.25 : 1));
      if (f.rest > C.pattern) f.shots = 0;
      if (f.reload > 0 && (f.reload -= dt) <= 0) [f.reload, f.ammo[f.slot]] = [0, g.mag];
      const canLoad = f.reload <= 0 && f.ammo[f.slot] < g.mag && f.swap <= 0 && !w.peace;
      if (canLoad && (i.reload || (f.ammo[f.slot] === 0 && f.cool <= 0))) {
        f.reload = g.reload;
        out.push({ type: 'reload', who: f.id });
      }
      const firing = attack && !rolling && f.swap <= 0 && f.reload <= 0;
      // 정해진 박자로 쏜다: 화면이 느려도 초당 발수는 같고, 쉬는 동안의 시간은 모아 두지 않는다
      while (firing && f.cool <= 0 && f.ammo[f.slot] > 0) {
        const wide = spreadOf(f) * rad, ends: End[] = [], sum = new Map<Fighter, Blow>();
        for (let k = 0; k < (g.pellets ?? 1); k++) {
          const r = wide * Math.sqrt(w.rand()), a = w.rand() * Math.PI * 2;
          const ray = rayOf(f, f.face + (r * Math.cos(a)) / Math.max(0.2, Math.cos(f.aim)), f.aim + r * Math.sin(a)), h = trace(w, f, ray);
          const at: End = { x: ray.x + ray.dx * h.d, y: ray.y + ray.dy * h.d, z: ray.z + ray.dz * h.d, on: h.to ? 'body' : h.d < 90 ? 'wall' : 'air' };
          ends.push(at);
          if (!h.to) continue;
          const b = sum.get(h.to) ?? { from: f, to: h.to, kind: arm.kind, amount: 0, boost: arm.boost * h.to.body.guard, head: false, back: false, at };
          b.amount += damage(g.damage * falloff(g, h.d) * (h.head ? g.head * h.to.body.head : 1), arm.attack, h.to.defense);
          b.head ||= h.head;
          sum.set(h.to, b);
        }
        blows.push(...sum.values());
        out.push({ type: 'shoot', who: f.id, kind: arm.kind as GunKind, nth: f.shots++, ends });
        f.ammo[f.slot]--;
        f.bloom = Math.min(g.spread.max, f.bloom + g.spread.shot);
        f.cool += 1 / g.rate;
        f.rest = 0;
      }
    } else {
      if (attack && f.cool <= 0 && f.swing < 0 && !rolling && f.swap <= 0) {
        [f.cool, f.swing] = [arm.cooldown, W.knife.windup];
        f.swings++;
        out.push({ type: 'swing', who: f.id });
      }
      if (f.swing >= 0 && (f.swing -= dt) < 0) for (const t of w.fighters) {
        if (t === f || !t.alive) continue;
        const [dx, dz] = [t.x - f.x, t.z - f.z], d = Math.hypot(dx, dz) || 1;
        if (d > arm.reach + C.radius || Math.abs(t.y - f.y) > 1.2) continue;
        if (Math.abs(angleTo(f.face, Math.atan2(dx, dz))) > W.knife.arc / 2 || !seeThrough(f, t, w.blocks)) continue;
        const behind = Math.abs(angleTo(t.face, Math.atan2(dx, dz))) < 1.05; // 등 뒤에서 찌르면 훨씬 아프다
        blows.push({ from: f, to: t, kind: arm.kind, amount: damage(W.knife.damage * (behind ? W.knife.back : 1), arm.attack, t.defense), boost: arm.boost * t.body.guard * (behind ? 1 : t.body.blade), head: false, back: behind, at: { x: t.x - (dx / d) * 0.3, y: t.y + 1.1, z: t.z - (dz / d) * 0.3, on: 'body' } });
      }
    }
    f.cool = Math.max(0, f.cool);
  }
  // 맞은 것은 모두 움직인 뒤 한꺼번에 셈한다(같은 순간에 쏜 둘은 서로 맞는다)
  for (const b of blows) strike(w, b, out);
  // 서로 겹치지 않게 살짝 밀어낸다
  const alive = w.fighters.filter((f) => f.alive);
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
    const [a, b] = [alive[i], alive[j]], d = Math.hypot(b.x - a.x, b.z - a.z), gap = C.radius * 2 - d;
    if (gap <= 0) continue;
    const [ux, uz] = d > 1e-4 ? [(b.x - a.x) / d, (b.z - a.z) / d] : [1, 0];
    [a.x, a.z, b.x, b.z] = [a.x - (ux * gap) / 2, a.z - (uz * gap) / 2, b.x + (ux * gap) / 2, b.z + (uz * gap) / 2];
  }
  // 구급상자: 밟으면 체력이 차고, 잠시 뒤 다시 생긴다
  for (const k of w.packs ?? []) {
    if (w.time < k.at) continue;
    const f = w.fighters.find((f) => f.alive && f.hp < f.body.hp && Math.hypot(f.x - k.x, f.z - k.z) < C.packs.range);
    if (!f) continue;
    k.at = w.time + C.packs.seconds;
    heal(f, f.body.pack, true, out);
  }
  return out;
}

// 눈에서 그 점을 겨누는 각도(좌우, 위아래)
export const aimTo = (f: Fighter, p: { x: number; y: number; z: number }): [number, number] => {
  const e = eyeOf(f), [dx, dz] = [p.x - e.x, p.z - e.z];
  return [Math.atan2(dx, dz), Math.atan2(p.y - e.y, Math.hypot(dx, dz))];
};
export const headAt = (f: Fighter) => ({ x: f.x, y: f.y + (f.rolling > 0 ? C.roll.top * 0.6 : C.head.y), z: f.z });
export const chestAt = (f: Fighter) => ({ x: f.x, y: f.y + (f.rolling > 0 ? C.roll.top * 0.5 : C.body.top * 0.78), z: f.z });
// 낮은 바위 너머로 보이는 어깨
export const neckAt = (f: Fighter) => ({ x: f.x, y: f.y + (f.rolling > 0 ? C.roll.top : C.body.top) * 0.95, z: f.z });
