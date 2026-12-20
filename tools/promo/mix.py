"""소리 섞기: 장면마다 적어 둔 게임 소리(final/*.json) + 음악 → mix.wav"""
import os as _os
D=_os.path.dirname(_os.path.abspath(__file__))+'/'; ROOT=_os.path.abspath(D+'../..')+'/'; OUT=_os.environ.get('PROMO','/tmp/promo')+'/'; _os.makedirs(OUT,exist_ok=True)
import numpy as np, json, subprocess, os, sys, zlib
from scipy.signal import butter, sosfilt, sosfiltfilt, lfilter
import edl
SR=48000; A=ROOT+'audio/'; O=sys.argv[1] if len(sys.argv)>1 else 'final'
def load(f,ch=1):
    a=subprocess.run(['ffmpeg','-v','error','-i',f,'-ac',str(ch),'-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
    x=np.frombuffer(a,np.float32); return x.reshape(-1,ch) if ch>1 else x
_c={}
def snd(n):
    if n not in _c: _c[n]=load(f'{A}sfx/{n}.mp3')
    return _c[n]
LOOP={'engine-loop':8.0,'tire-loop':.5,'wind-loop':1.9,'scrape-loop':1.2,'offroad-loop':1.6,'boost-loop':2.0,'rc-loop':1.0,'bells-loop':1.6,'bit-loop':1.0}; PAD=.25
N=round((edl.TOTAL/30+0.2)*SR); SFX=np.zeros((N+SR*4,2),np.float32)
def curve(ev,n,x0):
    """setTargetAtTime 이어 붙이기: ev=[(t,목표,늦춤)]"""
    y=np.empty(n,np.float32); x=x0; i=0; tg,tc=x0,.05
    for t,v,k in ev+[(1e9,0,1)]:
        j=min(n,max(i,int(t*SR)))
        if j>i:
            u=np.arange(j-i)/SR; y[i:j]=tg+(x-tg)*np.exp(-u/max(tc,1e-3)); x=tg+(x-tg)*np.exp(-(j-i)/SR/max(tc,1e-3)); i=j
        tg,tc=v,k
        if i>=n: break
    return y
def play(buf,t,f,g=1,r=1,p=0,end=None,lp=None,hp=None,fade=None,off=0):
    x=snd(f) if isinstance(f,str) else f; n=int((len(x)-off*SR)/r); 
    if fade: n=min(n,int(fade*SR))
    if n<=8: return
    y=np.interp(off*SR+np.arange(n)*r,np.arange(len(x)),x).astype(np.float32)*g
    if lp: y=sosfilt(butter(2,lp,'lowpass',fs=SR,output='sos'),y)
    if hp: y=sosfilt(butter(2,hp,'highpass',fs=SR,output='sos'),y)
    if fade: k=min(n,int(.25*SR)); y[-k:]*=np.linspace(1,0,k)
    if end is not None: j=int((end-t)*SR); y[j:]*=np.exp(-np.arange(max(0,n-j))/SR/.05)
    i=int(t*SR); 
    if i<0: y=y[-i:]; i=0
    n=min(len(y),len(buf)-i); a=(min(1,max(-1,p))+1)*np.pi/4; buf[i:i+n,0]+=y[:n]*np.cos(a)*1.414; buf[i:i+n,1]+=y[:n]*np.sin(a)*1.414
def loops(d,dur,pre,opt):
    """반복 소리 (엔진·바람·타이어…)"""
    n=int(dur*SR); out=np.zeros((n,2),np.float32); E={}
    for t,f,k,v,tc in d['loops']: E.setdefault(f,{}).setdefault(k,[]).append((t,v,tc))
    for f,e in E.items():
        g=curve(e['g'],n,e['g'][0][1]); r=curve(e['r'],n,e['r'][0][1])
        if f=='engine-loop':
            if opt.get('eng'): g=opt['eng']*(.22+.4*(.55+.45*np.clip(r*5200/7800,0,1.05)))
            r=r*opt.get('engr',1)
        g=g*opt.get(f,opt.get('loops',1))
        if g.max()<.004: continue
        x=snd(f); L=LOOP[f]*SR; pos=PAD*SR+np.mod(np.cumsum(r*opt.get('slow',1))+zlib.crc32(f.encode())%1000/1000*L,L); y=np.interp(pos,np.arange(len(x)),x).astype(np.float32)*g
        if f=='engine-loop':
            lp=curve(e['lp'],n,e['lp'][0][1])*opt.get('lpk',1); z=np.zeros(2); B=1600
            for i in range(0,n,B):
                b,a=butter(2,min(.95,max(200,lp[min(n-1,i+B//2)])/(SR/2))); w,z=lfilter(b,a,y[i:i+B],zi=z) if len(z)==2 else (y[i:i+B],z); y[i:i+B]=w
        out+=y[:,None]
    if opt.get('gate'): G=opt['gate']; out*=np.interp(np.arange(n)/SR,[a for a,_ in G],[b for _,b in G]).astype(np.float32)[:,None]
    k=int(.012*SR); out[:k]*=np.linspace(0,1,k)[:,None]; out[-k:]*=np.linspace(1,0,k)[:,None]
    return out
SH={e['id']:e for e in edl.E}; T=lambda s:SH[s]['f0']/30; DUR=lambda s:SH[s]['n']/30
PRE=dict(p1=1.2,p2=1.0)
FLIPS=[(73.4,.95),(146.5,.97),(202.6,1.25)]  # 거꾸로 선 순간 [(이 컷 안의 장, 소리 빠르기)] 셋 — flips.py가 셈
# 장면마다: eng = 엔진 소리를 처음부터 제 크기로(시동 구간을 건너뜀), loops = 반복 소리 배, ev = 한 번 소리 배
OPT={'a1':dict(loops=0,ev=0),'a2':dict(loops=0,ev=0),'a3':dict(loops=0,ev=0),'a4':dict(loops=0,ev=0),'a5':dict(loops=0,ev=0),
 'b1':dict(eng=.75,ev=1),'p1':dict(eng=.85),'p2':dict(eng=1.15,loops=1.2),'e1':dict(loops=1.3),'e2':dict(loops=1.0,ev=1.0),'h1':dict(loops=.7,ev=1.2),'w1':dict(loops=1.1),'m1':dict(eng=.4,ev=1.1),
 'c9':dict(eng=.95,loops=1.1,ev=0,gate=[(0,1),(edl.UP/30-.03,1),(edl.UP/30+.16,0),(edl.LAND/30-.02,0),(edl.LAND/30+.12,.8),(9,.5)]),'d2':dict(eng=.8),'d3':dict(eng=1.1,loops=1.3),'k1':dict(eng=.2,ev=.7),'d5':dict(loops=1.3,ev=1),'d4':dict(eng=.75,ev=1),'d7':dict(eng=.8),'d8':dict(eng=.65,ev=.6,slow=.8),'z1':dict(loops=0,ev=0)}
def build():
    miss=[]
    for s,e in SH.items():
        fn=f'{OUT}{O}/{s}.json'
        if not os.path.exists(fn): miss.append(s); continue
        d=json.load(open(fn)); o=OPT.get(s,{}); t0=T(s); dur=DUR(s)
        if o.get('loops',1): y=loops(d,dur,0,o); i=int(t0*SR); SFX[i:i+len(y)]+=y
        if o.get('ev',1):
            for x in d['log']:
                if x['f'] in ('start-beep','start-go','slowmo') : continue
                rest=dur-x['t']
                play(SFX,t0+x['t'],x['f'],x['g']*o.get('ev',1),x['r']*(x['sl']**.35 if x['sl']<1 else 1),x['p'],end=(t0+x['end']) if 'end' in x else None,fade=rest+.45)
    a,b=T('a1'),T('b1')
    # 처음: 시동 · 바람 · 말 콧김 · 방울 · 신호음
    play(SFX,.12,'engine-start',.42,1,-.15,lp=5200,fade=3.4)
    w=snd('wind-loop'); wl=np.tile(w[int(PAD*SR):int((PAD+1.9)*SR)],12); play(SFX,0,wl,.11,.62,0,lp=900,fade=b+.2)
    en=snd('engine-loop'); el=np.tile(en[int(PAD*SR):int((PAD+8)*SR)],2); n=int((b-2.4)*SR); idle=np.interp(np.arange(n)*.5,np.arange(len(el)),el).astype(np.float32); idle*=np.linspace(0,1,n)**1.2; play(SFX,2.4,idle,.2,1,0,lp=1100)
    play(SFX,T('a2')+.22,'horse-snort',.75,1,.2); play(SFX,T('a4')+.05,'bells-up',.32,1,.15)
    for q in range(10,14): play(SFX,edl.T[q],'start-beep',.42)
    play(SFX,b-.01,'start-go',.6)
    # 출발: 지나가는 소리 둘
    play(SFX,b+.12,'pass-by',.62,1.02,.45,fade=2.2); play(SFX,b+.52,'pass-by',.5,1.2,-.35,fade=1.8); play(SFX,b+.02,'boost-start',.35,.9,.1)
    # 8비트가 터지는 순간
    k=T('e2')+.475; play(SFX,k,'slowmo',.5,1); play(SFX,k,'glass-break',.22,1.1,.1)
    play(SFX,T('h1')-.05,'horse-neigh',.5,1.02,.1); play(SFX,T('h1')+.12,'jump-air',.5,.85)
    play(SFX,T('w1')-.05,'bells-up',.5,.96,-.1)
    # 오토바이 점프 (자르지 않은 한 컷): 음악이 멎는 순간 떠오름 → 바람만, 한 바퀴마다 휙 → 내려앉기 직전 바람이 빨라짐 → 내려앉음
    c=T('c9')+edl.UP/30; play(SFX,c-.01,'slowmo',.85,.9); play(SFX,c,'jump-air',.7,.62); play(SFX,c,'boost-start',.3,.55,0,lp=2400)
    l=T('c9')+edl.LAND/30; L=l-c; wt=np.tile(w[int(PAD*SR):int((PAD+1.9)*SR)],14); n=int(L*SR); tt=np.arange(n)/SR
    g=np.interp(tt,[0,.6,3,L-1.0,L-.12,L],[0,.2,.28,.32,.52,.1]); r=np.interp(tt,[0,L-1.1,L-.1,L],[.55,.55,1.05,1.05]); y=np.interp(np.cumsum(r),np.arange(len(wt)),wt).astype(np.float32)*g; play(SFX,c,y,1,1,0,lp=1700)
    for (u,k),p in zip(FLIPS,(-.25,.1,.35)): play(SFX,T('c9')+u/30-.16/k,'jump-air',.36,.8*k,p)
    play(SFX,l-.01,'jump-land',1.0,.9); play(SFX,l,'stomp',.6,.8); play(SFX,l+.26-1.15,'pass-by',.85,1.06,.2,fade=1.9); play(SFX,l+.1,'exhaust-pop',.5)
    play(SFX,T('d5')+.94-1.15,'pass-by',.6,.8,0,fade=1.7)
    play(SFX,T('d7')-.1,'pass-by',.4,1.1,-.3,off=.7,fade=1.3)
    play(SFX,T('d8')+.35,'horse-neigh',.4,1.05,-.4); play(SFX,T('d8')-.02,'bells-up',.3,1.05,-.3); play(SFX,T('d8')+.75-1.15,'pass-by',.45,.9,.2,off=.5,fade=2.2)
    # 끝: 낮게 도는 엔진
    z=T('z1'); n=int(4.4*SR); y=np.interp(np.arange(n)*.5,np.arange(len(el)),el).astype(np.float32)*np.interp(np.arange(n)/SR,[0,.25,3.2,4.4],[.2,1,.8,0]); play(SFX,z,y,.12,1,-.2,lp=1000)
    return miss
def music():
    m=load(A+'sunstruck-drive.mp3',2); out=np.zeros((N+SR*4,2),np.float32); P=edl.MUS; H=[.012]+[.04 if abs(P[k][1]-P[k-1][1]-P[k-1][2]-edl.CUT/30)<.02 else .012 for k in range(1,len(P))]+[.012]  # 앞 이음매 겹침(초)
    for k,(t,src,n) in enumerate(P):
        a,b=H[k],H[k+1]; i,j,L=int((t-a/2)*SR),int((src-a/2)*SR),int((n+a/2+b/2)*SR); i0=max(0,i); j+=i0-i; L-=i0-i; y=m[j:j+L].copy(); Fa,Fb=int(a*SR),int(b*SR)
        if k: y[:Fa]*=np.linspace(0,1,Fa)[:,None]
        else: f=int(.5*SR); y[:f]*=(np.linspace(0,1,f)**1.5)[:,None]
        if k<len(P)-1: y[-Fb:]*=np.linspace(1,0,Fb)[:,None]
        out[i0:i0+len(y)]+=y
    return out
def duck(ev,n):
    g=np.ones(n,np.float32)
    for t,db,hold,rel in ev:
        x=np.arange(n)/SR-t; k=np.where(x<-.01,0,np.where(x<hold,1,np.exp(-(x-hold)/rel))); g*=10**(-db*k/20)
    return g[:,None]
def rms(x): return 20*np.log10(np.sqrt((x**2).mean())+1e-9)
if __name__=='__main__':
    miss=build(); M=music()[:N]; S=SFX[:N]
    M=M*duck([(T('c9')+edl.LAND/30,3,.12,.25),(T('k1')+.35,3,.15,.3),(T('d4')+.3,3,.2,.3)],N)
    print('없는 장면',miss)
    for e in edl.E:
        a,b=int(e['f0']/30*SR),int((e['f0']+e['n'])/30*SR); print(f"{e['id']:3s} 음악 {rms(M[a:b]):6.1f}  효과 {rms(S[a:b]):6.1f}  꼭대기 {np.abs(S[a:b]).max():.2f}")
    X=M*1.55+S*.75; pk=np.abs(X).max(); print('peak',pk)
    # 부드러운 리미터 (5ms 앞보기)
    env=np.abs(X).max(1); w=int(.005*SR); from_=np.lib.stride_tricks.sliding_window_view(np.pad(env,(w,w)),2*w+1).max(1); gr=np.minimum(1,.87/np.maximum(from_,1e-6)); rel=np.exp(-1/(SR*.09)); y=np.empty_like(gr); s=1.0
    for i,v in enumerate(gr): s=v if v<s else 1-(1-s)*rel if (1-(1-s)*rel)<v else v; y[i]=s
    k=np.hanning(w); y=np.convolve(y,k/k.sum(),'same'); X=X*y[:,None]; print('limited peak',np.abs(X).max(),'gr min dB',20*np.log10(y.min()))
    f=int(.7*SR); X[-f:]*=np.linspace(1,0,f)[:,None]
    import wave; q=(np.clip(X,-1,1)*32767).astype('<i2'); W=wave.open(OUT+'mix.wav','wb'); W.setnchannels(2); W.setsampwidth(2); W.setframerate(SR); W.writeframes(q.tobytes()); W.close()
