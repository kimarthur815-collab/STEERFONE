"""나눠 찍은 조각 이어 붙이기: A(0~124) → D(110~138) → B(124~228). 불꽃 뭉치만 서로 달라서 천천히 겹쳐 넘김 → final/c9.mp4 (색을 안 바꾸려고 YUV 그대로)"""
import os as _os
OUT=_os.environ.get('PROMO','/tmp/promo')+'/'
import cv2,numpy as np,subprocess,os
D=OUT; W,H=1920,1080; Z=W*H*3//2
def rd(f):
    p=subprocess.Popen(['ffmpeg','-v','error','-i',f,'-f','rawvideo','-pix_fmt','yuv420p','-'],stdout=subprocess.PIPE)
    while True:
        b=p.stdout.read(Z)
        if len(b)<Z: return
        yield np.frombuffer(b,np.uint8).reshape(H*3//2,W)
M=list(rd(D+'mid/c9_110.mp4')); print('가운데 조각',len(M)); m=lambda k:M[k-110]
S=lambda x:x*x*(3-2*x)
tmp=D+'final/c9.part.mp4'
ff=subprocess.Popen(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','yuv420p','-s',f'{W}x{H}','-r','30','-i','-','-c:v','libx264','-crf','14','-preset','veryfast','-pix_fmt','yuv420p','-colorspace','bt470bg','-color_range','tv','-r','30',tmp],stdin=subprocess.PIPE)
A=rd(D+'half/c9_000.mp4'); B=rd(D+'half/c9_124.mp4'); n=0; me=[]; last=None; ch=[]
for k in range(229):
    a=next(A) if k<=124 else None; b=next(B) if k>=124 else None
    if k<=111: i=a
    elif k<=124: w=S((k-111)/13); i=cv2.addWeighted(a,1-w,m(k),w,0)
    elif k<138: w=S((k-124)/14); i=cv2.addWeighted(m(k),1-w,b,w,0)
    else: i=b
    ff.stdin.write(i.tobytes()); n+=1; me.append(float(i[:H:4,::4].mean())); ch.append(0 if last is None else float(cv2.absdiff(i[:H],last[:H]).mean())); last=i.copy()
ff.stdin.close(); assert ff.wait()==0; os.replace(tmp,D+'final/c9.mp4')
print('장 수',n,'| 밝기 106~141',[round(v,1) for v in me[106:142]]); print('장 사이 차이 106~141',[round(v,1) for v in ch[106:142]]); print('차이 튀는 곳',[(k,round(ch[k],1)) for k in range(2,228) if ch[k]>1.25*max(ch[k-1],ch[k+1])])
