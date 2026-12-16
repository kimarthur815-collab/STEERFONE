#!/usr/bin/env python3
"""시점·불꽃·글자판·내비 확인 (v0.037)
  1인칭: 운전석 화면 (글자판 60%, 대시보드 내비) → 오른쪽 가드레일을 비스듬히 긁음 (왼쪽으로 굽는 곳) → 옆 유리창·옆 거울로 불꽃
  3인칭: 메뉴에서 '3인칭' → 같은 자리 긁기 → 바깥에서 불꽃
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/view-shot.py [출력 폴더] [그래픽 low|mid|high]
"""
import sys, time
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}'
# 코스 i번 점에서 왼쪽으로 off m (음수 = 오른쪽), ang° 틀고 (음수 = 오른쪽) 시속 kmh
PLACE = """(a) => { const s = window.__sf, c = s.car, t = s.track, i = a.i;
  const h = Math.atan2(t.ty[i], t.tx[i]), lx = -t.ty[i], ly = t.tx[i];
  c.reset(t.x[i] + lx * a.off, t.y[i] + ly * a.off, h + a.ang * Math.PI / 180, t.z[i]);
  c.hint = i; c.u = a.kmh / 3.6; c.gear = 5; }"""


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
        shot = lambda name: pg.screenshot(path=f'{OUT}/{name}.png', timeout=120000)
        place = lambda i, off, ang, kmh: pg.evaluate(f"({PLACE})({{i: {i}, off: {off}, ang: {ang}, kmh: {kmh}}})")

        def scrape(tag, n=4):
            sparks = 0
            for k in range(n):
                place(260, -4.6, -3, 115)
                pg.keyboard.down('w')
                time.sleep(1.0 + 0.4 * k)
                sparks = max(sparks, pg.evaluate("window.__sf.world.wreck.fx.main.spark.n"))
                shot(f'{tag}{k}')
            pg.keyboard.up('w')
            return sparks

        for view in ['fp', 'tp']:
            pg.click(f'#menu button[data-k="mode"][data-v="free"]')
            pg.eval_on_selector(f'#menu button[data-k="view"][data-v="{view}"]', 'b => b.click()')  # (v0.045 설정 판 안)
            pg.click('#startBtn', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
            pg.wait_for_function("window.__sf.mode === 'free'", timeout=120000)
            pg.evaluate("window.__sf.world.debugTod = 0.45")
            place(200, 0, 0, 70)
            pg.keyboard.down('w'); time.sleep(2.5); pg.keyboard.up('w')
            shot(f'v-{view}-drive')
            print(view, 'chaseT', round(pg.evaluate("window.__sf.world._chaseT"), 2), 'fp on', pg.evaluate("window.__sf.world.fp.enabled"))
            print(view, 'sparks alive (max)', scrape(f'v-{view}-scrape'), 'hp', round(pg.evaluate("window.__sf.car.dmg.hp"), 1))
            pg.keyboard.press('Escape')
            pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        print('saved view', pg.evaluate("localStorage.getItem('steerfone.view')"))
        b.close()
    bad = [e for e in errors if 'requestFullscreen' not in e]
    print('errors', bad[:6])


main()
