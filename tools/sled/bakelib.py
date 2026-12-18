#!/usr/bin/env python3
"""겨울 산장 모델 다듬기 (v0.142): 트리포 GLB → 삼각형을 줄이고, 펼친 면(UV)을 새로 만들고, 원래 그림을 새 면에 옮겨 그림 (트리포 UV는 잘게 쪼개져 있어 그냥 줄이면 창문·문이 찢어짐)
준비: pip install xatlas fast_simplification trimesh scipy pillow opencv-python-headless · 실행: python3 tools/winter-bake.py 푼폴더 나갈폴더 [이름…]  (푼폴더 = 압축을 푼 GLB)"""
import sys,io,json,struct,numpy as np,trimesh,xatlas,cv2,fast_simplification as fs
from scipy.spatial import cKDTree
from PIL import Image
def glb(path,parts,jpg):
    B=bytearray();V=[];A=[];M=[];N=[]
    def add(a,t,ct,target=None):
        while len(B)%4:B.append(0)
        V.append(dict(buffer=0,byteOffset=len(B),byteLength=a.nbytes,**({'target':target} if target else {})));B.extend(a.tobytes())
        d=dict(bufferView=len(V)-1,componentType=ct,count=len(a) if t!='SCALAR' else a.size,type=t)
        if t=='VEC3':d['min']=a.min(0).tolist();d['max']=a.max(0).tolist()
        A.append(d);return len(A)-1
    for nm,(v,n,uv,f) in parts:
        p=dict(attributes=dict(POSITION=add(v.astype(np.float32),'VEC3',5126,34962),NORMAL=add(n.astype(np.float32),'VEC3',5126,34962),TEXCOORD_0=add(uv.astype(np.float32),'VEC2',5126,34962)),indices=add(f.astype(np.uint32).ravel(),'SCALAR',5125,34963),material=0)
        M.append(dict(name=nm,primitives=[p]));N.append(dict(name=nm,mesh=len(M)-1))
    while len(B)%4:B.append(0)
    V.append(dict(buffer=0,byteOffset=len(B),byteLength=len(jpg)));B.extend(jpg)
    while len(B)%4:B.append(0)
    j=dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=list(range(len(N))))],nodes=N,meshes=M,accessors=A,bufferViews=V,buffers=[dict(byteLength=len(B))],
      materials=[dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=0.9))],textures=[dict(source=0,sampler=0)],samplers=[dict(magFilter=9729,minFilter=9987)],images=[dict(bufferView=len(V)-1,mimeType='image/png')])
    J=json.dumps(j).encode();J+=b' '*(-len(J)%4)
    open(path,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(J)+len(B))+struct.pack('<I4s',len(J),b'JSON')+J+struct.pack('<I4s',len(B),b'BIN\0')+bytes(B))
def crease(v,f,ang):  # 모서리 각도보다 덜 꺾인 이웃끼리만 법선을 섞음
    t=v[f];fn=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);ar=np.linalg.norm(fn,axis=1);u=fn/np.maximum(ar,1e-12)[:,None];c=np.cos(np.radians(ang))
    inc=[[] for _ in range(len(v))]
    for i,q in enumerate(f):
        for k in q:inc[k].append(i)
    out=np.zeros((len(f),3,3))
    for i,q in enumerate(f):
        for j,k in enumerate(q):
            L=inc[k];w=(u[L]@u[i])>c;s=(fn[L]*w[:,None]).sum(0);n=np.linalg.norm(s);out[i,j]=s/n if n>1e-12 else u[i]
    return out
def unwrap(v,f,ang,size):
    cn=crease(v,f,ang);key=np.concatenate([f.reshape(-1,1),np.round(cn.reshape(-1,3)*200)],1);_,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True)
    V=v[f.ravel()[ix]];N=cn.reshape(-1,3)[ix];F=inv.reshape(-1,3)
    a=xatlas.Atlas();a.add_mesh(V.astype(np.float32),F.astype(np.uint32),N.astype(np.float32));po=xatlas.PackOptions();po.resolution=size;po.padding=3;po.bilinear=True;po.texels_per_unit=0
    co=xatlas.ChartOptions();co.max_iterations=2;a.generate(co,po);vm,F2,uv=a[0];return V[vm],N[vm],uv,F2.astype(np.int64)
def raster(uv,f,v,n,S):  # 그림 칸마다 놓인 자리·법선
    P=np.zeros((S,S,3));Q=np.zeros((S,S,3));m=np.zeros((S,S),bool);p=uv*S-.5
    for t in f:
        a,b,c=p[t];x0,y0=np.floor(np.minimum(np.minimum(a,b),c)).astype(int)-1;x1,y1=np.ceil(np.maximum(np.maximum(a,b),c)).astype(int)+1
        x0=max(x0,0);y0=max(y0,0);x1=min(x1,S-1);y1=min(y1,S-1)
        if x1<x0 or y1<y0:continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
        if abs(d)<1e-12:continue
        l0=((b[1]-c[1])*(X-c[0])+(c[0]-b[0])*(Y-c[1]))/d;l1=((c[1]-a[1])*(X-c[0])+(a[0]-c[0])*(Y-c[1]))/d;l2=1-l0-l1;e=-.02 if abs(d)>8 else -.5
        k=(l0>=e)&(l1>=e)&(l2>=e)
        if not k.any():continue
        L=np.stack([l0[k],l1[k],l2[k]],1);yy=Y[k];xx=X[k];P[yy,xx]=L@v[t];Q[yy,xx]=L@n[t];m[yy,xx]=True
    return P,Q,m
