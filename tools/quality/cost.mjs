// P5 CPU와 메모리: 10초 동안 함수별 시간과 만들어진 메모리를 잰다
// 쓰는 법: node tools/quality/cost.mjs <장소> [high]
import { launch, open } from './stage.mjs';
const [place = 'hard', q = 'high'] = process.argv.slice(2), b = await launch();
const item = { id: 'x1', kind: 'rifle', tier: 3, slots: [null, null, null] };
const p = await open(b, { q, search: 'time=sunset', farm: { items: [item], equip: { main: 'x1' } } });
await p.evaluate(async (place) => { const g = window.game; if (place !== 'home') g.daytime.ahead(['easy', 'normal', 'hard'].includes(place)), g.go(place); await window.__run(3000); Object.assign(g.fight.me, { x: 0, z: 0, shield: 0 }); }, place);
const c = await p.context().newCDPSession(p);
await c.send('HeapProfiler.enable'); await c.send('Profiler.enable');
await c.send('HeapProfiler.startSampling', { samplingInterval: 2048, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
await c.send('Profiler.start');
const frames = await p.evaluate(async () => { const g = window.game; let n = 0; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'KeyW' })); for (let i = 0; i < 20; i++) { g.fight.me.hp = 100; g.turn.yaw += 0.4; await window.__run(500, 16.67, () => n++); } return n; });
const { profile } = await c.send('Profiler.stop'), { profile: heap } = await c.send('HeapProfiler.stopSampling');
const name = (f) => `${f.functionName || '(이름 없음)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`;
const self = {}, all = {}, sum = (o, k, v) => (o[k] = (o[k] ?? 0) + v), top = (o, n = 14, f = 1) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${(v * f).toFixed(2)} ${k}`).join('\n');
let gc = 0, worst = 0; const isGc = new Set(profile.nodes.filter((n) => n.callFrame.functionName === '(garbage collector)').map((n) => n.id));
profile.samples.forEach((s, i) => { gc = isGc.has(s) ? gc + profile.timeDeltas[i] / 1000 : 0; worst = Math.max(worst, gc); }); // 메모리 정리로 가장 오래 멈춘 시간
const dt = {}; profile.samples.forEach((s, i) => sum(dt, s, profile.timeDeltas[i] / 1000));
for (const n of profile.nodes) sum(self, name(n.callFrame), dt[n.id] ?? 0);
let bytes = 0;
const walk = (n) => { const s = n.selfSize; bytes += s; if (s) sum(all, name(n.callFrame), s); n.children.forEach(walk); };
walk(heap.head);
console.log(place, '장면', frames, '\n한 장면의 시간(ms, 함수 자신만)\n' + top(self, 18, 1 / frames), '\n한 장면에 만드는 메모리(KB)', (bytes / frames / 1024).toFixed(1), '\n' + top(all, 16, 1 / frames / 1024));
console.log('메모리 정리: 한 장면 평균', ([...isGc].reduce((a, id) => a + (dt[id] ?? 0), 0) / frames).toFixed(2), 'ms, 가장 길게', worst.toFixed(1), 'ms', [...p.errors]);
await b.close();
