# 게임에서 찍은 장면을 일지의 채색화처럼 바꾼다: 물감 번짐, 먹선, 종이결, 울퉁불퉁한 가장자리
# 사용: python3 paint.py <찍은 폴더> <넣을 폴더> [이름…]  (이름이 없으면 폴더 전부)
import os, sys
import numpy as np
from PIL import Image, ImageFilter
rng=np.random.default_rng(7); W,H=440,330
paper=np.array([255,246,230],float)
def noise(n):
    a=Image.fromarray((rng.random((H//n+2,W//n+2))*255).astype('uint8')).resize((W,H),Image.BICUBIC); return np.asarray(a,float)/255
grain=noise(1)*.5+noise(3)*.5; blot=noise(40)
y,x=np.mgrid[0:H,0:W]; edge=np.minimum(np.minimum(x,W-1-x),np.minimum(y,H-1-y)).astype(float)
wob=noise(16)*7+noise(48)*12
mask=np.clip((edge-np.clip(wob,1,99))/7,0,1)[...,None]
src,out,*names=sys.argv[1:]
os.makedirs(out,exist_ok=True)
for f in names or sorted(n[:-4] for n in os.listdir(src) if n.endswith('.png')):
    im=Image.open(f'{src}/{f}.png').convert('RGB')
    soft=im.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.ModeFilter(5)).resize((W,H),Image.LANCZOS)
    a=np.asarray(soft,float)
    g=np.asarray(im.convert('L').filter(ImageFilter.MedianFilter(3)).resize((W,H),Image.LANCZOS).filter(ImageFilter.GaussianBlur(.7)),float)
    g2=np.asarray(Image.fromarray(g.astype('uint8')).filter(ImageFilter.GaussianBlur(2.2)),float)
    ink=np.clip((g2-g-5)/26,0,1)[...,None]*.6
    l=a.mean(2,keepdims=True); a=l+(a-l)*.97; a=255*(a/255)**.8
    a=a*.86+paper*.14; a*=(paper/255)**.6
    a+=((grain-.5)*16+(blot-.5)*16)[...,None]
    a=a*(1-ink)+np.array([62,40,26])*ink
    a=a*mask+paper*(1-mask)
    Image.fromarray(np.clip(a,0,255).astype('uint8')).save(f'{out}/{f}.webp',quality=74,method=6)
