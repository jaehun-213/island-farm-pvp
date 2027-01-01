import * as THREE from 'three';
import look from '../../../data/look.json';
import places from '../../../data/places.json';
import { createPlayer } from './character';
import { withDetail } from './lite';

// 로비 가게 주인들. 다가오면 이쪽을 보고, 대장장이는 아무도 없으면 망치질을 한다
export const createKeepers = (scene: THREE.Scene, clang: (far: number) => void) => {
  let all: (ReturnType<typeof createPlayer> & { k: (typeof places.lobby.keepers)[number]; next: number })[] = [];
  const show = (on: boolean) => {
    for (const o of all) o.dispose();
    all = on ? places.lobby.keepers.map((k) => {
      const o = withDetail(look.botDetail, () => createPlayer(scene, { color: k.scarf, keeper: k }));
      o.root.position.set(k.x, k.y, k.z);
      o.root.rotation.y = k.face;
      o.mirror(false);
      return { ...o, k, next: 0 };
    }) : [];
  };
  const update = (dt: number, t: number, me: THREE.Vector3, eye: THREE.Vector3) => {
    for (const o of all) {
      // 카메라 바로 앞에 서 있으면 화면을 가리므로 잠깐 숨긴다
      const away = Math.hypot(eye.x - o.k.x, eye.z - o.k.z);
      for (const p of o.parts) p.visible = away > places.lobby.keeperHide || away > eye.distanceTo(me);
      const [dx, dz] = [me.x - o.k.x, me.z - o.k.z], near = Math.hypot(dx, dz) < places.lobby.keeperSees;
      const to = (near ? Math.atan2(dx, dz) : o.k.face) - o.root.rotation.y;
      o.root.rotation.y += Math.atan2(Math.sin(to), Math.cos(to)) * Math.min(1, dt * 5);
      if (o.k.work && !near && t > o.next) o.play('hammer'), o.next = t + o.k.work, setTimeout(clang, 520, Math.hypot(dx, dz)); // 망치가 모루에 닿을 때
      o.animate(dt, t, 0, false);
    }
  };
  return { show, update };
};
