# 필살기 아이콘 그리기 (v0.243 사용자 "아니 좀 아이콘 심플하게 고퀄로 주변 아이콘 이펙트나 그렇게 그림을 넣지 말고"): 한 색 기호, 밝은 면과 그늘 면 두 톤으로만 입체감
#   pip install cairocffi opencv-python potracer shapely → 이 폴더에서 python3 make.py → js/ult/icon.js 의 ULT_ICON 을 새로 적음
#   96×96 칸에 그림. 곧은 모양(로봇·얼음·전투기·배터리)은 다각형 셈으로 정확히, 굽은 모양(불길·말·오토바이·사람)은 크게 그린 뒤 매끈한 곡선으로. 틈은 모두 2칸 남짓, 크기는 같은 동그라미에 맞춤
#   길 차례: [밝은 면, 전체(그늘), 뒤에 있는 것, 그 뒤에 있는 것]. runner.png 는 게임 안 마라토너의 옆 윤곽
import os; os.chdir(os.path.dirname(os.path.abspath(__file__)))
import cairocffi as cairo, numpy as np, cv2, re, math, potrace
S=24; N=96*S; TAU=2*math.pi
def mask(fn):
    s=cairo.ImageSurface(cairo.FORMAT_A8,N,N); c=cairo.Context(s); c.scale(S,S); c.set_source_rgba(1,1,1,1); c.set_fill_rule(cairo.FILL_RULE_EVEN_ODD); fn(c); s.flush(); a=np.frombuffer(s.get_data(),np.uint8).reshape(N,s.get_stride())[:,:N]; return a>127
def P(d):  # M L C Q Z H V (절대)와 A 대신 circ를 씀
    T=re.findall(r'[MLCQZHV]|-?\d*\.?\d+',d)
    def fn(c):
        i=0; x=y=0; cmd=None
        while i<len(T):
            if T[i].isalpha(): cmd=T[i]; i+=1
            n={'M':2,'L':2,'C':6,'Q':4,'Z':0,'H':1,'V':1}[cmd]; v=[float(t) for t in T[i:i+n]]; i+=n
            if cmd=='M': c.move_to(*v); x,y=v; cmd='L'
            elif cmd=='L': c.line_to(*v); x,y=v
            elif cmd=='H': x=v[0]; c.line_to(x,y)
            elif cmd=='V': y=v[0]; c.line_to(x,y)
            elif cmd=='C': c.curve_to(*v); x,y=v[4:]
            elif cmd=='Q': a,b,e,f=v; c.curve_to(x+2/3*(a-x),y+2/3*(b-y),e+2/3*(a-e),f+2/3*(b-f),e,f); x,y=e,f
            elif cmd=='Z': c.close_path()
        c.fill()
    return mask(fn)
def circ(x,y,r): return mask(lambda c:(c.arc(x,y,r,0,TAU),c.fill()))
def poly(L): return mask(lambda c:([c.line_to(*p) for p in L],c.close_path(),c.fill()))
def stroke(d,w,cap='butt',join='miter'):
    T=re.findall(r'[MLCQZ]|-?\d*\.?\d+',d)
    def fn(c):
        i=0; cmd=None; x=y=0; c.set_line_width(w); c.set_line_cap({'butt':0,'round':1,'square':2}[cap]); c.set_line_join({'miter':0,'round':1,'bevel':2}[join])
        while i<len(T):
            if T[i].isalpha(): cmd=T[i]; i+=1
            n={'M':2,'L':2,'C':6,'Q':4,'Z':0}[cmd]; v=[float(t) for t in T[i:i+n]]; i+=n
            if cmd=='M': c.move_to(*v); x,y=v; cmd='L'
            elif cmd=='L': c.line_to(*v); x,y=v
            elif cmd=='C': c.curve_to(*v); x,y=v[4:]
            elif cmd=='Q': a,b,e,f=v; c.curve_to(x+2/3*(a-x),y+2/3*(b-y),e+2/3*(a-e),f+2/3*(b-f),e,f); x,y=e,f
            elif cmd=='Z': c.close_path()
        c.stroke()
    return mask(fn)
def grow(m,u): return cv2.distanceTransform((~m).astype(np.uint8),cv2.DIST_L2,5)<=u*S
def shrink(m,u): return cv2.distanceTransform(m.astype(np.uint8),cv2.DIST_L2,5)>u*S
def move(m,dx=0,dy=0,k=1,rot=0,cx=48,cy=48,flip=False):
    M=cv2.getRotationMatrix2D((cx*S,cy*S),rot,k); M[0,2]+=dx*S; M[1,2]+=dy*S
    if flip: M=M@np.float32([[-1,0,2*cx*S],[0,1,0],[0,0,1]])
    return cv2.warpAffine(m.astype(np.uint8)*255,M.astype(np.float32),(N,N),flags=cv2.INTER_LINEAR)>127
def big(m,a): # 작은 조각 버림 (칸²)
    n,l,st,_=cv2.connectedComponentsWithStats(m.astype(np.uint8)); k=np.zeros(n,bool); k[1:]=st[1:,4]>a*S*S; return k[l]
def smooth(m,u): return cv2.GaussianBlur(m.astype(np.float32),(0,0),u*S)>.5
YY,XX=np.mgrid[0:N,0:N].astype(np.float32)/S
def trace(m,al=1.0,tol=.42,turd=6,q=10,sm=.055):
    # 칸당 q점으로 줄여서 매끈하게 (sm: 다듬는 정도 — 칸)
    if not m.any(): return ''
    n=96*q; k=np.pad(m.astype(np.float32),2*S); k=cv2.GaussianBlur(k,(0,0),max(.6,sm*S)); k=cv2.resize(k,(n+4*q,n+4*q),interpolation=cv2.INTER_AREA)>.5
    pl=potrace.Bitmap(~k).trace(turdsize=turd*q,turnpolicy=potrace.POTRACE_TURNPOLICY_MINORITY,alphamax=al,opticurve=True,opttolerance=tol); f=lambda p:f'{p.x/q-2:.1f} {p.y/q-2:.1f}'; o=[]
    for c in pl:
        o.append('M'+f(c.start_point))
        for s in c.segments: o.append(('L'+f(s.c)+'L'+f(s.end_point)) if s.is_corner else 'C'+f(s.c1)+' '+f(s.c2)+' '+f(s.end_point))
        o.append('Z')
    d=''.join(o); d=re.sub(r'\.0(?=\D|$)','',d); return re.sub(r' -','-',d)
from shapely.geometry import Polygon
def tidy(m,a): return big(m,a)
from shapely.geometry import Polygon, MultiPolygon, box
from shapely.ops import unary_union
from shapely import affinity
def geo(L): return Polygon(L).buffer(0)
def pth(g_): # 다각형 → 길
    o=[]; gs=[g_] if g_.geom_type=='Polygon' else [q for q in getattr(g_,'geoms',[]) if q.geom_type=='Polygon']
    f=lambda v: re.sub(r'\.0$','',f'{v:.1f}')
    for p in gs:
        if p.area<.5: continue
        p=p.simplify(.03)
        for r in [p.exterior,*p.interiors]: c=list(r.coords)[:-1]; o.append('M'+'L'.join(f'{f(x)} {f(y)}' for x,y in c)+'Z')
    return re.sub(r' -','-',''.join(o))
def norm_poly(parts,r=46.5): # 다 같이 가장 작은 둘레 동그라미에 맞추되 96칸은 안 넘게
    u=unary_union(parts); pts=np.float32([c for p in ([u] if u.geom_type=='Polygon' else u.geoms) for c in p.exterior.coords]); (cx,cy),R=cv2.minEnclosingCircle(pts); x0,y0,x1,y1=u.bounds; k=min(r/R,95/(x1-x0),95/(y1-y0))
    t=lambda c,a,b: 48-c*k+max(0,.5-(48+(a-c)*k))-max(0,48+(b-c)*k-95.5); return [affinity.affine_transform(p,[k,0,0,k,t(cx,x0,x1),t(cy,y0,y1)]) for p in parts]
def norm_mask(ms,r=46.5):
    u=np.zeros_like(ms[0]); 
    for m in ms: u=u|m
    c,_=cv2.findContours(u.astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE); (cx,cy),R=cv2.minEnclosingCircle(np.vstack(c)); x0,y0,w,h=cv2.boundingRect(np.vstack(c)); k=min(r*S/R,95*S/max(w,h)); t=lambda c0,a,b: 48*S-c0*k+max(0,.5*S-(48*S+(a-c0)*k))-max(0,(48*S+(b-c0)*k)-95.5*S); M=np.float32([[k,0,t(cx,x0,x0+w)],[0,k,t(cy,y0,y0+h)]]); return [cv2.warpAffine(cv2.GaussianBlur(m.astype(np.float32),(0,0),1.2),M,(N,N),flags=cv2.INTER_LINEAR)>.5 for m in ms]
mir=lambda p: unary_union([p,affinity.scale(p,-1,1,origin=(48,48))]).buffer(.02).buffer(-.02)
half=box(-50,-50,48,150)
def classic():
    g_=lambda *L: geo(L); crest=mir(g_((48,5),(44,8.6),(42.8,37.4),(48,43))); helm=mir(g_((40.2,10.4),(32.6,16.6),(28,32),(29,41.2),(48,54),(48,46.9),(40,38.4))); horn=mir(g_((13.6,1.6),(25.2,29),(26.4,45.4),(18.6,37.6)))
    face=mir(g_((29.8,50),(44.4,59.8),(48,57.4),(48,94),(42,90.4),(34.4,77),(30.2,63))); ear=mir(g_((19.4,45.4),(26.8,52.2),(27.6,64.6),(31.4,78),(24.4,70.6),(19.4,59.6)))
    from shapely.geometry import LineString
    v=unary_union([LineString([(35,66.6),(48,75.4),(61,66.6)]).buffer(1.3,cap_style=2,join_style=2,mitre_limit=5),LineString([(38.6,76.6),(48,83),(57.4,76.6)]).buffer(1.3,cap_style=2,join_style=2,mitre_limit=5)])
    al=unary_union([crest,helm,horn,face.difference(v),ear]); return [pth(x) for x in norm_poly([al.intersection(half),al],r=49.5)]
def sled():
    B=[]; 
    def bar(x0,y0,x1,y1,w,t): L=math.hypot(x1-x0,y1-y0); ux,uy=(x1-x0)/L,(y1-y0)/L; return geo([(x0-uy*w,y0+ux*w),(x0+uy*w,y0-ux*w),(x1-ux*t+uy*w,y1-uy*t-ux*w),(x1,y1),(x1-ux*t-uy*w,y1-uy*t+ux*w)])
    wd=[]
    for i in range(6):
        a=math.radians(-90+60*i); p=lambda r:(48+r*math.cos(a),48+r*math.sin(a)); B.append(bar(*p(0),*p(47),4.0,6.6)); a2=a-math.radians(30); wd.append(geo([(48,48),(48+90*math.cos(a),48+90*math.sin(a)),(48+90*math.cos(a2),48+90*math.sin(a2))]))
        for r,l in ((17.5,15.5),(29.4,10.5)):
            for q in (-1,1): b=a+q*math.radians(60); x,y=p(r); B.append(bar(x,y,x+l*math.cos(b),y+l*math.sin(b),3.0,5.0))
    al=unary_union(B); return [pth(x) for x in norm_poly([al.intersection(unary_union(wd)),al],r=47)]
def bit():
    L=['......#','......#','.....##','.....##','#....#w','#...##w','#...###','#..####','#.#####','#######','#######','##.####','#...##.','....#..']; q=6.8; lit=[]; al=[]
    for j,r in enumerate(L):
        for i,ch in enumerate(r):
            if ch!='#': continue
            for ii in {i,12-i}:
                c=box(ii*q,j*q,(ii+1)*q,(j+1)*q); al.append(c)
                if (ii<=6 and not (j in (9,10) and ii==2)) or (j,ii) in ((4,12),(5,12),(6,12),(7,12),(6,8),(7,9),(8,10)): lit.append(c)
    return [pth(x) for x in norm_poly([unary_union(lit),unary_union(al)],r=51.5)]
def rc():
    b=geo([(57,1),(24.5,53),(43.5,53),(34.5,95),(70,41),(50,41),(64.5,1)]); k=b.buffer(2.8,join_style=2,mitre_limit=2.2); B=lambda dx,dy: geo([(x+dx,y+dy) for x,y in ((6,30),(12,24),(76,24),(82,30),(82,38),(90,38),(90,58),(82,58),(82,66),(76,72),(12,72),(6,66))])
    L=geo([(-20,-10),(63,-10),(30,110),(-20,110)]); l=B(-1.5,3).intersection(L).difference(k); r=B(1.5,-3).difference(L).difference(k); return [pth(x) for x in norm_poly([unary_union([b,l]),unary_union([b,l,r])],r=48.5)]
def curves(ms,r=46.5): return [trace(m,tol=.5) for m in norm_mask(ms,r)]
G=2.8; Z0=lambda: np.zeros((N,N),bool)
def sport():
    cx,cy,R=48,64,25.6; F=P('M40 90.4 C11 81 3.5 57 15.5 34 C17.5 44 21 49.5 27.5 51.5 C24 34 34 17 53.5 2.5 C51.5 15 55 23.5 63 31 C67.5 28 70.5 23.5 71.5 16 C89 31 98 66 56 90.4 L48 64 Z')
    w=circ(cx,cy,R); F&=~circ(cx,cy,R+G); tyre=w&~circ(cx,cy,16.4); rim=circ(cx,cy,13.6); win=Z0()
    for i in range(5):
        a=-90+36+i*72; f=lambda r,q:(cx+r*math.cos(math.radians(q)),cy+r*math.sin(math.radians(q))); win|=poly([f(11.2,q) for q in np.linspace(a-23,a+23,14)]+[f(5.2,a+13),f(5.2,a-13)])
    rim&=~win; sh=P('M53.5 2.5 C51.5 15 55 23.5 63 31 C67.5 28 70.5 23.5 71.5 16 C89 31 98 66 56 90.4 L56 80 L61 41 C49 31 47 17 53.5 2.5 Z')|P('M15.5 34 C17.5 44 21 49.5 27.5 51.5 L29 64 C18 58 14.5 47 15.5 34 Z')
    al=F|tyre|rim; return curves([(F&~sh)|tyre|rim,al],46.5)
def horse():
    HD=P('M41 3 C43.4 6.6 44.6 9.6 44.4 13 C48.4 15 51 18.4 53 22.8 C57 28 61.6 32.2 65.2 36.8 C67.2 39.6 67.4 42.6 66 45.4 C64.4 48.4 60.8 49 58 47.4 C56 49 53 48.8 51.4 46.2 C49 42.2 45.4 40.6 41 40.2 C38.6 41 36.4 40.8 34.4 39.6 C32.6 46.6 33.6 56 39.6 66 L11 66 C10 47 15.4 25.6 30.4 13 C33 9 37 5.6 41 3 Z')
    eye=P('M46.2 21 L52 24.6 L49 26.8 L45.2 24.4 Z'); nos=circ(62.4,42,1.6)
    MN=P('M36 5.6 C28 4.6 19 6.4 11 11.6 C16 11.4 20 12 23.4 13.6 C15 14.8 7 20 1.4 28.6 C7 26 12 25 16.6 25.6 C9.6 29.6 3.6 37.6 .4 48 C5 43.6 9 41.4 12 41 C7.4 48 4.6 57 4.6 66 L14.6 66 C14 46 20.6 27.6 35 15.6 C37.4 13 38.6 9 36 5.6 Z')
    base=P('M-10 -10 L110 -10 L110 61 C70 61 36 70 -10 61 Z') if 0 else ~P('M-10 63 C10 68.6 28 68.6 60 58 L60 110 L-10 110 Z'); HD&=base; MN&=base
    f0=HD&~MN&~eye&~nos; al=f0|MN; k=.98; f=lambda m,dx,dy: move(m,k=k,dx=dx,dy=dy,cx=0,cy=0); a,b,c=(1,27),(14.5,14),(28,1)
    A=f(al,*a); L=f(f0,*a); FA=f(HD|MN,*a); FB=f(HD|MN,*b); ga=grow(FA,2.4); B=tidy(f(al,*b)&~ga,120); C=tidy(f(al,*c)&~ga&~grow(FB,2.4),120)
    return curves([L,A,B,C],50)
def person(): # 달리는 사람 윤곽 (오른쪽을 보게)
    a=cv2.imread('runner.png',0); h,w=a.shape; k=90/max(h-12,w-12)*S; return cv2.warpAffine(a,np.float32([[-k,0,48*S+w/2*k],[0,k,48*S-h/2*k]]),(N,N),flags=cv2.INTER_CUBIC).astype(np.float32)/255
def runner():
    k=.80; m=person(); m=cv2.GaussianBlur(m,(0,0),.55*S)>.5; m=grow(m,.8); m=smooth(m,.35)
    far=poly([(65.2,39.5),(66.6,31),(73,33.5),(98,28),(98,46),(70,44)])|poly([(36,60),(49.5,57.5),(56,61.4),(55,68),(44,86),(-2,98),(-2,68),(33,66)]); f=lambda q,dx: move(q,dx=dx,dy=1,k=k); A=f(m,10.5); lit=f(m&~far,10.5); pit=poly([(44,64),(74,56),(74,90),(50,90)])
    g1=tidy(f(m,1)&~grow(A,2.0)&~pit,14); g2=tidy(f(m,-8.5)&~grow(A,2.0)&~grow(f(m,1),1.8)&~pit,14); return curves([lit,A,g1,g2],48.5)
def bike():
    c=lambda p,r: circ(p[0],p[1],r); R=12.4; wr=(21.6,66.2); wf=(75,66.2)
    body=P('M9.4 37.4 L25.4 37.4 C27 41 28.4 43 31 43.8 C34.4 44.8 37.6 45 40.4 44.6 C42.4 40 46.8 37 51.8 36.8 C55.8 36.7 59.4 38.4 62 40.2 L64.6 38.4 L63.2 34.6 L69.8 30.8 L76.6 37.8 L82.6 48.8 L80.6 51.2 L74 52.6 C67 55.6 63.6 60.4 63 74 L35.6 74 L31.6 67.6 C31.6 59.6 29 54.6 24.6 50.4 L18 45 Z')
    fork=poly([(66.6,47.5),(71.2,46.2),(77.4,65),(72.8,67.2)]); swing=poly([(40,57),(40,64.2),(22.6,69),(20.4,63.6)])
    ring=lambda p: c(p,R)&~c(p,7.8); g1=grow(fork,1.7); g2=grow(swing,1.7); b=body&~c(wr,R+2.3)&~c(wf,R+2.3)
    w=(ring(wf)&~g1)|(ring(wr)&~g2)|c(wr,3.6)|c(wf,3.6)|(fork&~body)|(swing&c(wr,R+2.3)); b2=b&~(g1&~fork&c(wf,R+5)&(YY>53))
    cut=stroke('M19 45.8 C33 52 45 52.4 54.4 49.4 C62 47 70 45.8 85 46',2.0); sc=P('M63.2 34.6 L69.8 30.8 L76.6 37.8 L79 42.2 L70.8 41.6 Z'); scut=stroke('M62.4 35.8 L70.6 42.6 L83 43.6',1.7)
    upper=P('M4 26 L92 26 L92 46 C70 45.8 62 47 54.4 49.4 C45 52.4 33 52 19 45.8 L4 43 Z'); blade=P('M42 55 C52 54.4 62 51 84 48.6 L74 52.6 C67 55.6 63.6 60.4 63 74 L55 74 C54.6 64.6 51 59 42 55 Z')
    al=(b2&~cut&~scut)|w; lit=(b2&(upper|blade)&~sc&~cut&~scut)|(w&~(swing&~c(wr,3.6)))
    B=circ(31.6,31,10.8); cap=poly([(35.8,18.4),(42.2,22),(39.8,26.2),(33.4,22.6)]); fuse=stroke('M40 20.8 C42 15.2 46.6 13.4 51.8 15.4',2.6); bm=B|cap; sh=B&~circ(28.7,27.9,10.9); al=(al&~grow(bm,2.2))|bm|fuse; lit=(lit&~grow(bm,2.2))|(bm&~sh)|fuse
    f=lambda m: move(m,rot=15,k=1.0,cx=48,cy=56); return curves([f(lit&al),f(al)],47.5)
if __name__=='__main__':
    D={k:globals()[k]() for k in ('sport','classic','horse','runner','sled','rc','bike','bit')}; f='../../js/ult/icon.js'; s=open(f).read(); a=s.index('export const ULT_ICON = {'); b=s.index('};',a)+2
    s=s[:a]+'export const ULT_ICON = {\n'+''.join(f"  {k}: [{', '.join(chr(39)+d+chr(39) for d in v)}],\n" for k,v in D.items())+'};'+s[b:]; open(f,'w').write(s); print({k:sum(map(len,v)) for k,v in D.items()})
