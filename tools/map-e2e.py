#!/usr/bin/env python3
"""맵 고르기 (v0.044): ① 메뉴 '맵'에서 서킷 → 다시 불러와 서킷 메뉴 (키보드 모드 그대로) → 자유 주행 → 다시 해안으로
② 온라인: 방장은 서킷, 친구는 해안 → 친구가 코드로 들어가면 방장 맵(서킷)으로 바꿔 다시 불러와 저절로 들어감
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/map-e2e.py [출력 폴더]
"""
import sys, time
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
BASE = 'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q=low'
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required']
MAPINFO = "({ open: window.__sf.track.open, map: window.__sf.menu.map, mode: window.__sf.mode })"


def ready(pg):
    pg.wait_for_function("window.__sf && window.__sf.net && window.__sf.net.peer", timeout=180000)


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=ARGS)
        # ① 메뉴에서 맵 바꾸기
        pg = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 960, 'height': 540}).new_page()
        pg.on('console', lambda m: m.type == 'error' and errors.append(('solo', m.text[:200])))
        pg.on('pageerror', lambda e: errors.append(('solo', str(e)[:200])))
        pg.goto(BASE, wait_until='domcontentloaded', timeout=180000)
        ready(pg)
        pg.click('#lbMain .kb')
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        a = pg.evaluate(MAPINFO)
        print('start', a)
        assert a['map'] == 'coast' and not a['open']
        # (v0.067) 시작 → 맵 고르기 → 다른 맵 카드 → 다시 불러온 뒤 바로 출발
        pg.click('#mModes [data-v="free"]')
        pg.click('#startBtn'); pg.click('#pkNext')  # (v0.098 탈것 고르기 → 맵 고르기)
        pg.wait_for_function("!document.getElementById('mMap').hidden && document.querySelectorAll('#mapCards .mapcard').length === 3", timeout=30000)
        pg.screenshot(path=f'{OUT}/map-pick.png')
        with pg.expect_navigation(timeout=60000):
            pg.click('#mapCards [data-map="circuit"]')
        ready(pg)
        pg.wait_for_function("window.__sf && window.__sf.mode === 'free'", timeout=180000)
        a = pg.evaluate(MAPINFO)
        print('after switch (바로 출발)', a)
        assert a['map'] == 'circuit' and a['open']
        pg.keyboard.down('w'); time.sleep(4); kmh = pg.evaluate("window.__sf.car.kmh"); pg.keyboard.up('w')
        print('circuit free drive kmh', round(kmh))
        assert kmh > 15
        pg.screenshot(path=f'{OUT}/map-circuit.png')
        pg.keyboard.press('Escape')
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        pg.click('#startBtn'); pg.click('#pkNext')
        pg.wait_for_function("!document.getElementById('mMap').hidden", timeout=30000)
        pg.click('#mapBack')
        assert pg.evaluate("document.getElementById('menu').hidden && !document.getElementById('pick').hidden")
        pg.click('#pkBack')
        assert pg.evaluate("document.getElementById('pick').hidden && !document.getElementById('mMain').hidden")
        pg.click('#startBtn'); pg.click('#pkNext')
        with pg.expect_navigation(timeout=60000):
            pg.click('#mapCards [data-map="coast"]')
        ready(pg)
        pg.wait_for_function("window.__sf && window.__sf.mode === 'free'", timeout=180000)
        a = pg.evaluate(MAPINFO)
        print('back to coast', a)
        assert a['map'] == 'coast' and not a['open']
        pg.context.close()

        # ② 온라인: 맵이 다르면 친구가 방장 맵으로
        host = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 960, 'height': 540}).new_page()
        guest = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 960, 'height': 540}).new_page()
        for n, q in (('host', host), ('guest', guest)):
            q.on('console', lambda m, n=n: m.type == 'error' and errors.append((n, m.text[:200])))
            q.on('pageerror', lambda e, n=n: errors.append((n, str(e)[:200])))
        host.goto(BASE + '&map=circuit', wait_until='domcontentloaded', timeout=180000)
        guest.goto(BASE, wait_until='domcontentloaded', timeout=180000)
        for q in (host, guest):
            ready(q)
            q.click('#lbMain .kb')
            q.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
            q.click('#mModes [data-v="online"]')
        host.click('#onCreate')
        code = host.evaluate("window.__sf.online.code")
        print('room', code, 'host map', host.evaluate("window.__sf.menu.map"), 'guest map', guest.evaluate("window.__sf.menu.map"))
        guest.fill('#onCode', code)
        with guest.expect_navigation(timeout=90000):
            guest.click('#onJoin')
        ready(guest)
        guest.wait_for_function("window.__sf && window.__sf.online && window.__sf.online.role === 'guest'", timeout=120000)
        host.wait_for_function("window.__sf.online.players.length === 2", timeout=60000)
        g = guest.evaluate(MAPINFO)
        print('guest after auto switch', g, 'msg', guest.evaluate("document.getElementById('onMsg').textContent"))
        assert g['map'] == 'circuit' and g['open']
        guest.screenshot(path=f'{OUT}/map-guest-room.png')
        b.close()
    errs = [e for e in errors if 'requestFullscreen' not in e[1]]
    print('errors', errs[:6])


main()
