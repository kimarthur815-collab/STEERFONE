"""진짜 게임을 그리기만 빼고 빠르게 돌림 (v0.221, 11배쯤): 탈것·방식·맵을 골라 끝까지 달리고 점수판까지 앞뒤가 맞는지, 이상한 글이 뜨는지 봄
준비: tools/dev/snap.sh (8125). 실행: python3 tools/dev/fast.py <race|surv|gp|split|splitsurv|splitgp> <씨앗> <판수>"""
import os, sys, time, json
from playwright.sync_api import sync_playwright

PORT = os.environ.get('PORT', '8125')
BASE = f'http://127.0.0.1:{PORT}/index.html?peer=127.0.0.1:9000'
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-networking', '--disable-component-update',
        '--disable-sync', '--no-first-run', '--disable-default-apps', '--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required']


def seen(extra=None):
    ls = {'steerfone.tut': '1', 'steerfone.ctrlSeen': 'btn,tilt,manual', 'steerfone.music': 'off', 'steerfone.ruleSeen': 'race,gp,surv'}
    ls.update(extra or {})
    return {'cookies': [], 'origins': [{'origin': f'http://127.0.0.1:{PORT}', 'localStorage': [{'name': k, 'value': v} for k, v in ls.items() if v is not None]}]}


def launch(p):
    return p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=ARGS)


def page(b, errs, name, ls=None, q='min', mp='desert', w=960, h=540, touch=False, extra=''):
    ctx = b.new_context(locale='ko-KR', storage_state=seen(ls), viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
    g = ctx.new_page()
    g.set_default_timeout(120000)
    g.route(lambda u: not (u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:')), lambda r: r.abort())
    g.on('pageerror', lambda e: errs.append((name, str(e)[:300])))
    g.on('console', lambda m: m.type == 'error' and 'Failed to load' not in m.text and 'PeerJS' not in m.text and 'ERR_' not in m.text and 'wss://' not in m.text and errs.append((name, m.text[:300])))
    g.goto(f'{BASE}&q={q}&map={mp}{extra}', wait_until='domcontentloaded')
    g.wait_for_function("window.__sf && window.__sf.net && window.__sf.ready && (window.__sf.net.code)", timeout=180000)
    return g


def menu(g, mode=None):
    g.eval_on_selector('#lbMain .kb', 'b => b.click()')
    g.wait_for_function("window.__sf.mode === 'menu'")
    if mode:
        g.eval_on_selector(f'#mModes [data-v="{mode}"]', 'b => b.click()')


def st(g):
    return g.evaluate("(() => { const m = __sf.menu; return { mode: m.mode, laps: m.laps, level: m.level, rule: m.rule, gpn: m.gpn, aifill: m.aifill, car: m.car, role: __sf.online.role, screen: __sf.mode }; })()")


def shot(g, name):
    g.screenshot(path=f'/tmp/{name}.jpg', type='jpeg', quality=85, timeout=200000)


JS = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fast.js')).read()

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
    else if (!$('mMap').hidden && S.MP.gp) { S.MP.sel = []; const ids = [...document.querySelectorAll('#mapCards .mapcard')].map((c) => c.dataset.map).sort(() => Math.random() - 0.5); if (o.map) ids.sort((x, y) => (y === o.map) - (x === o.map)); for (const id of ids) if ($('mapGo').disabled || !S.MP.sel.length) document.querySelector(`#mapCards [data-map="${id}"]`).click(); o.gp = S.MP.sel.slice(); $('mapGo').click(); await pump(() => S.mode !== 'menu', 900); } // (v0.249 그랑프리: 맵을 차례로 고름)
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

BACK = """async () => { const B = BF, S = B.S, w = (ms) => new Promise((r) => setTimeout(r, ms)), vis = () => ['scMenu', 'pzMenu', 'menuBtn', 'finMenuBtn'].map((i) => document.getElementById(i)).find((e) => e && B.vis(e)); for (let k = 0; k < 8 && S.mode !== 'menu'; k++) { B.step(30 * 60, { idle: true, until: () => S.mode === 'menu' || !!vis() }); const b = vis(); if (b) b.click(); for (let i = 0; i < 60 && S.mode !== 'menu'; i++) { B.step(1, { idle: true }); await w(5); } } return S.mode; }"""


if __name__ == '__main__':
    import random
    K = ['sport', 'classic', 'horse', 'runner', 'sled', 'rc', 'bike', 'bit']
    M = ['desert', 'coast', 'winter', 'city', 'block']
    which = sys.argv[1]; seed = int(sys.argv[2]); n = int(sys.argv[3]); R = random.Random(seed)
    with sync_playwright() as p:
        b, g, errs = boot(p, mp=R.choice(M))
        for i in range(n):
            k, k2, mp = R.choice(K), R.choice(K), R.choice(M)
            if which == 'surv': scenario(g, errs, f'서바이벌 {k} {mp} {i}', 'race', {'car': k, 'rule': 'surv'}, mp, 500)
            elif which == 'gp': scenario(g, errs, f'그랑프리 {k} {mp} {i}', 'race', {'car': k, 'rule': 'gp', 'gpn': R.choice([2, 3])}, mp, 300, rounds=2)
            elif which == 'split': scenario(g, errs, f'2인용 {k}+{k2} {mp} {i}', 'split', {'car': k, 'car2': k2, 'rule': 'race', 'laps': 1, 'ai2': R.choice(['on', 'off'])}, mp, 300)
            elif which == 'splitsurv': scenario(g, errs, f'2인용 서바이벌 {k}+{k2} {mp} {i}', 'split', {'car': k, 'car2': k2, 'rule': 'surv'}, mp, 500)
            elif which == 'splitgp': scenario(g, errs, f'2인용 그랑프리 {k}+{k2} {mp} {i}', 'split', {'car': k, 'car2': k2, 'rule': 'gp', 'gpn': 2}, mp, 300, rounds=2)
            elif which == 'race': scenario(g, errs, f'기본 {k} {mp} {i}', 'race', {'car': k, 'rule': 'race', 'laps': 2}, mp, 500)
            back = g.evaluate(BACK)
            if back != 'menu': print('!! 메뉴로 못 감', back); break
        print('--- 뜬 글'); report(g, errs, which, True)
        b.close()
