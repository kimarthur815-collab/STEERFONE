"""세로 30초 편집표: 노래(Neon Rev) 끝 30초의 박에 맞춤"""
import os,json
OUT=os.environ.get('PROMO','/tmp/promo_v')+'/'; os.makedirs(OUT,exist_ok=True)
FPS=30; T0=182.689; DROP=185.038; BT=.49370; TOTAL=900
bar=lambda b,q=0: DROP+(b*4+q)*BT-T0          # 드롭 뒤 b번째 마디 q번째 박 (영상 초)
fr=lambda t: int(t*FPS)                        # 박보다 늦지 않게
CUTS=[('v1','city',0),('v2','city',fr(bar(0))),('v3a','coast',fr(bar(1))),('v3b','winter',fr(bar(1,1))),('v3c','desert',fr(bar(1,2))),('v3d','city',fr(bar(1,3))),('v4','city',fr(bar(2))),('v5','coast',fr(bar(4))),('v6','desert',fr(bar(5))),('v7','winter',fr(bar(6))),
 ('v8','city',fr(bar(7))),('v9','city',fr(bar(9))),('v10','city',fr(bar(10))-9),('v11','city',fr(206.931-T0)),('v12','city',fr(208.982-T0))]
E=[dict(id=s,map=m,f0=f,n=(CUTS[i+1][2] if i+1<len(CUTS) else TOTAL)-f) for i,(s,m,f) in enumerate(CUTS)]
if __name__=='__main__':
    for e in E: print(e['id'],e['map'],e['f0'],e['n'],round(e['f0']/30,2))
    json.dump({e['id']:e['n'] for e in E},open(OUT+'dur.json','w'))
