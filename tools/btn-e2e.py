"""(v0.066) 버튼 운전 테스트: 폰 한 대 모드와 핸들 폰에서 '버튼으로 하기' → ◀ ▶·가속·부스트 버튼으로 달림.
준비: e2e.py와 같음 (http.server 8000 + peerjs 9000). 실행: python3 tools/btn-e2e.py [출력 폴더]"""
import sys, time
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
BASE = 'http://localhost:8000'
PEER = '127.0.0.1:9000'


def touch(page, b, ev, pid):
    """data-b 버튼 가운데를 손가락 pid로 (pointerdown·pointerup은 판에서 받음)"""
    page.evaluate(f"""(() => {{ const el = document.querySelector('[data-b="{b}"]:not([hidden])'), all = [...document.querySelectorAll('[data-b="{b}"]')].filter((e) => e.offsetParent);
      const t = all[0], r = t.getBoundingClientRect();
      t.dispatchEvent(new PointerEvent('{ev}', {{ pointerId: {pid}, bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }})); }})()""")


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'])
        # ---- 세로로 고정된 폰 (v0.217): 버튼 조종을 기억한 폰이 세로인 채 '이 폰으로 하기' → 게임이 화면을 돌려 세움 (센서 없이도) ----
        SEENB = {**SEEN, 'origins': [{'origin': BASE, 'localStorage': SEEN['origins'][0]['localStorage'] + [{'name': 'steerfone.steer', 'value': 'btn'}]}]}
        po = b.new_context(locale='ko-KR', storage_state=SEENB, viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=1).new_page()
        po.on('pageerror', lambda e: errors.append(('portrait', str(e))))
        po.goto(f'{BASE}/index.html?peer={PEER}&q=min')
        po.wait_for_function("window.__sf && document.querySelector('#qr img')", timeout=90000)
        po.click('#soloPortrait')
        po.wait_for_function("window.__sf.mode === 'menu' && document.body.classList.contains('solo-rot')", timeout=20000)
        po.click('#mModes [data-v="free"]')  # (돌려 세운 화면의 단추가 눌림)
        assert po.evaluate("window.__sf.menu.mode") == 'free' and not po.is_visible('#rotate')
        print('portrait ok: 세로 폰 + 버튼 → 화면을 돌려 세움')
        po.context.close()
        # ---- 폰 한 대 ----
        so = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2).new_page()
        so.on('console', lambda m: m.type == 'error' and 'peer' not in m.text.lower() and errors.append(('solo', m.text)))
        so.on('pageerror', lambda e: errors.append(('solo', str(e))))
        so.goto(f'{BASE}/index.html?peer={PEER}&q=low')
        so.wait_for_function("window.__sf && document.querySelector('#qr img')", timeout=90000)
        so.click('#solo')
        so.wait_for_function("!document.getElementById('soloZero').hidden", timeout=20000)
        so.click('#soloBtnMode')
        so.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
        assert so.evaluate("localStorage.getItem('steerfone.steer')") == 'btn'
        so.click('#mModes [data-v="free"]')
        so.click('#startBtn'); so.click('#pkNext'); so.click('#mapCards .mapcard.on', timeout=120000)
        so.wait_for_function("window.__sf.mode === 'free'", timeout=60000)
        assert so.is_visible('#soloBtnPad') and not so.is_visible('#soloPad') and not so.is_visible('#soloRezero')
        touch(so, 'gas', 'pointerdown', 21)
        so.wait_for_function("window.__sf.car.kmh > 25", timeout=180000)
        touch(so, 'right', 'pointerdown', 22)
        so.wait_for_function("window.__sf.BTN1.st > 0.6 && window.__sf.input.steer > 0.3", timeout=60000)
        so.screenshot(path=f'{OUT}/b1-solo.png')
        touch(so, 'right', 'pointerup', 22)
        so.wait_for_function("Math.abs(window.__sf.BTN1.st) < 0.01", timeout=60000)
        touch(so, 'gas', 'pointerup', 21)
        so.evaluate("window.__sf.car.boost.g = 1")
        touch(so, 'boost', 'pointerdown', 23)
        so.wait_for_function("window.__sf.car.boost.on && window.__sf.input.gas > 0.5", timeout=60000)
        touch(so, 'boost', 'pointerup', 23)
        touch(so, 'side', 'pointerdown', 24)
        so.wait_for_function("window.__sf.input.gas > 0.5 && window.__sf.input.brake > 0.5", timeout=30000)
        touch(so, 'side', 'pointerup', 24)
        print('solo ok: 가속·조향·돌아옴·부스트·사이드')
        # 메뉴에서 기울이기로 바꾸면 가운데 맞추기가 뜸
        so.evaluate("window.__sf.mode")
        so.context.close()

        # ---- 핸들 폰 ----
        disp = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 960, 'height': 540}).new_page()
        disp.on('pageerror', lambda e: errors.append(('display', str(e))))
        disp.goto(f'{BASE}/index.html?peer={PEER}&q=low')
        disp.wait_for_function("window.__sf && document.querySelector('#qr img')", timeout=90000)
        url = disp.evaluate('window.__sf.net.phoneUrl(0)')
        ph = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2).new_page()
        ph.on('pageerror', lambda e: errors.append(('phone', str(e))))
        ph.goto(url)
        ph.click('#go')
        ph.wait_for_function("document.querySelector('#status').classList.contains('ok')", timeout=30000)
        ph.click('#zeroBtn')
        disp.wait_for_function("window.__sf.mode === 'menu' && window.__sf.BTN1.btn", timeout=30000)
        ph.wait_for_function("!document.getElementById('menuScreen').hidden", timeout=30000)
        ph.click('#pModes [data-v="free"]')
        disp.wait_for_function("window.__sf.menu.mode === 'free'", timeout=20000)
        ph.click('#mStart'); ph.click('#pcGo', timeout=120000); ph.click('#pMapCards .mapcard.on', timeout=120000)
        disp.wait_for_function("window.__sf.mode === 'free'", timeout=60000)
        ph.wait_for_function("!document.getElementById('bwrap').hidden && document.getElementById('pad').hidden", timeout=20000)
        ph.screenshot(path=f'{OUT}/b2-phone.png')
        touch(ph, 'gas', 'pointerdown', 31)
        touch(ph, 'left', 'pointerdown', 32)
        disp.wait_for_function("window.__sf.car.kmh > 15 && window.__sf.input.steer < -0.3", timeout=180000)
        touch(ph, 'left', 'pointerup', 32)
        touch(ph, 'gas', 'pointerup', 31)
        disp.screenshot(path=f'{OUT}/b2-display.png')
        print('phone ok: 버튼으로 하기 → 메뉴 → 가속·왼쪽')
        b.close()
    print('errors', errors[:5])
    assert not errors


main()
