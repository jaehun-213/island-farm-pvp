import * as THREE from 'three';
import { expect, test } from 'vitest';
import combat from '../../data/combat.json';
import scene from '../../data/scene.json';
import weapons from '../../data/weapons.json';
import { createLegs } from '../../client/src/look/gait';

// 발바닥의 발끝과 뒤꿈치가 땅에서 어디 있는지 1초 60장면으로 따라간다
const walk = (speed: number, tall: number, dir = 0, turn = 0) => {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body); body.scale.x = -1;
  const legs = createLegs(body, tall, () => {}, () => []), dt = 1 / 60;
  const joint = (o: THREE.Object3D) => o.children.find((c) => c.position.y < -0.1)!;
  const soles = () => body.children.map((hip) => [0.11, -0.08].map((z) => ({ z, at: joint(joint(hip)).localToWorld(new THREE.Vector3(0, -0.085 * tall, z)) })).reduce((a, b) => (b.at.y < a.at.y ? b : a)));
  let [slip, low, air, both] = [0, 9, 0, 0], old: ReturnType<typeof soles> | null = null;
  for (let i = 0; i < 240; i++) {
    root.rotation.y += turn * dt;
    root.position.x += Math.sin(root.rotation.y + dir) * speed * dt; root.position.z += Math.cos(root.rotation.y + dir) * speed * dt;
    body.position.y = legs.step(root, dt, speed > 0, 0, false, 0, 0);
    root.updateMatrixWorld(true);
    const now = soles();
    low = Math.min(low, ...now.map((s) => s.at.y));
    if (i > 30) {
      const down = now.filter((s) => s.at.y < 0.004).length;
      air += +(down === 0); both += +(down === 2);
      now.forEach((s, k) => { if (old && s.z === old[k].z && s.at.y < 0.004 && old[k].at.y < 0.004) slip = Math.max(slip, s.at.distanceTo(old[k].at)); });
    }
    old = now;
  }
  return { slip, low, air, both };
};
const run = scene.player.speed * combat.stroll, slow = run * scene.player.walk;

test('땅을 디딘 발은 밀리지 않는다: 걷기, 달리기, 결투장의 옆걸음과 뒷걸음, 돌면서 걷기', () => {
  for (const [v, tall, dir, turn] of [[slow, 1, 0, 0], [run, 1, 0, 0], [run, 1, 0, 1], [3.9, 1.44, 0, 0], [3 * weapons.knife.run, 1.44, 0, 0], [3.9, 1.44, Math.PI / 2, 0], [2.9, 1.44, Math.PI, 0]]) {
    const r = walk(v, tall, dir, turn);
    expect(r.slip).toBeLessThan((v / 60) * 0.06); // 몸이 한 장면에 가는 거리의 6% 아래(돌면서 걸을 때 발목이 도는 만큼)
    expect(r.low).toBeGreaterThan(-0.01); // 땅속으로 들어가지 않는다
  }
});

test('걷기는 늘 한 발이 땅에 있고, 달리기는 두 발이 다 뜨는 순간이 있다', () => {
  const [w, r] = [walk(slow, 1), walk(run, 1)];
  expect(w.air).toBe(0);
  expect(r.air).toBeGreaterThan(40);
  expect(r.both).toBe(0);
});

// 조이스틱을 갑자기 꺾거나 뒤집는다(사용자 영상, 2027-01-01). 몸은 게임처럼 초당 8의 빠르기로 돌아선다
const zigzag = (speed: number, tall: number, every: number, angle: number, face = true, rest = 0) => {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body); body.scale.x = -1;
  const legs = createLegs(body, tall, () => {}, () => []), dt = 1 / 60;
  const foot = (hip: THREE.Object3D) => hip.children[0].children[0].getWorldPosition(new THREE.Vector3());
  let [low, drop, hop, last, dir] = [0, 0, 0, 0, 0], old: THREE.Vector3[] | null = null;
  for (let i = 0; i < 900; i++) {
    if (i % every === every - 1) dir += angle;
    if (face) root.rotation.y += Math.atan2(Math.sin(dir - root.rotation.y), Math.cos(dir - root.rotation.y)) * Math.min(1, 8 * dt);
    const go = i % every >= rest; // 뒤집는 사이 조이스틱이 가운데를 지나며 잠깐 멈춘다
    if (go) root.position.x += Math.sin(dir) * speed * dt, root.position.z += Math.cos(dir) * speed * dt;
    const high = body.position.y = legs.step(root, dt, go, 0, false, 0, 0);
    root.updateMatrixWorld(true);
    const now = body.children.map(foot);
    if (i > 30) {
      low = Math.min(low, high); drop = Math.max(drop, Math.abs(high - last));
      now.forEach((p, k) => { if (old) hop = Math.max(hop, p.distanceTo(old[k])); });
    }
    last = high; old = now;
  }
  return { low, drop, hop };
};

test('갑자기 방향을 꺾거나 뒤집어도 몸이 땅으로 꺼지지 않는다', () => {
  for (const [v, tall, face] of [[slow, 1, true], [run, 1, true], [3.9, 1.44, false]] as const) {
    const calm = zigzag(v, tall, 9999, 0);
    for (const angle of [Math.PI, Math.PI * 0.75, Math.PI / 2, Math.PI / 4]) for (const every of [7, 11, 17, 23, 31]) for (const rest of [0, 3]) {
      const r = zigzag(v, tall, every, angle, face, rest);
      expect(r.low).toBeGreaterThan(calm.low - 0.05 * tall); // 전에는 0.35m 더 꺼졌다
      expect(r.drop).toBeLessThan(calm.drop + 0.025 * tall);
      expect(r.hop).toBeLessThan(calm.hop * 2); // 발도 순간이동하지 않는다
    }
  }
});

// 조이스틱은 살짝 밀 수도, 끝까지 밀 수도 있다. 빠르기·방향·초당 장면 수를 아무렇게나 바꿔 가며 2분씩 걷는다.
// 두 발이 함께 몸 뒤에 남아 끌려오면 다리가 사라지고 몸이 땅에 묻혀 보인다(사용자 영상, 2027-01-02: 빠르기 세 가지만 검사해 천천히 걸을 때 나는 것을 놓쳤다)
const wander = (top: number, tall: number, fps: number, face: boolean, seed: number) => {
  const root = new THREE.Group(), body = new THREE.Group(), v = new THREE.Vector3();
  root.add(body); body.scale.x = -1;
  const legs = createLegs(body, tall, () => {}, () => []), L = 0.5 * tall, at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let [dir, push, spin, next, vx, vz, left] = [0, 1, 0, 0, 0, 0, 0], out = { far: 0, left: 0, low: 9, high: 9 };
  for (let t = 0; t < 120;) {
    const dt = (1 / fps) * (0.7 + rnd() * 0.6); t += dt;
    if (t > next) next = t + 0.1 + rnd() * 1.6, dir += (rnd() - 0.5) * 2 * Math.PI, push = rnd() < 0.12 ? 0 : 0.2 + rnd() * 0.8, spin = rnd() < 0.3 ? (rnd() - 0.5) * 8 : 0;
    dir += spin * dt;
    const [x, z] = [Math.sin(dir) * top * push, Math.cos(dir) * top * push], k = Math.min(1, (40 * dt) / (Math.hypot(x - vx, z - vz) || 1));
    vx += (x - vx) * k; vz += (z - vz) * k;
    if (push && face) root.rotation.y += Math.atan2(Math.sin(dir - root.rotation.y), Math.cos(dir - root.rotation.y)) * Math.min(1, scene.player.turnSpeed * dt);
    root.position.x += vx * dt; root.position.z += vz * dt;
    const high = body.position.y = legs.step(root, dt, push > 0, 0, false, 0, 0), speed = Math.hypot(vx, vz);
    root.updateMatrixWorld(true);
    const legsAt = body.children.map((hip) => at(hip.children[0].children[0]).sub(at(hip)));
    left = speed > 0.3 && legsAt.every((p) => (p.x * vx + p.z * vz) / speed < -0.2 * L) ? left + dt : 0; // 두 발이 모두 가는 쪽의 뒤에 있는 시간
    out = { far: Math.max(out.far, ...legsAt.map((p) => Math.hypot(p.x, p.z) / L)), left: Math.max(out.left, left), high: Math.min(out.high, high / tall),
      low: Math.min(out.low, ...body.children.flatMap((hip) => [0.11, -0.08].map((toe) => hip.children[0].children[0].localToWorld(v.set(0, -0.085 * tall, toe)).y))) };
  }
  return out;
};

test('조이스틱을 얼마나 밀든, 어디로 꺾든, 화면이 느리든 두 발은 늘 몸 밑에 있다', () => {
  for (const [top, tall, face] of [[slow, 1, true], [run, 1, true], [3.9, 1.44, false], [3 * weapons.knife.run, 1.44, false]] as const) for (const fps of [20, 30, 60, 120]) for (const seed of [1, 2, 3]) {
    const r = wander(top, tall, fps, face, seed * 7919), what = `가장 빠를 때 ${top}, 1초 ${fps}장면, ${seed}번째`;
    expect(r.left, what).toBeLessThan(0.3); // 전에는 몇 초씩 끌려왔다
    expect(r.far, what).toBeLessThan(0.8);
    expect(r.low, what).toBeGreaterThan(-0.01);
    expect(r.high, what).toBeGreaterThan(-0.125);
  }
});
