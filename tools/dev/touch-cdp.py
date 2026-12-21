"""(v0.181 인수인계) 준비: 저장소 폴더에서 python3 -m http.server 8000 --bind 127.0.0.1 · 진짜 터치(CDP)로 두 엄지: 가속 누른 채 브레이크 눌렀다 떼기, 브레이크 '뗀 소식'을 놓친 경우"""
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader'])
    ctx = b.new_context(viewport={'width': 800, 'height': 400}, has_touch=True, is_mobile=True); g = ctx.new_page()
    g.goto('http://127.0.0.1:8000/tools/dev/touch-cdp.html'); g.wait_for_function('window.S')
    cdp = ctx.new_cdp_session(g)
    T = lambda typ, pts: cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, x, y in pts]})
    st = lambda: g.evaluate('[S.gas, S.brake]')
    out = []
    T('touchStart', [(1, 550, 150)]); out.append(('gas', st()))
    T('touchStart', [(1, 550, 150), (2, 150, 150)]); out.append(('+brake', st()))
    T('touchMove', [(1, 552, 151), (2, 160, 150)]); out.append(('drift', st()))
    T('touchEnd', [(2, 160, 150)]); out.append(('brake up', st()))
    T('touchStart', [(1, 552, 151), (3, 150, 150)]); out.append(('+brake2', st()))
    g.evaluate("""() => { const el = document.getElementById('brake'); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel']) el.addEventListener(ev, (e) => e.stopImmediatePropagation(), { capture: true }); }""")
    T('touchEnd', [(3, 150, 150)]); out.append(('brake up, missed', st()))
    T('touchMove', [(1, 556, 152)]); out.append(('gas moves', st()))
    T('touchEnd', [(1, 556, 152)]); out.append(('all up', st()))
    print(out); b.close()
