# 마라토너 뼈 (v0.133): tools/horse/rrig.py와 같은 법 — 믹사모 뼈 65개 → 기수와 같은 17개 (js/horse/rider.js가 그대로 씀)
from rmesh import *
import cv2
from scipy.sparse import coo_matrix,diags
nm=[n.split(':')[-1] for n in names];JN=np.linalg.inv(ibm)[:,:3,3]
print('mesh',pos.min(0),pos.max(0));print({n:JN[i].round(3).tolist() for i,n in enumerate(nm) if 'Hand' not in n or n.endswith('Hand')})
# 세계 좌표(앞 +z, 위 +y, 왼쪽 +x)인지 확인: 메시 좌표는 앞 +x → 뼈로 맞춤
L=lambda n:JN[nm.index(n)]
fwd=np.sign((L('LeftToe_End')-L('LeftFoot'))[[0,2]]);print('fwd',fwd)
# 메시 좌표: 앞 +z, 위 +y, 왼쪽 +x → 게임 (오른쪽 x, 위 y, 앞 -z)
s=1.80/pos[:,1].max();G=lambda p:np.stack([-p[...,0],p[...,1],-p[...,2]],-1)*s
side=lambda S:{'Left':'l','Right':'r'}[S]
B=[('hips',L('Hips')),('spine',(L('Spine')+L('Spine1'))/2),('chest',L('Spine2')),('neck',L('Neck')+[0,.012,0]),('head',L('Head')-[0,.03,0])]
mp={'Hips':'hips','Spine':'spine','Spine1':'spine','Spine2':'chest','Neck':'neck','Head':'head','HeadTop_End':'head'}
for S in('Left','Right'):
    q=side(S)
    B+=[('arm'+q,L(S+'Arm')),('fore'+q,L(S+'ForeArm')),('hand'+q,L(S+'Hand')),('leg'+q,L(S+'UpLeg')),('shin'+q,L(S+'Leg')),('foot'+q,L(S+'Foot'))]
    mp.update({S+'Shoulder':'chest',S+'Arm':'arm'+q,S+'ForeArm':'fore'+q,S+'UpLeg':'leg'+q,S+'Leg':'shin'+q,S+'Foot':'foot'+q,S+'ToeBase':'foot'+q,S+'Toe_End':'foot'+q})
    for n in nm:
        if n.startswith(S+'Hand'): mp[n]='hand'+q
ix={b[0]:i for i,b in enumerate(B)};W=np.zeros((len(pos),len(B)))
for k in range(4):
    for i,n in enumerate(nm):
        m=jo[:,k]==i
        if m.any(): W[m,ix[mp[n]]]+=we[m,k]
# 헬멧은 통째로 머리에 (목 쪽으로 길게 늘어난 무게를 끊음): 헬멧 높이 위쪽은 머리 100%
yh=L('Head')[1]-.012
# 손이 반바지에 닿은 채 만들어져 한 덩어리로 붙어 있음 → 그림 색(살색 = 팔, 빨강·검정 = 옷)으로 팔과 몸을 가르고, 걸친 삼각형을 떼고, 무게도 제 쪽만
import cv2
im=cv2.imread('rt1.png');Sz=im.shape[0];Bc,Gc,Rc=im[np.clip((uv[:,1]*Sz).astype(int),0,Sz-1),np.clip((uv[:,0]*Sz).astype(int),0,Sz-1)].astype(int).T
skin=(Rc>110)&(Gc>60)&(Rc-Gc<115)&(Rc-Bc>25)&(Gc-Bc>-5);ax_=np.abs(pos[:,0]);zone=(pos[:,1]>.405)&(pos[:,1]<.66)
_,u0=np.unique(pos.round(5),axis=0,return_inverse=True);u0=u0.ravel();nu0=u0.max()+1
armI=[ix[b+q] for q in 'lr' for b in('arm','fore','hand')];bodI=[ix[b] for b in('hips','spine','legl','legr','shinl','shinr')]
from scipy.sparse.csgraph import connected_components as cc_
e0=np.vstack([idx[:,[0,1]],idx[:,[1,2]],idx[:,[2,0]]]);a0,b0=u0[e0[:,0]],u0[e0[:,1]];cnt=np.bincount(u0)
sk=np.bincount(u0,skin)/cnt>.5;yu=np.bincount(u0,pos[:,1])/cnt;xu=np.bincount(u0,ax_)/cnt;aw=np.bincount(u0,W[:,armI].sum(1))/cnt;zu=sk&(yu<.6);ke=zu[a0]&zu[b0]
_,lb=cc_(coo_matrix((np.ones(ke.sum()),(a0[ke],b0[ke])),shape=(nu0,nu0)),directed=False)
sc=np.where(xu>.118,1.,np.where(sk&(yu>=.6),(aw>.5)*1.,0.));pin=xu>.118
for i in np.unique(lb[zu]): # 살색 덩어리: 손·팔 / 허벅지 (원래 무게로 어느 쪽인지)
    q=(lb==i)&zu
    if q.sum()>40: sc[q]=aw[q].mean()>.5;pin|=q
M0=coo_matrix((np.ones(2*len(a0)),(np.r_[a0,b0],np.r_[b0,a0])),shape=(nu0,nu0)).tocsr();M0.data[:]=1;M0=diags(1/np.maximum(1,np.asarray(M0.sum(1)).ravel()))@M0
for _ in range(4): sc=np.where(pin,sc,.4*sc+.6*(M0@sc))
isA=(sc>.5)[u0];W[np.ix_(zone&~isA,armI)]=0;W[np.ix_(zone&isA,bodI)]=0;W[np.ix_(zone&isA,[ix['chest']])]*=(pos[zone&isA,1]>.6)[:,None]
bad=W.sum(1)<.05;W[bad&isA&(pos[:,0]>0),ix['handl']]=1;W[bad&isA&(pos[:,0]<=0),ix['handr']]=1;W[bad&~isA,ix['hips']]=1;W/=W.sum(1,keepdims=True)
cr=(isA[idx].any(1)&~isA[idx].all(1)&(pos[idx][:,:,1].max(1)<.64)&(pos[idx][:,:,1].min(1)>.405));print('떼어 낸 삼각형',cr.sum(),'팔',(isA&zone).sum());idx=idx[~cr]
_,u=np.unique(pos.round(5),axis=0,return_inverse=True);u=u.ravel();nu=u.max()+1
e=np.vstack([idx[:,[0,1]],idx[:,[1,2]],idx[:,[2,0]]]);a,b_=u[e[:,0]],u[e[:,1]]
M=coo_matrix((np.ones(2*len(a)),(np.r_[a,b_],np.r_[b_,a])),shape=(nu,nu)).tocsr();M.data[:]=1
from scipy.sparse.csgraph import connected_components
nc,lab=connected_components(M,directed=False);pu=np.zeros((nu,3));pu[u]=pos
for c in range(nc):
    m=lab==c
    if m.sum()>30 : print('comp',c,m.sum(),pu[m].min(0).round(3),pu[m].max(0).round(3))
M=diags(1/np.maximum(1,np.asarray(M.sum(1)).ravel()))@M
X=np.zeros((nu,len(B)));np.add.at(X,u,W);X/=np.bincount(u)[:,None]
for _ in range(3): X=.5*X+.5*(M@X)
r=np.hypot(pu[:,0]-L('Head')[0],pu[:,2]-L('Head')[2]);hel=(pu[:,1]>yh-.005)|((pu[:,1]>yh-.04)&(r>.045))
X[hel]=0;X[hel,ix['head']]=1
for _ in range(1): Y=.5*X+.5*(M@X);X=np.where(hel[:,None],X,Y)
W=X[u];np.save('rhel.npy',hel[u])
o=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,o,1);w/=w.sum(1,keepdims=True)
P=G(pos);Nn=np.stack([-nor[:,0],nor[:,1],-nor[:,2]],-1)
json.dump({'bones':[[n_,None,G(np.array(q,float)).round(4).tolist()] for n_,q in B],'n':len(P),'t':len(idx)},open('rrig.json','w'))
with open('rrig.bin','wb') as f:
    for a in (P.astype('f4'),Nn.astype('f4'),uv.astype('f4'),w.astype('f4'),o.astype('u2'),idx.astype('u4')): f.write(a.tobytes())
for b in B: print(b[0],G(np.array(b[1],float)).round(3))
