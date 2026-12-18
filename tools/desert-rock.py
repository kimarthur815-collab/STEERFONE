#!/usr/bin/env python3
"""사막 바위 모양 만들기 (v0.117): 길 위 바위 아치 · 미튼 뷰트(엄지 달린 바위산) · 바위 기둥 무리 — 부호 거리 함수 → 그물 → 줄이기
  색·무늬는 없음 (게임이 절벽과 같은 바위 무늬를 세계 좌표로 붙임, js/env/desertrock.js). 단위 m, 발밑 가운데 = 원점
준비: pip install numpy scipy scikit-image trimesh fast-simplification
실행: python3 tools/desert-rock.py 나갈폴더   → 폴더에 이름-hi.glb(가까이) · 이름-lo.glb(멀리)
     node tools/desert-pack.mjs 폴더 assets/desert arch mitten spires   → 하나로 묶고 압축
"""
import numpy as np, sys, json, os
OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
os.makedirs(OUT, exist_ok=True)
from skimage import measure
import fast_simplification as fs, trimesh
def grid(x0,x1,y0,y1,z0,z1,s):
    x=np.arange(x0,x1+s,s); y=np.arange(y0,y1+s,s); z=np.arange(z0,z1+s,s); return np.meshgrid(x,y,z,indexing='ij'),(x,y,z)
def vn(seed):
    r=np.random.default_rng(seed); T=r.random((32,32,32))
    def f(x,y,z):
        ix,iy,iz=np.floor(x).astype(int),np.floor(y).astype(int),np.floor(z).astype(int); fx,fy,fz=x-ix,y-iy,z-iz
        u,v,w=[t*t*t*(t*(t*6-15)+10) for t in (fx,fy,fz)]; g=lambda a,b,c:T[(ix+a)&31,(iy+b)&31,(iz+c)&31]
        L=lambda a,b,t:a+(b-a)*t
        return L(L(L(g(0,0,0),g(1,0,0),u),L(g(0,1,0),g(1,1,0),u),v),L(L(g(0,0,1),g(1,0,1),u),L(g(0,1,1),g(1,1,1),u),v),w)-0.5
    return f
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def smin(a,b,k): h=np.clip(0.5+0.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def ledge(z,seed,amp,z0=0.0,zs=60.0):
    """높이마다 단단한 층은 튀어나오고 무른 층은 들어감"""
    r=np.random.default_rng(seed); ks=[];v=[];p=z0-4
    while p<z0+zs:
        ks.append(p); v.append(r.uniform(-1,1)*(1 if r.random()<0.75 else 1.5)); p+=r.uniform(0.9,3.4)
    ks=np.array(ks);v=np.array(v);i=np.clip(np.searchsorted(ks,z,side='right')-1,0,len(ks)-2); t=np.clip((z-ks[i])/(ks[i+1]-ks[i]),0,1); t=ss(0.72,1,t)
    return amp*(v[i]*(1-t)+v[i+1]*t)
from scipy import ndimage as ndi
def normals(D,ax,v):
    B=ndi.gaussian_filter(D,1.1); g=np.gradient(B); c=np.stack([(v[:,i]-ax[i][0])/(ax[i][1]-ax[i][0]) for i in range(3)])
    n=np.stack([ndi.map_coordinates(q,c,order=1,mode='nearest') for q in g],1); return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6)
def glb(path,v,f,n):
    # 게임 좌표: X 그대로, Y 위 = Z, Z(남) = -Y
    import struct
    P=np.stack([v[:,0],v[:,2],-v[:,1]],1).astype('<f4'); Nn=np.stack([n[:,0],n[:,2],-n[:,1]],1).astype('<f4'); I=f.astype('<u2').ravel()
    b=P.tobytes()+Nn.tobytes()+I.tobytes(); b+=b'\0'*((4-len(b)%4)%4); lp=len(P)*12
    j={"asset":{"version":"2.0"},"scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}],"meshes":[{"primitives":[{"attributes":{"POSITION":0,"NORMAL":1},"indices":2}]}],"buffers":[{"byteLength":len(b)}],
     "bufferViews":[{"buffer":0,"byteOffset":0,"byteLength":lp,"target":34962},{"buffer":0,"byteOffset":lp,"byteLength":lp,"target":34962},{"buffer":0,"byteOffset":2*lp,"byteLength":len(I)*2,"target":34963}],
     "accessors":[{"bufferView":0,"componentType":5126,"count":len(P),"type":"VEC3","min":P.min(0).tolist(),"max":P.max(0).tolist()},{"bufferView":1,"componentType":5126,"count":len(P),"type":"VEC3"},{"bufferView":2,"componentType":5123,"count":len(I),"type":"SCALAR"}]}
    js=json.dumps(j).encode(); js+=b' '*((4-len(js)%4)%4)
    open(path,'wb').write(struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(b))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(b),0x004E4942)+b)
def mesh(D,ax,s,tris,name,keep_low=None):
    x,y,z=ax; V,F,_,_=measure.marching_cubes(D,0.0,spacing=(x[1]-x[0],y[1]-y[0],z[1]-z[0])); V+=np.array([x[0],y[0],z[0]])
    m=trimesh.Trimesh(V,F,process=True); cs=m.split(only_watertight=False); m=max(cs,key=lambda c:len(c.faces))
    out={}
    for tag,t in tris.items():
        v,f=fs.simplify(m.vertices.astype(np.float32),m.faces.astype(np.int32),target_count=t,agg=8,lossless=False); k=trimesh.Trimesh(v,f,process=True); v=np.asarray(k.vertices); f=np.asarray(k.faces); out[tag]=(v,f); glb(f'{OUT}/{name}-{tag}.glb',v,f,normals(D,ax,v))
    print(name,len(F),len(m.faces),{k:(len(v),len(f)) for k,(v,f) in out.items()}); return out
def arch():
    # 가로 X (길을 가로지름), 앞뒤 Y (길 방향, 두께), 위 Z. 길은 X = 0, 가드레일 ±6m — |X| < 12.5, Z < 15는 비움
    s=0.5; (X,Y,Z),ax=grid(-46,46,-12,12,-4,36,s); n1,n2,n3=vn(1),vn(2),vn(3)
    wx=X+n1(X/13,Y/13,Z/13)*5.0; wy=Y+n1(X/13+9,Y/13,Z/13)*3.2+n2(X/34+3,Z/60,Z*0)*9.0
    topz=27.5-0.0075*(wx-5)**2+n2(X/9,Y*0,Z*0+3)*3.2-4.5*ss(17,30,wx)-5*ss(20,34,-wx)
    half=26.5+5.0*ss(14,2,Z)+n2(Z/7,Y/9,X*0+7)*3
    thick=4.3+3.4*ss(13,0,Z)-0.9*ss(17,27,Z)+n2(X/8,Z/10,Y*0)*2.2
    q=smax(np.abs(wx-2)-half,smax(np.abs(wy)-thick,Z-topz,2.2),2.6)
    # 구멍: 위가 둥근 문 (앞뒤로 조금 벌어짐)
    a=14.6+0.10*np.abs(Y)+n2(Z/8,Y/8,X*0+2)*1.6*ss(2,8,Z); ch=17.6+n2(X/7,Y/9,Z*0)*1.8
    hx=np.abs(X-0.4+n2(Z/9,Z*0,Z*0+1)*2.0)/a; hz=np.maximum(Z,0)/ch
    hole=(np.power(hx**2.5+hz**2.5+1e-9,1/2.5)-1)*13.5
    d=smax(q,-hole,1.3)
    # 층마다 들쭉날쭉 + 세로로 갈라진 면 + 거친 결
    d-=ledge(Z+n3(X/18,Y/18,Z/18)*1.6,5,0.55,0,40)
    d+=np.abs(n3(X/4.2,Y/4.2,Z/13))*2.0-0.45+n1(X/2.3,Y/2.3,Z/2.3)*0.55+n1(X/5.5+3,Y/5.5,Z/5.5)*1.3
    # 발치: 무너진 돌 비탈 (길 쪽은 좁게)
    for cx,r,h in((-25,15,6.5),(27,17,7.5),(-37,11,3.6),(39,10,3.5)):
        rr=np.hypot(X-cx,(Y-0.8*np.sign(cx))*0.95); cone=(Z-(h-(h/r)*rr)+n1(X/3.1,Y/3.1,Z/3.1)*1.5+n2(X/7,Y/7,Z/7)*1.6)*0.85
        cone=np.maximum(cone,(13.0-np.abs(X))*1.0); d=smin(d,cone,1.1)
    d=np.maximum(d,-3.2-Z); d=np.maximum(d,(12.4-np.abs(X))-np.maximum(0,Z-12.0)*3.0)
    return mesh(d,ax,s,{'hi':5200,'lo':1500},'arch')
def mitten():
    # 미튼 뷰트: 넓은 몸통 + 옆에 따로 선 엄지, 아래는 넓은 돌 비탈 (키 100 → 게임에서 크기 맞춤)
    s=1.0; (X,Y,Z),ax=grid(-74,74,-58,58,-4,104,s); n1,n2,n3=vn(11),vn(12),vn(13)
    wx=X+n1(X/26,Y/26,Z/40)*12; wy=Y+n1(X/26+5,Y/26,Z/40)*10
    def block(cx,cy,ax_,ay,top,pw=3.2,tp=0.06):
        k=1+tp*(top-Z)/30; q=(np.power((np.abs(wx-cx)/(ax_*k))**pw+(np.abs(wy-cy)/(ay*k))**pw+1e-9,1/pw)-1)*min(ax_,ay); return smax(q,Z-top-n2(X/13,Y/13,Z*0)*5,2.0)
    d=block(-7,0,25,15,96,3.4); d=smin(d,block(-19,2,13,14,101,3.0),1.5); d=smin(d,block(33,-1,6.4,7.0,86,2.5,0.16),1.2)
    d+=np.abs(n3(X/8.5,Y/8.5,Z/60))*7.5-1.9; d-=ledge(Z+n3(X/40,Y/40,Z/40)*3,15,0.9,30,74)*ss(30,44,Z)
    d+=n1(X/4.5,Y/4.5,Z/6)*1.3
    rr=np.hypot(X/1.32,Y); prof=44*np.clip(1-rr/56,0,1)**1.18+4*ss(40,32,rr)
    base=(Z-prof+n2(X/8,Y/8,Z/8)*5+n1(X/3.5,Y/3.5,Z/3.5)*2.0-ledge(Z,17,1.4,0,44)*0.8)*0.72
    d=smin(d,base,3.0); d=np.maximum(d,-3.0-Z)
    return mesh(d,ax,s,{'hi':4200,'lo':1200},'mitten')
def spires():
    s=0.55; (X,Y,Z),ax=grid(-22,22,-14,14,-3,42,s); n1,n2,n3=vn(21),vn(22),vn(23); d=np.full(X.shape,99.0)
    for cx,cy,r,top,lean in((-9,0.5,4.6,33,0.04),(-2.2,-1,3.6,39,-0.03),(4.6,0.8,4.2,28,0.05),(11.2,-0.6,3.0,20,-0.06),(-15,1.5,2.6,15,0.05)):
        px=X-cx-lean*Z+n1(X/7,Y/7+cx,Z/9)*2.2; py=Y-cy+n1(X/7+3,Y/7,Z/9)*1.8; rad=r*(1.16-0.42*(Z/top))+0.9*ss(top*0.80,top*0.9,Z)-1.1*np.exp(-((Z-top*0.76)/1.5)**2)
        d=smin(d,smax(np.hypot(px,py*1.15)-rad,Z-top,1.2),1.0)
    d-=ledge(Z+n3(X/14,Y/14,Z/14)*1.2,25,0.42,0,42); d+=np.abs(n3(X/3.2,Y/3.2,Z/12))*1.5-0.35+n1(X/1.9,Y/1.9,Z/1.9)*0.4
    rr=np.hypot(X/1.55,Y); base=(Z-(7.5*np.clip(1-rr/13.5,0,1)**1.1)+n2(X/4,Y/4,Z/4)*2.2+n1(X/1.7,Y/1.7,Z/1.7)*0.7)*0.75
    d=smin(d,base,1.2); d=np.maximum(d,-2.6-Z)
    return mesh(d,ax,s,{'hi':3400,'lo':1000},'spires')
if __name__=='__main__': arch(); mitten(); spires()
