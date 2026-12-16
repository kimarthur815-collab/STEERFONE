#!/usr/bin/env python3
"""해안 맵 점프대 첫 점프 연출 확인 (v0.074)
  자유 주행·3인칭: 끊긴 자리 앞 back m에 시속 kmh로 세우고 가속 → 옆 카메라·슬로모션·검은 띠 장면을 여러 장 (한 프레임 = 진짜 1/30초로 고정해 한 장씩 그림)
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/jump-shot.py [출력 폴더] [그래픽 low|mid|high] [시속] [틈 앞 거리 m] [몇 프레임마다 한 장] [때 0~1 (없으면 자유 주행 때)]
"""
import sys, json
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
KMH = float(sys.argv[3]) if len(sys.argv) > 3 else 140
BACK = float(sys.argv[4]) if len(sys.argv) > 4 else 45
EVERY = int(sys.argv[5]) if len(sys.argv) > 5 else 6
TOD = float(sys.argv[6]) if len(sys.argv) > 6 else None
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}&map=coast'
PLACE = """(a) => { const s = window.__sf, c = s.car, t = s.track, i = Math.round((t.gap[0] - a.back) / t.seg);
  c.reset(t.x[i], t.y[i], Math.atan2(t.ty[i], t.tx[i]), t.z[i]); c.hint = i; c.u = a.kmh / 3.6; c.gear = 5; s.KB.w = a.kmh >= 110; }"""  # (110 아래면 가속 안 함 — 못 넘는 장면)
STATE = """(() => { const s = window.__sf, c = s.car, j = s.jc; return { jc: +j.t.toFixed(2), s: +c.trackS.toFixed(1), z: +c.z.toFixed(2), kmh: +c.kmh.toFixed(0),
  out: c.out ? (c.out.fell ? 'fell' : 'air') : '-', cine: document.body.classList.contains('cine'), hp: +c.dmg.hp.toFixed(0) }; })()"""


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = b.new_context(storage_state=SEEN, viewport={'width': 1280, 'height': 720}).new_page()
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text[:300]))
        pg.on('pageerror', lambda e: errors.append(str(e)[:300]))
        pg.goto(URL, wait_until='domcontentloaded', timeout=180000)
        pg.wait_for_function("window.__sf && window.__sf.net", timeout=180000)
        pg.eval_on_selector('.kb >> nth=0', 'b => b.click()')
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        pg.eval_on_selector('#menu button[data-k="mode"][data-v="free"]', 'b => b.click()')
        pg.eval_on_selector('#menu button[data-k="view"][data-v="tp"]', 'b => b.click()')
        pg.eval_on_selector('#startBtn', 'b => b.click()')
        pg.wait_for_selector('#mapCards .mapcard.on', timeout=60000)
        pg.eval_on_selector('#mapCards .mapcard.on', 'b => b.click()')
        pg.wait_for_function("window.__sf.mode === 'free'", timeout=180000)
        pg.wait_for_timeout(1500)
        if TOD is not None: pg.evaluate(f"window.__sf.world.debugTod = {TOD}")
        pg.evaluate("window.__sf.TEST.rdt = 1 / 30; window.__sf.TEST.manual = true")
        pg.wait_for_timeout(1500)  # (돌던 프레임이 멈출 때까지)
        pg.evaluate(f"({PLACE})({json.dumps({'kmh': KMH, 'back': BACK})})")
        pg.evaluate("window.__T = performance.now()")
        step = lambda n: pg.evaluate(f"(() => {{ for (let k = 0; k < {n}; k++) window.__sf.frame(window.__T += 1000 / 30); }})()")
        seen, n, k, started, after = [], 0, 0, False, 0
        while n < 400:
            step(1); n += 1
            st = pg.evaluate(STATE)
            if st['jc'] >= 0: started = True
            if started and st['jc'] < 0: after += 1
            if (started and (k % EVERY == 0 or st['jc'] < 0)) or (not started and n % 10 == 0):
                pg.screenshot(path=f'{OUT}/jump-{n:03d}.jpg', type='jpeg', quality=85, timeout=120000)
                seen.append((n, st))
            if started: k += 1
            if after > 12: break
        for row in seen: print(row)
        b.close()
    print('errors', [e for e in errors if 'requestFullscreen' not in e][:6])


if __name__ == '__main__':
    main()
