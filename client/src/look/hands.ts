import * as THREE from 'three';
import { armorBits, ball, cloth, cyl, leather, linen, metal, rbox, turned, type Duel, type Look, type Pose } from './character';
import { C, discard, join, solid, type Bit } from './common';
import { gunModel } from './guns';
import heroes from '../../../data/heroes.json';
import { plainFace } from '../../../shared/heroes';

// 1인칭에서 보이는 두 팔과 무기. 카메라에 붙어 다니고, 결투장에서는 두 손이 총의 손잡이와 앞덮개를 잡는다
const { smoothstep, lerp } = THREE.MathUtils;
const HAND = 0.5; // 어깨에서 손까지. 팔은 화면 밖 어깨에서 뻗어 나오게 몸의 팔(0.33)보다 길다
// 가까이서 보이므로 손가락을 쥔 주먹으로 만든다
const armFor = (s: number, shirt: THREE.Color, hand: THREE.Color, skin: THREE.Color, glove: boolean): Bit[] => [
  { g: turned([[0.086, 0.04], [0.082, -0.12], [0.074, -0.2]], 0, Math.PI * 2, 22), c: shirt },
  { g: new THREE.TorusGeometry(0.068, 0.02, 10, 24), c: shirt, p: [0, -0.2, 0], r: [Math.PI / 2, 0, 0] },
  { g: turned([[0.056, -0.18], [0.052, -0.32], [0.041, -0.46]], 0, Math.PI * 2, 20), c: skin },
  { g: cyl(0.05, 0.047, 0.07, 22), c: leather, p: [0, -0.4, 0] },
  { g: rbox(0.082, 0.088, 0.074, 0.034), c: hand, p: [0, -HAND + 0.012, 0] },
  // 마디가 두 개씩인 손가락
  ...[-1.5, -0.5, 0.5, 1.5].flatMap((k): Bit[] => [
    { g: ball(12), c: hand.clone().multiplyScalar(0.97), s: [0.0108, 0.024, 0.0135], p: [k * 0.0195, -HAND - 0.034, 0.022], r: [-0.5, 0, 0] },
    { g: ball(12), c: glove ? skin : hand.clone().multiplyScalar(0.94), s: [0.0098, 0.0125, 0.021], p: [k * 0.0192, -HAND - 0.049, -0.002] },
  ]),
  { g: ball(12), c: hand, s: [0.0145, 0.034, 0.016], p: [-s * 0.042, -HAND - 0.004, 0.026], r: [0.9, 0, 0] },
];
const down = new THREE.Vector3(0, -1, 0), dir = new THREE.Vector3(), tmp = new THREE.Vector3();
type Spot = [number, number, number];
// 허리에 든 자리와 조준한 자리(손잡이 원점, 화면 오른쪽이 -x, 앞이 +z). 조준 높이는 총의 가늠자에 맞춘다
const hip: Record<string, Spot> = { rifle: [-0.105, -0.175, 0.3], smg: [-0.105, -0.165, 0.3], shotgun: [-0.105, -0.165, 0.3], sniper: [-0.11, -0.185, 0.31], pistol: [-0.095, -0.145, 0.42], knife: [-0.2, -0.17, 0.42] };
const near: Record<string, number> = { rifle: 0.2, smg: 0.28, shotgun: 0.24, sniper: 0.26, pistol: 0.42 };

export const createHands = (camera: THREE.Camera, { top: armor = 0, arms = [], outfit, face = plainFace }: Look) => {
  const root = new THREE.Group(), gear = armor && outfit ? outfit.suit(armor) : armorBits(armor), full = outfit, duels = arms.length > 0, skin = C(heroes.skins[face.skin]);
  root.rotation.y = Math.PI; // 팔은 +z가 앞이고 카메라는 -z를 본다
  camera.add(root);
  const [right, left] = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.add(solid(join(armFor(s, C(outfit?.shirt ?? linen), duels ? C('#33291f') : C(outfit?.hand ?? skin), skin, duels)), cloth)); // 결투장에서는 손가락 없는 가죽 장갑
    for (const [bits, m] of [[full?.arm?.(s) ?? [], cloth], [gear.arm(s), armor >= 2 ? metal : cloth]] as const) if (bits.length) {
      const o = solid(join(bits), m);
      o.position.y = 0.33 - HAND; // 몸의 팔에 맞춘 장식을 손목에 맞춘다
      g.add(o);
    }
    root.add(g);
    return { g, shoulder: new THREE.Vector3(s * 0.3, -0.62, 0.02) };
  });
  const guns = arms.map((a) => ({ ...gunModel(a.kind, a.tier, true), kind: a.kind }));
  for (const g of guns) root.add(g.root);
  root.traverse((o) => (o.castShadow = o.receiveShadow = false));
  const reach = (h: typeof right, at: THREE.Vector3) => {
    dir.copy(at).sub(h.shoulder).normalize();
    h.g.quaternion.setFromUnitVectors(down, dir);
    h.g.position.copy(at).addScaledVector(dir, -HAND);
  };
  const bare = (h: typeof right, x: number, y: number, z: number) => reach(h, tmp.set(x, y, z));
  const sway = { x: 0, y: 0 }; // 시점을 돌리면 총이 조금 늦게 따라온다
  const hand = new THREE.Vector3(), rest = new THREE.Vector3();

  const wield = (dt: number, d: Duel, turn: { x: number; y: number }, walk: number, phase: number) => {
    for (const [i, g] of guns.entries()) g.root.visible = i === d.slot;
    const g = guns[d.slot], [hx, hy, hz] = hip[g.kind], { marks } = g, gun = g.root, k = smoothstep(d.ads, 0, 1), calm = 1 - 0.85 * k, loose = 1 - k; // 조준하면 가늠자가 늘 화면 한가운데에 있다
    for (const a of ['x', 'y'] as const) sway[a] += (Math.max(-0.05, Math.min(0.05, turn[a] * 0.9)) - sway[a]) * Math.min(1, dt * 10);
    const bx = Math.sin(phase) * 0.011 * walk * calm, by = -Math.abs(Math.cos(phase)) * 0.013 * walk * calm;
    if (g.kind === 'knife') {
      // 바깥에서 안쪽으로 빠르게 긋고 돌아온다
      const t = d.swing < 0 ? 0 : d.swing, back = t ? smoothstep(t, 0, 0.12) * (1 - smoothstep(t, 0.12, 0.3)) : 0, cut = t ? smoothstep(t, 0.12, 0.34) * (1 - smoothstep(t, 0.5, 1)) : 0;
      gun.position.set(hx - 0.1 * back + 0.3 * cut + bx, hy + 0.08 * back + 0.02 * cut + by - d.swap * 0.3, hz + 0.16 * cut);
      gun.rotation.set(-0.35 - 0.2 * back + 0.35 * cut, 0.35 - 0.7 * back + 1.5 * cut, 0.35 + 0.9 * cut, 'YXZ');
      gun.updateMatrix();
      reach(right, hand.set(0, 0, -0.01).applyMatrix4(gun.matrix));
      bare(left, 0.2, -0.27 + by, 0.42);
      return;
    }
    // 반동: 총이 뒤로 밀렸다가 돌아오고, 노리쇠는 더 빨리 오간다
    const hard = g.kind === 'shotgun' || g.kind === 'sniper' ? 2 : 1, jolt = d.shot < 0.3 ? Math.exp(-d.shot * (hard > 1 ? 11 : 20)) : 0;
    const cycle = hard > 1 ? Math.sin(Math.PI * Math.min(1, Math.max(0, (d.shot - 0.22) / 0.4))) : Math.max(0, 1 - d.shot / 0.07); // 산탄총·저격총은 쏜 뒤 손으로 당긴다
    // 갈아 끼우기: 총을 기울이고 → 탄창을 빼고 → 새 탄창을 끼우고 → 노리쇠를 당긴다
    const r = d.reload, tilt = r < 0 ? 0 : smoothstep(r, 0, 0.14) * (1 - smoothstep(r, 0.86, 1)), pull = r < 0 ? 0 : smoothstep(r, 0.12, 0.34) * (1 - smoothstep(r, 0.46, 0.68)), rack = r < 0 ? 0 : Math.sin(Math.PI * Math.min(1, Math.max(0, (r - 0.74) / 0.14)));
    gun.position.set(lerp(hx, 0, k) + bx + sway.x * loose + 0.03 * tilt, lerp(hy, -marks.sight, k) + by - sway.y * loose - 0.02 * jolt * hard * calm - d.swap * 0.24 + 0.03 * tilt, lerp(hz, near[g.kind], k) - 0.035 * jolt * hard);
    gun.rotation.set(-0.045 * jolt * hard * calm + d.swap * 0.9 - 0.3 * tilt - 0.06 * cycle * +(hard > 1) * calm, lerp(0.045, 0, k) + sway.x * 1.5 * loose - 0.12 * tilt, -0.5 * tilt - sway.x * 2 * loose - 0.09 * cycle * +(hard > 1) * calm, 'YXZ');
    g.slide.position.z = -marks.stroke * Math.max(cycle, rack);
    g.mag.position.set(0, -0.26 * pull, -0.05 * pull);
    g.mag.visible = pull < 0.97;
    gun.updateMatrix();
    reach(right, hand.set(...marks.grip).applyMatrix4(gun.matrix));
    hand.set(...marks.fore);
    if (g.kind === 'shotgun') hand.z += g.slide.position.z;
    rest.set(0, -0.16 - 0.24 * pull, g.kind === 'shotgun' ? 0.16 : g.kind === 'pistol' ? -0.02 : 0.12);
    hand.lerp(rest, tilt * (1 - rack)).applyMatrix4(gun.matrix);
    reach(left, hand);
  };
  // 농사지을 때는 화면을 크게 가리므로 빈손을 화면 아래로 내린다
  const pose = ({ act, at, walk, phase }: Pose, dt = 0, duel?: Duel, turn = { x: 0, y: 0 }) => {
    if (duels && duel) return wield(dt, duel, turn, walk, phase);
    const k = act === 'harvest' || act === 'plant' || act === 'plow' ? Math.sin(at * Math.PI) : 0, one = act === 'plant' ? 0 : k; // 두 손을 앞 아래로 뻗었다가 거둔다
    root.position.set(Math.sin(phase) * 0.012 * walk, -Math.abs(Math.cos(phase)) * 0.016 * walk, 0);
    bare(right, -0.2 + 0.1 * k, -0.4 + 0.2 * k, 0.44 + 0.16 * k);
    bare(left, 0.2 - 0.1 * one, -0.42 + 0.22 * one, 0.46 + 0.14 * one);
  };
  const muzzle = (slot: number, out: THREE.Vector3) => guns[slot].root.localToWorld(out.set(...guns[slot].marks.muzzle));
  return { root, pose, muzzle, dispose: () => discard(root) };
};
