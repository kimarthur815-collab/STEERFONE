"""폰 장면: 프레임마다의 핸들 각·속도·게이지로 진짜 폰 화면(phone.html)을 찍어 둠 → /tmp/steerfone-film/ph/<장면>_<프레임>.png"""
import os as _os
D=_os.path.dirname(_os.path.abspath(__file__))+'/'; ROOT=_os.path.abspath(D+'../..')+'/'; OUT=_os.environ.get('PROMO','/tmp/promo')+'/'; _os.makedirs(OUT,exist_ok=True)
import sys,json,subprocess,os
from playwright.sync_api import sync_playwright
O='/tmp/steerfone-film/ph/'; os.makedirs(O,exist_ok=True)
def state(mp,sh):
    ex="(F)=>[F._dg*%s,F.S.car.kmh,F.S.car.boost.g*100]"%sys.argv[1]
    r=subprocess.run(['python3',D+'sim.py',mp,sh,ex,'1'],capture_output=True,text=True,timeout=400).stdout
    o={}
    for l in r.splitlines():
        p=l.split(' ',2)
        if len(p)==3 and p[0].isdigit(): o[int(p[0])]=json.loads(p[2])
    return o
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-first-run'])
    g=b.new_context(locale='ko-KR', viewport={'width':844,'height':390},device_scale_factor=2,has_touch=True,is_mobile=True).new_page()
    g.route(lambda u:not(u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:')),lambda r:r.abort())
    g.goto('http://127.0.0.1:8126/phone.html'); g.wait_for_timeout(1500)
    g.add_style_tag(content="#center .phud *{transition:none!important;animation:none!important} #wheel{transition:none!important} .pedal{transition:none!important} #ver{display:none!important}")
    g.evaluate("""()=>{for(const s of document.querySelectorAll('#stage>section'))s.hidden=s.id!=='pad';const $=(i)=>document.getElementById(i);$('status2').textContent='연결됨';const h=document.querySelector('#center .phud');h.hidden=false;document.getElementById('gas').classList.add('on');
      window.st=(a,v,q,r)=>{h.querySelector('.ph-r').innerHTML='<b>'+r+'</b><small>/4</small>';h.querySelector('.ph-v b').textContent=Math.round(v);h.querySelector('.ph-g i b').style.width=q+'%';h.querySelector('.ph-g em').textContent=Math.round(q);$('wheel').style.transform=`rotate(${a.toFixed(1)}deg)`;const n=Math.round(a);$('deg').textContent=`${n>0?'오른쪽 ':n<0?'왼쪽 ':''}${Math.abs(n)}°`}}""")
    for mp,sh,r in (('coast','p1',2),('winter','p2',1)):
        s=state(mp,sh); print(sh,len(s),s.get(0),s.get(30))
        for k,(a,v,q) in s.items(): g.evaluate(f"st({a},{v},{max(8,min(100,q))},{r})"); g.screenshot(path=f'{O}{sh}_{k}.png')
    b.close()
