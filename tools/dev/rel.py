"""새 판 준비: python3 tools/dev/rel.py 0.148 '지금은 줄 한 마디' '기록 첫 줄' ['딸린 줄' ...] — 판 번호·README 두 곳·도장"""
import sys,re,subprocess,pathlib
R=str(pathlib.Path(__file__).resolve().parents[2])+'/';v,now,rec,*sub=sys.argv[1:]
s=open(R+'js/version.js').read();old=re.search(r"'([\d.]+)'",s).group(1);open(R+'js/version.js','w').write(s.replace(old,v))
m=open(R+'README.md').read()
a=m.index('지금은 **v');b=m.index('**, v',a) if '**, v' in m[a:a+400] else m.index('**',a+8)
m=m[:a]+f'지금은 **v{v} — {now}**, '+m[a+len('지금은 **'):b].replace(' — ',' ',1)+m[b+2:]
k=re.search(r'^- v'+re.escape(old)+' ',m,re.M).start()
m=m[:k]+f'- v{v} {rec}\n'+''.join(f'  - {x}\n' for x in sub)+m[k:]
open(R+'README.md','w').write(m)
print(subprocess.run(['python3','tools/stamp.py'],cwd=R,capture_output=True,text=True).stdout[-300:])
