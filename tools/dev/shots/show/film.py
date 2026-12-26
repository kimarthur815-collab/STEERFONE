# 미리 보기 장면 찍기: film.py <이름> <탈것,…> <맵> <화질> <폭x높이> <시각,시각…(켠 뒤 초, 장면 시계)> [touch] [dpr=1] [sheet=열수]
import sys, os, time, json
name, kinds, mp, q, wh, ts = sys.argv[1:7]; A=sys.argv[7:]; W,H=[int(x) for x in wh.split('x')]; TM={a.split('=')[0]:[float(x) for x in a.split('=')[1].split(',')] for a in ts.split(';')} if '=' in ts else {k:[float(x) for x in ts.split(',')] for k in kinds.split(',')}
port=os.environ.get('PORTQ','8127'); os.environ['PORT']=port; sys.path.insert(0,'/home/claude/work')
import h; h.PORT=port
from h import *
touch='touch' in A; opt=lambda k,d: next((a[len(k)+1:] for a in A if a.startswith(k+'=')), d); OUT='/home/claude/work/show/'
JS="""() => { const S = __sf, W = () => S.world; S.TEST.manual = true; S.TEST.rdt = 1 / 60; let T = performance.now();
  const stub = (on) => { const w = W(); if (on && !w._st) { w._st = 1; w.render = () => { w._frameNo = (w._frameNo || 0) + 1; w.time += 1 / 60; }; } else if (!on && w._st) { delete w._st; delete w.render; } };
  window.FL = { go(n, real) { for (let i = 0; i < n; i++) { stub(!(real && i >= n - real)); S.frame(T += 1000 / 60); } }, a: () => (S.USH.s ? S.USH.s.a : S.USH.ph ? -99 : 99), to(a, real = 2, most = 1200) { let i = 0; stub(true); while (FL.a() < a - real / 60 && i++ < most) S.frame(T += 1000 / 60); FL.go(real, real); return [+FL.a().toFixed(2), S.USH.ph, S.USH.s ? S.USH.s.cut : -1]; } }; return 1; }"""
with sync_playwright() as p:
    b=launch(p); errs=[]; t=time.time()
    ctx=b.new_context(locale='ko-KR', storage_state=h.seen({'steerfone.steer':'btn'}), viewport={'width':W,'height':H}, device_scale_factor=float(opt('dpr','1')), has_touch=touch, is_mobile=touch); g=ctx.new_page(); g.set_default_timeout(600000)
    g.route(lambda u: not (u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:')), lambda r: r.abort()); g.on('pageerror', lambda e: errs.append(str(e)[:500])); g.on('console', lambda m: m.type=='error' and 'ERR_' not in m.text and 'PeerJS' not in m.text and errs.append(m.text[:300]))
    g.goto(f'http://127.0.0.1:{port}/index.html?peer=127.0.0.1:9000&q={q}&map={mp}', wait_until='domcontentloaded'); g.wait_for_function("window.__sf && window.__sf.ready")
    if touch: g.evaluate("document.getElementById('soloBtnMode').click()")
    else: g.eval_on_selector('#lbMain .kb','b => b.click()')
    g.wait_for_function("__sf.mode === 'menu'"); g.evaluate("document.getElementById('startBtn').click()"); g.wait_for_function('__sf.PK.on'); time.sleep(1.0)
    files=[]
    for k in kinds.split(','):
        g.evaluate(JS); g.evaluate("(k) => __sf.PK.pick(k)", k)
        for _ in range(80):
            if g.evaluate("(k) => { FL.go(6, 0); const P = __sf.PK.stage; return P.kind === k && P.light >= 1 && !P.next && !P.wait; }", k): break
            time.sleep(.1)
        g.evaluate("__sf.PK.ult()"); g.evaluate("FL.go(16, 0)"); g.wait_for_function('!__sf.USH.hold')
        for i,a in enumerate(TM[k]):
            r=g.evaluate("(a) => FL.to(a)", a); f=f'{OUT}{name}-{k}-{i:02d}.jpg'; g.screenshot(path=f, type='jpeg', quality=88, timeout=600000); files.append(f); print(k, a, r, g.evaluate("(() => { const S = __sf, c = S.car; return [S.UCUT.slot[0] ? [+S.UCUT.slot[0].t.toFixed(2), S.UCUT.slot[0].D.shots.length, S.UCUT.slot[0].c.kind] : 0, S.UCUT.slow.length, c.ult.n, [...S.UCUT.was.values()][0], Math.round(c.kmh), +(c.trackD||0).toFixed(1), S.others.map((o) => [Math.round(((o.trackS - c.trackS + S.track.length * 1.5) % S.track.length) - S.track.length / 2), +(o.trackD||0).toFixed(1), Math.round(o.kmh)])]; })()"), round(time.time()-t), flush=True)
        print('끝', g.evaluate("(() => { FL.to(50, 1, 900); FL.go(40, 1); return [__sf.USH.ph, __sf.PK.on, __sf.PK.live, __sf.mode, __sf.world.pick === __sf.PK.stage]; })()"), errs[:4], flush=True)
    b.close()
import cv2, numpy as np
c=int(opt('sheet','0'))
if c:
    im=[cv2.imread(f) for f in files]; w=int(opt('cell','480')); im=[cv2.resize(x,(w,round(x.shape[0]*w/x.shape[1])),interpolation=cv2.INTER_AREA) for x in im]
    while len(im)%c: im.append(np.zeros_like(im[0]))
    cv2.imwrite(f'{OUT}{name}.jpg', np.vstack([np.hstack(im[i:i+c]) for i in range(0,len(im),c)]), [cv2.IMWRITE_JPEG_QUALITY, 86])
