"""타이틀 로고를 글자 윤곽으로 그린다(글꼴 파일은 게임에 넣지 않는다).
쓰임: python3 -I tools/logo.py <LilitaOne.ttf> <Jua.ttf> client/public/logo.svg   (pip install fonttools)"""
import math
import sys
from fontTools.misc.transform import Transform
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

latin, korean, out = sys.argv[1:4]
W, H = 1000, 330


def glyphs(path, text, size, spacing=0):
    """글자마다 (이름, 왼쪽 자리, 폭)과 글자 집합, 배율"""
    font = TTFont(path)
    cmap, k = font.getBestCmap(), size / font['head'].unitsPerEm
    x, row = 0, []
    for ch in text:
        g = cmap[ord(ch)]
        w = font['hmtx'][g][0] * k
        row.append((g, x, w))
        x += w + spacing
    return font.getGlyphSet(), k, row, x - spacing


def draw(gs, g, t):
    pen = SVGPathPen(gs, lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
    gs[g].draw(TransformPen(pen, t))
    return pen.getCommands()


# 큰 글자: 활처럼 휘고 글자마다 조금씩 기울인다
gs, k, row, width = glyphs(latin, 'Island Stakes', 158, 4)
R, word = 2400, []
for i, (g, x, w) in enumerate(row):
    a = (x + w / 2 - width / 2) / R
    cx, cy = W / 2 + R * math.sin(a), 180 + R * (1 - math.cos(a))
    tilt = a + (0.035 if i % 2 else -0.035)
    word.append(draw(gs, g, Transform().translate(cx, cy).rotate(tilt).translate(-w / 2, 0).scale(k, -k)))
word = ''.join(word)

# 띠의 한글: 띠가 휜 대로 따라 휘고, 글자의 위아래 가운데가 띠의 한가운데에 온다
gs, k, row, width = glyphs(korean, '농사짓고 낚시하고 겨루는 섬', 44, 1)
ends = [b for b in (BoundsPen(gs) for _ in row)]
for pen, (g, _, _) in zip(ends, row):
    gs[g].draw(pen)
ends = [p.bounds for p in ends if p.bounds]
half = (min(b[1] for b in ends) + max(b[3] for b in ends)) / 2
line = ''
for g, x, w in row:
    t = (W / 2 - width / 2 + x + w / 2 - 214) / 572
    lean = math.atan2(2 * 24 * (2 * t - 1), 572)
    line += draw(gs, g, Transform().translate(214 + 572 * t, 272 - 48 * t * (1 - t)).rotate(lean).translate(-w / 2, 0).scale(k, -k).translate(0, -half))

ribbon = 'M214 237Q500 213 786 237L786 307Q500 283 214 307z'
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="-22 52 {W + 44} {H - 46}">
<defs>
<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf2"/><stop offset=".48" stop-color="#ffe9b0"/><stop offset=".52" stop-color="#ffd77a"/><stop offset="1" stop-color="#ff9f43"/></linearGradient>
<linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ef6a4c"/><stop offset="1" stop-color="#c23d2c"/></linearGradient>
<path id="w" d="{word}" stroke-linejoin="round"/><path id="k" d="{line}"/>
</defs>
<path d="M150 253L232 241 232 313 150 325 176 287z M850 253L768 241 768 313 850 325 824 287z" fill="#8f2a20" stroke="#4a2413" stroke-width="9" stroke-linejoin="round"/>
<use href="#w" transform="translate(0 12)" fill="#2b1710" stroke="#2b1710" stroke-width="28" opacity=".42"/>
<use href="#w" transform="translate(0 7)" fill="#4a2413" stroke="#4a2413" stroke-width="25"/>
<use href="#w" fill="#8a4a22" stroke="#8a4a22" stroke-width="18"/>
<use href="#w" transform="translate(0 5)" fill="#d9772b"/>
<use href="#w" fill="url(#f)"/>
<path d="{ribbon}" fill="url(#r)" stroke="#4a2413" stroke-width="9" stroke-linejoin="round"/>
<path d="M222 244Q500 221 778 244" fill="none" stroke="#ffb59a" stroke-width="3" opacity=".8"/>
<use href="#k" transform="translate(0 2.5)" fill="#7a2218"/>
<use href="#k" fill="#fff6e0"/>
</svg>
'''
open(out, 'w').write(svg.replace('\n', ''))
