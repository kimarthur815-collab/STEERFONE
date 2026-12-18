#!/usr/bin/env python3
"""사막 협곡 무늬 그림 만들기 (v0.117): assets/desert/rock.jpg(절벽 바위 24m 한 장) · ground.jpg(땅 10m 한 장) — 이어 붙여도 티 안 남
  rock: R 밝기(절반 = 1배) · G 가로 기울기 · B 세로 기울기 / ground: R 모래 물결 · G 자갈 · B 갈라진 마른 흙 (쓰는 곳 js/env/deserttex.js)
준비: pip install numpy scipy opencv-python-headless pillow
실행: python3 tools/desert-tex.py [나갈 폴더 = assets/desert]
"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
OUT = sys.argv[1] if len(sys.argv) > 1 else 'assets/desert'
N=1024
def fnoise(beta,seed,ax=1.0,ay=1.0,lo=0,hi=1e9,n=N):
    """주기적인 잡음 (평균 0, 표준편차 1). ax, ay: 가로·세로로 늘임(클수록 그쪽으로 길게)"""
    r=np.random.default_rng(seed)
    f=np.fft.fft2(r.standard_normal((n,n)))
    ky=np.fft.fftfreq(n)[:,None]*n; kx=np.fft.fftfreq(n)[None,:]*n
    k=np.sqrt((kx*ax)**2+(ky*ay)**2); k[0,0]=1
    amp=k**(-beta/2); amp[(k<lo)|(k>hi)]=0; amp[0,0]=0
    o=np.real(np.fft.ifft2(f*amp)); return (o-o.mean())/(o.std()+1e-9)
def blur(a,s): return ndi.gaussian_filter(a,s,mode='wrap')
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)

def ground():
    M=10.0; px=M/N; yy,xx=np.mgrid[0:N,0:N]; u=xx*px; v=yy*px
    def stones(n,rmin,rmax,seed,flat=0.6,power=2.2):
        r=np.random.default_rng(seed); h=np.zeros((N,N)); al=np.ones((N,N))
        rad=rmin+(rmax-rmin)*r.random(n)**power; rad=np.sort(rad)  # 작은 것부터 (큰 돌이 위)
        for R in rad:
            cx,cy=r.random(2)*M; e=r.uniform(0.6,1.0); an=r.uniform(0,np.pi); to=r.uniform(0.7,1.3); kk=int(R/px*1.5)+2
            ix=int(cx/px); iy=int(cy/px); g=np.arange(-kk,kk+1)
            X=(g[None,:]+ix)*px-cx; Y=(g[:,None]+iy)*px-cy
            a=X*np.cos(an)+Y*np.sin(an); b=(-X*np.sin(an)+Y*np.cos(an))/e
            q=(np.abs(a/R)**2.6+np.abs(b/R)**2.6); z=np.where(q<1,np.sqrt(np.clip(1-q,0,1))*R*flat,0)
            I=(g+iy)%N; J=(g+ix)%N; sub=h[np.ix_(I,J)]; m=z>sub*0.6
            sub2=np.where(m&(z>0),np.maximum(z,sub),sub); h[np.ix_(I,J)]=sub2
            s3=al[np.ix_(I,J)]; al[np.ix_(I,J)]=np.where(m&(z>0),to,s3)
        return h,al
    out=[]
    # R: 모래 — 바람 물결 + 알갱이 + 드문 잔돌
    ph=(u*0+v)*2*np.pi/0.1*0  # (자리 맞춤)
    wv=fnoise(3.4,71,hi=24)*0.9; k1=2*np.pi/M
    rip=np.sin(k1*(26*v+7*u)+wv*2.6); rip=np.where(rip>0,rip**0.8,rip*0.75)
    amp=ss(-0.9,0.8,fnoise(3.2,72,hi=12))
    h1,a1=stones(520,0.012,0.07,73,flat=0.7,power=3)
    sand=0.5+0.11*rip*amp+0.04*fnoise(1.6,74,lo=60,hi=300)+0.05*fnoise(2.6,75,lo=3)
    sand=np.where(h1>0.004,0.46+(a1-1)*0.5+h1*3.2,sand-0.12*np.clip(blur(h1,4)*18,0,1))
    out.append(np.clip(sand,0,1))
    # G: 자갈 — 큰 돌·잔돌이 빽빽
    h2,a2=stones(21000,0.010,0.085,81,flat=0.66,power=3.4)
    ao=np.clip(1-(blur(h2,3)-h2)*22,0.25,1)
    gr=(0.34+(a2-1)*0.42+h2*4.0)*ao+0.02*fnoise(1.6,82,lo=60,hi=300)+0.12
    out.append(np.clip(gr,0,1))
    # B: 갈라진 마른 흙
    r=np.random.default_rng(91); P=r.random((620,2))*M
    Q=np.concatenate([P+[dx*M,dy*M] for dx in(-1,0,1) for dy in(-1,0,1)])
    wu=u+fnoise(2.4,92,hi=160)*0.018; wv2=v+fnoise(2.4,93,hi=160)*0.018
    d,i=cKDTree(Q).query(np.stack([wu.ravel(),wv2.ravel()],1),k=2)
    e=(d[:,1]-d[:,0]).reshape(N,N); id0=(i[:,0]%620).reshape(N,N)
    tn=r.uniform(-0.07,0.07,620)[id0]
    mud=0.6+tn+0.035*fnoise(2.0,94,lo=8)+0.05*ss(0.0,0.07,e)*(1-ss(0.07,0.2,e))
    mud=mud*(0.22+0.78*ss(0.008,0.035,e))
    out.append(np.clip(mud,0,1))
    return out

# ---------- 절벽 바위: 두꺼운 층 = 각진 바위 면(세로로 긴 조각), 얇은 층 = 겹겹이 판, 세로로 갈라진 금, 흘러내린 검은 줄 ----------
rng=np.random.default_rng(77)
M=24.0; px=M/N
yy,xx=np.mgrid[0:N,0:N]; U=xx*px; V=(N-1-yy)*px

def facets(cu,cv,seed,tilt,off,uw,vw):
    """세로로 긴 보로노이 조각마다 기울어진 평면: 높이, 가장자리까지 거리, 조각 번호"""
    r=np.random.default_rng(seed); nu=int(round(M/cu)); nv=int(round(M/cv))
    gu,gv=np.meshgrid(np.arange(nu),np.arange(nv)); sh=(gv%2)*0.5
    pu=(gu+sh+r.uniform(-.48,.48,gu.shape))*cu%M; pv=(gv+r.uniform(-.48,.48,gu.shape))*cv%M
    P=np.stack([pu.ravel(),pv.ravel()*(cu/cv)],1); n=len(P); Mv=M*cu/cv
    Q=np.concatenate([P+[a*M,b*Mv] for a in(-1,0,1) for b in(-1,0,1)])
    d,i=cKDTree(Q).query(np.stack([uw.ravel(),(vw*(cu/cv)).ravel()],1),k=2)
    q=Q[i[:,0]]; id0=i[:,0]%n; du=(uw.ravel()-q[:,0]); dv=(vw.ravel()*(cu/cv)-q[:,1])*(cv/cu)
    h=r.normal(0,off,n)[id0]+r.normal(0,tilt,n)[id0]*du+r.normal(0,tilt*0.55,n)[id0]*dv
    return h.reshape(N,N),(d[:,1]-d[:,0]).reshape(N,N),id0.reshape(N,N),r.uniform(0,1,n)[id0].reshape(N,N)

uw=U+fnoise(2.8,101,hi=200)*0.10; vw=V+fnoise(2.8,102,hi=200)*0.10
# 큰 띠: (두께, 두꺼운 층인가, 앞으로 나온 정도, 밝기)
BANDS=[(5.2,1,1.15,1.08),(1.7,0,0.35,0.78),(2.7,1,0.85,1.0),(2.9,0,0.2,0.88),(1.4,1,0.62,1.14),(1.2,0,0.15,0.76),(4.6,1,1.05,0.96),(2.2,0,0.25,0.84),(1.3,1,0.55,1.1),(0.8,0,0.1,0.8)]
tot=sum(b[0] for b in BANDS); ed=np.concatenate([[0],np.cumsum([b[0]*M/tot for b in BANDS])])
big,ebig,ib,rb=facets(2.6,6.0,5,0.16,0.17,uw,vw)
med,emed,im,rm=facets(1.05,1.9,6,0.20,0.085,uw,vw)
sml,esml,is_,rs=facets(0.42,0.5,7,0.22,0.03,uw,vw)
# 띠 경계: 조각마다 들쭉날쭉
vb=(V+fnoise(3.0,103,ax=0.8,ay=3,hi=60)*0.28+(rb-0.5)*0.42+(rm-0.5)*0.20)%M
idx=np.clip(np.searchsorted(ed,vb,side='right')-1,0,len(BANDS)-1)
thick=np.array([b[1] for b in BANDS])[idx].astype(float); prot=np.array([b[2] for b in BANDS])[idx]; br=np.array([b[3] for b in BANDS])[idx]
t=(vb-ed[idx])/(ed[idx+1]-ed[idx]); dist=np.minimum(t,1-t)*(ed[idx+1]-ed[idx])
soft=lambda a,s:blur(a,s)
Hthick=prot+big+med*0.75+sml*0.5
# 두꺼운 층의 세로 틈 (조각 경계 중 일부만 깊게)
open_=ss(0.35,0.75,fnoise(2.5,104,ay=0.3,hi=50)*0.35+0.5)
Hthick-=0.34*np.exp(-(ebig/0.10)**2)*open_+0.10*np.exp(-(emed/0.05)**2)*(1-0.6*open_)
Hthick-=0.10*np.exp(-(dist/0.35)**2)  # 모서리가 닳음
# 얇은 층: 판이 겹겹 (1차원 잡음을 날카롭게), 조각마다 조금씩 어긋남
r=np.random.default_rng(9); k=1500; base=np.zeros(k); p=0
while p<k:
    w=int(r.uniform(4,26)); base[p:p+w]=r.uniform(0,1); p+=w
fine=np.interp(((V+fnoise(3,105,ay=3,hi=80)*0.10+(rm-0.5)*0.16+(rs-0.5)*0.05)%M)/M*k,np.arange(k),base)
Hthin=prot+(fine-0.5)*0.42+med*0.5+sml*0.7+big*0.5
H=np.where(thick>0,Hthick,Hthin)
# 큰 금: 여러 띠를 가로지름
for j in range(7):
    x0=r.uniform(0,M); y0=r.uniform(0,M); L=r.uniform(4,9)
    c=ndi.gaussian_filter1d(r.standard_normal(N),3,mode='wrap').cumsum()*0.06; c-=np.linspace(0,c[-1],N); c+=0.25*np.sign(np.sin(np.linspace(0,2*np.pi*r.integers(3,7),N)+r.uniform(0,6))); path=x0+np.interp(V,np.linspace(0,M,N),c)
    dx=np.abs((U-path+M/2)%M-M/2); dv=(V-y0)%M; w=ss(0,2,dv)*(1-ss(L-2,L,dv))*(0.6+0.4*ss(-.5,.5,fnoise(2.5,120+j,hi=60)))
    H-=w*(0.5*np.exp(-(dx/0.12)**2)+0.2*np.exp(-(dx/0.5)**2))
# 떨어져 나간 자리 (둥글고 얕은 홈)
sp=fnoise(3.4,106,lo=2,hi=40,ay=0.7); H-=0.22*ss(0.8,1.7,sp)*(0.4+0.6*thick)
H=soft(H,1.1)
H+=fnoise(2.4,107,ax=0.6,ay=1.2,lo=6)*0.035+fnoise(1.9,108,lo=50,hi=260)*0.007
gy,gx=np.gradient(np.pad(H,2,mode='wrap')); gx=gx[2:-2,2:-2]/px; gy=-gy[2:-2,2:-2]/px
s=0.62; nx=-gx*s; ny=-gy*s; l=np.sqrt(nx*nx+ny*ny+1); nx/=l; ny/=l
ao=np.ones((N,N))
for rr,kk in ((4,0.7),(12,0.75),(34,0.55)): ao*=np.clip(1-kk*np.clip(blur(H,rr)-H,0,1)*1.7,0.22,1)
up=np.zeros((N,N))
for kk in range(1,44,2): up=np.maximum(up,(np.roll(H,kk,axis=0)-H)-kk*px*0.5)
ao*=1-0.5*ss(0.03,0.5,up)
str_=ss(0.3,1.6,fnoise(2.2,109,ax=1.0,ay=0.05,lo=2))*ss(-0.2,1.1,fnoise(3,110,hi=20))*(0.35+0.65*thick)
tone=1+0.10*fnoise(2.4,111,ax=0.3,ay=1.6,lo=3)+0.04*fnoise(1.9,112,lo=40,hi=260)+0.14*(rb-0.5)+0.16*(rm-0.5)*thick+(fine-0.5)*0.42*(1-thick)
A=br*tone*(1-0.48*str_)*(0.32+0.68*ao)*(1+0.14*np.clip(H-blur(H,14),-0.4,0.6))
A=np.clip(A/A.mean(),0.05,1.98)
enc=lambda x:np.clip(x*255+0.5,0,255).astype(np.uint8)
save=lambda n,ch,q:Image.fromarray(np.dstack([enc(c) for c in ch])).save(f'{OUT}/{n}.jpg',quality=q,subsampling=0,optimize=True,progressive=True)
save('rock',(A*0.5,nx*0.5+0.5,ny*0.5+0.5),72)
save('ground',ground(),64)
print('rock.jpg · ground.jpg ->',OUT)
