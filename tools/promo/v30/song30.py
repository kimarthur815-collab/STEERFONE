"""노래 다듬기: python3 song30.py <노래.wav 48kHz 스테레오> → Neon Rev 끝 30초를 song30.wav로 (처음·끝 깔끔하게 · 저음 가운데로 · 날카로운 옆소리 누르고 얇은 중저음 채움 · 큰 소리 고르게)"""
import numpy as np, wave, sys
from scipy.signal import butter, sosfilt, sosfiltfilt, sosfreqz, lfilter
SR=48000; T0=182.689; D=30.0
w=wave.open(sys.argv[1]); w.setpos(int((T0-1)*SR)); x=np.frombuffer(w.readframes(int((D+1)*SR)),'<i2').reshape(-1,2).astype(np.float64)/32768
def bell(f,db,q):  # RBJ 종 모양 EQ
    A=10**(db/40); o=2*np.pi*f/SR; a=np.sin(o)/(2*q); c=np.cos(o); b=np.array([1+a*A,-2*c,1-a*A]); d=np.array([1+a/A,-2*c,1-a/A]); return b/d[0],d/d[0]
def shelf(f,db,s=.7):  # 높은 쪽 선반
    A=10**(db/40); o=2*np.pi*f/SR; c=np.cos(o); a=np.sin(o)/2*np.sqrt((A+1/A)*(1/s-1)+2); r=2*np.sqrt(A)*a
    b=np.array([A*((A+1)+(A-1)*c+r),-2*A*((A-1)+(A+1)*c),A*((A+1)+(A-1)*c-r)]); d=np.array([(A+1)-(A-1)*c+r,2*((A-1)-(A+1)*c),(A+1)-(A-1)*c-r]); return b/d[0],d/d[0]
eq=lambda y,c: lfilter(c[0],c[1],y,axis=0)
x=sosfilt(butter(2,28,'highpass',fs=SR,output='sos'),x,axis=0)
M,S=(x[:,0]+x[:,1])/2,(x[:,0]-x[:,1])/2
S=sosfilt(butter(2,130,'highpass',fs=SR,output='sos'),S)                       # 저음은 가운데 (폰 스피커에서도 안 사라짐)
M=eq(eq(eq(M,bell(290,2.0,.7)),bell(1300,-1.2,1.1)),bell(6300,1.8,.8)); S=eq(eq(S,bell(2300,-1.5,.9)),bell(400,1.5,.7))
# 순간적으로 튀는 고음만 누르기 (6.5~13k)
def deharsh(y,lo,hi,over,ratio):
    b=sosfiltfilt(butter(2,[lo,hi],'bandpass',fs=SR,output='sos'),y); e=np.sqrt(np.maximum(sosfiltfilt(butter(1,60,'lowpass',fs=SR,output='sos'),b*b),1e-12)); th=np.median(e[e>1e-4])*10**(over/20); g=np.minimum(1,(e/th)**(-(1-1/ratio))); return y-b*(1-g)
M=deharsh(M,6500,13000,5,3); S=deharsh(S,1800,5200,6,1.8)
x=np.stack([M+S,M-S],1)
# 부드러운 눌러주기 (2:1): 박마다 고르게 들리게
k=sosfilt(butter(1,90,'highpass',fs=SR,output='sos'),x.mean(1)); e=np.sqrt(np.maximum(sosfilt(butter(1,14,'lowpass',fs=SR,output='sos'),k*k),1e-12)); th=10**(-19/20); g=np.where(e>th,(e/th)**(-.4),1); g=sosfiltfilt(butter(1,5,'lowpass',fs=SR,output='sos'),g); x*=g[:,None]
print('눌림 dB: 평균',round(20*np.log10(g[SR*4:SR*22].mean()),2),'최대',round(20*np.log10(g.min()),2))
x=x[SR:SR+int(D*SR)]; n=int(.012*SR); x[:n]*=np.sin(np.linspace(0,np.pi/2,n))[:,None]; n=int(1.1*SR); x[-n:]*=(np.cos(np.linspace(0,np.pi/2,n))**1.3)[:,None]
x*=.72/np.abs(x).max(); np.save('/tmp/promo_v/song30.npy',x.astype(np.float32))
q=(np.clip(x,-1,1)*32767).astype('<i2'); W=wave.open('/tmp/promo_v/song30.wav','wb'); W.setnchannels(2); W.setsampwidth(2); W.setframerate(SR); W.writeframes(q.tobytes()); W.close()
