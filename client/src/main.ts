import * as THREE from 'three';
import ko from '../../lang/ko.json';
import palette from '../../data/palette.json';
import cfg from '../../data/scene.json';
import parts from '../../data/character.json';
import { step } from '../../shared/move';

declare const __VERSION__: string;
type Color = keyof typeof palette;

document.title = ko.title;
document.getElementById('title')!.textContent = ko.title;
document.getElementById('version')!.textContent = `${ko.version} ${__VERSION__}`;
document.getElementById('help')!.textContent = ko.help;
const fpsEl = document.getElementById('fps')!;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(palette.sky);
const camera = new THREE.PerspectiveCamera(cfg.camera.fov, innerWidth / innerHeight, 0.1, 200);

// 툰 음영 단계: 밝기를 toonSteps개 칸으로 끊는다
const steps = new Uint8Array(cfg.toonSteps).map((_, i) => ((i + 1) / cfg.toonSteps) * 255);
const gradientMap = new THREE.DataTexture(steps, cfg.toonSteps, 1, THREE.RedFormat);
gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
gradientMap.needsUpdate = true;
const materials = new Map<Color, THREE.MeshToonMaterial>();
const mat = (c: Color) => {
  if (!materials.has(c)) materials.set(c, new THREE.MeshToonMaterial({ color: palette[c], gradientMap }));
  return materials.get(c)!;
};
const mesh = (geo: THREE.BufferGeometry, c: Color, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat(c));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
};

scene.add(new THREE.HemisphereLight(palette.sky, palette.ground, cfg.light.hemi));
const sun = new THREE.DirectionalLight(palette.light, cfg.light.sun);
sun.position.fromArray(cfg.light.sunPos);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(cfg.light.shadowMap);
sun.shadow.normalBias = cfg.light.normalBias;
Object.assign(sun.shadow.camera, { left: -cfg.light.shadowExtent, right: cfg.light.shadowExtent, top: cfg.light.shadowExtent, bottom: -cfg.light.shadowExtent });
scene.add(sun);

// 섬: 모래 받침 위에 1m 잔디 칸 islandSize x islandSize, 주변은 물
const n = cfg.islandSize;
const base = n + cfg.sandMargin * 2;
scene.add(mesh(new THREE.BoxGeometry(base, cfg.islandDepth, base), 'sand', 0, -cfg.islandDepth / 2 - 0.1, 0));
const tileGeo = new THREE.BoxGeometry(0.96, 0.2, 0.96);
for (let i = 0; i < n; i++)
  for (let j = 0; j < n; j++)
    scene.add(mesh(tileGeo, (i + j) % 2 ? 'grass' : 'grassDark', i - (n - 1) / 2, -0.1, j - (n - 1) / 2));
const water = mesh(new THREE.PlaneGeometry(cfg.waterSize, cfg.waterSize), 'water', 0, cfg.waterLevel, 0);
water.rotation.x = -Math.PI / 2;
water.castShadow = false;
scene.add(water);

// 캐릭터: data/character.json의 상자·공 조각을 모은 것 (키 1.8m)
const player = new THREE.Group();
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const ballGeo = new THREE.IcosahedronGeometry(1, 1);
for (const p of parts) {
  const m = mesh(p.shape === 'box' ? boxGeo : ballGeo, p.color as Color, ...(p.pos as [number, number, number]));
  m.scale.fromArray(p.size);
  player.add(m);
}
player.rotation.y = Math.PI; // 처음엔 카메라 반대쪽(앞)을 본다
scene.add(player);

const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const limit = n / 2 - cfg.player.radius;
const camTarget = new THREE.Vector3();
const timer = new THREE.Timer();
let frames = 0, fpsTime = 0;
Object.assign(window, { game: { player } });

renderer.setAnimationLoop((t) => {
  timer.update(t);
  const dt = Math.min(timer.getDelta(), 0.1);
  const input = {
    x: +keys.has('KeyD') - +keys.has('KeyA'),
    z: +keys.has('KeyS') - +keys.has('KeyW'),
  };
  const p = step(player.position, input, dt, cfg.player.speed, limit);
  player.position.x = p.x;
  player.position.z = p.z;
  if (input.x || input.z) {
    const yaw = Math.atan2(input.x, input.z);
    const diff = Math.atan2(Math.sin(yaw - player.rotation.y), Math.cos(yaw - player.rotation.y));
    player.rotation.y += diff * Math.min(1, cfg.player.turnSpeed * dt);
  }

  // 3인칭: 캐릭터 뒤, 오른쪽 어깨 쪽에서 따라간다
  camTarget.set(player.position.x + cfg.camera.shoulder, cfg.camera.height, player.position.z + cfg.camera.distance);
  camera.position.lerp(camTarget, Math.min(1, cfg.camera.follow * dt));
  camera.lookAt(camera.position.x, cfg.camera.lookHeight, camera.position.z - cfg.camera.distance);

  frames++;
  fpsTime += dt;
  if (fpsTime >= 1) {
    fpsEl.textContent = `${ko.fps} ${Math.round(frames / fpsTime)}`;
    frames = fpsTime = 0;
  }
  renderer.render(scene, camera);
});
