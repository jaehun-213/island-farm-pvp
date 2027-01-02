// F4 음악의 흐름: 하드 결투장에서 평소 → 긴장(상대가 보임) → 절정(맞붙음) → 끝난 뒤를 진짜 시계로 이어서 녹음하고, 사건과 음악이 바뀐 때의 차이와 겹마다의 크기를 적는다
// 쓰는 법: PORT=4190 node tools/quality/tune.mjs <나올 wav>
import { writeFileSync } from 'fs';
import { item, launch, open } from './stage.mjs';
const [out] = process.argv.slice(2), b = await launch(), p = await open(b, { q: 'min', search: 'time=day', farm: { items: [item], equip: { main: 'x1' } }, options: { duelFirst: false, effects: 0 } });
await p.evaluate(() => {
  Element.prototype.requestFullscreen = async () => {};
  const old = AudioNode.prototype.connect; window.__pcm = [];
  AudioNode.prototype.connect = function (to, ...a) {
    if (to === this.context.destination && !this.__tap) { const c = this.context, t = (this.__tap = c.createScriptProcessor(4096, 1, 1)); window.__ctx = c; t.onaudioprocess = (e) => window.__on && window.__pcm.push(Array.from(e.inputBuffer.getChannelData(0), (v) => Math.round(v * 32767))); old.call(this, t); old.call(t, c.destination); }
    return old.call(this, to, ...a);
  };
});
await p.mouse.click(80, 45); await p.waitForTimeout(1500);
// 사건을 만든 때와 그 뒤 음악의 예약이 바뀐 때를 같은 시계로 적는다
const log = await p.evaluate(async () => {
  const g = window.game, me = g.fight.me, set = AudioParam.prototype.setTargetAtTime, log = [], now = () => window.__ctx.currentTime, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  AudioParam.prototype.setTargetAtTime = function (v, t, k) { if (window.__mark && (k === 0.03 || k > 1.2)) log.push(['음악', +now().toFixed(3), v]); return set.call(this, v, t, k); };
  window.__to = Infinity; let last = performance.now(); setInterval(() => { const n = performance.now(); window.__dt = Math.min(100, (n - last) / Math.max(1, window.__frames ?? 1)); last = n; window.__frames = 0; }, 50); { const raf = (f) => window.requestAnimationFrame(f), tick = () => { window.__frames = (window.__frames ?? 0) + 1; raf(tick); }; raf(tick); } // 게임의 시계를 진짜 시계에 맞춘다
  g.daytime.ahead(true); g.go('hard'); await wait(1500);
  const far = (on) => g.fight.bots().forEach((b, i) => Object.assign(b.f, on ? { x: 38, z: -38 + i, shield: 9, hp: 100 } : { x: -2 + i, z: 20, shield: 9 })); // 모두 벽 너머 구석으로
  const hold = setInterval(() => { Object.assign(me, { x: 0, z: 30, hp: 1e4, shield: 0 }); g.player.position.set(0, 0, 30); g.turn.yaw = Math.PI * 0; if (window.__far) far(true); }, 20);
  window.__mark = true; const t0 = now();
  const mark = (n) => log.push([n, +now().toFixed(3)]);
  window.__far = true; await wait(7000); mark('평소'); window.__on = true; await wait(5000);
  window.__far = false; far(false); mark('긴장: 상대가 나타남'); await wait(6000);
  mark('절정: 맞음'); { const e = g.fight.bots()[0].f; e.shield = 0; e.hp = 1e4; window.__hitNow?.(); dispatchEvent(new MouseEvent('mousedown', { button: 0 })); } await wait(7000); dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
  window.__far = true; mark('끝남: 상대가 사라짐'); await wait(12000); window.__on = false; clearInterval(hold);
  return { log, t0 };
});
for (const [n, t, v] of log.log) console.log((t - log.t0).toFixed(2).padStart(6), n, v ?? '');
const { pcm, rate } = await p.evaluate(() => ({ pcm: window.__pcm.flat(), rate: window.__ctx.sampleRate })), d = Buffer.from(new Int16Array(pcm).buffer), h = Buffer.alloc(44);
h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40);
writeFileSync(out, Buffer.concat([h, d]));
for (let i = 0; i + rate <= pcm.length; i += rate) { let e = 0; for (let k = i; k < i + rate; k++) e += pcm[k] ** 2; process.stdout.write(`${(10 * Math.log10(e / rate / 32767 ** 2 + 1e-9)).toFixed(0)} `); }
console.log('← 1초마다의 크기(dB)\n오류', [...p.errors]); await b.close();
