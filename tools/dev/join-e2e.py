"""(v0.181 인수인계) 준비: http.server 8000 + 로컬 PeerJS 9000 (npx peerjs --port 9000 --host 127.0.0.1, 예전엔 MQTT 9001·9002도 같이 띄움) · 온라인: 방장이 방을 만들고, 친구가 코드 칸에 '손으로' 쳐서 들어가기 (PC · 폰 흉내)"""
import sys, json
from playwright.sync_api import sync_playwright
SEEN = {'cookies': [], 'origins': [{'origin': 'http://127.0.0.1:8000', 'localStorage': [{'name': k, 'value': v} for k, v in [('steerfone.tut', '1'), ('steerfone.ctrlSeen', 'btn,tilt,manual'), ('steerfone.music', 'off')]]}]}
URL = 'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q=low&map=desert'
SHOT = len(sys.argv) > 1
def menu(g):
    g.goto(URL, wait_until='domcontentloaded'); g.wait_for_function("window.__sf && window.__sf.net && window.__sf.net.peer && !document.getElementById('load')", timeout=120000)
    g.evaluate("""async () => { const D = document, w = (ms) => new Promise((r) => setTimeout(r, ms)); D.querySelector('#lbMain .kb').click(); await w(400); D.querySelector('#mModes [data-v="online"]').click(); await w(300); }""")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=WebRtcHideLocalIpsWithMdns'])
    errs = []
    h = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 1280, 'height': 720}).new_page(); h.set_default_timeout(120000)
    h.on('pageerror', lambda e: errs.append('host ' + str(e)[:200])); menu(h)
    h.click('#onCreate'); h.wait_for_function("window.__sf.online && window.__sf.online.code")
    code = h.evaluate('window.__sf.online.code'); print('code', code)
    if SHOT: h.wait_for_timeout(500); h.screenshot(path='/tmp/on-host.png')
    for name, kw in [('pc', dict(viewport={'width': 1280, 'height': 720})), ('phone', dict(viewport={'width': 844, 'height': 390}, has_touch=True, is_mobile=True))]:
        g = b.new_context(locale='ko-KR', storage_state=SEEN, **kw).new_page(); g.set_default_timeout(120000)
        g.on('pageerror', lambda e: errs.append(name + ' ' + str(e)[:200])); menu(g)
        if name == 'phone': g.tap('#onCode')
        else: g.click('#onCode')
        g.keyboard.type(code.lower(), delay=60)
        st = g.evaluate("[document.getElementById('onCode').value, document.activeElement && document.activeElement.id]")
        if name == 'phone': g.tap('#onJoin')
        else: g.click('#onJoin')
        try: g.wait_for_function("window.__sf.online && window.__sf.online.inRoom", timeout=30000); ok = True
        except Exception: ok = False
        print(name, 'typed', st, 'joined', ok, 'msg', g.evaluate("document.getElementById('onMsg').textContent"))
        if SHOT and name == 'phone': g.screenshot(path='/tmp/on-guest-phone.png')
        g.evaluate('window.__sf.online.leave && window.__sf.online.leave()'); g.context.close()
    print('errors', errs[:4]); b.close()
