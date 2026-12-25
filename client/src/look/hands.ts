import * as THREE from 'three';
import { armorBits, ball, C, cloth, cyl, leather, linen, metal, rbox, skin, turned, weaponMesh, type Armor, type Look, type Pose } from './character';
import { discard, join, solid, type Bit } from './common';

// 1인칭에서 보이는 두 팔과 무기. 카메라에 붙어 다니며, 동작의 때는 3인칭 몸과 같은 값(pose)을 쓴다
const { smoothstep } = THREE.MathUtils;
const HAND = 0.5; // 어깨에서 손까지. 팔은 화면 밖 어깨에서 뻗어 나오게 몸의 팔(0.33)보다 길다
// 가까이서 보이므로 손가락을 쥔 주먹으로 만든다
const armFor = (s: number, shirt: THREE.Color, hand: THREE.Color): Bit[] => [
  { g: turned([[0.086, 0.04], [0.082, -0.12], [0.074, -0.2]], 0, Math.PI * 2, 22), c: shirt },
  { g: new THREE.TorusGeometry(0.068, 0.02, 10, 24), c: shirt, p: [0, -0.2, 0], r: [Math.PI / 2, 0, 0] },
  { g: turned([[0.056, -0.18], [0.052, -0.32], [0.041, -0.46]], 0, Math.PI * 2, 20), c: skin },
  { g: cyl(0.05, 0.047, 0.07, 22), c: leather, p: [0, -0.4, 0] },
  { g: rbox(0.092, 0.088, 0.084, 0.036), c: hand, p: [0, -HAND, 0] },
  ...[-1.5, -0.5, 0.5, 1.5].map((k): Bit => ({ g: ball(12), c: hand.clone().multiplyScalar(0.97), s: [0.0125, 0.02, 0.034], p: [k * 0.0215, -HAND - 0.036, 0.012] })),
  { g: ball(12), c: hand, s: [0.016, 0.034, 0.018], p: [-s * 0.046, -HAND - 0.004, 0.03], r: [0.9, 0, 0] },
];
const down = new THREE.Vector3(0, -1, 0), dir = new THREE.Vector3();
type V6 = number[]; // 손 자리 x·y·z(화면 오른쪽이 -x, 앞이 +z)와 무기 기울기: 앞으로·날 돌리기·옆으로(-는 왼쪽)
export const createHands = (camera: THREE.Camera, { armor = 0, weapon = 'none', weaponTier = armor, outfit }: Look) => {
  const root = new THREE.Group(), gear = armorBits(armor), full = armor ? undefined : outfit;
  root.rotation.y = Math.PI; // 팔은 +z가 앞이고 카메라는 -z를 본다
  camera.add(root);
  const [right, left] = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.add(solid(join(armFor(s, C(outfit?.shirt ?? linen), C(outfit?.hand ?? skin))), cloth));
    for (const [bits, m] of [[full?.arm?.(s) ?? [], cloth], [gear.arm(s), armor >= 2 ? metal : cloth]] as const) if (bits.length) {
      const o = solid(join(bits), m);
      o.position.y = 0.33 - HAND; // 몸의 팔에 맞춘 장식을 손목에 맞춘다
      g.add(o);
    }
    root.add(g);
    return { g, shoulder: new THREE.Vector3(s * 0.3, -0.62, 0.02), at: new THREE.Vector3() };
  });
  const tool = weaponMesh(weapon, weaponTier as Armor);
  tool.rotation.order = 'ZXY';
  const arrow = solid(join([{ g: cyl(0.005, 0.005, 0.62, 6), c: '#c9a26a' }, { g: cyl(0.0, 0.014, 0.05, 6), c: '#dfe6ea', p: [0, 0.33, 0] }]), cloth);
  root.add(tool, arrow);
  root.traverse((o) => (o.castShadow = o.receiveShadow = false));
  const reach = (h: typeof right, p: V6) => {
    h.at.set(p[0], p[1], p[2]);
    dir.copy(h.at).sub(h.shoulder).normalize();
    h.g.quaternion.setFromUnitVectors(down, dir);
    h.g.position.copy(h.at).addScaledVector(dir, -HAND);
  };
  // 무기는 결투장(duel)에서만 든다. 농사지을 때는 화면을 크게 가리므로 빈손을 화면 아래로 내린다
  const pose = ({ act, at, draw, walk, phase }: Pose, duel: boolean) => {
    const on = act ? Math.min(1, at * 8, (1 - at) * 5) : 0, sword = duel && weapon === 'sword', bow = duel && weapon === 'bow', low = duel ? 0 : 0.16;
    root.position.set(Math.sin(phase) * 0.012 * walk, -Math.abs(Math.cos(phase)) * 0.016 * walk, 0);
    let R: V6 = sword ? [-0.24, -0.23, 0.46, 0.45, 0.6, -0.22] : bow ? [-0.24, -0.36, 0.4, 0, 0, 0] : [-0.2, -0.24 - low, 0.44, 0, 0, 0];
    let L: V6 = bow ? [0.24, -0.2, 0.5, 0.1, 0, 0.3] : sword ? [0.26, -0.36, 0.4, 0, 0, 0] : [0.2, -0.26 - low, 0.46, 0, 0, 0];
    const mix = (a: V6, b: V6, k: number) => a.map((v, i) => v + (b[i] - v) * k);
    // 휘두르기: 치켜들었다가(up) 벤다(cut)
    const stroke = (a: number, b: number, c: number) => [smoothstep(at, 0, a) * (1 - smoothstep(at, a, b)), smoothstep(at, a, b) * (1 - smoothstep(at, c, 1))];
    if (act === 'swing' || act === 'swing2') {
      const [up, cut] = stroke(0.27, 0.46, 0.62), one = act === 'swing';
      if (sword) {
        R = mix(R, one ? [-0.32, 0.0, 0.42, -0.2, 0.2, 0.5] : [0.12, -0.12, 0.44, 0.3, 0.2, -1.5], up);
        R = mix(R, one ? [0.04, -0.2, 0.55, 0.9, 0.2, -1.9] : [-0.28, -0.08, 0.55, 0.5, 0.2, 1.2], cut);
      } else {
        const hit = (h: V6) => mix(mix(h, [h[0] * 1.3, -0.22, 0.34, 0, 0, 0], up), [0, -0.1, 0.72, 0, 0, 0], cut);
        if (one) R = hit(R); else L = hit(L);
      }
    } else if (act === 'heavy') {
      const [up, cut] = stroke(0.36, 0.5, 0.7);
      R = mix(mix(R, [-0.08, 0.02, 0.42, -0.6, 0.2, 0.1], up), [-0.05, -0.2, 0.6, 1.35, 0.2, 0], cut);
      L = mix(mix(L, [0.05, -0.02, 0.4, 0, 0, 0], up), [0.05, -0.24, 0.56, 0, 0, 0], cut);
    } else if (act === 'guard') {
      R = mix(R, sword ? [-0.2, -0.16, 0.46, 0.1, 0.9, -1.15] : [-0.09, -0.12, 0.42, 0, 0, 0], on);
      L = mix(L, [sword ? 0.2 : 0.09, -0.12, 0.44, 0, 0, 0], on);
    } else if (act === 'hurt' || act === 'daze') [R, L] = [R, L].map((h) => mix(h, [h[0] * 1.3, h[1] - 0.1, h[2] - 0.08, h[3] - 0.3, h[4], h[5]], on));
    else if (act === 'harvest' || act === 'plant' || act === 'plow') {
      const k = Math.sin(at * Math.PI); // 두 손을 앞 아래로 뻗었다가 거둔다
      if (!sword) R = mix(R, [-0.1, -0.2, 0.6, 0, 0, 0], k);
      if (!bow && act !== 'plant') L = mix(L, [0.1, -0.2, 0.6, 0, 0, 0], k);
    }
    // 활: 왼손으로 내밀고 오른손으로 시위를 당긴다
    if (bow) [R, L] = [mix(R, [0.0, -0.14, 0.37, 0, 0, 0], draw), mix(L, [0.08, -0.15, 0.64, 0, 0, 0.3], draw)];
    reach(right, R);
    reach(left, L);
    tool.visible = duel;
    const [x, y, z, a, b, c] = bow ? L : R;
    tool.position.set(x, y, z);
    tool.rotation.set(a, b, c);
    arrow.visible = bow && draw > 0.4;
    if (arrow.visible) {
      dir.copy(left.at).sub(right.at).normalize();
      arrow.position.copy(right.at).addScaledVector(dir, 0.31);
      arrow.quaternion.setFromUnitVectors(down, dir.negate());
    }
  };
  return { root, pose, dispose: () => discard(root) };
};
