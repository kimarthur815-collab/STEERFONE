"""화면 시험 준비: 게임을 열고 한 프레임씩 넘길 수 있게 함 (이 폴더에서 import boot).
   먼저 tools/dev/snap.sh 로 복사본을 8125에 띄움. g.evaluate("step(30,1)") = 30프레임 진행하고 마지막 1장만 그림 · window.__sf = 게임 상태
   boot(p, 그래픽 min|low|mid|high, 맵 coast|circuit|desert|winter, 폭, 높이, 탈것 sport|classic|horse|runner|sled|rc)"""
import sys,time,json
from playwright.sync_api import sync_playwright
from PIL import Image
import os
PORT=os.environ.get('PORT','8125')
def boot(p,q='mid',mp='coast',w=1280,h=720,car='sport',extra='',touch=False,dpr=1):
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run','--disable-default-apps'])
    g=b.new_context(locale='ko-KR', viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch,device_scale_factor=dpr).new_page()
    g.route(lambda u:not(u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:')),lambda r:r.abort())
    g.add_init_script(f"localStorage.setItem('steerfone.tut','1');localStorage.setItem('steerfone.ctrlSeen','btn,tilt,manual');if(!localStorage.getItem('steerfone.car'))localStorage.setItem('steerfone.car','{car}')")
    g.on('console',lambda m:m.type=='error' and 'Failed to load' not in m.text and 'PeerJS' not in m.text and 'peerjs' not in m.text and print('C',m.text[:400]));g.on('pageerror',lambda e:print('E',str(e)[:800]))
    g.goto(f'http://127.0.0.1:{PORT}/index.html?q={q}&map={mp}{extra}',wait_until='domcontentloaded');g.wait_for_function("window.__sf&&window.__sf.net",timeout=90000)
    g.wait_for_function("__sf.world.horseKit&&__sf.world.classicKit&&__sf.world.riderKit",timeout=90000)
    g.evaluate("""()=>{const S=__sf;S.TEST.rdt=1/30;S.world.dyn.frame=()=>{};S.world.dyn.i=0;S.world.resize();S.TEST.manual=true;window.T0=performance.now();const R=S.world.render.bind(S.world);window.R=R;
      window.step=(n,draw=1)=>{for(let k=0;k<n;k++){S.world.render=(k>=n-draw)?R:()=>{S.world._frameNo=(S.world._frameNo||0)+1;S.world.time+=1/30};S.frame(window.T0+=1000/30)}S.world.render=R}}""")
    time.sleep(.3);return b,g
