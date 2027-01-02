import * as THREE from 'three';
import type { Bit } from './common';

// 다리: 엉덩이·무릎·발목을 나누고, 땅을 딛은 발은 그 자리에 박아 둔 채 몸만 지나가게 한다(무게를 받치는 발이 밀리지 않는다).
// 걸음 나비와 박자는 실제로 간 거리에서 나온다. 사람과 네발짐승이 함께 따르는 보폭 공식(Alexander 1976: 보폭/다리 = 2.3 × (v²/gL)^0.3)을 쓴다.
const TWIST = 1; // 디딘 발은 몸이 돌아도 디딘 쪽을 본다. 이보다 더 꼬이면 떼어 새로 딛는다
const KNEE = 0.215, ANKLE = 0.415, SOLE = 0.5, TOE = 0.11, HEEL = -0.08; // 다리 길이 0.5m 기준
const FAR = 0.62, SINK = [0.16, 0.24]; // 디딘 발이 이만큼(다리 길이의 배) 멀어지면 떼고, 몸은 이만큼까지만 낮아진다(앞으로 갈 때, 뒷걸음)
const LEASH = 0.86, LAND = 0.07; // 디딘 발은 어떤 일이 있어도 이보다(다리 길이의 배) 멀어지지 않는다. 다른 발이 늦었을 때 든 발을 마저 딛는 시간(초)
const { lerp, clamp, smoothstep, smootherstep } = THREE.MathUtils;
type Foot = { x: number; z: number; a: number; h: number; tip: number; down: boolean; from: number; fx: number; fz: number; fh: number; ft: number; step: number };

export const createLegs = (body: THREE.Object3D, tall: number, put: (bone: THREE.Object3D, bits: Bit[], kind: number) => void, bits: (s: number) => Bit[][]) => {
  const L = SOLE * tall, [a, b, sole] = [KNEE * tall, (ANKLE - KNEE) * tall, (SOLE - ANKLE) * tall];
  const turn = new THREE.Euler(), flat = new THREE.Quaternion(), tipped = new THREE.Quaternion();
  const box = new THREE.Box3(), mat = new THREE.Matrix4();
  // 조각의 가운데 높이로 허벅지·정강이·발을 가른다
  const part = ({ g, p = [0, 0, 0], r = [0, 0, 0], s = 1 }: Bit) => {
    g.computeBoundingBox();
    mat.compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
    const y = box.copy(g.boundingBox!).applyMatrix4(mat).getCenter(new THREE.Vector3()).y;
    return y > -0.225 ? 0 : y > -0.41 ? 1 : 2;
  };
  const legs = [-1, 1].map((s) => {
    const joints = [0, KNEE, ANKLE].map(() => new THREE.Group()), [hip, knee, ankle] = joints;
    body.add(hip); hip.add(knee); knee.add(ankle);
    hip.rotation.order = 'YZX';
    knee.position.y = -a; ankle.position.y = -b;
    const flesh = joints.map((j, i) => { // 늘인 다리는 관절이 아니라 살에만 늘인다
      const g = new THREE.Group();
      g.position.y = [0, KNEE, ANKLE][i] * tall; g.scale.y = tall;
      j.add(g);
      return g;
    });
    bits(s).forEach((list, kind) => flesh.forEach((g, i) => put(g, list.filter((x) => part(x) === i), kind)));
    return { hip, knee, ankle };
  });

  const feet = [0, 1].map((): Foot => ({ x: 0, z: 0, a: 0, h: 0, tip: 0, down: true, from: 0, fx: 0, fz: 0, fh: 0, ft: 0, step: 1 }));
  let phase = 0, duty = 0.5, run = 0, going = false, born = false, lx = 0, lz = 0, vx = 0, vz = 0, yaw = 0, back = false, lift = 0, sink = SINK[0], low = 0, lead = -1;
  const swing = () => phase - Math.PI * duty; // 0이면 왼발이 몸 바로 밑을 지난다
  // rigid: 구르기·쓰러짐·타기처럼 발이 몸에 붙어 도는 동작. hop: 두 발이 함께 뜨는 높이. air: 뛰어오른 높이(0~1), 땅에 있으면 -1. shift: 선 채 골반을 옆으로 옮긴 거리(발은 그대로)
  const step = (root: THREE.Object3D, dt: number, moving: boolean, drop: number, rigid: boolean, tuck: number, hop: number, air = -1, shift = 0) => {
    const [c, s] = [Math.cos(root.rotation.y), Math.sin(root.rotation.y)];
    const [dx, dz] = [root.position.x - lx, root.position.z - lz], dist = Math.hypot(dx, dz), jump = !born || dist > 1;
    [lx, lz] = [root.position.x, root.position.z];
    const local = (f: Foot) => [(f.x - lx) * c - (f.z - lz) * s, (f.x - lx) * s + (f.z - lz) * c];
    const world = (f: Foot, x: number, z: number, most = Infinity) => { // most: 발이 한 장면에 옮겨 갈 수 있는 가장 먼 거리
      const [mx, mz] = [lx + x * c + z * s - f.x, lz - x * s + z * c - f.z], k = Math.min(1, most / (Math.hypot(mx, mz) || 1));
      f.x += mx * k; f.z += mz * k;
    };
    const speed = jump || dt <= 0 ? 0 : dist / dt, go = moving && !rigid && speed > 0.25;
    if (go) {
      const k = going ? Math.min(1, dt * 14) : 1;
      vx += ((dx * c - dz * s) / dt - vx) * k; vz += ((dx * s + dz * c) / dt - vz) * k;
    }
    // 골반은 가는 쪽으로 튼다. 뒷걸음이면 반대로 틀어 발만 거꾸로 딛는다
    const dir = Math.atan2(vx, vz);
    back = Math.abs(dir) > (back ? 1.4 : 1.75);
    const want = go ? clamp(back ? dir - Math.sign(dir) * Math.PI : dir, -1.1, 1.1) * 0.85 : 0;
    yaw += (want - yaw) * Math.min(1, dt * 12);
    const off = (f: Foot) => { const d = f.a - root.rotation.y - yaw; return Math.atan2(Math.sin(d), Math.cos(d)); }; // 발이 골반보다 더 돌아가 있는 각
    const rest = (i: number) => [(i ? -1 : 1) * 0.1 * Math.cos(yaw), (i ? 1 : -1) * 0.1 * Math.sin(yaw)]; // 몸은 좌우를 뒤집어 그린다: 0번이 왼발(+x)
    if (jump || rigid) {
      born = true; going = false;
      feet.forEach((f, i) => { const [x, z] = rest(i); world(f, x, z); Object.assign(f, { a: root.rotation.y + yaw, h: 0, tip: 0, down: true, step: 1 }); });
    } else if (air >= 0) {
      // 공중: 한 발은 앞으로 들고 한 발은 뒤에 남긴다. 땅에 가까워지면 두 발을 뻗어 딛을 준비를 한다
      if (lead < 0) lead = feet[0].down && !(going && feet[1].down) ? 1 : 0;
      going = false;
      const k = Math.min(1, dt * 13), long = Math.min(1, speed / 3) * tall, hat = Math.hypot(vx, vz) || 1;
      feet.forEach((f, i) => {
        f.x += dx; f.z += dz;
        const [x, z] = local(f), [rx, rz] = rest(i), way = i === lead ? 0.19 * long : -0.2 * long;
        world(f, lerp(x, rx + (vx / hat) * way, k), lerp(z, rz + (vz / hat) * way, k));
        f.h += ((i === lead ? 0.2 : 0.09) * tall * air - f.h) * k; f.tip += ((i === lead ? -0.12 : 0.2 + 0.5 * air) - f.tip) * k;
        f.a -= off(f) * k; f.down = true; f.step = 1;
      });
    } else if (go) {
      const v = Math.max(speed, 0.5), hat = Math.hypot(vx, vz) || 1, froude = (v * v) / (9.8 * L);
      run = smoothstep(froude, 0.85, 1.9);
      const cycle = L * lerp(2.3, 2.7, run) * froude ** 0.3, reach = L * lerp(1.05, 0.95, run);
      duty = Math.min(0.62, reach / cycle);
      if (!going) {
        const n = Math.floor(phase / Math.PI);
        phase = (n + duty) * Math.PI; // 마지막에 딛은 발로 서서 다른 발부터 내딛는다
        feet.forEach((f) => Object.assign(f, { down: true, step: 1 }));
      }
      going = true;
      phase += (dist / cycle) * Math.PI * 2;
      let most = (speed * lerp(3.2, 2.2, run) + 0.5) * dt; const at = (i: number) => (((phase / (Math.PI * 2) + i / 2) % 1) + 1) % 1;
      // 갑자기 꺾거나 뒤집으면 디딘 발이 다리보다 멀어지거나 꼬인다. 그 발을 바로 떼어 새 방향으로 내딛는다(그대로 두면 몸이 그 발에 끌려 주저앉는다)
      let late = feet.findIndex((f, i) => {
        const [x, z] = local(f), [rx, rz] = rest(i), [ox, oz] = [x - rx, z - rz];
        return f.down && at(i) < duty && (Math.abs(off(f)) > TWIST || (Math.hypot(ox, oz) > L * FAR && ox * (dx * c - dz * s) + oz * (dx * s + dz * c) < 0));
      });
      if (late >= 0 && duty >= 0.5 && !feet[1 - late].down) {
        // 천천히 걸을 때는 늘 한 발이 땅에 있다. 다른 발이 아직 들려 있으면 그 발부터 서둘러 딛는다. 여기서 늦은 발을 바로 떼면 든 발이 허공에서 디딘 것이 되고, 두 발이 서로 떼라고 미루며 영영 뒤에 남는다
        phase += Math.min(((1 - duty) * dt) / LAND, 1 - at(1 - late) + 1e-6) * Math.PI * 2; most *= 2; late = -1;
      } else if (late >= 0) {
        phase += (duty - at(late)) * Math.PI * 2 + 1e-6;
        feet.forEach((f, i) => { if (!f.down) [f.fx, f.fz] = local(f), Object.assign(f, { from: at(i), fh: f.h, ft: f.tip }); });
      }
      feet.forEach((f, i) => {
        const u = at(i), [rx, rz] = rest(i), [hx, hz] = [(vx / hat) * reach / 2, (vz / hat) * reach / 2];
        if (u < duty) {
          if (!f.down && late < 0) world(f, rx + hx - 2 * hx * (u / duty), rz + hz - 2 * hz * (u / duty), most); // 디딘 순간의 자리. 그다음부터는 그대로 둔다
          f.h *= f.down || late >= 0 ? Math.max(0, 1 - dt * 25) : 0; f.down = true;
          const q = u / duty;
          f.tip = lerp(-0.22, 0, smoothstep(q, 0, 0.16)) * (1 - run) + lerp(0.5, 0.7, run) * smoothstep(q, 0.5, 1) ** 1.3;
          return;
        }
        if (f.down) [f.fx, f.fz] = local(f), Object.assign(f, { down: false, from: u, ft: f.tip, fh: f.h });
        const w = (u - f.from) / (1 - f.from || 1), m = -(1 - f.from) * cycle * 0.55, [ww, www] = [w * w, w * w * w];
        const glide = (p0: number, p1: number, t: number) => (2 * www - 3 * ww + 1) * p0 + (www - 2 * ww + w) * t + (3 * ww - 2 * www) * p1 + (www - ww) * t;
        world(f, glide(f.fx, rx + hx, (vx / hat) * m), glide(f.fz, rz + hz, (vz / hat) * m), most);
        f.h = Math.max(f.fh * (1 - w), L * lerp(0.1, 0.34, run) * Math.sin(Math.PI * w ** 0.8)); // 더하면 잇따라 꺾을 때 발이 끝없이 올라간다
        f.tip = lerp(f.ft, -0.22 * (1 - run), smoothstep(w, 0.15, 0.9)) + 0.35 * run * Math.sin(Math.PI * w) ** 2;
      });
      // 마지막 안전장치: 어떤 까닭으로든 발이 다리보다 멀리 남으면 몸을 따라온다
      feet.forEach((f, i) => {
        const [x, z] = local(f), [rx, rz] = rest(i), far = Math.hypot(x - rx, z - rz), k = (L * LEASH) / far;
        if (k < 1) world(f, rx + (x - rx) * k, rz + (z - rz) * k);
      });
    } else {
      // 멈추면 한 발씩 제자리로 옮겨 디딘다. 서서 몸을 돌릴 때도 같다
      feet.forEach((f) => { f.x += dx; f.z += dz; });
      if (going) { going = false; feet.forEach((f) => { if (!f.down) [f.fx, f.fz] = local(f), (f.step = 0), (f.fh = f.h), (f.ft = f.tip); }); }
      feet.forEach((f, i) => {
        const [x, z] = local(f), [rx, rz] = rest(i);
        if (f.step >= 1 && feet[1 - i].step >= 1 && (Math.hypot(x - rx, z - rz) > 0.06 || Math.abs(off(f)) > 0.3)) Object.assign(f, { step: 0, fx: x, fz: z, fh: 0, ft: f.tip });
        if (f.step >= 1) return void (f.tip *= Math.max(0, 1 - dt * 14));
        f.step = Math.min(1, f.step + dt / 0.15); f.down = true;
        const k = smootherstep(f.step, 0, 1);
        world(f, lerp(f.fx, rx, k), lerp(f.fz, rz, k));
        f.h = Math.max(f.fh * (1 - k), 0.05 * Math.sin(Math.PI * f.step)); f.tip = f.ft * (1 - k);
      });
    }
    if (air < 0) lead = -1;
    // 몸 높이: 걸을 때는 한 발로 설 때가, 뛸 때는 두 발이 다 뜬 때가 가장 높다
    const bob = Math.cos(2 * swing());
    const aim = going ? L * lerp(-0.035 + 0.018 * bob, -0.085 - 0.06 * bob, run) : 0;
    lift += (aim - lift) * Math.min(1, dt * (going ? 30 : 12));
    let high = lift - drop;
    const ends = feet.map((f, i) => {
      if (f.h > 0 && (!f.down || f.step < 1)) f.a -= off(f) * Math.min(1, dt * 18); // 든 발만 몸을 따라 돈다
      const twist = yaw + off(f);
      const [x, z] = local(f), t = (f.tip > 0 ? TOE : HEEL), [ct, st] = [Math.cos(f.tip), Math.sin(f.tip)];
      const [ox, oz] = [-Math.sin(twist), Math.cos(twist)], fore = t * (1 - ct) + sole * st; // 발끝이나 뒤꿈치를 축으로 발을 기울인다
      const end = { twist, x: -x + ox * fore, y: sole * ct + t * st + f.h + tuck + hop, z: z + oz * fore, hx: (i ? 1 : -1) * 0.1 * Math.cos(yaw) + shift, hz: (i ? 1 : -1) * 0.1 * Math.sin(yaw) };
      if (f.down && !rigid && air < 0) high = Math.min(high, end.y + Math.sqrt(Math.max(0, (a + b - 0.002) ** 2 - (end.x - end.hx) ** 2 - (end.z - end.hz) ** 2)) - L - hop); // 딛은 발이 닿게 몸을 낮춘다
      return end;
    });
    sink += (SINK[+back] - sink) * Math.min(1, dt * 6);
    const quick = rigid || jump ? Infinity : 3.4 * tall * dt;
    low = clamp(Math.max(high + drop, -L * sink), low - quick, low + quick); // 발이 못 닿아도 몸은 보통 걸음보다 더 꺼지지 않고, 보통 걸음보다 빨리 오르내리지 않는다
    high = low - drop;
    ends.forEach((e, i) => {
      const { hip, knee, ankle } = legs[i], [px, pz] = [e.x - e.hx, e.z - e.hz], [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
      hip.position.set(e.hx, L, e.hz);
      const x = px * cy + pz * sy, z = -px * sy + pz * cy, y = e.y - L - high - hop; // 골반이 튼 만큼 되돌린 자리
      const far = Math.hypot(x, y, z) || 1, d = clamp(far, 0.3 * L, a + b - 0.001);
      const bend = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), fold = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
      const pitch = Math.atan2(-z, Math.hypot(x, y)) - bend, tilt = Math.atan2(x, -y);
      hip.rotation.set(pitch, -yaw, tilt);
      knee.rotation.x = fold;
      flat.setFromEuler(turn.set(-pitch - fold, 0, -tilt, 'XZY')).multiply(tipped.setFromEuler(turn.set(feet[i].tip, yaw - e.twist, 0, 'YXZ')));
      ankle.quaternion.copy(flat); // 다리가 기울어도 발바닥은 땅과 나란하다
    });
    return high + hop;
  };
  // 트랙터에 앉은 다리
  const sit = () => legs.forEach((l, i) => { l.hip.position.set((i ? 1 : -1) * 0.1, L, 0); l.hip.rotation.set(-1.4, 0, 0); l.knee.rotation.x = 1.15; l.ankle.rotation.set(0.1, 0, 0); });
  // 막 땅을 딛은 발의 자리(먼지가 이는 곳)
  const foot = () => feet[((Math.floor(phase / Math.PI) % 2) + 2) % 2];
  return { step, sit, swing, foot, joints: legs.map((l) => ({ ...l, sole })), phase: () => phase, run: () => (going ? run : 0) };
};
