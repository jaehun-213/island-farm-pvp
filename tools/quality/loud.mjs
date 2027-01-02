// F2 소리: 가장 시끄러운 30초(하드 결투장에서 봇들과 이어 쏘기)의 실제 출력을 받아 최대 음량을 잰다. 나오는 소리를 wav로도 남긴다
// 쓰는 법: node tools/quality/loud.mjs <나올 wav> [장소] [무기]
import { launch, open } from './stage.mjs';
import { writeFileSync } from 'fs';
const [out, place = 'hard', gun = 'rifle', sec = 30] = process.argv.slice(2), b = await launch();
const item = { id: 'x1', kind: gun, tier: 3, slots: [null, null, null] };
const p = await open(b, { q: 'min', search: 'time=day', farm: { items: [item], equip: { main: 'x1' } }, options: { duelFirst: true } });
await p.evaluate(() => {
  const old = AudioNode.prototype.connect; window.__pcm = []; window.__srcs = [];
  AudioNode.prototype.connect = function (to, ...a) {
    if (to === this.context.destination && !this.__tap) {
      const c = this.context, t = this.__tap = c.createScriptProcessor(4096, 2, 2);
      t.onaudioprocess = (e) => { const L = e.inputBuffer.getChannelData(0), R = e.inputBuffer.getChannelData(1), o = new Float32Array(L.length * 2); for (let i = 0; i < L.length; i++) { o[i * 2] = L[i]; o[i * 2 + 1] = R[i]; } if (window.__on) window.__pcm.push(o); };
      old.call(this, t); old.call(t, c.destination); window.__rate = c.sampleRate;
    }
    return old.call(this, to, ...a);
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop) { const ids = window.__ids ??= new Map(); if (!ids.has(this.buffer)) ids.set(this.buffer, ids.size); window.__srcs.push([ids.get(this.buffer), this.playbackRate.value.toFixed(3)]); } return start.call(this, ...a); };
});
await p.mouse.click(80, 45); await p.waitForTimeout(1500);
await p.evaluate(async ([place, sec]) => {
  const g = window.game; if (place !== 'home') { g.daytime.ahead(['easy', 'normal', 'hard'].includes(place)); g.go(place); while (g.daytime.load() < 1); }
  await window.__run(1000, 20);
}, [place, sec]);
await p.mouse.click(80, 45); await p.waitForTimeout(300);
const r = await p.evaluate(async (sec) => {
  const g = window.game, me = g.fight.me, t0 = performance.now();
  window.__on = true; window.__srcs.length = 0; let n = 0;
  window.__dt = 1000 / 30; window.__to = Infinity; // 진짜 시간에 맞춰 흘린다
  dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
  while (performance.now() - t0 < sec * 1000) {
    const want = (performance.now() - t0); window.__to = window.__base0 ??= window.__n(); window.__to = window.__base0 + want; n++;
    if (me) { Object.assign(me, { hp: 100 }); const l = g.fight.bots(); l.forEach((b, i) => { const a = i * 1.25; if (Math.hypot(b.f.x - me.x, b.f.z - me.z) > 14) Object.assign(b.f, { x: me.x + Math.sin(a) * 9, z: me.z - 4 - Math.cos(a) * 5 }); }); }
    await new Promise((d) => setTimeout(d, 15));
  }
  dispatchEvent(new MouseEvent('mouseup', { button: 0 })); window.__on = false;
  const all = new Float32Array(window.__pcm.reduce((a, x) => a + x.length, 0)); let k = 0; for (const x of window.__pcm) { all.set(x, k); k += x.length; }
  let peak = 0, over = 0, run = 0, flat = 0; for (let i = 0; i < all.length; i++) { const v = Math.abs(all[i]); peak = Math.max(peak, v); if (v >= 0.999) over++; }
  const u = new Uint8Array(all.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return { peak, over, total: all.length, rate: window.__rate, srcs: window.__srcs, raw: btoa(s) };
}, +sec);
writeFileSync(out + '.f32', Buffer.from(r.raw, 'base64'));
const same = (r.srcs = r.srcs.filter((x) => x[1] !== '1.000')).filter((x, i) => i && x.join() === r.srcs[i - 1].join()).length;
console.log(place, gun, JSON.stringify({ 최대: +r.peak.toFixed(3), dBFS: +(20 * Math.log10(r.peak)).toFixed(1), '1을 넘긴 표본': r.over, 초: +(r.total / 2 / r.rate).toFixed(1), 난소리: r.srcs.length, '바로 앞과 똑같은 소리': same, rate: r.rate }));
console.log('오류', [...p.errors]);
await b.close();
