import sys, json, time, os
sys.path.insert(0, '/home/claude/work')
os.environ.setdefault('PORT', '8125')
from h import *
JS = open('/home/claude/work/hunt/bf.js').read()

def boot(p, mp='desert', ls=None, w=640, h=360, extra=''):
    b = launch(p); errs = []
    g = page(b, errs, 'A', ls, mp=mp, w=w, h=h, extra=extra)
    g.set_default_timeout(400000)
    g.evaluate("() => { __sf.TEST.manual = true; __sf.TEST.rdt = 1 / 30; }")
    g.evaluate(JS)
    return b, g, errs

START = """async (o) => { const B = BF, S = B.S, $ = B.$, w = (ms) => new Promise((r) => setTimeout(r, ms)), pump = async (f, n = 400) => { for (let i = 0; i < n; i++) { if (f()) return true; B.step(1, { idle: true }); await w(5); } return false; };
  if (S.mode === 'lobby') { document.querySelector('#lbMain .kb').click(); await pump(() => S.mode === 'menu'); }
  document.querySelector(`#mModes [data-v="${o.mode}"]`).click();
  Object.assign(S.menu, o.set || {}); await pump(() => false, 2);
  $('startBtn').click(); await pump(() => S.PK.on || S.mode !== 'menu' || !$('ruleCard').hidden, 50);
  for (let k = 0; k < 12 && S.mode === 'menu'; k++) {
    if (!$('ruleCard').hidden) { $('rlOk').click(); await pump(() => $('ruleCard').hidden, 40); }
    else if (S.PK.on) { await pump(() => S.PK.live, 100); $('pkNext').click(); await pump(() => false, 6); }
    else if (!$('mMap').hidden) { const c = document.querySelector(o.map ? `#mapCards [data-map="${o.map}"]` : '#mapCards .mapcard.on'); if (c) c.click(); await pump(() => S.mode !== 'menu', 600); }
    else await pump(() => false, 10);
  }
  return S.mode; }"""

def play(g, secs=240, **o):
    """레이스 끝까지 (게임 시간 secs초 안)"""
    t0 = time.time(); r = None
    for _ in range(int(secs * 30 / 600) + 1):
        r = g.evaluate("(o) => { BF.step(600, { wild: o.wild, until: () => !['grid', 'race', 'free'].includes(BF.S.mode) }); return BF.S.mode; }", o)
        if r not in ('grid', 'race', 'free'): break
    return r

def report(g, errs, tag, tips=False):
    bad = g.evaluate("() => BF.bad.splice(0)")
    print(f'[{tag}]', 'mode', g.evaluate("BF.S.mode"), '이상:', bad or '없음', '오류:', errs[:3] or '없음', flush=True)
    errs.clear()
    if tips:
        for k, n in sorted(g.evaluate("() => { const L = [...BF.tips]; BF.tips.clear(); return L; }")): print('   ', n, k)

SCORE = """async () => { const B = BF, S = B.S; if (S.mode !== 'score') return { mode: S.mode }; const a = B.scoreCheck(); const n = B.step(30 * 120, { idle: true, until: () => S.score.done }); const b = B.scoreCheck(); B.step(150, { idle: true }); return { n, end: b, pd: S.PD.on, btn: [...document.querySelectorAll('#scBtns button')].filter((e) => B.vis(e)).map((e) => e.textContent) }; }"""

def scenario(g, errs, name, mode, setv, mp=None, secs=300, wild=0.25, tips=False, rounds=1):
    g.evaluate("(s) => BF.seed(s)", abs(hash(name)) % 100000 if False else sum(map(ord, name)) * 7)
    m = g.evaluate(START, {'mode': mode, 'set': setv, 'map': mp})
    if m not in ('grid', 'race', 'free'): print(f'!! [{name}] 시작 안 됨: {m}')
    out = []
    for r in range(rounds):
        t = time.time(); e = play(g, secs, wild=wild)
        for _ in range(8): # 완주 뒤 관전·결과 → 점수
            if e in ('watch', 'finish'):
                g.evaluate("() => { BF.step(300, { idle: true, until: () => BF.S.mode === 'score' }); }"); e = g.evaluate("BF.S.mode")
        sc = g.evaluate(SCORE); out.append((e, round(time.time() - t, 1), sc))
        report(g, errs, f'{name} {r + 1}/{rounds}', tips)
        print('    ', json.dumps(sc, ensure_ascii=False)[:700], flush=True)
        if r + 1 < rounds: g.evaluate("""async () => { const B = BF, S = B.S, w = (ms) => new Promise((r) => setTimeout(r, ms)); const b = [...document.querySelectorAll('#scBtns button')].find((e) => B.vis(e)); b.click(); for (let i = 0; i < 1500 && !['grid', 'race'].includes(S.mode); i++) { B.step(1, { idle: true }); await w(8); } }""")
    return out

BACK = """async () => { const B = BF, S = B.S, w = (ms) => new Promise((r) => setTimeout(r, ms)); for (let k = 0; k < 6 && S.mode !== 'menu'; k++) { const b = ['scMenu', 'pzMenu', 'menuBtn', 'finMenuBtn'].map((i) => document.getElementById(i)).find((e) => e && B.vis(e)); if (b) b.click(); for (let i = 0; i < 20 && S.mode !== 'menu'; i++) { B.step(1, { idle: true }); await w(5); } } return S.mode; }"""
