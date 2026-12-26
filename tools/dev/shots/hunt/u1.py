from ubf import *
os.environ['PORT'] = '8127'; bf.PORT = '8127'
import h; h.PORT = '8127'; h.BASE = 'http://127.0.0.1:8127/index.html?peer=127.0.0.1:9000'
BACK2 = """async () => { const B = BF, S = B.S, w = (ms) => new Promise((r) => setTimeout(r, ms)), vis = () => ['scMenu', 'pzMenu', 'menuBtn', 'finMenuBtn'].map((i) => document.getElementById(i)).find((e) => e && B.vis(e)); for (let k = 0; k < 8 && S.mode !== 'menu'; k++) { if (['race', 'free', 'grid'].includes(S.mode) && !S.paused) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })); B.step(30 * 60, { idle: true, until: () => S.mode === 'menu' || !!vis() }); const b = vis(); if (b) b.click(); for (let i = 0; i < 60 && S.mode !== 'menu'; i++) { B.step(1, { idle: true }); await w(5); } } return S.mode; }"""
KS = sys.argv[1].split(','); MODE = sys.argv[2]; MAPS = sys.argv[3].split(','); RULE = sys.argv[4] if len(sys.argv) > 4 else 'race'
with sync_playwright() as p:
    b, g, errs = ub(p, MAPS[0])
    for i, k in enumerate(KS):
        a, _, c2 = k.partition('/'); m = MAPS[i % len(MAPS)]; t = time.time()
        s = {'car': a, 'laps': 1, 'rule': RULE}; 
        if c2: s['car2'] = c2
        r = g.evaluate(START, {'mode': MODE, 'set': s, 'map': m})
        if r not in ('grid', 'race', 'free'): print('시작 안 됨', r); break
        if MODE == 'free': g.evaluate("(n) => { BF.step(n, { wild: 0.3 }); }", 30 * 100); e = g.evaluate("BF.S.mode")
        else:
            e = play(g, 260, wild=0.2)
            for _ in range(8):
                if e in ('watch', 'finish'): g.evaluate("() => { BF.step(300, { idle: true, until: () => BF.S.mode === 'score' }); }"); e = g.evaluate("BF.S.mode")
        odd(g, errs, f'{MODE} {k} {m} → {e} {time.time() - t:.0f}초'); print('   메뉴로', g.evaluate(BACK2), '잘못된 소리:', g.evaluate("() => { const b = BF.S.sfx.bad; BF.S.sfx.bad = null; return b || '없음'; }"), flush=True)
    b.close()
