#!/usr/bin/env python3
"""서킷 맵 확인 (v0.044)
  ?map=circuit 으로 열어 자유 주행: 메인 직선(피트·관중석·출발 문)·T1(제동 판·자갈·타이어 벽)·에스·뒷직선 육교·헤어핀·마지막 코너를
  3인칭으로 찍고, 1인칭 출발선, 자갈밭으로 달려 나가 자갈 튐, 레이스 출발 그리드까지
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/circuit-shot.py [출력 폴더] [그래픽 low|mid|high]
"""
import sys, time, json
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}&map=circuit'
# s: 코스 거리(m, 음수 = 출발선 뒤), d: 옆(+왼쪽), yaw: 코스 방향에서 돌림, kmh
PLACE = """(a) => { const s = window.__sf, c = s.car, t = s.track, N = t.count, i = ((Math.round(a.s / t.seg) % N) + N) % N;
  const nx = -t.ty[i], ny = t.tx[i], h = Math.atan2(t.ty[i], t.tx[i]) + (a.yaw || 0);
  c.reset(t.x[i] + nx * (a.d || 0), t.y[i] + ny * (a.d || 0), h, t.z[i]); c.hint = i; c.u = (a.kmh || 0) / 3.6; c.gear = a.gear || 3; }"""
STATE = """(() => { const s = window.__sf, c = s.car, w = s.world.wreck, o = c.out; return { kmh: +c.kmh.toFixed(0), d: +c.trackD.toFixed(1), s: +c.trackS.toFixed(0),
  out: !!o, kind: o ? o.kind : -1, kerb: c.kerb || 0, hp: +c.dmg.hp.toFixed(1), dirt: w.fx.main.dirt.n, smoke: w.fx.main.smoke.n }; })()"""


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = b.new_context(storage_state=SEEN, viewport={'width': 1280, 'height': 720}).new_page()
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text[:300]))
        pg.on('pageerror', lambda e: errors.append(str(e)[:300]))
        t0 = time.time()
        pg.goto(URL, wait_until='domcontentloaded', timeout=180000)
        pg.wait_for_function("window.__sf && window.__sf.net", timeout=180000)
        print('loaded', round(time.time() - t0, 1), 's')
        pg.click('.kb >> nth=0', timeout=180000)
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        pg.screenshot(path=f'{OUT}/circ-menu.png', timeout=60000)
        print('menu title', pg.evaluate("document.getElementById('mapTitle').textContent"), 'map on', pg.evaluate("[...document.querySelectorAll('#menu button[data-k=map]')].map(b => b.dataset.v + ':' + b.classList.contains('on'))"))
        pg.click('#menu button[data-k="mode"][data-v="free"]')
        pg.eval_on_selector('#menu button[data-k="view"][data-v="tp"]', 'b => b.click()')  # (v0.045 설정 판 안)
        pg.click('#startBtn', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'free'", timeout=120000)
        L = pg.evaluate("window.__sf.track.length")
        spots = [('main', -120, 0, 0, 0), ('t1', 200, -1, 0, 0), ('esses', 640, 0, 0, 0), ('bridge', 1530, 0, 0, 0), ('chicane', 2010, 0, 0, 0),
                 ('hairpin', 2205, 0, 0, 0), ('final', L - 240, 0, 0, 0), ('pits', -40, 3, 0.35, 0)]
        for name, s, d, yaw, kmh in spots:
            pg.evaluate(f"({PLACE})({{s: {s}, d: {d}, yaw: {yaw}, kmh: {kmh}}})")
            time.sleep(1.4)
            pg.screenshot(path=f'{OUT}/circ-{name}.png', timeout=60000)
            print(name, json.dumps(pg.evaluate(STATE)))
        # 자갈밭으로 (T1 직진, 브레이크 없이 시속 120km)
        pg.evaluate(f"({PLACE})({{s: 290, d: 1, kmh: 120, gear: 4}})")
        kb = pg.keyboard
        seen = []
        for k in range(5):
            time.sleep(0.45); seen.append(pg.evaluate(STATE))
            pg.screenshot(path=f'{OUT}/circ-gravel-{k}.png', timeout=60000)
        print('gravel', json.dumps(seen))
        # 연석 위로 (T2 바깥)
        pg.evaluate(f"({PLACE})({{s: 3000, d: 6.9, kmh: 110, gear: 4}})")
        kb.down('w'); time.sleep(0.6); print('kerb', json.dumps(pg.evaluate(STATE))); kb.up('w')
        pg.keyboard.press('Escape')
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        # 1인칭 출발선
        pg.eval_on_selector('#menu button[data-k="view"][data-v="fp"]', 'b => b.click()')  # (v0.045 설정 판 안)
        pg.click('#startBtn', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'free'", timeout=120000)
        time.sleep(1.5)
        pg.screenshot(path=f'{OUT}/circ-fp-start.png', timeout=60000)
        pg.evaluate(f"({PLACE})({{s: 150, d: 0, kmh: 0}})")
        time.sleep(1.2)
        pg.screenshot(path=f'{OUT}/circ-fp-t1.png', timeout=60000)
        pg.keyboard.press('Escape')
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        # 레이스 그리드 (3인칭)
        pg.click('#menu button[data-k="mode"][data-v="race"]')
        pg.eval_on_selector('#menu button[data-k="view"][data-v="tp"]', 'b => b.click()')  # (v0.045 설정 판 안)
        pg.click('#startBtn', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'grid'", timeout=120000)
        time.sleep(1.5)
        pg.screenshot(path=f'{OUT}/circ-grid.png', timeout=60000)
        b.close()
    print('errors', [e for e in errors if 'requestFullscreen' not in e][:8])


main()
