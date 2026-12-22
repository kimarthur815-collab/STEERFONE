"""그림 없이 장면을 돌려 값만: sim.py 맵 장면 'JS 식(F → 값)' [매 몇 장]"""
import os as _os
D=_os.path.dirname(_os.path.abspath(__file__))+'/'; ROOT=_os.path.abspath(D+'../../..')+'/'; OUT=_os.environ.get('PROMO','/tmp/promo_v')+'/'; _os.makedirs(OUT,exist_ok=True)
import sys,json
from playwright.sync_api import sync_playwright
mp,sh,ex=sys.argv[1:4]; ev=int(sys.argv[4]) if len(sys.argv)>4 else 3
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-first-run'])
    g=b.new_context(locale='ko-KR', viewport={'width':320,'height':180}).new_page(); g.set_default_timeout(300000)
    g.route(lambda u:not(u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:')),lambda r:r.abort())
    g.add_init_script("""localStorage.setItem('steerfone.tut','1');localStorage.setItem('steerfone.ctrlSeen','btn,tilt,manual');localStorage.setItem('steerfone.ruleSeen','1');window.__seed=1;Math.random=()=>{let s=window.__seed=(window.__seed+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}""")
    g.on('pageerror',lambda e:print('E',str(e)[:800]))
    g.goto(f'http://127.0.0.1:8126/index.html?q=min&map={mp}',wait_until='domcontentloaded'); g.wait_for_function("window.__sf&&window.__sf.net&&window.__fx")
    g.wait_for_function("__sf.world.horseKit&&__sf.world.classicKit&&__sf.world.riderKit&&__sf.world.bikeKit&&__sf.world.bitKit&&__sf.world.runKit&&__sf.world.sledKit&&__sf.world.rcKit")
    g.evaluate("""()=>{const S=__sf;S.TEST.rdt=1/30;S.world.dyn.frame=()=>{};S.world.dyn.i=0;S.world.resize();S.TEST.manual=true;window.T0=performance.now();window.R=S.world.render.bind(S.world);for(let k=0;k<12;k++){S.world.render=()=>{};S.frame(window.T0+=1000/30)}S.world.render=window.R;document.querySelector('#lbMain .kb').click()}""")
    g.evaluate("()=>{window.DUR=%s}"%open(OUT+'dur.json').read())
    for f in ('film.js','shots.js'): g.add_script_tag(content=open(D+f).read())
    g.evaluate("filmInit()"); g.evaluate("filmPhone()"); g.evaluate(f"()=>{{window.simEx=({ex})}}")
    for s in sh.split(','):
        n=g.evaluate(f"F.begin('{s}')"); print('==',s,n)
        for t,v in g.evaluate("F.pre"): print('  pre',t,json.dumps(v,ensure_ascii=False))
        for k in range(n):
            g.evaluate("F.frame(false)")
            if k%ev==0: print(k,round(g.evaluate("F.t"),3),json.dumps(g.evaluate(f"({ex})(F)"),ensure_ascii=False))
    b.close()
