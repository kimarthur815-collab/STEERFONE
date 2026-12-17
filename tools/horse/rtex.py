import cv2,numpy as np
S=2048;b=cv2.resize(cv2.imread('rt0.png'),(S,S),interpolation=cv2.INTER_AREA);n=cv2.resize(cv2.imread('rt2.png'),(S,S),interpolation=cv2.INTER_AREA);k=S/700
hsv=cv2.cvtColor(b,cv2.COLOR_BGR2HSV);m=np.zeros((S,S),np.uint8)
def box(x0,y0,x1,y1,t): 
    r=np.s_[int(y0*k):int(y1*k),int(x0*k):int(x1*k)];g=b[r].astype(int);m[r]|=(t(g)).astype(np.uint8)*255
box(112,272,142,308,lambda g:np.minimum(g[...,0],g[...,1])>45) # 가슴 글자
br=lambda g:g.min(-1)>95
for q in [(8,38,44,98),(388,32,470,66),(452,450,500,482),(236,655,272,692)]: box(*q,br)
m=cv2.dilate(m,np.ones((13,13),np.uint8));f=cv2.inpaint(b,m,7,cv2.INPAINT_TELEA)
nn=cv2.inpaint(n,cv2.dilate(m,np.ones((9,9),np.uint8)),7,cv2.INPAINT_TELEA)
cv2.imwrite('fix.jpg',np.hstack([cv2.resize(x[int(220*k):int(330*k),int(60*k):int(180*k)],(700,640)) for x in (b,f)]))
x=f.astype(np.float32)/255;x=x+.6*(x-cv2.GaussianBlur(x,(0,0),2));x=np.clip(x,0,1)
B,Gc,R=x[...,0],x[...,1],x[...,2];mx=np.maximum(B,Gc);t=np.clip((R-mx)/np.maximum(R,.05)*1.7-.55,0,1)*np.clip((R-.12)/.12,0,1);t=cv2.GaussianBlur(t,(0,0),1)
# 노멀 주름으로 옷 명암 조금
h=nn.astype(np.float32)/255;sh=1+.35*((h[...,1]-cv2.GaussianBlur(h[...,1],(0,0),9)))
g=np.clip(R*1.12,0,1);out=x*(1-t[...,None])+g[...,None]*t[...,None];out=np.clip(out*sh[...,None],0,1)
raw=cv2.resize(cv2.imread('rt0.png'),(S,S),interpolation=cv2.INTER_AREA).max(2);hole=(cv2.erode((raw>6).astype(np.uint8),np.ones((3,3)))==0).astype(np.uint8)
# 빈 자리(넓은 검은 배경)만 메움
nl,lb,st,_=cv2.connectedComponentsWithStats((raw<4).astype(np.uint8));big=np.isin(lb,[i for i in range(1,nl) if st[i,4]>1500]);hole=cv2.dilate(big.astype(np.uint8),np.ones((5,5)))
d,l=cv2.distanceTransformWithLabels(hole,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL);ys,xs=np.where(hole==0);mm=np.zeros(l.max()+1,int);mm[l[ys,xs]]=ys*S+xs;src=mm[l]
o8=(out*255).astype(np.uint8).reshape(-1,3)[src];t8=(48+t*207).astype(np.uint8).reshape(-1)[src]
cv2.imwrite('rbase.png',np.dstack([o8,t8]));cv2.imwrite('rnrm.png',nn.reshape(-1,3)[src])
