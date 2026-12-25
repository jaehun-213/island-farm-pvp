import { expect, test } from 'vitest';
import music from '../../data/music.json';

test('배경 음악: 가락은 화음과 마디 수가 맞고, 마디 첫 음은 그 마디 화음에 든다. 한 바퀴가 1분 40초를 넘는다', () => {
  for (const [name, s] of Object.entries(music.songs)) {
    for (const lead of s.leads as number[][][]) {
      if (lead.length) expect(lead.length, name).toBe(s.chords.length);
      lead.forEach((bar, i) => {
        expect(bar, `${name} ${i}`).toHaveLength(8);
        if (bar[0]) expect(s.chords[i].map((n) => n % 12), `${name} ${i}마디 ${bar[0]}`).toContain(bar[0] % 12);
      });
    }
    expect((s.leads.length * s.chords.length * 4 * 60) / s.bpm, name).toBeGreaterThan(100);
  }
});
