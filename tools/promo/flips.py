"""c9에서 오토바이가 거꾸로 선 순간(장 번호)과 그때 도는 빠르기 → mix.py의 FLIPS"""
import subprocess,json,re,math,os
EX='(F)=>{const c=F.S.car;return [c.flip||0,c.air?1:0]}'
r=subprocess.run(['python3',os.path.join(os.path.dirname(os.path.abspath(__file__)),'sim.py'),'desert','c9',EX,'1'],capture_output=True,text=True,timeout=500).stdout
R=[json.loads(m[3]) for m in (re.match(r'^(\d+) ([\d.]+) (\[.*\])$',l) for l in r.splitlines()) if m]
print('장 수',len(R),'떠 있는 장',[i for i,x in enumerate(R) if x[1]][:1],[i for i,x in enumerate(R) if x[1]][-1:])
f=[x[0] for x in R]; out=[]
for k in (1,3,5):
    for i in range(1,len(f)):
        if f[i-1]<k*math.pi<=f[i]: out.append((round(i-1+(k*math.pi-f[i-1])/(f[i]-f[i-1]),1),round(math.degrees(f[i]-f[i-1]),1))); break
print('거꾸로 선 순간(장, 도/장)',out); print('끝 각(바퀴)',round(max(f)/2/math.pi,3))
