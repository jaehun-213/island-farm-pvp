import { saveLink } from './carry';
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
import places from '../../data/places.json';
import { seeThrough } from '../../shared/move';
import { aimTo, armOf, eyeOf, gunOf, kickOf, sees, spreadOf, trace } from '../../shared/combat';
import { dayOf, isFriend, killReward, newRecord, noPay, waitLeft } from '../../shared/pvp';
import { type Drop, type Loot, alive as dropAlive, canEnter, dropOnDeath, mergeLoot, pickUp, receive } from '../../shared/drop';
import pvpCfg from '../../data/pvp.json';
import C from '../../data/combat.json';
import { type Block, type Dock, type PlaceId, arenaLayout, isArena, isFarm, lobbyLayout } from '../../shared/place';
import { type LandId, canOpen, cropsOf, expandCost, fieldOf, digCost, isLand, isReady, landIds, type Need, needsOf, openLand, startDig } from '../../shared/lands';
import landCfg from '../../data/lands.json';
import { deed, nextPage, pageIds, readPage, type PageId } from '../../shared/story';
import { dex, dexFrom, dexIds, fishTable, goldWidth, rollFish, waitSeconds } from '../../shared/fish';
import { buyRod, buySeed, buyShard, seedWorth, sell, sellPrice, sellSeed, shardCost, worth } from '../../shared/shop';
import { type EnchantId, bonus, costOf, cropCount, enchant, enchantOf, enchantsFor, openSlots, readSlot, refusal, strip } from '../../shared/enchant';
import { type Kind, armOfTier, buyItem, defenseOf, equipItem, isArmor, priceOf, renew, sellItem, sellPriceOf, slotOf, stats, unequip, wearing, worn } from '../../shared/items';
import weapons from '../../data/weapons.json';
import { deposit, storeGoods, storeItem, takeGoods, takeItem, withdraw } from '../../shared/bank';
import { type Item, type CropId, type Farm, type Field, expand, fixClock, islandSize, harvest, newFarm, plant, plow, secondsLeft, stageOf, tileCoords } from '../../shared/farm';
import { createDaytime } from './look/daytime';
import { discard, join, patternTexture, plopAt, safe, shared, solid, sunDir } from './look/common';
import { Crowd } from './look/crowd';
import { createSky } from './look/sky';
import { createWater } from './look/water';
import { createFarIslands, createLand, homeDecor, type Shape } from './look/land';
import { biomeDecor, coverMaterial, farmBoats, mastModel, siteModel } from './look/biomes';
import { itemIcon } from './look/icons';
import { goalOf } from '../../shared/goal';
import { deliver, nextOrders, ordersOf } from '../../shared/orders';
import { arenaDecor, lobbyClear, lobbyDecor } from './look/places';
import { type Crop, createCropField, createGulls, cropPrize, stallModel } from './look/models';
import { fieldEdge, fray, soilGeometry, soilMaterial } from './look/field';
import { boatModel, createSail } from './look/props';
import { createMotes, createPuffs } from './look/fx';
import { createSound } from './look/sound';
import { addHero, editHero, faceOf, hairsOf, heroPrice, plainFace, useHero, withSex, wornBy, type Face } from '../../shared/heroes';
import { headshot } from './look/headshot';
import heroCfg from '../../data/heroes.json';
import { type Armor, createPlayer, fishLength, fishModel, type Look } from './look/character';
import { actionOf, actions, keyed, keyName, keyOf, type Keys, rebind } from '../../shared/keys';
import { createHands } from './look/hands';
import { barnModel, towerModel, tractorModel } from './look/machines';
import { canRaise, canTower, pace, raiseTower, towerNeeds, towerTop } from '../../shared/tower';
import towerCfg from '../../data/tower.json';
import { autoHarvest, barnCap, barnCount, barnPrice, barnRoom, buyHarvester, buyTractor, canTractor, growBarn, nextAuto, putBarn, takeBarn, underTractor } from '../../shared/auto';
import autoCfg from '../../data/auto.json';
import { createKeepers } from './look/keepers';
import { between } from './look/sight';
import { createCritters, createLeaper } from './look/critters';
import { outfits } from './look/skins';
import skillCfg from '../../data/skills.json';
import { choices, gain, learn, priceOfSkill, reachable, settle, skillIds, skillOf, skillsOf, total, type Gain, type Gains, type SkillId } from '../../shared/skills';
import { buySkin, skinIds, skinOf, wearSkin, type SkinId } from '../../shared/skins';
import { createView, forgetLevel, pickLevel } from './look/view';
import { createFight } from './fight';

declare const __VERSION__: string;
type Color = keyof typeof palette;

document.title = ko.title;
// 손가락 화면이 달린 노트북은 PC로 본다(주로 쓰는 것이 마우스). 주된 입력을 잘못 알리는 핸드폰은 이름으로 가려낸다
const isTouch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
const fpsEl = document.getElementById('fps')!;
const barEl = document.getElementById('bar')!;
const zoneEl = document.getElementById('zone')!;
const markerEl = document.getElementById('marker')!;
const shopEl = document.getElementById('shop')!;
const setText = (id: string, text: string) => {
  const el = document.getElementById(id)!;
  if (el.textContent !== text) el.textContent = text;
};

const first = look.quality[pickLevel().level];
const renderer = (() => {
  try {
    return new THREE.WebGLRenderer({ antialias: !LITE && !first.post, powerPreference: 'high-performance' });
  } catch (e) {
    document.getElementById('loading')!.textContent = ko.no3d; // 3D를 못 여는 브라우저에서 불러오는 화면에 멈춰 있지 않게
    throw e;
  }
})();
// 핸드폰이 그래픽 메모리를 회수하면 화면이 검게 굳는다. 진행은 늘 저장돼 있으므로 다시 연다
renderer.domElement.addEventListener('webglcontextlost', () => {
  forgetLevel(); // 고른 화질이 기기에 벅찼을 수 있으니 다시 열 때는 기기에 맞는 화질로 시작한다
  setTimeout(() => location.reload(), 500);
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(cfg.camera.fov, innerWidth / innerHeight, 0.1, 2000);

const pattern = (shared.uPattern.value = patternTexture());
const sky = createSky(renderer, scene, first);
const water = createWater(cfg.waterLevel, sky.uniforms, pattern, first.detail);
scene.add(water.mesh);
createFarIslands(scene, first.detail);
const flyGulls = createGulls(scene);
const moveSail = createSail(scene);
const puffs = createPuffs(scene);
createMotes(scene, first.post ? 130 : 40);
const sound = createSound();
const fight = createFight(scene, camera, puffs, sound);
scene.fog = new THREE.FogExp2(0x88b4d4, look.haze);

const sun = new THREE.DirectionalLight();
sun.castShadow = true;
sun.shadow.bias = -0.0002;
Object.assign(sun.shadow.camera, { left: -cfg.light.shadowExtent, right: cfg.light.shadowExtent, top: cfg.light.shadowExtent, bottom: -cfg.light.shadowExtent, near: 1, far: 50 });
scene.add(sun, sun.target, camera); // 카메라에는 1인칭의 팔이 붙는다
const fill = new THREE.DirectionalLight(); // 역광이라 어두운 앞면을 살려 주는 보조 조명
fill.position.set(0.5, 0.7, 1);
scene.add(fill);
// 둘레 10m 밖의 그림자: 섬에 서 있는 것만(2번 층) 섬 전체 크기의 지도에 담는다. 섬에 닿거나 해가 눈에 띄게 움직였을 때만 새로 그려 거의 공짜다.
// 보조 조명은 지도를 들고 있을 뿐이고, 셰이더(surface.ts)가 해의 그림자로 읽는다
const afar = new THREE.DirectionalLight(), farShadow = fill.shadow, farFrame = farShadow.updateMatrices;
farShadow.updateMatrices = () => farFrame.call(farShadow, afar);
farShadow.autoUpdate = false;
farShadow.bias = -0.0006;
farShadow.camera.layers.set(2);
const standing = (o: THREE.Object3D) => o.traverse((c) => c.castShadow && c.layers.enable(2));
const fitFar = () => {
  const c = farShadow.camera, R = landSize / 2 - cfg.light.farLess, tall = cfg.light.farTall, up = sunDir.y, flat = Math.hypot(sunDir.x, sunDir.z);
  afar.position.copy(sunDir);
  afar.updateMatrixWorld();
  Object.assign(c, { left: -R, right: R, bottom: -R * up, top: R * up + tall * flat, near: -R * flat - tall * up, far: R * flat + 1 });
  c.updateProjectionMatrix();
  farShadow.normalBias = (4 * R) / farShadow.mapSize.x;
  farShadow.needsUpdate = true;
};
const hemi = LITE ? new THREE.HemisphereLight(0xcfe4ff, 0x8a8060, look.hemi) : null;
if (hemi) scene.add(hemi); // 가벼운 모드에는 하늘빛 주변광이 없어 대신한다
for (const l of [sun, fill]) l.layers.enable(1);
const daytime = createDaytime({ renderer, scene, sky, tone: water.tone, sun, fill, hemi });

const flat = new Map<Color, THREE.MeshStandardMaterial>();
const mesh = (geo: THREE.BufferGeometry, c: Color) => {
  if (!flat.has(c)) flat.set(c, std({ color: palette[c], roughness: 0.5 }));
  const m = new THREE.Mesh(geo, flat.get(c)!);
  m.castShadow = m.receiveShadow = true;
  return m;
};
const geos = { box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(1, 14, 10) };
// 키 1.8m. 장비를 바꾸면 dress()로 모습을 새로 만든다
let { root: player, body, animate, play, dispose, mirror, veil, pose, muzzle } = createPlayer(scene);
let hands: ReturnType<typeof createHands> | null = null; // 1인칭으로 볼 때만 만든다
const keepers = createKeepers(scene, sound.anvil);
const critters = createCritters(scene), leap = createLeaper(scene, puffs, sound.plop);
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
// 주소 뒤에 ?try=desert(volcano, polar, storm)를 붙이면 그 땅에 막 도착한 상태를 저장 없이 해 볼 수 있다
const tryLand = new URLSearchParams(location.search).get('try') ?? '', trying = isLand(tryLand) && tryLand !== 'home';
// 안드로이드 설치 앱(app/)에서 열렸는지. 크롬에서 넘겨받은 진행은 앱이 주소 뒤 #save=에 붙여 준다
const inApp = navigator.userAgent.includes('IslandStakesApp');
if (inApp && location.hash.startsWith('#save=')) {
  try {
    const d = decodeURIComponent(location.hash.slice(6));
    if (JSON.parse(d).farm) localStorage.setItem(SAVE_KEY, d);
  } catch {} // 깨진 진행은 받지 않는다
  history.replaceState(null, '', location.pathname);
}
const loadFarm = (): Farm => {
  if (trying) {
    const f = newFarm(Date.now());
    [f.land, f.money, f.story.seen] = [3, 5e6, ['wake', 'ship']];
    for (const id of landIds.slice(1, landIds.indexOf(tryLand) + 1) as Exclude<LandId, 'home'>[]) f.fields[id] = { land: id === tryLand ? 0 : 3, readyAt: id === tryLand ? null : 0, tiles: Array(9).fill(null) };
    return f;
  }
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '');
    if (d.version === farmCfg.saveVersion) return { rod: 0, land: 0, seeds: {}, bank: 0, items: [], storage: { items: [], goods: {} }, story: { seen: [], deeds: [] }, fields: {}, equip: {}, pvp: newRecord(), tractor: false, harvester: null, barn: {}, barnUps: 0, tower: 0, orders: { slot: 0, done: [] }, shards: { day: '', n: 0 }, skins: [], skin: null, heroes: [], hero: 0, settled: false, caught: dexFrom(d.farm.inventory, d.farm.storage?.goods ?? {}), ...d.farm };
  } catch {}
  return newFarm(Date.now());
};
const farm = fixClock(renew(loadFarm()), Date.now());
const refund = settle(farm); // 스킨·인챈트에서 능력으로 옮기며 돌려준 것
// 지금 있는 장소. 내 섬 말고는 밭·가판대를 숨기고 그 장소의 섬을 새로 짓는다
let place: PlaceId = 'home';
let gearLook: Look = {};
let draft: { k: number; name: string; face: Face } | null = null; // 만들거나 고치는 중인 캐릭터. k가 -1이면 새로 만드는 것
const dress = () => {
  const was = JSON.stringify(gearLook), s = stats(farm), outfit = farm.skin && !draft ? outfits[farm.skin] : undefined; // 만드는 동안에는 머리 모양이 보이게 옷과 투구를 벗긴다
  // 스킨을 입으면 결투장 밖에서는 갑옷 대신 스킨 모습을 보여 준다. 결투장에서는 서로 장비를 알아보게 갑옷이 보인다
  gearLook = { face: draft?.face ?? faceOf(farm), outfit, top: draft ? 0 : s.top as Armor, pants: draft ? 0 : s.pants as Armor, arms: isArena(place) ? s.arms : undefined }; // 무기는 결투장에서만 꺼낸다
  if (JSON.stringify(gearLook) !== was) { // 모습이 그대로면(섬에서 총 사기, 능력 배우기) 새로 만들지 않는다
    const made = createPlayer(scene, gearLook);
    hands?.dispose();
    hands = null;
    made.root.position.copy(player.position);
    made.root.rotation.copy(player.rotation);
    for (const c of [...player.children]) if (c.userData.keep) made.root.add(c);
    dispose();
    ({ root: player, body, animate, play, dispose, mirror, veil, pose, muzzle } = made);
  }
  fight.setGear(s);
  document.body.classList.toggle('spare', farm.items.some((i) => !isArmor(i.kind) && !wearing(farm, i.id))); // 바꿔 들 무기가 가방에 있다
  fillArms();
  if (!fight.me.alive) play('die'); // 쓰러져 장비를 떨어뜨린 뒤에도 누운 채로
};
dress();
let saved: string | null = null;
const save = () => {
  if (trying) return;
  try {
    const data = JSON.stringify({ version: farmCfg.saveVersion, farm });
    localStorage.setItem(SAVE_KEY, data);
    saved = data; // 저장이 된 것만 기억한다
  } catch {} // 저장이 막힌 브라우저에서도 게임은 된다
};
save();
// 홈 화면 앱과 크롬 탭처럼 두 곳에 열어 두면 저장을 함께 쓴다. 다른 창이 그새 저장했으면 옛 진행으로 덮지 않게 새 진행으로 다시 연다
const catchUp = () => {
  if (trying || document.hidden) return;
  try {
    const now = localStorage.getItem(SAVE_KEY);
    if (now && now !== saved) location.reload();
  } catch {}
};
addEventListener('focus', catchUp);
document.addEventListener('visibilitychange', catchUp);
// 지금(또는 마지막으로) 있던 땅. 씨앗 칸·상점·밭은 이 땅 것을 쓴다
let here: LandId = 'home';
const field = () => fieldOf(farm, here)!;
let cropIds = cropsOf(here);
let seed: CropId = cropIds[0];
const cropModels: (Crop & { pop: number })[] = []; // crop이 비면 빈 칸
const cropField = createCropField();
scene.add(cropField.group);
const stall = stallModel();
stall.layers.enable(1);
scene.add(stall);

// 섬: 걷는 땅 n x n, 주변은 모래사장과 물. 땅을 살 때마다 섬도 커지고, 구조물은 바깥으로 밀려난다
const land = createLand(scene, pattern, cfg.waterLevel, first.detail);
let coords: [number, number][] = [], n = 0, limit = 0;
let shape: Shape;
let wetRocks: { at: THREE.Vector3; was: number }[] = [], blockers: THREE.Object3D[] = [], split: (fading: Set<THREE.Object3D>) => void = () => {};
const hides = new Set<THREE.Object3D>(), fading = new Set<THREE.Object3D>(); // 카메라를 가리는 것, 비쳐 보이는 중인 것
let blocks: Block[] = [], docks: Dock[] = [], boats: THREE.Object3D[] = [], smoke: THREE.Vector3[] = [], tick: ((time: number) => boolean | void) | undefined;
// 밭 섬 오른쪽 탐험선: 타면 땅 목록 창이 열리고, 고른 땅으로 떠난다
let explorer: Dock = { to: 'home', x: 0, z: 0, ox: 1, oz: 0 };
let doors: { id: string; x: number; z: number }[] = [];
const lobby = lobbyLayout(cfg.player.radius), arena = arenaLayout(cfg.player.radius);
let soil: Crowd | null = null, cover: THREE.InstancedMesh | null = null, edge: THREE.Group | null = null;
const coverGeo = new THREE.BoxGeometry(0.98, 0.2, 0.98).translate(0, 0.1, 0);
const soilGeo = soilGeometry();
// 칸마다 반 바퀴씩 돌려 놓아 같은 흙이 줄지어 보이지 않게 한다(이랑 방향은 그대로)
const soilAt = ([x, z]: [number, number], y = 0) => new THREE.Matrix4().makeRotationY(((x * 3 + z * 5) & 1) * Math.PI).setPosition(x, y, z);
let landSize = 1, landTex: THREE.Texture;
const setLand = (made: ReturnType<typeof land.rebuild>) => {
  shape = made.shape;
  wetRocks = made.wetRocks;
  [blockers, split] = [made.blockers, made.split];
  split(fading);
  boats = made.boats;
  smoke = made.smoke;
  tick = made.tick;
  landSize = made.size;
  landTex = made.tex;
  water.setLand(landTex, landSize);
  fitFar();
};
// 땅마다 풀의 양(개간이 끝나야 돋는다. 화산섬은 드문드문, 남극은 없음)
const grassOf: Record<LandId, number> = { home: 1, desert: 0.16, volcano: 0.07, polar: 0, storm: 0.7 };
let alive = true; // 지금 땅의 개간이 끝났는지
const site = new THREE.Group(); // 우물(물길·모닥불) 자리
scene.add(site);
let siteKey = '';
const sparse = (green: boolean, x: number, z: number) => {
  if (green && grassOf[here] === 1) return false;
  const k = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return !green || k - Math.floor(k) > grassOf[here];
};
const coverOf: Partial<Record<LandId, THREE.Material>> = {};
// 작은 동물은 걷는 땅 바깥의 마른 물가에만 다닌다(오두막이 선 자리는 비킨다)
const showCritters = () => critters.show(place, (limit + cfg.critters.wide) * 1.4, (x, z) => {
  const [hx, hz] = shape.lobes[1], y = shape.height(x, z), out = Math.max(Math.abs(x), Math.abs(z)) - limit;
  if (out < cfg.critters.margin || out > cfg.critters.wide || isFarm(place) && Math.hypot(x - hx, z - hz) < cfg.critters.hut) return null;
  return y > cfg.waterLevel + cfg.critters.dry ? y : null;
});
// 새 섬을 짓는 동안은 지금 섬이 그대로 보이고, 다 지으면 한꺼번에 바꾼다
function* laying() {
  const green = isReady(field(), Date.now()), tiles = tileCoords(field().tiles.length), wide = islandSize(tiles.length), walk = wide / 2 - cfg.player.radius;
  const spot = (x: number, z: number) => Math.round(x) * 1000 + Math.round(z), farmSet = new Set(tiles.map(([x, z]) => spot(x, z)));
  const sx = -(wide - 1) / 2, sz = sx;
  const decor = here === 'home' ? homeDecor : biomeDecor(here, green);
  // 섬 왼쪽 나룻배, 오른쪽 탐험선 앞
  const right: Dock = { to: here, x: walk, z: wide * 0.25 + 0.3, ox: 1, oz: 0 }, piers: Dock[] = [{ to: places.home.boatTo as PlaceId, x: -walk, z: wide * 0.01 - 0.3, ox: -1, oz: 0 }, right];
  const made = yield* land.build(wide, (x, z) => farmSet.has(spot(...fray(x, z))) || (Math.abs(x - sx) < 0.5 && Math.abs(z - sz - 0.05) < 0.34) || sparse(green, x, z), (k) => {
    const boats = farmBoats(k, piers, [ko.places.lobby, ko.lands]), made = decor(k) || {};
    return { ...made, boats, blockers: [...(made.blockers ?? []), ...boats.map((b) => b.parent!.getObjectByName('sign')!)] }; // 표지판이 찌를 가리면 비쳐 보이게 한다
  });
  [alive, coords, n, limit, explorer, docks] = [green, tiles, wide, walk, right, piers];
  setLand(made);
  site.position.set((n - 1) / 2, 0, -(n - 1) / 2); // 섬 오른쪽 위 모서리
  siteKey = '';
  stall.position.set(-(n - 1) / 2, 0, -(n - 1) / 2); // 섬 왼쪽 위 모서리
  // 가판대와 우물(물길·모닥불)이 있는 구석은 걸어서 지나갈 수 없다. 섬 꼭짓점을 중심으로 막아 늘 안쪽으로 밀려난다
  blocks = (here === 'home' ? [-1] : [-1, 1]).map((s) => ({ x: s * n / 2, z: -n / 2, r: shopCfg.cornerRadius }));
  doors = [];
  if (soil) scene.remove(soil), soil.dispose();
  soil = new Crowd(soilGeo, soilMaterial, coords.length);
  coords.forEach((c, i) => soil!.setMatrixAt(i, soilAt(c)));
  soil.receiveShadow = true;
  soil.renderOrder = 4; // 작물 다음에, 땅보다 먼저
  scene.add(soil);
  if (edge) scene.remove(edge), discard(edge);
  edge = green ? fieldEdge(coords, grassOf[here] > 0.5) : null;
  if (edge) scene.add(edge);
  // 개간 중인 밭을 덮은 것(마른 흙·굳은 용암·얼음). 개간이 끝나 가며 얇아진다
  if (cover) scene.remove(cover), cover.dispose();
  cover = here === 'home' ? null : new THREE.InstancedMesh(coverGeo, coverOf[here] ??= coverMaterial(here), coords.length);
  if (cover) {
    coords.forEach(([x, z], i) => cover!.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, z)));
    cover.receiveShadow = cover.castShadow = true;
    scene.add(cover);
  }
  while (cropModels.length < coords.length) {
    const [x, z] = coords[cropModels.length];
    cropModels.push({ crop: '', stage: 0, x, z, wide: 1, tall: 1, pop: 1 });
  }
  for (const c of cropModels) c.edge = [[0, 1], [1, 0], [0, -1], [-1, 0]].reduce((sum, [a, b], k) => sum + (farmSet.has(spot(c.x + a, c.z + b)) ? 0 : 1 << k), 0);
  showCritters();
}
// 나눠 짓는 중인 섬. 한 장면에 build초까지만 짓고, 다 지으면 then을 부른다
let building: { steps: Generator; then: () => void } | null = null;
const layout = () => { building = null; for (const _ of laying()); };
const buildStep = () => {
  const now = building, end = performance.now() + cfg.grow.build * 1000;
  while (now && performance.now() < end) if (now.steps.next().done) { building = null; return now.then(); }
};
layout();

// 장소 분위기: 내 섬·로비는 시간 그대로, 다른 땅은 시간의 빛 위에 겹치고, PvP는 늘 노을이며 이지 → 노멀 → 하드로 갈수록 어둡고 붉게(look/daytime.ts)
const calm = { dust: '#cbbd98', dry: 0, tint: [1, 1, 1], sun: look.sunColor, sunPower: look.sunPower, fill: look.fillPower, fog: '#88b4d4', haze: look.haze, exposure: look.exposure, ground: look.ground, far: [1, 1, 1], snow: 0, gray: 0, storm: 0, calm: 1, ripple: 0, mote: [1.3, 1.07, 0.62], moteMove: [0.22, 0, 0.1] };
let dustColor = calm.dust; // 걸을 때 이는 먼지 색
const setMood = (to: PlaceId) => {
  const own = (places.moods as Record<string, Partial<typeof calm>>)[to], m = { ...calm, ...own };
  shared.uFarTint.value.fromArray(m.far);
  shared.uFarSnow.value = m.snow;
  shared.uFarGray.value = m.gray;
  // 폭풍섬: 피뢰침을 세우면 비구름이 갈라지고 무지개가 뜬다
  shared.uStorm.value = m.storm * (alive ? m.calm : 1);
  shared.uBow.value = m.storm && alive ? look.bow : 0;
  shared.uFlash.value = 0;
  shared.uRipple.value = m.ripple;
  shared.uMoteMove.value.fromArray(m.moteMove);
  shared.uTint.value.fromArray(m.tint);
  shared.uDry.value = m.dry;
  dustColor = m.dust;
  daytime.place(own ? m : null, isArena(to));
};
// 다른 장소로: 섬을 새로 짓고, 떠나온 곳으로 가는 부두에 내린다
let watch = '', downAt = 0, score = { kill: 0, down: 0, run: 0 }; // 쓰러져 있는 동안 따라가 보는 상대, 이번 결투의 횟수
let mine: Drop | null = null, thief = ''; // 내가 떨어뜨린 짐, 이미 알려 준 짐
const enter = (to: PlaceId, from: PlaceId) => {
  building = null;
  place = to;
  sound.place(to);
  view.hold();
  const home = isFarm(to);
  document.body.classList.toggle('away', !home);
  showHelp();
  if (home) {
    here = to as LandId;
    layout();
    cropIds = cropsOf(here);
    if (!cropIds.includes(seed)) seed = cropIds[0];
    fillSlots();
  }
  else if (to === 'lobby') {
    setLand(land.rebuild(lobby.size, lobbyClear(lobby), lobbyDecor(lobby, { ...ko.buildings, ...ko.places }), places.lobby.lobes));
    [blocks, docks, limit] = [lobby.blocks, lobby.docks, lobby.size / 2 - cfg.player.radius];
    doors = lobby.buildings.map((b) => ({ id: b.id, ...b.door }));
  } else {
    const inRuin = (x: number, z: number) => arena.blocks.some((b) => (b.r !== undefined ? Math.hypot(x - b.x, z - b.z) < b.r : Math.abs(x - b.x) < b.w! + 0.2 && Math.abs(z - b.z) < b.d! + 0.2));
    setLand(land.rebuild(arena.size, inRuin, arenaDecor(to, arena.ruins, arena.dock, ko.places.lobby), places.arena.lobes));
    [blocks, docks, doors, limit] = [arena.blocks, [arena.dock], [], arena.size / 2 - cfg.player.radius];
  }
  for (const o of [stall, site, soil!, cropField.group]) o.visible = home;
  if (edge) edge.visible = home;
  if (cover) cover.visible = home;
  // PvP 섬에는 봇이 들어온다. 다른 곳은 싸움이 없다
  document.body.classList.toggle('arena', isArena(to));
  if (isArena(to) !== isArena(from)) dress(); // 결투장에서는 무기를 들고 몸도 싸우는 모습이 된다
  [mySlot, zoomOn] = [0, false];
  mine = null;
  score = { kill: 0, down: 0, run: 0 };
  undraw();
  fight.setPlace(isArena(to) ? to as 'easy' : null, arena.spawns, arena.packs);
  play('stand');
  deadEl.hidden = true;
  fightTip = 8;
  keepers.show(to === 'lobby');
  if (!home) showCritters();
  setMood(to);
  findBoxes();
  fishing = null;
  if (isArena(to) || options.first) (hands ??= createHands(camera, gearLook)).root.visible = false; // 1인칭의 팔도 지금 만든다(결투장은 조준하면 누구나 1인칭이 된다)
  void warmUp(); // 등 뒤에 있는 것까지 화면이 어두울 때 준비해, 돌아볼 때 멈칫하지 않는다
  if (home && isFarm(from)) return explorer; // 땅에서 땅으로는 탐험선을 타고 온다
  return docks.find((d) => d.to === from) ?? docks[0];
};

// 이 장소에서 쓰는 조작만 잠깐 보여 준다(PC)
const helpEl = document.getElementById('help')!;
const helpFor = () => (isFarm(place) ? 'farm' : place === 'lobby' ? 'lobby' : 'arena');
let helpBox: DOMRect | null = null; // 조작 안내가 보이는 동안 차지하는 자리(건물 이름이 비켜난다)
const showHelp = () => {
  helpEl.textContent = keyText(ko.help[helpFor()]);
  helpEl.style.animation = 'none';
  void helpEl.offsetWidth; // 사라지는 동작을 처음부터 다시
  helpEl.style.animation = '';
  helpBox = helpEl.getBoundingClientRect();
};
helpEl.onanimationend = () => { helpBox = null; };

// 로비: 건물과 부두 위에 이름을 띄워 멀리서도 어디로 갈지 안다
const labels = [...lobby.buildings.map((b) => ({ x: b.x, y: cfg.lobbyTag.building, z: b.z, text: () => ko.buildings[b.id as keyof typeof ko.buildings], kind: 'go' })),
  ...lobby.docks.map((d) => ({ x: d.x + d.ox, y: cfg.lobbyTag.dock, z: d.z + d.oz, text: () => `${ko.places[d.to === 'home' ? here : d.to]} ${Math.round(Math.hypot(d.x + d.ox - player.position.x, d.z + d.oz - player.position.z))}m`, kind: isArena(d.to) ? `go war${d.to === 'easy' ? '' : ' deep'}` : 'go' }))]
  .map((l) => {
    const tag = document.createElement('div');
    tag.className = `tag ${l.kind}`;
    document.getElementById('tags')!.append(tag);
    return { ...l, tag, said: '', w: 0 };
  });
const tagAt = new THREE.Vector3();
const showLabels = () => {
  const T = cfg.lobbyTag, shown: { x: number; y: number; w: number }[] = [], off = place !== 'lobby' || !!voyage || !shopEl.hidden;
  for (const l of labels) {
    if (off) { l.tag.hidden = true; continue; }
    tagAt.set(l.x, l.y, l.z).project(camera);
    l.tag.hidden = tagAt.z > 1 || Math.hypot(l.x - player.position.x, l.z - player.position.z) < T.near;
    if (l.tag.hidden) continue;
    const text = l.text();
    if (l.said !== text) l.tag.textContent = l.said = text, l.w = l.tag.offsetWidth;
    // 위쪽 단추·목표 글자보다 아래에 두고, 다른 이름과 겹치면 한 줄 내린다
    const x = ((tagAt.x + 1) / 2) * full.w;
    let y = Math.max(T.top, ((1 - tagAt.y) / 2) * full.h);
    if (helpBox && x - l.w / 2 < helpBox.right) y = Math.max(y, helpBox.bottom + T.row);
    for (const o of shown) if (Math.abs(o.x - x) < (o.w + l.w) / 2 && Math.abs(o.y - y) < T.row) y = o.y + T.row;
    shown.push({ x, y, w: l.w });
    l.tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }
};

// 배 여행: 부두 끝 배까지 걸어가 올라타고 → 바다로 나가며 화면이 어두워지고 → 새 섬 부두로 들어와 → 걸어 내린다
const S = places.sail;
const ferry = boatModel();
const ferryMast = mastModel(); // 탐험선을 타면 떠나는 배에도 돛이 달린다
ferry.add(ferryMast);
ferry.visible = false;
scene.add(ferry);
const fadeEl = document.getElementById('fade')!;
const deadEl = document.getElementById('dead')!, loseEl = document.getElementById('lose')!, hpEl = document.getElementById('hp')!, feedEl = document.getElementById('feed')!, crossEl = document.getElementById('cross')!, hurtEl = document.getElementById('hurt')!;
type Leg = 'walkOut' | 'sailOut' | 'sailIn' | 'walkIn';
let voyage: { to: PlaceId; from: PlaceId; leg: Leg; t: number; len: number; dock: Dock; boat?: THREE.Object3D; at: THREE.Vector3; q: THREE.Quaternion; fast?: true } | null = null;
const boatOf = (d: Dock) => boats[docks.indexOf(d)] ?? boats[0];
// 물결에 뜬 높이. 배는 뱃머리·가운데·뱃고물의 물 높이를 따라 오르내리고 기운다
const sea = (x: number, z: number) => water.rise(x, z, shared.uTime.value, shape.edge);
const afloat = (boat: THREE.Object3D, x: number, z: number, q: THREE.Quaternion) => {
  const L = S.float, [ax, az] = [1 - 2 * (q.y * q.y + q.z * q.z), 2 * (q.x * q.z - q.w * q.y)], [bow, mid, stern] = [1, 0, -1].map((k) => sea(x + ax * L.half * k, z + az * L.half * k));
  boat.position.set(x, Math.max(mid, (bow + stern) / 2) - L.deep, z);
  boat.quaternion.copy(q).multiply(tiltQ.setFromAxisAngle(boardAxis, Math.atan2(bow - stern, 2 * L.half)));
};
const tiltQ = new THREE.Quaternion(), boardAxis = new THREE.Vector3(0, 0, 1);
const travelQ = (dx: number, dz: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(-dz, dx), 0)); // 배 앞뒤(x축)를 가는 방향으로
const legFor = (leg: Leg, d: Dock, boat?: THREE.Object3D) => {
  const at = boat ? boat.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(d.x + d.ox * 4, cfg.waterLevel, d.z + d.oz * 4);
  const q = boat ? boat.getWorldQuaternion(new THREE.Quaternion()) : travelQ(d.ox, d.oz);
  const len = leg.startsWith('walk') ? Math.hypot(at.x - d.x, at.z - d.z) / (cfg.player.speed * cfg.player.walk) + 0.15 : S.seconds;
  return { leg, t: 0, len, dock: d, boat, at, q };
};
const restLeft = (d: Dock) => (isArena(d.to) ? waitLeft(farm.pvp, Date.now() / 1000) : 0); // 쓰러진 채 떠나왔으면 결투장에 들어갈 때까지 남은 초
const sail = (d: Dock) => {
  fishing = null;
  openShop(false);
  const to = place === 'lobby' && d.to === 'home' ? here : d.to; // 로비의 '내 섬' 배는 마지막에 있던 땅으로
  voyage = { to, from: place, ...legFor('walkOut', d, boatOf(d)) };
  fadeEl.textContent = ko.places[to];
  document.body.classList.add('sailing');
  daytime.ahead(isArena(to));
};
// 새 섬 앞바다에 나타나 부두로 들어온다
const arrive = (v: NonNullable<typeof voyage>) => {
  const next = enter(v.to, v.from);
  Object.assign(v, legFor('sailIn', next, boatOf(next)));
  if (v.boat) v.boat.visible = false;
  pivot.copy(player.position).setY(cfg.camera.lookHeight);
  turn.yaw = place === 'lobby' ? Math.atan2(next.x, next.z) : Math.atan2(next.ox, next.oz); // 로비는 분수 광장 쪽을 봐야 건물이 다 보인다
};
// 쓰러져 있는 동안 결투장을 떠난다. 부두까지 걸어갈 수 없으니 바로 어두워지고(그 뒤에서 새 섬을 짓고) 도착하는 장면부터 보여 준다
const leave = (to: PlaceId) => {
  if (voyage || fight.me.alive || !shopEl.hidden) return;
  voyage = { to, from: place, ...legFor('sailOut', docks[0], boatOf(docks[0])) };
  voyage.t = voyage.len - 0.1;
  fadeEl.textContent = ko.places[to];
  document.body.classList.add('sailing');
  messageLeft = 0; // "가서 주우세요"가 떠난 뒤까지 남지 않게
};
const sailStep = (dt: number) => {
  gust = 0;
  if (!voyage) return false;
  const v = voyage, d = v.dock;
  v.t = Math.min(v.len, v.t + dt * (v.fast ? S.fast : 1));
  const k = v.t / v.len;
  if (v.leg === 'walkOut' || v.leg === 'walkIn') afloat(ferry, v.at.x, v.at.z, v.q);
  const board = v.at.clone().setY(ferry.position.y + 0.3);
  const dock = new THREE.Vector3(d.x, 0, d.z);
  let face = Math.atan2(d.ox, d.oz), moving = 0, fade = 0;
  if (v.leg === 'walkOut' || v.leg === 'walkIn') {
    // 걷기: 부두 앞 ↔ 배. 널빤지 위는 조금 높다
    const u = v.leg === 'walkOut' ? k : 1 - k;
    player.position.lerpVectors(dock, board, u);
    const pier = 0.19;
    player.position.y = u < 0.85 ? pier * smooth(u, 0, 0.12) : THREE.MathUtils.lerp(pier, board.y, (u - 0.85) / 0.15);
    face = v.leg === 'walkOut' ? Math.atan2(board.x - d.x, board.z - d.z) : Math.atan2(d.x - board.x, d.z - board.z);
    moving = 1;
    ferry.visible = !!v.boat;
    ferryMast.visible = d === explorer;
    if (v.boat) v.boat.visible = false;
  } else {
    // 바다로 나갔다가(점점 빨리) 새 부두로 들어온다(점점 천천히)
    const [way, pace] = v.leg === 'sailOut' ? [1, k] : [-1, 1 - k];
    const out = v.leg === 'sailOut' ? S.speed * v.len * k * k : S.speed * v.len * (1 - k) ** 2;
    afloat(ferry, v.at.x + d.ox * out, v.at.z + d.oz * out, v.q.clone().slerp(travelQ(d.ox * way, d.oz * way), v.leg === 'sailOut' ? smooth(k, 0, 0.5) : 1 - smooth(k, 0.5, 1)));
    gust = pace * (v.fast ? 1 : S.calm);
    const wake = pace * (v.fast ? S.wake : 1);
    shared.uWake.value.set(ferry.position.x, ferry.position.z, d.ox * way * wake, d.oz * way * wake);
    sound.sail(gust);
    ferry.rotateX(Math.sin(v.t * 1.7) * 0.03);
    player.position.copy(ferry.position).setY(ferry.position.y + 0.3);
    face = v.leg === 'sailOut' ? Math.atan2(d.ox, d.oz) : Math.atan2(-d.ox, -d.oz);
    fade = v.leg === 'sailOut' ? smooth(v.t, v.len - S.fade, v.len) : 1 - smooth(v.t, 0, S.fade);
  }
  fadeEl.style.opacity = String(fade);
  fadeEl.hidden = fade <= 0;
  player.rotation.y += Math.atan2(Math.sin(face - player.rotation.y), Math.cos(face - player.rotation.y)) * Math.min(1, 8 * dt);
  const yaw = Math.atan2(-Math.sin(face), -Math.cos(face));
  turn.yaw += Math.atan2(Math.sin(yaw - turn.yaw), Math.cos(yaw - turn.yaw)) * Math.min(1, 2.5 * dt);
  if (k < 1) return moving;
  if (v.leg === 'walkOut') sound.board(), Object.assign(v, legFor('sailOut', d, v.boat));
  else if (v.leg === 'sailOut') {
    if (v.boat) v.boat.visible = true;
    arrive(v);
  } else if (v.leg === 'sailIn') Object.assign(v, legFor('walkIn', d, v.boat));
  else {
    if (v.boat) v.boat.visible = true;
    ferry.visible = false;
    player.position.set(d.x, 0, d.z);
    voyage = null;
    document.body.classList.remove('sailing');
  }
  return moving;
};

// 땅을 산 순간: 카메라가 올라가고, 섬이 넓어진 뒤 새 흙칸이 하나씩 솟는다
const g = cfg.grow;
const smooth = THREE.MathUtils.smoothstep;
let growing: { at: number; from: number; old: number; stall: THREE.Vector3; done: number; steps?: boolean } | null = null;
const growIsland = () => {
  growing = { at: -2, from: n, old: coords.length, stall: stall.position.clone(), done: coords.length };
  document.body.classList.add('growing');
};
const showGrow = (dt: number) => {
  if (!growing) return 0;
  // 상점이 사라진 화면을 한 번 그린 다음에 섬을 새로 짓는다. 먼저 지으면 핸드폰이 멈칫하는 동안 상점이 그대로 남는다
  if (growing.at < 0) {
    if (growing.at < -1) growing.at++;
    else if (!growing.steps && !building) {
      growing.steps = true;
      building = { steps: laying(), then: () => { if (growing) growing.at = 0; } };
    }
    return 0;
  }
  // 새 섬을 처음 그리느라 오래 걸린 한 장면이 넓어지는 모습을 건너뛰지 않게 한 번에 나아가는 시간을 막는다
  growing.at = Math.min(1, growing.at + Math.min(dt, g.step) / g.seconds);
  const { at, from, old } = growing;
  const swell = smooth(at, g.swellFrom, g.swellTo);
  const k = 1 - (1 - from / n) * (1 - swell);
  land.stretch(k);
  water.setLand(landTex, landSize * k);
  stall.position.lerpVectors(growing.stall, new THREE.Vector3(-(n - 1) / 2, 0, -(n - 1) / 2), swell);
  if (edge) edge.position.y = -0.25 * (1 - smooth(at, 0.8, 0.95)); // 둔덕은 새 칸이 다 솟은 뒤에 올라온다
  for (let i = old; i < coords.length; i++) {
    const up = THREE.MathUtils.clamp((at - g.tileFrom - (i - old) * g.tileStep) / g.tileRise, 0, 1);
    const y = up < 1 ? -g.depth * (1 - up) + Math.sin(up * Math.PI) * 0.35 : 0;
    soil!.setMatrixAt(i, soilAt(coords[i], up > 0 ? y : -g.depth * 3));
    if (up === 1 && growing.done <= i) {
      growing.done = i + 1;
      sound.tile();
      dust(i);
    }
  }
  if (at === 1) {
    growing = null;
    document.body.classList.remove('growing');
    findBoxes();
    return 0;
  }
  return smooth(at, 0, 0.16) * (1 - smooth(at, 0.86, 1));
};
// 심어 둔 칸: 무슨 작물인지, 몇 단계인지, 다 자랄 때까지 얼마나 남았는지
// 개간 덮개: 남은 시간만큼 두껍고(얼음은 녹고, 용암은 빛이 식는다), 끝나면 사라진다
const showCover = (fd: Field, now: number) => {
  if (!cover) return;
  const total = ((landCfg as Record<string, { openSeconds?: number }>)[here].openSeconds ?? 1) * 1000;
  const left = fd.readyAt === null ? 1 : THREE.MathUtils.clamp(((fd.readyAt ?? 0) - now) / total, 0, 1);
  cover.visible = left > 0 && isFarm(place);
  if (!cover.visible) return;
  const m = cover.material as THREE.MeshStandardMaterial;
  if (m.userData.fade) m.emissiveIntensity = m.userData.fade * left;
  const k = 0.25 + 0.75 * left, mat = new THREE.Matrix4();
  coords.forEach(([x, z], i) => cover!.setMatrixAt(i, mat.makeScale(1, k, 1).setPosition(x, 0, z)));
  cover.instanceMatrix.needsUpdate = true;
};
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const tileHint = (tile: NonNullable<Farm['tiles'][number]>, st: number, now: number) => {
  const left = secondsLeft(tile, now, pace(farm));
  const name = `${ko.crops[tile.crop]} ${ko.stages[st]}`;
  return st === 2 ? `${name} · ${ko.hintHarvest}` : `${name} · ${clock(left)} ${ko.left} · ${ko.hintPlow}`;
};
const tileUnder = () => {
  if (!isFarm(place)) return -1;
  const [x, z] = [Math.round(player.position.x), Math.round(player.position.z)];
  return coords.findIndex((c) => c[0] === x && c[1] === z);
};

// 낚시: 대기(wait초) → 입질(막대가 오가는 동안 F로 초록 칸 맞히기)
const names: Record<string, string> = { ...ko.crops, ...ko.fish };
let seaYaw: number | null = null; // 찌를 던지면 바다 쪽으로 돌아갈 시점(직접 돌리면 멈춘다)
let flight = 1; // 던진 찌가 날아가는 정도(1이면 물에 떨어졌다)
const landing = new THREE.Vector3();
let rush = 0, gust = 0; // 빠르게 움직이는 느낌(0~1)과 배의 빠르기
let castK = 0; // 낚시하는 동안 카메라가 다가가 찌 쪽을 본다
let proud = 0, proudK = 0; // 잡은 물고기를 자랑하는 동안 카메라가 다가간다
let fishing: { id: string; wait: number } | { id: string; pos: number; dir: number; zone: number } | null = null;
let message = refund.money ? ko.skill.refund.replace('#', `${refund.money.toLocaleString()}${ko.won}${refund.shards ? `, ${ko.fish.shard} ${refund.shards}${ko.count}` : ''}`) : '', messageLeft = refund.money ? 9 : 0;
// 낚시 모습: 손에 든 낚싯대, 끝에서 찌까지 줄, 물에 뜬 찌, 물보라 알갱이
const fx = fishCfg.effects;
const rodLook = std({ vertexColors: true, roughness: 0.5 });
const rod = solid(join([
  { g: new THREE.CylinderGeometry(0.007, 0.018, fx.rodLength, 8), c: '#8a5a30' },
  { g: new THREE.CylinderGeometry(0.024, 0.026, 0.26, 10), c: '#d9b98a', p: [0, -fx.rodLength / 2 + 0.05, 0] },
  { g: new THREE.CylinderGeometry(0.045, 0.045, 0.05, 14), c: '#3b3b3b', p: [0, -fx.rodLength / 2 + 0.24, 0.045], r: [0, 0, Math.PI / 2] },
]), rodLook);
rod.position.y = fx.rodLength / 2;
const rodPivot = new THREE.Group();
rodPivot.position.set(0.02, 0.80, 0.36); // 두 손 사이
rodPivot.rotation.x = Math.PI / 4;
rodPivot.add(rod);
rodPivot.userData.keep = true; // 장비를 바꿔도 낚싯대는 그대로
const rodTip = new THREE.Object3D();
rodTip.position.y = fx.rodLength;
rodPivot.add(rodTip);
const sample = fishModel('goldfish'); // 가려진 첫 장면에 낚시 도구와 함께 한 번 그려, 처음 던지고 낚을 때 셰이더를 만드느라 멈칫하지 않는다
rodPivot.add(sample);
player.add(rodPivot);
const bobber = mesh(geos.ball, 'shirt');
bobber.scale.setScalar(fx.bobberSize);
scene.add(bobber);
const floatTop = mesh(geos.ball, 'light');
floatTop.scale.setScalar(0.8);
floatTop.position.y = 0.55;
bobber.add(floatTop);
const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 11 }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: palette.light }));
line.frustumCulled = false; // 처음 던진 자리로만 보이는지 따져서, 다른 데서 던지면 줄이 사라졌다
scene.add(line);
// 입질 직전에 바다에서 다가오는 물고기 그림자. 크기로 무엇이 올지 짐작한다. 일찍 보이면 골라 낚을 수 있어 마지막에만 보인다
const shadeArt = document.createElement('canvas');
[shadeArt.width, shadeArt.height] = [128, 64];
const ink = shadeArt.getContext('2d')!;
ink.fillRect(0, 0, 128, 64); // 밝기를 비침으로 쓴다
ink.shadowBlur = 7;
ink.shadowColor = ink.fillStyle = '#fff';
ink.ellipse(74, 32, 40, 13, 0, 0, Math.PI * 2);
ink.fill();
ink.beginPath();
ink.moveTo(42, 32); ink.quadraticCurveTo(24, 24, 12, 13); ink.quadraticCurveTo(20, 32, 12, 51); ink.quadraticCurveTo(24, 40, 42, 32);
ink.fill();
const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#04222c', alphaMap: new THREE.CanvasTexture(shadeArt), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -20000 })); // 일렁이는 물결에 묻히지 않게 조금 앞으로
shade.renderOrder = 6; // 물보다 나중에
shade.visible = false;
scene.add(shade);
const shadeOut = new THREE.Vector3(); // 찌에서 물고기가 오는 쪽: 옆모습이 보이게 화면 오른쪽 바다에서 온다
let shadeFar = 0, shadeK = 0;
const swimShade = (dt: number, time: number) => {
  const S = fx.shade, bite = !!fishing && 'pos' in fishing;
  if (fishing && (bite || (fishing as { wait: number }).wait < S.seconds)) {
    if (!shadeK) shadeOut.copy(bobber.position).sub(player.position).setY(0).normalize().multiplyScalar(0.5).add(from.set(1, 0, 0).applyQuaternion(camera.quaternion).setY(0)).normalize(), shade.scale.setScalar(fishLength(fishing.id) * S.size);
    const k = bite ? 0 : (fishing as { wait: number }).wait / S.seconds;
    shadeFar = 0.12 + S.far * k * k; // 가까워질수록 살금살금
    shadeK = Math.max(0.01, 1 - k * k);
  } else if (shadeK > 0) [shadeFar, shadeK] = [shadeFar + 4 * dt, Math.max(0, shadeK - dt / S.flee)]; // 놓치면 달아난다
  shade.visible = shadeK > 0;
  if (!shade.visible) return;
  const away = !fishing, weave = Math.sin(time * (bite ? 22 : 5)) * (bite ? 0.05 : 0.16);
  shade.position.set(shadeOut.x * shadeFar - shadeOut.z * weave, 0.04, shadeOut.z * shadeFar + shadeOut.x * weave).add(bobber.position).setY(sea(bobber.position.x, bobber.position.z) + 0.07);
  shade.rotation.y = Math.atan2(shadeOut.z, -shadeOut.x) + (away ? Math.PI : 0) + Math.sin(time * (bite ? 22 : 9)) * 0.22;
  shade.material.opacity = S.dark * shadeK;
};
const drops = Array.from({ length: fx.splashCount }, () => {
  const d = mesh(geos.ball, 'light');
  d.scale.setScalar(fx.splashSize);
  d.visible = false;
  scene.add(d);
  return { mesh: d, vel: new THREE.Vector3() };
});
const splash = (at: THREE.Vector3) => drops.forEach((d, k) => {
  // 크기·방향·세기가 저마다 달라야 구슬 고리로 보이지 않는다
  const a = ((k + Math.random() * 0.9) / drops.length) * Math.PI * 2, out = 0.35 + Math.random() * 0.8;
  d.mesh.position.copy(at);
  d.mesh.scale.setScalar(fx.splashSize * (0.4 + Math.random() * 0.8));
  d.vel.set(Math.cos(a) * out, 1.1 + Math.random() * 1.5, Math.sin(a) * out).multiplyScalar(fx.splashSpeed / 2);
  d.mesh.visible = true;
});
// 찌가 떨어질 자리. 가장자리에서 가까운 물 쪽으로 던지고, 모래사장이 넓으면 물이 나올 때까지 더 멀리 던진다. 땅이 너무 이어지면 없다
const castSpot = () => {
  const { x, z } = player.position;
  if (isArena(place) || nearDock() || Math.max(Math.abs(x), Math.abs(z)) < limit - fishCfg.edge) return null;
  const out = Math.abs(x) > Math.abs(z) ? new THREE.Vector3(Math.sign(x), 0, 0) : new THREE.Vector3(0, 0, Math.sign(z));
  const at = player.position.clone().addScaledVector(out, fx.castDistance);
  for (let k = 0; shape.height(at.x, at.z) > cfg.waterLevel - 0.35; k++) {
    if (k === 20) return null;
    at.addScaledVector(out, 0.3);
  }
  // 매어 둔 배나 바닷가 창고에 떨어질 자리면 반대쪽 물로 비켜 던진다
  for (const [boat, d] of [...docks.map((d) => [boatOf(d).getWorldPosition(new THREE.Vector3()), d] as const), ...(barn.root.visible ? [[barn.root.position, barn.root.position] as const] : [])]) {
    const way = Math.sign(out.x ? z - d.z : x - d.x) || 1;
    while (Math.hypot(at.x - boat.x, at.z - boat.z) < fx.boatGap) at[out.x ? 'z' : 'x'] += way * 0.3;
  }
  return at.setY(cfg.waterLevel);
};
const pressFish = () => {
  if (!fishing) {
    const spot = castSpot();
    if (!spot) return;
    const { x, z } = spot.clone().sub(player.position);
    player.rotation.y = Math.atan2(x, z);
    bobber.position.copy(landing.copy(spot));
    flight = 0;
    seaYaw = Math.atan2(-x, -z) + cfg.camera.seaAngle;
    shadeK = 0;
    fishing = { id: rollFish(Math.random(), farm.rod, place, gain(farm, 'rare')), wait: waitSeconds(Math.random(), farm.rod) * (1 - gain(farm, 'wait')) };
    const [r, g, b] = fishCfg.rods[farm.rod].tint; // 좋은 낚싯대는 색이 다르다
    rodLook.color.setRGB(r, g, b);
    sound.cast();
    return;
  }
  if (!('pos' in fishing)) return;
  if (fishing.pos >= fishing.zone && fishing.pos <= fishing.zone + fishCfg.zoneWidth) {
    splash(bobber.position);
    plopAt(bobber.position, 1.3);
    const id = fishing.id, n = Math.abs(fishing.pos - fishing.zone - fishCfg.zoneWidth / 2) <= goldWidth(farm.rod, gain(farm, 'gold')) / 2 ? 2 : 1; // 초록 칸 한가운데 금빛 줄이면 두 마리
    shadeK = 0;
    farm.inventory[id] = (farm.inventory[id] ?? 0) + n;
    const first = !farm.caught[id], shard = id === 'shard';
    if (!shard) farm.caught[id] = (farm.caught[id] ?? 0) + n; // 도감은 물고기만
    did('fish');
    save();
    const { price, rare: scarce } = fishTable(place).find((t) => t.id === id)!, rare = scarce || shard;
    message = shard ? `${ko.shardCaught}${n > 1 ? ` (${n}${ko.count})` : ''}` : `${first ? ko.fishNew : rare ? ko.fishRare : ko.fishCaught} ${names[id]}${n > 1 ? ` ${n}${ko.fishes}` : ''} (${won(shard ? price * n : worth(farm, id, n))})`;
    proud = cfg.camera.proud.seconds;
    sound.splash();
    sound.caught(rare || n > 1);
    buzz('caught');
    const fish = fishModel(id);
    fish.scale.setScalar(1.15);
    player.rotation.y = turn.yaw; // 카메라를 보며 자랑한다
    play('catch', fish);
    puffs.burst({ at: bobber.position, count: 60, color: '#dff4ff', size: 0.07, speed: 1.3, up: 3.1, life: 0.9, gravity: 8 });
    if (rare || n > 1) puffs.burst({ at: tagAt.copy(player.position).setY(1.3), count: 40, color: '#ffd86b', size: 0.06, speed: 1.5, up: 2.2, life: 1.1, gravity: 4 });
  } else {
    message = ko.fishMissed;
    sound.missed();
    play('miss');
  }
  messageLeft = fishCfg.messageSeconds;
  fishing = null;
};

// 상점: 섬 구석 가판대 앞에서 E. 팔기·사기 결과는 shared/shop.ts가 계산한다
const nearStall = () => isFarm(place) && tileUnder() < 0 && Math.hypot(player.position.x - stall.position.x, player.position.z - stall.position.z) < shopCfg.range;
const near = <T extends { x: number; z: number }>(list: T[], range: number) => list.find((d) => Math.hypot(player.position.x - d.x, player.position.z - d.z) < range);
const nearDock = () => tileUnder() < 0 ? near(docks, places.range) : undefined; // 밭 위에서 E는 농사만 한다
// 자동화 기계: 트랙터와 자동 수확기 창고. 걷는 땅 바로 바깥에 서 있다
const tractor = tractorModel(), barn = barnModel(), tower = towerModel(towerTop);
scene.add(tractor.root, barn.root, tower.root);
for (const o of [stall, barn.root, tower.root]) standing(o);
let towerShow = 0; // 새 층이 올라오는 모습을 보여 주는 남은 초
let riding = false, puffIn = 0;
const park = (o: THREE.Object3D, [x, dx, z, dz]: number[]) => { // 걷는 땅 반쪽의 몇 배 + 몇 미터
  const h = n / 2, [px, pz] = [h * x + dx, h * z + dz];
  o.position.set(px, Math.max(0, shape.height(px, pz)), pz);
};
const nearMachine = (o: THREE.Object3D, range: number) => o.visible && tileUnder() < 0 && Math.hypot(player.position.x - o.position.x, player.position.z - o.position.z) < range;
const ride = (on: boolean) => {
  riding = on;
  fishing = null;
  play(on ? 'ride' : 'stand');
  puffs.burst({ at: tractor.root.position, count: 24, color: '#cfc6b8', size: 0.2, speed: 0.9, up: 0.9, life: 0.9, gravity: 0.4, spread: 1.2 });
};
const buildTower = () => {
  if (!raiseTower(farm)) return;
  if (farm.tower === towerTop) did('tower'), (storyIn = towerCfg.show + 0.6); // 불이 켜지는 것을 다 본 뒤에 펼친다
  openShop(false);
  towerShow = towerCfg.show;
  [message, messageLeft] = [`${farm.tower}${ko.floorDone} ${Math.round((1 - pace(farm)) * 100)}% ${ko.faster}`, towerCfg.show];
  puffs.burst({ at: tower.root.position.clone().setY(tower.height()), count: 40, color: '#d9c9a4', size: 0.2, speed: 1.4, up: 0.8, life: 1.2, gravity: 1, spread: 1.4 });
  save();
};
let autoIn = 0;
const autoStep = (dt: number, time: number, now: number, moving: boolean) => {
  if ((autoIn -= dt) < 0) {
    autoIn = 1;
    const got = autoHarvest(farm, now);
    if (got) save(), ([message, messageLeft] = [`${ko.autoGot} ${got}${ko.count}`, 4]);
  }
  const home = isFarm(place) && alive;
  tractor.root.visible = home && farm.tractor;
  barn.root.visible = home;
  if (barn.root.visible) park(barn.root, autoCfg.harvester.park), (barn.root.rotation.y = 0), barn.root.scale.setScalar(1 + autoCfg.barn.tall * Math.min(farm.barnUps, autoCfg.barn.tallest)), barn.update(dt, barnCount(farm) / barnCap(farm)); // 넓힐수록 창고도 커진다
  tower.root.visible = here === 'home' && home && canTower(farm);
  towerShow = Math.max(0, towerShow - dt);
  if (tower.root.visible) {
    park(tower.root, towerCfg.park);
    if (tower.update(dt, farm.tower, towerCfg.rise)) {
      puffs.burst({ at: tower.root.position.clone().setY(tower.height()), count: farm.tower === towerTop ? 90 : 36, color: '#ffe2a0', size: 0.12, speed: 1.6, up: 1.8, life: 1.1, gravity: 2.5, spread: 1.1 });
      sound.cheer();
    }
  }
  if (!tractor.root.visible) return void (riding = false);
  if (!riding) {
    park(tractor.root, autoCfg.tractor.park);
    tractor.root.rotation.y = Math.PI / 2;
    return tractor.update(dt, time, 0, false);
  }
  if (pose().act !== 'ride') play('ride'); // 가방에서 옷을 갈아입어도 앉은 채로
  tractor.root.position.set(fight.me.x, 0, fight.me.z);
  tractor.root.rotation.y = player.rotation.y;
  player.position.y = autoCfg.tractor.seat - 0.42; // 엉덩이가 자리에 닿는 높이
  tractor.update(dt, time, moving ? cfg.player.speed : 0, true);
  if ((puffIn -= dt) < 0) {
    puffIn = moving ? 0.13 : 0.3;
    puffs.burst({ at: tractor.root.localToWorld(tractor.pipe.clone()), count: 3, color: '#8d8880', size: 0.16, speed: 0.15, up: 0.9, life: 0.9, gravity: -0.3, spread: 0.05, grow: 2, thin: 0.6 });
    sound.engine(moving);
  }
  if (moving && underTractor(coords, fight.me.x, fight.me.z, player.rotation.y).filter((i) => reap(i, false)).length) save(); // 세 칸을 함께 거둬도 저장은 한 번
};
const nearDoor = () => near(doors, places.doorRange);
// 로비 건물 문 앞에서 E
const useDoor = (id: string) => openShop(true, id as Win);
const won = (n: number) => `${n.toLocaleString()}${ko.won}`;
// 창의 단추 하나. 이름 대신 값(숫자)을 주면 동전과 값을 적는다. 이름이 비면 단추를 두지 않는다
type Act = [button: string | number, ok: boolean, act: () => unknown, kind?: string];
const button = ([name, can, run, kind = '']: Act, verb: string = ko.buy) => {
  const b = document.createElement('button');
  if (typeof name === 'number') b.append(price(name)), b.setAttribute('aria-label', `${verb} ${won(name)}`);
  else b.textContent = name;
  b.className = kind;
  b.disabled = !can;
  b.onclick = () => {
    const had = farm.money;
    run();
    if (farm.money !== had) sound.coin(); // 돈이 오갈 때만 동전 소리
    save();
    if (!shopEl.hidden) renderShop();
  };
  return b;
};
// 글의 첫 줄은 이름, 다음 줄부터는 작은 설명
const lines = (label: string) => { const [name, ...rest] = label.split('\n'); return [el('b', name), ...rest.map((t) => el('small', t))]; };
const row = (label: string, ...first: Act | [Act[0], Act[1], Act[2], ...Act[]]) => {
  const [name, ok, act, ...more] = first as [Act[0], Act[1], Act[2], ...Act[]], div = el('div', el('span', ...lines(label)));
  div.className = 'row';
  div.append(...[[name, ok, act] as Act, ...more].filter((a) => a[0] !== '').map((a) => button(a)));
  return div;
};
const bagEl = document.getElementById('bag')!, moneyEl = document.getElementById('money')!;
let moneyShown = farm.money;
let bagShown = '';
const icon = (id: string) => `<svg viewBox="0 0 32 32" aria-hidden="true">${itemIcon[id]}</svg>`;
moneyEl.style.setProperty('--coin', `url("data:image/svg+xml,${encodeURIComponent(icon('coin').replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'))}")`); // 창의 값 앞 동전과 같은 그림
// 줄 앞의 그림: 작물·물고기·갑옷·기계는 게임 속 모습(tools/item-pictures.mjs), 나머지는 아이콘
const photo = (src: string, name = '') => Object.assign(document.createElement('img'), { src, alt: '', draggable: false, decoding: 'sync', className: name });
const pic = (id: string, div: HTMLElement) => {
  if (id in names || /^(tractor|barn|tower|(top|pants)[123])$/.test(id)) div.prepend(photo(`./items/${id}.webp`, 'item'));
  else div.insertAdjacentHTML('afterbegin', icon(id));
  return div;
};
const price = (n: number) => { const s = pic('coin', el('span', n.toLocaleString())); s.className = 'price'; return s; };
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
// 창 하나를 상점·대장간·은행이 같이 쓴다
type Win = 'shop' | 'barn' | 'smith' | 'enchant' | 'bank' | 'lands' | 'tower' | 'story' | 'log' | 'dex' | 'set' | 'bag' | 'skin' | 'hero' | 'skill';
let win: Win = 'shop';
let relock = false; // 창을 열 때 마우스가 고정돼 있었으면 닫을 때 다시 고정한다
// PC에서 가방은 열어 둔 채 걸어 다닌다. 시점과 공격은 멈추고, 결투도 멈추지 않는다(멈추면 멈춘 상대를 피해 다닐 수 있다)
const strolling = () => !shopEl.hidden && win === 'bag' && !isTouch;
// 캐릭터 창이 열린 동안에는 카메라가 앞에서 내 캐릭터를 비추고, 끌면 돈다
const heroing = () => !shopEl.hidden && win === 'hero';
let letGo = false, held = false; // 창을 여느라 게임이 마우스를 풀었는지, 마우스가 고정되어 있었는지
shopEl.addEventListener('click', (e) => (e.target as HTMLElement).closest('button:not(.close)') && sound.tap());
const openShop = (open: boolean, kind: Win = win) => {
  if (!open && heroing() && draft && !farm.heroes.length) return; // 첫 캐릭터는 만들어야 시작한다
  if (draft && !(open && kind === 'hero')) (draft = null), dress();
  const was = !shopEl.hidden, old = win;
  if (!open && heroing()) player.rotation.y = turn.yaw + Math.PI; // 만들기가 끝나면 등을 보이고 섬을 바라본다
  win = kind;
  asking = '';
  skillPick = picked = null;
  if (shopEl.hidden) shownWin = '';
  if (open) relock = locked() || (!shopEl.hidden && relock);
  shopEl.hidden = !open;
  document.body.classList.toggle('shopping', open);
  document.body.classList.toggle('strolling', strolling());
  document.body.classList.toggle('heroing', heroing());
  if (open !== was || open && kind !== old) open ? sound.open(kind) : sound.close();
  if (open) {
    letGo = true;
    document.exitPointerLock?.(); // 상점 버튼을 누를 수 있게 마우스를 풀어 준다. 아이폰에는 이 기능이 없다
    fishing = null;
    padEnd();
    renderShop();
  } else if (relock) canvas.requestPointerLock()?.catch?.(() => {});
};
// 창 머리: 그 장소의 문장, 이름, (대장간의) 갈래, 가진 돈, 닫기
const emblems: Partial<Record<Win, string>> = { shop: 'w_shop', barn: 'barn', smith: 'w_smith', enchant: 'w_smith', bank: 'w_bank', lands: 'w_lands', tower: 'w_tower', story: 'w_book', log: 'w_book', dex: 'w_book', set: 'w_set', bag: 'w_bag', hero: 'w_hero', skill: 'w_skill', skin: 'w_skin' };
let shownWin = '';
// 다시 그려도 보던 자리를 지킨다. 다른 창이나 갈래로 바뀌면 맨 위부터
const scrolls = (of: string) => (shownWin === win + (win === 'smith' ? bench : draft ? 'draft' : '') ? [...shopEl.querySelectorAll(of)].map((x) => x.scrollTop) : []);
const head = (title: string, ...tabs: HTMLElement[]) => {
  const close = el('button'), badge = el('i'), bar = el('header', badge, el('h3', title));
  badge.innerHTML = icon(emblems[win]!);
  if (tabs.length) bar.append(el('nav', ...tabs));
  if (!['story', 'log', 'dex', 'set'].includes(win) && !(draft && !farm.heroes.length)) { const purse = price(farm.money); purse.classList.add('purse'); purse.append(el('u', ko.won)); bar.append(purse); }
  close.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 9l14 14M23 9L9 23" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>';
  close.className = 'close';
  close.setAttribute('aria-label', keyText(ko.close));
  close.onclick = () => openShop(false);
  if (!draft || farm.heroes.length) bar.append(close);
  shopEl.dataset.win = win; // 장소마다 다른 꾸밈(window.css)
  shownWin = win + (win === 'smith' ? bench : draft ? 'draft' : '');
  return bar;
};
// 시험용(사용자 요청, 2026-12-29): 설정 맨 아래 버전 글자를 다섯 번 누를 때마다 돈을 받는다. 시험이 끝나면 지운다
let giftTaps = 0;
const tapGift = (shown: HTMLElement) => {
  if (++giftTaps % farmCfg.gift.taps) return;
  farm.money += farmCfg.gift.money;
  save();
  sound.coin();
  shown.textContent = `+${won(farmCfg.gift.money)} → ${won(farm.money)}`;
};
const frame = (title: string, left: [string, HTMLElement[]], right: [string, HTMLElement[]], kind = '', ...tabs: HTMLElement[]) => {
  const empty = el('div', ko.nothingHere);
  empty.className = 'empty';
  const cols = el('div', ...[left, right].map(([h, rows]) => el('section', ...(h ? [el('h4', h)] : []), ...(rows.length ? rows : [empty.cloneNode(true)]))));
  cols.className = `cols ${kind}`; // 칸 너비를 정하는 이름은 보던 자리를 되돌리기 전에 붙인다. 뒤에 붙이면 줄 높이가 바뀌어 목록이 튄다
  const at = scrolls('.cols,section');
  shopEl.replaceChildren(head(title, ...tabs), cols);
  shopEl.querySelectorAll('.cols,section').forEach((x, i) => (x.scrollTop = at[i] ?? 0));
};
// 가방 칸처럼 생긴 물건 하나. 칸 전체가 단추다. count: 오른쪽 위 개수, foot: 아래 띠, tier: 칸 전체를 등급 색으로 칠하고 아래 띠에 등급을 적는다
const tile = (picture: HTMLElement, name: string, act: () => unknown, o: { count?: number; foot?: Node | string; note?: string; tier?: number; mark?: string; label?: string; on?: boolean } = {}) => {
  const b = button(['', true, act, `tile${o.on ? ' on' : ''}`]);
  b.append(picture, el('b', name));
  if (o.tier) b.append(el('strong', [`${o.tier}${ko.tier}`, o.note].filter(Boolean).join(' · ')));
  else if (o.note) b.append(el('small', o.note));
  if (o.foot) b.append(el('footer', o.foot));
  if (o.count) b.append(el('i', `×${o.count.toLocaleString()}`));
  if (o.mark) b.append(el('em', o.mark));
  if (o.tier) b.dataset.tier = String(o.tier);
  b.setAttribute('aria-label', o.label ?? name);
  return b;
};
const tiles = (...list: HTMLElement[]) => { const div = el('div', ...list); div.className = 'tiles'; return div; };
const faceShot = (face: Face) => {
  const img = photo('');
  void headshot(renderer, scene, face, () => view.render()).then((url) => (img.src = url));
  return img;
};
const picOf = (id: string) => pic(id, el('span')).firstElementChild as HTMLElement;
// 물건 칸을 누르면 아래에 몇 개인지 고르는 줄이 열린다. 처음에는 전부가 골라져 있다. side: 같은 물건이 양쪽에 있을 때 어느 쪽인지
let picked: { side: string; id: string; n: number } | null = null;
const nameIn = (side: string, id: string) => (side === 'seed' ? `${names[id]} ${ko.seed}` : names[id]);
const goodsTile = (side: string, id: string, have: number, o: Parameters<typeof tile>[3] = {}, max = have) => {
  const b = tile(picOf(id), nameIn(side, id), () => 0, { count: have, on: picked?.side === side && picked.id === id, label: `${nameIn(side, id)} ${have}${ko.count} ${ko.choose}`, ...o });
  b.onclick = () => {
    picked = { side, id, n: max };
    renderShop();
    shopEl.querySelector('.tile.on')?.scrollIntoView({ block: 'nearest' }); // 고르는 줄에 가려지지 않게
  };
  return b;
};
const amountBar = (side: string, from: Record<string, number>, verb: string, act: (id: string, n: number) => unknown, pay?: (id: string, n: number) => number, room = Infinity) => {
  const p = picked, max = p && Math.min(from[p.id] ?? 0, room);
  if (p?.side !== side || !from[p.id]) return [];
  p.n = Math.min(Math.max(p.n, Math.min(1, max!)), max!);
  const go = button(['', p.n > 0, () => { act(p.id, p.n); picked = null; }, pay ? 'gold' : '']), slide = el('input'), steps = [-10, -1, 1, 10].map((d) => {
    const b = el('button', `${d < 0 ? '−' : '+'}${Math.abs(d)}`);
    b.className = 'alt';
    b.onclick = () => set(p.n + d);
    return b;
  });
  const set = (n: number) => {
    p.n = Math.min(Math.max(Math.round(n), 1), max!);
    slide.value = String(p.n);
    steps.forEach((b, i) => (b.disabled = i < 2 ? p.n <= 1 : p.n >= max!));
    go.replaceChildren(`${nameIn(side, p.id)} ${p.n.toLocaleString()}${ko.count} ${verb}`, ...(pay ? [price(pay(p.id, p.n))] : []));
  };
  Object.assign(slide, { type: 'range', min: '1', max: String(max), oninput: () => set(+slide.value) });
  slide.setAttribute('aria-label', ko.howMany);
  if (max) set(p.n); else go.textContent = ko.barnFull;
  const div = el('div', ...(max! > 1 ? [el('div', steps[0], steps[1], slide, steps[2], steps[3])] : []), go);
  div.className = 'many';
  return [div];
};
// 똑같은 장비는 한 칸에 모아 개수로 보여 준다(입은 것은 따로)
const piles = (list: Item[]) => {
  const map = new Map<string, Item[]>();
  for (const i of list) { const key = wearing(farm, i.id) ? i.id : JSON.stringify([i.kind, i.tier, i.found, i.slots]); map.set(key, [...(map.get(key) ?? []), i]); }
  return [...map.values()];
};
const gearPic = (it: { kind: Kind; tier: number }) => (isArmor(it.kind) ? picOf(it.kind + it.tier) : gunPic(it.kind, it.tier));
// 대장간: 장비 사기(사면 비어 있는 자리에 바로 입는다), 입기·벗기
function armName(a: { kind: Kind; tier: number }) { return (a.tier ? itemName(a.kind, a.tier) : `${ko.oldArm} ${ko.items[a.kind]}`); }
function itemName(kind: Kind, tier: number, found?: true) { return `${found ? `${ko.found} ` : ''}${ko.items[kind]} ${tier}${ko.tier}`; }
const power = (k: Kind, t: number, slots: Item['slots'] = []) => {
  if (isArmor(k)) return `${ko.defense} ${defenseOf(k, t) + bonus(slots, 'solid')}`;
  const { gun: g, attack, boost } = armOfTier(k, t, slots), hit = (n: number) => Math.round((n * attack * boost) / 100);
  return g ? `${ko.attack} ${hit(g.damage)}${g.pellets ? `×${g.pellets}` : ''} · ${ko.rate} ${Math.round(g.rate * 10) / 10} · ${g.mag}${ko.rounds}` : `${ko.attack} ${hit(weapons.knife.damage)}`;
};
// 인챈트: 칸 세 개의 그림과 효과 글
const charmText = (id: EnchantId, levels: number[]) => { const by = levels.map((l) => enchantOf(id).by[l - 1]); return ko.enchants[id][1].replace('#', by[0] < 1 ? `${by.map((v) => +(v * 100).toFixed(1)).join('·')}%` : by.join('·')); };
const charmPic = (it: Item, k: number) => {
  const e = readSlot(it.slots[k]), i = el('i');
  i.innerHTML = e ? icon(`e_${e.id}`) : k < openSlots(it) ? '' : icon('e_lock');
  if (e) i.append(el('b', ko.levels[e.level - 1]));
  i.className = e ? (enchantOf(e.id).power ? 'power' : '') : k < openSlots(it) ? '' : 'lock';
  i.title = e ? `${ko.enchants[e.id][0]} ${ko.levels[e.level - 1]}` : k < openSlots(it) ? ko.slotEmpty : ko.slotLocked;
  return i;
};
const charmLine = (it: Item) => it.slots.map(readSlot).flatMap((e) => (e ? [charmText(e.id, [e.level])] : [])).join(' · ');
const gearName = (it: Item) => { const n = it.slots.filter(readSlot).length; return itemName(it.kind, it.tier, it.found) + (n ? ` ✦${n}` : ''); };
// 무기는 게임 속 모습 그대로의 그림, 갑옷은 아이콘
const gunPic = (k: Kind, t: number) => photo(`./guns/${k}${t}.webp`, 'gun');
const armPic = (k: Kind, t: number, div: HTMLElement) => (isArmor(k) ? pic(k + t, div) : (div.prepend(gunPic(k, t)), div));
// 결투 중에 가방 속 무기로 바꿔 든다. 남은 총알은 총마다 그대로다(바꿨다 되돌려 재장전을 건너뛰지 못한다)
const drawn = new Set<string>(), mags = new Map<string, number>();
function undraw() { drawn.clear(); mags.clear(); }
const drawArm = (it: Item) => {
  const slot = slotOf(it.kind) as 'main' | 'sub', k = +(slot === 'sub'), old = farm.equip[slot], me = fight.me, ammo = [...me.ammo];
  if (old) drawn.add(old), mags.set(old, ammo[k]);
  drawn.add(it.id);
  equipItem(farm, it.id);
  dress();
  ammo[k] = mags.get(it.id) ?? me.ammo[k];
  Object.assign(me, { ammo, slot: k, swap: me.arms[k].swap, ads: 0, bloom: 0, shots: 0, swing: -1, cool: 0 });
  [mySlot, zoomOn] = [k, false];
  openShop(false);
};
// 장비 한 줄: 입기·벗기. 결투 중에는 무기만 바꿔 들 수 있다(쓰러지기 전에 벗어 잃지 않는 꾀를 막는다)
const gearRow = (it: Item) => {
  const on = farm.equip[slotOf(it.kind)] === it.id;
  const div = armPic(it.kind, it.tier, row(`${itemName(it.kind, it.tier, it.found)}\n${power(it.kind, it.tier, it.slots)}${on ? ` · ${ko.wearing}` : ''}`, isArena(place) ? (on ? ko.wearing : ko.draw) : on ? ko.takeOff : ko.wear, !isArena(place) || (!on && !isArmor(it.kind)), () => {
    if (isArena(place)) return drawArm(it);
    if (on) unequip(farm, slotOf(it.kind)); else equipItem(farm, it.id);
    sound.wear();
    dress();
  }));
  const charms = el('div', ...it.slots.map((_, k) => charmPic(it, k)));
  charms.className = 'charms';
  div.querySelector('span')!.append(charms, el('small', charmLine(it)));
  return div;
};
// 스킨: 모습만 바뀐다
const skinPic = (id: SkinId | 'none', tier = 0) => photo(`./skins/${id}${tier || ''}.webp`);
let over = 0; // 스킨샵에서 보는 갑옷 등급(0은 갑옷 없이)
const wear = (id: SkinId | null) => { wearSkin(farm, id); dress(); sound.wear(); };
const renderSkin = () => {
  const card = (id: SkinId | null) => {
    const on = farm.skin === id, mine = !id || farm.skins.includes(id), b = button([on ? ko.wearing : mine ? ko.wear : skinOf(id!).price, !on && (mine || farm.money >= skinOf(id!).price), () => {
      if (mine) wear(id); else if (buySkin(farm, id!)) dress();
    }]);
    return el('div', skinPic(id ?? 'none', over), el('b', id ? ko.skins[id] : ko.skinNone), b);
  };
  const cards = el('div', card(null), ...skinIds.map(card)), at = shopEl.querySelector('.skins')?.scrollTop ?? 0;
  cards.className = 'skins';
  shopEl.replaceChildren(head(ko.buildings.skin, ...ko.skinOver.map((name, t) => {
    const b = button([name, true, () => { over = t; renderShop(); }, over === t ? 'on' : '']);
    if (over === t) b.setAttribute('aria-current', 'page');
    return b;
  })), cards);
  cards.scrollTop = at;
};
// 가방: 장비를 갈아입고, 가진 작물·물고기·씨앗을 한눈에 본다
const renderBag = () => {
  const cards = (list: [id: string, text: string, sub: string][]) => {
    const div = el('div', ...list.map(([id, text, sub]) => pic(id, el('div', el('b', text), sub))));
    div.className = 'dex goods';
    return div;
  };
  const goods = Object.entries(farm.inventory).filter(([, n]) => n > 0), seeds = Object.entries(farm.seeds).filter(([, n]) => n > 0);
  const note = (text: string) => Object.assign(el('div', text), { className: 'empty' });
  const duel = isArena(place), risky = duel && place !== 'easy' && document.body.classList.contains('spare');
  // 결투 중에는 바꿔 들 수 있는 무기부터
  const gear = duel ? [...farm.items].sort((a, b) => +(isArmor(a.kind) || wearing(farm, a.id)) - +(isArmor(b.kind) || wearing(farm, b.id))) : farm.items;
  frame(ko.bag, [ko.myGear, [...(risky ? [note(ko.drawnFall)] : []), ...gear.map(gearRow), ...(duel && farm.items.length ? [note(ko.noChange)] : []),
      ...farm.skins.map((id) => { const r = row(ko.skins[id], farm.skin === id ? ko.takeOff : ko.wear, !isArena(place), () => wear(farm.skin === id ? null : id)); r.prepend(skinPic(id)); return r; })]],
    [ko.goodsAll, [...(goods.length ? [cards(goods.map(([id, n]) => [id, names[id], `×${n.toLocaleString()}${sellPrice(id) ? ` · ${won(worth(farm, id, 1))}` : ''}`]))] : []),
      ...(seeds.length ? [el('h4', ko.seed), cards(seeds.map(([id, n]) => [id, names[id], `×${n.toLocaleString()}`]))] : [])]], '', ...bagTabs());
};
// 가방의 갈래: 가방, 캐릭터, 능력. 결투장에서는 가방만 본다
const bagTabs = () => ([['bag', ko.bag], ['hero', ko.hero.tab], ['skill', ko.skill.tab]] as const).map(([id, name]) => {
  const b = button([name, id === 'bag' || !isArena(place), () => openShop(true, id), win === id ? 'on' : '']);
  if (win === id) b.setAttribute('aria-current', 'page');
  return b;
});
// 캐릭터를 만들거나 고친다. 고르는 대로 왼쪽의 진짜 캐릭터가 바뀐다
const any = (n: number) => Math.floor(Math.random() * n);
const anyFace = (): Face => withSex({ girl: false, hair: hairsOf(false)[any(hairsOf(false).length)], tint: any(heroCfg.tints.length), skin: any(heroCfg.skins.length), eye: any(heroCfg.eyes.length), scarf: any(heroCfg.scarves.length) }, any(2) === 1);
const anyName = () => ko.hero.names[any(ko.hero.names.length)];
const startDraft = (k: number) => {
  const h = farm.heroes[k];
  draft = { k, name: h?.name ?? anyName(), face: h ? withSex(h.face, h.face.girl) : farm.heroes.length ? anyFace() : { ...plainFace } };
  spin = 0;
  dress();
};
const soon = (f: () => void) => requestAnimationFrame(() => requestAnimationFrame(f)); // 다음다음 장면에: 창과 몸을 한 장면에 함께 만들면 누를 때마다 멈칫한다
const renderDraft = () => {
  const d = draft!, H = ko.hero, price = d.k < 0 ? heroPrice(farm) : 0, first = !farm.heroes.length;
  const pick = (id: keyof Face, v: number | boolean, name: string, kind: string, inside: (b: HTMLElement) => void) => {
    const b = button(['', true, () => { d.face = id === 'girl' ? withSex(d.face, v as boolean) : { ...d.face, [id]: v }; soon(dress); }, `${kind}${d.face[id] === v ? ' on' : ''}`]);
    inside(b);
    b.setAttribute('aria-label', name);
    if (d.face[id] === v) b.setAttribute('aria-pressed', 'true');
    return b;
  };
  const line = (name: string, ...inside: HTMLElement[]) => { const div = el('div', el('span', name), el('div', ...inside)); div.className = 'pick'; return div; };
  const dots = (id: 'tint' | 'skin' | 'eye' | 'scarf', list: (string | string[])[]) => line(H[id], ...list.map((c, i) => pick(id, i, `${H[id]} ${i + 1}`, 'dot', (b) => (b.style.background = typeof c === 'string' ? c : `linear-gradient(135deg,${c[0]} 35%,${c[1]} 65%)`))));
  const name = Object.assign(el('input'), { type: 'text', value: d.name, maxLength: heroCfg.nameMax, placeholder: H.name, autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' });
  name.setAttribute('aria-label', H.name);
  name.oninput = () => { d.name = name.value; go.disabled = !d.name.trim() || farm.money < price; };
  const dice = button([H.dice, true, () => { Object.assign(d, { name: d.k < 0 ? anyName() : d.name, face: anyFace() }); soon(dress); }, 'alt']);
  const go = button([price || (first ? H.start : d.k < 0 ? H.make : H.save), !!d.name.trim() && farm.money >= price, () => {
    if (!(d.k < 0 ? addHero(farm, d.name, d.face) : editHero(farm, d.k, d.name, d.face))) return;
    draft = null;
    dress();
    sound.caught(true);
    if (first) openShop(false);
  }], H.make);
  if (price) go.prepend(H.make);
  const foot = el('footer', ...(first ? [] : [button([ko.back, true, () => { draft = null; dress(); }, 'alt'])]), go), top = line(H.name, name, ...H.sexes.map((s, i) => pick('girl', i === 1, s, 'sex', (b) => b.append(s))), dice);
  top.classList.add('naming');
  const hairs = line(H.hair, ...hairsOf(d.face.girl).map((i) => pick('hair', i, H.hairs[i], 'tile', (b) => b.append(photo(`./items/hair${i}.webp`)))));
  hairs.classList.add('hairs');
  const at = scrolls('.make'), body = el('div', top, hairs, dots('tint', heroCfg.tints), dots('skin', heroCfg.skins), dots('eye', heroCfg.eyes), dots('scarf', heroCfg.scarves));
  body.className = 'make';
  foot.className = 'done';
  shopEl.replaceChildren(head(d.k < 0 ? H.make : H.edit), body, foot);
  body.scrollTop = at[0] ?? 0;
};
// 내 캐릭터들: 바꾸고, 고치고, 새로 만든다
const renderHero = () => {
  if (draft) return renderDraft();
  const H = ko.hero, cost = heroPrice(farm);
  const cards = farm.heroes.map((h, k) => {
    const on = k === farm.hero, gear = Object.values(on ? farm.equip : h.equip).map((id) => farm.items.find((i) => i.id === id)).filter((i) => !!i);
    const div = el('div', faceShot(h.face), el('span', el('b', h.name), ...(h.skills?.length ? [el('small', `${ko.skills[h.skills.at(-1)!]} (${ko.skill.tab} ${h.skills.length}/${skillCfg.prices.length})`)] : []), el('p', ...gear.map(gearPic), ...((on ? farm.skin : h.skin) ? [skinPic((on ? farm.skin : h.skin)!)] : []))),
      button([H.edit, true, () => startDraft(k), 'alt']), button([on ? H.using : H.use, !on, () => { if (useHero(farm, k)) dress(); }]));
    div.className = `row${on ? ' on' : ''}`;
    return div;
  });
  const more = row(`${H.add}\n${H.about}`, cost, farm.money >= cost, () => startDraft(-1)), list = el('div', ...cards, more), at = scrolls('.heroes');
  list.className = 'heroes';
  shopEl.replaceChildren(head(ko.bag, ...bagTabs()), list);
  list.scrollTop = at[0] ?? 0;
};
// 능력: 위에서 아래로 뻗는 나무. 배운 것에 이어진 것만 고를 수 있고, 누르면 아래에 하는 일과 값이 나온다
let skillPick: SkillId | null = null, skillSure = false;
const branch = (id: SkillId) => { const [g] = Object.keys(skillOf(id).gives); return ['harvest', 'sell', 'order', 'stride'].includes(g) ? 'farm' : ['wait', 'rare', 'gold', 'catch'].includes(g) ? 'fish' : 'duel'; };
const gainText = (gives: Gains) => (Object.entries(gives) as [Gain, number][]).map(([g, v]) => ko.gains[g].replace('#', v < 1 ? `${Math.round(v * 100)}%` : String(v))).join(' · ');
const renderSkill = () => {
  const S = ko.skill, mine = skillsOf(farm), open = choices(mine), later = reachable(mine), steps = skillCfg.prices.map((_, k) => skillIds.filter((id) => skillOf(id).step === k + 1));
  const at = new Map(steps.flatMap((ids, k) => ids.map((id, i) => [id, [((i + 0.5) / ids.length) * 100, ((k + 1) / (steps.length + 0.55)) * 100]] as const))), root = [50, 3];
  const line = (from: readonly number[], to: readonly number[], kind: string) => { const m = (from[1] + to[1]) / 2; return `<path class="${kind}" d="M${from}C${from[0]} ${m} ${to[0]} ${m} ${to}"/>`; };
  const has = (id: SkillId) => mine.includes(id), way = (a: SkillId | null, b: SkillId) => (has(b) && (!a || has(a)) ? 'mine' : a === (mine.at(-1) ?? null) ? 'open' : later.has(b) && (a ? later.has(a) : !mine.length) ? 'later' : 'shut');
  const paths = [...steps[0].map((id) => [way(null, id), line(root, at.get(id)!, way(null, id))]), ...skillIds.flatMap((id) => skillOf(id).next.map((n) => [way(id, n), line(at.get(id)!, at.get(n)!, way(id, n))]))];
  const order = ['shut', 'later', 'open', 'mine'], map = el('div'), tree = el('div', map), was = scrolls('.tree');
  map.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${paths.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map((p) => p[1]).join('')}</svg>`;
  const face = faceShot(faceOf(farm));
  face.className = 'root';
  map.append(face, ...skillIds.map((id) => {
    const state = has(id) ? 'mine' : open.includes(id) ? 'open' : later.has(id) ? 'later' : 'shut', b = document.createElement('button'), i = el('i');
    i.innerHTML = icon(`e_${Object.keys(skillOf(id).gives)[0]}`);
    b.append(i, el('b', ko.skills[id]));
    b.className = `node ${branch(id)} ${state}${skillPick === id ? ' on' : ''}`;
    [b.style.left, b.style.top] = at.get(id)!.map((v) => `${v}%`);
    b.setAttribute('aria-label', `${ko.skills[id]}. ${gainText(skillOf(id).gives)}. ${S[state]}`);
    b.onclick = () => { skillPick = id; skillSure = false; renderShop(); };
    return b;
  }));
  const id = skillPick, now = gainText(total(mine)), foot = el('div');
  if (id) {
    const cost = priceOfSkill(id), can = open.includes(id), badge = el('i');
    badge.innerHTML = icon(`e_${Object.keys(skillOf(id).gives)[0]}`);
    foot.append(badge, el('span', el('b', ko.skills[id]), el('p', gainText(skillOf(id).gives)), el('small', can && skillSure ? S.forever : S[has(id) ? 'mine' : can ? 'open' : later.has(id) ? 'later' : 'shut'])));
    if (!has(id)) foot.append(button([can && skillSure ? S.sure : cost, can && farm.money >= cost, () => {
      if (!skillSure) return void (skillSure = true);
      if (learn(farm, id)) skillSure = false, dress(), sound.caught(true);
    }], S.learn));
    if (!has(id) && !(can && skillSure)) foot.lastElementChild!.prepend(S.learn);
  } else foot.append(el('span', el('b', now || S.none), el('small', S.about)));
  tree.className = 'tree';
  foot.className = `learn ${id ? branch(id) : ''}`;
  shopEl.replaceChildren(head(ko.bag, ...bagTabs()), tree, foot);
  // 처음 열면 지금 고를 줄이 가운데 오게 한다
  tree.scrollTop = was[0] ?? map.offsetHeight * ((mine.length + 1) / (steps.length + 0.55)) - tree.clientHeight / 2;
};
const packEl = document.getElementById('pack')!;
packEl.onclick = () => { packEl.blur(); if (!voyage && !growing) openShop(true, 'bag'); };
// 대장간의 갈래: 사기, 내 장비, 인챈트
let bench: 'buy' | 'mine' = 'buy', chosen = '';
const smithTabs = () => ([['buy', ko.buy], ['mine', ko.myGear], ['enchant', ko.enchant]] as const).map(([id, name]) => {
  const on = win === 'enchant' ? id === 'enchant' : bench === id;
  const b = button([name, id !== 'enchant' || farm.items.length > 0, () => {
    if (id === 'enchant') openCharm(farm.items.find((i) => i.id === chosen) ?? farm.items[0]);
    else (win = 'smith'), (bench = id);
  }, on ? 'on' : '']);
  if (on) b.setAttribute('aria-current', 'page');
  return b;
});
const openCharm = (it: Item, slot = 0) => { charm = { id: it.id, slot, pick: null }; shownCharm = ''; win = 'enchant'; };
// 내 장비: 왼쪽 칸에서 고르면 오른쪽에 크게 보이고, 거기서 입고 팔고 인챈트한다
const renderGear = () => {
  const list = [...farm.items].sort((a, b) => +wearing(farm, b.id) - +wearing(farm, a.id)), all = piles(list);
  if (!list.some((i) => i.id === chosen)) chosen = list[0]?.id ?? '';
  const it = list.find((i) => i.id === chosen), slot = it && slotOf(it.kind), on = it && farm.equip[slot!] === it.id;
  const cells = tiles(...all.map((p) => tile(gearPic(p[0]), ko.items[p[0].kind], () => (chosen = p[0].id), { tier: p[0].tier, count: p.length > 1 ? p.length : 0, on: p.some((i) => i.id === chosen), note: p[0].found && ko.found,
    mark: wearing(farm, p[0].id) ? ko.worn : wornBy(farm, p[0].id) ?? (p[0].slots.some(Boolean) ? `✦${p[0].slots.filter(Boolean).length}` : ''), label: `${gearName(p[0])}${wearing(farm, p[0].id) ? ` ${ko.wearing}` : ''}` })));
  const detail = () => {
    const look = el('div', gearPic(it!)), charms = el('div', ...it!.slots.map((_, k) => { const b = button(['', k < openSlots(it!), () => openCharm(it!, k)]); b.append(charmPic(it!, k)); b.setAttribute('aria-label', `${ko.enchant} ${k + 1}${ko.slotOf}`); return b; }));
    const facts = el('p', ...power(it!.kind, it!.tier, it!.slots).split(' · ').map((t) => el('span', t))), line = charmLine(it!), pay = sellPriceOf(it!), twins = all.find((p) => p.includes(it!))!;
    const acts = el('footer', button([on ? ko.takeOff : ko.wear, true, () => { if (on) unequip(farm, slot!); else equipItem(farm, it!.id); dress(); sound.wear(); }]),
      button([ko.enchant, true, () => openCharm(it!), 'alt']), button([pay, !on, () => { sellItem(farm, it!.id); chosen = twins.find((i) => i !== it)?.id ?? ''; }, 'gold'], ko.sellOne)); // 입은 것은 벗어야 판다. 같은 것이 더 있으면 이어서 고른다
    acts.lastElementChild!.prepend(ko.sellOne);
    look.className = 'look';
    look.dataset.tier = String(it!.tier);
    charms.className = 'charms';
    if (line) charms.append(el('small', line));
    const div = el('div', look, el('h5', itemName(it!.kind, it!.tier, it!.found)), facts, charms, acts);
    div.className = 'detail';
    return div;
  };
  frame(ko.buildings.smith, ['', it ? [cells] : []], ['', it ? [detail()] : []], 'gear', ...smithTabs());
};
const renderSmith = () => {
  if (bench === 'mine') return renderGear();
  const guns = Object.values(weapons.guns), blow = (g: { damage: number; pellets?: number }) => g.damage * (g.pellets ?? 1), most = (f: (g: (typeof guns)[number]) => number) => Math.max(...guns.map(f));
  // 막대: 한 발의 피해, 연사, 거리. 가장 센 총을 가득으로 본다
  const bars = (k: Kind): [string, number][] => {
    if (isArmor(k)) return [[ko.defense, defenseOf(k, 3) / defenseOf('top', 3)]];
    const g = gunOf(k) ?? { damage: weapons.knife.damage, rate: 1 / weapons.knife.cooldown, range: [0, weapons.knife.range] };
    return [[ko.barHit, blow(g) / most(blow)], [ko.barRate, g.rate / most((x) => x.rate)], [ko.barFar, g.range[1] / most((x) => x.range[1])]];
  };
  const shelf = el('div', ...([...weapons.main, ...weapons.sub, 'top', 'pants'] as Kind[]).map((k) => {
    const best = ([3, 2, 1] as const).find((t) => farm.money >= priceOf(t, k)) ?? 1, look = el('div', gearPic({ kind: k, tier: best }));
    const buys = ([1, 2, 3] as const).map((t) => {
      const b = button([priceOf(t, k), farm.money >= priceOf(t, k), () => {
        const it = buyItem(farm, k, t);
        if (it) chosen = it.id;
        if (it && !worn(farm, slotOf(k))) equipItem(farm, it.id), dress();
      }], itemName(k, t));
      b.prepend(el('small', `${t}${ko.tier}`));
      b.dataset.tier = String(t);
      b.onpointerenter = () => { look.replaceChildren(gearPic({ kind: k, tier: t })); look.dataset.tier = String(t); }; // 등급마다 다른 모습
      return b;
    });
    look.className = 'look';
    look.dataset.tier = String(best);
    return el('div', look, el('b', ko.items[k]), el('p', ko.gearAbout[k]), ...bars(k).map(([name, v]) => { const i = el('i'); i.style.setProperty('--v', `${Math.round(Math.max(0.04, v) * 100)}%`); return el('label', name, i); }), el('footer', ...buys));
  }));
  shelf.className = 'arms';
  frame(ko.buildings.smith, ['', [shelf]], ['', []], 'solo', ...smithTabs());
};
// 인챈트: 왼쪽에서 장비의 칸을 고르고, 오른쪽에서 효과 → 단계를 골라 값을 내면 바로 붙는다
let charm: { id: string; slot: number; pick: EnchantId | null; sure?: boolean } = { id: '', slot: 0, pick: null }, shownCharm = '';
const renderEnchant = () => {
  const it = farm.items.find((i) => i.id === charm.id), now = it && readSlot(it.slots[charm.slot]), pick = now?.id ?? charm.pick;
  const mine = farm.items.map((i) => {
    const slots = el('div', ...i.slots.map((_, k) => {
      const b = el('button', charmPic(i, k));
      b.disabled = k >= openSlots(i);
      b.className = i.id === charm.id && k === charm.slot ? 'on' : '';
      b.setAttribute('aria-label', `${itemName(i.kind, i.tier)} ${k + 1}${ko.slotOf}`);
      b.onclick = () => { charm = { id: i.id, slot: k, pick: null }; renderShop(); };
      return b;
    }));
    slots.className = 'charms';
    const div = armPic(i.kind, i.tier, el('div', el('span', el('b', itemName(i.kind, i.tier, i.found)), slots)));
    div.className = 'row';
    return div;
  });
  const have = (ok: boolean, text: string) => `${ok ? '✓' : '✕'} ${text}`.replaceAll(' ', '\u00a0'); // 조건 하나가 두 줄로 갈라지지 않게
  const levels = (id: EnchantId) => ko.levels.map((name, k) => {
    const c = costOf(id, k + 1), no = refusal(farm, it!, charm.slot, id, k + 1), shards = farm.inventory.shard ?? 0;
    const need = no === 'level' ? '' : `\n${[have(farm.money >= c.money, won(c.money)), have(shards >= c.shards, `${ko.fish.shard} ${shards}/${c.shards}`), ...c.crops.map(([l, n]) => have(cropCount(farm, l) >= n, `${ko.places[l]} ${ko.cropAny} ${cropCount(farm, l)}/${n}`))].join('\u2003 ')}`;
    return row(`${name} ${charmText(id, [k + 1])}${need}`, no === 'level' ? ko.attached : now ? ko.raise : ko.attach, !no, () => { if (enchant(farm, it!.id, charm.slot, id, k + 1)) fight.setGear(stats(farm)), sound.caught(true), (charm.sure = false); });
  });
  const choices = () => enchantsFor(it!.kind).map((id) => {
    const no = refusal(farm, it!, charm.slot, id, 1), why = no === 'power' ? ko.onlyPower : no === 'twice' ? ko.onlyOnce : '';
    return pic(`e_${id}`, row(`${ko.enchants[id][0]}\n${why || charmText(id, [1, 2, 3])}`, ko.choose, !why, () => (charm.pick = id)));
  });
  const right = !it ? [] : !pick ? choices() : [...levels(pick), now
    ? row(ko.stripLost, charm.sure ? ko.stripSure : ko.strip, true, () => { // 되돌릴 수 없어 한 번 더 묻는다
      if (charm.sure && strip(farm, it.id, charm.slot)) fight.setGear(stats(farm)), (charm = { id: it.id, slot: charm.slot, pick: null }); else charm.sure = true;
    }) : row(ko.otherPick, ko.back, true, () => (charm.pick = null))];
  frame(ko.buildings.smith, [ko.myGear, mine], [it ? `${itemName(it.kind, it.tier)} · ${charm.slot + 1}${ko.slotOf}${pick ? ` · ${ko.enchants[pick][0]}` : ''}` : ko.enchant, right], 'enchant', ...smithTabs());
  const show = [charm.id, charm.slot, pick].join(); // 다른 것을 고르면 오른쪽은 맨 위부터, 왼쪽은 고른 장비가 보이게
  if (show !== shownCharm) (shopEl.querySelectorAll('section')[1].scrollTop = 0), shopEl.querySelector('.cols .on')?.scrollIntoView({ block: 'nearest' });
  shownCharm = show;
};
// 은행: 왼쪽은 가진 것(돈·입지 않은 장비·작물·물고기)을 맡기고, 오른쪽은 맡긴 것을 찾는다
const renderBank = () => {
  // 맨 위 명판에 돈과 금액 단추를 둔다. 가진 것보다 큰 금액은 못 누른다
  const cash = (name: string, have: number, act: (a: number) => unknown) => {
    const div = el('div', el('small', name), price(have), el('footer', ...shopCfg.bankAmounts.map((a) => button([a < 1e4 ? `${a / 1e3}${ko.thousand}` : `${a / 1e4}${ko.tenK}`, have >= a, () => act(a)])), button([ko.allMoney, have > 0, () => act(have)])));
    div.className = 'plate';
    return div;
  };
  // 장비는 칸을 누르면 바로 옮겨 가고, 인챈트 조각은 개수를 고른다. 작물·물고기는 창고에 넣는다(예전에 맡긴 것은 찾을 수 있다)
  const things = (gear: Item[], from: Record<string, number>, what: string, move: (id: string) => unknown, act: (k: string, n?: number) => unknown) => {
    const kinds = Object.entries(from).filter(([k, n]) => n > 0 && (what === ko.withdraw || !sellPrice(k))), title = kinds.length || gear.length ? el('h4', what, el('small', gear.length ? ko.tapTile : ko.tapMany)) : el('h4', ko.nothingHere);
    if (kinds.length > 1) title.append(button([`${ko.goodsAll} ${ko.allMoney} ${what}`, true, () => kinds.forEach(([k]) => act(k)), 'alt']));
    const crops = what === ko.deposit && Object.entries(from).some(([k, n]) => n > 0 && sellPrice(k)) ? [Object.assign(el('div', ko.goodsToBarn), { className: 'empty' })] : [];
    return [title, tiles(...piles(gear).map((p) => tile(gearPic(p[0]), ko.items[p[0].kind], () => move(p[0].id), { tier: p[0].tier, count: p.length > 1 ? p.length : 0, note: p[0].found && ko.found, mark: p[0].slots.some(Boolean) ? `✦${p[0].slots.filter(Boolean).length}` : '', label: `${gearName(p[0])} ${what}` })),
      ...kinds.map(([k, n]) => goodsTile(what, k, n))), ...crops, ...amountBar(what, from, what, act)];
  };
  frame(ko.buildings.bank,
    ['', [cash(ko.onHand, farm.money, (a) => deposit(farm, a)), ...things(farm.items.filter((i) => !wearing(farm, i.id)), farm.inventory, ko.deposit, (id) => storeItem(farm, id), (k, n) => storeGoods(farm, k, n))]],
    ['', [cash(ko.banked, farm.bank, (a) => withdraw(farm, a)), ...things(farm.storage.items, farm.storage.goods, ko.withdraw, (id) => takeItem(farm, id), (k, n) => takeGoods(farm, k, n))]]);
};
// 창고: 왼쪽은 가방의 작물·물고기를 넣고, 오른쪽은 꺼낸다. 모든 땅이 함께 쓰고, 자동 수확기도 여기에 넣는다
const renderBarn = () => {
  const side = (title: string, from: Record<string, number>, verb: string, act: (id: string, n?: number) => unknown, room = Infinity) => {
    const kinds = Object.entries(from).filter(([k, n]) => n > 0 && sellPrice(k)), h = el('h4', title, ...(kinds.length ? [el('small', ko.tapMany)] : []));
    if (kinds.length) h.append(button([`${ko.allMoney} ${verb}`, room > 0, () => kinds.forEach(([k]) => act(k)), 'alt']));
    const empty = Object.assign(el('div', ko.nothingHere), { className: 'empty' });
    return [h, kinds.length ? tiles(...kinds.map(([k, n]) => goodsTile(verb, k, n, {}, Math.min(n, room)))) : empty, ...amountBar(verb, from, verb, act, undefined, room)];
  };
  const cap = barnCap(farm), n = barnCount(farm), bigger = pic('barn', row(`${n.toLocaleString()}/${cap.toLocaleString()}${ko.count}\n${barnNote()}\n${ko.barnUp} → ${(cap * autoCfg.barn.times).toLocaleString()}${ko.count}`, barnPrice(farm), farm.money >= barnPrice(farm), () => growBarn(farm))), gauge = el('i');
  gauge.style.setProperty('--v', `${Math.min(100, (n / cap) * 100)}%`);
  bigger.querySelector('b')!.after(gauge);
  bigger.classList.add('ticket');
  frame(ko.barn, ['', side(ko.inBag, farm.inventory, ko.barnPut, (k, n) => putBarn(farm, k, n), barnRoom(farm))], ['', [bigger, ...side(ko.inBarn, farm.barn, ko.barnTake, (k, n) => takeBarn(farm, k, n))]]);
};
const barnNote = () => (!barnRoom(farm) ? ko.barnFull : farm.harvester === null ? ko.barnSafe : `${ko.barnNext} ${clock(Math.ceil(nextAuto(farm, Date.now()) / 1000))}`);
// 땅 목록(탐험선): 왼쪽은 열어 둔 땅으로 가기, 오른쪽은 아직 안 연 땅과 들어가는 조건
const goLand = (id: LandId) => {
  openShop(false);
  explorer.to = id;
  sail(explorer);
};
// 화면 왼쪽 위 다음 목표: 얼마나 모았는지 칩이 차오른다
const goalEl = document.getElementById('goal')!;
// 다른 땅에서 다 자란 칸(지금 서 있는 땅은 눈에 보이니 뺀다). 결투장에서는 숨긴다
const showRipe = (now: number) => {
  const list = isArena(place) ? [] : landIds.filter((l) => l !== place).map((l) => [ko.places[l], (fieldOf(farm, l)?.tiles ?? []).filter((t) => stageOf(t, now, pace(farm)) === 2).length] as const).filter(([, c]) => c);
  setText('ripe', list.length ? `${ko.stages[2]}: ${list.map(([l, c]) => `${l} ${c}${ko.tiles}`).join(' · ')}` : '');
};
const showGoal = (now: number) => {
  if (isArena(place)) { // 결투장에서는 이번 결투 성적, 이지는 오늘 번 돈까지
    const earned = farm.pvp.day === dayOf(now / 1000) ? farm.pvp.earned : 0, easy = place === 'easy';
    setText('goal', `${ko.killed} ${score.kill} · ${ko.downs} ${score.down}${score.run > 1 ? ` · ${score.run}${ko.streak}(${ko.best} ${farm.pvp.best})` : ''}${easy ? ` · ${ko.today} ${earned.toLocaleString()}/${won(pvpCfg.dailyCap)}` : ''}`);
    goalEl.style.setProperty('--p', `${easy ? Math.floor((earned / pvpCfg.dailyCap) * 100) : 0}%`);
    return;
  }
  document.body.classList.toggle('unarmed', !worn(farm, 'main'));
  const g = goalOf(farm, now);
  const what = !g ? '' : g.kind === 'give' ? `${ko.places[g.land]} ${ko.goalFor} ${names[g.id!]}` : g.kind === 'dig' ? `${ko.places[g.land]} ${ko.dig[g.land as 'desert']}`
    : g.kind === 'clear' ? ko.clearing[g.land as 'desert'] : g.kind === 'flower' ? `${ko.places.polar} ${ko.crops.iceflower} ${ko.goalFlower}`
    : g.kind === 'harvest' ? ko.goalHarvest : g.kind === 'fish' ? ko.goalFish : g.kind === 'plant' ? ko.goalPlant
    : g.kind === 'gun' ? `${ko.goalFirst} ${ko.goalGun}` : g.kind === 'tower' ? `${ko.tower} ${g.stage}${ko.floor}${g.id ? ` · ${names[g.id]}` : ''}` : g.kind === 'dex' ? `${ko.dex} ${ko.goalFill}` : g.kind === 'tractor' || g.kind === 'harvester' ? `${ko[g.kind]} ${ko.goalBuy}`
    : g.kind === 'open' ? `${ko.places[g.land]} ${ko.goalOpen}` : `${ko.places[g.land]} ${ko.goalExpand} ${g.stage}${ko.goalStage}`;
  const count = !g || g.kind === 'clear' || g.kind === 'flower' ? '' : g.have >= g.n ? ` · ${ko.goalReady[g.kind === 'dig' && g.land === place ? 'digHere' : g.kind === 'plant' && Object.values(farm.seeds).some((c) => c! > 0) ? 'harvest' : g.kind as 'open']}`
    : ` ${g.have.toLocaleString()}/${g.n.toLocaleString()}${g.kind === 'give' || (g.kind === 'tower' && g.id) ? ko.count : g.kind === 'dex' ? '' : ko.won}`;
  setText('goal', what && `${ko.goal}: ${what}${count}`);
  goalEl.style.setProperty('--p', `${g ? Math.min(100, Math.floor((g.have / g.n) * 100)) : 0}%`);
};
const needText = (needs: Need[]) => needs.map((q) => {
  const ok = q.have >= q.n ? '✓' : '✕';
  return (q.kind === 'land' ? `${ok} ${ko.places[q.id as LandId]} ${ko.landNeed} ${q.n}${ko.rodLevel}`
    : q.kind === 'give' ? `${ok} ${names[q.id]} ${q.n}${ko.count} (${ko.now} ${q.have}${ko.count}${farm.barn[q.id] ? `, ${ko.barn} ${farm.barn[q.id]}${ko.count}` : ''}${farm.storage.goods[q.id] ? `, ${ko.inBank} ${farm.storage.goods[q.id]}${ko.count}` : ''})`
      : `${ok} ${ko.pay} ${won(q.n)}`).replaceAll(' ', '\u00a0').replace(',\u00a0', ', '); // 조건 하나가 두 줄로 갈라지지 않게. 보관함 개수까지 적힌 긴 것만 가른다
}).join('\u2003 ');
const renderLands = () => {
  const card = (id: LandId, div: HTMLElement) => (div.classList.add('land'), pic(id, div)); // 앞에 그 땅의 그림엽서
  const now = Date.now();
  const open = landIds.filter((id) => fieldOf(farm, id)).map((id) => {
    const fd = fieldOf(farm, id)!, wait = isReady(fd, now) ? '' : fd.readyAt === null ? ` · ${ko.dig[id as 'desert']} ${ko.before}` : ` · ${ko.clearing[id as 'desert']} ${clock(Math.ceil((fd.readyAt! - now) / 1000))}`;
    const ripe = wait ? '' : `\n${ko.stages[2]} ${fd.tiles.filter((t) => stageOf(t, now, pace(farm)) === 2).length}/${fd.tiles.length}${ko.tiles}`;
    return card(id, row(`${ko.places[id]}${wait}${ripe}`, id === place ? ko.here : ko.go, id !== place, () => goLand(id)));
  });
  const fresh = landIds.filter((id) => !fieldOf(farm, id)).map((id) =>
    card(id, row(`${ko.places[id]} · ${ko.landsAbout[id]}\n${needText(needsOf(farm, id))}\n${ko.digLater} ${ko.dig[id as 'desert']} ${won(digCost(id))}`, ko.open, canOpen(farm, id), () => {
      if (openLand(farm, id)) [message, messageLeft] = [`${ko.places[id]} ${ko.opened}`, 3];
    })));
  frame(ko.lands, [ko.landsOpen, open], [ko.landsNew, fresh]);
};
// 등대: 다음 층에 낼 것과 지금의 힘
const renderTower = () => {
  const power = (floors: number) => `${Math.round((1 - pace(farm, floors)) * 100)}%`, top = farm.tower === towerTop;
  frame(`${ko.tower} ${farm.tower}/${towerTop}${ko.floor}`,
    [ko.towerPower, [pic('tower', el('div', el('span', ...lines(farm.tower ? `${ko.allCrops} ${power(farm.tower)} ${ko.faster}\n${top ? ko.towerFull : `${ko.nextFloor} ${power(farm.tower + 1)}`}` : `${ko.eachFloor} ${ko.allCrops} ${power(1)} ${ko.faster}`))))]],
    [ko.nextFloor, top ? [] : [row(needText(towerNeeds(farm)), `${farm.tower + 1}${ko.floorUp}`, canRaise(farm), buildTower)]], 'tower');
  shopEl.querySelector('.tower section div')!.classList.add('row');
};
// 항해일지: 어떤 일을 처음 하면 한 쪽이 펼쳐진다(shared/story.ts). 끄면 일지에만 쌓인다
const STORY_KEY = 'island-story'; // 'off'면 저절로 펼치지 않는다
const storyOn = () => { try { return localStorage.getItem(STORY_KEY) !== 'off'; } catch { return true; } };
let pageOpen: PageId = 'wake', openedAt = 0, storyIn = 0;
const showPage = (id: PageId) => {
  [pageOpen, openedAt] = [id, performance.now()];
  openShop(true, 'story');
};
// 쪽마다 그 장면의 그림(tools/story-pictures로 게임 안에서 찍어 만든다)
const picture = (id: PageId) => Object.assign(el('img'), { src: `./story/${id}.webp`, alt: '', draggable: false });
const renderPage = () => {
  const p = ko.story[pageOpen], ok = el('button', keyText(ko.goOn));
  ok.onclick = () => openShop(false);
  const next = el('p', keyText(p.next));
  next.className = 'next';
  const body = el('div', ...p.text.map((t) => el('p', t)), next);
  body.className = 'page';
  body.prepend(picture(pageOpen));
  body.onclick = () => performance.now() - openedAt > cfg.story.hold * 1000 && openShop(false); // 글 아무 데나 눌러도 넘어간다
  const bar = head(p.title);
  ok.className = 'go';
  bar.lastElementChild!.replaceWith(ok);
  shopEl.replaceChildren(bar, body);
};
// 설정: 고른 것은 이 기기에만 기억한다(진행 저장과 따로)
const OPTION_KEY = 'island-options';
const options = { look: 1, music: 1, effects: 1, buzz: true, shake: true, flash: true, fps: false, first: false, duelFirst: true, keys: {} as Keys };
let asking = ''; // 설정에서 새 키를 기다리는 동작
const viewKey = () => (isArena(place) ? 'duelFirst' : 'first'); // 결투장과 그 밖의 시점을 따로 기억한다. 결투장은 1인칭으로 시작한다
const keyText = (text: string) => (isTouch ? text : keyed(options.keys, text)); // 글 속의 키 이름을 바꾼 키로
try {
  const old = localStorage.getItem('island-sound'); // 예전 소리 버튼에서 고른 것을 이어받는다
  if (old === 'effects' || old === 'off') options.music = 0;
  if (old === 'off') [options.effects, options.buzz] = [0, false];
  Object.assign(options, JSON.parse(localStorage.getItem(OPTION_KEY) ?? '{}'));
} catch {}
const useOptions = () => {
  sound.setVolume(options);
  safe.flash = options.flash;
  fpsEl.hidden = !options.fps;
  // PC는 단추에도 키 이름을 적는다. 마우스가 고정된 동안에는 단추를 누를 수 없다
  for (const [id, text, key] of [['set', ko.options, 'Esc'], ['log', ko.storyShort, 'J'], ['pack', ko.bag, 'Tab'], ['full', ko.full, 'P']]) setText(id, text + (isTouch ? '' : ` ${keyText(key)}`));
  setText('cdRoll', ko.roll + (isTouch ? '' : keyText(` Shift${options.keys.ShiftLeft || actionOf(options.keys, 'KeyC') !== 'KeyC' ? '' : '·C'}`)));
};
useOptions();
const changeOption = (to: Partial<typeof options>) => {
  Object.assign(options, to);
  try { localStorage.setItem(OPTION_KEY, JSON.stringify(options)); } catch {}
  useOptions();
};
const openSet = () => { if (!voyage && !growing && ready >= 1) (carried = ''), openShop(true, 'set'); };
// 진행을 담은 주소를 핸드폰은 공유 창으로, PC는 복사로 내보낸다
let carried = '';
// 앱 안에 든 웹 화면은 새 복사 기능을 막을 때가 있다. 글자를 골라 복사하는 옛 방식으로 한다
const copyOld = (text: string) => {
  const box = document.body.appendChild(Object.assign(el('textarea'), { value: text }));
  box.select();
  const ok = document.execCommand('copy');
  box.remove();
  if (!ok) throw new Error('copy');
};
const carry = async () => {
  save();
  try {
    const url = await saveLink();
    if (isTouch && navigator.share) return void await navigator.share({ url });
    await navigator.clipboard.writeText(url).catch(() => copyOld(url));
    carried = ko.carry.copied;
  } catch (e) {
    if ((e as Error).name !== 'AbortError') carried = ko.carry.failed; // 공유 창을 그냥 닫은 것은 실패가 아니다
  }
  if (win === 'set' && !shopEl.hidden) renderShop();
};
const renderSet = () => {
  const { step, look } = cfg.options, { levels } = view, tidy = (v: number) => Math.round(v * 100) / 100;
  const ruler = (name: string, key: 'look' | 'music' | 'effects', min: number, max: number, by = step) =>
    row(`${name} ${Math.round(options[key] * 100)}%`, '−', options[key] > min, () => changeOption({ [key]: tidy(options[key] - by) }), ['+', options[key] < max, () => changeOption({ [key]: tidy(options[key] + by) })]);
  // 시점 빠르기: 막대로 크게, 단추로 1%씩. 느린 쪽을 더 잘게 고르게 막대는 비율로 움직인다
  const lookRow = ruler(ko.lookSpeed, 'look', look.min, look.max, look.step), slide = el('input'), wide = Math.log(look.max / look.min);
  Object.assign(slide, { type: 'range', min: '0', max: '1', step: 'any', value: String(Math.log(options.look / look.min) / wide) });
  slide.setAttribute('aria-label', ko.lookSpeed);
  slide.oninput = () => {
    changeOption({ look: tidy(look.min * Math.exp(+slide.value * wide)) });
    lookRow.querySelector('b')!.textContent = `${ko.lookSpeed} ${Math.round(options.look * 100)}%`;
  };
  slide.onchange = () => renderShop(); // 끝까지 밀면 − +도 맞춘다
  lookRow.firstElementChild!.after(slide);
  const toggle = (name: string, key: 'buzz' | 'fps' | 'shake' | 'flash') => row(name, options[key] ? ko.turnOff : ko.turnOn, true, () => changeOption({ [key]: !options[key] }));
  const full = row(ko.full, reallyFull() ? ko.turnOff : ko.turnOn, true, toggleFull);
  full.querySelector('button')!.dataset.full = '1'; // 첫 터치 때 저절로 켜는 것과 겹치지 않게
  const version = el('div', `${ko.title} ${ko.version} ${__VERSION__}`);
  version.className = 'empty';
  version.onclick = () => tapGift(version);
  const move = row(carried || ko.carry.send, ko.carry.make, !trying, carry);
  const mouse = el('div', ko.mouse);
  mouse.className = 'keys';
  // 키 이름을 누르고 새 키를 누르면 바뀐다(이미 쓰는 키면 서로 바뀐다)
  const keyRows = () => [mouse, ...actions.map((a) => row(ko.actions[a as 'KeyE'], asking === a ? ko.pressKey : keyName(keyOf(options.keys, a)), true, () => (asking = a))),
    row(ko.keysReset, ko.reset, Object.keys(options.keys).length > 0, () => changeOption({ keys: {} }))];
  const screen = [
    row(`${ko.graphics} ${ko.quality[view.level]}`, '−', levels.indexOf(view.level) > 0, () => view.change(-1), ['+', levels.indexOf(view.level) < levels.length - 1, () => view.change(1)]),
    row(`${ko.view} ${ko.views[+options[viewKey()]]}`, ko.change, true, () => changeOption({ [viewKey()]: !options[viewKey()] })),
    lookRow,
    ...(installed ? [] : [full]),
    toggle(ko.shake, 'shake'),
    toggle(ko.flash, 'flash'),
    toggle(ko.showFps, 'fps'),
  ], hearing = [ruler(ko.music, 'music', 0, 1), ruler(ko.effects, 'effects', 0, 1)];
  if (isTouch) frame(ko.options, [ko.screen, screen], [ko.sound, [...hearing, toggle(ko.buzz, 'buzz'), move, version]]);
  else frame(ko.options, [ko.screen, [...screen, el('h4', ko.sound), ...hearing, move, version]], [ko.keys, keyRows()]);
};
const setEl = document.getElementById('set')!;
document.querySelectorAll<HTMLButtonElement>('#dead button').forEach((b) => {
  const home = b.dataset.code === 'KeyH';
  b.textContent = (isTouch ? '' : home ? 'H ' : 'L ') + (home ? ko.leaveHome : ko.leaveLobby); // PC는 마우스가 고정돼 있어 키로 누른다
  b.onclick = () => press(b.dataset.code!);
});
loseEl.textContent = ko.leaveLoot;
setEl.onclick = () => { setEl.blur(); openSet(); };
// 물고기 도감: 낚아 본 것은 그림과 마릿수를, 아직인 것은 윤곽만 보여 준다
const dexTitle = () => `${ko.dex} ${dexIds.filter((id) => farm.caught[id]).length}/${dexIds.length}`;
const renderDex = () => {
  const cards = (land: string) => {
    const div = el('div', ...dex[land].map(({ id, price }) => {
      const n = farm.caught[id], card = pic(id, el('div', el('b', n ? names[id] : '???'), n ? `×${n.toLocaleString()} · ${won(price)}` : ''));
      card.classList.toggle('unmet', !n);
      return card;
    }));
    div.className = 'dex';
    return div;
  };
  frame(dexTitle(), [ko.places.home, [cards('home'), el('h4', ko.places.desert), cards('desert'), el('h4', ko.anywhere), cards('any')]],
    [ko.places.volcano, [cards('volcano'), el('h4', ko.places.polar), cards('polar'), el('h4', ko.places.storm), cards('storm')]]);
};
const renderLog = () => {
  const { seen } = farm.story, left = pageIds.filter((id) => !seen.includes(id));
  const auto = row(ko.storyAuto, storyOn() ? ko.turnOff : ko.turnOn, true, () => { try { localStorage.setItem(STORY_KEY, storyOn() ? 'off' : 'on'); } catch {} });
  const todo = left.map((id) => { const d = el('div', `??? · ${ko.story[id].when}`); d.className = 'empty'; return d; });
  frame(`${ko.storyLog} ${seen.length}/${pageIds.length}`,
    [ko.pagesRead, [pic('goldfish', row(dexTitle(), ko.see, true, () => openShop(true, 'dex'))), ...pageIds.filter((id) => seen.includes(id)).map((id) => {
      const r = row(ko.story[id].title, ko.read, true, () => showPage(id));
      r.prepend(picture(id));
      return r;
    })]],
    [ko.pagesLeft, [auto, ...todo]]);
};
const logEl = document.getElementById('log')!;
logEl.onclick = () => { logEl.blur(); logEl.classList.remove('new'); if (!voyage && !growing) openShop(true, 'log'); };
// 새 쪽이 열릴 때가 됐는지 본다. 다른 일을 하는 중에는 기다린다
const storyStep = (real: number) => {
  if ((storyIn -= real) > 0 || ready < 1 || title || !shopEl.hidden || growing || voyage || fishing || !fight.me.alive) return;
  storyIn = cfg.story.gap;
  const id = nextPage(farm, place, Date.now());
  if (!id) return;
  readPage(farm, id);
  save();
  logEl.classList.add('new');
  if (storyOn()) showPage(id);
};
const did = (what: string) => {
  deed(farm, what);
  storyIn = Math.max(storyIn, cfg.story.wait); // 방금 한 일의 몸짓을 보여 준 뒤에 펼친다
};

// 우물 자리: E로 돈을 내고 개간을 시작한다. 단계가 바뀌면 모습을 새로 놓는다
const nearSite = () => isFarm(place) && !alive && tileUnder() < 0 && Math.hypot(player.position.x - site.position.x, player.position.z - site.position.z) < shopCfg.range;
const siteStep = (now: number) => {
  if (!isFarm(place) || growing) return;
  const fd = field(), done = isReady(fd, now);
  if (done && !alive) { // 개간이 끝나는 순간: 섬이 살아난다
    building ??= { steps: laying(), then: () => {
    setMood(here);
    findBoxes();
    [message, messageLeft] = [ko.digDone[here as 'desert'], 5];
    sound.cheer();
    for (let i = 0; i < coords.length; i++) dust(i);
    puffs.burst({ at: site.position.clone().setY(0.6), count: 90, color: here === 'polar' ? '#ffd9a0' : here === 'storm' ? '#fff2a0' : '#bfeaf5', size: 0.1, speed: 1.2, up: 4.2, life: 1.3, gravity: 6, spread: 0.5 });
    } };
    return;
  }
  const step = here === 'home' ? '' : done ? 2 : fd.readyAt === null ? 0 : 1, key = `${here}${step}`;
  if (key === siteKey) return;
  siteKey = key;
  for (const c of [...site.children]) discard(c); // 땅을 오갈 때마다 화덕 불꽃이 그래픽 메모리에 쌓이지 않게
  if (step === '') return;
  const model = siteModel(here, step);
  model.position.set(0, 0, 0);
  site.add(model);
};
const pressSite = () => {
  if (field().readyAt !== null) return;
  if (!startDig(farm, here, Date.now())) return void ([message, messageLeft] = [`${ko.needMoney} (${won(digCost(here))})`, 3]);
  if (trying) field().readyAt = Date.now() + 1000 * cfg.story.tryDig;
  save();
  sound.plow();
  play('plow');
  puffs.burst({ at: site.position, count: 50, color: here === 'desert' ? '#d8a765' : here === 'polar' ? '#eef7ff' : '#7a6a62', size: 0.12, speed: 1.4, up: 2.4, life: 0.9, gravity: 5, spread: 0.6 });
};
// 아직 안 연 땅이나 등대의 다음 층에 내야 하는 물건이면 팔기 전에 알려 준다
const keepFor = (id: string) => {
  const land = landIds.find((l) => !fieldOf(farm, l) && needsOf(farm, l).some((q) => q.kind === 'give' && q.id === id));
  if (land) return `${ko.places[land]} ${ko.keep}`;
  return canTower(farm) && towerNeeds(farm).some((q) => q.id === id) ? `${ko.tower} ${farm.tower + 1}${ko.towerKeep}` : '';
};
// 자동화: 화산섬을 연 뒤부터 가게에 나온다(그 전에는 너무 먼 값이라 보여 주지 않는다)
const autoRows = () => {
  const store = pic('barn', row(`${ko.barn} ${barnCount(farm).toLocaleString()}/${barnCap(farm).toLocaleString()}${ko.count}\n${barnNote()}`, ko.barnOpen, true, () => openShop(true, 'barn')));
  if (!farm.fields.volcano) return [store];
  const T = autoCfg.tractor, H = autoCfg.harvester, now = Date.now();
  return [
    pic('tractor', farm.tractor ? row(`${ko.tractor}\n${ko.tractorOwned}`, ko.owned, false, () => 0)
      : row(`${ko.tractor}\n${canTractor(farm) ? ko.tractorWhat : ko.tractorNeed}`, T.price, canTractor(farm) && farm.money >= T.price, () => buyTractor(farm))),
    ...(farm.harvester === null ? [pic('barn', row(`${ko.harvester}\n${ko.harvesterWhat}`, H.price, farm.money >= H.price, () => buyHarvester(farm, now)))] : []),
    store,
  ];
};
const renderShop = () => {
  if (win === 'smith') return renderSmith();
  if (win === 'bank') return renderBank();
  if (win === 'barn') return renderBarn();
  if (win === 'lands') return renderLands();
  if (win === 'tower') return renderTower();
  if (win === 'log') return renderLog();
  if (win === 'dex') return renderDex();
  if (win === 'set') return renderSet();
  if (win === 'bag') return renderBag();
  if (win === 'hero') return farm.heroes.length || draft ? renderHero() : (startDraft(-1), renderDraft());
  if (win === 'skill') return renderSkill();
  if (win === 'skin') return renderSkin();
  if (win === 'enchant') return renderEnchant();
  if (win === 'story') return renderPage();
  const next = fishCfg.rods[farm.rod + 1];
  const fd = field(), landCost = expandCost(here, fd.land);
  const goods = Object.entries(farm.inventory).filter(([id, c]) => c > 0 && sellPrice(id)).map(([id, c]) =>
    goodsTile('sell', id, c, { foot: price(worth(farm, id, c)), note: keepFor(id) }));
  // 두 가지가 넘으면 한 번에 판다. 뱃길에 낼 물건은 남긴다
  const free = Object.keys(farm.inventory).filter((id) => farm.inventory[id] > 0 && sellPrice(id) && !keepFor(id));
  const rest = button([free.reduce((n, id) => n + worth(farm, id, farm.inventory[id]), 0), true, () => free.forEach((id) => sell(farm, id)), 'gold wide'], ko.sellRest);
  rest.prepend(ko.sellRest);
  // 주문: 다 모은 것은 맨 위에 두어 그냥 팔아 버리지 않게 하고, 나머지는 아래에 둔다
  const orders = ordersOf(farm, Date.now()).map((o) => {
    const have = Math.min(o.n, o.done ? o.n : farm.inventory[o.id] ?? 0), ok = !o.done && have >= o.n;
    const div = pic(o.id, row(`${ko.order} ${names[o.id]} ${have}/${o.n}${ko.count}`, o.done ? ko.orderDone : ko.orderGive, ok, () => deliver(farm, o.id, Date.now()))), gauge = el('i'), pay = price(o.pay);
    gauge.style.setProperty('--v', `${(have / o.n) * 100}%`);
    pay.append(el('small', `${ko.orderPlain} ${won(worth(farm, o.id, o.n))}`));
    div.querySelector('span')!.append(gauge, pay);
    div.classList.add('ticket');
    return { ok, div };
  });
  const left = Object.entries(farm.seeds).filter(([, c]) => c > 0).map(([id, c]) => goodsTile('seed', id, c, { foot: price(seedWorth(id, c)) }));
  const empty = el('div', ko.nothingToSell);
  empty.className = 'empty';
  // 씨앗은 작물마다 카드 한 장
  const seedCard = (c: (typeof cropIds)[number]) => {
    const { seedPrice, growSeconds, sellPrice: pay } = crops[c], n = farmCfg.expandTiles, own = farm.seeds[c] ?? 0;
    const buy = (k: number) => { const b = button([`×${k}`, farm.money >= seedPrice * k, () => buySeed(farm, c, k)]); b.setAttribute('aria-label', `${ko.crops[c]} ${ko.seed} ${k}${ko.count} ${ko.buy} ${won(seedPrice * k)}`); return b; };
    const div = el('div', picOf(c), el('b', `${ko.crops[c]} ${ko.seed}`), price(seedPrice), el('small', `${+((growSeconds * pace(farm)) / 60).toFixed(1)}${ko.each} ${won(pay)}`),
      el('footer', buy(1), buy(n))); // 한 번 넓힌 만큼 한꺼번에
    if (own) div.append(el('i', `${own}${ko.have}`));
    div.className = 'row seed';
    return div;
  };
  const seeds = el('div', ...cropIds.map(seedCard));
  seeds.className = 'seeds';
  const cols = el('div',
    el('section', ...orders.filter((o) => o.ok).map((o) => o.div), el('h4', ko.sell, ...(goods.length ? [el('small', ko.tapMany)] : [])), ...(free.length > 1 ? [rest] : []), goods.length ? tiles(...goods) : empty,
      ...(left.length ? [el('h4', ko.seedLeft), tiles(...left)] : []),
      el('h4', `${ko.orders} · ${Math.ceil(nextOrders(Date.now()) / 60e3)}${ko.ordersNew}`), ...orders.filter((o) => !o.ok).map((o) => o.div), ...amountBar('sell', farm.inventory, ko.sell, (id, n) => sell(farm, id, n), (id, n) => worth(farm, id, n)),
      ...amountBar('seed', farm.seeds, ko.sell, (id, n) => sellSeed(farm, id, n), seedWorth)),
    el('section', el('h4', ko.seed), seeds, el('h4', ko.upgrades),
      pic('rod', next ? row(`${ko.rod} ${farm.rod + 2}${ko.rodLevel}\n${ko.rodWait} ${Math.round(100 - next.waitMul * 100)}%↓ · ${ko.rodRare} ${next.rareMul}${ko.times}${next.goldMul > 1 ? ` · ${ko.rodGold} ${next.goldMul}${ko.times}` : ''}`, next.price, farm.money >= next.price, () => buyRod(farm))
        : row(`${ko.rod}\n${ko.maxRod}`, '', false, () => 0)),
      pic('shard', row(`${ko.fish.shard}\n${ko.shardHave} ${farm.inventory.shard ?? 0}${ko.count} · ${ko.shardUp}`, shardCost(farm, Date.now()), farm.money >= shardCost(farm, Date.now()), () => buyShard(farm, Date.now()))),
      // 땅 넓히기는 그 땅의 가판대에서만(로비 상점에는 없다)
      ...!isFarm(place) ? [] : landCost !== undefined
        ? [pic('field', row(`${ko.places[here]} ${ko.goalExpand} ${fd.land + 1}${ko.rodLevel} \n+${farmCfg.expandTiles}${ko.tile}`, landCost, farm.money >= landCost && isReady(fd, Date.now()), () => {
          if (expand(farm, here)) growIsland();
        }))]
        : [pic('field', row(`${ko.goalExpand}\n${ko.landMax}`, '', false, () => 0))],
      ...autoRows()));
  cols.className = 'cols';
  const at = scrolls('section');
  shopEl.replaceChildren(head(ko.shopTitle), cols);
  shopEl.querySelectorAll('section').forEach((x, i) => (x.scrollTop = at[i] ?? 0));
};

const dust = (i: number) => {
  puffs.burst({ at: new THREE.Vector3(coords[i][0], 0.08, coords[i][1]), count: 26, color: '#8a5a36', size: 0.10, speed: 1.0, up: 1.2, life: 0.7, gravity: 4, spread: 0.7 });
};
const keys = new Set<string>();
// 다 자란 칸 하나를 거둔다
let reaps = 0, reapAt = 0; // 이어서 거둔 횟수
const reap = (i: number, keep = true) => {
  const got = harvest(farm, i, Date.now(), here, Math.random());
  if (got) {
    if (keep) save();
    reaps = performance.now() - reapAt < 1200 ? Math.min(reaps + 1, 10) : 0;
    reapAt = performance.now();
    sound.harvest(reaps, riding);
    const crop = field().tiles[i]!.crop;
    did('harvest');
    if (crop === 'iceflower') did('iceflower');
    const at = new THREE.Vector3(coords[i][0], 0.35, coords[i][1]);
    puffs.burst({ at, count: 34, color: crops[crop].color, size: 0.075, speed: 1.5, up: 2.6, life: 0.85, gravity: 6, spread: 0.6 });
    if (got > 1) puffs.burst({ at, count: 30, color: '#ffd86b', size: 0.07, speed: 1.6, up: 3, life: 1, gravity: 5, spread: 0.5 }); // 능력 덕에 하나 더
    puffs.burst({ at, count: 14, color: '#8fcf4f', size: 0.06, speed: 1.2, up: 2.0, life: 0.8, gravity: 5, spread: 0.6 });
  }
  return got;
};
// 다 자랐으면 거두고, 비었으면 고른 씨앗을 심는다
const work = (i: number) => {
  if (reap(i)) play('harvest', cropPrize(field().tiles[i]!.crop));
  else if (plant(farm, i, seed, Date.now(), here)) {
    save();
    play('plant');
    sound.plant();
    dust(i);
  }
};
let plowOk = 0; // 이때까지는 R 한 번에 갈아엎는다
let worked = -1; // E를 누른 채 마지막으로 지난 칸
let jumpNext = false, rollNext = false, reloadNext = false, rollLeft = 0, fireLeft = 0; // 조금 일찍 누른 구르기·쏘기를 기억하는 시간
let mySlot = 0, zoomOn = false; // 고른 무기(0 주무기, 1 보조무기), 핸드폰 조준 버튼을 켰는지
// 키보드와 화면 버튼이 같은 함수를 부른다
const press = (code: string) => {
  if (code === 'KeyE') worked = tileUnder();
  if (growing && !shopEl.hidden) return; // 섬이 커지는 동안에는 상점을 닫지 않는다
  if (code === 'KeyP') return void toggleFull();
  if (code === 'Escape') return void (shopEl.hidden ? openSet() : openShop(false)); // 창이 있으면 닫고, 없으면 설정을 연다
  if (voyage && code === 'KeyE') voyage.fast = true;
  if (code === 'KeyH' || code === 'KeyL') return leave(code === 'KeyH' ? here : 'lobby');
  if (voyage || !fight.me.alive) return;
  // C로도 구른다: 윈도우는 Shift를 다섯 번 이어 누르면 '고정 키' 창을 띄워 결투를 끊는다
  if (code === 'KeyV' && shopEl.hidden) return changeOption({ [viewKey()]: !options[viewKey()] });
  if (code.startsWith('Shift') && !isArena(place)) return; // 섬과 로비에서는 누르고 있는 동안 달린다
  if (code === 'Space' || code === 'KeyC' || code.startsWith('Shift')) return void ((shopEl.hidden || strolling()) && !growing && !riding && (code === 'Space' ? (jumpNext = true) : (rollNext = true)));
  if (isArena(place) && shopEl.hidden && !growing) {
    if (code === 'Digit1' || code === 'Digit2') return void (mySlot = +code.slice(5) - 1);
    if (code === 'KeyQ') return void (mySlot = 1 - mySlot);
    if (code === 'KeyR') return void (reloadNext = true);
    if (code === 'Aim') return void (zoomOn = !zoomOn);
  }
  if (code === 'KeyE' && !shopEl.hidden && win === 'story' && performance.now() - openedAt < cfg.story.hold * 1000) return; // 수확하던 E가 막 펼쳐진 쪽을 넘기지 않게
  if (code === 'KeyJ' && (shopEl.hidden || win === 'log')) return void (growing || openShop(!!shopEl.hidden, 'log'));
  if (code === 'Tab' && heroing()) return openShop(false);
  if (code === 'Tab' && (shopEl.hidden || win === 'bag')) return void (growing || openShop(!!shopEl.hidden, 'bag'));
  if (riding && shopEl.hidden) return void (code === 'KeyE' && ride(false)); // 타고 있는 동안 E는 내리기뿐이다
  if (code === 'KeyE' && (!shopEl.hidden || nearStall())) {
    return openShop(!!shopEl.hidden, 'shop');
  }
  if (!shopEl.hidden || growing) return;
  const dock = nearDock(), door = nearDoor();
  const drop = fight.dropNear(places.range); // 부두 앞에 떨어진 꾸러미도 먼저 줍는다
  if (code === 'KeyE' && drop) return takeDrop(drop);
  if (code === 'KeyE' && dock === explorer) return openShop(true, 'lands');
  if (code === 'KeyE' && dock && !canEnter(farm, dock.to)) return void ([message, messageLeft] = [ko.needHard, 3]);
  if (code === 'KeyE' && dock && restLeft(dock)) return void ([message, messageLeft] = [`${restLeft(dock)}${ko.needRest}`, 3]);
  if (code === 'KeyE' && dock) return void (inFight() || sail(dock));
  if (code === 'KeyE' && door) return useDoor(door.id);
  if (code === 'KeyE' && nearSite()) return pressSite();
  if (code === 'KeyE' && nearMachine(tractor.root, autoCfg.tractor.range)) return ride(true);
  if (code === 'KeyE' && nearMachine(barn.root, autoCfg.harvester.range)) return openShop(true, 'barn');
  if (code === 'KeyE' && nearMachine(tower.root, towerCfg.range)) return openShop(true, 'tower');
  if (code === 'KeyF') return pressFish();
  const i = tileUnder();
  const digit = cropIds[+code.replace('Digit', '') - 1];
  if (digit) seed = digit;
  else if (i < 0) return;
  else if (code === 'KeyE') work(i);
  else if (code === 'KeyR' && field().tiles[i] && performance.now() > plowOk) {
    // 잘못 눌러 작물을 잃지 않게 한 번 더 눌러야 갈아엎는다. 이어서 갈아엎는 동안은 다시 묻지 않는다
    plowOk = performance.now() + farmCfg.plowAgain * 1000;
    [message, messageLeft] = [`${stageOf(field().tiles[i], Date.now(), pace(farm)) ? ko.plowAgain : ko.plowBack} (${ko.crops[field().tiles[i]!.crop]})`, farmCfg.plowAgain];
  } else if (code === 'KeyR' && plow(farm, i, here)) {
    plowOk = performance.now() + farmCfg.plowAgain * 1000;
    messageLeft = 0;
    save();
    play('plow');
    sound.plow();
    dust(i);
  }
};
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type === 'text') return void (e.code === 'Enter' && !e.isComposing && e.target.blur()); // 이름을 쓰는 동안 글자가 조작 키로 들리지 않게
  if (asking && !shopEl.hidden && win === 'set') {
    e.preventDefault();
    if (e.code !== 'Escape') changeOption({ keys: rebind(options.keys, asking, e.code) });
    asking = '';
    return renderShop();
  }
  if (e.code === 'Tab') e.preventDefault(); // 단추 사이를 옮겨 다니지 않고 가방을 연다
  if (title) return void (e.ctrlKey || e.altKey || e.metaKey || /^F\d/.test(e.code) || begin());
  const code = actionOf(options.keys, e.code);
  if (!code) return;
  keys.add(code);
  if (!e.repeat) press(code);
});

// 핸드폰: 왼쪽 아래 조이스틱(누른 곳에서 끄는 방향으로 이동), 오른쪽 아래 버튼
const stick = { x: 0, z: 0 };
const padEl = document.getElementById('pad')!;
const knobEl = document.getElementById('knob')!;
const padMove = (e: PointerEvent) => {
  const rect = padEl.getBoundingClientRect();
  const r = rect.width / 2;
  if (!r) return padEnd(); // 민 채로 창이 열리면 조이스틱이 사라져 크기가 0이다. 0으로 나누면 캐릭터 위치가 깨져 화면이 검어진다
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
padEl.addEventListener('lostpointercapture', padEnd);
document.querySelectorAll<HTMLButtonElement>('#buttons button').forEach((b) => {
  let finger = -1, last = { x: 0, y: 0 };
  const code = b.dataset.code!, does = code === 'Reload' ? 'KeyR' : code, hold = code === 'Attack' || code === 'KeyE';
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    finger = e.pointerId;
    last = { x: e.clientX, y: e.clientY };
    if (code === 'Attack') fireLeft = cfg.feel.tap;
    if (hold) keys.add(code); // 누르고 있는 동안 이어 쏘기, 밭은 이어서 일하기
    if (code !== 'Attack') press(does);
  });
  // 결투장 버튼을 누른 엄지를 끌면 시점도 돈다
  if (b.classList.contains('fight')) {
    b.addEventListener('pointermove', (e) => e.pointerId === finger && swipe(last, e));
    for (const end of ['pointerup', 'pointercancel']) b.addEventListener(end, () => (finger = -1));
  }
  // 버튼이 창에 가려 사라져도 뗀 것을 놓치지 않게 창 전체에서도 듣는다
  if (hold) for (const end of ['pointerup', 'pointercancel', ...(code === 'Attack' ? [] : ['pointerleave'])]) b.addEventListener(end, () => keys.delete(code));
  if (code === 'KeyE') for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => (e as PointerEvent).pointerId === finger && keys.delete(code));
});
for (const [code, text] of [['Space', ko.jump], ['ShiftLeft', ko.roll], ['Aim', ko.aim], ['Reload', ko.reload], ['Attack', ko.fire]]) document.querySelector(`#buttons [data-code=${code}]`)!.textContent = text;
const keyLabel = (code: string, text: string, can: boolean) => {
  const b = document.querySelector(`#buttons [data-code=${code}]`)!, small = b.querySelector('small')!;
  b.classList.toggle('dim', !can);
  if (small.textContent !== text) small.textContent = text;
};
// 핸드폰 진동: 화면을 보지 않아도 입질과 맞은 것을 안다. 설정에서 끈다
const buzz = (kind: keyof typeof cfg.touch.buzz) => { if (isTouch && options.buzz) navigator.vibrate?.(cfg.touch.buzz[kind]); };
document.getElementById('touch')!.hidden = !isTouch;

// 핸드폰은 가로로만: 세로로 들고 있으면 화면 전체를 90도 돌려 가로로 보여 준다. 첫 터치에 되는 기기는 전체 화면 + 가로 고정
const portrait = matchMedia('(orientation: portrait)');
const turnScreen = () => document.documentElement.classList.toggle('turn', isTouch && portrait.matches);
turnScreen();
// 휴대폰은 손가락을 뗄 때만 전체 화면을 허락하므로 pointerup에서 요청하고, 될 때까지 다음 터치에 다시 해 본다
const page = document.documentElement as HTMLElement & { webkitRequestFullscreen?(): Promise<void> };
const installed = inApp || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
// 앱 안에서 연 화면(카카오톡·Claude 앱 등)은 전체 화면 요청이 '성공'해도 실제로는 주소창이 남는다. 화면 크기로 진짜인지 본다
const reallyFull = () => {
  const r = cfg.touch.fullRatio;
  return !!document.fullscreenElement && (!isTouch // PC는 브라우저 확대 비율에 따라 크기가 달라 재지 않는다
    || (Math.min(innerWidth, innerHeight) >= Math.min(screen.width, screen.height) * r
    && Math.max(innerWidth, innerHeight) >= Math.max(screen.width, screen.height) * r));
};
const goFull = async (): Promise<'ok' | 'fail' | 'fake' | 'none'> => {
  if (!page.requestFullscreen && !page.webkitRequestFullscreen) return 'none'; // 아이폰: 홈 화면에 추가해야만 전체 화면이 된다
  try {
    await (page.requestFullscreen ? page.requestFullscreen({ navigationUI: 'hide' }) : page.webkitRequestFullscreen!());
  } catch {
    return 'fail';
  }
  // PC 크롬·엣지는 Esc 한 번에 전체 화면을 풀어 버린다. Esc를 게임이 받아 설정을 열게 한다(길게 누르면 풀린다)
  if (!isTouch) (navigator as { keyboard?: { lock?(k: string[]): Promise<void> } }).keyboard?.lock?.(['Escape']).catch(() => {});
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
if (installed) navigator.storage?.persist?.().catch(() => {}); // 핸드폰 저장 공간이 모자라도 진행을 지우지 않게 부탁한다
const firstTouch = async (e: Event) => {
  if ((e.target as HTMLElement).dataset?.full || document.fullscreenElement) return removeEventListener('pointerup', firstTouch);
  const got = await goFull();
  if (got === 'fake') [message, messageLeft] = [ko.fullBlocked, 5];
  if (got !== 'fail') removeEventListener('pointerup', firstTouch);
};
if (!installed) addEventListener('pointerup', firstTouch);
// 홈 화면 앱은 이미 전체 화면이지만, 그대로 두면 메뉴바가 나올 때 창이 줄어든다. 전체 화면을 한 번 더 요청하면 메뉴바가 게임 위에 잠깐 비쳐 덮인다.
// 이때 뒤로 가기는 전체 화면부터 풀므로, 풀리면 뒤로 가기를 누른 것으로 이어 준다
else if (isTouch && !inApp) {
  addEventListener('pointerup', () => document.fullscreenElement || page.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}));
  document.addEventListener('fullscreenchange', () => document.fullscreenElement || document.hidden || !backReady || history.back());
}
const toggleFull = async () => {
  fullEl.blur();
  if (reallyFull()) return void document.exitFullscreen();
  const got = await goFull();
  if (got !== 'ok') [message, messageLeft] = [got === 'none' ? ko.fullHome : ko.fullBlocked, 5];
};
fullEl.onclick = toggleFull;
// 핸드폰 뒤로 가기: 창이 열려 있으면 창만 닫고, 아니면 한 번은 묻는다. 터치할 때마다 되돌아올 자리를 하나 마련해 둔다
let backReady = false;
if (isTouch) addEventListener('pointerup', () => { if (!backReady) history.pushState(null, ''), (backReady = true); });
addEventListener('popstate', () => {
  backReady = false;
  if (!shopEl.hidden) return void (growing || openShop(false));
  [message, messageLeft] = [ko.backAgain, 3];
});
const fullLabel = () => {
  fullEl.hidden = installed || reallyFull(); // 전체 화면이 되면 단추를 치운다. 끄는 것은 설정에서
  if (win === 'set' && !shopEl.hidden) renderShop();
};
fullLabel();
document.addEventListener('fullscreenchange', fullLabel);
addEventListener('resize', fullLabel);
addEventListener('keyup', (e) => keys.delete(actionOf(options.keys, e.code)));
addEventListener('blur', () => keys.clear());
const view = createView(renderer, scene, camera, (l) => {
  const q = look.quality[l];
  sun.castShadow = q.shadow > 0;
  blob.visible = !sun.castShadow;
  sun.shadow.mapSize.setScalar(q.shadow || 1);
  // 그림자 지도 한 칸에 조금 못 미치게 표면에서 띄워 읽는다. 기운 면은 셰이더가 맞춰 읽으므로(surface.ts tent) 더 띄우면 소매 같은 둥근 면에 계단이 생긴다
  sun.shadow.radius = cfg.light.shadowSoft * Math.sqrt(q.shadow / look.quality.high.shadow);
  sun.shadow.normalBias = (0.8 * 2 * cfg.light.shadowExtent) / sun.shadow.mapSize.x;
  fill.castShadow = q.farShadow > 0;
  farShadow.mapSize.setScalar(q.farShadow || 1);
  for (const s of [sun.shadow, farShadow]) s.map?.dispose(), (s.map = null);
  fitFar();
  renderer.shadowMap.autoUpdate = true;
  land.setGrass(q.grass);
}, water);
for (const e of ['pointerdown', 'pointerup', 'touchend']) addEventListener(e, sound.start); // 아이폰은 손가락을 뗄 때만 소리를 켤 수 있다
addEventListener('keydown', sound.start);
// 전체 화면에서 시스템 메뉴바가 잠깐 나와 화면이 조금 줄면, 게임은 원래 크기 그대로 두고 메뉴바가 위에 덮이게 한다.
// 메뉴바가 오래 남아 있으면(barSeconds) 버튼이 가려지지 않게 줄어든 크기에 맞춘다
let big = { w: 0, h: 0, edges: {} as Record<string, string> }, barTimer = 0, barLate = false;
const keepSize = () => {
  const root = document.documentElement, css = root.style, sides = ['--t', '--r', '--b', '--l'], [w, h] = [innerWidth, innerHeight], k = cfg.touch.barRatio;
  const full = isTouch && (installed || !!document.fullscreenElement) && !root.classList.contains('turn');
  if (!full || (w >= big.w && h >= big.h) || w > big.w || h > big.h || w < big.w * k || h < big.h * k) {
    for (const s of sides) css.removeProperty(s);
    const now = getComputedStyle(root);
    big = { w, h, edges: Object.fromEntries(sides.map((s) => [s, now.getPropertyValue(s)])) };
    clearTimeout(barTimer);
    [barTimer, barLate] = [0, false];
  }
  const keep = !barLate && (w < big.w || h < big.h);
  root.classList.toggle('keep', keep);
  if (!keep) return sides.forEach((s) => css.removeProperty(s));
  if (!barTimer) barTimer = window.setTimeout(() => { barLate = true; fit(); }, cfg.touch.barSeconds * 1000);
  // 줄어든 화면은 상태 표시줄만큼 내려와 있고, 폰을 반대로 눕히면 메뉴바가 왼쪽에 생겨 그만큼 오른쪽으로 밀린다. 되돌려 그림이 제자리에 있게 한다
  for (const [s, v] of Object.entries(big.edges)) css.setProperty(s, v);
  const left = screen.orientation?.angle === 270 ? big.w - w : 0;
  for (const [s, v] of [['--kw', big.w], ['--kh', big.h], ['--kx', -left], ['--ky', h - big.h]] as const) css.setProperty(s, `${v}px`);
};
const full = { w: 0, h: 0 }; // 화면 크기. 매 장면 물으면 그때마다 배치를 다시 셈한다
let behind = 0; // 창 뒤 배경을 몇 번째 건너뛰는 중인지
const fit = () => {
  turnScreen();
  keepSize();
  const [w, h] = [document.body.clientWidth, document.body.clientHeight];
  if (full.w === w && full.h === h) return; // 크기가 그대로면 다시 만들지 않는다
  Object.assign(full, { w, h });
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  view.resize(w, h);
};
view.apply();
new ResizeObserver(fit).observe(document.body); // 전체 화면이 되거나 주소창이 사라질 때도 꽉 채운다
addEventListener('resize', fit);
document.addEventListener('fullscreenchange', fit);
fit();

// 아래쪽 씨앗 칸: 눌러도 고를 수 있다. 땅을 옮기면 그 땅의 작물로 바뀐다
const slots = [0, 1, 2].map((i) => {
  const b = document.createElement('button');
  b.className = 'slot';
  b.innerHTML = '<i></i><svg viewBox="0 0 32 32" aria-hidden="true"></svg><b></b>';
  b.querySelector('i')!.textContent = String(i + 1);
  b.onclick = () => {
    press(`Digit${i + 1}`);
    b.blur();
  };
  document.getElementById('slots')!.append(b);
  return b;
});
const seedKeys = [1, 2, 3].map((n) => {
  const b = document.querySelector(`#buttons [data-code=Digit${n}]`)!;
  b.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"></svg><b></b>';
  return b;
});
const fillSlots = () => cropIds.forEach((c, i) => {
  slots[i].querySelector('svg')!.innerHTML = itemIcon[c];
  slots[i].setAttribute('aria-label', `${ko.crops[c]} ${ko.seed}`);
  seedKeys[i].firstElementChild!.innerHTML = itemIcon[c]; // 핸드폰 씨앗 버튼도 같은 그림
  seedKeys[i].setAttribute('aria-label', `${ko.crops[c]} ${ko.seed}`);
});
fillSlots();

// 결투장의 무기 칸: 1 주무기, 2 보조무기. PC는 아래쪽 가운데, 핸드폰은 쏘기 버튼 위
const armKeys = [...document.querySelectorAll<HTMLElement>('#arms button, #buttons .arm')];
for (const b of document.querySelectorAll<HTMLButtonElement>('#arms button')) b.onclick = () => { press(b.dataset.code!); b.blur(); };
function fillArms() {
  const { arms } = stats(farm);
  document.querySelectorAll<HTMLElement>('#arms button, #buttons .arm').forEach((b) => {
    const a = arms[+b.dataset.code!.slice(5) - 1];
    b.querySelector('svg')!.innerHTML = itemIcon[a.kind + a.tier];
    b.setAttribute('aria-label', armName(a));
  });
}
const showArms = () => armKeys.forEach((b) => {
  const k = +b.dataset.code!.slice(5) - 1, g = fight.me.arms[k].gun, text = g ? String(fight.me.ammo[k]) : '';
  b.classList.toggle('on', k === fight.me.slot);
  if (b.lastElementChild!.textContent !== text) b.lastElementChild!.textContent = text;
});

// ?lineup: 장비 3등급과 무기를 입힌 모습을(?lineup=skins면 스킨 6종, pirate처럼 스킨 이름이면 갑옷 0~3등급에 입힌 모습, hair면 머리 모양 16가지를, 윗줄이 여자) 나란히 세워 본다(개발 확인용)
const asked = new URLSearchParams(location.search).get('lineup');
const lineup = asked === 'hair' ? heroCfg.sexes.flat().map((hair, i) => {
  const p = createPlayer(scene, { face: { girl: i > 7, hair, tint: i % 8, skin: (i + 1) % heroCfg.skins.length, eye: i % heroCfg.eyes.length, scarf: i % 8 } });
  p.root.position.set(((i % 8) - 3.5) * 1.05, i > 7 ? 1.95 : 0, 1.4);
  return p;
}) : asked === 'skins' ? skinIds.map((id, i) => {
  const p = createPlayer(scene, { outfit: outfits[id] });
  p.root.position.set((i - 2.5) * 1.15, 0, 1.4);
  return p;
}) : asked && asked in outfits ? ([0, 1, 2, 3] as const).map((t) => {
  const p = createPlayer(scene, { outfit: outfits[asked as SkinId], top: t, pants: t });
  p.root.position.set((t - 1.5) * 1.5, 0, 1.4);
  return p;
}) : asked !== null
  ? ([[0, 'pistol', '#f0614c'], [1, 'rifle', '#f2b52c'], [2, 'smg', '#4f8fe0'], [3, 'shotgun', '#a46be0'], [2, 'sniper', '#4fbf6a'], [1, 'knife', '#39c5c8']] as [Armor, 'rifle', string][]).map(([armor, kind, color], i) => {
    const p = createPlayer(scene, { top: armor, pants: armor, arms: [armOfTier(kind, armor || 1), armOfTier('knife', armor)], color });
    p.root.position.set((i - 2.5) * 1.15, 0, 1.4);
    return p;
  })
  : [];

const loadEl = document.getElementById('loading')!;
// 타이틀: 섬을 멀리서 보여 주다가 누르면 카메라가 캐릭터에게 다가간다. 새로고침이나 저절로 다시 열릴 때는 건너뛴다
const titleEl = document.getElementById('title')!;
let title = !trying && !location.search.includes('lineup');
try { title &&= localStorage.getItem('island-title') !== 'off' && !sessionStorage.getItem('island-started'); } catch {} // 쿠키를 막아 둔 브라우저에서는 저장소를 읽기만 해도 오류가 난다
const asksHero = !trying && !location.search.includes('lineup') && (() => { try { return localStorage.getItem('island-title') !== 'off'; } catch { return true; } })();
// 처음 켜면 캐릭터부터 만든다. 예전부터 하던 사람도 한 번 만든다(가진 것은 그대로)
// 시작하면 조작 안내와 첫 캐릭터 만들기를 연다. 소리 켜기와 겹쳐 타이틀을 누르는 순간 멈칫하지 않게 한 장면에 하나씩 한다
const noHero = () => asksHero && !farm.heroes.length;
const welcome = () => {
  const steps = [() => {}, showHelp, ...(noHero() ? [() => startDraft(-1), () => openShop(true, 'hero')] : [])], next = () => { steps.shift()!(); if (steps.length) requestAnimationFrame(next); };
  requestAnimationFrame(next);
};
let titleK = +title;
titleEl.hidden = !title;
titleEl.querySelector('p')!.textContent = isTouch ? ko.startTouch : ko.start;
document.body.classList.toggle('title', title);
const begin = () => {
  if (!title || ready < 1) return;
  title = false;
  try { sessionStorage.setItem('island-started', '1'); } catch {}
  titleEl.classList.add('go');
  document.body.classList.remove('title');
  storyIn = cfg.title.seconds + cfg.story.wait;
  welcome();
};
titleEl.onclick = () => {
  begin();
  if (!isTouch && !noHero()) canvas.requestPointerLock()?.catch?.(() => {}); // 누른 김에 마우스로 둘러보게
};
const loadBar = document.getElementById('loadbar')!;
let ready = 0, foot = 0, sprayAt = 0, smokeIn = 0;
// 시점 돌리기: PC는 화면을 한 번 누르면 마우스가 잠겨 움직이기만 해도 돈다(Esc로 풀림). 핸드폰은 빈 화면 끌기. 방향키(←→↑↓). 휠이나 두 손가락으로 거리 조절
const turn = { yaw: 0, pitch: Math.atan2(cfg.camera.height - cfg.camera.lookHeight, cfg.camera.distance), zoom: 1 };
const RAD = Math.PI / 180, recoil = { up: 0, side: 0 }; // 반동: 시점에 얹었다가 저절로 되돌아온다
let sticky = false;
let spin = 0, heroK = 0, nearK = 0; // 캐릭터 창: 끌어서 돌린 각도, 앞에서 비추는 정도, 만드는 동안 다가간 정도
const rotateView = (dx: number, dy: number) => {
  if (heroing()) return void (spin += dx * 2);
  if (dx || dy) seaYaw = null;
  // 조준해서 화면이 확대된 만큼 느리게 돌아, 화면 속 상대를 따라가는 빠르기가 같다. 핸드폰은 상대가 조준점 가까이 있으면 조금 더 느리다
  const slow = (Math.tan((camera.fov - cfg.camera.rush.fov * rush) * RAD / 2) / Math.tan((eyeK > 0.5 ? cfg.camera.eye.fov : cfg.camera.fov) * RAD / 2)) * (sticky ? cfg.assist.stick : 1);
  [dx, dy] = [dx * options.look * slow, dy * options.look * slow];
  turn.yaw -= dx;
  // 튀어 오른 총구를 끌어내리면 반동부터 지운다. 그래야 다 쏜 뒤 시점이 아래로 처지지 않는다
  if (dy > 0) { const back = Math.min(dy, recoil.up); recoil.up -= back; dy -= back; }
  const { pitchMin, pitchMax, eye } = cfg.camera;
  turn.pitch = THREE.MathUtils.clamp(turn.pitch + dy, options[viewKey()] || peek ? -eye.pitch : pitchMin, options[viewKey()] || peek ? eye.pitch : pitchMax);
};
const canvas = renderer.domElement;
type Finger = { id: number; x: number; y: number };
let drag: Finger | null = null, second: Finger | null = null; // 빈 화면에 댄 첫 손가락(시점)과 둘째 손가락(거리)
const zoomBy = (k: number) => (turn.zoom = THREE.MathUtils.clamp(turn.zoom * k, cfg.camera.zoomMin, cfg.camera.zoomMax));
const locked = () => document.pointerLockElement === canvas;
// 결투장에서는 손가락마다 따로 시점을 돌린다. 조이스틱을 빗나간 왼손 엄지가 화면에 닿아 있어도 오른손 엄지가 듣는다
const lookers = new Map<number, { x: number; y: number }>();
canvas.addEventListener('pointerdown', (e) => {
  if (strolling()) return (relock = true), openShop(false); // 가방 바깥을 누르면 닫고 이어서 한다
  if (e.pointerType === 'mouse' && !heroing()) return void (locked() || canvas.requestPointerLock()?.catch?.(() => {}));
  const finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
  if (isArena(place)) return void lookers.set(e.pointerId, finger);
  if (!drag) drag = finger;
  else if (!second && Math.hypot(finger.x - drag.x, finger.y - drag.y) < Math.max(innerWidth, innerHeight) * cfg.touch.pinch) second = finger; // 조이스틱을 빗나간 왼손 엄지는 치지 않는다
});
// 마우스가 잠긴 동안: 왼쪽 = 공격, 오른쪽(누르고 있기) = 조준
addEventListener('mousedown', (e) => {
  if (!locked()) return;
  if (e.button === 0) fireLeft = cfg.feel.tap;
  keys.add(`Mouse${e.button}`);
});
addEventListener('mouseup', (e) => keys.delete(`Mouse${e.button}`));
addEventListener('mousemove', (e) => locked() && rotateView(e.movementX * cfg.camera.mouseSpeed, e.movementY * cfg.camera.mouseSpeed));
// Esc는 마우스 고정만 풀고 키로는 오지 않는다. 풀리면 설정을 연다(다른 창으로 간 것은 빼고)
// 풀렸다는 소식은 조금 늦게 온다. 창을 열자마자 닫으면 닫은 뒤에 와서, 게임이 푼 것(letGo)은 Esc로 보지 않는다
document.addEventListener('pointerlockchange', () => {
  if (locked()) letGo = false;
  else if (held && !letGo && shopEl.hidden && document.hasFocus()) openSet(), (relock = true);
  held = locked();
});
canvas.addEventListener('pointermove', (e) => {
  const looker = lookers.get(e.pointerId);
  if (looker) return swipe(looker, e);
  if (drag && second) {
    // 두 손가락: 벌리면 가까이, 오므리면 멀리
    const f = drag.id === e.pointerId ? drag : second.id === e.pointerId ? second : null, gap = Math.hypot(drag.x - second.x, drag.y - second.y);
    if (!f) return;
    [f.x, f.y] = [e.clientX, e.clientY];
    return void zoomBy(gap / Math.max(1, Math.hypot(drag.x - second.x, drag.y - second.y)));
  }
  if (drag?.id !== e.pointerId) return;
  swipe(drag, e);
});
// 손가락이 움직인 만큼 시점을 돌린다
function swipe(last: { x: number; y: number }, e: PointerEvent) {
  let [dx, dy] = [e.clientX - last.x, e.clientY - last.y];
  if (document.documentElement.classList.contains('turn')) [dx, dy] = [dy, -dx]; // 돌린 화면 기준으로
  rotateView(dx * cfg.camera.dragSpeed, dy * cfg.camera.dragSpeed);
  [last.x, last.y] = [e.clientX, e.clientY];
}
const dragEnd = (e: PointerEvent) => {
  lookers.delete(e.pointerId);
  if (drag?.id === e.pointerId) [drag, second] = [second, null];
  if (second?.id === e.pointerId) second = null;
};
canvas.addEventListener('pointerup', dragEnd);
canvas.addEventListener('pointercancel', dragEnd);
addEventListener('contextmenu', (e) => e.preventDefault());
// 아이폰은 touch-action: none을 무시하고, 빠르게 이어 누르면 페이지를 통째로 1.6배 키운다(WebKit 버그 218015). 이어 누른 손가락을 뗄 때를 게임이 받아 막고,
// 그러면 단추가 눌리지 않으므로 누르기는 직접 이어 준다. 두 손가락으로 벌려 키우는 것도 막는다
if ('ongesturestart' in window) {
  for (const e of ['gesturestart', 'gesturechange']) addEventListener(e, (g) => g.preventDefault(), { passive: false });
  // 조이스틱·단추·빈 화면은 포인터로만 듣는다. 대는 순간부터 막아 확대도, 이어 누르다 길게 누르면 뜨는 돋보기도 시작되지 않게 한다
  for (const el of [canvas, document.getElementById('touch')!]) el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  const down = new Map<number, Touch>();
  let last = -Infinity;
  addEventListener('touchstart', (e) => { for (const t of e.changedTouches) down.set(t.identifier, t); }, { passive: true, capture: true });
  addEventListener('touchend', (e) => {
    const quick = e.timeStamp - last < cfg.touch.again * 1000, t = e.changedTouches[0], from = down.get(t.identifier), el = e.target as HTMLElement;
    for (const x of e.changedTouches) down.delete(x.identifier);
    last = e.timeStamp;
    if (!quick || !e.cancelable || el instanceof HTMLInputElement) return; // 이름 칸과 막대는 그대로 둔다
    e.preventDefault();
    if (from && Math.hypot(t.clientX - from.clientX, t.clientY - from.clientY) < cfg.touch.slip) el.click();
  }, { passive: false });
}
// 그래도 어떤 까닭으로든 페이지가 커지면 바로 원래 크기로 되돌린다
const lens = document.querySelector<HTMLMetaElement>('meta[name=viewport]')!, plain = lens.content;
visualViewport?.addEventListener('resize', () => {
  if (visualViewport!.scale < 1.01) return;
  lens.content = `${plain}, minimum-scale=1`;
  setTimeout(() => (lens.content = plain), 300);
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (isArena(place)) return void (Math.abs(e.deltaY) > 3 && (mySlot = +(e.deltaY > 0))); // 결투장에서는 무기를 바꾼다
  zoomBy(Math.exp(e.deltaY * 0.001));
}, { passive: false });
// 카메라와 캐릭터 사이를 건물·기둥·벽·바위가 가리면 카메라는 그대로 두고, 가리는 것을 통째로 비쳐 보이게 한다
// (카메라를 당기거나 들면 결투 중 시점이 흔들리고, 큰 건물 앞에서는 지붕이나 머리만 보인다)
let ruinList: THREE.Object3D[] = [];
const findBoxes = () => {
  hides.clear();
  ruinList = isFarm(place) ? [stall, tower.root, ...blockers] : blockers;
};
// 비쳐 보이게 하는 재질은 물체마다 하나씩 만든다
type Thin = { solid?: THREE.Material; ghost?: THREE.Material; skin?: THREE.SkinnedMesh };
const ghostOf = (o: THREE.Mesh) => {
  const u = o.userData as Thin;
  if (!u.ghost) {
    const m = (u.solid = o.material as THREE.Material);
    u.ghost = Object.assign(m.clone(), { onBeforeCompile: m.onBeforeCompile, customProgramCacheKey: m.customProgramCacheKey, transparent: true, depthWrite: false }); // 깊이를 남기면 너머의 물결이 지워진다
  }
  return u.ghost;
};
// 셰이더를 모두 준비한다. 비쳐 보이는 재질은 셰이더가 따로라, 처음 가릴 때 멈칫하지 않게 재질 종류마다 하나씩 함께 한다
const warmUp = () => {
  const kinds = new Map<unknown, THREE.Mesh>();
  for (const r of [...ruinList, ...body]) r.traverse((o) => { if (o instanceof THREE.Mesh && !kinds.has(o.material)) kinds.set(o.material, o); });
  return view.warm([...kinds.values()], ghostOf);
};
const seeThru = (o: THREE.Mesh, hides: boolean, dt: number, to: number) => {
  const u = o.userData as Thin;
  if (!hides && (!u.ghost || o.material === u.solid)) return false;
  ghostOf(o);
  u.ghost!.opacity += ((hides ? to : 1) - u.ghost!.opacity) * Math.min(1, cfg.camera.ghostSpeed * dt);
  o.material = u.ghost!.opacity > 0.98 ? u.solid! : u.ghost!;
  return true;
};
// 내 몸은 겉면의 깊이부터 남겨, 비쳐 보여도 뒤통수로 눈이나 몸속의 끈이 겹쳐 보이지 않게 한다. 물보다 나중에 그려 너머의 물결은 남는다
const thinSelf = (o: THREE.SkinnedMesh, hides: boolean, dt: number) => {
  seeThru(o, hides, dt, cfg.camera.ghostSelf);
  const u = o.userData as Thin, thin = !!u.ghost && o.material === u.ghost;
  if (thin && !u.skin) {
    u.skin = new THREE.SkinnedMesh(o.geometry, Object.assign(u.ghost!.clone(), { onBeforeCompile: u.solid!.onBeforeCompile, customProgramCacheKey: u.solid!.customProgramCacheKey, colorWrite: false, depthWrite: true }));
    u.skin.bind(o.skeleton, o.bindMatrix);
    u.skin.boundingSphere = o.boundingSphere;
    o.add(Object.assign(u.skin, { renderOrder: 6.5 }));
  }
  if (u.skin) u.skin.visible = thin, o.renderOrder = thin ? 7 : 0;
};
findBoxes();
let selfHid = false; // 내 몸이 상대를 가려 비쳐 보이는 중
const hitAt = new THREE.Vector3();
const camSide = new THREE.Vector3(), camUp = new THREE.Vector3(), zero = new THREE.Vector3(), from = new THREE.Vector3();
const pivot = new THREE.Vector3(0, cfg.camera.lookHeight, 0), pivotTo = new THREE.Vector3(), back = new THREE.Vector3();
let eyeK = 0; // 0 = 3인칭, 1 = 1인칭
let inside = false, peek = false; // 1인칭인지, 3인칭으로 싸우다 조준하는 동안만 1인칭으로 보는지
const turned = { yaw: 0, pitch: 0 }; // 드나들며 돌린 각도. 3인칭 각도 = 1인칭 각도 + turned
let aimK = 0, hurtLeft = 0, fightTip = 0, stopLeft = 0, trauma = 0;
const waist = new THREE.Vector3(), toMe = new THREE.Vector3(), ahead = new THREE.Vector3(), lit = new THREE.Vector3(), across = new THREE.Vector3(), along = new THREE.Vector3();
const angleBy = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
// 핸드폰만: 쏘는 동안 조준점 가까이 보이는 상대가 있으면 시점을 그쪽 몸통으로 살짝 끌고, 총알도 조금 휘어 준다. PC에는 없다
const helpAim = (face: number, aim: number, firing: boolean, dt: number): [number, number] => {
  sticky = false;
  const me = fight.me, A = cfg.assist, g = armOf(me).gun, eye = eyeOf(me);
  if (!isTouch) return [face, aim];
  let best: { yaw: number; pitch: number; off: number } | null = null;
  for (const { f } of fight.bots()) {
    const d = Math.hypot(f.x - eye.x, f.z - eye.z);
    if (!f.alive || f.shield > 0 || d > (g ? g.range[1] : A.knife) || !(g ? sees(fight.w, me, f) : seeThrough(me, f, blocks))) continue;
    // 몸통 높이 안에서는 위아래로 끌지 않는다(머리를 노리는 것은 손의 몫)
    const y = THREE.MathUtils.clamp(eye.y + Math.tan(aim) * d, f.y + A.low, f.y + A.high), yaw = angleBy(Math.atan2(f.x - eye.x, f.z - eye.z) - face), pitch = Math.atan2(y - eye.y, d) - aim, off = Math.hypot(yaw, pitch);
    if (off < A.cone + A.near / d && off < (best?.off ?? Infinity)) best = { yaw, pitch, off };
  }
  if (!best) return [face, aim];
  sticky = true;
  if (!firing) return [face, aim];
  const k = Math.min(1 - Math.exp(-A.pull * dt), (A.speed * dt) / (best.off || 1));
  // 끌어내리거나 옆으로 끄는 만큼 반동부터 지운다. 그래야 쏘기를 멈춘 뒤 시점이 처지거나 돌지 않는다
  let [side, down] = [best.yaw * k, -best.pitch * k];
  if (side * recoil.side < 0) { const back = Math.sign(side) * Math.min(Math.abs(side), Math.abs(recoil.side)); recoil.side += back; side -= back; }
  if (down > 0) { const back = Math.min(down, recoil.up); recoil.up -= back; down -= back; }
  turn.yaw += side;
  turn.pitch += down;
  const bend = Math.min(1, A.bend / (best.off || 1));
  return [face + best.yaw * bend, aim + best.pitch * bend];
};
// 겨눈 쪽: 1인칭은 보는 쪽 그대로, 3인칭은 조준점이 가리키는 곳을 눈에서 다시 겨눈다
const aimFor = (viewPitch?: number): [number, number] => {
  if (viewPitch !== undefined) return [turn.yaw + recoil.side + Math.PI, -viewPitch];
  camera.getWorldDirection(ahead);
  const skip = Math.max(0, ahead.dot(toMe.copy(player.position).setY(pivot.y).sub(camera.position))); // 카메라와 나 사이에 있는 것은 넘긴다
  const at = toMe.copy(camera.position).addScaledVector(ahead, skip);
  return aimTo(fight.me, at.addScaledVector(ahead, trace(fight.w, fight.me, { x: at.x, y: at.y, z: at.z, dx: ahead.x, dy: ahead.y, dz: ahead.z }).d));
};
// 3인칭에서 조준하거나 놓을 때, 조준점이 가리키던 곳을 그대로 가리키게 시점을 돌린다(눈과 어깨 뒤는 자리가 달라 같은 각도로는 빗나간다)
const peekTo = (on: boolean) => {
  const was = { yaw: turn.yaw, pitch: turn.pitch };
  if (on) {
    const [face, aim] = aimFor();
    turn.yaw = face - Math.PI - recoil.side;
    turn.pitch = recoil.up - aim;
  } else {
    const me = fight.me, e = eyeOf(me), [yaw, up] = [turn.yaw + recoil.side, recoil.up - turn.pitch];
    const ray = { ...e, dx: -Math.sin(yaw) * Math.cos(up), dy: Math.sin(up), dz: -Math.cos(yaw) * Math.cos(up) };
    const at = toMe.set(e.x, e.y, e.z).addScaledVector(ahead.set(ray.dx, ray.dy, ray.dz), trace(fight.w, me, ray).d).sub(pivot);
    turn.yaw = Math.atan2(-at.x, -at.z) - recoil.side;
    turn.pitch = THREE.MathUtils.clamp(recoil.up - Math.atan2(at.y, Math.hypot(at.x, at.z)), cfg.camera.pitchMin, cfg.camera.pitchMax);
  }
  const by = { yaw: angleBy(turn.yaw - was.yaw), pitch: turn.pitch - was.pitch };
  [turned.yaw, turned.pitch] = on ? [-by.yaw, -by.pitch] : [by.yaw, by.pitch];
  [lookedAt.yaw, lookedAt.pitch] = [lookedAt.yaw + by.yaw, lookedAt.pitch + by.pitch]; // 총이 휘청이지 않게
};
// 내가 떨어뜨린 짐: 화면 안이면 그 위에, 밖이면 그쪽 가장자리에 거리와 남은 시간을 보여 준다. 봇이 주워 갔으면 그 봇을 가리킨다
const lostEl = document.getElementById('lost')!, lostAt = new THREE.Vector3();
// 둘레에 아무도 안 보인 지 조금 지나면 가장 가까운 상대가 있는 쪽을 알려 준다
let sawFoe = 0;
const quietFoe = () => {
  const me = player.position, foes = fight.bots().map((b) => b.f).filter((f) => f.alive);
  const far = (f: { x: number; z: number }) => Math.hypot(f.x - me.x, f.z - me.z);
  if (!fight.me.alive || foes.some((f) => far(f) < cfg.lost.near && sees(fight.w, fight.me, f))) sawFoe = fight.w.time;
  return fight.w.time - sawFoe > cfg.lost.quiet ? foes.sort((a, b) => far(a) - far(b))[0] : undefined;
};
// 화면 안이면 그 자리 위에, 밖이면 그쪽 가장자리에 글을 띄운다
const pin = (at: { x: number; z: number }, high: number, text: string, range: { top: number; bottom: number }) => {
  lostAt.set(at.x, high, at.z).applyMatrix4(camera.matrixWorldInverse);
  const behind = lostAt.z > 0, side = Math.sign(lostAt.x) || 1;
  lostAt.applyMatrix4(camera.projectionMatrix);
  const x = behind ? side : lostAt.x, edge = Math.abs(x) > cfg.lost.edge;
  const { w: W, h: H } = full;
  const px = ((THREE.MathUtils.clamp(x, -cfg.lost.edge, cfg.lost.edge) + 1) / 2) * W, py = edge ? cfg.lost.side * H : THREE.MathUtils.clamp((1 - lostAt.y) / 2, range.top, range.bottom) * H;
  lostEl.classList.toggle('edge', edge);
  setText('lost', edge ? (x < 0 ? `◀ ${text}` : `${text} ▶`) : text);
  // 왼쪽 위의 목표와 조작 안내를 덮지 않는다
  const top = helpBox && px - cfg.lost.half < helpBox.right ? helpBox.bottom + cfg.lost.row : cfg.nameTag.top + cfg.lost.row;
  lostEl.style.transform = `translate(${px}px, ${Math.max(py, top)}px) translate(-50%, -50%)`;
};
// 처음 하는 사람에게 지금 목표가 있는 자리를 가리킨다. 그 자리에 서면 단추 안내가 이어받는다
const showGuide = (now: number) => {
  const g = place === 'home' && !riding ? goalOf(farm, now) : null, me = player.position;
  lostEl.classList.toggle('guide', !!g);
  if (!g || g.have < g.n || farm.land > 2) return;
  const far = (p: { x: number; z: number }) => Math.hypot(p.x - me.x, p.z - me.z);
  const tile = (ok: (t: (typeof farm.tiles)[number]) => boolean) => coords.map(([x, z]) => ({ x, z })).filter((_, i) => ok(farm.tiles[i])).sort((a, b) => far(a) - far(b))[0];
  const seeds = Object.values(farm.seeds).some((c) => c! > 0), edge = Math.abs(me.x) > Math.abs(me.z) ? { x: Math.sign(me.x) * limit, z: me.z } : { x: me.x, z: (Math.sign(me.z) || 1) * limit };
  const [at, text, done] = g.kind === 'harvest' ? [tile((t) => stageOf(t, now, pace(farm)) === 2), ko.guide.harvest, stageOf(farm.tiles[tileUnder()], now, pace(farm)) === 2] as const
    : g.kind === 'plant' && seeds ? [tile((t) => !t), ko.guide.plant, tileUnder() >= 0 && !farm.tiles[tileUnder()]] as const
    : g.kind === 'fish' ? [edge, ko.guide.fish, !!castSpot()] as const
    : g.kind === 'plant' || g.kind === 'expand' ? [stall.position, g.kind === 'plant' ? ko.guide.seed : ko.guide.expand, nearStall()] as const : [null, '', true] as const;
  lostEl.hidden = !at || done;
  if (!lostEl.hidden) pin(at!, at === stall.position ? cfg.guide.stall : cfg.guide.high, text, cfg.guide);
};
const showLost = (on: boolean) => {
  const t = Date.now() / 1000;
  const bot = mine?.taken ? fight.bots().find((b) => b.f.id === mine!.taken && b.bag.includes(mine!))?.f : undefined;
  if (mine && !bot && !dropAlive(mine, t)) {
    if (!mine.taken) [message, messageLeft] = [ko.lostGone, 3];
    mine = null;
  }
  if (bot && thief !== mine!.id) (thief = mine!.id), ([message, messageLeft] = [`${bot.name}: ${ko.stolen}`, 4]);
  const foe = on && !mine ? quietFoe() : undefined, at = bot ?? mine ?? foe;
  lostEl.hidden = !on || !at;
  lostEl.classList.toggle('foe', !!foe);
  if (lostEl.hidden || !at) return;
  const far = Math.hypot(at.x - player.position.x, at.z - player.position.z);
  const text = `${bot ? `${ko.lostBy} ${bot.name}` : mine ? ko.lost : ko.foeNear} ${Math.round(far)}m${bot || !mine ? '' : ` · ${Math.ceil(pvpCfg.dropSeconds - (t - mine.at))}${ko.sec}`}`;
  lostEl.hidden = !!mine && !bot && far < cfg.lost.close; // 바로 옆에 있을 때는 상대 이름을 가리기만 한다
  pin(at, 2.6, text, cfg.lost);
};
// 꾸러미 줍기: 장비는 빈 자리면 바로 입는다
const lootText = (l: Loot) => [...(l.money ? [won(l.money)] : []), ...l.items.map(gearName), ...Object.entries(l.goods).map(([k, n]) => `${names[k]} ${n}`)].join(' · '); // 돈이 먼저다. 긴 글은 끝이 핸드폰 단추에 가린다
const takeDrop = (d: Parameters<typeof pickUp>[0]) => {
  const loot = pickUp(d, 'me', Date.now() / 1000);
  if (!loot) return;
  receive(farm, loot);
  dress();
  save();
  sound.coin();
  [message, messageLeft] = [`${ko.picked}: ${lootText(loot)}`, 3];
};
// 전투에서 일어난 일: 내 동작, 처치 보상(이지만), 쓰러짐, 처치 소식
const feed = (mine: boolean, by: string, how: string, to: string) => {
  const line = el('div', el('b', by), el('span'), el('b', to));
  line.children[1].innerHTML = how;
  line.classList.toggle('mine', mine);
  feedEl.prepend(line);
  setTimeout(() => line.remove(), 6000);
  while (feedEl.children.length > 4) feedEl.lastChild!.remove();
};
const shake = (k: number) => { if (options.shake) trauma = Math.min(1, trauma + k); };
let clashAt = -99; // 마지막으로 맞거나 맞힌 때. 음악이 이때 가장 세다
const onFight = (e: ReturnType<typeof fight.update>[number]) => {
  if ((e.type === 'shoot' || e.type === 'swing') && e.who === 'me') fireLeft = 0; // 한 번 누르면 한 발
  if (e.type === 'roll' && e.who === 'me') play('roll');
  if (e.type === 'land') { // 내려선 순간: 떨어진 빠르기만큼 먼지가 인다. 소리(fight.ts)와 무릎 눌림(character.ts)도 같은 장면에서 시작한다
    const f = fight.fighter(e.who)!, k = Math.min(1, e.speed / 5);
    puffs.burst({ at: new THREE.Vector3(f.x, 0.03, f.z), count: Math.round(4 + 12 * k), color: dustColor, size: 0.1 + 0.08 * k, speed: 0.5 + 1.1 * k, up: 0.35, life: 0.55, gravity: 1, spread: 0.3 });
    if (e.who === 'me') shake(cfg.feel.shakeLand * k);
  }
  if (e.type === 'shoot' && e.who === 'me') {
    const [up, side] = kickOf(armOf(fight.me).gun!, e.nth), calm = 1 - cfg.recoil.ads * fight.me.ads;
    recoil.up += up * RAD * calm;
    recoil.side += side * RAD * calm;
    shake(up * cfg.recoil.shake);
  }
  if ((e.type === 'hit' || e.type === 'kill') && (e.to === 'me' || e.from === 'me')) clashAt = shared.uTime.value;
  if (e.type === 'hit' && e.to === 'me') {
    play('hurt');
    buzz('hurt');
    hurtLeft = 0.35;
    [hitBy, hitByLeft] = [fight.fighter(e.from), cfg.feel.hitFrom];
  }
  // 맞힌 표시: 조준점에 ×가 번쩍인다(머리는 붉게, 쓰러뜨리면 크게)
  if ((e.type === 'hit' || e.type === 'kill') && e.from === 'me') {
    markEl.className = e.type === 'kill' ? 'kill' : e.head || e.back ? 'head' : '';
    markLeft = cfg.feel.mark;
  }
  // 칼로 베거나 쓰러뜨리면 아주 잠깐 멈칫하고, 맞으면 화면이 흔들린다. 총을 쏘는 동안은 멈추지 않는다
  if ((e.type === 'hit' || e.type === 'kill') && (e.from === 'me' || e.to === 'me')) {
    const F = cfg.feel;
    if (e.from === 'me') stopLeft = Math.max(stopLeft, e.type === 'kill' ? F.killStop : e.kind === 'knife' ? F.hitStop : 0);
    shake(e.type === 'kill' ? F.shakeKill : e.to === 'me' ? F.shakeTake : 0);
  }
  if (e.type !== 'kill') return;
  // 노멀·하드의 봇은 입은 장비를 하나씩 반반 확률로 떨어뜨린다(봇 보상은 사람의 절반). 하드에서는 사람처럼 들고 들어온 돈(입장 조건만큼)도 떨어뜨린다
  const bot = fight.fighter(e.to)!;
  let fell: keyof typeof ko.fell = 'none';
  if (bot.bot && (place === 'normal' || place === 'hard')) {
    const items = !bot.armor ? [] : [armOf(bot).kind, 'top' as const, 'pants' as const].filter(() => Math.random() < pvpCfg.botRate)
      .map((kind) => ({ id: 'b', kind, tier: bot.armor as 1, slots: [null, null, null], found: true as const }));
    const mineToo = fight.takeBag(bot.id), money = place === 'hard' ? pvpCfg.hardEntry : 0, loot = mergeLoot([...mineToo.map((d) => d.loot), { items, goods: {}, money }]);
    if (items.length || money || mineToo.length) {
      const d: Drop = { id: `${mineToo.length ? 'me' : bot.id}${Date.now()}`, x: bot.x, z: bot.z, at: Date.now() / 1000, loot, taken: null };
      fight.addDrop(d);
      if (mineToo.length) mine = d;
      fell = mineToo.length ? 'mine' : money ? 'money' : 'gear';
    }
  }
  const [from, to] = [fight.fighter(e.from)!, fight.fighter(e.to)!];
  const nameOf = (f: typeof from) => (f.id === 'me' ? ko.me : f.name);
  feed(e.from === 'me' || e.to === 'me', nameOf(from), icon(`${e.kind}${armOf(from).tier}`) + (e.head ? '<u></u>' : ''), nameOf(to));
  if (e.from === 'me') {
    score.kill++;
    farm.pvp.best = Math.max(farm.pvp.best ?? 0, ++score.run); // 쓰러지지 않고 이어서 쓰러뜨린 횟수
    if (score.run > 1) sound.streak(score.run);
    did('kill'), place === 'hard' && did('champion');
    save();
  }
  const streak = score.run > 1 ? `${score.run}${ko.streak} ${ko.killed}! ` : '';
  if (e.to === 'me') {
    [watch, downAt] = [from.id, fight.w.time];
    const tips = [...(worn(farm, 'main') ? [] : [`${ko.bareTip} (${won(priceOf(1, 'rifle'))})`]), ...(ko.tips[e.kind as 'rifle'] ?? []), ...ko.tips.any];
    setText('downBy', `${from.name}(${armName(armOf(from))})${ko.downBy}`);
    setText('tip', tips[score.down++ % tips.length]);
    score.run = 0;
    play('die');
    recoil.up = recoil.side = 0;
    buzz('down');
    fight.down(farm.pvp);
    did('down');
    const d = dropOnDeath(farm, place, fight.me, Date.now() / 1000, `me${Date.now()}`, drawn);
    undraw();
    if (d) {
      fight.addDrop(d);
      mine = d;
      dress();
      [message, messageLeft] = [ko.dropped, 4];
    }
    save();
  } else if (e.from === 'me' && place === 'easy') {
    const t = Date.now() / 1000, victimSpawnedAt = t - (fight.w.time - to.spawnedAt);
    const pay = killReward(farm.pvp, to.name, t, { friend: isFriend(to.name), bot: to.bot, victimSpawnedAt });
    farm.money += pay;
    save();
    if (pay) sound.coin();
    message = streak + (pay ? `${to.name} ${ko.killed} +${won(pay)}` : `${to.name} ${ko.killed} · ${ko.noPay[noPay(farm.pvp, t, victimSpawnedAt)]}`);
    messageLeft = 2.5;
  } else if (e.from === 'me') [message, messageLeft] = [`${streak}${to.name} ${ko.killed} · ${ko.fell[fell]}`, 2.5];
};
// 화면이 따라갈 곳: 평소에는 나, 쓰러져 있으면 잠시 뒤부터 나를 쓰러뜨린 상대(그도 쓰러지면 가까운 다른 상대)
const watched = (): { x: number; y: number; z: number } => {
  if (fight.me.alive || fight.w.time - downAt < cfg.camera.watchDelay) return player.position;
  let f = fight.fighter(watch);
  if (!f?.alive) f = fight.bots().map((b) => b.f).filter((b) => b.alive).sort((a, b) => Math.hypot(a.x - pivot.x, a.z - pivot.z) - Math.hypot(b.x - pivot.x, b.z - pivot.z))[0];
  if (f) watch = f.id;
  return f ?? player.position;
};
// 맞으면 때린 상대가 있는 쪽을 화면 가운데 둘레에 붉게 가리킨다(위 = 보는 쪽). 등 뒤에서 쏜 상대도 찾을 수 있다
const fromEl = document.getElementById('from')!;
let hitBy: ReturnType<typeof fight.fighter>, hitByLeft = 0;
const inFight = () => isArena(place) && (fight.me.rest < 1.5 || hitByLeft > 0); // 쏘거나 맞는 동안
const showHitFrom = (dt: number) => {
  hitByLeft = Math.max(0, hitByLeft - dt);
  fromEl.hidden = !hitBy || !hitByLeft || !isArena(place) || !fight.me.alive;
  if (fromEl.hidden) return;
  const [dx, dz] = [hitBy!.x - fight.me.x, hitBy!.z - fight.me.z], [s, c] = [Math.sin(turn.yaw), Math.cos(turn.yaw)];
  fromEl.style.transform = `rotate(${Math.atan2(dx * c - dz * s, -dx * s - dz * c)}rad)`;
  fromEl.style.opacity = String(Math.min(1, (hitByLeft / cfg.feel.hitFrom) * 1.6));
};
const [skillsEl, reloadEl, shieldEl, markEl, scopeEl, ammoEl] = ['skills', 'pull', 'shield', 'mark', 'scope', 'ammo'].map((id) => document.getElementById(id)!);
let markLeft = 0;
const rollEl = document.querySelector<HTMLElement>(isTouch ? '#buttons [data-code=ShiftLeft]' : '#cdRoll')!; // 핸드폰은 구르기 버튼이 차오른다
const cooldown = (e: HTMLElement, k: number) => {
  const v = Math.max(0, Math.min(1, k));
  e.style.setProperty('--k', `${v * 100}%`);
  e.classList.toggle('wait', v < 1);
};
const timer = new THREE.Timer();
let frames = 0, fpsTime = 0;
(window as unknown as { game: object }).game = ({ get player() { return player; }, get play() { return play; }, get pose() { return pose; }, camera, fishModel, lineup, farm, cropModels, stageOf, turn, fishing: () => fishing, ready: () => ready === 1, place: () => place, go: (to: PlaceId) => { const d = enter(to, place); player.position.set(d.x, 0, d.z); }, voyage: () => voyage, docks: () => docks, doors: () => doors, explorer: () => explorer, coords: () => coords, fight, arena, renderer, scene, daytime, sea });

if (trying) {
  const d = enter(tryLand as PlaceId, 'home');
  player.position.set(d.x, 0, d.z);
}

// 핸드폰을 켜 둔 채 작물이 자라기를 기다리는 동안은 30번만 그려 발열과 배터리를 아낀다. 만지면 바로 되돌아온다
let lastTick = -1e9, touchedAt = 0, idle = false, gap = 0, half = false; // gap: 요즘 한 장면에 걸리는 시간(1000분의 1초), half: 이번 장면은 반사를 쉰다
for (const e of ['pointerdown', 'pointermove', 'keydown']) addEventListener(e, () => (touchedAt = performance.now()), { passive: true });
const lookedAt = { yaw: turn.yaw, pitch: turn.pitch }; // 앞 장면의 시점
fight.setMuzzle((slot, out) => (eyeK > 0.5 && hands ? hands : { muzzle }).muzzle(slot, out));
const stoodAt = new THREE.Vector3(); // 앞 장면에서 서 있던 자리
// 안내·목표·돈·가방 글자. 눈으로는 알 수 없을 만큼만 띄엄띄엄 다시 셈한다(look.hudGap)
let hudIn = 0;
const showHud = (now: number, fd: ReturnType<typeof field>) => {
  const i = tileUnder();
  const st = stageOf(fd.tiles[i], now, pace(farm)), clearing = !isReady(fd, now);
  const pack = fight.me.alive && fight.dropNear(places.range); // 꾸러미 위에서는 줍기 안내가 먼저
  const around = voyage && !voyage.fast ? ko.hintFast : voyage || !fight.me.alive ? ''
    : riding ? ko.hintOff
    : nearStall() ? ko.hintShop
    : nearDock() === explorer ? ko.hintLands
    : nearDock() ? `${ko.sail} ${ko.places[place === 'lobby' && nearDock()!.to === 'home' ? here : nearDock()!.to]}${!canEnter(farm, nearDock()!.to) ? ` (${won(pvpCfg.hardEntry)}↑)` : restLeft(nearDock()!) ? ` (${restLeft(nearDock()!)}${ko.restLeft})` : ''}${nearDock()!.to in ko.risk ? `\n${ko.risk[nearDock()!.to as 'hard']}` : mine ? `\n${ko.leaveLoot}` : ''}`
    : nearDoor() ? `E: ${ko.buildings[nearDoor()!.id as keyof typeof ko.buildings]}`
    : nearSite() && fd.readyAt === null ? `E: ${ko.dig[here as 'desert']} ${won(digCost(here))}`
    : nearMachine(tractor.root, autoCfg.tractor.range) ? ko.hintRide
    : nearMachine(barn.root, autoCfg.harvester.range) ? `${ko.hintBarn} ${barnCount(farm)}/${barnCap(farm)}${ko.count}`
    : nearMachine(tower.root, towerCfg.range) ? `${farm.tower < towerTop ? ko.hintTower : ko.hintTowerTop} ${farm.tower}/${towerTop}${ko.floor}`
    : i >= 0 && fd.readyAt === null ? ko.digFirst[here as 'desert']
    : (i >= 0 || nearSite()) && clearing ? `${ko.clearing[here as 'desert']} · ${clock(Math.ceil((fd.readyAt! - now) / 1000))} ${ko.left}`
    : i >= 0 ? (st < 0 ? (farm.seeds[seed] ? ko.hintPlant : ko.noSeed) : tileHint(fd.tiles[i]!, st, now))
    : castSpot() ? ko.hintFish
    : isTouch && isArena(place) && fightTip > 0 ? ko.touchHint : '';
  // 쏘거나 맞는 동안은 배 타기 안내와 버튼을 치운다(재장전 바로 옆이라 잘못 누른다). 핸드폰은 버튼에 적혀 있어 글은 늘 뺀다. 짐을 두고 떠나면 잃는다는 말은 늘 보인다
  const busy = inFight(), calmDock = !(isArena(place) && nearDock() && !mine && (isTouch || busy));
  const hint = fishing ? ('pos' in fishing ? ko.fishBite : ko.fishWaiting) : pack ? `${ko.pick} · ${lootText(pack.loot)}` : messageLeft > 0 ? message : calmDock ? around : '';
  // 핸드폰 버튼: E에는 지금 할 일을 적고, 할 수 없는 버튼은 흐리게
  const todo = /E: ([^·→\d\n(]+)/.exec(pack ? ko.pick : around)?.[1].trim() ?? '';
  keyLabel('KeyE', todo, !!todo && (!busy || !!pack));
  keyLabel('KeyF', ko.fishing, !riding && (!!fishing || !!castSpot()));
  keyLabel('KeyR', ko.plow, !riding && i >= 0 && !!fd.tiles[i]);
  showGoal(now);
  showRipe(now);
  const bag = Object.entries(farm.inventory).filter(([, c]) => c > 0);
  const bagKey = JSON.stringify(bag);
  if (bagKey !== bagShown) {
    const had = Object.fromEntries(JSON.parse(bagShown || '[]')); // 방금 늘어난 것은 톡 튄다
    bagShown = bagKey;
    bagEl.setAttribute('aria-label', bag.length ? `${ko.bag} ${bag.map(([id, c]) => `${names[id]} ${c}`).join(' · ')}` : '');
    bagEl.innerHTML = bag.map(([id, c]) => `<span${c > (had[id] ?? 0) ? ' class="up"' : ''}>${icon(id)}${c}</span>`).join('');
  }
  if (farm.money > moneyShown) moneyEl.classList.remove('up'), void moneyEl.offsetWidth, moneyEl.classList.add('up');
  moneyShown = farm.money;
  setText('money', `${ko.money} ${farm.money.toLocaleString()}${ko.won}`);
  setText('seed', `${ko.seed} ${ko.crops[seed]} ${farm.seeds[seed] ?? 0}${ko.count}`);
  setText('hint', shopEl.hidden ? keyText(hint) : '');
  cropIds.forEach((c, k) => {
    const count = String(farm.seeds[c] ?? 0);
    for (const b of [slots[k], seedKeys[k]]) {
      b.classList.toggle('on', c === seed);
      if (b.lastElementChild!.textContent !== count) b.lastElementChild!.textContent = count;
    }
  });
};

// 화질을 낮추기 전에, 아무것도 그리지 않고 브라우저가 몇 번 불러 주는지 잰다. 저전력 모드 아이폰은 게임이 가벼워도 30번뿐이다
let probe: number[] | null = null, saverTold = false;
const probeStep = (t: number) => {
  probe!.push(t);
  if (probe!.length < 11) return;
  const gaps = probe!.slice(3).map((v, i) => v - probe![i + 2]).sort((a, b) => a - b); // 앞의 둘은 밀린 그림을 마저 그리는 시간이라 뺀다
  probe = null;
  view.settle(1000 / gaps[4]);
  if (view.cap > look.saverFps || !isTouch || saverTold) return;
  saverTold = true;
  [message, messageLeft] = [ko.saver, 7];
};
let warmed = false, primed = false;
warmUp().then(() => (warmed = true));
renderer.setAnimationLoop((t) => {
  if (probe) return probeStep(t);
  if (keys.size || stick.x || stick.z || fishing || voyage || growing || isArena(place)) touchedAt = t;
  idle = isTouch && t - touchedAt > look.idle.after * 1000;
  if (isTouch && t - lastTick < (idle ? look.idle.gap : look.touchGap)) return; // 120Hz 핸드폰은 60번만 그려 발열과 배터리를 아낀다
  lastTick = t;
  timer.update(t);
  const real = timer.getDelta();
  if (real <= 0) return; // 시각을 뭉뚱그려 주는 브라우저에서는 두 장면의 시각이 같을 수 있다
  const dt = Math.min(real, 0.1);
  const time = t / 1000;
  if (ready < 1) {
    let baked = 0;
    for (let i = 0; i < look.bakeTiles; i++) baked = daytime.load();
    ready = primed ? 1 : baked === 1 && warmed ? 0.95 : baked * 0.6 + +warmed * 0.3;
    loadBar.style.width = `${ready * 100}%`;
    if (ready === 1) view.hold(), loadEl.classList.add('done'), title || welcome();
  }
  const sailing = sailStep(dt);
  if (strolling() && !fight.me.alive) openShop(false);
  const free = shopEl.hidden, move = (free || strolling()) && !growing && !voyage && !title ? 1 : 0;
  const held = (code: string) => +keys.has(code);
  if (move && free) rotateView((held('ArrowRight') - held('ArrowLeft')) * cfg.camera.keySpeed * dt, (held('ArrowUp') - held('ArrowDown')) * cfg.camera.keySpeed * 0.5 * dt);
  if (!fishing) seaYaw = null;
  if (seaYaw !== null) turn.yaw += Math.atan2(Math.sin(seaYaw - turn.yaw), Math.cos(seaYaw - turn.yaw)) * Math.min(1, cfg.camera.seaSpeed * dt);
  const side = (held('KeyD') - held('KeyA') || stick.x) * move;
  const ahead = (held('KeyS') - held('KeyW') || stick.z) * move;
  // 섬과 로비: 조이스틱을 끝까지 밀거나 Shift를 누르고 있으면 달리고, 아니면 걷는다
  const hurry = riding || held('ShiftLeft') || Math.hypot(stick.x, stick.z) >= cfg.touch.runZone ? 1 : cfg.player.walk;
  // 화면에서 보는 쪽이 앞이 되게 돌린다
  const [sinY, cosY] = [Math.sin(turn.yaw), Math.cos(turn.yaw)];
  const input = { x: side * cosY + ahead * sinY, z: ahead * cosY - side * sinY };
  // E를 누른 채 걸으면 지나는 칸마다 이어서 거두고 심는다
  if (move && free && keys.has('KeyE') && !riding && tileUnder() !== worked && (worked = tileUnder()) >= 0) work(worked);
  // 움직임·점프·구르기·공격은 전투 규칙(shared/combat.ts) 하나로 계산한다. 공격은 PvP 섬에서만
  const me = fight.me, fighting = isArena(place) && move > 0 && me.alive;
  const gun = armOf(me).gun, zoom = fighting && free && !!gun && (keys.has('Mouse2') || zoomOn);
  // 1인칭: 낚시·자랑·배·쓰러짐·땅 넓히기는 몸이 보여야 해서 잠깐 뒤에서 본다
  const [wasInside, wasPeek] = [inside, peek];
  peek = zoom && !options[viewKey()];
  inside = (options[viewKey()] || peek) && !titleK && !fishing && proud <= 0 && !voyage && !growing && !riding && !towerShow && !heroing() && me.alive;
  const attack = fighting && free && (keys.has('Mouse0') || keys.has('Attack') || fireLeft > 0);
  fireLeft -= real;
  if (input.x || input.z) fishing = null, proud = 0;
  let face = player.rotation.y, aim = me.aim;
  // 반동은 쏘기를 멈추면 되돌아온다
  if (me.rest > cfg.recoil.wait) for (const k of ['up', 'side'] as const) recoil[k] *= Math.exp(-cfg.recoil.back * dt);
  if (peek && !wasPeek && eyeK < 1) peekTo(true);
  else if (wasPeek && !inside && isArena(place) && me.alive) peekTo(false);
  else if (inside !== wasInside) turned.yaw = turned.pitch = 0;
  const viewPitch = turn.pitch - recoil.up;
  if (!fighting) sticky = false;
  if (fighting) [face, aim] = helpAim(...aimFor(inside ? viewPitch : undefined), attack, dt); // 결투장에서는 늘 조준점 쪽을 본다
  else if (inside) face = Math.atan2(-sinY, -cosY);
  else if (input.x || input.z) face += Math.atan2(Math.sin(Math.atan2(input.x, input.z) - face), Math.cos(Math.atan2(input.x, input.z) - face)) * Math.min(1, cfg.player.turnSpeed * dt);
  if (!voyage) [me.x, me.z] = [player.position.x, player.position.z];
  else me.shield = C.shield; // 배에서 내려 움직일 수 있을 때부터 보호 시간을 센다
  [fight.w.limit, fight.w.blocks] = [limit, blocks];
  // 조금 일찍 누른 구르기는 잠깐 기억했다가 될 때 바로 한다
  rollLeft = rollNext ? cfg.feel.buffer : me.rolling > 0 ? 0 : rollLeft - dt;
  Object.assign(me.input, { mx: input.x, mz: input.z, face, aim, attack, roll: rollLeft > 0 && move > 0, jump: jumpNext && move > 0, zoom, reload: reloadNext, slot: mySlot, pace: hurry });
  jumpNext = rollNext = reloadNext = false;
  const simDt = stopLeft > 0 ? dt * cfg.feel.slow : dt; // 멈칫하는 동안은 싸움과 몸짓만 느리게
  stopLeft -= real;
  storyStep(real);
  if (free || strolling() || (!['story', 'log', 'dex', 'set', 'bag'].includes(win))) for (const e of fight.update(simDt, time)) onFight(e); // 일지·설정·가방을 보는 동안 결투는 멈춘다(봇뿐이라 가능)
  if (!voyage) {
    const j = fight.jolt('me');
    player.position.set(me.x + j.x, me.y, me.z + j.z);
    player.scale.set(j.sxz, j.sy, j.sxz);
    player.rotation.y = me.face;
  }
  if (!me.alive) {
    deadEl.hidden = false;
    loseEl.hidden = !mine || !!mine.taken;
    setText('rise', `${fight.left()}${ko.rise}`);
    if (fight.rise()) {
      [mySlot, zoomOn] = [0, false];
      play('stand');
      deadEl.hidden = true;
      [player.position.x, player.position.z] = [me.x, me.z];
      turn.yaw = Math.atan2(me.x, me.z); // 바다가 아니라 섬 가운데를 보고 일어난다
      if (options[viewKey()]) turn.pitch = 0;
      pivot.set(me.x, cfg.camera.lookHeight, me.z); // 따라가 보던 시점에서 내 몸으로 바로 돌아온다
    }
  }
  aimK = THREE.MathUtils.smoothstep(me.ads, 0, 1);
  // 조준점: 지금 쏘면 총알이 퍼지는 만큼 벌어진다. 상대가 걸리면 붉어지고, 저격총으로 조준하면 망원경 화면이 된다
  const scoped = fighting && inside && armOf(me).kind === 'sniper' && me.ads > 0.85;
  crossEl.hidden = !fighting || scoped;
  scopeEl.hidden = !scoped;
  if (fighting) {
    const half = full.h / 2 / Math.tan((camera.fov * RAD) / 2), ray = { ...eyeOf(me), dx: Math.sin(face) * Math.cos(aim), dy: Math.sin(aim), dz: Math.cos(face) * Math.cos(aim) };
    crossEl.style.setProperty('--gap', `${(gun ? 3 + Math.tan(spreadOf(me) * RAD) * half : 0).toFixed(1)}px`);
    crossEl.style.setProperty('--line', String(gun ? 1 - aimK : 0));
    crossEl.classList.toggle('foe', !!trace(fight.w, me, ray, gun ? gun.range[1] * 1.5 : armOf(me).reach + 0.4).to);
    showArms();
    document.querySelector('#buttons [data-code=Aim]')!.classList.toggle('on', zoomOn);
  }
  markLeft -= real;
  markEl.hidden = markLeft <= 0;
  markEl.style.opacity = String(Math.min(1, (markLeft / cfg.feel.mark) * 2));
  // 남은 총알은 무기 칸에 늘 있다. 조준점 옆에는 거의 떨어졌을 때만 띄운다
  ammoEl.hidden = !(fighting && gun && me.reload <= 0 && me.ammo[me.slot] <= gun.mag * 0.25);
  if (gun) setText('ammo', `${me.ammo[me.slot]}`);
  reloadEl.hidden = !(fighting && gun && me.reload > 0);
  if (gun) reloadEl.style.setProperty('--k', `${(1 - me.reload / gun.reload) * 100}%`);
  hpEl.hidden = skillsEl.hidden = !isArena(place);
  shieldEl.hidden = !(fighting && me.shield > 0);
  setText('shield', `${ko.safe} ${Math.ceil(me.shield)}${ko.sec}`);
  cooldown(rollEl, 1 - me.rollCool / me.body.roll);
  const hp = (me.hp / me.body.hp) * 100;
  hpEl.style.setProperty('--hp', `${hp}%`);
  hpEl.classList.toggle('half', hp < 56);
  hpEl.classList.toggle('low', hp <= 30);
  setText('hpnum', `${ko.hp} ${Math.ceil(me.hp)}`);
  showHitFrom(dt);
  hurtEl.style.opacity = String(Math.max(0, hurtLeft -= dt) * (safe.flash ? 2 : 0.7));

  autoStep(dt, time, Date.now(), !!(input.x || input.z));
  mirror(landSize / 2 - Math.max(Math.abs(player.position.x), Math.abs(player.position.z)) < places.arena.shore);
  animate(simDt, time, (input.x || input.z) && !riding && me.alive && me.rolling <= 0 || sailing ? 1 : 0, !!fishing, !!fishing && 'pos' in fishing, isArena(place) ? fight.duel(me) : undefined, me.y > 0.02 && player.position.y === me.y);
  keepers.update(dt, time, player.position, camera.position);
  critters.update(dt, player.position, camera.position);
  leap(dt, !isArena(place) && !fishing && !voyage && !growing && !title, place, player.position, camera, shape.height, sea);
  for (const boat of boats) boat.position.y = sea(boat.getWorldPosition(tagAt).x, tagAt.z) - S.float.deep; // 매어 둔 배도 물결에 오르내린다
  for (const l of lineup) l.animate(dt, time, 0, false);
  shared.uTime.value = time;
  shared.uPlayer.value.copy(player.position);
  const relit = daytime.step(real, gap > look.halfGap, player.position);
  sky.uniforms.uSpin.value = time * 0.00025;
  flyGulls(time);
  moveSail(time);
  puffs.update(dt, renderer.domElement.height * 1.0);
  if ((input.x || input.z) && me.y === 0 && !riding) {
    const now = Math.floor(pose().phase / Math.PI); // 발이 땅에 닿는 순간마다, 그 발이 있는 쪽에서
    if (now !== foot) {
      foot = now;
      const { run, foot: at } = pose(), back = -0.5 * run; // 디딘 발에서, 빠를수록 많이, 가는 쪽 뒤로
      puffs.burst({ at: tagAt.set(at.x, 0.03, at.z), count: Math.round(2 + 5 * run), color: dustColor, size: 0.07 + 0.05 * run, speed: 0.25 + 0.3 * run, up: 0.25 + 0.3 * run, life: 0.5, gravity: 1, push: { x: Math.sin(player.rotation.y) * back, z: Math.cos(player.rotation.y) * back } });
      sound.step(foot % 2 ? 1 : -1, run);
    }
  }
  // 물마루가 바위에 닿는 순간 바다 쪽에서 튀는 물보라. 한 장면에 바위 하나씩 차례로 본다
  const wet = wetRocks[(sprayAt = (sprayAt + 1) % (wetRocks.length || 1))];
  if (wet) {
    const was = wet.was, y = (wet.was = sea(wet.at.x, wet.at.z));
    if (y > cfg.spray && was <= cfg.spray) puffs.burst({ at: wet.at.setY(y), count: 34, color: '#eef8ff', size: 0.13, speed: 1.1, up: 2.6, life: 1.0, gravity: 5.5, spread: 0.9 });
  }
  // 대장간 굴뚝 연기
  if ((smokeIn -= dt) < 0 && smoke.length) {
    smokeIn = 0.1;
    for (const at of smoke) puffs.burst({ at, count: 1, color: '#c9c4bd', size: 0.5, speed: 0.08, up: 0.8, life: 3.6, gravity: -0.1, spread: 0.08, grow: 2.2, thin: 0.6, push: { x: 0.3, z: 0.14 } });
  }
  if (tick?.(time)) setTimeout(() => sound.thunder(), cfg.bolt.delay * 1000); // 번개가 친 뒤 천둥
  blob.position.set(player.position.x, player.position.y + look.blob.lift, player.position.z);
  // 그림자는 플레이어 주변, 보는 쪽으로 더 멀리까지 또렷하게. 그림자 그림의 칸에 맞춰 옮겨 가장자리가 떨리지 않는다
  camera.getWorldDirection(lit).setY(0).multiplyScalar(cfg.light.shadowAhead * Math.min(1, 6 / camera.position.distanceTo(pivot))).add(pivot).setY(0);
  const cell = (2 * cfg.light.shadowExtent) / sun.shadow.mapSize.x;
  for (const axis of [across.set(sunDir.z, 0, -sunDir.x).normalize(), along.crossVectors(sunDir, across)]) lit.addScaledVector(axis, Math.round(lit.dot(axis) / cell) * cell - lit.dot(axis));
  sun.target.position.copy(lit);
  sun.position.copy(sun.target.position).addScaledVector(sunDir, 22);
  if (fill.castShadow && afar.position.angleTo(sunDir) > cfg.light.farTurn) fitFar();

  // 3인칭: 캐릭터 뒤, 오른쪽 어깨 쪽에서 따라간다
  proudK += (+((proud -= dt) > 0 && !fishing) - proudK) * Math.min(1, cfg.camera.proud.speed * dt);
  castK += (+!!fishing - castK) * Math.min(1, cfg.camera.seaSpeed * dt);
  const shoulder = cfg.camera.shoulder * (1 - proudK);
  const seen = watched();
  pivotTo.set(seen.x + cosY * shoulder, cfg.camera.lookHeight + seen.y * 0.5 - cfg.camera.proud.down * proudK, seen.z - sinY * shoulder);
  if (castK > 0.01) pivotTo.lerp(bobber.position, cfg.camera.seaLook * castK);
  pivot.lerp(pivotTo, Math.min(1, (seen === player.position ? cfg.camera.follow : cfg.camera.watchFollow) * dt));
  // 달리기·배·구르기: 빠를수록 화각이 넓어지고 조금 멀어진다. 결투장에서는 조준이 바뀌지 않게 구를 때만. 화면 흔들림을 끄면 그대로 둔다
  const R = cfg.camera.rush, go = !options.shake ? 0 : me.rolling > 0 && me.alive ? R.roll : voyage ? gust : isArena(place) || !(input.x || input.z) ? 0 : riding ? R.ride : hurry === 1 ? 1 : R.walk;
  rush += (go - rush) * Math.min(1, R.speed * real);
  const far = Math.hypot(cfg.camera.distance, cfg.camera.height - cfg.camera.lookHeight) * turn.zoom * (1 + R.far * rush) * (riding ? autoCfg.tractor.zoom : 1) * (1 - cfg.camera.proud.near * proudK) * (1 - cfg.camera.seaNear * castK);
  const E = cfg.camera.eye;
  eyeK = THREE.MathUtils.clamp(eyeK + (inside ? dt : -dt) / E.seconds, 0, 1);
  const eye = THREE.MathUtils.smoothstep(eyeK, 0, 1);
  // 3인칭 각도에서 1인칭 각도로 이어 돌린다. 각도를 돌리지 않았으면(turned가 0) 둘은 같다
  const from3 = +inside, viewYaw = turn.yaw + recoil.side + turned.yaw * (from3 - eye);
  const pitch = THREE.MathUtils.lerp(THREE.MathUtils.clamp(viewPitch + turned.pitch * from3, cfg.camera.pitchMin, cfg.camera.pitchMax), viewPitch + turned.pitch * (from3 - 1), eye), [sinV, cosV] = [Math.sin(viewYaw), Math.cos(viewYaw)];
  back.set(sinV * Math.cos(pitch), Math.sin(pitch), cosV * Math.cos(pitch));
  camera.position.copy(pivot).addScaledVector(back, far);
  if (ruinList.length) {
    // 캐릭터에서 카메라의 가운데와 상하좌우까지 5줄, 낮은 바위 뒤를 위해 허리까지 한 줄. 캐릭터 쪽은 한 점이라 옆에 있는 처마에는 걸리지 않는다
    camSide.set(cosY, 0, -sinY).multiplyScalar(cfg.camera.radius);
    camUp.crossVectors(back, camSide).setLength(cfg.camera.radius);
    const turnOf = ruinList.filter((_, i) => i % 3 === frames % 3); // 가리는지 살피는 일은 세 장면에 나눠 한다
    for (const r of turnOf) hides.delete(r);
    const sides = [zero, camSide, camUp, camSide.clone().negate(), camUp.clone().negate()];
    // 낚시하는 동안에는 찌를 가리는 것도 본다
    for (const [o, to] of [...sides.map((o) => [o, pivot] as const), [zero, waist.copy(pivot).setY(pivot.y - 0.6)] as const, ...(fishing ? sides.map((o) => [o, bobber.position] as const) : [])]) {
      from.copy(camera.position).add(o);
      for (const r of turnOf) if ((r !== tower.root || r.visible) && !hides.has(r) && between(r, from, to)) hides.add(r);
    }
    for (const r of new Set([...hides, ...fading])) {
      let busy = false;
      r.traverse((o) => { if (o instanceof THREE.Mesh && seeThru(o, hides.has(r) && !inside, dt, cfg.camera.ghost)) busy = true; });
      if (busy) fading.add(r); else fading.delete(r);
    }
    split(fading);
  }
  // 붙어 싸울 때 내 몸이 상대를 가리면 내 몸을 비쳐 보이게: 상대가 휘두르는 것이 보여야 막고 피한다
  const foe = fighting && !inside ? fight.bots().map((b) => b.f).filter((f) => f.alive).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0] : null;
  const wide = cfg.camera.selfWide * (selfHid ? 1.4 : 1); // 경계에서 깜박이지 않게
  selfHid = false;
  if (foe && !inside && Math.hypot(foe.x - player.position.x, foe.z - player.position.z) < cfg.camera.selfNear) {
    toMe.copy(player.position).setY(player.position.y + 1.1).sub(camera.position).normalize();
    from.set(foe.x, foe.y + 1.1, foe.z).sub(camera.position);
    selfHid = from.addScaledVector(toMe, -from.dot(toMe)).length() < wide;
  }
  for (const o of body) thinSelf(o, selfHid, dt);
  camera.position.y = Math.max(camera.position.y, cfg.camera.floor);
  buildStep();
  const show = showGrow(real);
  if (show) {
    // 섬 전체가 들어오게 위에서 본다
    const d = (n + g.around) * g.far;
    back.set(sinY * Math.cos(g.pitch), Math.sin(g.pitch), cosY * Math.cos(g.pitch)).multiplyScalar(d);
    camera.position.lerp(back, show);
    camera.lookAt(hitAt.copy(pivot).multiplyScalar(1 - show));
  } else camera.lookAt(pivot);
  if (towerShow) { // 등대 꼭대기까지 한눈에 들어오게 섬 가운데 쪽으로 물러나 올려다본다
    const [away, back, lift] = towerCfg.view, t = tower.root.position, high = tower.height(), k = THREE.MathUtils.smoothstep(Math.min(towerShow, towerCfg.show - towerShow), 0, 0.7);
    camera.position.lerp(from.set(t.x * 0.5, 1.4 + high * lift, t.z + away + high * back), k);
    camera.lookAt(hitAt.copy(pivot).lerp(from.copy(t).setY(high / 2 + 0.8), k));
  }
  titleK = Math.max(0, titleK - (title ? 0 : real / cfg.title.seconds));
  if (titleK) {
    const T = cfg.title, a = T.yaw + Math.sin(time * T.sway) * T.swing, r = n * T.near + T.far;
    camera.position.lerp(hitAt.set(Math.sin(a) * r, T.height, Math.cos(a) * r), THREE.MathUtils.smoothstep(titleK, 0, 1));
    camera.lookAt(hitAt.copy(pivot).lerp(from.set(0, T.look, 0), THREE.MathUtils.smoothstep(titleK, 0, 1)));
  }
  const V = heroCfg.view;
  heroK = THREE.MathUtils.clamp(heroK + (heroing() ? real : -real) * V.speed, 0, 1);
  nearK = THREE.MathUtils.clamp(nearK + (draft ? real : -real) * V.speed, 0, 1);
  if (heroK) {
    // 창이 오른쪽을 덮으므로 캐릭터가 남은 왼쪽 자리의 가운데에 오게 옆으로 비켜 선다
    const k = THREE.MathUtils.smoothstep(heroK, 0, 1), near = THREE.MathUtils.smoothstep(nearK, 0, 1), d = THREE.MathUtils.lerp(V.full, V.near, near), high = THREE.MathUtils.lerp(V.lookFull, V.look, near);
    const off = Math.tan(camera.fov * RAD / 2) * camera.aspect * d * ((shopEl.offsetWidth || canvas.clientWidth * V.side) / canvas.clientWidth);
    if (heroing()) player.rotation.y = turn.yaw + Math.atan2(off, d) + spin; // 비켜 선 카메라를 마주 본다
    from.set(player.position.x + cosY * off, player.position.y + high, player.position.z - sinY * off);
    camera.position.lerp(hitAt.set(from.x + sinY * d, from.y + 0.1, from.z + cosY * d), k);
    camera.lookAt(toMe.copy(pivot).lerp(from, k));
  }
  if (eye) {
    // 눈높이로 다가간다. 보는 쪽은 그대로다
    const p = pose(), dip = p.act === 'roll' ? Math.sin(p.at * Math.PI) * E.dip : 0;
    toMe.set(player.position.x, player.position.y + (isArena(place) ? C.eye : E.height) - dip + p.bob * E.bob * p.walk, player.position.z);
    camera.position.lerp(toMe, eye);
    camera.lookAt(from.copy(camera.position).sub(hitAt.set(sinV * Math.cos(pitch), Math.sin(pitch), cosV * Math.cos(pitch))));
  }
  const wideFov = THREE.MathUtils.lerp(cfg.camera.fov, E.fov, eye) + R.fov * rush, fov = isArena(place) && gun ? THREE.MathUtils.lerp(wideFov, Math.min(wideFov, gun.zoom), aimK) : wideFov;
  if (Math.abs(fov - camera.fov) > 0.01) (camera.fov = fov), camera.updateProjectionMatrix();
  const [a0, a1] = cfg.camera.clear, [b0, b1] = E.clear;
  shared.uClear.value.set(THREE.MathUtils.lerp(a0, b0, eye), THREE.MathUtils.lerp(a1, b1, eye)); // 뒤에서 볼 때는 화면을 가리는 잎을 비우고, 1인칭에서는 발밑 작물이 사라지지 않게 눈앞만 비운다
  camera.updateMatrixWorld();
  toMe.copy(player.position).setY(player.position.y + 1).applyMatrix4(camera.matrixWorldInverse);
  shared.uBody.value.set(toMe.x / toMe.z, toMe.y / toMe.z, eye > 0.5 ? 0 : -toMe.z);
  veil(eye > 0.5);
  if (eye > 0.5) (hands ??= createHands(camera, gearLook)).pose(pose(), simDt, isArena(place) ? fight.duel(me) : undefined, { x: angleBy(turn.yaw - lookedAt.yaw) / (dt * 60), y: (turn.pitch - lookedAt.pitch) / (dt * 60) }); // 화면이 느려도 총이 밀리는 정도가 같게
  [lookedAt.yaw, lookedAt.pitch] = [turn.yaw, turn.pitch];
  if (hands) hands.root.visible = eye > 0.5 && !scoped;
  // 화면 흔들림: 흔들림 값은 진짜 시간으로 줄고, 제곱만큼 흔든다(작은 흔들림은 아주 약하게)
  if (trauma > 0) {
    trauma = Math.max(0, trauma - cfg.feel.shakeDecay * real);
    const k = trauma * trauma, F = cfg.feel;
    camera.translateX(Math.sin(time * 37) * F.shakeMove * k);
    camera.translateY(Math.sin(time * 53 + 1) * F.shakeMove * 0.7 * k);
    camera.rotateZ(Math.sin(time * 29 + 2) * F.shakeRoll * k);
  }

  camera.updateMatrixWorld();
  fight.label(simDt, full.w, full.h);
  showLost(isArena(place) && !voyage);

  const now = Date.now();
  if (!isArena(place)) voyage || fishing || growing || title || titleK || !shopEl.hidden || showGuide(now);
  siteStep(now);
  const fd = field();
  showCover(fd, now);
  const grown = isReady(fd, now); // 개간 중에는 덮개 아래라 작물이 안 보인다
  let redraw = false;
  const speed = pace(farm);
  cropModels.forEach((c, i) => { // 밭이 더 작은 섬으로 오면 남는 자리의 작물도 지운다
    const tile = (grown && fd.tiles[i]) || null, stage = stageOf(tile, now, speed), crop = tile?.crop ?? '';
    if (c.crop === crop && c.stage === stage) return;
    c.pop = c.crop ? 0 : 1;
    Object.assign(c, { crop, stage, wide: 1, tall: 1 });
    redraw = true;
  });
  // 자라거나 수확할 때 통통 튀는 효과
  for (const c of cropModels) if (c.pop < 1) {
    c.pop = Math.min(1, c.pop + dt * 2.2);
    const k = 1 - Math.exp(-c.pop * 6) * Math.cos(c.pop * 14);
    c.wide = c.pop === 1 ? 1 : THREE.MathUtils.clamp(2 - k, 0.05, 1.4);
    c.tall = c.pop === 1 ? 1 : THREE.MathUtils.clamp(k, 0.05, 1.4);
    redraw = true;
  }
  if (redraw) cropField.draw(cropModels.filter((c) => c.crop));
  if (fishing && 'wait' in fishing && (fishing.wait -= dt) <= 0)
  {
    fishing = { id: fishing.id, pos: 0, dir: 1, zone: Math.random() * (1 - fishCfg.zoneWidth) };
    splash(bobber.position);
    plopAt(bobber.position, 1);
    sound.bite();
    buzz('bite');
    puffs.burst({ at: bobber.position, count: 24, color: '#dff4ff', size: 0.05, speed: 0.9, up: 1.8, life: 0.6, gravity: 7 });
  }
  if (fishing && 'pos' in fishing) {
    fishing.pos += fishing.dir * fishCfg.barSpeed * dt;
    if (fishing.pos > 1 || fishing.pos < 0) fishing.dir *= -1;
    fishing.pos = Math.max(0, Math.min(1, fishing.pos));
    zoneEl.style.left = `${fishing.zone * 100}%`;
    zoneEl.style.width = `${fishCfg.zoneWidth * 100}%`;
    zoneEl.style.setProperty('--gold', `${(goldWidth(farm.rod, gain(farm, 'gold')) / fishCfg.zoneWidth) * 100}%`);
    markerEl.style.left = `${fishing.pos * 100}%`;
  }
  barEl.hidden = !(fishing && 'pos' in fishing);
  document.body.classList.toggle('bite', !barEl.hidden);
  document.body.classList.toggle('fishing', !!fishing);
  sound.heat(!isArena(place) || !me.alive ? 0 : time - clashAt < cfg.feel.clash ? 2 : fight.w.time - sawFoe < cfg.feel.clash ? 1 : 0);
  rodPivot.visible = bobber.visible = line.visible = !!fishing || !primed;
  sample.visible = !primed;
  swimShade(dt, time);
  if (fishing) {
    // 던지면 뒤로 젖힌 낚싯대가 앞으로 휘고, 찌가 끝에서 날아가 물에 떨어진다(떨어지는 때는 소리의 '퐁'에 맞춘다)
    const flying = flight < 1;
    flight = Math.min(1, flight + dt / fx.flight);
    const whip = Math.min(1, flight / fx.letGo), fly = Math.max(0, flight - fx.letGo) / (1 - fx.letGo);
    rodPivot.rotation.x = Math.PI / 4 - fx.swing * (1 - whip * whip) + 0.35 * Math.sin(fly * Math.PI);
    player.updateMatrixWorld();
    // 기다리는 동안 줄은 느슨하게 늘어지고, 물면 팽팽해진다
    const tip = rodTip.getWorldPosition(new THREE.Vector3()), sag = 'pos' in fishing ? 0 : fx.sag;
    const y = sea(landing.x, landing.z);
    if (flight < 1) bobber.position.lerpVectors(tip, landing.setY(y), fly).y += fx.arc * 4 * fly * (1 - fly);
    else bobber.position.copy(landing).setY(y - ('pos' in fishing ? Math.abs(Math.sin(now / 1000 * fx.bobSpeed)) * fx.bobDepth : 0)); // 입질 중엔 찌가 위아래로 빠르게 까딱인다
    if (flying && flight === 1) plopAt(landing, 0.8), puffs.burst({ at: bobber.position, count: 18, color: '#dff4ff', size: 0.07, speed: 0.55, up: 1.5, life: 0.5, gravity: 7 });
    line.geometry.setFromPoints(Array.from({ length: 11 }, (_, i) => { const p = tip.clone().lerp(bobber.position, i / 10); p.y -= sag * 4 * (i / 10) * (1 - i / 10); return p; }));
  }
  for (const d of drops) {
    if (!d.mesh.visible) continue;
    d.vel.y -= fx.gravity * dt;
    d.mesh.position.addScaledVector(d.vel, dt);
    d.mesh.visible = d.mesh.position.y > cfg.waterLevel;
  }
  if (!title && !draft) messageLeft -= dt;

  fightTip -= dt;
  if ((hudIn -= real) <= 0) (hudIn = look.hudGap / 1000), showHud(now, fd);

  frames++;
  fpsTime += real;
  if (fpsTime >= 1) {
    const fps = Math.round(frames / fpsTime);
    fpsEl.textContent = `${ko.fps} ${fps}`;
    if (ready === 1 && !document.hidden && !idle && view.report(fps)) probe = [];
    frames = fpsTime = 0;
  }
  showLabels();
  // 창이 배경을 덮은 동안은 배경을 세 번에 한 번만 그린다(핸드폰 발열·배터리). 글자와 버튼은 그대로 빠르다
  const open = !!shopEl.hidden || !!growing || strolling() || heroing();
  behind = open ? 0 : (behind + 1) % look.windowEvery;
  // 한 장면만 늦어도 반사와 그림자를 매번 그리면, 그 무게 때문에 계속 늦어진다. 요즘 빠르기의 평균으로 정한다
  gap += (Math.min(real * 1000, 50) - gap) * look.gapEase;
  const quick = gap < look.halfGap;
  half = quick && (!half || relit); // 주변광을 새로 만든 장면에는 반사를 쉰다
  // 가만히 서 있으면 그림자도 두 장면에 한 번만, 반사를 쉬는 장면에 새로 그린다(무거운 일이 한 장면에 몰리지 않게)
  renderer.shadowMap.autoUpdate = !primed || !(quick && !half && !isArena(place) && player.position.equals(stoodAt));
  stoodAt.copy(player.position);
  if (behind || ready < 0.95) return; // 불러오는 화면에 가려진 동안에는 그리지 않고, 준비가 끝나면 한 장면만 미리 그려 본다
  primed = true;
  if (isFarm(place)) soil!.cull(camera, sun), cropField.cull(camera, sun);
  land.setEye(camera.position);
  view.render(half && open);
});
