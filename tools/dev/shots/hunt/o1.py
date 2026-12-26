# 진짜 화면 둘(방장·친구)로 온라인 레이스: 둘 다 필살기를 마구 씀 → 오류·남은 연출·두 화면에서 본 자리 차이
from ubf import *
import ubf; _js = ubf._js
os.environ['PORT'] = '8127'; bf.PORT = '8127'
import h; h.PORT = '8127'; h.BASE = 'http://127.0.0.1:8127/index.html?peer=127.0.0.1:9000'
PAIRS = [x.split('/') for x in sys.argv[1].split(',')]; MP = sys.argv[2]
def ub2(b, errs, name, mp):
    g = h.page(b, errs, name, None, q='min', mp=mp, w=480, h=270); g.set_default_timeout(400000); return g
SETUP = "() => { __sf.TEST.manual = true; __sf.TEST.rdt = 1 / 30; }"
with sync_playwright() as p:
    b = h.launch(p); errs = []; H = ub2(b, errs, '방장', MP); G = ub2(b, errs, '친구', MP); print('켜짐', flush=True)
    h.menu(H, 'online'); h.menu(G, 'online'); H.click('#onCreate'); H.wait_for_function("__sf.online && __sf.online.code"); code = H.evaluate('__sf.online.code'); G.fill('#onCode', code); G.click('#onJoin'); G.wait_for_function("__sf.online.role === 'guest'"); time.sleep(.5); print('방', code, flush=True)
    for n, (a, c) in enumerate(PAIRS):
        for g, k in ((H, a), (G, c)): g.evaluate("(k) => { const e = document.querySelector(`#mCar [data-v=\"${k}\"], [data-car=\"${k}\"]`); __sf.menu.car = k; __sf.online.setCar(k); __sf.car.kind = k; }", k)
        H.evaluate("() => { __sf.menu.laps = 1; __sf.online.set.laps = 1; }") if n == 0 else None
        if n == 0:
            H.click('#startBtn'); time.sleep(1.2)
            for g, k in ((H, a), (G, c)): g.evaluate("(k) => { if (__sf.PK.on && __sf.PK.go) __sf.PK.go(k); }", k)
            for i in range(30):
                for g in (H, G):
                    if g.evaluate("__sf.mode") == 'menu' and g.evaluate("__sf.PK.on && !document.getElementById('pkNext').hidden"):
                        try: g.click('#pkNext', timeout=1500)
                        except Exception: pass
                if H.evaluate("!document.getElementById('mMap').hidden"):
                    try: H.click(f'#mapCards [data-map="{MP}"]', timeout=1500)
                    except Exception: pass
                if H.evaluate("__sf.mode") != 'menu' and G.evaluate("__sf.mode") != 'menu': break
                time.sleep(.4)
        print('시작', H.evaluate("[__sf.mode, __sf.car.kind, __sf.others.map((c) => c.kind + (c.remote ? '*' : ''))]"), G.evaluate("[__sf.mode, __sf.car.kind, __sf.others.map((c) => c.kind + (c.remote ? '*' : ''))]"), flush=True)
        for g in (H, G): g.evaluate(SETUP); g.evaluate(_js); g.evaluate(UX); g.evaluate("() => { window._gap = { n: 0, max: 0, sum: 0 }; }")
        t0 = time.time(); worst = 0; log = []
        for k in range(1500):
            for g in (H, G): g.evaluate("() => { BF.step(3, { wild: 0.15 }); }")
            if k % 10 == 0:
                a1 = H.evaluate("() => { const f = (c) => c && [c.kind, c.x, c.y, c.z, c.ult ? +c.ult.t.toFixed(2) : 0, c.slowK ?? 1, !!c.gone]; const r = __sf.others.find((c) => c.remote && c.meta); return { m: __sf.mode, me: f(__sf.car), o: __sf.others.filter((c) => c.remote).map(f), t: __sf.race ? +__sf.race.time.toFixed(1) : -1 }; }"); b1 = G.evaluate("() => { const f = (c) => c && [c.kind, c.x, c.y, c.z, c.ult ? +c.ult.t.toFixed(2) : 0, c.slowK ?? 1, !!c.gone]; return { m: __sf.mode, me: f(__sf.car), o: __sf.others.filter((c) => c.remote).map(f), t: __sf.race ? +__sf.race.time.toFixed(1) : -1 }; }")
                if a1['m'] not in ('grid', 'race', 'watch', 'finish') and b1['m'] not in ('grid', 'race', 'watch', 'finish'): break
                if a1['m'] == 'race' and b1['m'] == 'race' and a1['t'] > 3:
                    d = min(((b1['me'][1] - o[1]) ** 2 + (b1['me'][2] - o[2]) ** 2) ** .5 for o in a1['o'] if o[0] == b1['me'][0]) if any(o[0] == b1['me'][0] for o in a1['o']) else None
                    if d is not None: log.append(d)
            time.sleep(0.004)
        log.sort(); print(f'{a}/{c} 끝', H.evaluate("__sf.mode"), G.evaluate("__sf.mode"), '게임', H.evaluate("__sf.race && +__sf.race.time.toFixed(0)"), '초, 걸린', round(time.time() - t0), '초 · 방장이 본 친구 자리 차이 가운데값', round(log[len(log) // 2], 1) if log else '-', '가장 큼', round(log[-1], 1) if log else '-', flush=True)
        for g, nm in ((H, '방장'), (G, '친구')): odd(g, errs, nm)
        if n + 1 < len(PAIRS):
            for k in range(900):
                for g in (H, G): g.evaluate("() => BF.step(6, { idle: true })")
                if H.evaluate("(() => { const e = document.getElementById('scAgain'); return e && BF.vis(e); })()"): break
                time.sleep(.005)
            print('  점수 화면', H.evaluate("__sf.mode"), G.evaluate("__sf.mode")); break
    b.close()
