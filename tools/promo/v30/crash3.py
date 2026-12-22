"""한 자리에서 카메라를 바꿔 가며: crash3.py q "yaw:side:a0:a1:b0:b1:h0:h1:fov:lookh:v" ... """
import sys,base64,io,os
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
D=os.path.dirname(os.path.abspath(__file__))+'/'; q=sys.argv[1]; ims=[]; FR=[int(v) for v in os.environ.get('CF','4,9,12,16,24,36,50,66').split(',')]; P=os.environ.get('CP','404.07:439.45:1.42:tubes').split(':')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-first-run'])
    g=b.new_context(locale='ko-KR',viewport={'width':int(os.environ.get('CW','270')),'height':int(os.environ.get('CH','480'))}).new_page(); g.set_default_timeout(300000)
    g.route(lambda u:not(u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:')),lambda r:r.abort())
    g.add_init_script("localStorage.setItem('steerfone.tut','1');localStorage.setItem('steerfone.ctrlSeen','btn,tilt,manual');localStorage.setItem('steerfone.ruleSeen','1');localStorage.setItem('steerfone.car','sport')")
    g.on('pageerror',lambda e:print('E',str(e)[:500]))
    g.goto(f'http://127.0.0.1:8126/index.html?q={q}&map=city',wait_until='domcontentloaded'); g.wait_for_function("window.__sf&&window.__sf.net&&window.__fx"); g.wait_for_function("__sf.world.horseKit&&__sf.world.classicKit&&__sf.world.riderKit&&__sf.world.bikeKit")
    g.evaluate("""()=>{const S=__sf;S.TEST.rdt=1/30;S.world.dyn.frame=()=>{};S.world.dyn.i=0;S.world.resize();S.TEST.manual=true;window.T0=performance.now();window.R=S.world.render.bind(S.world);for(let k=0;k<12;k++){S.world.render=()=>{};S.frame(window.T0+=1000/30)}S.world.render=window.R;document.querySelector('#lbMain .kb').click()}""")
    g.evaluate("window.DUR={v10:75}"); g.add_script_tag(content=open(D+'film.js').read()); g.add_script_tag(content=open(D+'shots.js').read()); g.evaluate("filmInit()"); g.evaluate("filmPhone()")
    for n,c in enumerate(sys.argv[2:]):
        y,sd,a0,a1,b0,b1,h0,h1,fov,lh,v=(float(x) for x in c.split(':'))
        g.evaluate(f"()=>{{window.CRX={{x:{P[0]},y:{P[1]},h:{P[2]},k:'{P[3]}',d:{os.environ.get('CD','8')},v:{v},yaw:{y},side:{sd}}};window.CAMX=[{a0},{a1},{b0},{b1},{h0},{h1},{fov},{lh}];F.begin('v10');F.warm()}}")
        for k in range(max(FR)+1):
            d=k in FR; u=g.evaluate(f"F.frame({'true' if (d or k>=6) else 'false'},.88)")
            if d: im=Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB'); dr=ImageDraw.Draw(im); dr.rectangle((0,0,60,13),fill=(0,0,0)); dr.text((3,1),f'{n} f{k}',fill=(255,255,0)); ims.append(im)
    b.close()
w,h=ims[0].size; C=len(FR); r=-(-len(ims)//C); k=min(1,1900/(C*w)); w2,h2=int(w*k),int(h*k); S=Image.new('RGB',(C*w2,r*h2))
for i,m in enumerate(ims): S.paste(m.resize((w2,h2),Image.LANCZOS),((i%C)*w2,(i//C)*h2))
S.save('/tmp/promo_v/crash3.jpg',quality=88); print(S.size)
