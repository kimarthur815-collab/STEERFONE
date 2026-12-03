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
        disp.wait_for_function("window.__sf.mode === 'menu'", timeout=5000)
        ph.wait_for_function("!document.getElementById('menuScreen').hidden", timeout=5000)
        print('menu on both, hold', ph.evaluate('window.__phone.hold'))
        ph.screenshot(path=f'{OUT}/4-phone-menu.png')
        disp.screenshot(path=f'{OUT}/4-display-menu.png')

        # 메뉴: 폰에서 1바퀴, 게임 화면에서 AI 쉬움 → 양쪽 다 반영
        ph.click('#menuScreen button[data-k="laps"][data-v="1"]')
        disp.wait_for_function("window.__sf.menu.laps === 1", timeout=3000)
        disp.click('#menu button[data-k="level"][data-v="easy"]')
        ph.wait_for_function("document.querySelector('#menuScreen button[data-k=level][data-v=easy]').classList.contains('on')", timeout=3000)
        print('menu synced: laps 1 (phone), easy (display)')

        # 폰에서 시작 → 빨간 불 + 숫자 → 다 꺼지면 출발
        ph.click('#mStart')
        disp.wait_for_function("window.__sf.mode === 'grid'", timeout=3000)
        start_pos = disp.evaluate('[window.__sf.car.x, window.__sf.car.y]')
        press(ph, '#gas')  # 신호 중에 밟아도 안 나감
        time.sleep(2.3)
        lamps = disp.evaluate("document.querySelectorAll('.lamps i.on').length")
        count = disp.evaluate("document.getElementById('count').textContent")
        disp.screenshot(path=f'{OUT}/5-lights.png')
        moved = disp.evaluate('Math.hypot(window.__sf.car.x - %f, window.__sf.car.y - %f)' % tuple(start_pos))
        print('lights on', lamps, 'count', count, 'moved during lights', round(moved, 3))
        assert 2 <= lamps <= 4 and int(count) == 6 - lamps and moved < 0.1
        disp.wait_for_function("window.__sf.mode === 'race'", timeout=6000)

        # 가속 3초 (신호 중부터 계속 누르고 있음)
        t0 = time.time()
        while time.time() - t0 < 3:
            orient(ph, 0)
            time.sleep(1 / 30)
        kmh = disp.evaluate('window.__sf.car.kmh')
        ai = disp.evaluate('window.__sf.bots.map((c) => c.kmh)')
        hud = disp.evaluate("[document.getElementById('rank').textContent, document.getElementById('lap').textContent + document.getElementById('lapOf').textContent]")
        print('after 3s gas: km/h', round(kmh, 1), 'AI km/h', [round(v) for v in ai], 'rank/lap', hud)
        assert kmh > 30, kmh
        assert min(ai) > 20, ai
        assert hud[1] == '1/1', hud

        # 오른쪽으로 30° 돌림 → 화면 핸들 각도 ≈ 30, 차는 시계 방향으로 돎(회전 속도 r < 0)
        # (2차선 산길이라 오래 꺾으면 가드레일·다른 차에 닿으니, 꺾기 시작한 직후의 회전 방향을 바로 봄)
        t0 = time.time()
        rmin = 0
        while time.time() - t0 < 0.4:
            orient(ph, 30)
            rmin = min(rmin, disp.evaluate('window.__sf.car.r'))
            time.sleep(1 / 30)
        ang = disp.evaluate('window.__sf.P1.angle')
        print('steer angle on display', ang, 'yaw rate', round(rmin, 3))
        assert abs(ang - 30) < 1, ang
        assert rmin < -0.1, rmin
        disp.screenshot(path=f'{OUT}/6-race.png')
        ph.screenshot(path=f'{OUT}/7-phone-pad.png')

        # 가속 떼고 브레이크
        press(ph, '#gas', False)
        orient(ph, 0)
        press(ph, '#brake')
        time.sleep(1.2)
        kmh2 = disp.evaluate('window.__sf.car.kmh')
        print('after brake km/h', round(kmh2, 1))
        assert kmh2 < kmh, (kmh, kmh2)
        press(ph, '#brake', False)

        # 완주 → 결과 (게임 화면·폰 둘 다), 폰에서 다시 하기 → 다시 출발 신호
        disp.evaluate("(() => { const r = window.__sf.race.racer(window.__sf.car); r.finish = window.__sf.race.time; })()")
        disp.wait_for_function("window.__sf.mode === 'finish'", timeout=4000)
        ph.wait_for_function("!document.getElementById('finishScreen').hidden", timeout=4000)
        rows = disp.evaluate("document.querySelectorAll('#results tr').length")
        print('finish rows', rows, ph.evaluate("document.getElementById('fRank').textContent"))
        assert rows == 4
        disp.screenshot(path=f'{OUT}/8-finish.png')
        ph.screenshot(path=f'{OUT}/8-phone-finish.png')
        ph.click('#fAgain')
        disp.wait_for_function("window.__sf.mode === 'grid'", timeout=3000)
        ph.wait_for_function("!document.getElementById('pad').hidden", timeout=3000)
        ph.click('#padMenu')
        disp.wait_for_function("window.__sf.mode === 'menu'", timeout=3000)
        print('again → grid, pad menu → menu ok')

        # 자유 주행 → 폰 연결 끊김 → 일시정지
        ph.wait_for_function("!document.getElementById('menuScreen').hidden", timeout=3000)
        ph.click('#menuScreen button[data-k="mode"][data-v="free"]')
        disp.wait_for_function("window.__sf.menu.mode === 'free'", timeout=3000)
        ph.click('#mStart')
        disp.wait_for_function("window.__sf.mode === 'free'", timeout=3000)
        ph.close()
        disp.wait_for_function("window.__sf.paused === true", timeout=8000)
        disp.screenshot(path=f'{OUT}/10-pause.png')
        print('free drive + pause on disconnect ok')

        # 키보드: 폰 없이 '키보드로 하기' → 메뉴에서 자유 주행 → W 가속, D 오른쪽, S 브레이크, Esc 메뉴
        kb = b.new_context(viewport={'width': 1280, 'height': 720}).new_page()
        kb.on('console', lambda m: m.type == 'error' and errors.append(('keyboard', m.text)))
        kb.on('pageerror', lambda e: errors.append(('keyboard', str(e))))
        kb.goto(f'{BASE}/index.html?peer={PEER}')
        kb.wait_for_function("document.querySelector('#qr img')", timeout=15000)
        kb.click('#lobby .kb')
        kb.wait_for_function("window.__sf.mode === 'menu'", timeout=3000)
        kb.click('#menu button[data-k="mode"][data-v="free"]')
        kb.click('#startBtn')
        assert kb.evaluate('window.__sf.mode') == 'free'
        kb.keyboard.down('KeyW')
        time.sleep(3)
        k1 = kb.evaluate('window.__sf.car.kmh')
        kb.keyboard.down('KeyD')
        rk = 0
        t0 = time.time()
        while time.time() - t0 < 0.8:
            rk = min(rk, kb.evaluate('window.__sf.car.r'))
            time.sleep(1 / 30)
        st = kb.evaluate('window.__sf.KB.steer')
        kb.screenshot(path=f'{OUT}/11-keyboard-turn.png')
        kb.keyboard.up('KeyD')
        kb.keyboard.up('KeyW')
        kb.keyboard.down('KeyS')
        time.sleep(1)
        k2 = kb.evaluate('window.__sf.car.kmh')
        kb.keyboard.up('KeyS')
        print('keyboard: km/h', round(k1, 1), 'steer', round(st, 2), 'yaw rate', round(rk, 3), 'after brake', round(k2, 1))
        assert k1 > 30 and st > 0.9 and rk < -0.1 and k2 < k1
        kb.keyboard.press('Escape')
        assert kb.evaluate('window.__sf.mode') == 'menu'
        print('keyboard Esc → menu ok')
        b.close()
    real = [e for e in errors if 'favicon' not in e[1]]
    print('console errors:', real if real else 'none')
    assert not real


if __name__ == '__main__':
    main()
