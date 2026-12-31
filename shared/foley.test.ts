import { expect, test } from 'vitest';
import foley from '../data/foley.json';
import { cook } from '../client/src/look/foley';

const rate = 24000;
const loud = (w: Float32Array) => Array.from({ length: Math.floor(w.length / 120) }, (_, i) => Math.hypot(...w.subarray(i * 120, i * 120 + 120)) / Math.sqrt(120)); // 5ms마다의 세기
// 사용자가 "콩알탄 터지는 소리"라고 한 것: 소리가 5ms 안에 갑자기 끝까지 커지고, 최대 크기에 닿는다
test('잎·흙 소리는 갑자기 터지지 않고, 찢어질 만큼 크지 않고, 끝이 뚝 끊기지 않는다', () => {
  for (const [id, r] of Object.entries(foley.sounds)) {
    const w = cook(r, rate), e = loud(w), top = Math.max(...e), peak = w.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
    expect(e[0] / top, id).toBeLessThan(0.7);
    expect(peak, id).toBeGreaterThan(0.05);
    expect(peak, id).toBeLessThan(0.75);
    expect(e.at(-1)! / top, id).toBeLessThan(0.1);
  }
});
