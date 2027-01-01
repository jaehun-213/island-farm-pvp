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
