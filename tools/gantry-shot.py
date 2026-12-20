#!/usr/bin/env python3
"""출발 신호 문 확인 (v0.035): 출발 자리 1~4번에서 신호가 보이는지, 켜짐·꺼짐, 멀리서 본 모습
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/gantry-shot.py [출력 폴더] [그래픽 low|mid|high]
"""
import sys, time
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}'
# 나를 k번 자리에, AI는 나머지 자리에 (출발 신호 동안)
SEAT = """(k) => { const s = window.__sf, slots = [0, 1, 2, 3].filter((j) => j !== k);
  const put = (c, j) => { const sp = s.gridSpot(s.track, j); c.reset(sp.x, sp.y, sp.heading, sp.z); c.hint = sp.hint; };
  put(s.car, k); s.bots.forEach((c, i) => put(c, slots[i])); }"""


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 1280, 'height': 720}).new_page()
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text[:300]))
        pg.on('pageerror', lambda e: errors.append(str(e)[:300]))
        pg.goto(URL, wait_until='domcontentloaded', timeout=180000)
        pg.wait_for_function("window.__sf && window.__sf.net", timeout=120000)
        pg.click('#lbMain .kb', timeout=180000)
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        pg.evaluate("window.__sf.TEST.hold = true; window.__sf.TEST.lights = 3")
        pg.click('#startBtn', timeout=120000); pg.click('#pkNext', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'grid'", timeout=60000)
        for k in range(4):
            pg.evaluate(f"({SEAT})({k})")
            time.sleep(1.5)
            pg.screenshot(path=f'{OUT}/g-slot{k + 1}.png', timeout=120000)
        pg.evaluate(f"({SEAT})(0)")
        for n in (0, 5):
            pg.evaluate(f"window.__sf.TEST.lights = {n}")
            time.sleep(1.2)
            pg.screenshot(path=f'{OUT}/g-lights{n}.png', timeout=120000, clip={'x': 320, 'y': 0, 'width': 640, 'height': 360})
        # 멀리서 (45m 뒤, 길 왼쪽 끝): 문 전체
        pg.evaluate("window.__sf.TEST.lights = 3")
        pg.evaluate("""(() => { const s = window.__sf, t = s.track, i = (t.count - 45) % t.count, d = 3.6;
          s.car.reset(t.x[i] - t.ty[i] * d, t.y[i] + t.tx[i] * d, Math.atan2(t.ty[i], t.tx[i]) - 0.12, t.z[i]); s.car.hint = i;
          s.bots.forEach((c, j) => { c.reset(t.x[i] - 30 - j * 6, t.y[i] - 30, 0, t.z[i]); }); })()""")
        time.sleep(1.5)
        pg.screenshot(path=f'{OUT}/g-far.png', timeout=120000)
        b.close()
    print('errors', errors[:5])


main()
