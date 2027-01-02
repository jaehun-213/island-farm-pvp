# 효과음 굽기: 진짜 녹음(CC0, npm game-sound-effects@0.2.6)을 잘라 겹쳐 client/public/sounds/에 넣는다. 게임은 이 파일만 쓴다
# 나온 소리마다 몇 벌인지는 data/sounds.json에 적는다
# 쓰는 법: npm pack game-sound-effects@0.2.6 을 빈 폴더에 풀고
#          python3 -I tools/sounds.py <푼 폴더>/package/public/sounds client/public/sounds [다시 구울 소리 이름...]
import json, os, subprocess, sys
import numpy as np

SRC, OUT, ONLY = sys.argv[1], sys.argv[2], sys.argv[3:]
R = 44100
O, F, I, G, U = 'opengameart/', 'freesound/', 'impact-sounds/', 'rpg-audio/', 'interface-sounds/'

def read(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{name}.mp3', '-f', 'f32le', '-ac', '1', '-ar', str(R), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)

def band(x, hp, lp):  # 부드러운 거름. 앞뒤를 늘려 끝이 처음으로 돌아 들어오지 않게 한다
    n = len(x) + R // 4
    f = np.fft.rfftfreq(n, 1 / R) + 1e-9
    k = 1 / np.sqrt(1 + (hp / f) ** 6) if hp else np.ones_like(f)
    if lp: k = k / np.sqrt(1 + (f / lp) ** 6)
    return np.fft.irfft(np.fft.rfft(x, n) * k, n)[:len(x)]

# 한 겹: 녹음 이름, 어디부터(초), 얼마나(초), 크기, at 언제, rate 빠르기(높이도 함께), hp·lp 남길 높이, a·b 커지고 작아지는 시간
def cut(src, start, size, vol=1.0, at=0.0, rate=1.0, hp=0, lp=0, a=0.004, b=0.06):
    x = read(src)[int(start * R):int((start + size) * R)]
    x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
    x = band(x, hp, lp)
    n, i, j = len(x), max(1, int(a * R)), max(1, int(b * R))
    x[:min(i, n)] *= np.sin(np.linspace(0, np.pi / 2, min(i, n))) ** 2
    x[-min(j, n):] *= np.cos(np.linspace(0, np.pi / 2, min(j, n))) ** 2
    return at, x * vol / (np.abs(x).max() + 1e-9)

def mix(*layers):
    out = np.zeros(max(int(at * R) + len(x) for at, x in layers))
    for at, x in layers: out[int(at * R):int(at * R) + len(x)] += x
    return out

def loop(size, *layers):  # 끝이 처음으로 이어지게 둥글게 겹친다
    n = int(size * R); out = np.zeros(n)
    for at, x in layers:
        for k in range(0, len(x), n):
            part = x[k:k + n]; idx = (int(at * R) + np.arange(len(part))) % n
            np.add.at(out, idx, part)
    return out

def bed(src, size, start=0.0, vol=1.0, fade=1.0, rate=1.0, hp=0, lp=0):  # 끊기지 않고 이어지는 바탕: 남는 끝을 처음에 겹친다
    _, x = cut(src, start, (size + fade) * rate + 0.05, 1, 0, rate, hp, lp, 0, 0)
    n, m = int(size * R), int(fade * R)
    k = np.linspace(0, 1, m)
    y = x[:n].copy()
    y[:m] = y[:m] * np.sqrt(k) + x[n:n + m] * np.sqrt(1 - k)
    return 0, y * vol / (np.abs(y).max() + 1e-9)

def putt(size, beats):  # 낡은 한 기통 트랙터: 바닥을 치는 통통 소리
    n = int(size * R); t = np.arange(n) / R; out = np.zeros(n); rnd = np.random.default_rng(3)
    for k in range(beats):
        s = (t - k * size / beats) % size
        out += np.sin(2 * np.pi * 62 * s * (1 + 0.5 * np.exp(-s * 60))) * np.exp(-s * 26) * (0.8 + 0.3 * rnd.random())
    return 0, out

def tint(x, at, db, wide=40):  # 소리의 높낮이 분포를 표(높이 Hz, 크기 dB)대로 바꾼다
    n = len(x); f = np.fft.rfftfreq(n, 1 / R); X = np.fft.rfft(x); edge = np.geomspace(20, R / 2, wide); k = np.digitize(f, edge)
    now = np.sqrt(np.bincount(k, np.abs(X) ** 2, wide + 1) / np.maximum(np.bincount(k, minlength=wide + 1), 1) + 1e-12)
    mid = np.sqrt(edge[:-1] * edge[1:]); want = 10 ** (np.interp(np.log(f + 1), np.log(at), db) / 20) / np.sqrt(f + 20)
    return np.fft.irfft(X * want / np.interp(f, mid, now[1:wide]), n)

# 귀에 가까이 대고 듣는 결(ASMR): 녹음을 아주 잘게 잘라 촘촘히 뿌려 눌리고 부서지는 소리를 만든다. 한 번에 터지는 소리가 없어 콩알탄처럼 들리지 않는다
# humps 누르는 힘(언제, 커지는 시간, 작아지는 시간, 크기), tone 높낮이 표, dens 초당 알갱이, grain 알갱이 길이(ms),
# slide 눌리며 미끄러지는 높이(Hz 처음, 끝, 섞는 양), purr 드드득 떨림(초당, 깊이)
AT = [25, 60, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
def crunch(srcs, size, humps, tone, seed, dens=260, grain=(7, 24), slide=None, purr=None, vol=1.0, at=0.0):
    n, rnd = int(size * R), np.random.default_rng(seed); t = np.arange(n) / R; out = np.zeros(n + R // 10); force = np.zeros(n)
    for a, up, down, v in humps: force = np.maximum(force, v * np.where(t < a, 0, np.clip((t - a) / up, 0, 1) ** 1.5 * np.exp(-np.maximum(t - a - up, 0) / down)))
    if purr: force *= 1 - purr[1] * (0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(purr[0] * (1 + 0.35 * np.interp(t, np.arange(0, size + 0.03, 0.03), rnd.uniform(-1, 1, len(np.arange(0, size + 0.03, 0.03)))))) / R)) ** 2
    force *= np.minimum(1, (size - t) / 0.05)
    for s in [read(q) for q in srcs]:
        loud = np.sqrt(np.convolve(s * s, np.ones(441) / 441, 'same')); good = np.flatnonzero(loud[:-R // 20] > np.percentile(loud, 55))
        for q in rnd.uniform(0, n, int(dens * size / len(srcs))).astype(int):
            m = int(rnd.uniform(*grain) * R / 1000); g = s[(i := rnd.choice(good)):i + m]; m = len(g); w = np.sin(np.pi * np.linspace(0, 1, m) ** 0.6) ** 2
            out[q:q + m] += g * w / (np.sqrt((g * g).mean()) + 1e-4) * force[q] * rnd.lognormal(0, 0.35)
    x = tint(out, AT, tone)[:n]
    if slide:  # 눌린 알갱이가 맞물려 미끄러지며 나는 뽀득: 좁은 높이가 위로 훑는다
        f0, f1, much = slide; w0 = 2 * np.pi * (f0 + (f1 - f0) * np.clip(t / (size * 0.75), 0, 1)) / R; r = 0.985; a = b = 0.0; y = np.empty(n)
        for i in range(n): y[i] = v = x[i] + 2 * r * np.cos(w0[i]) * a - r * r * b; b, a = a, v
        x = x / np.sqrt((x * x).mean()) + much * y / np.sqrt((y * y).mean())
    k = int(0.02 * R); x[-k:] *= np.linspace(1, 0, k); x[:88] *= np.linspace(0, 1, 88)
    return at, x * vol / (np.abs(x).max() + 1e-9)

# 배가 물을 가르는 소리. 진짜 돛단배 녹음을 재어 맞췄다: 낮고 도톰한 쏴아(250~1000Hz가 가장 크고 그 위로 줄어든다)가
# 3~5초마다 부풀고, 뱃머리가 물결을 넘을 때마다 뱃전이 철썩 울린다. 방울 하나하나가 들리면 시냇물 소리가 된다
HULL = ([31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000], [-22, -9, -5, 0, -0.5, -1, -4.5, -11, -17, -30])  # 높이(Hz)마다의 크기(dB)
def hull(size):
    n, rnd = int(size * R), np.random.default_rng(7)
    wash = np.zeros(n); src = [read(O + f'ocean_wave-{k}') for k in (1, 3, 4)]; m = int(0.7 * R); w = np.sin(np.linspace(0, np.pi, m)) ** 2
    for k in range(int(size * 14)):  # 파도 녹음을 잘게 잘라 고르게 겹쳐, 끊김도 튀는 방울도 없는 물살로 만든다
        s = src[k % 3]; q = rnd.integers(0, len(s) - m); g = s[q:q + m]
        np.add.at(wash, (int(k * R / 14) + np.arange(m)) % n, g * w / (np.sqrt((g * g).mean()) + 1e-6))
    wash = tint(wash, *HULL); wash /= np.sqrt((wash ** 2).mean())
    t = np.arange(n) / R; out = wash.copy(); rise = np.zeros(n)
    body = tint(np.roll(wash, n // 3), [31, 70, 130, 260, 500, 1000, 2000, 4000, 16000], [-20, -3, 0, 0, -4, -9, -15, -22, -40]); body /= np.sqrt((body ** 2).mean())
    at, k = 0.5, 0
    while at < size - 0.6:  # 물결 하나: 재빨리 부딪혀 낮게 울리고(뱃전), 물살이 뒤따라 부풀었다 잦아든다
        big = (1, 0.45, 0.7, 0.35)[k % 4] * rnd.uniform(0.85, 1.15); s = (t - at) % size
        out += body * big * 5.5 * np.minimum(s / 0.07, 1) * np.exp(-s / 0.16)
        rise += big * np.minimum(s / 0.35, 1) ** 2 * np.exp(-np.maximum(s - 0.35, 0) / 0.7)
        at += rnd.uniform(1.1, 2.1); k += 1
    return 0, out * (0.4 + 1.1 * rise)

grass = lambda k: I + f'footstep_grass_00{k}'
# 알갱이 소리의 높낮이(AT의 높이마다 dB). 높은 쪽(4천 Hz 위)이 크면 귀를 긁고, 가운데와 낮은 쪽이 도톰하면 편안하다
LEAF = [-40, -18, -10, -6, -3, 0, 0, -4, -11, -24]   # 사각사각 잎
CRISP = [-40, -12, -6, -2, 0, 0, -1, -6, -13, -26]  # 아삭 뽑히는 줄기
SOIL = [-40, -10, -4, -1, 0, -1, -5, -11, -18, -30]  # 포슬포슬한 흙
leaf = [(O + 'leaves-1', 0.05), (O + 'leaves-5', 0.5), (O + 'leaves-3', 0.02), (O + 'leaves-2', 0.0)]

# 이름: (가장 큰 50ms의 세기, [벌...]). 벌이 여럿이면 번갈아 나온다
S = {
  # 밭일: 잎을 움켜 스치고 뿌리가 빠진다 / 흙을 덮고 두 번 토닥인다 / 괭이가 박히고 흙과 뿌리가 흩어진다
  'harvest': (0.160, [lambda k=k: mix(crunch([leaf[k][0], O + 'leaves-2'], 0.24, [(0, 0.09, 0.05, 1)], LEAF, 50 + k, dens=420, vol=0.5), crunch([O + 'eat-3', O + 'eat-5'], 0.17, [(0, 0.035, 0.035, 1)], CRISP, 60 + k, dens=520, grain=(4, 14), slide=(330, 760 + 40 * k, 0.6), at=0.13), crunch([O + 'dig-1'], 0.24, [(0, 0.02, 0.07, 1)], SOIL, 70 + k, dens=260, grain=(4, 14), vol=0.4, at=0.23)) for k in range(4)]),
  'plant': (0.150, [lambda k=k: mix(crunch([O + 'dig-1'], 0.3, [(0, 0.12, 0.06, 1)], SOIL, 80 + k, dens=620, grain=(4, 14), vol=0.55), *[cut(I + f'footstep_carpet_00{(k + j) % 5}', 0, 0.1, v, at=t, rate=0.72 + j * 0.06, a=0.01, lp=1500) for j, t, v in ((0, 0.27, 0.9), (1, 0.43, 0.75))], *[crunch([O + 'dig-1'], 0.12, [(0, 0.02, 0.03, 1)], SOIL, 90 + k * 2 + j, dens=520, grain=(4, 12), vol=0.45, at=0.27 + 0.16 * j) for j in (0, 1)]) for k in range(3)]),
  'plow': (0.170, [lambda k=k: mix(crunch([leaf[k][0]], 0.22, [(0, 0.09, 0.05, 1)], LEAF, 100 + k, dens=380, vol=0.3), cut(I + f'impactSoft_medium_00{k}', 0, 0.11, 0.55, at=0.2, rate=0.75, a=0.008, lp=420), crunch([O + 'dig-1', I + f'footstep_snow_00{k}'], 0.3, [(0, 0.05, 0.1, 1)], SOIL, 110 + k, dens=560, slide=(300, 620, 0.35), at=0.2), crunch([O + 'dig-1'], 0.5, [(0, 0.12, 0.14, 1)], SOIL, 120 + k, dens=240, grain=(4, 12), vol=0.45, at=0.42)) for k in range(3)]),
  'tile': (0.150, [lambda k=k: mix(cut(I + f'impactSoft_medium_00{k}', 0, 0.11, 0.7, rate=0.8, a=0.006, lp=450), crunch([O + 'dig-1', I + f'footstep_snow_00{k}'], 0.34, [(0, 0.03, 0.05, 0.9), (0.1, 0.05, 0.08, 1)], SOIL, 130 + k, dens=480, slide=(380, 640, 0.3), vol=0.8, at=0.02)) for k in range(3)]),
  'mow': (0.080, [lambda k=k: mix(crunch([O + 'leaves-4', O + 'leaves-1'], 0.5, [(0, 0.16, 0.12, 1)], LEAF, 140 + k, dens=460)) for k in range(3)]),
  # 낚시: 낚싯대를 휘둘러 찌가 퐁 떨어진다 / 입질은 찌가 쑥 잠기는 물소리와 낚싯대 방울 / 물고기가 물을 차며 올라온다 / 놓치면 꼬르륵
  'cast': (0.120, [lambda k=k: mix(cut(O + 'whoosh-4', 0.1, 0.62, 0.4, rate=1.35 + k * 0.1, hp=200, lp=3000, a=0.18, b=0.2), cut(F + 'drip-2', 0.02, 0.15, 0.9, at=0.44, rate=0.72 + k * 0.08, a=0.003, b=0.14), cut(O + 'splash-4', 0, 0.3, 0.4, at=0.43, rate=0.85, lp=3500, b=0.15)) for k in range(3)]),
  'bite': (0.13, [lambda k=k: mix(cut(O + 'splash-1', 0.02, 0.6, 0.8, b=0.3), cut(O + 'bubbles-2', 0.05, 0.5, 0.6, at=0.06, rate=1 + k * 0.1), cut(O + 'bell-5', 0.0, 1.1, 0.5, at=0.03, hp=900, b=0.7), cut(O + 'bell-5', 0.15, 0.9, 0.35, at=0.5, hp=900, b=0.6)) for k in range(3)]),
  'splash': (0.16, [lambda s=s: mix(cut(s, 0, 0.58, 1, rate=0.92, a=0.008, b=0.3), cut(O + 'splash-4', 0, 0.3, 0.35, at=0.38, b=0.15), cut(O + 'bubbles-2', 0.1, 0.45, 0.3, at=0.3)) for s in (O + 'splash-2', O + 'splash-5', O + 'splash-1')]),
  'plop': (0.070, [lambda k=k: mix(cut(F + 'drip-2', 0.02, 0.13, 1, rate=0.6 + k * 0.1, a=0.003, b=0.14), cut(O + 'splash-4', 0, 0.3, 0.6, at=0.02, rate=0.8 + k * 0.12, lp=3500, b=0.15)) for k in range(3)]),
  'missed': (0.09, [lambda: mix(cut(O + 'bubbles-5', 0.05, 0.36, 0.9, rate=0.8), cut(O + 'splash-4', 0, 0.3, 0.6, at=0.02, b=0.15))]),
  # 돈: 동전 한 줌을 쥐었다 내려놓는다
  'coin': (0.075, [lambda q=q, r=r: mix(cut(G + 'handleCoins2', 0, 0.32, 1, rate=r, b=0.12), cut(G + 'handleCoins', q, 0.3, 0.6, at=0.1, rate=r, b=0.15)) for q, r in ((0.1, 1), (0.4, 1.06), (0.55, 0.95))]),
  # 걷기: 사각사각 풀, 사박사박 모래, 뽀득뽀득 눈(진짜 눈 걸음을 재어 맞춤: 눌릴수록 커지고 250~1000Hz가 가장 크다), 자박자박 돌
  'grass': (0.110, [lambda k=k: mix(crunch([O + 'leaves-1', O + 'leaves-5', grass(k)], 0.28, [(0, 0.03, 0.05, 0.8), (0.09, 0.05, 0.06, 1)], [-40, -16, -8, -4, -2, 0, 0, -4, -11, -24], 10 + k, dens=340), cut(grass(k), 0, 0.17, 0.35, rate=0.8, a=0.01, b=0.08, lp=700)) for k in range(5)]),
  'sand': (0.130, [lambda k=k: mix(crunch([O + 'dig-1', I + f'footstep_snow_00{k}'], 0.3, [(0, 0.05, 0.06, 0.8), (0.1, 0.07, 0.06, 1)], [-40, -16, -8, -4, -2, 0, -1, -5, -12, -26], 20 + k, dens=620, grain=(4, 12)), cut(I + f'footstep_carpet_00{k}', 0, 0.1, 0.35, rate=0.7, lp=500, a=0.012)) for k in range(5)]),
  'snow': (0.170, [lambda k=k: mix(crunch([I + f'footstep_snow_00{k}', O + 'ice-2'], 0.36, [(0, 0.06, 0.06, 0.7), (0.11, 0.1, 0.07, 1)], [-40, -13, -6, -2, 0, 1, -2, -8, -13, -26], 30 + k, dens=300, slide=(520 + 30 * k, 930 + 40 * k, 0.55), purr=(44, 0.6)), cut(I + f'footstep_snow_00{k}', 0, 0.16, 0.3, rate=0.6, lp=260, a=0.02, b=0.1)) for k in range(5)]),
  'rock': (0.090, [lambda k=k: mix(cut(G + f'footstep0{k}', 0, 0.25, 0.8, a=0.006, b=0.1, hp=60, lp=2500), crunch([O + 'ice-3', O + 'dig-1'], 0.26, [(0.01, 0.03, 0.04, 0.7), (0.1, 0.04, 0.05, 1)], [-40, -12, -8, -5, -3, 0, -2, -6, -13, -26], 40 + k, dens=150, grain=(5, 18), vol=0.55)) for k in (0, 2, 4, 6, 9)]),
  'jump': (0.05, [lambda s=s: mix(cut(G + s, 0.03, 0.22, 1, rate=1.1, a=0.02, b=0.1)) for s in ('cloth4', 'cloth2', 'cloth3')]),
  'land': (0.09, [lambda k=k: mix(cut(G + f'footstep0{k}', 0, 0.25, 0.8, rate=0.85, b=0.1), cut(I + f'impactSoft_medium_00{k}', 0, 0.11, 0.7, lp=400)) for k in (1, 3, 4)]),
  'roll': (0.10, [lambda s=s, i=i, j=j: mix(cut(G + s, 0, 0.42, 0.9, rate=1.1, b=0.15), cut(G + f'footstep0{i}', 0, 0.25, 0.6, at=0.02, rate=0.8, b=0.1), cut(G + f'footstep0{j}', 0, 0.25, 0.5, at=0.3, b=0.1)) for s, i, j in (('cloth1', 3, 5), ('cloth3', 2, 7), ('cloth2', 4, 8))]),
  # 총: 진짜 발사음. 폭발은 3ms 안에 끝나고 나머지는 땅과 벽에서 돌아온 울림이라, 총마다 몸통의 높이와 울림의 길이를 다르게 한다
  'rifle': (0.30, [lambda q=q, e=e, r=r: mix(cut(O + 'gunshot-3', q, 0.2, 1, rate=r, a=0.0005, b=0.12), cut(O + 'gunshot-3', e, 0.5, 0.25, at=0.03, rate=0.55, lp=1800, a=0.01, b=0.5), cut(I + 'impactSoft_heavy_001', 0, 0.2, 0.5, lp=300, rate=1.4, a=0.001, b=0.12)) for q, e, r in ((0.0, 0.0, 0.9), (0.7, 0.7, 0.9), (0.7, 0.0, 0.84))]),
  'smg': (0.22, [lambda q=q: mix(cut(O + 'gunshot-4', q, 0.13, 1, rate=1.15, a=0.0005, b=0.09), cut(O + 'gunshot-4', q, 0.3, 0.16, at=0.02, rate=0.7, lp=2200, a=0.01, b=0.3)) for q in (0.0, 1.25, 1.6)]),
  'shotgun': (0.42, [lambda q=q: mix(cut(O + 'gunshot-2', q, 0.45, 1, rate=0.62, a=0.0005, b=0.3), cut(O + 'ground_slam-3', 0, 0.26, 0.6, rate=0.9, lp=700, a=0.001, b=0.15), cut(O + 'gunshot-1', 0, 1.0, 0.3, at=0.05, rate=0.5, lp=1300, a=0.02, b=1.2)) for q in (1.41, 2.11, 0.69)]),
  'sniper': (0.42, [lambda q=q: mix(cut(O + 'gunshot-1', q, 0.5, 1, rate=0.8, a=0.0005, b=0.35), cut(I + 'impactSoft_heavy_000', 0, 0.3, 0.6, lp=260, rate=1.2, a=0.001, b=0.2), cut(O + 'gunshot-1', q, 1.15, 0.32, at=0.13, rate=0.55, lp=1500, a=0.05, b=1.5), cut(O + 'gunshot-1', q, 1.15, 0.16, at=0.42, rate=0.5, lp=900, a=0.1, b=1.7)) for q in (0.0, 2.04, 3.42)]),
  'pistol': (0.26, [lambda q=q: mix(cut(O + 'gunshot-2', q, 0.25, 1, rate=1.08, a=0.0005, b=0.16), cut(O + 'gunshot-2', q, 0.5, 0.2, at=0.03, rate=0.65, lp=1900, a=0.01, b=0.5)) for q in (0.0, 0.69, 2.8)]),
  'casing': (0.022, [lambda q=q: mix(cut(F + 'casing-2', q, 0.32, 1, hp=1500, b=0.15)) for q in (0.0, 1.39, 2.17)]),
  'reload': (0.10, [lambda: mix(cut(O + 'reload-3', 0, 0.16, 0.8), cut(G + 'handleSmallLeather2', 0, 0.25, 0.35, at=0.2, b=0.1))]),  # 탄창을 뺀다
  'loaded': (0.13, [lambda: mix(cut(O + 'reload-4', 0, 0.42, 1, b=0.15))]),  # 탄창이 들어가고 노리쇠가 닫힌다
  'swap': (0.08, [lambda: mix(cut(G + 'clothBelt', 0.02, 0.4, 0.7, rate=1.3, b=0.15), cut(G + 'metalLatch', 0, 0.2, 0.7, at=0.2, rate=1.1, b=0.1))]),
  'knife': (0.10, [lambda s=s, r=r: mix(cut(s, 0.05, 0.4, 0.9, rate=r, a=0.02, b=0.15), cut(O + 'whoosh-4', 0.2, 0.3, 0.5, rate=1.8, hp=500, a=0.05, b=0.08)) for s, r in ((G + 'knifeSlice', 1.5), (G + 'knifeSlice2', 1.5), (G + 'knifeSlice', 1.28))]),
  'whiz': (0.14, [lambda r=r: mix(cut(O + 'whip-1', 0.0, 0.14, 1, rate=1.6 * r, hp=900, a=0.001, b=0.07), cut(O + 'whoosh-4', 0.1, 0.25, 0.3, rate=2.2 * r, hp=2000, a=0.01, b=0.1)) for r in (1, 1.15, 0.88)]),
  'mark': (0.075, [lambda k=k: mix(cut(I + f'impactGeneric_light_00{k}', 0, 0.09, 1, rate=1.35, hp=500, b=0.05)) for k in (1, 3, 4)]),
  'head': (0.085, [lambda k=k: mix(cut(I + f'impactMetal_light_00{k}', 0, 0.22, 0.7, rate=1.1, b=0.15), cut(I + f'impactGeneric_light_00{k}', 0, 0.09, 0.8, rate=1.2, hp=400, b=0.05)) for k in (1, 2, 3)]),
  'hit': (0.22, [lambda k=k: mix(cut(I + f'impactPunch_heavy_00{k}', 0, 0.3, 1, b=0.18), cut(G + 'cloth2', 0.03, 0.2, 0.25, rate=1.2, b=0.1)) for k in range(3)]),
  'die': (0.16, [lambda: mix(cut(G + 'cloth1', 0, 0.5, 0.6, b=0.2), cut(G + 'dropLeather', 0.05, 0.37, 0.9, at=0.3, rate=0.8, b=0.15), cut(I + 'impactSoft_heavy_002', 0, 0.35, 0.8, at=0.36, lp=350, b=0.2))]),
  'heal': (0.07, [lambda: mix(cut(G + 'clothBelt2', 0, 0.6, 0.7, rate=1.1, b=0.2), cut(O + 'drink-4', 0.02, 0.36, 0.6, at=0.3))]),
  # 창과 단추
  'tap': (0.050, [lambda k=k: mix(cut(I + f'impactWood_light_00{k}', 0, 0.09, 1, rate=0.92, lp=2400, a=0.003, b=0.06), cut(I + f'footstep_carpet_00{k}', 0, 0.08, 0.35, rate=0.9, lp=900, a=0.004)) for k in (1, 3, 4)]),
  'close': (0.05, [lambda: mix(cut(G + 'bookClose', 0, 0.18, 1, lp=4000, b=0.08))]),
  'page': (0.080, [lambda s=s: mix(cut(s, 0.05, 0.48, 1, a=0.03, b=0.15)) for s in (O + 'page_turn-1', O + 'page_turn-3', O + 'page_turn-5')]),
  'shop': (0.080, [lambda: mix(cut(G + 'cloth3', 0, 0.35, 0.5, b=0.15), cut(G + 'bookPlace2', 0, 0.3, 0.9, at=0.1, b=0.12))]),
  'door': (0.07, [lambda: mix(cut(G + 'doorOpen_1', 0, 0.9, 1, b=0.3))]),
  'bag': (0.080, [lambda: mix(cut(G + 'handleSmallLeather', 0, 0.3, 0.9, b=0.1), cut(G + 'beltHandle1', 0, 0.25, 0.35, at=0.08, b=0.1))]),
  'vault': (0.08, [lambda: mix(cut(O + 'unlock-3', 0, 0.66, 1, rate=0.92, b=0.2))]),
  'wear': (0.090, [lambda: mix(cut(G + 'clothBelt2', 0, 0.68, 1, b=0.2))]),
  'anvil': (0.09, [lambda k=k: mix(cut(O + f'clang-{k}', 0, 1.1, 1, rate=1.25, hp=250, a=0.001, b=0.9)) for k in (1, 3, 2)]),
  'hammer': (0.13, [lambda k=k, lp=lp: mix(cut(O + f'hammer-{k}', 0, 0.19, 1, rate=0.9, lp=lp, b=0.06)) for k, lp in ((1, 0), (2, 0), (4, 1600))]),
  'wood': (0.07, [lambda k=k, r=r: mix(cut(I + f'footstep_wood_00{k}', 0, 0.12, 1, rate=r, a=0.002, b=0.05)) for k, r in ((0, 1), (1, 1.14), (4, 0.9))]),
  'creak': (0.040, [lambda k=k: mix(cut(G + f'creak{k}', 0, 0.6 if k < 3 else 0.32, 1, rate=0.55, lp=1500, a=0.08, b=0.35)) for k in (1, 2, 3)]),
  # 하늘과 바다
  'thunder': (0.34, [lambda r=r: mix(cut(O + 'gunshot-1', 2.04, 1.0, 0.6, rate=0.3, lp=2600, a=0.01, b=2.4), cut(O + 'thunder-1', 0.3, 3.7, 1, at=0.12, rate=0.8 * r, a=0.1, b=1.8), cut(O + 'thunder-1', 0.8, 3.2, 0.6, at=1.4, rate=0.55 * r, lp=500, a=0.5, b=2.5)) for r in (1, 0.86)]),
  'gull': (0.022, [lambda s=s, q=q, n=n: mix(cut(O + s, q, n, 1, hp=900, a=0.08, b=0.3)) for s, q, n in (('seagull-1', 0.2, 2.6), ('seagull-2', 0, 1.4), ('seagull-3', 0, 1.45))]),
  'bird': (0.018, [lambda q=q, n=n: mix(cut(O + 'forest-1', q, n, 1, hp=1200, a=0.15, b=0.4)) for q, n in ((0.3, 2.2), (3.2, 2.4), (7.4, 2.4), (11.6, 2.4))]),
  # 끊기지 않고 이어지는 소리
  'waves': (0.040, [lambda: loop(17, bed(O + 'water_flow-2', 7.7, vol=0.16, lp=1500, hp=120), (7.7, bed(O + 'water_flow-2', 7.7, vol=0.16, lp=1500, hp=120)[1]), *[cut(O + f'ocean_wave-{k}', 0, 3.4, v, at=t, rate=r, hp=90, a=1.2, b=2.4) for k, t, r, v in ((1, 0, 0.75, 0.9), (4, 4.3, 0.8, 0.8), (3, 8.6, 0.62, 0.9), (2, 12.3, 0.6, 0.75))])]),
  'wind': (0.050, [lambda: loop(13, bed(O + 'wind-4', 13))]),
  'howl': (0.040, [lambda: loop(5, bed(O + 'wind-2', 5))]),
  'rain': (0.050, [lambda: loop(9, bed(O + 'rain-2', 9, hp=250, vol=1), bed(O + 'rain-3', 3, hp=900, vol=0.2, fade=0.8))]),
  'fire': (0.045, [lambda: loop(9, bed(O + 'campfire-1', 9, hp=60))]),
  'engine': (0.11, [lambda: loop(3, bed(F + 'generator-2', 3, start=4, vol=0.25, hp=150), (0, putt(3, 33)[1]))]),
  'hull': (0.070, [lambda: loop(16, hull(16))]),
}
LOOPS = {'waves': 17, 'wind': 13, 'howl': 5, 'rain': 9, 'fire': 9, 'engine': 3, 'hull': 16}  # 한 바퀴의 길이(초)
CALM = {'bite', 'splash', 'missed', 'page', 'shop', 'bag', 'wear', 'close', 'jump', 'roll', 'heal', 'wood', 'coin', 'door'}  # 귀를 긁는 높은 쪽만 눌러 부드럽게
PAD = 0.15  # 이어지는 소리는 앞뒤를 더 붙여, mp3가 넣는 빈틈이 되풀이에 끼지 않게 한다

os.makedirs(OUT, exist_ok=True)
for name, (loud, takes) in S.items():
    if ONLY and name not in ONLY: continue
    for k, make in enumerate(takes):
        x = make()
        x = x - x.mean()
        if name in CALM: f = np.fft.rfftfreq(len(x), 1 / R); x = np.fft.irfft(np.fft.rfft(x) * 10 ** (np.interp(np.log(f + 1), np.log([1, 2200, 5000, 10000, 22000]), [0, 0, -6, -11, -16]) / 20), len(x))
        e = np.sqrt(np.convolve(x * x, np.ones(2205) / 2205, 'same')).max() if name not in LOOPS else np.sqrt((x * x).mean())
        x = x * loud / e
        x = np.where(np.abs(x) > 0.7, np.sign(x) * (0.7 + 0.25 * np.tanh((np.abs(x) - 0.7) / 0.25)), x)  # 튀는 꼭대기만 눌러 찢어지지 않게
        if name in LOOPS: assert abs(len(x) / R - LOOPS[name]) < 0.01; p = int(PAD * R); x = np.concatenate([x[-p:], x, x[:p]])
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '64k' if name in LOOPS else '96k', f'{OUT}/{name}{k}.mp3'], input=x.astype(np.float32).tobytes(), check=True)
        print(f'{name}{k} {len(x) / R:.2f}s peak {np.abs(x).max():.2f}')
json.dump({'takes': {k: len(t) for k, (_, t) in S.items() if k not in LOOPS}, 'pad': PAD, 'loops': LOOPS}, open('data/sounds.json', 'w'), indent=2)
