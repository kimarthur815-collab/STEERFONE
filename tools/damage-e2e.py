#!/usr/bin/env python3
"""손상 흐름 테스트 (v0.034): 자유 주행 R 수리(15%, 10초에 한 번) · 다 닳으면 새 차 / 레이스 리타이어 → 결과에 '리타이어'
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/damage-e2e.py [출력 폴더]
"""
import sys, time
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
URL = 'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q=low'
BIG = "(() => { const d = window.__sf.car.dmg; d.hit(150/3.6, 2.25, 0, 1, 0); })()"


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

        # 자유 주행: 큰 사고 한 번 → 66% → R → 81%, 바로 또 R → 그대로 + 안내
        pg.click('#menu button[data-k="mode"][data-v="free"]')
        pg.click('#startBtn'); pg.click('#pkNext'); pg.click('#mapCards .mapcard.on', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'free'", timeout=60000)
        pg.evaluate(BIG)
        pg.wait_for_function("document.getElementById('dmgPct').textContent === '67'", timeout=20000)
        hp0 = pg.evaluate("window.__sf.car.dmg.hp")
        pg.keyboard.press('r')
        hp1 = pg.evaluate("window.__sf.car.dmg.hp")
        tip1 = pg.evaluate("document.getElementById('tip').textContent")
        pg.keyboard.press('r')
        hp2 = pg.evaluate("window.__sf.car.dmg.hp")
        tip2 = pg.evaluate("document.getElementById('tip').textContent")
        print(f'free: {hp0:.1f} → R {hp1:.1f} ({tip1}) → R {hp2:.1f} ({tip2})')
        assert abs(hp1 - hp0 - 15) < 0.01 and hp2 == hp1 and '수리 +15%' in tip1 and '초 뒤' in tip2
        pg.screenshot(path=f'{OUT}/f1-free-damaged.png', timeout=120000)
        # 다 닳음 → '리타이어' 띠 → 잠깐 뒤 새 차 (100%)
        pg.evaluate(BIG); pg.evaluate(BIG); pg.evaluate(BIG)
        pg.wait_for_function("!document.getElementById('retire').hidden", timeout=20000)
        pg.screenshot(path=f'{OUT}/f2-free-dead.png', timeout=120000)
        pg.wait_for_function("window.__sf.car.dmg.hp === 100 && !window.__sf.car.dmg.dead", timeout=60000)
        print('free: retire → new car ok')

        # 레이스: 출발 뒤 리타이어 → 길가에 서고 → 결과 '리타이어'
        pg.keyboard.press('Escape')
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
        pg.click('#menu button[data-k="mode"][data-v="race"]')
        pg.click('#menu button[data-k="laps"][data-v="1"]')
        pg.click('#startBtn'); pg.click('#pkNext'); pg.click('#mapCards .mapcard.on', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'race'", timeout=90000)
        pg.keyboard.down('w')
        pg.wait_for_function("window.__sf.car.kmh > 40", timeout=60000)
        pg.evaluate(BIG); pg.evaluate(BIG); pg.evaluate(BIG)
        pg.keyboard.up('w')
        pg.wait_for_function("!document.getElementById('retire').hidden", timeout=20000)
        pg.screenshot(path=f'{OUT}/r1-retire.png', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'watch'", timeout=120000)  # v0.036: 리타이어 → 3인칭 → 관전
        pg.keyboard.press('Enter')  # 결과 보기
        pg.wait_for_function("window.__sf.mode === 'finish'", timeout=60000)
        title = pg.evaluate("document.getElementById('finishTitle').textContent")
        rows = pg.evaluate("[...document.querySelectorAll('#results tr')].map((r) => r.innerText.replace(/\\s+/g, ' '))")
        q = pg.evaluate("(() => { const s = window.__sf; const q = s.track.closest(s.car.x, s.car.y, s.car.hint, s.car.z); return [s.car.speed, q.d, s.track.roadHalf]; })()")
        print('race:', title, rows, 'speed', round(q[0], 2), 'side', round(q[1], 2))
        assert title == '리타이어' and '리타이어' in rows[-1] and '나' in rows[-1]
        pg.screenshot(path=f'{OUT}/r2-result.png', timeout=120000)
        b.close()
    bad = [e for e in errors if 'requestFullscreen' not in e]
    print('errors', bad)
    assert not bad


main()
