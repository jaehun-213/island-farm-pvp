# 찍은 그림에서 잰다
#   python3 tools/quality/pixels.py light <그림…>            A2 노출: 밝기 분포
#   python3 tools/quality/pixels.py repeat <그림:x0,y0,x1,y1…>  B2 되풀이 무늬: 자기상관의 가장 높은 봉우리
#   python3 tools/quality/pixels.py part <그림:x0,y0,x1,y1…>    A3·A4 그 자리의 색, 대비, 채도
import sys, colorsys, numpy as np
from PIL import Image, ImageFilter
def lum(a): return a@np.array([.299,.587,.114])
def light(n):
    a=np.asarray(Image.open(n).convert('RGB')).astype(float); y=lum(a); mx=a.max(2)
    h,w=y.shape
    hot=(y>=250); low=(y<=5)
    ys,xs=np.nonzero(hot)
    where='' if len(ys)==0 else f'가로 {xs.mean()/w:.2f} 세로 {ys.mean()/h:.2f}'
    # 가장 밝은 곳이 어느 칸에 모였나(8x5칸)
    g=[(hot[int(j*h/5):int((j+1)*h/5),int(i*w/8):int((i+1)*w/8)].mean()*100,i,j) for i in range(8) for j in range(5)]
    g=sorted(g,reverse=True)[:3]
    print(f"{n.split(chr(47))[-1]:16} 평균 {y.mean()/2.55:.0f} 밝기>=250 {hot.mean()*100:.2f}% 한 색이라도>=250 {(mx>=250).mean()*100:.2f}% <=5 {low.mean()*100:.2f}% {where} 칸{[(round(x[0],1),x[1],x[2]) for x in g]}")
def acf(path, box):
    g=Image.open(path).convert('L').crop(box); a=np.asarray(g,float); b=np.asarray(g.filter(ImageFilter.GaussianBlur(12)),float)
    s=a-b; s-=s.mean(); s=np.clip(s,-3*s.std(),3*s.std())
    w=np.outer(np.hanning(s.shape[0]),np.hanning(s.shape[1])); s*=w
    F=np.fft.fft2(s,(2*s.shape[0],2*s.shape[1])); c=np.fft.fftshift(np.fft.ifft2(abs(F)**2).real)
    n=np.fft.fftshift(np.fft.ifft2(abs(np.fft.fft2(w,(2*s.shape[0],2*s.shape[1])))**2).real); c=c/np.maximum(n,n.max()*.1); cy,cx=s.shape; c/=c[cy,cx]
    yy,xx=np.mgrid[-cy:cy,-cx:cx]; m=(np.hypot(yy,xx)>6)&(abs(yy)<cy*.6)&(abs(xx)<cx*.6)
    k=np.argsort(np.where(m,c,-9).ravel())[::-1][:400]; out=[]
    for i in k:
        y,x=yy.ravel()[i],xx.ravel()[i]
        if all(np.hypot(y-v,x-u)>5 for _,u,v in out): out.append((round(float(c.ravel()[i]),3),int(x),int(y)))
    return out[:6]
def part(f, box):
    a = np.asarray(Image.open(f).convert('RGB').crop(box)).astype(float).reshape(-1, 3); y = lum(a); hi, lo = a.max(1), a.min(1); c = np.median(a, 0); h = colorsys.rgb_to_hsv(*(c / 255))[0]
    print(f"{f.split('/')[-1]} {box} 가운데색 {c.astype(int).tolist()} 색상 {h * 360:.0f}° 밝기 {y.mean():.0f} 대비 {y.std():.1f} 채도 {((hi - lo) / np.maximum(hi, 1)).mean():.2f}")
what, *rest = sys.argv[1:]
for f in rest:
    if what == 'light': light(f); continue
    f, b = f.rsplit(':', 1); b = tuple(map(int, b.split(',')))
    if what == 'repeat': print(f.split('/')[-1], b, acf(f, b))
    else: part(f, b)
