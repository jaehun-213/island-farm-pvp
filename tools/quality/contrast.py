# ui.mjs가 찍은 것에서 글자와 둘레의 명암비를 잰다: python3 contrast.py <폴더> [몇까지 적을지]
import sys, json, glob, re, numpy as np
from PIL import Image
def lin(a): a = a / 255; return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def L(a): return lin(a) @ np.array([.2126, .7152, .0722])
bad = {}; cuts = []; laps = []; n = 0
for f in sorted(glob.glob(sys.argv[1] + '/*.json')):
    T = json.load(open(f)); A = np.asarray(Image.open(f[:-5] + '.png').convert('RGB')).astype(float); B = np.asarray(Image.open(f[:-5] + '.bg.png').convert('RGB')).astype(float)
    k = f.split('/')[-1][:-5]
    for i, t in enumerate(T):
        if t['cut']: cuts.append((k, t['text'], t['cut'], t['where']))
        if t['under']: laps.append((k, t['text'], '덮은 것 ' + t['under'], t['where']))
        for u in T[i + 1:]:
            ox = min(t['x'] + t['w'], u['x'] + u['w']) - max(t['x'], u['x']); oy = min(t['y'] + t['h'], u['y'] + u['h']) - max(t['y'], u['y'])
            if ox > 3 and oy > min(t['h'], u['h']) * .35 and t['where'] != 'tags' != u['where']: laps.append((k, t['text'], u['text'], f"{ox:.0f}x{oy:.0f}"))
        x0, y0, x1, y1 = [int(v) for v in (max(0, t['x']), max(0, t['y']), t['x'] + t['w'] + 1, t['y'] + t['h'] + 1)]
        a, b = A[y0:y1, x0:x1], B[y0:y1, x0:x1]
        if a.size == 0: continue
        d = np.abs(a - b).sum(2)
        if d.max() < 24: continue # 글자가 보이지 않는다(가려졌거나 그림)
        ink = d > d.max() * .8
        # 글자 획 바로 둘레(2칸)의 바탕
        near = np.zeros_like(ink)
        for dy in range(-2, 3):
            for dx in range(-2, 3): near |= np.roll(np.roll(ink, dy, 0), dx, 1)
        near &= d < d.max() * .15
        if not near.any(): near = ~ink
        # 글자색은 정한 색을 쓴다(가는 획은 다듬기로 옅게 찍힌다)
        back = np.median(b[near], 0); v = [float(q) for q in re.findall(r'[\d.]+', t['ink'])]; al = (v[3] if len(v) > 3 else 1) * t['alpha']
        fg, bg = float(L(np.array(v[:3]) * al + back * (1 - al))), float(L(back)); c = (max(fg, bg) + .05) / (min(fg, bg) + .05); n += 1
        big = t['size'] >= 24 or t['size'] >= 18.7 and t['bold']
        if c < (3 if big else 4.5): bad.setdefault((t['where'], str(t['cls']), t['off'], k.split('-', 1)[1]), []).append((round(float(c), 2), t['text'], k, t['size']))
print('글자', n, '명암비 모자람', sum(map(len, bad.values())))
for key, v in sorted(bad.items(), key=lambda q: min(q[1])[0])[:int(sys.argv[2]) if len(sys.argv) > 2 else 60]: print(key, len(v), min(v))
print('잘림', len(cuts)); [print(' ', c) for c in cuts[:60]]
print('겹침', len(laps)); [print(' ', c) for c in laps[:60]]
