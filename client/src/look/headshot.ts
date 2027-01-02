import * as THREE from 'three';
import type { Face } from '../../../shared/heroes';
import { createPlayer } from './character';

// 캐릭터 목록에 쓰는 얼굴 사진. 게임 화면 한쪽 구석에 잠깐 그려 옮겨 담으므로 화면을 바로 다시 그린다(redraw)
// 창을 여는 순간 멈칫하지 않게, 셰이더를 먼저 준비하고 하나씩 그린다
const kept = new Map<string, Promise<string>>();
let last = Promise.resolve('');
export const headshot = (renderer: THREE.WebGLRenderer, light: THREE.Scene, face: Face, redraw: () => void) => {
  const key = JSON.stringify(face), made = kept.get(key) ?? (last = last.then(() => take(renderer, light, face, redraw)));
  kept.set(key, made);
  return made;
};
const take = async (renderer: THREE.WebGLRenderer, light: THREE.Scene, face: Face, redraw: () => void) => {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight('#ffe6c4', 2.6), cam = new THREE.PerspectiveCamera(20, 1, 0.05, 20), canvas = renderer.domElement;
  scene.background = new THREE.Color('#8ec9d6');
  scene.environment = light.environment;
  sun.position.set(-2, 3, 4);
  scene.add(sun);
  const me = createPlayer(scene, { face });
  me.animate(0.02, 3, 0, false);
  me.root.rotation.y = 0.35;
  cam.position.set(0, 1.5, 3.1);
  cam.lookAt(0, 1.4, 0);
  await renderer.compileAsync(scene, cam);
  await new Promise(requestAnimationFrame);
  const size = Math.min(220, canvas.width, canvas.height), was = renderer.getViewport(new THREE.Vector4()), k = size / renderer.getPixelRatio();
  renderer.setViewport(0, 0, k, k);
  renderer.render(scene, cam);
  const out = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  out.getContext('2d')!.drawImage(canvas, 0, canvas.height - size, size, size, 0, 0, 128, 128);
  renderer.setViewport(was);
  me.dispose();
  redraw();
  return out.toDataURL('image/webp', 0.9);
};
