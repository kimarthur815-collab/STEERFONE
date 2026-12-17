from mesh import *
s=2.9/(pos[:,0].max()-pos[:,0].min());G=lambda p:np.stack([p[...,2],p[...,1],-(p[...,0]+.08)],-1)*s
B=[('pelvis',None,(-.23,.50,0)),('spine1','pelvis',(-.10,.49,0)),('spine2','spine1',(.02,.49,0)),('chest','spine2',(.12,.50,0)),('neck1','chest',(.19,.51,0)),('neck2','neck1',(.27,.585,0)),('head','neck2',(.345,.65,0)),
('tail0','pelvis',(-.328,.515,0)),('tail1','tail0',(-.385,.475,0)),('tail2','tail1',(-.425,.39,0)),('tail3','tail2',(-.44,.29,0)),('tail4','tail3',(-.45,.19,0))]
JN=np.linalg.inv(ibm)[:,:3,3]
legs={'fr':[13,14,15,16,17],'fl':[19,20,21,22,23],'hl':[32,33,34,35,36],'hr':[37,38,39,40,41]}
for L,js in legs.items():
    for k,q in enumerate(js): B.append((f'{L}{k}','chest' if (L[0]=='f' and k==0) else 'pelvis' if k==0 else f'{L}{k-1}',tuple(JN[q])))
ix={b[0]:i for i,b in enumerate(B)}
mp={0:'pelvis',1:'spine1',2:'spine1',3:'spine1',4:'spine2',5:'spine2',6:'chest',7:'chest',11:'chest',12:'chest',18:'chest',24:'pelvis',42:'pelvis',25:'tail0',26:'tail1',27:'tail2',28:'tail2',29:'tail3',30:'tail4',31:'tail4'}
for L,js in legs.items():
    for k,q in enumerate(js): mp[q]=f'{L}{k}'
W=np.zeros((len(pos),len(B)))
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
A=np.array([.19,.50]);C=np.array([.345,.655]);d=C-A;t=((pos[:,:2]-A)@d)/(d@d)
# 머리: 귀 뒤~턱 밑을 잇는 선 앞쪽 (턱이 처져 있어 선을 기울임)
hd=(pos[:,0]-.335)*.93-(pos[:,1]-.66)*.37;kh=ss(-.035,.03,hd);kn=ss(.1,.75,t)
for k in range(4):
    for i in range(43):
        m=jo[:,k]==i
        if not m.any():continue
        w=we[m,k]
        if i in(8,9,10):
            W[m,ix['head']]+=w*kh[m];W[m,ix['neck2']]+=w*(1-kh[m])*kn[m];W[m,ix['neck1']]+=w*(1-kh[m])*(1-kn[m])
        else: W[m,ix[mp[i]]]+=w
# 몸통 이음새 부드럽게: 같은 자리 점끼리 이웃 평균 몇 번 (다리·머리 경계가 꺾여 보이지 않게)
from scipy.sparse import coo_matrix,diags
_,u=np.unique(pos.round(5),axis=0,return_inverse=True);u=u.ravel();nu=u.max()+1
e=np.vstack([idx[:,[0,1]],idx[:,[1,2]],idx[:,[2,0]]]);a,b=u[e[:,0]],u[e[:,1]]
M=coo_matrix((np.ones(2*len(a)),(np.r_[a,b],np.r_[b,a])),shape=(nu,nu)).tocsr();M.data[:]=1;M=diags(1/np.maximum(1,np.asarray(M.sum(1)).ravel()))@M
X=np.zeros((nu,len(B)));np.add.at(X,u,W);X/=np.bincount(u)[:,None]
hi=np.zeros(nu);np.maximum.at(hi,u,np.clip((pos[:,1]-.2)/.1,0,1))
for _ in range(6): X=X*(1-.5*hi[:,None])+.5*hi[:,None]*(M@X)
W=X[u]
o=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,o,1);w/=w.sum(1,keepdims=True)
P=G(pos);Nn=np.stack([nor[:,2],nor[:,1],-nor[:,0]],-1)
json.dump({'bones':[[n_,p_,G(np.array(q)).round(4).tolist()] for n_,p_,q in B],'n':len(P),'t':len(idx)},open('rig.json','w'))
with open('rig.bin','wb') as f:
    for a in (P.astype('f4'),Nn.astype('f4'),uv.astype('f4'),w.astype('f4'),o.astype('u2'),idx.astype('u4')): f.write(a.tobytes())
for b_ in B: print(b_[0],G(np.array(b_[2])).round(2))
print(P.min(0),P.max(0))
