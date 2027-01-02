# 이웃한 장면 사이에서 밝기가 오르내리기를 되풀이한(±12 넘게, 여섯 장에 한 번 넘게) 화소의 비율과 자리.
# 돌린 장면은 돌린 만큼 되돌려 겹친 뒤 재서, 물체가 지나가며 바뀐 것은 빼고 물체 위에서 반짝이는 것만 남긴다
# python3 tools/quality/flicker.py <flicker.mjs가 저장한 폴더>
import sys, os, glob, numpy as np
from PIL import Image
d, small = sys.argv[1], 'SMALL' in os.environ # SMALL: 두 배로 그린 것을 절반으로 줄여, 완벽하게 다듬었을 때의 바닥값을 잰다
def rot(a, x):
    c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]]) if x else np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
for name in ('still', 'turn'):
    files = sorted(glob.glob(f'{d}/{name}-??.png')); f, mid, often = [], len(files) // 2, len(files) / 6
    for i, p in enumerate(files):
        g = Image.open(p).convert('L')
        if small: g = g.resize((g.width // 2, g.height // 2), Image.BOX)
        if name == 'turn':
            w, h = g.size; k = h / 2 / np.tan(np.radians(25)); K = np.array([[k, 0, -w / 2], [0, -k, -h / 2], [0, 0, -1]]); P = rot(-np.arctan(0.18), True)
            H = K @ np.linalg.inv(P) @ rot(-np.radians(0.1) * (i - mid), False) @ P @ np.linalg.inv(K); H /= H[2, 2]
            g = g.transform(g.size, Image.PERSPECTIVE, tuple(H.ravel()[:8]), Image.BICUBIC)
        f.append(np.asarray(g, np.int16))
    f = np.stack(f)[:, 8:-8, 60:-60]
    s = np.diff(f, axis=0); up = (s[:-1] * s[1:] < 0) & (np.minimum(abs(s[:-1]), abs(s[1:])) > 12)
    n = up.sum(0); print(name, len(f), '장, 이웃 장면 차이 평균 %.2f' % abs(s).mean(), '떨린 화소 %.3f%%' % ((n > often).mean() * 100), '최대', int(n.max()), '번')
    a = np.stack([f[mid] // 2] * 3, -1).astype(np.uint8); a[..., 0] = np.maximum(a[..., 0], np.minimum(255, n * 20)); Image.fromarray(a).save(f'{d}/map-{name}.png')
