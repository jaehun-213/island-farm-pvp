import * as THREE from 'three';
import ko from '../../lang/ko.json';
import palette from '../../data/palette.json';
import cfg from '../../data/scene.json';
import parts from '../../data/character.json';
import crops from '../../data/crops.json';
import farmCfg from '../../data/farm.json';
import fishCfg from '../../data/fish.json';
import shopCfg from '../../data/shop.json';
import { step } from '../../shared/move';
import { rollFish, waitSeconds } from '../../shared/fish';
import { buyRod, buySeed, sellAll, sellPrice } from '../../shared/shop';
import { type CropId, type Farm, expand, harvest, newFarm, plant, plow, stageOf, tileCoords } from '../../shared/farm';

declare const __VERSION__: string;
type Color = keyof typeof palette;
type Part = { shape: string; color: string; size: number[]; pos: number[] };

document.title = ko.title;
document.getElementById('title')!.textContent = ko.title;
document.getElementById('version')!.textContent = `${ko.version} ${__VERSION__}`;
document.getElementById('help')!.textContent = ko.help;
const fpsEl = document.getElementById('fps')!;
const statusEl = document.getElementById('status')!;
const barEl = document.getElementById('bar')!;
const zoneEl = document.getElementById('zone')!;
const markerEl = document.getElementById('marker')!;
const shopEl = document.getElementById('shop')!;
shopEl.style.background = palette.light;
shopEl.style.color = palette.eye;
barEl.style.background = palette.shoe;
barEl.style.borderColor = palette.light;
zoneEl.style.background = palette.grass;
markerEl.style.background = palette.light;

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

const tileGeo = new THREE.BoxGeometry(0.96, 0.2, 0.96);
const island = new THREE.Group();
scene.add(island);
const water = mesh(new THREE.PlaneGeometry(cfg.waterSize, cfg.waterSize), 'water', 0, cfg.waterLevel, 0);
water.rotation.x = -Math.PI / 2;
water.castShadow = false;
scene.add(water);

// 캐릭터·작물 모양: data/*.json의 상자·공·원뿔 조각을 모은 것
const geos: Record<string, THREE.BufferGeometry> = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.IcosahedronGeometry(1, 1),
  cone: new THREE.ConeGeometry(1, 1, 6),
};
const build = (list: Part[]) => {
  const g = new THREE.Group();
  for (const p of list) {
    const m = mesh(geos[p.shape], p.color as Color, ...(p.pos as [number, number, number]));
    m.scale.fromArray(p.size);
    g.add(m);
  }
  return g;
};
const player = build(parts); // 키 1.8m
player.rotation.y = Math.PI; // 처음엔 카메라 반대쪽(앞)을 본다
scene.add(player);

// 밭: 브라우저에 저장. 심은 시각을 저장하므로 닫아 둔 동안에도 자란다
const SAVE_KEY = 'island-farm';
const loadFarm = (): Farm => {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '');
    if (d.version === farmCfg.saveVersion) return { rod: 0, land: 0, seeds: {}, ...d.farm };
  } catch {}
  return newFarm(Date.now());
};
const farm = loadFarm();
const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify({ version: farmCfg.saveVersion, farm }));
save();
const cropIds = Object.keys(crops) as CropId[];
let seed: CropId = cropIds[0];
const cropModels: { key: string; group: THREE.Group }[] = [];
const stall = build(shopCfg.stall);
scene.add(stall);

// 섬: 모래 받침 위 1m 잔디 칸 n x n, 주변은 물. 밭이 넓어지면 섬도 커진다(밭 둘레 + 1칸)
let coords: [number, number][] = [], n = 0, limit = 0;
const layout = () => {
  coords = tileCoords(farm.tiles.length);
  const ring = Math.max(...coords.map(([x, z]) => Math.max(Math.abs(x), Math.abs(z))));
  n = Math.max(cfg.islandSize, ring * 2 + 3);
  limit = n / 2 - cfg.player.radius;
  const farmSet = new Set(coords.map(String));
  const base = n + cfg.sandMargin * 2;
  island.clear();
  island.add(mesh(new THREE.BoxGeometry(base, cfg.islandDepth, base), 'sand', 0, -cfg.islandDepth / 2 - 0.1, 0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const [x, z] = [i - (n - 1) / 2, j - (n - 1) / 2];
      island.add(mesh(tileGeo, farmSet.has(`${x},${z}`) ? 'dirt' : (i + j) % 2 ? 'grass' : 'grassDark', x, -0.1, z));
    }
  stall.position.set(-(n - 1) / 2, 0, -(n - 1) / 2); // 섬 왼쪽 위 모서리
  while (cropModels.length < coords.length) {
    const group = new THREE.Group();
    const [x, z] = coords[cropModels.length];
    group.position.set(x, 0, z);
    scene.add(group);
    cropModels.push({ key: '', group });
  }
};
layout();
const tileUnder = () => {
  const [x, z] = [Math.round(player.position.x), Math.round(player.position.z)];
  return coords.findIndex((c) => c[0] === x && c[1] === z);
};

// 낚시: 대기(wait초) → 입질(막대가 오가는 동안 F로 초록 칸 맞히기)
const names: Record<string, string> = { ...ko.crops, ...ko.fish };
let fishing: { wait: number } | { pos: number; dir: number; zone: number } | null = null;
let message = '', messageLeft = 0;
// 낚시 모습: 손에 든 낚싯대, 끝에서 찌까지 줄, 물에 뜬 찌, 물보라 알갱이
const fx = fishCfg.effects;
const rod = mesh(geos.box, 'hair');
rod.scale.set(0.04, fx.rodLength, 0.04);
rod.position.y = fx.rodLength / 2;
const rodPivot = new THREE.Group();
rodPivot.position.set(-0.33, 0.6, 0.1); // 오른손
rodPivot.rotation.x = Math.PI / 4;
rodPivot.add(rod);
const rodTip = new THREE.Object3D();
rodTip.position.y = fx.rodLength;
rodPivot.add(rodTip);
player.add(rodPivot);
const bobber = mesh(geos.ball, 'shirt');
bobber.scale.setScalar(fx.bobberSize);
scene.add(bobber);
const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: palette.light }));
scene.add(line);
const drops = Array.from({ length: fx.splashCount }, () => {
  const d = mesh(geos.ball, 'light');
  d.scale.setScalar(fx.splashSize);
  d.visible = false;
  scene.add(d);
  return { mesh: d, vel: new THREE.Vector3() };
});
const splash = (at: THREE.Vector3) => drops.forEach((d, k) => {
  const a = (k / drops.length) * Math.PI * 2;
  d.mesh.position.copy(at);
  d.vel.set(Math.cos(a), 2, Math.sin(a)).multiplyScalar(fx.splashSpeed / 2);
  d.mesh.visible = true;
});
const atWaterEdge = () => Math.max(Math.abs(player.position.x), Math.abs(player.position.z)) >= limit - fishCfg.edge;
const pressFish = () => {
  if (!fishing) {
    if (!atWaterEdge()) return;
    // 가까운 물 쪽을 보고 찌를 던진다
    const { x, z } = player.position;
    const out = Math.abs(x) > Math.abs(z) ? new THREE.Vector3(Math.sign(x), 0, 0) : new THREE.Vector3(0, 0, Math.sign(z));
    player.rotation.y = Math.atan2(out.x, out.z);
    bobber.position.copy(player.position).addScaledVector(out, fx.castDistance).setY(cfg.waterLevel);
    fishing = { wait: waitSeconds(Math.random(), farm.rod) };
    return;
  }
  if (!('pos' in fishing)) return;
  if (fishing.pos >= fishing.zone && fishing.pos <= fishing.zone + fishCfg.zoneWidth) {
    splash(bobber.position);
    const id = rollFish(Math.random(), farm.rod);
    farm.inventory[id] = (farm.inventory[id] ?? 0) + 1;
    save();
    message = `${ko.fishCaught} ${names[id]}`;
  } else message = ko.fishMissed;
  messageLeft = fishCfg.messageSeconds;
  fishing = null;
};

// 상점: 섬 구석 가판대 앞에서 E. 팔기·사기 결과는 shared/shop.ts가 계산한다
const nearStall = () => Math.hypot(player.position.x - stall.position.x, player.position.z - stall.position.z) < shopCfg.range;
const won = (n: number) => `${n.toLocaleString()}${ko.won}`;
const row = (label: string, button: string, ok: boolean, act: () => unknown) => {
  const div = document.createElement('div');
  div.className = 'row';
  div.textContent = label;
  const b = document.createElement('button');
  b.textContent = button;
  b.disabled = !ok;
  b.onclick = () => {
    act();
    save();
    renderShop();
  };
  div.append(b);
  return div;
};
const renderShop = () => {
  const title = document.createElement('h3');
  title.textContent = `${ko.shopTitle} · ${ko.money} ${won(farm.money)}`;
  const sellTitle = document.createElement('h4');
  sellTitle.textContent = ko.sell;
  const buyTitle = document.createElement('h4');
  buyTitle.textContent = ko.buy;
  const next = fishCfg.rods[farm.rod + 1];
  const landCost = farmCfg.expandCosts[farm.land];
  shopEl.replaceChildren(
    title,
    sellTitle,
    ...Object.entries(farm.inventory).filter(([, c]) => c > 0).map(([id, c]) =>
      row(`${names[id]} ${c}${ko.count} × ${won(sellPrice(id))}`, ko.sellAll, true, () => sellAll(farm, id))),
    buyTitle,
    ...cropIds.map((c) => row(`${ko.crops[c]} ${ko.seed} (${farm.seeds[c] ?? 0}${ko.count}) ${won(crops[c].seedPrice)}`, ko.buy, farm.money >= crops[c].seedPrice, () => buySeed(farm, c))),
    next ? row(`${ko.rod} ${farm.rod + 2}${ko.rodLevel} ${won(next.price)}`, ko.buy, farm.money >= next.price, () => buyRod(farm))
      : row(`${ko.rod} ${ko.maxRod}`, ko.buy, false, () => 0),
    landCost !== undefined
      ? row(`${ko.land} ${farm.land + 1}${ko.rodLevel} (+${farmCfg.expandTiles}${ko.tile}) ${won(landCost)}`, ko.buy, farm.money >= landCost, () => expand(farm) && layout())
      : row(`${ko.land} ${ko.maxRod}`, ko.buy, false, () => 0),
    row('', ko.close, true, () => (shopEl.hidden = true)),
  );
};

const keys = new Set<string>();
// 키보드와 화면 버튼이 같은 함수를 부른다
const press = (code: string) => {
  if (code === 'KeyE' && (!shopEl.hidden || nearStall())) {
    shopEl.hidden = !shopEl.hidden;
    fishing = null;
    return renderShop();
  }
  if (!shopEl.hidden) return;
  if (code === 'KeyF') return pressFish();
  const i = tileUnder();
  const digit = cropIds[+code.replace('Digit', '') - 1];
  if (digit) seed = digit;
  else if (i < 0) return;
  else if (code === 'KeyE' && (harvest(farm, i, Date.now()) || plant(farm, i, seed, Date.now()))) save();
  else if (code === 'KeyR' && plow(farm, i)) save();
};
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (!e.repeat) press(e.code);
});

// 핸드폰: 왼쪽 아래 조이스틱(누른 곳에서 끄는 방향으로 이동), 오른쪽 아래 버튼
const stick = { x: 0, z: 0 };
const padEl = document.getElementById('pad')!;
const knobEl = document.getElementById('knob')!;
padEl.style.borderColor = knobEl.style.background = palette.light;
const padMove = (e: PointerEvent) => {
  const rect = padEl.getBoundingClientRect();
  const r = rect.width / 2;
  let [dx, dz] = [e.clientX - rect.left - r, e.clientY - rect.top - r];
  const len = Math.hypot(dx, dz);
  if (len > r) [dx, dz] = [(dx / len) * r, (dz / len) * r];
  knobEl.style.transform = `translate(${dx}px, ${dz}px)`;
  [stick.x, stick.z] = len < r * cfg.touch.deadZone ? [0, 0] : [dx / r, dz / r];
};
const padEnd = () => {
  stick.x = stick.z = 0;
  knobEl.style.transform = '';
};
padEl.addEventListener('pointerdown', (e) => {
  padEl.setPointerCapture(e.pointerId);
  padMove(e);
});
padEl.addEventListener('pointermove', (e) => padEl.hasPointerCapture(e.pointerId) && padMove(e));
padEl.addEventListener('pointerup', padEnd);
padEl.addEventListener('pointercancel', padEnd);
document.querySelectorAll<HTMLButtonElement>('#buttons button').forEach((b) => {
  b.style.background = palette.light;
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    press(b.dataset.code!);
  });
});
const isTouch = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches;
document.getElementById('touch')!.hidden = !isTouch;

// 핸드폰은 가로로만: 세로면 안내 화면이 게임을 덮는다. 버튼을 누르면 되는 기기는 전체 화면 + 가로 고정
const rotateEl = document.getElementById('rotate')!;
const portrait = matchMedia('(orientation: portrait)');
rotateEl.style.background = palette.sky;
rotateEl.style.color = palette.eye;
document.getElementById('rotateText')!.textContent = ko.rotate;
const startBtn = document.getElementById('rotateStart')!;
startBtn.textContent = ko.rotateStart;
startBtn.style.background = palette.light;
startBtn.onclick = async () => {
  try {
    await document.documentElement.requestFullscreen();
    await (screen.orientation as ScreenOrientation & { lock(o: string): Promise<void> }).lock('landscape');
  } catch {} // 아이폰 등 고정을 못 하는 기기는 직접 돌리면 된다
};
const checkRotate = () => (rotateEl.hidden = !(isTouch && portrait.matches));
portrait.addEventListener('change', checkRotate);
checkRotate();
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const camTarget = new THREE.Vector3();
const timer = new THREE.Timer();
let frames = 0, fpsTime = 0;
Object.assign(window, { game: { player, farm, stageOf, fishing: () => fishing } });

renderer.setAnimationLoop((t) => {
  timer.update(t);
  const dt = Math.min(timer.getDelta(), 0.1);
  const move = shopEl.hidden ? 1 : 0;
  const input = {
    x: (+keys.has('KeyD') - +keys.has('KeyA') || stick.x) * move,
    z: (+keys.has('KeyS') - +keys.has('KeyW') || stick.z) * move,
  };
  const p = step(player.position, input, dt, cfg.player.speed, limit);
  player.position.x = p.x;
  player.position.z = p.z;
  if (input.x || input.z) {
    fishing = null;
    const yaw = Math.atan2(input.x, input.z);
    const diff = Math.atan2(Math.sin(yaw - player.rotation.y), Math.cos(yaw - player.rotation.y));
    player.rotation.y += diff * Math.min(1, cfg.player.turnSpeed * dt);
  }

  // 3인칭: 캐릭터 뒤, 오른쪽 어깨 쪽에서 따라간다
  camTarget.set(player.position.x + cfg.camera.shoulder, cfg.camera.height, player.position.z + cfg.camera.distance);
  camera.position.lerp(camTarget, Math.min(1, cfg.camera.follow * dt));
  camera.lookAt(camera.position.x, cfg.camera.lookHeight, camera.position.z - cfg.camera.distance);

  const now = Date.now();
  farm.tiles.forEach((tile, i) => {
    const stage = stageOf(tile, now);
    const key = tile ? `${tile.crop}${stage}` : '';
    const c = cropModels[i];
    if (c.key === key) return;
    c.key = key;
    c.group.clear();
    if (tile) c.group.add(build(stage === 2 ? crops[tile.crop].ripe : farmCfg.stages[stage]));
  });
  if (fishing && 'wait' in fishing && (fishing.wait -= dt) <= 0)
  {
    fishing = { pos: 0, dir: 1, zone: Math.random() * (1 - fishCfg.zoneWidth) };
    splash(bobber.position);
  }
  if (fishing && 'pos' in fishing) {
    fishing.pos += fishing.dir * fishCfg.barSpeed * dt;
    if (fishing.pos > 1 || fishing.pos < 0) fishing.dir *= -1;
    fishing.pos = Math.max(0, Math.min(1, fishing.pos));
    zoneEl.style.left = `${fishing.zone * 100}%`;
    zoneEl.style.width = `${fishCfg.zoneWidth * 100}%`;
    markerEl.style.left = `${fishing.pos * 100}%`;
  }
  barEl.hidden = !(fishing && 'pos' in fishing);
  rodPivot.visible = bobber.visible = line.visible = !!fishing;
  if (fishing) {
    // 입질 중엔 찌가 위아래로 빠르게 까딱인다
    bobber.position.y = cfg.waterLevel - ('pos' in fishing ? Math.abs(Math.sin(now / 1000 * fx.bobSpeed)) * fx.bobDepth : 0);
    player.updateMatrixWorld();
    line.geometry.setFromPoints([rodTip.getWorldPosition(new THREE.Vector3()), bobber.position]);
  }
  for (const d of drops) {
    if (!d.mesh.visible) continue;
    d.vel.y -= fx.gravity * dt;
    d.mesh.position.addScaledVector(d.vel, dt);
    d.mesh.visible = d.mesh.position.y > cfg.waterLevel;
  }
  messageLeft -= dt;

  const i = tileUnder();
  const st = stageOf(farm.tiles[i], now);
  const hint = fishing ? ('pos' in fishing ? ko.fishBite : ko.fishWaiting)
    : messageLeft > 0 ? message
    : nearStall() ? ko.hintShop
    : i >= 0 ? (st === 2 ? ko.hintHarvest : st < 0 ? (farm.seeds[seed] ? ko.hintPlant : ko.noSeed) : `${ko.hintGrowing} · ${ko.hintPlow}`)
    : atWaterEdge() ? ko.hintFish : '';
  const bag = Object.entries(farm.inventory).filter(([, c]) => c > 0).map(([id, c]) => `${names[id]} ${c}`).join(' · ');
  statusEl.textContent = `${ko.money} ${farm.money}${ko.won} · ${ko.seed} ${ko.crops[seed]} ${farm.seeds[seed] ?? 0}${ko.count} · ${ko.bag} ${bag}\n${hint}`;

  frames++;
  fpsTime += dt;
  if (fpsTime >= 1) {
    fpsEl.textContent = `${ko.fps} ${Math.round(frames / fpsTime)}`;
    frames = fpsTime = 0;
  }
  renderer.render(scene, camera);
});
