#!/usr/bin/env python3
"""한 화면 2인용 (v0.042) 끝까지: 1P 키보드(WASD) + 2P 두 번째 폰 → 2인용 고르기 → 둘 다 달림(2P 폰 조향) → 2P 폰 복귀 →
둘 다 완주 → 결과 → 메뉴 (2인용 꺼짐). 그다음 키보드 하나에 둘(WASD + 방향키)
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/split-e2e.py [출력 폴더]
"""
import sys, time, json, os
from playwright.sync_api import sync_playwright
from seen import SEEN, opt  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴
sys.path.insert(0, os.path.dirname(__file__))
from e2e import orient, press  # 폰 자세·누르기 (e2e.py와 같은 것)

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
BASE = 'http://localhost:8000'
PEER = '127.0.0.1:9000'
ST = "(() => { const s = window.__sf, p = s.car, q = s.others.find((c) => c.p2); return { mode: s.mode, p1: +p.kmh.toFixed(1), p2: q ? +q.kmh.toFixed(1) : null, r2: q ? +q.r.toFixed(3) : null, d2: q ? +q.trackD.toFixed(2) : null, split: document.body.classList.contains('split') }; })()"


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        disp = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 1280, 'height': 720}).new_page()
        disp.on('console', lambda m: m.type == 'error' and errors.append(('display', m.text[:200])))
        disp.on('pageerror', lambda e: errors.append(('display', str(e)[:200])))
        disp.goto(f'{BASE}/index.html?peer={PEER}&q=low')
        disp.wait_for_function("window.__sf && window.__sf.net && document.querySelector('#qr img')", timeout=120000)
        disp.click('#lbMain .kb')  # 1P 키보드
        disp.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        disp.click('#mModes [data-v="split"]')
        opt(disp, '#mMain .opt[data-k=ai2]', '없음')
        disp.click('#menu .opt[data-k="laps"] i.l')
        assert disp.evaluate("!!document.querySelector('#qrP2 img')")
        # 2P 폰 (자리 1)
        url = disp.evaluate('window.__sf.net.phoneUrl(1)')
        ph = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2).new_page()
        ph.on('console', lambda m: m.type == 'error' and errors.append(('phone2', m.text[:200])))
        ph.on('pageerror', lambda e: errors.append(('phone2', str(e)[:200])))
        ph.goto(url)
        ph.click('#go')
        for _ in range(5):
            orient(ph, 0); time.sleep(0.05)
        ph.wait_for_function("document.querySelector('#status').classList.contains('ok')", timeout=20000)
        print('phone2 status', ph.evaluate("document.querySelector('#status').textContent"))
        ph.click('#zero')
        disp.wait_for_function("document.getElementById('p2State').textContent.includes('폰')", timeout=20000)
        print('menu p2:', disp.evaluate("document.getElementById('p2State').textContent"))
        disp.screenshot(path=f'{OUT}/sp-1-menu.png')
        disp.click('#startBtn'); disp.click('#pkNext'); disp.click('#pkNext'); disp.click('#mapCards .mapcard.on', timeout=120000)
        disp.wait_for_function("window.__sf.mode === 'grid'", timeout=60000)
        st = disp.evaluate(ST)
        print('grid', json.dumps(st, ensure_ascii=False))
        assert st['split'] and st['p2'] is not None
        assert disp.evaluate("window.__sf.others.length") == 1  # AI 없음
        disp.wait_for_function("window.__sf.mode === 'race'", timeout=120000)
        # 둘 다 가속 (1P W, 2P 폰 가속 페달)
        disp.keyboard.down('w')
        press(ph, '#gas')
        orient(ph, 0)
        # (v0.051) 불이 꺼진 뒤 누름 → 1P·2P 반응 시간 판 (각자 반쪽)
        disp.wait_for_function("!document.getElementById('react').hidden && !document.getElementById('react2').hidden", timeout=60000)
        rx = disp.evaluate("[document.getElementById('react').textContent, document.getElementById('react2').textContent, window.__sf.car.stats.react]")
        print('react 1P/2P', rx)
        assert rx[2] is not None and rx[2] >= 0
        disp.wait_for_function("(() => { const s = window.__sf, q = s.others.find((c) => c.p2); return s.car.kmh > 25 && q.kmh > 25; })()", timeout=120000)
        print('both driving', json.dumps(disp.evaluate(ST), ensure_ascii=False))
        # 2P 폰을 오른쪽으로 30° → 2P 차만 시계 방향으로 돎
        t0 = time.time(); rmin = 0
        while time.time() - t0 < 30 and rmin >= -0.1:
            orient(ph, 30)
            rmin = min(rmin, disp.evaluate("window.__sf.others.find((c) => c.p2).r"))
        r1 = disp.evaluate("window.__sf.car.r")
        print('2P steer right: r2 min', round(rmin, 3), '1P r', round(r1, 3))
        assert rmin < -0.1 and abs(r1) < 0.1
        orient(ph, 0)
        disp.screenshot(path=f'{OUT}/sp-2-race.png')
        # 2P 폰 '복귀' → 2P 차만 도로 가운데
        press(ph, '#gas', False)
        ph.click('#reset')
        disp.wait_for_function("Math.abs(window.__sf.others.find((c) => c.p2).trackD) < 0.05 && window.__sf.others.find((c) => c.p2).kmh < 1", timeout=20000)
        print('2P reset ok', json.dumps(disp.evaluate(ST), ensure_ascii=False))
        press(ph, '#gas', False)
        disp.keyboard.up('w')
        # 둘 다 완주 (AI는 아직) → 결과 (관전 없음) → (v0.047) 다 들어오면 점수 합산 (1P·2P 이름으로)
        disp.evaluate("(() => { const s = window.__sf, r = s.race; for (const x of r.racers) if (!x.car.meta.id.startsWith('a')) x.finish = r.time + (x.car.p2 ? 1.2 : 0); })()")
        n_ai = disp.evaluate("window.__sf.race.racers.filter((x) => x.car.meta.id.startsWith('a')).length")
        if n_ai:  # AI가 아직 달리면 결과 표 (AI 없으면 바로 점수 합산)
            disp.wait_for_function("window.__sf.mode === 'finish'", timeout=60000)
            title = disp.evaluate("document.getElementById('finishTitle').textContent")
            print('results', title, 'watch hidden', disp.evaluate("document.getElementById('finWatchBtn').hidden"))
            assert '1P' in title and '2P' in title
            assert disp.is_visible('#finGoBtn') and '발표' in disp.inner_text('#finNote') # (v0.113)
            disp.screenshot(path=f'{OUT}/sp-3-results.png')
        else: print('no AI → score right away')
        disp.evaluate("(() => { const r = window.__sf.race; for (const x of r.racers) if (x.finish === null) x.finish = r.time; })()")
        disp.wait_for_function("window.__sf.mode === 'score' && !!window.__sf.score.res", timeout=60000)
        # (v0.213) 점수 발표부터 한 화면 + 리플레이
        disp.wait_for_function("!document.getElementById('rpTag').hidden", timeout=60000)
        assert not disp.evaluate("document.body.classList.contains('split')") and disp.evaluate("document.getElementById('score').classList.contains('rp')")
        disp.screenshot(path=f'{OUT}/sp-3a-replay.png'); print('replay in one screen:', disp.evaluate("document.querySelector('#rpCall .rc-who span').textContent"))
        disp.evaluate("(document.getElementById('score').classList.contains('rp') ? document.getElementById('rpSkip') : document.getElementById('scSkip')).click()")
        disp.wait_for_function("window.__sf.score.done", timeout=10000)
        names = disp.evaluate("[...document.querySelectorAll('#scRows .sc-name')].map((e) => e.firstChild.textContent)")
        print('score', disp.evaluate("document.getElementById('scTitle').textContent"), names)
        assert '1P' in names and '2P' in names
        disp.screenshot(path=f'{OUT}/sp-3b-score.png')
        disp.click('#scMenu')
        disp.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
        assert not disp.evaluate("document.body.classList.contains('split')")
        print('back to menu: split off')
        # 키보드 하나에 둘: 2P 폰을 끊고 WASD + 방향키
        ph.close()
        disp.wait_for_function("!document.getElementById('p2State').textContent.includes('폰')", timeout=30000)
        disp.click('#startBtn'); disp.click('#pkNext'); disp.click('#pkNext'); disp.click('#mapCards .mapcard.on', timeout=120000)
        disp.wait_for_function("window.__sf.mode === 'race'", timeout=180000)
        disp.keyboard.down('w'); disp.keyboard.down('ArrowUp')
        disp.wait_for_function("(() => { const s = window.__sf, q = s.others.find((c) => c.p2); return s.car.kmh > 25 && q.kmh > 25; })()", timeout=120000)
        disp.keyboard.down('ArrowRight')
        t0 = time.time(); rmin = 0
        while time.time() - t0 < 20 and rmin >= -0.1:
            time.sleep(0.2); rmin = min(rmin, disp.evaluate("window.__sf.others.find((c) => c.p2).r"))
        r1 = disp.evaluate("window.__sf.car.r")
        disp.keyboard.up('ArrowRight')
        print('one keyboard: 2P arrows r2 min', round(rmin, 3), '1P r', round(r1, 3))
        assert rmin < -0.1 and abs(r1) < 0.1
        disp.keyboard.up('ArrowUp')
        disp.keyboard.press('/')
        disp.wait_for_function("(() => { const q = window.__sf.others.find((c) => c.p2); return q.kmh < 1 && Math.abs(q.trackD) < 0.05; })()", timeout=20000)
        print('2P / reset ok, 1P still', round(disp.evaluate("window.__sf.car.kmh")), 'km/h')
        disp.keyboard.up('w')
        disp.keyboard.press('Escape'); disp.click('#pzMenu')  # (v0.158 일시정지 판 → 메뉴로)
        disp.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
        b.close()
    bad = [e for e in errors if 'requestFullscreen' not in e[1] and 'AudioContext' not in e[1] and 'accounts.google' not in e[1] and 'wss://' not in e[1] and 'ERR_' not in e[1]]
    print('errors', bad[:6])
    assert not bad


main()
