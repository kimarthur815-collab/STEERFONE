"""(v0.181 인수인계) 준비: 저장소 폴더에서 python3 -m http.server 8000 --bind 127.0.0.1 · 설정 줄의 ‹ › 를 진짜 마우스·터치처럼 눌러 보기 (그래픽 · 카메라 · 메뉴의 바퀴)"""
import json
from playwright.sync_api import sync_playwright
SEEN = {'cookies': [], 'origins': [{'origin': 'http://127.0.0.1:8000', 'localStorage': [{'name': k, 'value': v} for k, v in [('steerfone.tut', '1'), ('steerfone.ctrlSeen', 'btn,tilt,manual'), ('steerfone.music', 'off')]]}]}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for vw, touch in [((1280, 720), False), ((844, 390), True)]:
        ctx = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': vw[0], 'height': vw[1]}, has_touch=touch, is_mobile=touch)
        g = ctx.new_page(); g.set_default_timeout(300000); errs = []; g.on('pageerror', lambda e: errs.append(str(e)[:300]))
        g.goto('http://127.0.0.1:8000/index.html?q=low&map=desert', wait_until='domcontentloaded'); g.wait_for_function("window.__sf && window.__sf.net && !document.getElementById('load')")
        g.evaluate("""async () => { const D = document, w = (ms) => new Promise((r) => setTimeout(r, ms)); D.querySelector('#lbMain .kb').click(); await w(400); D.querySelector('#mModes [data-v="race"]').click(); await w(200); }""")
        def box(sel, part):
            return g.evaluate("""([sel, part]) => { const b = document.querySelector(sel), r = (q) => b.querySelector(q).getBoundingClientRect(), B = b.getBoundingClientRect(), L = r('.l'), V = r('b'), R = r('.r');
              const y = (L.top + L.bottom) / 2; return part === 'lcell' ? [L.left - 9, y] : part === 'edge' ? [B.left + 3, y] : part === 'lgap' ? [(L.right + V.left) / 2, y] : part === 'label' ? [B.left + 12, y] : part === 'r' ? [(R.left + R.right) / 2 + 6, y] : [(V.left + V.right) / 2, y]; }""", [sel, part])
        def tap(x, y):
            if touch: g.touchscreen.tap(x, y)
            else: g.mouse.click(x, y)
            g.wait_for_timeout(120)
        val = lambda sel: g.evaluate("(sel) => document.querySelector(sel).querySelector('b').textContent", sel)
        out = []
        # 메뉴의 바퀴 (누르고 있으면 계속 → 탭은 한 번)
        L = '#menu .laps-row'
        out.append(['laps', val(L)])
        for part in ['lcell', 'lgap', 'value', 'r', 'edge', 'edge']:
            x, y = box(L, part); tap(x, y); out.append(['laps', part, val(L)])
        # 설정 판
        g.click('#setBtn'); g.wait_for_timeout(300)
        for sel in ['#mSets .opt[data-k="gfx"]', '#mSets .opt[data-k="camk"]']:
            out.append([sel[-6:], val(sel)])
            for part in ['lcell', 'lgap', 'lcell', 'label', 'r']:
                x, y = box(sel, part); tap(x, y); out.append([sel[-6:-2], part, val(sel)])
        print('touch' if touch else 'mouse', vw, json.dumps(out, ensure_ascii=False), 'errors', errs[:3]); ctx.close()
    b.close()
