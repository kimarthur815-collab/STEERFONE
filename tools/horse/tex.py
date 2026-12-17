import ctypes,cv2
from mesh import *
S=2048;L=ctypes.CDLL('./fur.so')
base=cv2.resize(cv2.imread('tex0.png'),(S,S),interpolation=cv2.INTER_AREA).astype(np.float32)/255
nrm=cv2.resize(cv2.imread('tex2.png'),(S,S),interpolation=cv2.INTER_AREA).astype(np.float32)/255
mr=cv2.resize(cv2.imread('tex1.png'),(S,S),interpolation=cv2.INTER_AREA).astype(np.float32)/255
# 뼈마다 털 방향 (앞 +x 위 +y)
D={}
for i in range(43): D[i]=(-1,-.25,0)
for i in (8,9,10): D[i]=(-.75,-.65,0)
for i in list(range(13,18))+list(range(19,24))+list(range(32,42)): D[i]=(-.1,-1,0)
for i,d in {25:(-.8,-.5,0),26:(-.6,-.8,0)}.items(): D[i]=d
for i in range(27,32): D[i]=(-.1,-1,0)
W=np.zeros((len(pos),43))
for k in range(4): np.add.at(W,(np.arange(len(pos)),jo[:,k]),we[:,k])
F=W@np.array([D[i] for i in range(43)],float)
head=np.clip((pos[:,0]-.33)/.06,0,1)*np.clip((pos[:,0]*.6+.48-pos[:,1]+.2)/.05,0,1) # 얼굴: 이마→코 쪽
F=F*(1-head[:,None])+np.outer(head,(.55,-.8,0))
F-=nor*(F*nor).sum(1,keepdims=True)
tail=W[:,25:32].sum(1)
c=lambda a,t:a.astype(t).ctypes.data_as(ctypes.c_void_p)
tri=idx.astype(np.int32).copy();Pf=pos.astype(np.float32).copy();U=(uv*S).astype(np.float32).copy();Ff=F.astype(np.float32).copy();Mf=tail.astype(np.float32).copy()
dr=np.zeros((S,S,2),np.float32);mk=np.zeros((S,S),np.float32)
pt=lambda a:a.ctypes.data_as(ctypes.c_void_p)
L.raster(len(tri),pt(tri),pt(Pf),pt(U),pt(Ff),pt(Mf),S,pt(dr),pt(mk))
lum=cv2.GaussianBlur(base,(0,0),2).mean(2);sat=cv2.GaussianBlur(base.max(2)-base.min(2),(0,0),2)
# 갈기·꼬리 = 채도 낮고 어두움 (다리 검은 털은 빼고: 짧은 털)
legm=np.clip(W[:,list(range(13,18))+list(range(19,24))+list(range(32,42))].sum(1),0,1).astype(np.float32)
mm=np.zeros((S,S),np.float32);tmp=np.zeros((S,S,2),np.float32);L.raster(len(tri),pt(tri),pt(Pf),pt(U),pt(Ff),pt(legm),S,pt(tmp),pt(mm));leg=np.clip(mm-1,0,1)
hair=np.clip((.12-sat)/.05,0,1)*np.clip((.40-lum)/.08,0,1)*(1-leg);hair=np.maximum(hair,np.clip(mk-1,0,1));hair=cv2.GaussianBlur(hair,(0,0),2)
rng=np.random.default_rng(4);no=rng.standard_normal((S,S)).astype(np.float32)
no2=cv2.GaussianBlur(rng.standard_normal((S,S)).astype(np.float32),(0,0),1.3);no2/=no2.std()
out=np.zeros((S,S),np.float32);ln=(7+hair*14).astype(np.float32);L.lic(S,pt(dr),pt(mk),pt(no),pt(ln),pt(out))
o2=np.zeros((S,S),np.float32);ln2=(16+hair*26).astype(np.float32);L.lic(S,pt(dr),pt(mk),pt(no2),pt(ln2),pt(o2));o2/=o2[mk>0].std();out/=out[mk>0].std()
fur=np.clip(.75*out+.65*o2,-2.6,2.6)
# 바탕: 흐린 사진 → 또렷하게 (작은·큰 언샵) + 털결
b=base+.9*(base-cv2.GaussianBlur(base,(0,0),1.6))+.45*(base-cv2.GaussianBlur(base,(0,0),14))
k=(.085+.16*hair)[...,None];b=np.clip(b,0.004,1)*np.exp(k*fur[...,None])
# 갈기 올 명암: 노멀맵의 잔 기울기
hp=nrm[...,1]-cv2.GaussianBlur(nrm[...,1],(0,0),7);b*=np.exp((.1+1.1*hair)*hp)[...,None]
soft=np.array([1.0,.97,.93],np.float32) # (BGR)
b=np.where(hair[...,None]>.01,b*(1+.12*hair[...,None]),b)
# 노멀: 털결 높이
gx=cv2.Sobel(fur,cv2.CV_32F,1,0,ksize=3)/8;gy=cv2.Sobel(fur,cv2.CV_32F,0,1,ksize=3)/8
amp=(.10+.10*hair)*(mk>0)
n=nrm[...,::-1]*2-1;n[...,0]-=amp*gx;n[...,1]+=amp*gy;n/=np.linalg.norm(n,axis=2,keepdims=True)
# 거칠기 (알파로): 원래 G, 눈은 반짝
r=cv2.GaussianBlur(mr[...,1],(0,0),1.2);rough=np.clip(r*.92-.07*np.clip(fur,-1,1)*(.5+hair),.12,1)
# 안 쓰는 자리: 가까운 색으로 메움 (밉맵 번짐)
hole=(mk<=0).astype(np.uint8);b8=(np.clip(b,0,1)*255).astype(np.uint8)
d,lab=cv2.distanceTransformWithLabels(hole,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
ys,xs=np.where(hole==0);m=np.zeros(lab.max()+1,int);m[lab[ys,xs]]=ys*S+xs;src=m[lab]
b8=b8.reshape(-1,3)[src];ro=(rough*255).astype(np.uint8).reshape(-1)[src]
cv2.imwrite('base.png',np.dstack([b8,ro]));cv2.imwrite('nrm.png',((n[...,::-1]*.5+.5)*255).round().astype(np.uint8))
print(hair.mean(),(mk>0).mean())
crop=lambda a,x,y,s=500:cv2.resize(a[y:y+s,x:x+s],(700,700),interpolation=cv2.INTER_NEAREST)
B0=(base*255).astype(np.uint8);cv2.imwrite('cmp.jpg',np.vstack([np.hstack([crop(B0,150,1000),crop(B0,1300,300)]),np.hstack([crop(b8,150,1000),crop(b8,1300,300)])]))
