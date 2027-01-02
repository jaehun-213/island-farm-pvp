import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createPlayer } from '../../client/src/look/character';
// 화면 없이 몸만 만든다: 그림판은 무엇을 불러도 받아 주는 가짜로 둔다
vi.hoisted(() => {
  const any: any = new Proxy(() => {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 1 : any), apply: () => any, set: () => true });
  Object.assign(globalThis, { location: { search: '?q=min' }, document: { createElement: () => any } });
});

// 가만히 서 있을 때와 걸을 때의 몸: 숨쉬기, 무게 옮기기, 늦게 따라오는 가방과 머리카락
const setup = () => {
  const p = createPlayer(new THREE.Scene()), pack = p.root.getObjectByName('pack')!, tress = p.root.getObjectByName('tress')!, dt = 1 / 60;
  let t = 0, z = 0;
  const run = (sec: number, v: number, each: () => void = () => {}) => { for (let i = 0; i < sec * 60; i++) { z += v * dt; p.root.position.z = z; p.animate(dt, (t += dt), v ? 1 : 0, false); each(); } };
  return { p, pack, tress, run };
};
describe('주인공의 늦은 움직임', () => {
  it('걷기 시작하면 가방과 머리가 뒤에 남았다가 돌아오고, 어떤 빠르기에서도 몸에서 떨어지지 않는다', () => {
    const { pack, tress, run } = setup();
    run(1, 0);
    let back = 0, hair = 0, far = 0;
    const see = () => { back = Math.min(back, pack.position.z); hair = Math.min(hair, tress.position.z); far = Math.max(far, pack.position.length(), tress.position.length()); };
    run(0.3, 2, see);
    expect(back).toBeLessThan(-0.008);
    expect(hair).toBeLessThan(-0.015);
    run(1, 3.75, see); run(0.5, -3.75, see); run(0.05, 0, see); run(0.5, 20, see); // 뒤집기, 멈추기, 배만큼 빠르게
    expect(far).toBeLessThan(0.14);
    run(2, 0);
    expect(tress.position.length()).toBeLessThan(0.01);
    expect(Math.abs(pack.rotation.x) + Math.abs(pack.rotation.z)).toBeLessThan(0.03);
  });
  it('서 있으면 숨을 쉬고 무게를 다른 발로 옮기지만 발은 땅에 그대로다', () => {
    const { p, run } = setup(), torso = p.root.getObjectByName('pack')!.parent!;
    run(1, 0);
    const foot = { ...p.pose().foot }, chest: number[] = [], side: number[] = [];
    run(11, 0, () => { chest.push(torso.scale.z); side.push(torso.position.x); });
    expect(Math.max(...chest) - Math.min(...chest)).toBeGreaterThan(0.03);
    expect(Math.max(...side)).toBeGreaterThan(0.02);
    expect(Math.min(...side)).toBeLessThan(-0.02);
    expect(Math.hypot(p.pose().foot.x - foot.x, p.pose().foot.z - foot.z)).toBeLessThan(0.005);
  });
});
