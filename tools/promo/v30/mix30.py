"""소리 섞기 (세로 30초): 다듬은 노래(song30.npy) + 장면마다 적어 둔 진짜 게임 소리(final/*.json) → mix.wav"""
import os,sys,re
D=os.path.dirname(os.path.abspath(__file__)); R=os.path.abspath(D+'/../../..')+'/'; OUT='/tmp/promo_v/'; os.environ['PROMO']=OUT[:-1]
sys.path.insert(0,D); import edl
src=open(R+'tools/promo/mix.py').read(); src=src[src.index('import numpy'):src.index('SH={e[')].replace("A=ROOT+'audio/'","A='"+R+"audio/'")  # 소리 틀(재생·반복·늦춤)은 게임 저장소 것을 그대로 씀
src=src.replace("g=curve(e['g'],n,e['g'][0][1]); r=curve(e['r'],n,e['r'][0][1])","g=sm(curve(e['g'],n,e['g'][0][1])); r=sm(curve(e['r'],n,e['r'][0][1]))").replace("lp=curve(e['lp'],n,e['lp'][0][1])*","lp=sm(curve(e['lp'],n,e['lp'][0][1]))*")
from scipy.ndimage import uniform_filter1d
def sm(y): return uniform_filter1d(uniform_filter1d(y,9600,mode='nearest'),7200,mode='nearest')  # 찍을 때 차가 정한 빠르기를 맞추느라 가속을 껐다 켰다 해서, 엔진 소리가 떨리지 않게 고름
exec(src)
SH={e['id']:e for e in edl.E}; T=lambda s:SH[s]['f0']/30; DUR=lambda s:SH[s]['n']/30
# eng 내 차 엔진 크기 · loops 반복 소리 배 · ev 한 번 소리 배
OPT={'v1':dict(eng=.9,loops=1.1,ev=.8),'v2':dict(eng=.7,ev=1.2),'v3a':dict(eng=.3,ev=1.6),'v3b':dict(eng=0.01,ev=1),'v3c':dict(eng=.3,loops=1.6,ev=1),'v3d':dict(eng=.3,ev=1.5),'v4':dict(eng=1.0,loops=1.1,ev=.7),'v5':dict(eng=.9,loops=1.0,ev=.6),'v6':dict(eng=.95,loops=1.1,ev=1.1),
 'v7':dict(eng=.8,loops=1.1,ev=.8),'v8':dict(eng=.75,loops=1.0,ev=.45),'v9':dict(eng=1.0,loops=1.1,ev=.7),'v10':dict(eng=.6,loops=.5,ev=1.0,gate=[(0,1),(.33,1),(.42,0),(9,0)]),'v11':dict(eng=.7,loops=1.0,ev=.7),'v12':dict(loops=0,ev=0)}
SKIP=('exhaust-pop','crash','start-beep','start-go','slowmo','score-hit','score-tick','score-win','finish','firework','ui-click')
def build():
    miss=[]
    for s,e in SH.items():
        fn=f'{OUT}{O}/{s}.json'
        if not os.path.exists(fn): miss.append(s); continue
        d=json.load(open(fn)); o=OPT.get(s,{}); t0=T(s); dur=DUR(s)
        if o.get('loops',1): y=loops(d,dur,0,o); i=int(t0*SR); SFX[i:i+len(y)]+=y
        if o.get('ev',1):
            rg=np.random.default_rng(7)
            for x in d['log']:
                if x['f']=='exhaust-pop' and rg.random()<.42: play(SFX,t0+x['t'],'exhaust-pop',x['g']*rg.uniform(.12,.34),rg.uniform(.8,1.25),x['p'],hp=300)  # 불꽃이 튀는 만큼 작게 타닥거림
                if x['f'] in SKIP or (x['f']=='handbrake' and s!='v7') or (s=='v6' and x['t']<.05) or (s=='v10' and x['f'] in ('glass-break','crash','glass-crack')): continue
                play(SFX,t0+x['t'],x['f'],x['g']*o.get('ev',1),x['r']*(x['sl']**.35 if x['sl']<1 else 1),x['p'],end=(t0+x['end']) if 'end' in x else None,fade=dur-x['t']+.35)
    w=snd('wind-loop'); wl=np.tile(w[int(PAD*SR):int((PAD+1.9)*SR)],6); en=snd('engine-loop'); el=np.tile(en[int(PAD*SR):int((PAD+8)*SR)],2)
    def whoosh(t,d,g,r0=.6,r1=1.2,lp=2600,p=0): n=int(d*SR); u=np.arange(n)/n; y=np.interp(np.cumsum(r0+(r1-r0)*u),np.arange(len(wl)),wl).astype(np.float32)*g*np.sin(np.pi*u**1.6)**1.5; play(SFX,t,y,1,1,p,lp=lp)
    # 1 달려오는 소리가 드롭으로 몰아침
    play(SFX,.0,'engine-start',.22,1.1,-.2,lp=4200,fade=1.4); play(SFX,T('v2')-1.05,'pass-by',.55,1.0,.3,fade=1.7); play(SFX,T('v2')-.80,'pass-by',.45,1.18,-.35,fade=1.4)
    # 2 말이 뛰어넘음
    play(SFX,T('v2')+.42,'horse-neigh',.62,1.04,.15); play(SFX,T('v2')+.55,'jump-air',.6,.9,.1); play(SFX,T('v2')+1.5,'pass-by',.3,1.3,-.2,off=.6,fade=.8)
    # 3 반 박마다 하나씩
    play(SFX,T('v3b')-.02,'bells-up',.5,1.04,.1,fade=.7); play(SFX,T('v3c')-.02,'rc-on',.42,1.1,0,fade=.7); play(SFX,T('v3d')+.02,'robot-step',.7,.95,0); play(SFX,T('v3d')+.27,'robot-step',.6,1.02,.1)
    # 4 폰 핸들: 부스트 불꽃 · 변속과 배기음은 박자 위에
    B=edl.BT; play(SFX,T('v4'),'boost-start',.42,1.0,.05); play(SFX,T('v4')+4*B,'shift',.5,1); play(SFX,T('v4')+4*B+.04,'exhaust-pop',.42,.95,.1); play(SFX,T('v4')+6*B,'exhaust-pop',.30,1.1,-.1); play(SFX,T('v4')+6.5*B,'exhaust-pop',.34,.92,.12)
    play(SFX,T('v5')+2*B,'shift',.36,.96); play(SFX,T('v5')+2*B+.04,'exhaust-pop',.30,1.02,.1)
    # 6 점프 · 8 날아 내려옴
    play(SFX,T('v6'),'jump-air',.6,.8,0); whoosh(T('v6')+.1,1.4,.35,.55,.9,1800); play(SFX,T('v6')+45/30-.01,'jump-land',.95,.92); play(SFX,T('v6')+45/30,'stomp',.45,.85)
    play(SFX,T('v7')+.62,'bells-up',.5,.98,.3); whoosh(T('v7')+.45,.9,.3,.8,1.3,3000,.3)
    whoosh(T('v8')-.05,2.6,.42,.45,1.0,1500); whoosh(T('v8')+2.2,.75,.6,.9,1.5,2400); play(SFX,T('v8')+2.75,'boost-start',.4,.95); play(SFX,T('v8')+6.5*B,'exhaust-pop',.32,.95,.15); play(SFX,T('v9')+2*B,'shift',.42,1.02); play(SFX,T('v9')+2*B+.04,'exhaust-pop',.36,1,-.1)
    play(SFX,T('v9')-.35,'pass-by',.4,1.05,-.3,off=.7,fade=1.3)
    # 10 박음: 음악이 멎는 순간. 유리 소리는 진짜 게임 소리를 조금씩 다른 빠르기로
    c=T('v10')+10/30; play(SFX,c-.45,'tire-loop',.0,1); play(SFX,c-.01,'crash',.95,.86); play(SFX,c,'glass-break',1.0,.92,-.15); play(SFX,c+.03,'glass-break',.7,.70,.25); play(SFX,c+.02,'stomp',.55,.7); play(SFX,c+.05,'slowmo',.45,.9)
    for t,f,g,r,p in ((.45,'glass-crack',.34,.8,.4),(.78,'glass-crack',.30,1.1,-.4),(1.05,'part-light',.34,.9,.2),(1.32,'glass-crack',.34,1.3,.1),(1.5,'part-light',.30,1.25,-.3),(1.72,'glass-crack',.30,1.5,.35),(1.9,'part-light',.24,1.5,0)): play(SFX,c+t,f,g,r,p,fade=.9)
    # 11 다 같이 결승선
    play(SFX,T('v11')+.55,'pass-by',.6,.98,.35,fade=1.8); play(SFX,T('v11')+.85,'pass-by',.5,1.15,-.35,fade=1.5); play(SFX,T('v11')+.3,'bells-up',.3,1.0,-.4); play(SFX,T('v11')+1.0,'horse-neigh',.3,1.02,-.4)
    # 12 낮게 도는 엔진
    z=T('v12'); n=int(3.7*SR); y=np.interp(np.arange(n)*.5,np.arange(len(el)),el).astype(np.float32)*np.interp(np.arange(n)/SR,[0,.25,2.6,3.7],[.2,1,.8,0]); play(SFX,z,y,.13,1,.2,lp=1000)
    return miss
def duck(ev,n):
    g=np.ones(n,np.float32); x=np.arange(n)/SR
    for t,db,hold,rel in ev: u=x-t; k=np.where(u<-.01,0,np.where(u<hold,1,np.exp(-(u-hold)/rel))); g*=10**(-db*k/20)
    return g[:,None]
rms=lambda x:20*np.log10(np.sqrt((x**2).mean())+1e-9)
miss=build(); N=30*SR; M=np.load(OUT+'song30.npy'); M=np.pad(M,((0,max(0,N-len(M))),(0,0)))[:N]; S=SFX[:N].copy()
# 효과음: 아주 낮은 웅웅거림은 덜어 노래의 베이스와 안 싸우게 (박는 순간만 빼고)
lo=sosfilt(butter(2,95,'highpass',fs=SR,output='sos'),S,axis=0).astype(np.float32); k=np.interp(np.arange(N)/SR,[T('v10')+.33,T('v10')+.36,T('v10')+1.6,T('v10')+2.2],[0,1,1,0])[:,None].astype(np.float32); S=lo*(1-k)+S*k
M=M*duck([(T('v6')+45/30,1.5,.1,.2)],N)
# 박는 순간: 노래가 뚝 끊기고 유리 소리만 → 먹먹하게 깔렸다가 점점 트이면서 다음 큰 박에서 활짝
def muffle(M,t0,t1,gap=.34):
    i0,i1=int(t0*SR),int(t1*SR); C=[260,480,900,1700,3200,6500]; a=max(0,i0-SR); L=[sosfilt(butter(4,c,'lowpass',fs=SR,output='sos'),M[a:i1],axis=0)[i0-a:] for c in C]; n=i1-i0; u=np.arange(n)/SR; k=np.clip((u-gap)/(t1-t0-gap),0,1); x=k**1.5*(len(C)-1); y=np.zeros((n,2),np.float32)
    for j,l in enumerate(L): y+=l*np.maximum(0,1-np.abs(x-j))[:,None]
    g=np.interp(u,[0,gap,gap+.05,t1-t0],[0,0,.85,1.0]); y*=g[:,None]; O=M.copy(); O[i0:i1]=y; f=int(.006*SR); O[i0-f:i0]*=np.linspace(1,0,f)[:,None]; e=int(.004*SR); O[i1-e:i1]*=np.linspace(1,0,e)[:,None]; O[i1:i1+e]*=np.linspace(0,1,e)[:,None]; return O
M=muffle(M,T('v10')+10/30,206.931-edl.T0-.004)
print('없는 장면',miss)
for e in edl.E:
    a,b=int(e['f0']/30*SR),int((e['f0']+e['n'])/30*SR); print(f"{e['id']:4s} 음악 {rms(M[a:b]):6.1f}  효과 {rms(S[a:b]):6.1f}  꼭대기 {np.abs(S[a:b]).max():.2f}")
gM,gS=float(os.environ.get('GM','1.14')),float(os.environ.get('GS','.60')); X=M*gM+S*gS; print('합친 꼭대기',np.abs(X).max())
# 부드러운 리미터 (5ms 앞보기)
env=np.abs(X).max(1); w=int(.005*SR); f=np.lib.stride_tricks.sliding_window_view(np.pad(env,(w,w)),2*w+1).max(1); gr=np.minimum(1,.84/np.maximum(f,1e-6)); rel=np.exp(-1/(SR*.09)); y=np.empty_like(gr); s=1.
for i,v in enumerate(gr): r=1-(1-s)*rel; s=v if v<r else r; y[i]=s
k=np.hanning(w); y=np.convolve(np.pad(y,w,'edge'),k/k.sum(),'same')[w:-w]; X=X*y[:,None]; print('리미터 뒤',np.abs(X).max(),'가장 많이 누른 dB',20*np.log10(y.min()))
n=int(.35*SR); X[-n:]*=np.linspace(1,0,n)[:,None]**1.2
import wave; q=(np.clip(X,-1,1)*32767).astype('<i2'); W=wave.open(OUT+'mix.wav','wb'); W.setnchannels(2); W.setsampwidth(2); W.setframerate(SR); W.writeframes(q.tobytes()); W.close()
