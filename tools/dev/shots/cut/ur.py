# 진짜 레이스에서 필살기를 켬 (한 번 열어서 여러 탈것): ur.py <이름> <탈것들> <맵> <화질> <폭x높이> <시각들(진짜 초)|탈것=…;탈것=…> [touch] [dpr=] [cols=] [cell=] [spot=코스 비율] [act=탈것:초(한 번 더 누름)] [split] [v=빠르기]
import sys, os, time, json
name, kinds, mp, q, wh, ts = sys.argv[1:7]; A=sys.argv[7:]; foe='sport'; W,H=[int(x) for x in wh.split('x')]; port='8127'; os.environ['PORT']=port; sys.path.insert(0,'/home/claude/work/hunt'); sys.path.insert(0,'/home/claude/work')
import h; h.PORT=port
import bf; from bf import *
opt=lambda k,d: next((a[len(k)+1:] for a in A if a.startswith(k+'=')), d); touch='touch' in A; UJS=open('/home/claude/work/ult/u.js').read(); OUT='/home/claude/work/cut/out/'; KS=kinds.split(','); TT=dict((p.split('=')[0],[float(x) for x in p.split('=')[1].split(',')]) for p in ts.split(';')) if '=' in ts else {k:[float(x) for x in ts.split(',')] for k in KS}; ACT=dict((a.split(':')[0],float(a.split(':')[1])) for a in opt('act','').split(',') if a)
with sync_playwright() as p:
    b=launch(p); errs=[]; t=time.time(); F=[]
    ctx=b.new_context(locale='ko-KR', storage_state=h.seen({'steerfone.level':'easy','steerfone.steer':'btn'}), viewport={'width':W,'height':H}, device_scale_factor=float(opt('dpr','1')), has_touch=touch, is_mobile=touch); g=ctx.new_page(); g.set_default_timeout(900000); g.route(lambda u: not (u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:')), lambda r: r.abort()); g.on('pageerror', lambda e: errs.append(str(e)[:400])); g.on('console', lambda m: m.type=='error' and 'ERR_' not in m.text and 'PeerJS' not in m.text and errs.append(m.text[:300]))
    g.goto(f'http://127.0.0.1:{port}/index.html?peer=127.0.0.1:9000&q={q}&map={mp}&ais={foe},{foe},sport', wait_until='domcontentloaded'); g.wait_for_function("window.__sf && window.__sf.ready")
    g.evaluate("document.getElementById('soloBtnMode').click()" if touch else "document.querySelector('#lbMain .kb').click()"); time.sleep(.5); g.evaluate("() => { __sf.TEST.manual = true; __sf.TEST.rdt = 1/30; }"); g.evaluate(bf.JS); g.evaluate(UJS); g.evaluate("BF.step(4, {idle:true})")
    g.evaluate(START, {'mode':'race','set':{'car':opt('car','classic'),'laps':2},'map':mp}); g.evaluate("() => { BF.step(900, { idle: true, until: () => __sf.mode === 'race' }); U.run(30 * 5); }")
    PUT="""([spot, V]) => { const S = __sf, T = S.track, c = S.car, N = T.count, L = T.length; let s0 = +spot * L; if (!(spot > 0)) { let best = 0, bv = 1e9; const st = Math.round(10 / T.seg), M = Math.round(300 / T.seg); for (let i = 0; i < N; i += st) { let v = 0; for (let k = 0; k < M; k += st) { const a = (i + k) % N, d = (a + st) % N; v += Math.abs(T.tx[a] * T.ty[d] - T.ty[a] * T.tx[d]) + Math.abs(T.z[d] - T.z[a]) * 0.02; } if (T.gap) { const g = ((T.gap[0] - T.s[i]) % L + L) % L; if (g < 420) v += 9; } if (T.tunnel && T.s[i] > T.tunnel[0] - 300 && T.s[i] < T.tunnel[1]) v += 5; if (v < bv) { bv = v; best = i; } } s0 = T.s[best]; }
      const put = (e, s, d, u) => { const i = Math.round((((s % L) + L) % L) / T.seg) % N; e.reset(T.x[i] - T.ty[i] * d, T.y[i] + T.tx[i] * d, Math.atan2(T.ty[i], T.tx[i]), T.z[i]); e.hint = i; e.trackS = T.s[i]; e.trackD = d; e.u = u; e.gear = 4; if (e.boostReset) e.boostReset(0.6); if (e.ult) { e.ult.g = 0; e.ult.t = 0; } e.held = e.thrown = null; e.dmg.revive(); }; put(c, s0, -1.0, V); const G = [[30, 1.6], [52, -2.4], [78, 1.2]]; S.others.forEach((e, k) => put(e, s0 + G[k % 3][0], G[k % 3][1], V * 0.95)); return Math.round(s0); }"""
    ST="(() => { const S = __sf, c = S.car, u = c.ult; return [S.car.kind, u.t > 0 ? +(S.ULT ? 0 : u.t).toFixed(2) : 0, 'kmh', Math.round(c.kmh), 'd', +c.trackD.toFixed(1), 'fov', +S.world.camera.fov.toFixed(0)].concat(S.UCUT.slot[0] ? ['cut', +S.UCUT.slot[0].t.toFixed(2), 'w', S.UCUT.slot[0].w && S.UCUT.slot[0].w.map((x) => +x.toFixed(1)), 's', +c.trackS.toFixed(1), 'side', S.UCUT.slot[0].side] : [], c.volt ? ['vt', +c.volt.t.toFixed(3), 'ph', c.volt.ph, 'boomS', c.boomS] : []); })()"
    def ti(n):
        if n>2: g.evaluate(f"U.fine({n-2})")
        g.evaluate(f"U.go({min(2,n)}, {{dt: 1/60}})")
    for kd in KS:
        g.evaluate("(k) => { const S = __sf; if (S.car.kind !== k) { S.car.kind = k; S.world.setPlayerKind(k); } }", kd)
        for _ in range(100):
            if not g.evaluate("(k) => __sf.world.missing([k]).length", kd): break
            time.sleep(.2)
        g.evaluate("() => { const S = __sf, V = S.world.ultV; if (V) V.clear(); S.track.frost = null; for (const c of [S.car, ...S.others]) { if (c.ult) { c.ult.t = 0; c.ult.k = null; } c.rush = c.bomb = c.raid = c.volt = c.herd = c.fire = null; c.burnT = c.burnK = 0; } }");
        g.evaluate(PUT, [float(opt('spot','0')), float(opt('v','42'))]); ti(24); opt('js','') and g.evaluate('() => { '+opt('js','')+' }'); g.evaluate("() => { __sf.car.ult.g = 1; __sf.car.ult.req = true; }"); done=0.0; ag=ACT.get(kd,-1); n0=len(F)
        for x in TT[kd]:
            if ag>=0 and x>ag>=done: ti(max(1,round((ag-done)*60))); g.evaluate("() => { const c = __sf.car; if (c.kind === 'classic') c.armReq = true; else c.ult.req = true; }"); done=ag; ag=-1
            ti(max(1,round((x-done)*60))); done=x; f=f'{OUT}{name}-{kd}-{len(F)-n0:02d}.jpg'; g.screenshot(path=f,type='jpeg',quality=90,timeout=600000); F.append(f); print(kd, x, json.dumps(g.evaluate(ST)), round(time.time()-t), g.evaluate("document.body.className + ' ' + __sf.menu.gearbox") if opt('cls','') else '', flush=True)
        ti(10)
    print(errs[:5]); b.close()
import cv2, numpy as np
c=int(opt('cols','3')); w=int(opt('cell','640')); im=[cv2.resize(cv2.imread(f),(w,round(w*H/W)),interpolation=cv2.INTER_AREA) for f in F]
while len(im)%c: im.append(np.zeros_like(im[0]))
cv2.imwrite(f'{OUT}{name}.jpg', np.vstack([np.hstack(im[i:i+c]) for i in range(0,len(im),c)]),[cv2.IMWRITE_JPEG_QUALITY,88])
