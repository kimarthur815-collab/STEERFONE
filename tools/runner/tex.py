# 마라토너 그림 (v0.133): 상표 같은 X 무늬를 지우고, 빨간 천·헬멧은 자리 색으로 물들게 회색 + 알파 (tools/horse/rtex.py와 같은 법). 가슴 번호 1027은 그대로
import cv2,numpy as np
S=2048;b=cv2.resize(cv2.imread('rt1.png'),(S,S),interpolation=cv2.INTER_AREA);n=cv2.resize(cv2.imread('rt0.png'),(S,S),interpolation=cv2.INTER_AREA);k=S/1800
m=np.zeros((S,S),np.uint8)
def box(x0,y0,x1,y1,t):
    r=np.s_[int(y0*k):int(y1*k),int(x0*k):int(x1*k)];m[r]|=t(b[r].astype(int)).astype(np.uint8)*255
wh=lambda g:g.min(-1)>75; bl=lambda g:g.max(-1)<150
for q in [(785,1020,855,1090),(1198,1020,1256,1072),(1212,1210,1265,1254),(1732,1066,1775,1100),(1468,488,1522,548),(30,104,78,166),(1726,950,1790,1012),(540,1582,592,1628),(452,1622,502,1684),(368,1742,422,1800),(1612,1736,1672,1798),(1248,1768,1282,1800)]: box(*q,wh)
for q in [(82,542,192,578),(298,556,342,592),(280,642,306,692),(274,694,302,736),(268,744,294,782),(280,898,296,918)]: box(*q,bl)
m=cv2.dilate(m,np.ones((9,9),np.uint8));f=cv2.inpaint(b,m,6,cv2.INPAINT_TELEA);nn=cv2.inpaint(n,cv2.dilate(m,np.ones((9,9),np.uint8)),6,cv2.INPAINT_TELEA)
x=f.astype(np.float32)/255;x=np.clip(x+.4*(x-cv2.GaussianBlur(x,(0,0),2)),0,1)
B,Gc,R=x[...,0],x[...,1],x[...,2];mx=np.maximum(B,Gc);t=np.clip((R-mx)/np.maximum(R,.05)*1.9-.75,0,1)*np.clip((R-.12)/.12,0,1);t=cv2.GaussianBlur(t,(0,0),1)
g=np.clip(R*1.1,0,1);out=x*(1-t[...,None])+g[...,None]*t[...,None]
cv2.imwrite('rbase.png',np.dstack([(out*255).astype(np.uint8),(48+t*207).astype(np.uint8)]));cv2.imwrite('rnrm.png',nn)
cv2.imwrite('fix.jpg',cv2.resize(np.hstack([f,cv2.cvtColor((t*255).astype(np.uint8),cv2.COLOR_GRAY2BGR)]),(1800,900)))
