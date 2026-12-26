# 두 화면 온라인: 방장이 필살기를 켬 → 친구 화면도 같이 느려지는지, 끝난 뒤 자리와 시계가 맞는지
import sys; KH,KG,MP=sys.argv[1:4]; sys.path.insert(0,'/home/claude/work/hunt'); sys.argv=['x',KH+'/'+KG,MP]
import os
src=open('/home/claude/work/hunt/o1.py').read().replace('8127', os.environ.get('OPORT','8127')); i=src.index("        t0 = time.time(); worst = 0; log = []")
body=src[:i]+'''
        for k in range(260):
            for g in (H, G): g.evaluate("() => { BF.step(3, { wild: 0 }); }")
            if H.evaluate("__sf.race ? __sf.race.time : -1") > 2.5: break
            time.sleep(.004)
        both=lambda m,o='{ idle: true }': [ (g.evaluate(f"() => BF.step({m}, {o})")) for g in (H, G)]
        PUT = """([ahead, d]) => { const S = __sf, T = S.track, c = S.car, L = T.length, s0 = 900 + ahead, i = Math.round(s0 / T.seg) % T.count; c.reset(T.x[i] - T.ty[i] * d, T.y[i] + T.tx[i] * d, Math.atan2(T.ty[i], T.tx[i]), T.z[i]); c.hint = i; c.trackS = T.s[i]; c.trackD = d; c.u = 36; c.gear = 4; }"""
        for g, a, d in ((H, 0, -2), (G, 26, 2)): g.evaluate(PUT, [a, d])
        for k in range(12): both(1, '{ wild: 0 }'); time.sleep(.02)
        see = "() => { const S = __sf, c = S.car, r = S.others.find((e) => e.remote && e.meta && e.meta.id[0] === 'p'); return { t: +S.race.time.toFixed(2), slow: S.UCUT ? S.UCUT.slow.length : -1, cam: !!(S.UCUT && S.UCUT.slot[0]), gone: r ? [r.gone, !!r.out, r.dmg.dead, !!r.held, !!r.thrown, r.net ? r.net.length ?? Object.keys(r.net).length : -1, +(r.u || 0).toFixed(1)] : 0, s: +c.trackS.toFixed(1), out: !!c.out, p: [c.x, c.y], q: r ? [r.x, r.y] : [0, 0], ult: +(c.ult.t || 0).toFixed(1), rult: r && r.ult ? +(r.ult.t || 0).toFixed(1) : -1, kmh: Math.round(c.kmh) }; }"
        print('앞', H.evaluate(see), G.evaluate(see)); H.evaluate("() => { __sf.car.ult.g = 1; __sf.car.ult.req = true; }"); out = []; t0 = [g.evaluate("__sf.race.time") for g in (H, G)]
        for k in range(80):
            both(2, '{ wild: 0 }'); time.sleep(.02)
            if k % 5 == 4: out.append((k + 1, H.evaluate(see), G.evaluate(see)))
        for n, a, b in out: print(' ', n * 2, 'H', [a[k] for k in ('t','slow','cam','out','ult','rult','kmh')], '|', 'G', [b[k] for k in ('t','slow','cam','out','ult','rult','kmh')], '| 방장 차 차이', round(((a['p'][0]-b['q'][0])**2+(a['p'][1]-b['q'][1])**2)**.5, 1), '친구 차 차이', round(((b['p'][0]-a['q'][0])**2+(b['p'][1]-a['q'][1])**2)**.5, 1))
        t1 = [g.evaluate("__sf.race.time") for g in (H, G)]; print('흐른 시간', round(t1[0] - t0[0], 2), round(t1[1] - t0[1], 2)); print('오류', errs[:6]); break
    b.close()
'''
exec(compile(body,'online','exec'))
