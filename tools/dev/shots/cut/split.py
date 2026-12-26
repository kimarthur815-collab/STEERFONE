# 2인용 한 화면에서 필살기 컷신: split.py <이름> <1P/2P 탈것> <맵> <화질> <폭x높이> <누가 1|2> <시각들>
import sys, os, time, json
name, ks, mp, q, wh, who, ts = sys.argv[1:8]; W,H=[int(x) for x in wh.split('x')]; port='8127'; os.environ['PORT']=port; sys.path.insert(0,'/home/claude/work/hunt'); sys.path.insert(0,'/home/claude/work')
import h; h.PORT=port
import bf; from bf import *
UJS=open('/home/claude/work/ult/u.js').read(); OUT='/home/claude/work/cut/out/'; k1,k2=ks.split('/'); TS=[float(x) for x in ts.split(',')]
with sync_playwright() as p:
    b=launch(p); errs=[]; F=[]
    ctx=b.new_context(locale='ko-KR', storage_state=h.seen({'steerfone.level':'easy'}), viewport={'width':W,'height':H}); g=ctx.new_page(); g.set_default_timeout(900000); g.route(lambda u: not (u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:')), lambda r: r.abort()); g.on('pageerror', lambda e: errs.append(str(e)[:400])); g.on('console', lambda m: m.type=='error' and 'ERR_' not in m.text and 'PeerJS' not in m.text and errs.append(m.text[:300]))
    g.goto(f'http://127.0.0.1:{port}/index.html?peer=127.0.0.1:9000&q={q}&map={mp}', wait_until='domcontentloaded'); g.wait_for_function("window.__sf && window.__sf.ready"); g.evaluate("document.querySelector('#lbMain .kb').click()"); time.sleep(.5); g.evaluate("() => { __sf.TEST.manual = true; __sf.TEST.rdt = 1/30; }"); g.evaluate(bf.JS); g.evaluate(UJS); g.evaluate("BF.step(4, {idle:true})")
    print(g.evaluate(START, {'mode':'split','set':{'car':k1,'car2':k2,'laps':2},'map':mp})); g.evaluate("() => { BF.step(900, { idle: true, until: () => __sf.mode === 'race' }); U.run(30 * 5); }")
    print(g.evaluate("() => [__sf.car.kind, __sf.others.map((c) => [c.kind, !!c.p2]), document.body.className]"))
    PUT="""() => { const S = __sf, T = S.track, L = T.length, N = T.count; let best = 0, bv = 1e9; const st = Math.round(10 / T.seg), M = Math.round(300 / T.seg); for (let i = 0; i < N; i += st) { let v = 0; for (let k = 0; k < M; k += st) { const a = (i + k) % N, d = (a + st) % N; v += Math.abs(T.tx[a] * T.ty[d] - T.ty[a] * T.tx[d]); } if (T.gap) { const g = ((T.gap[0] - T.s[i]) % L + L) % L; if (g < 420) v += 9; } if (v < bv) { bv = v; best = i; } } const s0 = T.s[best];
      const put = (e, s, d, u) => { const i = Math.round((((s % L) + L) % L) / T.seg) % N; e.reset(T.x[i] - T.ty[i] * d, T.y[i] + T.tx[i] * d, Math.atan2(T.ty[i], T.tx[i]), T.z[i]); e.hint = i; e.trackS = T.s[i]; e.trackD = d; e.u = u; e.gear = 4; e.ult.g = 0; e.ult.t = 0; e.held = e.thrown = null; }; put(S.car, s0, -1.2, 40); S.others.forEach((e, k) => put(e, s0 + (e.p2 ? 14 : 50 + k * 20), e.p2 ? 2.2 : -2, 40)); }"""
    g.evaluate(PUT)
    def ti(n):
        if n>2: g.evaluate(f"U.fine({n-2})")
        g.evaluate(f"U.go({min(2,n)}, {{dt: 1/60}})")
    ti(20); g.evaluate("(w) => { const S = __sf, c = w === '1' ? S.car : S.others.find((e) => e.p2); c.ult.g = 1; c.ult.req = true; }", who); done=0
    for x in TS:
        ti(max(1,round((x-done)*60))); done=x; f=f'{OUT}{name}-{len(F):02d}.jpg'; g.screenshot(path=f,type='jpeg',quality=90,timeout=600000); F.append(f)
        print(x, json.dumps(g.evaluate("() => { const S = __sf, p2 = S.others.find((e) => e.p2); return ['1P', Math.round(S.car.kmh), '2P', Math.round(p2.kmh), 'slots', S.UCUT.slot.map((c) => c && +c.t.toFixed(2)), 'slow', S.UCUT.slow.length, document.body.className]; }")), flush=True)
    print(errs[:5]); b.close()
import cv2, numpy as np
im=[cv2.resize(cv2.imread(f),(960,round(960*H/W)),interpolation=cv2.INTER_AREA) for f in F]
while len(im)%2: im.append(np.zeros_like(im[0]))
cv2.imwrite(f'{OUT}{name}.jpg', np.vstack([np.hstack(im[i:i+2]) for i in range(0,len(im),2)]),[cv2.IMWRITE_JPEG_QUALITY,88])
