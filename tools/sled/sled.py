#!/usr/bin/env python3
"""루돌프 썰매 (v0.142): 사용자 트리포 모델(삼각형 500만) → 게임용 assets/sled/sled.glb
 길이 6m, 삼각형을 줄이고 면을 새로 펴서 그림을 옮겨 그림, 뼈 18개를 심음 (자리는 RIG — js/sled/sled.js와 같음), 썰매의 빨간 칠은 알파에 적어 자리 색으로 물들게
 준비: pip install xatlas fast_simplification trimesh scipy pillow opencv-python-headless · 실행: python3 tools/sled/sled.py 줄인.glb assets/sled/sled.glb"""
import sys,io,json,struct,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np,trimesh,cv2,fast_simplification as fs
from bakelib import unwrap,raster
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
from PIL import Image
IN,OUT=sys.argv[1:3];S=1024
# 뼈: 이름 → [x, y, z] (게임 좌표: 오른쪽 x · 위 y · 뒤 z, m), 부모
RIG=dict(sled=(0,0,1.4),hips=(.12,1.0,-1.2),chest=(.1,1.05,-1.75),neck=(.05,1.2,-2.12),head=(0,1.52,-2.45),tail=(.2,1.1,-1.0),
 a0=(.12,.98,-1.12),a1=(.12,.72,-.62),a2=(.12,.40,-.36),b0=(.28,.86,-1.28),b1=(.28,.50,-.97),b2=(.28,.17,-.67),
 r0=(.12,.88,-2.1),r1=(.13,.60,-2.62),r2=(.1,.31,-2.78),l0=(-.16,.82,-2.1),l1=(-.2,.47,-2.5),l2=(-.22,.19,-2.75))
END=dict(a2=(.12,.25,-.22),b2=(.28,.03,-.53),r2=(.1,.2,-2.84),l2=(-.22,.07,-2.9));N=list(RIG)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def seg(P,a,b):
    a=np.array(a);b=np.array(b);d=b-a;t=np.clip(((P-a)@d)/(d@d),0,1);return np.linalg.norm(P-a-t[:,None]*d,axis=1),t
def weights(P):
    x,y,z=P.T;W=np.zeros((len(P),len(N)));I={n:i for i,n in enumerate(N)}
    ropeK=ss(-.95,.3,z);rein=ss(-1.0,1.35,z)*(y>1.0)*(abs(x)<.6)
    sled=(z>.33)|((z>.22)&(y<.6));isrein=(y>.985+(z+1)*.065)&(z>-.95)&(z<1.45)&(y<1.2)
    body=np.zeros((len(P),len(N)))
    body[:,I['hips']]=ss(-1.85,-1.25,z);c=1-body[:,I['hips']];nk=ss(-1.98,-2.32,z-.25*(y-1.2))*ss(.85,1.15,y);hd=ss(-2.3,-2.58,z-.55*(y-1.5))*ss(1.15,1.4,y);hd=np.maximum(hd,ss(1.62,1.78,y)*(z<-1.7))
    body[:,I['head']]=hd;body[:,I['neck']]=nk*(1-hd);body[:,I['chest']]=c*(1-np.maximum(nk,hd));body[:,I['hips']]*=(1-np.maximum(nk,hd))
    tl=ss(-1.02,-.9,z)*ss(1.08,1.18,y)*(z<-.75)*(x>.05)*(x<.36);body*=(1-tl)[:,None];body[:,I['tail']]+=tl
    legs=np.zeros((len(P),len(N)));amt=np.zeros(len(P))
    dl={L:np.min([seg(P,p,q)[0] for p,q in zip([RIG[L+'0'],RIG[L+'1'],RIG[L+'2']],[RIG[L+'1'],RIG[L+'2'],END[L+'2']])],0) for L in 'ab'}
    for L,side in (('a',dl['a']<=dl['b']),('b',dl['a']>dl['b']),('r',x>-.04),('l',x<-.04)):  # 뒷다리 둘은 가까운 쪽, 앞다리는 좌우로
        hind=L in 'ab';j=[RIG[L+'0'],RIG[L+'1'],RIG[L+'2'],END[L+'2']]
        dd=np.stack([seg(P,j[k],j[k+1])[0] for k in range(3)],1);tt=[seg(P,j[k],j[k+1])[1] for k in range(3)]
        near=dd.min(1);reg=(z>-1.75)&(z<-.1) if hind else (z<-1.8)
        lim=np.array([.24,.2,.3])[dd.argmin(1)];k=side*reg*(near<lim)*(y<(1.0 if hind else .92))
        if hind:k=k*(~((y>.9+(z+.9)*-.19)&(z>-.93))) # 끈 빼고
        root=ss(0,.45,tt[0]);down=np.where(dd.argmin(1)>0,1,root)  # 엉덩이·어깨 쪽은 몸통과 섞음
        # 마디 사이 부드럽게
        s=np.where(dd.argmin(1)==0,tt[0],np.where(dd.argmin(1)==1,1+tt[1],2+tt[2]))
        w0=1-ss(.8,1.2,s);w2=ss(1.85,2.15,s);w1=1-w0-w2;kk=k*down
        better=kk>amt
        for n,w in zip(('0','1','2'),(w0,w1,w2)):legs[better,I[L+n]]=w[better]
        o=[I[q+m] for q in 'abrl' if q!=L for m in '012'];legs[np.ix_(better,o)]=0;amt=np.maximum(amt,kk)
    W=body*(1-amt)[:,None]+legs*amt[:,None]
    rope=(z>-.93)&(z<=.33)&(~sled)&(amt<.5)&(tl<.1)&(y>.55);W[rope]=0;W[rope,I['hips']]=1-ropeK[rope];W[rope,I['sled']]=ropeK[rope]
    W[sled]=0;W[sled,0]=1;W[isrein]=0;r=ss(-1.0,1.35,z);W[isrein,I['hips']]=1-r[isrein];W[isrein,0]=r[isrein]
    ix=np.argsort(-W,axis=1)[:,:4];w=np.take_along_axis(W,ix,1);w/=np.maximum(w.sum(1,keepdims=True),1e-9);return ix.astype(np.uint16),w.astype(np.float32)
if __name__=='__main__':
    g=trimesh.load(IN,process=False).to_geometry();v0=np.asarray(g.vertices)*6;f=np.asarray(g.faces);uv=np.asarray(g.visual.uv);img=np.asarray(g.visual.material.baseColorTexture.convert('RGB')).astype(np.float32)
    v=np.stack([-v0[:,2],v0[:,1],v0[:,0]],1)
    # 뭉개진 줄 떼기 (사용자 "썰매 줄 부분이 이상하니까 다듬어줘"): 썰매 끄는 줄 둘 + 비스듬히 하나만 있던 고삐 → 새 줄은 js/sled/sled.js ROPES가 움직이며 그림
    x,y,z=v.T;t=np.clip((z+.86)/(1.36+.86),0,1);rein=(z>-.80)&(z<1.335)&(abs(x-(-.235+.355*t))<.075)&(y>1.04+.145*t-.05)&(y<1.04+.145*t+.07)
    cut=rein|((z>-.765)&(z<.165)&(y>.6)&(y<1.0)&((x<-.265)|(x>.345)));f=f[~cut[f].any(1)]
    H,W0=img.shape[:2];fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);ar=np.linalg.norm(fn,axis=1);fu=fn/np.maximum(ar,1e-14)[:,None]
    rng=np.random.default_rng(1);M=3000000;k=rng.choice(len(f),M,p=ar/ar.sum());r=rng.random((M,2));r=np.where(r.sum(1,keepdims=True)>1,1-r,r);w=np.stack([1-r.sum(1),r],1) if False else np.concatenate([1-r.sum(1,keepdims=True),r],1)
    sp=(v[f[k]]*w[...,None]).sum(1);su=(uv[f[k]]*w[...,None]).sum(1);sn=fu[k];col=cv2.remap(img,(su[:,0]*W0-.5).astype(np.float32).reshape(-1,1000),((1-su[:,1])*H-.5).astype(np.float32).reshape(-1,1000),cv2.INTER_LINEAR).reshape(-1,3)
    NW=.05;tree=cKDTree(np.concatenate([sp,sn*NW],1));q=trimesh.Trimesh(v,f,process=True);q.merge_vertices(merge_tex=True,merge_norm=True);bv=np.asarray(q.vertices);bf=np.asarray(q.faces);parts=[]
    for i,(t,ag) in enumerate(((11000,6),(2400,9))):
        vv,ff=fs.simplify(bv.astype(np.float32),bf.astype(np.int32),target_count=t,agg=ag);z=trimesh.Trimesh(vv,ff,process=True);z.update_faces(z.nondegenerate_faces());V,Nn,U,F=unwrap(np.asarray(z.vertices),np.asarray(z.faces),60,S);U=U*np.array([1,.78]) if i==0 else U*np.array([1,.22])+np.array([0,.78]);parts.append((('hi','lo')[i],V,Nn,U,F))
    im=np.zeros((S,S,3),np.float32);mask=np.zeros((S,S),bool);al=np.zeros((S,S),np.float32)
    for nm,V,Nn,U,F in parts:
        P,Q,mk=raster(U,F,V,Nn,S);P=P[mk];Q=Q[mk];Q/=np.maximum(np.linalg.norm(Q,axis=1),1e-9)[:,None];d,ix=tree.query(np.concatenate([P,Q*NW],1),k=4,workers=2);ww=1/(d+1e-4);ww/=ww.sum(1,keepdims=True);c=(col[ix]*ww[...,None]).sum(1);im[mk]=c
        red=np.clip((c[:,0]-np.maximum(c[:,1],c[:,2])*1.7-18)/50,0,1)*(P[:,2]>.34);al[mk]=red;mask|=mk
    _,(iy,ix)=distance_transform_edt(~mask,return_indices=True);im=im[iy,ix];al=al[iy,ix]
    # 빨간 칠 → 밝기만 남기고(회색) 알파에 '칠' 정도 (.16 ~ 1: 0이면 그림 압축이 색을 버림)
    L=np.clip(im[...,0]/205,0,1.15)[...,None]*200;im=im*(1-al[...,None])+L*al[...,None];rgba=np.dstack([np.clip(im,0,255),(.16+.84*al)*255]).astype(np.uint8)
    b=io.BytesIO();Image.fromarray(rgba,'RGBA').save(b,'WEBP',quality=88,exact=True,alpha_quality=90);jpg=b.getvalue()
    B=bytearray();VW=[];A=[];MS=[];ND=[]
    def add(a,t,ct,tg=None,nz=False):
        while len(B)%4:B.append(0)
        VW.append(dict(buffer=0,byteOffset=len(B),byteLength=a.nbytes,**({'target':tg} if tg else {})));B.extend(a.tobytes());d=dict(bufferView=len(VW)-1,componentType=ct,count=a.size if t=='SCALAR' else len(a),type=t)
        if t=='VEC3':d.update(min=a.min(0).tolist(),max=a.max(0).tolist())
        if nz:d['normalized']=True
        A.append(d);return len(A)-1
    for nm,V,Nn,U,F in parts:
        j,w=weights(V);w=np.round(w*255).astype(np.int32);w[:,0]+=255-w.sum(1);at=dict(POSITION=add(V.astype(np.float32),'VEC3',5126,34962),NORMAL=add(Nn.astype(np.float32),'VEC3',5126,34962),TEXCOORD_0=add(U.astype(np.float32),'VEC2',5126,34962),JOINTS_0=add(j.astype(np.uint8),'VEC4',5121,34962),WEIGHTS_0=add(w.astype(np.uint8),'VEC4',5121,34962,True))
        MS.append(dict(name=nm,primitives=[dict(attributes=at,indices=add(F.astype(np.uint16).ravel() if len(V)<65536 else F.astype(np.uint32).ravel(),'SCALAR',5123 if len(V)<65536 else 5125,34963),material=0)]));ND.append(dict(name=nm,mesh=len(MS)-1));print(nm,len(F),len(V))
    while len(B)%4:B.append(0)
    VW.append(dict(buffer=0,byteOffset=len(B),byteLength=len(jpg)));B.extend(jpg)
    while len(B)%4:B.append(0)
    J=json.dumps(dict(asset=dict(version='2.0'),extensionsUsed=['EXT_texture_webp'],extensionsRequired=['EXT_texture_webp'],scene=0,scenes=[dict(nodes=[0,1])],nodes=ND,meshes=MS,accessors=A,bufferViews=VW,buffers=[dict(byteLength=len(B))],materials=[dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=.8))],textures=[dict(sampler=0,extensions=dict(EXT_texture_webp=dict(source=0)))],samplers=[dict(magFilter=9729,minFilter=9987)],images=[dict(bufferView=len(VW)-1,mimeType='image/webp')])).encode();J+=b' '*(-len(J)%4)
    open(OUT,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(J)+len(B))+struct.pack('<I4s',len(J),b'JSON')+J+struct.pack('<I4s',len(B),b'BIN\0')+bytes(B));print(os.path.getsize(OUT)>>10,'KB fill',mask.mean().round(2))
