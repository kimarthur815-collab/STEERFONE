# 세로로 긴 그림 만들기: tall.py <나갈 파일> <폭> <그림|x0,y0,x1,y1(0~1 자르기, 없으면 빈칸)|글> …
import sys, glob
from PIL import Image, ImageDraw, ImageFont
out, W = sys.argv[1], int(sys.argv[2]); F='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'; fs=round(W*.037); f=ImageFont.truetype(F, fs, index=1); pad=round(W*.03); gap=round(W*.022); rows=[]
for a in sys.argv[3:]:
    p, c, t = a.split('|'); im=Image.open(p).convert('RGB')
    if c: x0,y0,x1,y1=[float(v) for v in c.split(',')]; im=im.crop((round(x0*im.width),round(y0*im.height),round(x1*im.width),round(y1*im.height)))
    im=im.resize((W, round(im.height*W/im.width)), Image.LANCZOS); rows.append((im,t))
lh=round(fs*1.38); H=sum(im.height+(gap*2+lh*len(t.split('/')) if t else 0)+gap for im,t in rows)+pad
S=Image.new('RGB',(W,H),(17,18,20)); d=ImageDraw.Draw(S); y=0
for im,t in rows:
    if t:
        y+=gap
        for q in t.split('/'): d.text((pad,y-round(fs*.2)),q,font=f,fill=(240,241,243)); y+=lh
        y+=round(gap*.4)
    S.paste(im,(0,y)); y+=im.height+gap
S.crop((0,0,W,y)).save(out,quality=88); print(out,S.size[0],y)
