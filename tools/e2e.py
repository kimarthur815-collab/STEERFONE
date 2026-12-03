#!/usr/bin/env python3
"""두 페이지(게임 화면 + 폰 핸들)를 진짜 브라우저로 띄워 끝까지 연결·주행해 보는 테스트.
준비: 이 폴더에서 `python3 -m http.server 8000`, 다른 곳에서 `npx peerjs --port 9000 --host 127.0.0.1`
실행: python3 tools/e2e.py [출력 폴더]   (스크린샷을 출력 폴더에 저장)
"""
import math, sys, time
from playwright.sync_api import sync_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
BASE = 'http://localhost:8000'
PEER = '127.0.0.1:9000'
D = math.pi / 180


def pose(turn_deg, lean_deg=30, hold='left'):
    """폰을 가로로 쥐고(머리 왼쪽/오른쪽) 뒤로 lean만큼 젖힌 채 turn만큼 오른쪽으로 돌린 자세의 β, γ"""
    sx = 1 if hold == 'left' else -1
    up = [sx * math.cos(lean_deg * D), 0, math.sin(lean_deg * D)]
    c, s = math.cos(turn_deg * D), math.sin(turn_deg * D)
    up = [up[0] * c - up[1] * s, up[0] * s + up[1] * c, up[2]]
    beta = math.asin(up[1]) / D
    gamma = math.atan2(-up[0], up[2]) / D
    return beta, gamma


def orient(page, turn, hold='left'):
    b, g = pose(turn, hold=hold)
    page.evaluate(f"window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', {{alpha: 0, beta: {b}, gamma: {g}}}))")


def press(page, sel, down=True):
    ev = 'pointerdown' if down else 'pointerup'
    page.evaluate(f"""(() => {{ const el = document.querySelector('{sel}'); const r = el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent('{ev}', {{ pointerId: 7, bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }})); }})()""")


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
            '--disable-features=WebRtcHideLocalIpsWithMdns'])
        disp = b.new_context(viewport={'width': 1280, 'height': 720}).new_page()
        disp.on('console', lambda m: m.type == 'error' and errors.append(('display', m.text)))
        disp.on('pageerror', lambda e: errors.append(('display', str(e))))
        disp.goto(f'{BASE}/index.html?peer={PEER}')
        disp.wait_for_function("document.querySelector('#qr img')", timeout=15000)
        disp.screenshot(path=f'{OUT}/1-lobby.png')
        url = disp.evaluate('window.__sf.net.phoneUrl(0)')
        print('phone url', url)

        # 폰: 세로로 잠긴 아이폰처럼 (390x844, 브라우저 방향 0)
        ph = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2).new_page()
        ph.on('console', lambda m: m.type == 'error' and errors.append(('phone', m.text)))
        ph.on('pageerror', lambda e: errors.append(('phone', str(e))))
        ph.goto(url)
        ph.screenshot(path=f'{OUT}/2-phone-start.png')
        ph.click('#go')
        for _ in range(5):
            orient(ph, 0)
            time.sleep(0.05)
        ph.wait_for_function("document.querySelector('#status').classList.contains('ok')", timeout=15000)
        ph.screenshot(path=f'{OUT}/3-phone-zero.png')
        rot = ph.evaluate("document.getElementById('stage').style.transform")
        print('zero screen transform', rot)
        assert 'rotate(90deg)' in rot, rot
        ph.click('#zero')
        disp.wait_for_function("window.__sf.mode === 'drive'", timeout=5000)
        print('display mode drive, hold', ph.evaluate('window.__phone.hold'))

        # 가속 3초
        press(ph, '#gas')
        t0 = time.time()
        while time.time() - t0 < 3:
            orient(ph, 0)
            time.sleep(1 / 30)
        kmh = disp.evaluate('window.__sf.car.kmh')
        h0 = disp.evaluate('window.__sf.car.heading')
        print('after 3s gas: km/h', round(kmh, 1), 'gear', disp.evaluate('window.__sf.car.gearLabel'))
        assert kmh > 40, kmh
        ph.screenshot(path=f'{OUT}/4-phone-pad.png')
        disp.screenshot(path=f'{OUT}/5-drive.png')

        # 오른쪽으로 30° 돌림 → 화면 핸들 각도 ≈ 30, 차는 시계 방향(heading 감소)
        t0 = time.time()
        while time.time() - t0 < 1.2:
            orient(ph, 30)
            time.sleep(1 / 30)
        ang = disp.evaluate('window.__sf.P1.angle')
        h1 = disp.evaluate('window.__sf.car.heading')
        print('steer angle on display', ang, 'heading change', round(h1 - h0, 3))
        assert abs(ang - 30) < 1, ang
        assert h1 < h0 - 0.05, (h0, h1)
        disp.screenshot(path=f'{OUT}/6-turn-right.png')
        ph.screenshot(path=f'{OUT}/7-phone-turn.png')

        # 가속 떼고 브레이크
        press(ph, '#gas', False)
        orient(ph, 0)
        press(ph, '#brake')
        time.sleep(1.5)
        kmh2 = disp.evaluate('window.__sf.car.kmh')
        print('after brake 1.5s km/h', round(kmh2, 1))
        assert kmh2 < kmh, (kmh, kmh2)
        press(ph, '#brake', False)

        # 수동 변속: 버튼 보임, 기어 + 두 번 → 단이 오름
        ph.click('#mode')
        time.sleep(0.3)
        assert disp.evaluate('window.__sf.car.manual') is True
        g0 = disp.evaluate('window.__sf.car.gear')
        press(ph, '#up'); press(ph, '#up', False)
        time.sleep(0.2)
        press(ph, '#up'); press(ph, '#up', False)
        time.sleep(0.4)
        g1 = disp.evaluate('window.__sf.car.gear')
        print('manual gear', g0, '→', g1)
        assert g1 == min(6, g0 + 2), (g0, g1)
        ph.screenshot(path=f'{OUT}/8-phone-manual.png')
        disp.screenshot(path=f'{OUT}/9-display-manual.png')

        # 연결 끊김 → 화면 일시정지
        ph.close()
        disp.wait_for_function("window.__sf.mode === 'pause'", timeout=8000)
        disp.screenshot(path=f'{OUT}/10-pause.png')
        print('pause on disconnect ok')
        b.close()
    real = [e for e in errors if 'favicon' not in e[1]]
    print('console errors:', real if real else 'none')
    assert not real


if __name__ == '__main__':
    main()
