#!/usr/bin/env python3
"""사이드브레이크 드리프트 확인 (v0.039)
  자유 주행 시속 100km 직선에서: 왼쪽으로 꺾으며 W+S(사이드) → 놓고 역핸들 + 가속 → 타이어 연기·바퀴 자국·드리프트 각 표시·사이드 불
  1인칭·3인칭 둘 다 (메뉴 '시점')
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/drift-shot.py [출력 폴더] [그래픽 low|mid|high]
"""
import sys, time, json
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}'
PLACE = """(a) => { const s = window.__sf, c = s.car, t = s.track, i = a.i;
  c.reset(t.x[i], t.y[i], Math.atan2(t.ty[i], t.tx[i]), t.z[i]); c.hint = i; c.u = a.kmh / 3.6; c.gear = 4; }"""
STATE = "(() => { const c = window.__sf.car; return { kmh: +c.kmh.toFixed(0), beta: +(Math.atan2(c.v, Math.abs(c.u)) * 57.3).toFixed(0), hb: !!c.hb, drift: +(c.driftT || 0).toFixed(2), smoke: window.__sf.world.wreck.fx.main.smoke.n, skids: window.__sf.world.wreck.skids.used, lamp: !document.getElementById('hbLamp').hidden, tag: document.getElementById('drift').hidden ? '' : document.getElementById('driftDeg').textContent }; })()"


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
        for view in ['tp', 'fp']:
            pg.click('#menu button[data-k="mode"][data-v="free"]')
            pg.eval_on_selector(f'#menu button[data-k="view"][data-v="{view}"]', 'b => b.click()')  # (v0.045 설정 판 안)
            pg.click('#startBtn', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
            pg.wait_for_function("window.__sf.mode === 'free'", timeout=120000)
            pg.evaluate("window.__sf.world.debugTod = 0.42")
            pg.evaluate(f"({PLACE})({{i: 1880 % window.__sf.track.count, kmh: 100}})")
            kb = pg.keyboard
            kb.down('w'); time.sleep(0.6)
            kb.down('a'); time.sleep(0.5)
            kb.down('s')  # W+S = 사이드
            mark = pg.evaluate("({ x: window.__sf.car.x, y: window.__sf.car.y })")
            seen = []
            for k in range(3):
                time.sleep(0.35); seen.append(pg.evaluate(STATE))
                if k == 1: pg.screenshot(path=f'{OUT}/drift-{view}-0.png', timeout=60000)
            kb.up('s'); kb.up('a'); kb.down('d')  # 놓고 역핸들 + 가속
            for k in range(4):
                time.sleep(0.5); seen.append(pg.evaluate(STATE))
                pg.screenshot(path=f'{OUT}/drift-{view}-{k + 1}.png', timeout=60000)
            kb.up('d'); kb.up('w')
            print(view, json.dumps(seen, ensure_ascii=False))
            if view == 'tp':  # 자국 확인: 미끄러지기 시작한 곳 12m 앞에 세워 놓고 그쪽을 봄
                pg.evaluate("""(m) => { const s = window.__sf, c = s.car, t = s.track; let best = 0, bd = 1e18;
                  for (let i = 0; i < t.count; i++) { const d = (t.x[i] - m.x) ** 2 + (t.y[i] - m.y) ** 2; if (d < bd) { bd = d; best = i; } }
                  let i = best, acc = 0; while (acc < 12) { const j = (i - 1 + t.count) % t.count; acc += Math.hypot(t.x[i] - t.x[j], t.y[i] - t.y[j]); i = j; }
                  c.reset(t.x[i], t.y[i], Math.atan2(t.ty[i], t.tx[i]), t.z[i]); c.hint = i; }""", mark)
                time.sleep(1.2)
                pg.screenshot(path=f'{OUT}/drift-marks.png', timeout=60000)
            pg.keyboard.press('Escape')
            pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        b.close()
    print('errors', [e for e in errors if 'requestFullscreen' not in e][:6])


main()
