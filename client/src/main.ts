import * as THREE from 'three';
import { LITE, std } from './look/lite';
import ko from '../../lang/ko.json';
import palette from '../../data/palette.json';
import cfg from '../../data/scene.json';
import look from '../../data/look.json';
import crops from '../../data/crops.json';
import farmCfg from '../../data/farm.json';
import fishCfg from '../../data/fish.json';
import shopCfg from '../../data/shop.json';
import { step } from '../../shared/move';
import { rollFish, waitSeconds } from '../../shared/fish';
import { buyRod, buySeed, sellAll, sellPrice } from '../../shared/shop';
import { type CropId, type Farm, expand, islandSize, harvest, newFarm, plant, plow, secondsLeft, stageOf, tileCoords } from '../../shared/farm';
import { join, patternTexture, shared, solid, sunDir } from './look/common';
import { createSky } from './look/sky';
import { createWater } from './look/water';
import { createFarIslands, createLand, type Shape } from './look/land';
import { createGulls, cropModel, cropPrize, soilGeometry, soilMaterial, stallModel } from './look/models';
import { createSail } from './look/props';
import { createMotes, createPuffs, createSound } from './look/fx';
import { type Armor, createPlayer, fishModel, type Weapon } from './look/character';
import { createView, pickLevel } from './look/view';

declare const __VERSION__: string;
type Color = keyof typeof palette;

document.title = ko.title;
document.getElementById('title')!.textContent = ko.title;
document.getElementById('version')!.textContent = `${ko.version} ${__VERSION__}`;
document.getElementById('help')!.textContent = ko.help;
const fpsEl = document.getElementById('fps')!;
const barEl = document.getElementById('bar')!;
const zoneEl = document.getElementById('zone')!;
const markerEl = document.getElementById('marker')!;
const shopEl = document.getElementById('shop')!;
const setText = (id: string, text: string) => {
  const el = document.getElementById(id)!;
  if (el.textContent !== text) el.textContent = text;
};

const renderer = new THREE.WebGLRenderer({ antialias: !LITE, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(cfg.camera.fov, innerWidth / innerHeight, 0.1, 2000);

const pattern = patternTexture();
const first = look.quality[pickLevel(renderer).level];
const sky = createSky(renderer, scene, first);
const water = createWater(cfg.waterLevel, sky.uniforms, pattern, first.detail);
scene.add(water.mesh);
createFarIslands(scene, first.detail);
const flyGulls = createGulls(scene);
const moveSail = createSail(scene);
const puffs = createPuffs(scene);
createMotes(scene, first.post ? 130 : 40);
const sound = createSound();
scene.fog = new THREE.FogExp2(0x88b4d4, look.haze);

const sun = new THREE.DirectionalLight(new THREE.Color().fromArray(look.sunColor), look.sunPower);
sun.castShadow = true;
sun.shadow.normalBias = cfg.light.normalBias;
sun.shadow.bias = -0.0004;
sun.shadow.radius = 2.5;
Object.assign(sun.shadow.camera, { left: -cfg.light.shadowExtent, right: cfg.light.shadowExtent, top: cfg.light.shadowExtent, bottom: -cfg.light.shadowExtent, near: 1, far: 50 });
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0xd8e4ff, look.fillPower); // 역광이라 어두운 앞면을 살려 주는 보조 조명
fill.position.set(0.5, 0.7, 1);
scene.add(fill);
if (LITE) scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x8a8060, 1.5)); // 가벼운 모드에는 하늘빛 주변광이 없어 대신한다
for (const l of [sun, fill]) l.layers.enable(1);

const flat = new Map<Color, THREE.MeshStandardMaterial>();
const mesh = (geo: THREE.BufferGeometry, c: Color) => {
  if (!flat.has(c)) flat.set(c, std({ color: palette[c], roughness: 0.5 }));
  const m = new THREE.Mesh(geo, flat.get(c)!);
  m.castShadow = m.receiveShadow = true;
  return m;
};
const geos = { box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(1, 14, 10) };
const { root: player, animate, play } = createPlayer(scene); // 키 1.8m
// 그림자를 끈 화질(최저)에서도 캐릭터가 떠 보이지 않게 발밑에 둥근 그림자를 깐다
const blob = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: look.blob.opacity }));
  m.rotation.x = -Math.PI / 2;
  m.scale.setScalar(look.blob.size);
  m.renderOrder = 1;
  scene.add(m);
  return m;
})();
player.rotation.y = Math.PI; // 처음엔 카메라 반대쪽(앞)을 본다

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
const save = () => {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: farmCfg.saveVersion, farm }));
  } catch {} // 저장이 막힌 브라우저에서도 게임은 된다
};
save();
const cropIds = Object.keys(crops) as CropId[];
let seed: CropId = cropIds[0];
const cropModels: { key: string; group: THREE.Group; pop: number }[] = [];
const stall = stallModel();
stall.layers.enable(1);
scene.add(stall);

// 섬: 걷는 땅 n x n, 주변은 모래사장과 물. 땅을 살 때마다 섬도 커지고, 구조물은 바깥으로 밀려난다
const land = createLand(scene, pattern, cfg.waterLevel, first.detail);
let coords: [number, number][] = [], n = 0, limit = 0;
let shape: Shape;
let wetRocks: THREE.Vector3[] = [], blockers: THREE.Object3D[] = [];
let soil: THREE.InstancedMesh | null = null;
const soilGeo = soilGeometry();
let landSize = 1, landTex: THREE.Texture;
const layout = () => {
  coords = tileCoords(farm.tiles.length);
  n = islandSize(coords.length);
  limit = n / 2 - cfg.player.radius;
  const farmSet = new Set(coords.map(String));
  stall.position.set(-(n - 1) / 2, 0, -(n - 1) / 2); // 섬 왼쪽 위 모서리
  const made = land.rebuild(n, (x, z) => farmSet.has(`${Math.round(x)},${Math.round(z)}`), stall.position);
  shape = made.shape;
  wetRocks = made.wetRocks;
  blockers = made.blockers;
  landSize = made.size;
  landTex = made.tex;
  water.setLand(landTex, landSize);
  if (soil) scene.remove(soil), soil.dispose();
  soil = new THREE.InstancedMesh(soilGeo, soilMaterial, coords.length);
  coords.forEach(([x, z], i) => soil!.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, z)));
  soil.receiveShadow = true;
  scene.add(soil);
  while (cropModels.length < coords.length) {
    const group = new THREE.Group();
    const [x, z] = coords[cropModels.length];
    group.position.set(x, 0, z);
    scene.add(group);
    cropModels.push({ key: '', group, pop: 1 });
  }
};
layout();

// 땅을 산 순간: 카메라가 올라가고, 섬이 넓어진 뒤 새 흙칸이 하나씩 솟는다
const g = cfg.grow;
const smooth = THREE.MathUtils.smoothstep;
let growing: { at: number; from: number; old: number; stall: THREE.Vector3; done: number; skip: boolean } | null = null;
const growIsland = () => {
  const [from, old, at] = [n, coords.length, stall.position.clone()];
  layout();
  growing = { at: 0, from, old, stall: at, done: old, skip: true };
  document.body.classList.add('growing');
  showGrow(0);
};
const showGrow = (dt: number) => {
  if (!growing) return 0;
  // 섬을 새로 짓느라 걸린 시간은 장면 시간에 넣지 않는다(느린 PC에서 장면이 통째로 건너뛰어지던 문제)
  if (growing.skip) [dt, growing.skip] = [0, false];
  growing.at = Math.min(1, growing.at + dt / g.seconds);
  const { at, from, old } = growing;
  const swell = smooth(at, g.swellFrom, g.swellTo);
  const k = 1 - (1 - from / n) * (1 - swell);
  land.stretch(k);
  water.setLand(landTex, landSize * k);
  stall.position.lerpVectors(growing.stall, new THREE.Vector3(-(n - 1) / 2, 0, -(n - 1) / 2), swell);
  const m = new THREE.Matrix4();
  for (let i = old; i < coords.length; i++) {
    const up = THREE.MathUtils.clamp((at - g.tileFrom - (i - old) * g.tileStep) / g.tileRise, 0, 1);
    const y = up < 1 ? -g.depth * (1 - up) + Math.sin(up * Math.PI) * 0.35 : 0;
    soil!.setMatrixAt(i, m.makeTranslation(coords[i][0], up > 0 ? y : -g.depth * 3, coords[i][1]));
    if (up === 1 && growing.done <= i) {
      growing.done = i + 1;
      dust(i);
    }
  }
  soil!.instanceMatrix.needsUpdate = true;
  if (at === 1) {
    growing = null;
    document.body.classList.remove('growing');
    findBoxes();
    return 0;
  }
  return smooth(at, 0, 0.16) * (1 - smooth(at, 0.86, 1));
};
// 심어 둔 칸: 무슨 작물인지, 몇 단계인지, 다 자랄 때까지 얼마나 남았는지
const tileHint = (tile: NonNullable<Farm['tiles'][number]>, st: number, now: number) => {
  const left = secondsLeft(tile, now);
  const name = `${ko.crops[tile.crop]} ${ko.stages[st]}`;
  return st === 2 ? `${name} · ${ko.hintHarvest}` : `${name} · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} ${ko.left} · ${ko.hintPlow}`;
};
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
const rod = solid(join([
  { g: new THREE.CylinderGeometry(0.007, 0.018, fx.rodLength, 8), c: '#8a5a30' },
  { g: new THREE.CylinderGeometry(0.024, 0.026, 0.26, 10), c: '#d9b98a', p: [0, -fx.rodLength / 2 + 0.05, 0] },
  { g: new THREE.CylinderGeometry(0.045, 0.045, 0.05, 14), c: '#3b3b3b', p: [0, -fx.rodLength / 2 + 0.24, 0.045], r: [0, 0, Math.PI / 2] },
]), std({ vertexColors: true, roughness: 0.5 }));
rod.position.y = fx.rodLength / 2;
const rodPivot = new THREE.Group();
rodPivot.position.set(0.02, 0.80, 0.36); // 두 손 사이
rodPivot.rotation.x = Math.PI / 4;
rodPivot.add(rod);
const rodTip = new THREE.Object3D();
rodTip.position.y = fx.rodLength;
rodPivot.add(rodTip);
player.add(rodPivot);
const bobber = mesh(geos.ball, 'shirt');
bobber.scale.setScalar(fx.bobberSize);
scene.add(bobber);
const floatTop = mesh(geos.ball, 'light');
floatTop.scale.setScalar(0.8);
floatTop.position.y = 0.55;
bobber.add(floatTop);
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
    bobber.position.copy(player.position).addScaledVector(out, fx.castDistance);
    // 모래사장이 넓은 곳에서는 물이 나올 때까지 더 멀리 던진다
    for (let k = 0; k < 20 && shape.height(bobber.position.x, bobber.position.z) > cfg.waterLevel - 0.35; k++) bobber.position.addScaledVector(out, 0.3);
    bobber.position.y = cfg.waterLevel;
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
    sound.splash();
    sound.caught();
    const fish = fishModel(id);
    fish.scale.setScalar(1.15);
    player.rotation.y = turn.yaw; // 카메라를 보며 자랑한다
    play('catch', fish);
    puffs.burst({ at: bobber.position, count: 60, color: '#dff4ff', size: 0.07, speed: 1.3, up: 3.1, life: 0.9, gravity: 8 });
  } else {
    message = ko.fishMissed;
    sound.missed();
    play('miss');
  }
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
    sound.coin();
    save();
    renderShop();
  };
  div.append(b);
  return div;
};
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, ...inside: (Node | string)[]) => {
  const e = document.createElement(tag);
  e.append(...inside);
  return e;
};
// 상점을 연 손가락을 뗄 때 그 자리에 나타난 물건이 사지지 않게, 상점 안에서 누르기 시작한 것만 받는다
let pressedInShop = false;
addEventListener('pointerdown', (e) => (pressedInShop = shopEl.contains(e.target as Node)), true);
shopEl.addEventListener('click', (e) => {
  if (e.detail > 0 && !pressedInShop) e.stopPropagation();
}, true);
const openShop = (open: boolean) => {
  shopEl.hidden = !open;
  document.body.classList.toggle('shopping', open);
  if (open) {
    document.exitPointerLock(); // 상점 버튼을 누를 수 있게 마우스를 풀어 준다
    fishing = null;
    padEnd();
    renderShop();
  }
};
const renderShop = () => {
  const close = el('button', ko.close);
  close.onclick = () => openShop(false);
  const next = fishCfg.rods[farm.rod + 1];
  const landCost = farmCfg.expandCosts[farm.land];
  const goods = Object.entries(farm.inventory).filter(([, c]) => c > 0).map(([id, c]) =>
    row(`${names[id]} ${c}${ko.count} × ${won(sellPrice(id))}`, ko.sellAll, true, () => sellAll(farm, id)));
  const empty = el('div', ko.nothingToSell);
  empty.className = 'empty';
  const cols = el('div',
    el('section', el('h4', ko.sell), ...(goods.length ? goods : [empty])),
    el('section', el('h4', ko.buy),
      ...cropIds.map((c) => row(`${ko.crops[c]} ${ko.seed} (${farm.seeds[c] ?? 0}${ko.count}) ${won(crops[c].seedPrice)}`, ko.buy, farm.money >= crops[c].seedPrice, () => buySeed(farm, c))),
      next ? row(`${ko.rod} ${farm.rod + 2}${ko.rodLevel} ${won(next.price)}`, ko.buy, farm.money >= next.price, () => buyRod(farm))
        : row(`${ko.rod} ${ko.maxRod}`, ko.buy, false, () => 0),
      landCost !== undefined
        ? row(`${ko.land} ${farm.land + 1}${ko.rodLevel} (+${farmCfg.expandTiles}${ko.tile}) ${won(landCost)}`, ko.buy, farm.money >= landCost, () => {
          if (expand(farm)) growIsland();
        })
        : row(`${ko.land} ${ko.maxRod}`, ko.buy, false, () => 0)));
  cols.className = 'cols';
  // 다시 그려도 보던 자리를 지킨다
  const at = [...shopEl.querySelectorAll('section')].map((x) => x.scrollTop);
  shopEl.replaceChildren(el('header', el('h3', `${ko.shopTitle} · ${ko.money} ${won(farm.money)}`), close), cols);
  shopEl.querySelectorAll('section').forEach((x, i) => (x.scrollTop = at[i] ?? 0));
};

const dust = (i: number) => {
  sound.plant();
  puffs.burst({ at: new THREE.Vector3(coords[i][0], 0.08, coords[i][1]), count: 26, color: '#8a5a36', size: 0.10, speed: 1.0, up: 1.2, life: 0.7, gravity: 4, spread: 0.7 });
};
const keys = new Set<string>();
// 키보드와 화면 버튼이 같은 함수를 부른다
const press = (code: string) => {
  if (growing && !shopEl.hidden) return; // 섬이 커지는 동안에는 상점을 닫지 않는다
  if (code === 'KeyE' && (!shopEl.hidden || nearStall())) {
    return openShop(!!shopEl.hidden);
  }
  if (!shopEl.hidden || growing) return;
  if (code === 'KeyF') return pressFish();
  const i = tileUnder();
  const digit = cropIds[+code.replace('Digit', '') - 1];
  if (digit) seed = digit;
  else if (i < 0) return;
  else if (code === 'KeyE' && harvest(farm, i, Date.now())) {
    save();
    sound.harvest();
    play('harvest', cropPrize(farm.tiles[i]!.crop));
    const at = new THREE.Vector3(coords[i][0], 0.35, coords[i][1]);
    puffs.burst({ at, count: 34, color: { wheat: '#ffd75e', carrot: '#ff9a3c', pumpkin: '#ff8a2a' }[farm.tiles[i]!.crop], size: 0.075, speed: 1.5, up: 2.6, life: 0.85, gravity: 6, spread: 0.6 });
    puffs.burst({ at, count: 14, color: '#8fcf4f', size: 0.06, speed: 1.2, up: 2.0, life: 0.8, gravity: 5, spread: 0.6 });
  } else if (code === 'KeyE' && plant(farm, i, seed, Date.now())) {
    save();
    play('plant');
    dust(i);
  } else if (code === 'KeyR' && plow(farm, i)) {
    save();
    play('plow');
    dust(i);
  }
};
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (!e.repeat) press(e.code);
});

// 핸드폰: 왼쪽 아래 조이스틱(누른 곳에서 끄는 방향으로 이동), 오른쪽 아래 버튼
const stick = { x: 0, z: 0 };
const padEl = document.getElementById('pad')!;
const knobEl = document.getElementById('knob')!;
const padMove = (e: PointerEvent) => {
  const rect = padEl.getBoundingClientRect();
  const r = rect.width / 2;
  let [dx, dz] = [e.clientX - rect.left - r, e.clientY - rect.top - r];
  if (document.documentElement.classList.contains('turn')) [dx, dz] = [dz, -dx]; // 돌린 화면 기준으로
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
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    press(b.dataset.code!);
  });
});
const isTouch = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches;
document.getElementById('touch')!.hidden = !isTouch;

// 핸드폰은 가로로만: 세로로 들고 있으면 화면 전체를 90도 돌려 가로로 보여 준다. 첫 터치에 되는 기기는 전체 화면 + 가로 고정
const portrait = matchMedia('(orientation: portrait)');
const turnScreen = () => document.documentElement.classList.toggle('turn', isTouch && portrait.matches);
turnScreen();
// 휴대폰은 손가락을 뗄 때만 전체 화면을 허락하므로 pointerup에서 요청하고, 될 때까지 다음 터치에 다시 해 본다
const page = document.documentElement as HTMLElement & { webkitRequestFullscreen?(): Promise<void> };
const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
// 앱 안에서 연 화면(카카오톡·Claude 앱 등)은 전체 화면 요청이 '성공'해도 실제로는 주소창이 남는다. 화면 크기로 진짜인지 본다
const reallyFull = () => {
  const r = cfg.touch.fullRatio;
  return !!document.fullscreenElement
    && Math.min(innerWidth, innerHeight) >= Math.min(screen.width, screen.height) * r
    && Math.max(innerWidth, innerHeight) >= Math.max(screen.width, screen.height) * r;
};
const goFull = async (): Promise<'ok' | 'fail' | 'fake'> => {
  try {
    await (page.requestFullscreen ? page.requestFullscreen({ navigationUI: 'hide' }) : page.webkitRequestFullscreen!());
  } catch {
    return 'fail';
  }
  await new Promise((done) => setTimeout(done, cfg.touch.fullCheckMs)); // 화면 크기가 바뀔 때까지 기다린다
  if (!reallyFull()) {
    document.exitFullscreen().catch(() => {});
    return 'fake';
  }
  try {
    await (screen.orientation as ScreenOrientation & { lock(o: string): Promise<void> }).lock('landscape');
  } catch {} // 가로 고정이 안 되는 기기는 돌린 화면 그대로
  return 'ok';
};
const fullEl = document.getElementById('full')!;
fullEl.textContent = ko.full;
fullEl.hidden = installed;
const firstTouch = async (e: Event) => {
  if (e.target === fullEl || document.fullscreenElement) return removeEventListener('pointerup', firstTouch);
  const got = await goFull();
  if (got === 'fake') [message, messageLeft] = [ko.fullBlocked, 5];
  if (got !== 'fail') removeEventListener('pointerup', firstTouch);
};
if (!installed) addEventListener('pointerup', firstTouch);
fullEl.onclick = async () => {
  fullEl.blur();
  if (reallyFull()) return void document.exitFullscreen();
  if (await goFull() !== 'ok') [message, messageLeft] = [ko.fullBlocked, 5];
};
const fullLabel = () => (fullEl.textContent = reallyFull() ? ko.fullOff : ko.full);
document.addEventListener('fullscreenchange', fullLabel);
addEventListener('resize', fullLabel);
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const qualityEl = document.getElementById('quality')!;
const view = createView(renderer, scene, camera, (l) => {
  const q = look.quality[l];
  qualityEl.textContent = `${ko.graphics}: ${ko.quality[l]}`;
  sun.castShadow = q.shadow > 0;
  blob.visible = !sun.castShadow;
  sun.shadow.mapSize.setScalar(q.shadow || 1);
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
  land.setGrass(q.grass);
}, water);
const soundEl = document.getElementById('sound')!;
soundEl.textContent = `${ko.sound}: ${ko.on}`;
soundEl.onclick = () => {
  soundEl.textContent = `${ko.sound}: ${sound.toggle() ? ko.on : ko.off}`;
  soundEl.blur();
};
addEventListener('pointerdown', sound.start);
addEventListener('keydown', sound.start);
qualityEl.onclick = () => {
  view.cycle();
  qualityEl.blur();
};
const fit = () => {
  turnScreen();
  const [w, h] = [document.body.clientWidth, document.body.clientHeight];
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  view.resize(w, h);
};
view.apply();
new ResizeObserver(fit).observe(document.body); // 전체 화면이 되거나 주소창이 사라질 때도 꽉 채운다
addEventListener('resize', fit);
fit();

// 아래쪽 씨앗 칸: 눌러도 고를 수 있다
const slots = cropIds.map((c, i) => {
  const b = document.createElement('button');
  b.className = 'slot';
  b.innerHTML = '<i></i><svg viewBox="0 0 32 32" aria-hidden="true"></svg><b></b>';
  b.querySelector('i')!.textContent = String(i + 1);
  b.querySelector('svg')!.innerHTML = {
    wheat: '<path d="M16 30V10" stroke="#b9862c" stroke-width="2"/><g fill="#f5c84c"><ellipse cx="16" cy="6" rx="3" ry="4.5"/><ellipse cx="11.5" cy="11" rx="2.6" ry="4.4" transform="rotate(-28 11.5 11)"/><ellipse cx="20.5" cy="11" rx="2.6" ry="4.4" transform="rotate(28 20.5 11)"/><ellipse cx="11.5" cy="18" rx="2.6" ry="4.4" transform="rotate(-28 11.5 18)"/><ellipse cx="20.5" cy="18" rx="2.6" ry="4.4" transform="rotate(28 20.5 18)"/></g>',
    carrot: '<path d="M16 11C13 4 9 4 8 5c1 4 5 6 8 6zm0 0c0-6 0-8 1-9 2 2 1 6-1 9zm0 0c3-7 7-7 8-6-1 4-5 6-8 6z" fill="#7cc95a"/><path d="M9 13c2-3 12-3 14 0 1 5-4 14-7 17-3-3-8-12-7-17z" fill="#f08a24"/><path d="M11 17h4M17 21h3" stroke="#c9620f" stroke-width="1.5"/>',
    pumpkin: '<path d="M15 10c0-4 1-6 4-7l1 2c-2 1-2 3-2 5z" fill="#5aa845"/><ellipse cx="9.5" cy="19" rx="7" ry="8.5" fill="#d96f14"/><ellipse cx="22.5" cy="19" rx="7" ry="8.5" fill="#d96f14"/><ellipse cx="16" cy="19" rx="6.5" ry="9.5" fill="#f08a24"/>',
  }[c];
  b.setAttribute('aria-label', `${ko.crops[c]} ${ko.seed}`);
  b.onclick = () => {
    press(`Digit${i + 1}`);
    b.blur();
  };
  document.getElementById('slots')!.append(b);
  return b;
});

// ?lineup: 장비 3등급과 무기를 입힌 모습을 나란히 세워 본다(개발 확인용)
const lineup = new URLSearchParams(location.search).has('lineup')
  ? ([[1, 'sword', '#f2b52c'], [2, 'bow', '#4f8fe0'], [3, 'sword', '#a46be0']] as [Armor, Weapon, string][]).map(([armor, weapon, color], i) => {
    const p = createPlayer(scene, { armor, weapon, color });
    p.root.position.set((i + 1) * 0.95 - 1.9, 0, 1.4);
    return p;
  })
  : [];

const loadEl = document.getElementById('loading')!;
const loadBar = document.getElementById('loadbar')!;
let ready = 0, walked = 0, sprayIn = 1;
// 시점 돌리기: PC는 화면을 한 번 누르면 마우스가 잠겨 움직이기만 해도 돈다(Esc로 풀림). 핸드폰은 빈 화면 끌기. 방향키(←→↑↓). 휠로 거리 조절
const turn = { yaw: 0, pitch: Math.atan2(cfg.camera.height - cfg.camera.lookHeight, cfg.camera.distance), zoom: 1 };
const rotateView = (dx: number, dy: number) => {
  turn.yaw -= dx;
  turn.pitch = THREE.MathUtils.clamp(turn.pitch + dy, cfg.camera.pitchMin, cfg.camera.pitchMax);
};
const canvas = renderer.domElement;
let drag: { id: number; x: number; y: number } | null = null;
const locked = () => document.pointerLockElement === canvas;
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return void (locked() || canvas.requestPointerLock()?.catch?.(() => {}));
  if (drag) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
});
addEventListener('mousemove', (e) => locked() && rotateView(e.movementX * cfg.camera.mouseSpeed, e.movementY * cfg.camera.mouseSpeed));
canvas.addEventListener('pointermove', (e) => {
  if (drag?.id !== e.pointerId) return;
  let [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
  if (document.documentElement.classList.contains('turn')) [dx, dy] = [dy, -dx]; // 돌린 화면 기준으로
  rotateView(dx * cfg.camera.dragSpeed, dy * cfg.camera.dragSpeed);
  [drag.x, drag.y] = [e.clientX, e.clientY];
});
const dragEnd = (e: PointerEvent) => {
  if (drag?.id === e.pointerId) drag = null;
};
canvas.addEventListener('pointerup', dragEnd);
canvas.addEventListener('pointercancel', dragEnd);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  turn.zoom = THREE.MathUtils.clamp(turn.zoom * Math.exp(e.deltaY * 0.001), cfg.camera.zoomMin, cfg.camera.zoomMax);
}, { passive: false });
// 카메라와 캐릭터 사이를 오두막·가판대가 가리면 카메라를 앞으로 당긴다
let blockerList: THREE.Object3D[] = [];
const findBoxes = () => (blockerList = [stall, ...blockers]);
findBoxes();
const hitAt = new THREE.Vector3();
let lift = 0; // 가림 때문에 카메라를 위로 든 각도
const caster = new THREE.Raycaster();
const camSide = new THREE.Vector3(), camUp = new THREE.Vector3(), zero = new THREE.Vector3(), from = new THREE.Vector3();
const pivot = new THREE.Vector3(0, cfg.camera.lookHeight, 0), pivotTo = new THREE.Vector3(), back = new THREE.Vector3();
const timer = new THREE.Timer();
let frames = 0, fpsTime = 0;
Object.assign(window, { game: { player, camera, play, fishModel, lineup, farm, stageOf, turn, fishing: () => fishing, ready: () => ready === 1 } });

renderer.setAnimationLoop((t) => {
  timer.update(t);
  const real = timer.getDelta();
  const dt = Math.min(real, 0.1);
  const time = t / 1000;
  if (ready < 1) {
    ready = sky.bakeStep();
    loadBar.style.width = `${ready * 100}%`;
    if (ready === 1) loadEl.classList.add('done');
  }
  const move = shopEl.hidden && !growing ? 1 : 0;
  const held = (code: string) => +keys.has(code);
  if (move) rotateView((held('ArrowRight') - held('ArrowLeft')) * cfg.camera.keySpeed * dt, (held('ArrowUp') - held('ArrowDown')) * cfg.camera.keySpeed * 0.5 * dt);
  const side = (held('KeyD') - held('KeyA') || stick.x) * move;
  const ahead = (held('KeyS') - held('KeyW') || stick.z) * move;
  // 화면에서 보는 쪽이 앞이 되게 돌린다
  const [sinY, cosY] = [Math.sin(turn.yaw), Math.cos(turn.yaw)];
  const input = { x: side * cosY + ahead * sinY, z: ahead * cosY - side * sinY };
  const p = step(player.position, input, dt, cfg.player.speed, limit);
  player.position.x = p.x;
  player.position.z = p.z;
  if (input.x || input.z) {
    fishing = null;
    const yaw = Math.atan2(input.x, input.z);
    const diff = Math.atan2(Math.sin(yaw - player.rotation.y), Math.cos(yaw - player.rotation.y));
    player.rotation.y += diff * Math.min(1, cfg.player.turnSpeed * dt);
  }

  animate(dt, time, input.x || input.z ? 1 : 0, !!fishing, !!fishing && 'pos' in fishing);
  for (const l of lineup) l.animate(dt, time, 0, false);
  shared.uTime.value = time;
  shared.uPlayer.value.copy(player.position);
  sky.uniforms.uSpin.value = time * 0.00025;
  flyGulls(time);
  moveSail(time);
  puffs.update(dt, renderer.domElement.height * 1.0);
  if (input.x || input.z) {
    walked += dt * cfg.player.speed;
    if (walked > 0.75) {
      walked = 0;
      sound.step();
      puffs.burst({ at: player.position, count: 4, color: '#b99a6c', size: 0.07, speed: 0.5, up: 0.5, life: 0.5, gravity: 1.5 });
    }
  }
  // 바위에 부딪혀 튀는 물보라
  if ((sprayIn -= dt) < 0 && wetRocks.length) {
    sprayIn = 0.35 + Math.random() * 0.8;
    const at = wetRocks[Math.floor(Math.random() * wetRocks.length)];
    puffs.burst({ at, count: 34, color: '#eef8ff', size: 0.13, speed: 1.1, up: 2.6, life: 1.0, gravity: 5.5, spread: 0.9 });
  }
  blob.position.set(player.position.x, look.blob.lift, player.position.z);
  // 그림자는 플레이어 주변만 또렷하게
  sun.target.position.set(Math.round(player.position.x), 0, Math.round(player.position.z) - 1);
  sun.position.copy(sun.target.position).addScaledVector(sunDir, 22);

  // 3인칭: 캐릭터 뒤, 오른쪽 어깨 쪽에서 따라간다
  pivotTo.set(player.position.x + cosY * cfg.camera.shoulder, cfg.camera.lookHeight, player.position.z - sinY * cfg.camera.shoulder);
  pivot.lerp(pivotTo, Math.min(1, cfg.camera.follow * dt));
  // 뒤에 오두막·가판대가 있으면 카메라를 바짝 당기지 않고 위로 들어 넘겨 본다(바짝 당기면 화면이 캐릭터 머리로 가득 찬다)
  const full = Math.hypot(cfg.camera.distance, cfg.camera.height - cfg.camera.lookHeight) * turn.zoom;
  // 카메라 크기만큼 굵게 본다: 가운데와 상하좌우 5줄 중 가장 가까이 막힌 곳
  const clearAt = (pitch: number) => {
    back.set(sinY * Math.cos(pitch), Math.sin(pitch), cosY * Math.cos(pitch));
    camSide.set(cosY, 0, -sinY).multiplyScalar(cfg.camera.radius);
    camUp.crossVectors(back, camSide).setLength(cfg.camera.radius);
    let d = full;
    for (const o of [zero, camSide, camUp, camSide.clone().negate(), camUp.clone().negate()]) {
      caster.set(from.copy(pivot).add(o), back);
      caster.far = d;
      d = caster.intersectObjects(blockerList, true)[0]?.distance ?? d;
    }
    return d;
  };
  let want = 0;
  while (turn.pitch + want < cfg.camera.pitchMax && clearAt(turn.pitch + want) < full) want += cfg.camera.liftStep;
  lift += (Math.min(want, cfg.camera.pitchMax - turn.pitch) - lift) * Math.min(1, cfg.camera.liftSpeed * dt);
  const far = Math.max(cfg.camera.near, clearAt(turn.pitch + lift));
  camera.position.copy(pivot).addScaledVector(back, far);
  camera.position.y = Math.max(camera.position.y, cfg.camera.floor);
  const show = showGrow(real);
  if (show) {
    // 섬 전체가 들어오게 위에서 본다
    const d = (n + g.around) * g.far;
    back.set(sinY * Math.cos(g.pitch), Math.sin(g.pitch), cosY * Math.cos(g.pitch)).multiplyScalar(d);
    camera.position.lerp(back, show);
    camera.lookAt(hitAt.copy(pivot).multiplyScalar(1 - show));
  } else camera.lookAt(pivot);

  const now = Date.now();
  farm.tiles.forEach((tile, i) => {
    const stage = stageOf(tile, now);
    const key = tile ? `${tile.crop}${stage}` : '';
    const c = cropModels[i];
    if (c.key === key) return;
    c.pop = c.key ? 0 : 1;
    c.key = key;
    c.group.clear();
    if (tile) c.group.add(cropModel(tile.crop, stage));
  });
  // 자라거나 수확할 때 통통 튀는 효과
  for (const c of cropModels) if (c.pop < 1) {
    c.pop = Math.min(1, c.pop + dt * 2.2);
    const k = 1 - Math.exp(-c.pop * 6) * Math.cos(c.pop * 14);
    c.group.scale.set(2 - k, Math.max(0.05, k), 2 - k).clampScalar(0.05, 1.4);
    if (c.pop === 1) c.group.scale.setScalar(1);
  }
  if (fishing && 'wait' in fishing && (fishing.wait -= dt) <= 0)
  {
    fishing = { pos: 0, dir: 1, zone: Math.random() * (1 - fishCfg.zoneWidth) };
    splash(bobber.position);
    sound.splash();
    puffs.burst({ at: bobber.position, count: 24, color: '#dff4ff', size: 0.05, speed: 0.9, up: 1.8, life: 0.6, gravity: 7 });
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
    : i >= 0 ? (st < 0 ? (farm.seeds[seed] ? ko.hintPlant : ko.noSeed) : tileHint(farm.tiles[i]!, st, now))
    : atWaterEdge() ? ko.hintFish : '';
  const bag = Object.entries(farm.inventory).filter(([, c]) => c > 0).map(([id, c]) => `${names[id]} ${c}`).join(' · ');
  setText('money', `${ko.money} ${farm.money.toLocaleString()}${ko.won}`);
  setText('bag', bag && `${ko.bag} ${bag}`);
  setText('seed', `${ko.seed} ${ko.crops[seed]} ${farm.seeds[seed] ?? 0}${ko.count}`);
  setText('hint', shopEl.hidden ? hint : '');
  cropIds.forEach((c, k) => {
    slots[k].classList.toggle('on', c === seed);
    const count = String(farm.seeds[c] ?? 0), el = slots[k].lastElementChild!;
    if (el.textContent !== count) el.textContent = count;
  });

  frames++;
  fpsTime += real;
  if (fpsTime >= 1) {
    const fps = Math.round(frames / fpsTime);
    fpsEl.textContent = `${ko.fps} ${fps}`;
    if (ready === 1 && !document.hidden) view.report(fps);
    frames = fpsTime = 0;
  }
  view.render();
});
