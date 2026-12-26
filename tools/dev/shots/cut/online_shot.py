# 두 화면 온라인: 방장이 필살기를 켬 → 친구 화면도 같이 느려지는지, 끝난 뒤 자리와 시계가 맞는지
import sys; KH,KG,MP=sys.argv[1:4]; sys.path.insert(0,'/home/claude/work/hunt'); sys.argv=['x',KH+'/'+KG,MP]
import os
src=open('/home/claude/work/hunt/o1.py').read().replace('8127', os.environ.get('OPORT','8127')); i=src.index("        t0 = time.time(); worst = 0; log = []")
src=src.replace("q='min', mp=mp, w=480, h=270","q='low', mp=mp, w=844, h=390"); i=src.index("        t0 = time.time(); worst = 0; log = []")
body=src[:i]+'''
        for k in range(260):
            for g in (H, G): g.evaluate("() => { BF.step(3, { wild: 0 }); }")
            if H.evaluate("__sf.race ? __sf.race.time : -1") > 2.5: break
            time.sleep(.004)
        both=lambda m,o='{ idle: true }': [ (g.evaluate(f"() => BF.step({m}, {o})")) for g in (H, G)]
        PUT = """([ahead, d]) => { const S = __sf, T = S.track, c = S.car, L = T.length, s0 = 900 + ahead, i = Math.round(s0 / T.seg) % T.count; c.reset(T.x[i] - T.ty[i] * d, T.y[i] + T.tx[i] * d, Math.atan2(T.ty[i], T.tx[i]), T.z[i]); c.hint = i; c.trackS = T.s[i]; c.trackD = d; c.u = 36; c.gear = 4; }"""
        for g, a, d in ((H, 0, -2), (G, 26, 2)): g.evaluate(PUT, [a, d]); g.evaluate('() => { const U = __sf.car.ult; if (U.t > 0) U.t = 0.01; }')
        for k in range(12): both(1, '{ idle: true }'); time.sleep(.02)
        see = "() => { const S = __sf, c = S.car, r = S.others.find((e) => e.remote && e.meta && e.meta.id[0] === 'p'); return { t: +S.race.time.toFixed(2), slow: S.UCUT ? S.UCUT.slow.length : -1, cam: !!(S.UCUT && S.UCUT.slot[0]), gone: r ? [r.gone, !!r.out, r.dmg.dead, !!r.held, !!r.thrown, r.net ? r.net.length ?? Object.keys(r.net).length : -1, +(r.u || 0).toFixed(1)] : 0, s: +c.trackS.toFixed(1), out: !!c.out, p: [c.x, c.y], q: r ? [r.x, r.y] : [0, 0], ult: +(c.ult.t || 0).toFixed(1), rult: r && r.ult ? +(r.ult.t || 0).toFixed(1) : -1, kmh: Math.round(c.kmh) }; }"
        print('앞', H.evaluate(see), G.evaluate(see)); H.evaluate("() => { __sf.car.ult.g = 1; __sf.car.ult.req = true; }"); out = []; t0 = [g.evaluate("__sf.race.time") for g in (H, G)]
        for g in (H, G): g.evaluate('(s) => { window.__ujs = s; }', open('/home/claude/work/ult/u.js').read())
        for k in range(20):
            both(2, '{ idle: true }'); time.sleep(.03)
            if k in (4, 9, 11, 13, 15):
                for g, nm in ((H, 'H'), (G, 'G')): g.evaluate("() => { if (!window.U) { (0, eval)(window.__ujs); U.T = Math.max(U.T, BF.T); } U.real(1, 1 / 60); }"); print(k, nm, g.evaluate("() => { const S = __sf, c = S.car, C = S.UCUT.slot[0], cam = S.world.camera, q = cam.position, V = S.world.player && S.world.player.group ? S.world.player.group.position : null; return JSON.stringify({ t: C && +C.t.toFixed(2), back: C && +C.back.toFixed(2), n: C && C.n, s: +c.trackS.toFixed(1), d: +c.trackD.toFixed(1), fov: +cam.fov.toFixed(0), dist: +Math.hypot(q.x - c.x, -q.z - c.y).toFixed(1), z: +q.y.toFixed(1), cz: +c.z.toFixed(1), kmh: Math.round(c.kmh), out: !!c.out, ult: +c.ult.t.toFixed(2), T: [BF.T, U.T].map(Math.round), mode: S.mode, film: !!S.world.film, fs: S.world.film ? (() => { const f = S.world.film(S.world); return f && { fov: f.fov, D: f.dof, pos: f.pos.map(Math.round) }; })() : 0, me: [c.x, c.z, -c.y].map(Math.round), asp: +cam.aspect.toFixed(2) }); }")); g.screenshot(path=f'/home/claude/work/cut/out/on-{nm}-{k}.jpg', type='jpeg', quality=88)
        print('오류', errs[:6]); break
    b.close()
'''
exec(compile(body,'online','exec'))
