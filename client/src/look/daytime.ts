import * as THREE from 'three';
import day from '../../../data/day.json';
import look from '../../../data/look.json';
import { clockFrom, lightAt, looksAt, middleOf, mixLooks, timeAt, type LookId } from '../../../shared/day';
import { bulbs, isLamp, now, shared, sunDir } from './common';
import { lamps } from './surface';
import type { createSky } from './sky';

// 시각과 장소의 분위기를 합쳐 하늘·해·안개·바다·등불에 넣는다
export type Mood = { sun: number[]; sunPower: number; fill: number; fog: string; haze: number; exposure: number; ground: typeof look.ground; mote: number[] };

// 게임을 꺼 두어도 흐르는 시계. 기준 시각을 기기에 한 번 적어 둔다
const KEY = 'island-clock';
const zero = (() => {
  const fresh = clockFrom(Date.now());
  try {
    const kept = Number(localStorage.getItem(KEY));
    if (kept) return kept;
    localStorage.setItem(KEY, String(fresh));
  } catch {} // 쿠키를 막아 둔 브라우저
  return fresh;
})();
// 확인용: 주소 뒤 ?time=day|sunset|night|dawn 이나 0~1로 시각을 멈춘다. 장비를 늘어놓고 볼 때는 늘 노을
const query = new URLSearchParams(location.search), asked = query.get('time') ?? (query.has('lineup') ? 'sunset' : null);
let stopped = asked === null ? null : asked in day.looks ? middleOf(asked as LookId) : Number(asked) || 0;

const bright = (c: number[]) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
const G = { sandLo: ['sand', 0], sandHi: ['sand', 1], fieldLo: ['field', 0], fieldHi: ['field', 1] } as const;

export const createDaytime = (o: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; sky: ReturnType<typeof createSky>; tone: () => void; sun: THREE.DirectionalLight; fill: THREE.DirectionalLight; hemi: THREE.HemisphereLight | null }) => {
  const { sky, scene, sun, fill } = o, fog = scene.fog as THREE.FogExp2;
  let mood: Mood | null = null, war = false, coming: boolean | null = null, loaded = false, fogTo: number[] = [0, 0, 0], bakeIn = 0;
  const dir = [0, 1, 0], lit = { key: '', k: 0, m: 0, dir: new THREE.Vector3() };
  const at = () => looksAt(war ? day.arena : stopped ?? timeAt(Date.now(), zero));
  // 그려 둘 하늘. 다른 분위기의 섬으로 가는 중이면 그곳의 하늘이 먼저다
  const wanted = (): LookId[] => {
    if (coming !== null && coming !== war) return coming ? ['sunset'] : [looksAt(stopped ?? timeAt(Date.now(), zero))].map((w) => (w.k < 0.5 ? w.from : w.to));
    const w = at();
    return war ? [w.from] : w.from === w.to ? [w.from, w.next] : [w.from, w.to];
  };
  const bake = (hidden = false) => {
    const ids = wanted();
    sky.prepare(hidden ? ids.slice(0, 1) : ids, hidden);
    const id = ids.find((x) => !sky.ready(x));
    return !!id && sky.bake(id);
  };

  // 장소의 분위기를 시간의 빛 위에 겹친다. 내 섬과 로비는 시간 그대로, 결투장은 정해진 노을이다
  const overlay = (m: Mood) => {
    const base = look.sunColor, k = bright(now.fog) / bright(fogTo);
    for (let i = 0; i < 3; i++) {
      now.sun[i] = war ? m.sun[i] : Math.min(1, now.sun[i] * m.sun[i] / base[i]);
      now.fillColor[i] = war ? look.warFill[i] : now.fillColor[i];
      if (war) now.rim[i] = look.warRim[i]; // 어두운 결투장에서도 벽 앞의 상대가 윤곽으로 보이게
      now.fog[i] = war ? fogTo[i] : now.fog[i] + (fogTo[i] * k - now.fog[i]) * 0.6;
      now.mote[i] = m.mote[i] * (war ? 1 : Math.max(now.dim, 0.6));
    }
    now.power = war ? m.sunPower : now.power * m.sunPower / look.sunPower;
    now.fill = war ? m.fill : now.fill * m.fill / look.fillPower;
    now.haze = war ? m.haze : now.haze * m.haze / look.haze;
    now.exposure *= m.exposure;
    for (const key in G) {
      const [kind, n] = G[key as keyof typeof G], c = now[key as keyof typeof G], dusk = day.looks.sunset[key as keyof typeof G], own = m.ground[kind][n], s = war ? 1 : Math.min(1, bright(c) / bright(dusk));
      for (let i = 0; i < 3; i++) c[i] = own === look.ground[kind][n] ? c[i] : Math.min(1, own[i] * s);
    }
  };

  // 등불: 불빛이 켜진 물건 가운데 가까운 몇 개만 둘레를 비춘다. 자리를 바꿀 때는 꺼졌다 켜진다
  type Lit = { o: THREE.Object3D; p: THREE.Vector3 };
  const spots: { on: Lit | null; k: number }[] = Array.from({ length: lamps.length / 4 }, () => ({ on: null, k: 0 }));
  let near: Lit[] = [], lookIn = 0;
  const glow = (dt: number, me: THREE.Vector3) => {
    const power = Math.max(0, now.lamp - day.lamp.from) / (1 - day.lamp.from);
    for (const m of Object.values(bulbs)) m.emissiveIntensity = look.lampGlow * now.lamp * m.userData.power;
    if ((lookIn -= dt) < 0) {
      lookIn = day.lamp.look;
      const all: Lit[] = [];
      scene.traverseVisible((x) => { if (x instanceof THREE.Mesh && (x.name === 'flame' || (power && isLamp(x.material)))) x.updateWorldMatrix(true, false), all.push({ o: x, p: x.localToWorld(new THREE.Vector3(0, 0, x.geometry instanceof THREE.PlaneGeometry ? 0.5 : 0)) }); });
      near = all.sort((a, b) => a.p.distanceToSquared(me) - b.p.distanceToSquared(me)).slice(0, spots.length);
    }
    spots.forEach((s, i) => {
      const stay = near.find((n) => n.o === s.on?.o);
      if (stay) s.on = stay;
      s.k = Math.min(1, Math.max(0, s.k + (stay ? dt : -dt) / day.lamp.fade));
      if (!stay && s.k === 0) s.on = near.find((n) => !spots.some((x) => x.on?.o === n.o)) ?? null;
      if (s.on) s.on.p.toArray(lamps, i * 4);
      const fire = s.on?.o.name === 'flame';
      lamps[i * 4 + 3] = s.on ? s.k * (fire ? day.lamp.fire * (0.85 + 0.15 * Math.sin(shared.uTime.value * 11 + i * 2) * Math.sin(shared.uTime.value * 7)) : power * day.lamp.power * ((s.on.o as THREE.Mesh).material as THREE.Material).userData.cast) : 0;
    });
  };

  const step = (dt: number, slow: boolean, me: THREE.Vector3, snap = false) => {
    const t = war ? day.arena : stopped ?? timeAt(Date.now(), zero), { from, to, k } = looksAt(t), { moon, up } = lightAt(t, dir);
    mixLooks(from, to, k, moon, now);
    if (mood) overlay(mood);
    sunDir.fromArray(dir);
    shared.uUp.value = up;
    shared.uMoon.value = +moon;
    shared.uSunColor.value.fromArray(now.sun).multiplyScalar(up);
    for (const [u, c] of [[shared.uSandLo, now.sandLo], [shared.uSandHi, now.sandHi], [shared.uFieldLo, now.fieldLo], [shared.uFieldHi, now.fieldHi], [shared.uMote, now.mote]] as const) u.value.fromArray(c);
    sun.color.fromArray(now.sun);
    sun.intensity = now.power * up;
    fill.color.fromArray(now.fillColor);
    fill.intensity = now.fill;
    fog.color.fromArray(now.fog);
    fog.density = now.haze;
    o.renderer.toneMappingExposure = now.exposure;
    scene.environmentIntensity = now.env;
    if (o.hemi) o.hemi.intensity = look.hemi * now.dim;
    o.tone();
    glow(dt, me);
    if (loaded && (bakeIn -= dt) <= 0) bakeIn = coming !== null ? 0 : day.sky.every[+slow], bake(), coming !== null && bake();
    const m = sky.show(from, to, coming !== null && coming !== war ? Math.round(k) : k, snap ? 1 : dt / day.sky.ease); // 곧 다른 하늘이 필요하면 섞기를 끝내 자리를 비운다
    // 하늘이 눈에 띄게 달라졌을 때만 주변광을 다시 만든다
    const key = from + to + war + !!mood;
    if (!snap && key === lit.key && Math.abs(k - lit.k) < day.sky.step && Math.abs(m - lit.m) < 0.1 && lit.dir.angleTo(sunDir) < day.sky.turn * Math.PI / 180) return false;
    [lit.key, lit.k, lit.m] = [key, k, m];
    lit.dir.copy(sunDir);
    sky.relight();
    return true;
  };
  // 불러오는 동안 지금 하늘을 그린다. 다 된 정도를 돌려준다
  const load = () => {
    const w = at(), ids = [...new Set([w.from, w.to])];
    sky.prepare(ids, true);
    const id = ids.find((x) => !sky.ready(x));
    if (id) sky.bake(id);
    const k = ids.reduce((sum, x) => sum + sky.done(x), 0) / ids.length;
    loaded = k === 1;
    return k;
  };
  return {
    step, load,
    stop(t: number | null) { stopped = t; }, // 확인용
    get night() { return now.stars > 0.5; },
    // 배가 떠날 때 부른다. 도착할 곳의 하늘을 미리 그려 둔다
    ahead(toWar: boolean) { coming = toWar; },
    place(m: Mood | null, toWar: boolean) {
      if (toWar !== war) coming = toWar;
      [mood, war] = [m, toWar];
      if (m) new THREE.Color(m.fog).toArray(fogTo);
      coming = null;
      if (loaded) while (!sky.ready(wanted()[0])) bake(true); // 아직 덜 그렸으면 화면이 어두운 동안 마저 그린다
      near = [], lookIn = 0;
      step(0, false, shared.uPlayer.value, true);
    },
  };
};
