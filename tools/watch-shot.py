#!/usr/bin/env python3
"""완주 뒤 3인칭·관전 확인 (v0.036): 레이스에서 완주한 셈 → 3인칭으로 빠짐 → 관전(그 차 운전석) → ←·→로 차 바꾸기 → Enter 결과 → '관전'으로 돌아옴
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/watch-shot.py [출력 폴더] [그래픽 low|mid|high]
"""
import sys, time
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}'


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = b.new_context(storage_state=SEEN, viewport={'width': 1280, 'height': 720}).new_page()
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text[:300]))
        pg.on('pageerror', lambda e: errors.append(str(e)[:300]))
        pg.goto(URL, wait_until='domcontentloaded', timeout=180000)
        pg.wait_for_function("window.__sf && window.__sf.net", timeout=120000)
        pg.click('.kb >> nth=0', timeout=180000)
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        pg.click('#startBtn', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'race'", timeout=120000)
        pg.keyboard.down('w')
        pg.wait_for_function("window.__sf.car.kmh > 60", timeout=90000)
        pg.keyboard.up('w')
        # 결승선을 통과한 셈 (내 차에 조금 부서진 자국도)
        pg.evaluate("(() => { const s = window.__sf; s.car.dmg.hit(90/3.6, 2.25, 0.6, 1, 0); const r = s.race.racer(s.car); r.finish = s.race.time; })()")
        shots = []
        t0 = time.time()
        for k in range(3):  # 3인칭으로 빠지는 중·빠진 뒤
            time.sleep(0.4 if k == 0 else 1.0)
            pg.screenshot(path=f'{OUT}/w1-chase{k}.png', timeout=120000)
            shots.append(round(pg.evaluate("window.__sf.world._chaseT"), 2))
        print('chase t', shots, 'fp on', pg.evaluate("window.__sf.world.fp.enabled"), 'meOut', pg.evaluate("window.__sf.world.meOut.visible"))
        pg.wait_for_function("window.__sf.mode === 'watch'", timeout=90000)
        time.sleep(1.2)
        a = pg.evaluate("window.__sf.WATCH.car.meta.id")
        pg.screenshot(path=f'{OUT}/w2-watch-{a}.png', timeout=120000)
        hidden = pg.evaluate("window.__sf.world.opponents.map((g) => g.visible)")
        pg.keyboard.press('ArrowRight')
        time.sleep(1.2)
        bname = pg.evaluate("window.__sf.WATCH.car.meta.id")
        pg.screenshot(path=f'{OUT}/w3-watch-{bname}.png', timeout=120000)
        print('watch', a, '→', bname, 'opp visible', hidden, 'bar', pg.evaluate("document.getElementById('wName').textContent + ' ' + document.getElementById('wPos').textContent"))
        assert a != bname
        pg.keyboard.press('Enter')
        pg.wait_for_function("window.__sf.mode === 'finish'", timeout=30000)
        assert pg.evaluate("!document.getElementById('finWatchBtn').hidden")
        pg.screenshot(path=f'{OUT}/w4-results.png', timeout=120000)
        pg.click('#finWatchBtn')
        pg.wait_for_function("window.__sf.mode === 'watch'", timeout=30000)
        print('results → 관전 again ok')
        b.close()
    bad = [e for e in errors if 'requestFullscreen' not in e]
    print('errors', bad)
    assert not bad


main()
