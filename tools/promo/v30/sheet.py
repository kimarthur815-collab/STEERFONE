"""여러 장을 한 장으로: python3 sheet.py 결과.jpg 열수 너비 파일..."""
import os as _os
D=_os.path.dirname(_os.path.abspath(__file__))+'/'; ROOT=_os.path.abspath(D+'../../..')+'/'; OUT=_os.environ.get('PROMO','/tmp/promo_v')+'/'; _os.makedirs(OUT,exist_ok=True)
import sys
from PIL import Image, ImageDraw
o,c,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); f=sys.argv[4:]
ims=[Image.open(x).convert('RGB') for x in f]; h=round(w*ims[0].height/ims[0].width); r=-(-len(f)//c)
S=Image.new('RGB',(c*w,r*h))
for i,m in enumerate(ims):
    m=m.resize((w,h),Image.LANCZOS); d=ImageDraw.Draw(m); t=f[i].split('/')[-1][:-4]; d.rectangle((0,0,6*len(t)+6,13),fill=(0,0,0)); d.text((3,1),t,fill=(255,255,0)); S.paste(m,((i%c)*w,(i//c)*h))
S.save(o,quality=88)
