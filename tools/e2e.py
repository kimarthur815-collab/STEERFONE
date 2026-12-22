#!/usr/bin/env python3
"""두 페이지(게임 화면 + 폰 핸들)를 진짜 브라우저로 띄워 끝까지 연결·주행해 보는 테스트.
준비: 이 폴더에서 `python3 -m http.server 8000`, 다른 곳에서 `npx peerjs --port 9000 --host 127.0.0.1`
실행: python3 tools/e2e.py [출력 폴더]   (스크린샷을 출력 폴더에 저장)
"""
import math, sys, time
from playwright.sync_api import sync_playwright
from seen import SEEN, opt  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
import os
BASE = os.environ.get('BASE', 'http://localhost:8000')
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


def press_at(page, sel, fx, down=True, pid=11):
    """요소 안 가로 fx(0~1) 자리를 누르기/떼기 (폰 한 대 모드 페달)"""
    ev = 'pointerdown' if down else 'pointerup'
    page.evaluate(f"""(() => {{ const el = document.querySelector('{sel}'); const r = el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent('{ev}', {{ pointerId: {pid}, bubbles: true, clientX: r.x + r.width * {fx}, clientY: r.y + r.height * 0.6 }})); }})()""")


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
        only = sys.argv[2] if len(sys.argv) > 2 else ''  # phone · kb · solo 하나만 (비우면 다)
        if only in ('', 'phone'):
            phone_part(b, errors)
        if only in ('', 'kb'):
            kb_part(b, errors)
        if only in ('', 'solo'):
            solo_part(b, errors)
        b.close()
    real = [e for e in errors if 'favicon' not in e[1] and 'wss://' not in e[1]]  # (중계 서버는 시험하는 곳에서 막혀 있을 수 있음)
    print('console errors:', real if real else 'none')
    assert not real


def phone_part(b, errors):
        disp = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 960, 'height': 540}).new_page()
        disp.on('console', lambda m: m.type == 'error' and errors.append(('display', m.text)))
        disp.on('pageerror', lambda e: errors.append(('display', str(e))))
        disp.goto(f'{BASE}/index.html?peer={PEER}&q=low')
        disp.wait_for_function("window.__sf && document.querySelector('#qr img')", timeout=60000)
        disp.screenshot(path=f'{OUT}/1-lobby.png')
        url = disp.evaluate('window.__sf.net.phoneUrl(0)')
        print('phone url', url)

        # 폰: 세로로 잠긴 아이폰처럼 (390x844, 브라우저 방향 0)
        ph = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2).new_page()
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
        disp.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
        ph.wait_for_function("!document.getElementById('menuScreen').hidden", timeout=20000)
        print('menu on both, hold', ph.evaluate('window.__phone.hold'))
        ph.screenshot(path=f'{OUT}/4-phone-menu.png')
        disp.screenshot(path=f'{OUT}/4-display-menu.png')

        # 메뉴: 폰에서 1바퀴, 게임 화면에서 AI 쉬움 → 양쪽 다 반영
        ph.click('#menuScreen .opt[data-k="laps"] i.l')
        disp.wait_for_function("window.__sf.menu.laps === 1", timeout=20000)
        opt(disp, '#mMain .opt[data-k=level]', '쉬움')
        ph.wait_for_function("document.querySelector('#menuScreen .opt[data-k=level] b').textContent === '쉬움'", timeout=20000)
        print('menu synced: laps 1 (phone), easy (display)')

        # 폰에서 시작 → 출발선 위 3D 신호 문에 빨간 불이 한 줄씩 → 다 꺼지면 출발 (v0.035)
        ph.click('#mStart'); ph.click('#pcGo', timeout=120000); ph.click('#pMapCards .mapcard.on', timeout=120000)
        disp.wait_for_function("window.__sf.mode === 'grid'", timeout=20000)
        start_pos = disp.evaluate('[window.__sf.car.x, window.__sf.car.y]')
        disp.wait_for_function("window.__sf.world.gantry.userData.lit >= 1", timeout=60000)
        disp.wait_for_timeout(600)
        press(ph, '#gas')  # (v0.051) 신호 중에 밟으면 부정 출발: 앞으로 움찔했다가 다시 세워 둠 + 엔진 고장 (불이 꺼진 뒤 5초 힘 절반)
        # (소프트웨어 렌더라 프레임이 느려서 게임 시간도 느림: 실제 시간 대신 화면 상태를 기다림)
        disp.wait_for_function("window.__sf.world.gantry.userData.lit >= 3", timeout=60000)
        lamps = disp.evaluate("window.__sf.world.gantry.userData.lit")
        disp.screenshot(path=f'{OUT}/5-lights.png')
        moved = disp.evaluate('Math.hypot(window.__sf.car.x - %f, window.__sf.car.y - %f)' % tuple(start_pos))
        jump = disp.evaluate("(() => { const el = document.getElementById('react'); return { shown: !el.hidden, jump: el.classList.contains('jump'), pen: window.__sf.car.penT, stat: window.__sf.car.stats.jumped }; })()")
        print('lights on', lamps, 'moved during lights', round(moved, 3), 'jump start', jump)
        assert 2 <= lamps <= 5 and moved < 1.0 and disp.evaluate("!document.getElementById('lights')")
        assert jump['shown'] and jump['jump'] and jump['stat'] and jump['pen'] > 5, jump
        disp.wait_for_function("window.__sf.mode === 'race'", timeout=60000)
        assert disp.evaluate("window.__sf.world.gantry.userData.lit") == 0  # 다 꺼지면 출발
        pen = disp.evaluate("window.__sf.car.penT")
        assert 4 < pen <= 5.05, pen  # 불이 꺼진 때부터 5초 엔진 고장

        # 가속 (신호 중부터 계속 누르고 있음): 시속 30km 넘을 때까지
        orient(ph, 0)
        disp.wait_for_function("window.__sf.car.kmh > 30 && window.__sf.bots.every((c) => c.kmh > 20)", timeout=120000)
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
        while time.time() - t0 < 30 and rmin >= -0.1:
            orient(ph, 30)
            rmin = min(rmin, disp.evaluate('window.__sf.car.r'))
            time.sleep(1 / 30)
        ang = disp.evaluate('window.__sf.P1.angle')
        print('steer angle on display', ang, 'yaw rate', round(rmin, 3))
        assert abs(ang - 45) < 2, ang  # (v0.158 폰을 60° 돌리면 끝까지 = 1.5배로 보냄)
        assert rmin < -0.1, rmin
        disp.screenshot(path=f'{OUT}/6-race.png')
        ph.screenshot(path=f'{OUT}/7-phone-pad.png')

        # 가속 떼고 브레이크
        press(ph, '#gas', False)
        orient(ph, 0)
        press(ph, '#brake')
        kb0 = disp.evaluate('window.__sf.car.kmh')
        disp.wait_for_function(f"window.__sf.car.kmh < {kb0} - 5", timeout=60000)
        kmh2 = disp.evaluate('window.__sf.car.kmh')
        print('after brake km/h', round(kb0, 1), '→', round(kmh2, 1))
        assert kmh2 < kb0, (kb0, kmh2)
        press(ph, '#brake', False)

        # 완주 → 3인칭 → 관전 (v0.036: AI가 아직 달리니) → 폰 ▶로 차 바꿈 → 폰 '결과 보기' → 결과, 폰에서 다시 하기 → 다시 출발 신호
        disp.evaluate("(() => { const r = window.__sf.race.racer(window.__sf.car); r.finish = window.__sf.race.time; })()")
        disp.wait_for_function("window.__sf.mode === 'watch'", timeout=90000)
        ph.wait_for_function("!document.getElementById('watchScreen').hidden", timeout=20000)
        w0 = disp.evaluate("window.__sf.WATCH.car.meta.id")
        disp.screenshot(path=f'{OUT}/7-watch.png')
        ph.click('#wNextP')
        disp.wait_for_function(f"window.__sf.WATCH.car.meta.id !== '{w0}'", timeout=20000)
        print('watch', w0, '→', disp.evaluate("window.__sf.WATCH.car.meta.id"), ph.evaluate("document.getElementById('wWho').textContent"))
        # (v0.113) '결과 보기' = 바로 점수 발표로 (v0.110~0.112엔 여기서 게임이 얼어붙었음) → 폰은 '점수 합산 중' + 다음·건너뛰기 → 합계 순위 → 폰에서 다시 하기
        ph.click('#wResP')
        disp.wait_for_function("window.__sf.mode === 'score' && !!window.__sf.score.res", timeout=60000)
        ph.wait_for_function("!document.getElementById('fSkip').hidden && document.getElementById('fRank').textContent === '점수 합산 중'", timeout=20000)
        assert ph.evaluate("document.getElementById('fAgain').hidden && !document.getElementById('fNext').hidden")
        disp.wait_for_function("window.__sf.score.i >= 0", timeout=20000); i0 = disp.evaluate("window.__sf.score.i"); ph.click('#fNext')
        disp.wait_for_function(f"window.__sf.score.i > {i0}", timeout=5000) # (v0.112 폰 '다음')
        ph.click('#fSkip')
        disp.wait_for_function("window.__sf.score.done", timeout=10000)
        ph.wait_for_function("document.getElementById('fSkip').hidden && !document.getElementById('fAgain').disabled", timeout=20000)
        print('score on phone:', ph.evaluate("document.getElementById('fRank').textContent"), '·', ph.evaluate("document.getElementById('fTime').textContent"))
        disp.screenshot(path=f'{OUT}/8b-score.png')
        ph.screenshot(path=f'{OUT}/8b-phone-score.png')
        ph.click('#fAgain')
        disp.wait_for_function("window.__sf.mode === 'grid'", timeout=20000)
        ph.wait_for_function("!document.getElementById('pad').hidden", timeout=20000)
        ph.click('#padMenu')  # (v0.158 바로 안 나가고 일시정지 판)
        ph.wait_for_function("!document.getElementById('pauseScreen').hidden", timeout=20000)
        ph.screenshot(path=f'{OUT}/9-phone-pause.png')
        ph.click('#pzMenuP')
        disp.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
        print('again → grid, pad pause → menu ok')

        # 자유 주행 → 폰 연결 끊김 → 일시정지
        ph.wait_for_function("!document.getElementById('menuScreen').hidden", timeout=20000)
        ph.click('#pModes [data-v="free"]')
        disp.wait_for_function("window.__sf.menu.mode === 'free'", timeout=20000)
        # 수동 변속: 폰 메뉴에서 수동 → 자유 주행에서 폰 ▲ = 올림, ▼ 두 번 = 1단 → R (멈춰 있으니)
        assert not ph.is_visible('#shUp')
        ph.click('#pSetBtn')  # (v0.045 변속은 설정 판 안)
        opt(ph, '#pSets .opt[data-k=gearbox]', '수동')
        ph.click('#pSetDone')
        disp.wait_for_function("window.__sf.menu.gearbox === 'manual' && window.__sf.car.manual", timeout=20000)
        ph.click('#mStart'); ph.click('#pcGo', timeout=120000); ph.click('#pMapCards .mapcard.on', timeout=120000)
        disp.wait_for_function("window.__sf.mode === 'free'", timeout=20000)
        ph.wait_for_function("!document.getElementById('shUp').hidden && !document.getElementById('shDown').hidden", timeout=20000)
        ph.click('#shUp')
        disp.wait_for_function("window.__sf.car.gearLabel === '2'", timeout=20000)
        ph.click('#shDown')
        disp.wait_for_function("window.__sf.car.gearLabel === '1'", timeout=20000)
        ph.click('#shDown')
        disp.wait_for_function("window.__sf.car.gearLabel === 'R'", timeout=20000)
        print('manual (phone wheel): ▲ → 2, ▼▼ → 1 → R ok')
        ph.close()
        disp.wait_for_function("window.__sf.paused === true", timeout=20000)
        disp.screenshot(path=f'{OUT}/10-pause.png')
        print('free drive + pause on disconnect ok')
        disp.close()  # 소프트웨어 렌더가 두 화면을 같이 그리면 너무 느려서



def kb_part(b, errors):
        # 키보드: 폰 없이 '키보드로 하기' → 메뉴에서 자유 주행 → W 가속, D 오른쪽, S 브레이크, Esc 메뉴
        kb = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 960, 'height': 540}).new_page()
        kb.on('console', lambda m: m.type == 'error' and errors.append(('keyboard', m.text)))
        kb.on('pageerror', lambda e: errors.append(('keyboard', str(e))))
        kb.goto(f'{BASE}/index.html?peer={PEER}&q=low')
        kb.wait_for_function("window.__sf && document.querySelector('#qr img')", timeout=60000)
        kb.click('#lobby .kb')
        kb.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
        kb.click('#mModes [data-v="free"]')
        kb.click('#startBtn'); kb.click('#pkNext'); kb.click('#mapCards .mapcard.on', timeout=120000)
        assert kb.evaluate('window.__sf.mode') == 'free'
        kb.keyboard.down('KeyW')
        kb.wait_for_function("window.__sf.car.kmh > 30", timeout=120000)
        k1 = kb.evaluate('window.__sf.car.kmh')
        kb.keyboard.down('KeyD')
        rk = 0
        t0 = time.time()
        while time.time() - t0 < 30 and (rk >= -0.1 or kb.evaluate('window.__sf.KB.steer') < 0.9):
            rk = min(rk, kb.evaluate('window.__sf.car.r'))
            time.sleep(1 / 30)
        st = kb.evaluate('window.__sf.KB.steer')
        kb.screenshot(path=f'{OUT}/11-keyboard-turn.png')
        kb.keyboard.up('KeyD')
        kb.keyboard.up('KeyW')
        kb.keyboard.down('KeyS')
        kk = kb.evaluate('window.__sf.car.kmh')
        # (오래 꺾으면 가드레일에 닿아 이미 느려졌을 수 있음: 5km/h 줄거나 거의 멈추면 됨)
        kb.wait_for_function(f"window.__sf.car.kmh < Math.max({kk} - 5, 2)", timeout=60000)
        k2 = kb.evaluate('window.__sf.car.kmh')
        kb.keyboard.up('KeyS')
        print('keyboard: km/h', round(k1, 1), 'steer', round(st, 2), 'yaw rate', round(rk, 3), 'brake', round(kk, 1), '→', round(k2, 1))
        assert k1 > 30 and st > 0.9 and rk < -0.1 and k2 < max(kk, 2.5)
        kb.keyboard.press('Escape'); kb.click('#pzMenu', timeout=20000)  # (v0.158 일시정지 판에서 메뉴로)
        kb.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
        print('keyboard Esc → pause → menu ok')
        # 수동: 메뉴에서 수동 → E 두 번 = 3단, Q = 2단 (자동일 땐 E·Q 무시)
        kb.click('#setBtn')  # (v0.045 설정 판: 열고 → 고르고 → 완료)
        opt(kb, '#mSet .opt[data-k=gearbox]', '수동')
        kb.click('#setDone')
        kb.click('#startBtn'); kb.click('#pkNext'); kb.click('#mapCards .mapcard.on', timeout=120000)
        assert kb.evaluate('window.__sf.mode') == 'free' and kb.evaluate('window.__sf.car.gearLabel') == '1'
        kb.keyboard.press('KeyE')
        kb.keyboard.press('KeyE')
        kb.wait_for_function("window.__sf.car.gearLabel === '3'", timeout=20000)
        kb.keyboard.press('KeyQ')
        kb.wait_for_function("window.__sf.car.gearLabel === '2'", timeout=20000)
        print('manual (keyboard): E E → 3, Q → 2 ok')
        # 그래픽: 메뉴에서 '중간' → 기억하고 세상만 새로 만들어 메뉴로 이어짐 (v0.202 페이지는 그대로. 변속·모드도) → '자동'으로 되돌림
        kb.keyboard.press('Escape'); kb.click('#pzMenu', timeout=20000)
        kb.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
        kb.evaluate('window.__old = window.__sf.world')  # 같은 페이지인지 + 새로 만든 세상인지
        kb.click('#setBtn')
        opt(kb, '#mSet .opt[data-k=gfx]', '중간'); kb.click('#setDone')  # (v0.170 설정을 나갈 때 한 번만)
        kb.wait_for_function("window.__old && window.__sf.ready && window.__sf.world !== window.__old && window.__sf.mode === 'menu' && window.__sf.menu.gfx === 'mid'", timeout=240000)
        assert kb.evaluate("localStorage.getItem('steerfone.quality')") == 'mid'
        assert kb.evaluate("window.__sf.menu.mode") == 'free' and kb.evaluate("window.__sf.menu.gearbox") == 'manual'
        kb.evaluate('window.__old = window.__sf.world')
        kb.click('#setBtn')
        opt(kb, '#mSet .opt[data-k=gfx]', '자동'); kb.click('#setDone')
        kb.wait_for_function("window.__old && window.__sf.ready && window.__sf.world !== window.__old && window.__sf.mode === 'menu' && window.__sf.menu.gfx === 'auto'", timeout=240000)
        assert kb.evaluate("localStorage.getItem('steerfone.quality')") is None
        print('graphics menu: mid → new world, same page → menu (settings kept) → auto ok')
        kb.close()



def solo_part(b, errors):
        # 폰 한 대 모드: 폰 화면(가로)에서 '이 폰으로 하기' → 가운데 맞추기 → 자유 주행
        #   → 오른쪽 절반 누르면 가속, 폰을 오른쪽으로 30° 돌리면 오른쪽으로 돌고 화면 속 세상은 수평(카메라가 같이 돎), 왼쪽 절반 브레이크
        so = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2).new_page()
        so.on('console', lambda m: m.type == 'error' and errors.append(('solo', m.text)))
        so.on('pageerror', lambda e: errors.append(('solo', str(e))))
        so.goto(f'{BASE}/index.html?peer={PEER}&q=low')
        so.wait_for_function("window.__sf && document.querySelector('#qr img')", timeout=60000)
        assert so.is_visible('#solo')
        so.screenshot(path=f'{OUT}/12-solo-lobby.png')
        so.click('#solo')
        so.wait_for_function("!document.getElementById('soloZero').hidden", timeout=20000)
        for _ in range(5):
            orient(so, 0)
            time.sleep(0.05)
        so.click('#soloZeroBtn')
        so.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
        so.click('#mModes [data-v="free"]')
        so.click('#startBtn'); so.click('#pkNext'); so.click('#mapCards .mapcard.on', timeout=120000)
        so.wait_for_function("window.__sf.mode === 'free'", timeout=20000)
        assert so.is_visible('#soloPad') and so.is_visible('#soloBtns')
        press_at(so, '#soloPad', 0.8)  # 오른쪽 절반 = 가속
        so.wait_for_function("window.__sf.SOLO.gas && !window.__sf.SOLO.brake && window.__sf.car.kmh > 25", timeout=120000)
        orient(so, 30)
        so.wait_for_function("window.__sf.SOLO.angle > 25", timeout=20000)
        t0 = time.time()
        rs = 0
        while time.time() - t0 < 30 and rs >= -0.1:
            orient(so, 30)
            rs = min(rs, so.evaluate('window.__sf.car.r'))
            time.sleep(1 / 30)
        roll = so.evaluate('window.__sf.world.viewRoll')
        so.screenshot(path=f'{OUT}/13-solo-turn.png')
        press_at(so, '#soloPad', 0.8, down=False)
        press_at(so, '#soloPad', 0.2, pid=12)  # 왼쪽 절반 = 브레이크
        sk = so.evaluate('window.__sf.car.kmh')
        so.wait_for_function(f"window.__sf.SOLO.brake && window.__sf.car.kmh < Math.max({sk} - 5, 2)", timeout=60000)
        sk2 = so.evaluate('window.__sf.car.kmh')
        press_at(so, '#soloPad', 0.2, down=False, pid=12)
        print('solo: yaw rate', round(rs, 3), 'view roll', round(roll, 3), 'brake', round(sk, 1), '→', round(sk2, 1))
        assert rs < -0.1 and abs(roll + 30 * D) < 0.06 and sk2 < max(sk, 2.5)
        # 수동: 자동일 땐 ▲▼ 없음 → 메뉴에서 수동 → 양쪽 가장자리 ▲▼, ▲ 누르면 2단
        assert not so.is_visible('#soloUp')
        so.click('#menuBtn'); so.click('#pzMenu', timeout=20000)
        so.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
        so.click('#setBtn')
        opt(so, '#mSet .opt[data-k=gearbox]', '수동')
        so.click('#setDone')
        so.click('#startBtn'); so.click('#pkNext'); so.click('#mapCards .mapcard.on', timeout=120000)
        so.wait_for_function("window.__sf.mode === 'free'", timeout=20000)
        assert so.is_visible('#soloUp') and so.is_visible('#soloDown')
        so.evaluate("document.getElementById('soloUp').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 21, bubbles: true }))")
        so.wait_for_function("window.__sf.car.gearLabel === '2' && !window.__sf.SOLO.gas && !window.__sf.SOLO.brake", timeout=20000)
        so.screenshot(path=f'{OUT}/14-solo-manual.png')
        print('manual (solo): ▲ → 2 ok')
        so.close()


if __name__ == '__main__':
    main()
