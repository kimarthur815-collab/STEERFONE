#!/usr/bin/env python3
"""급브레이크 자국·갓길 자갈·맵 밖 모래 튐 확인 (v0.043)
  자유 주행 3인칭: ① 시속 140km 직선에서 S(브레이크)만 꽉 → 네 바퀴 자국 (뒤에서 다시 봄)
                  ② 오른쪽 바퀴를 갓길(흙길)에 걸치고 달림 → 그 바퀴에서만 자갈·먼지
                  ③ 사이드 없이 모래사장을 달림 → 모래 알갱이·먼지 구름, 바다에 들어가 물보라
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/brake-shot.py [출력 폴더] [그래픽 low|mid|high]
"""
import sys, time, json
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}'
# i: 코스 표본, d: 옆(+왼쪽) m, yaw: 코스 방향에서 돌림, side: 뚫어 둘 가드레일 (0 왼쪽 · 1 오른쪽 · 없으면 안 뚫음)
PLACE = """(a) => { const s = window.__sf, c = s.car, t = s.track, R = t.rails, i = a.i % t.count;
  if (a.side !== undefined) for (let k = -14; k <= 14; k++) R.breakPanel(a.side, R.panelAt(t.s[(i + k + t.count) % t.count]), {});
  const nx = -t.ty[i], ny = t.tx[i], h = Math.atan2(t.ty[i], t.tx[i]) + (a.yaw || 0);
  c.reset(t.x[i] + nx * (a.d || 0), t.y[i] + ny * (a.d || 0), h, t.z[i]); c.hint = i; c.u = a.kmh / 3.6; c.gear = a.gear || 4; }"""
STATE = """(() => { const s = window.__sf, c = s.car, w = s.world.wreck, o = c.out; return { kmh: +c.kmh.toFixed(0), brk: +(c.brkSkid || 0).toFixed(2), lockF: !!c.lockF,
  d: +c.trackD.toFixed(1), out: !!o, kind: o ? o.kind : -1, skids: w.skids.used, dirt: w.fx.main.dirt.n, drop: w.fx.main.drop.n, smoke: w.fx.main.smoke.n }; })()"""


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
        pg.click('#menu button[data-k="mode"][data-v="free"]')
        pg.eval_on_selector('#menu button[data-k="view"][data-v="tp"]', 'b => b.click()')  # (v0.045 설정 판 안)
        pg.click('#startBtn', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'free'", timeout=120000)
        pg.evaluate("window.__sf.world.debugTod = 0.42")
        kb = pg.keyboard

        # ① 급브레이크
        pg.evaluate(f"({PLACE})({{i: 1880, kmh: 140}})")
        time.sleep(0.4)
        mark = pg.evaluate("({ x: window.__sf.car.x, y: window.__sf.car.y })")
        kb.down('s')
        seen = []
        for k in range(4):
            time.sleep(0.35); seen.append(pg.evaluate(STATE))
            if k == 1: pg.screenshot(path=f'{OUT}/brake-0.png', timeout=60000)
        kb.up('s')
        print('brake', json.dumps(seen, ensure_ascii=False))
        pg.evaluate("""(m) => { const s = window.__sf, c = s.car, t = s.track; let best = 0, bd = 1e18;
          for (let i = 0; i < t.count; i++) { const d = (t.x[i] - m.x) ** 2 + (t.y[i] - m.y) ** 2; if (d < bd) { bd = d; best = i; } }
          let i = best, acc = 0; while (acc < 6) { const j = (i - 1 + t.count) % t.count; acc += Math.hypot(t.x[i] - t.x[j], t.y[i] - t.y[j]); i = j; }
          const d = 2.8, nx = -t.ty[i], ny = t.tx[i]; // 옆 차선에서 자국을 옆으로 봄
          c.reset(t.x[i] + nx * d, t.y[i] + ny * d, Math.atan2(t.ty[i], t.tx[i]), t.z[i]); c.hint = i; }""", mark)
        time.sleep(1.2)
        pg.screenshot(path=f'{OUT}/brake-marks.png', timeout=60000)

        # ② 갓길 (오른쪽 바퀴만 걸침)
        pg.evaluate(f"({PLACE})({{i: 1880, d: -4.9, kmh: 70}})")
        kb.down('w')
        seen = []
        for k in range(3):
            time.sleep(0.5); seen.append(pg.evaluate(STATE))
            pg.screenshot(path=f'{OUT}/shoulder-{k}.png', timeout=60000)
        kb.up('w')
        print('shoulder', json.dumps(seen, ensure_ascii=False))

        # ③ 모래사장 → 바다 (사이드 없이)
        pg.evaluate(f"({PLACE})({{i: 60, yaw: -1.5708, side: 1, kmh: 40, gear: 2}})")
        kb.down('w')
        seen = []
        for k in range(6):
            time.sleep(0.6); seen.append(pg.evaluate(STATE))
            pg.screenshot(path=f'{OUT}/sand-{k}.png', timeout=60000)
        kb.up('w')
        print('sand', json.dumps(seen, ensure_ascii=False))
        pg.keyboard.press('Escape')
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        b.close()
    print('errors', [e for e in errors if 'requestFullscreen' not in e][:6])


main()
