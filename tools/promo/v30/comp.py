"""시험 장면에 글자를 얹어 한 장으로 보기: comp.py 나올파일 한줄수 폭 글자:그림 ..."""
import sys
from PIL import Image
o,c,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); L=[]
for a in sys.argv[4:]:
    t,f=a.split(':'); im=Image.open(f).convert('RGBA')
    if t: im.alpha_composite(Image.open(f'/tmp/promo_v/t/{t}.png'))
    L.append(im.convert('RGB').resize((w,w*16//9),Image.LANCZOS))
h=w*16//9; r=-(-len(L)//c); S=Image.new('RGB',(c*w,r*h))
for i,m in enumerate(L): S.paste(m,((i%c)*w,(i//c)*h))
S.save(o,quality=90)
