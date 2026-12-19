"""편집표: 장면 순서와 박 수 → 프레임 수 · 음악 조각"""
import os as _os
D=_os.path.dirname(_os.path.abspath(__file__))+'/'; ROOT=_os.path.abspath(D+'../..')+'/'; OUT=_os.environ.get('PROMO','/tmp/promo')+'/'; _os.makedirs(OUT,exist_ok=True)
import numpy as np, json
B=np.array(json.load(open(D+'beats.json')))
SEG=[(206,252),(300,324),(340,348),(344,348)]; END=(356,4.5)
SHOTS=[('a1','desert',6),('a2','desert',2),('a3','desert',2),('a4','desert',2),('a5','desert',2),('b1','desert',4),('p1','coast',4),('p2','winter',4),('e1','coast',2),('e2','coast',5),('h1','coast',3),('w1','winter',4),('m1','coast',3),('c0','desert',3),
 ('c1','desert',6),('c2','desert',6),('c3','desert',5),('d2','coast',3),('d3','winter',2),('k1','desert',3),('d5','coast',2),('d4','desert',3),('d7','desert',2),('d8','desert',4)]
T=[0.0]; MUS=[]
for a,b in SEG:
    t0=T[-1]; MUS.append((t0,float(B[a]),float(B[b]-B[a])))
    for q in range(a+1,b+1): T.append(t0+float(B[q]-B[a]))
MUS.append((T[-1],float(B[END[0]]),END[1])); FPS=30
E=[]; b=0
for s,m,n in SHOTS:
    f0,f1=round(T[b]*FPS),round(T[b+n]*FPS); E.append(dict(id=s,map=m,beat=b,t=T[b],f0=f0,n=f1-f0)); b+=n
assert b==len(T)-1,(b,len(T)-1)
E.append(dict(id='z1',map='desert',beat=b,t=T[b],f0=round(T[b]*FPS),n=round(END[1]*FPS)))
TOTAL=E[-1]['f0']+E[-1]['n']
if __name__=='__main__':
    for e in E: print(e['id'],e['map'],'beat',e['beat'],'t',round(e['t'],3),'frames',e['n'])
    print('total',TOTAL,TOTAL/FPS,'music',[(round(a,3),round(b,3),round(c,3)) for a,b,c in MUS])
    json.dump({e['id']:e['n'] for e in E},open(OUT+'dur.json','w'))
