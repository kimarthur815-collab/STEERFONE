"""촬영: python3 film.py <맵> <장면,장면> [--q high] [--w 1920 --h 1080] [--every 1] [--out out] [--only 0,30,60] [--mp4]"""
import os as _os
D=_os.path.dirname(_os.path.abspath(__file__))+'/'; ROOT=_os.path.abspath(D+'../../..')+'/'; OUT=_os.environ.get('PROMO','/tmp/promo_v')+'/'; _os.makedirs(OUT,exist_ok=True)
import sys,time,json,base64,argparse,os,subprocess
from playwright.sync_api import sync_playwright
A=argparse.ArgumentParser(); A.add_argument('map'); A.add_argument('shots'); A.add_argument('--q',default='high'); A.add_argument('--w',type=int,default=1080); A.add_argument('--h',type=int,default=1920); A.add_argument('--every',type=int,default=1); A.add_argument('--out',default='out'); A.add_argument('--only',default=''); A.add_argument('--mp4',action='store_true'); A.add_argument('--port',default='8126'); A.add_argument('--car',default='sport'); A.add_argument('--part',default='')  # --part 115-228: 앞부분은 작게 그려 밝기만 맞추고 이만큼만 찍음 (둘로 나눠 찍을 때)
a=A.parse_args(); O=a.out if a.out[0]=='/' else OUT+a.out; os.makedirs(O,exist_ok=True)
t0=time.time()
def log(*x): print(round(time.time()-t0,1),*x,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run','--disable-default-apps'])
    g=b.new_context(locale='ko-KR', viewport={'width':a.w,'height':a.h},device_scale_factor=1).new_page(); g.set_default_timeout(600000)
    g.route(lambda u:not(u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:')),lambda r:r.abort())
    g.add_init_script("""localStorage.setItem('steerfone.tut','1');localStorage.setItem('steerfone.ctrlSeen','btn,tilt,manual');localStorage.setItem('steerfone.ruleSeen','1');localStorage.setItem('steerfone.car','%s');window.__seed=1;Math.random=()=>{let s=window.__seed=(window.__seed+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}"""%a.car)
    g.on('console',lambda m:m.type=='error' and 'Failed to load' not in m.text and 'eer' not in m.text and print('C',m.text[:400])); g.on('pageerror',lambda e:print('E',str(e)[:800]))
    g.goto(f'http://127.0.0.1:{a.port}/index.html?q={a.q}&map={a.map}',wait_until='domcontentloaded'); g.wait_for_function("window.__sf&&window.__sf.net&&window.__fx",timeout=120000)
    g.wait_for_function("__sf.world.horseKit&&__sf.world.classicKit&&__sf.world.riderKit&&__sf.world.bikeKit&&__sf.world.bitKit&&__sf.world.runKit&&__sf.world.sledKit&&__sf.world.rcKit",timeout=120000)
    g.evaluate("""()=>{const S=__sf;S.TEST.rdt=1/30;S.world.dyn.frame=()=>{};S.world.dyn.i=0;S.world.resize();S.TEST.manual=true;window.T0=performance.now();window.R=S.world.render.bind(S.world);
      for(let k=0;k<12;k++){S.world.render=()=>{S.world._frameNo=(S.world._frameNo||0)+1;S.world.time+=1/30};S.frame(window.T0+=1000/30)}S.world.render=window.R;document.querySelector('#lbMain .kb').click()}""")
    g.add_style_tag(content="body:not(.filmhud) :is(#hud,#lobby,#menu,#fade,#ver){visibility:hidden!important} body.filmhud :is(#tip,.note,#notes,.react,#menuBtn,#ver){display:none!important} body.filmhud #conn{visibility:hidden!important}")
    g.evaluate("()=>{window.DUR=%s}"%open(OUT+'dur.json').read())
    for f in ('film.js','shots.js'): g.add_script_tag(content=open(D+f).read())
    g.evaluate("filmInit()"); g.evaluate("filmPhone()"); log('ready')
    for s in a.shots.split(','):
        n=g.evaluate(f"F.begin('{s}')"); hud=g.evaluate("!!F.shot.hud"); only=[int(x) for x in a.only.split(',')] if a.only else None; log(s,'frames',n)
        lo,hi=(int(x) for x in a.part.split('-')) if a.part else (0,n-1); sfx=f'_{lo:03d}' if a.part else ''; big=True
        if lo>0: g.set_viewport_size({'width':270,'height':480}); g.wait_for_timeout(300); g.evaluate("__sf.world.resize()"); big=False; g.evaluate('F._fov=0')
        ff=None; tmp=f'{O}/{s}{sfx}.part.mp4'
        if a.mp4: ff=subprocess.Popen(['ffmpeg','-y','-v','error','-f','image2pipe','-framerate',str(30/a.every),'-c:v','mjpeg','-i','-','-c:v','libx264','-crf','13','-preset','veryfast','-pix_fmt','yuv420p','-r','30',tmp],stdin=subprocess.PIPE)
        g.evaluate("F.warm()")
        for k in range(n):
            if g.evaluate("!!F.shot.before"): g.evaluate(f"F.shot.before({k},F)")
            if not big and k>=lo-1: g.set_viewport_size({'width':a.w,'height':a.h}); g.wait_for_timeout(300); g.evaluate("()=>{const m=__sf.world.post.meter,s=m.snap;__sf.world.resize();__sf.world.post.meter.snap=s;F._fov=0}"); big=True
            if k>hi: break
            if k<lo:
                g.evaluate("F.frame(true,0.3)"); continue
            dr=(k in only) if only is not None else k%a.every==0
            u=g.evaluate(f"F.frame({'true' if dr else 'false'})")
            if not dr: continue
            j=base64.b64decode(u.split(',')[1]) if u else g.screenshot(type='jpeg',quality=92)
            if ff: ff.stdin.write(j)
            else: open(f'{O}/{s}_{k:04d}.jpg','wb').write(j)
            if only is not None and k>=max(only): break
        if ff:
            ff.stdin.close(); ok=ff.wait()==0
            if ok: os.replace(tmp,f'{O}/{s}{sfx}.mp4')
            log(s,'done' if ok else 'FAILED')
        if hi==n-1: json.dump(g.evaluate("({log:F.log,loops:F.loops,info:F.info||null})"),open(f'{O}/{s}.json','w'))
    b.close()
