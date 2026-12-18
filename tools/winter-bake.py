#!/usr/bin/env python3
"""겨울 산장 모델 다듬기 (v0.142): 트리포 GLB → 삼각형을 줄이고, 펼친 면(UV)을 새로 만들고, 원래 그림을 새 면에 옮겨 그림 (트리포 UV는 잘게 쪼개져 있어 그냥 줄이면 창문·문이 찢어짐)
준비: pip install xatlas fast_simplification trimesh scipy pillow opencv-python-headless · 실행: python3 tools/winter-bake.py 푼폴더 나갈폴더 [이름…]  (푼폴더 = 압축을 푼 GLB)"""
import sys,io,json,struct,numpy as np,trimesh,xatlas,cv2,fast_simplification as fs
from scipy.spatial import cKDTree
from PIL import Image
IN,OUT,*only=sys.argv[1:]
# 이름: 삼각형 수(가까운 → 먼), 그림 크기, 모서리로 볼 각도
JOBS=dict(snowman=((3000,700),512,55),chalet=((6000,1200),1024,38),cabin=((5200,1000),1024,38),church=((5000,900),1024,38),bigtree=((24000,5000),1024,60),
  fir=((4200,1400),512,70),sleigh=((6000,),1024,50),reindeer=((2400,),512,60),gifts=((1800,500),512,38),hut=((3200,700),512,38))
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
for name,(tr,S,ang) in JOBS.items():
    if only and name not in only:continue
    g=trimesh.load(f'{IN}/{name}.glb',process=False).to_geometry();v=np.asarray(g.vertices);f=np.asarray(g.faces);uv=np.asarray(g.visual.uv);img=np.asarray(g.visual.material.baseColorTexture.convert('RGB')).astype(np.float32)
    H,W=img.shape[:2];fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);ar=np.linalg.norm(fn,axis=1)/2;fu=fn/np.maximum(2*ar,1e-14)[:,None]
    rng=np.random.default_rng(1);M=2600000;k=rng.choice(len(f),M,p=ar/ar.sum());r=rng.random((M,2));r=np.where(r.sum(1,keepdims=True)>1,1-r,r);w=np.stack([1-r.sum(1),r[:,0],r[:,1]],1)
    sp=(v[f[k]]*w[...,None]).sum(1);su=(uv[f[k]]*w[...,None]).sum(1);sn=fu[k]
    col=cv2.remap(img,(su[:,0]*W-.5).astype(np.float32).reshape(1,-1)[:, :][:, :1] if False else (su[:,0]*W-.5).astype(np.float32).reshape(-1,1000),((1-su[:,1])*H-.5).astype(np.float32).reshape(-1,1000),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP).reshape(-1,3)
    NW=.012;tree=cKDTree(np.concatenate([sp,sn*NW],1))
    m=trimesh.Trimesh(v,f,process=False);q=trimesh.Trimesh(v,f,process=True);q.merge_vertices(merge_tex=True,merge_norm=True);bv=np.asarray(q.vertices);bf=np.asarray(q.faces);parts=[];atl=None
    for i,t in enumerate(tr):
        vv,ff=fs.simplify(bv.astype(np.float32),bf.astype(np.int32),target_count=t,agg=4);z=trimesh.Trimesh(vv,ff,process=True);z.update_faces(z.nondegenerate_faces());vv=np.asarray(z.vertices);ff=np.asarray(z.faces)
        V,N,U,F=unwrap(vv,ff,ang,S);parts.append([('hi','lo')[i],[V,N,U,F]])
    # 가까운 모양은 그림 왼쪽 전부, 먼 모양은 그림 아래쪽 줄에 따로: 세로로 [1, .25] 나눔
    tot=S if len(parts)==1 else S;img2=np.zeros((tot,S,3),np.float32);mask=np.zeros((tot,S),bool)
    for i,(nm,p) in enumerate(parts):
        if len(parts)==2:
            U=p[2].copy()
            if i==0:U=U*np.array([1,.75])
            else:U=U*np.array([1,.25])+np.array([0,.75])
            p[2]=U
    for i,(nm,p) in enumerate(parts):
        P,Q,mk=raster(p[2],p[3],p[0],p[1],S);P=P[mk];Q=Q[mk];Q/=np.maximum(np.linalg.norm(Q,axis=1),1e-9)[:,None];d,ix=tree.query(np.concatenate([P,Q*NW],1),k=4,workers=2);ww=1/(d+1e-4);ww/=ww.sum(1,keepdims=True)
        img2[mk]=(col[ix]*ww[...,None]).sum(1);mask|=mk
    # 빈 칸은 가까운 색으로 (이음매 안 보이게)
    from scipy.ndimage import distance_transform_edt
    _,(iy,ix)=distance_transform_edt(~mask,return_indices=True);img2=img2[iy,ix]
    b=io.BytesIO();Image.fromarray(np.clip(img2,0,255).astype(np.uint8)).save(b,'PNG');glb(f'{OUT}/{name}.glb',[(n,tuple(p)) for n,p in parts],b.getvalue())
    print(name,len(f),'->',[(n,len(p[3]),len(p[0])) for n,p in parts],'fill',round(float(mask.mean()),2),flush=True)
