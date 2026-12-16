#!/usr/bin/env python3
"""맵 밖 운전 확인 (v0.040)
  자유 주행 3인칭: ① 출발선 근처 남쪽 가드레일을 뚫어 두고 모래사장 → 바다 (모래 튐·물보라·물에 뜸)
                  ② 왼쪽 풀밭으로 나가 달리기 (흙 튐), 도로 가장자리 비탈이 이어져 보이는지
                  ③ 부품 알림 (리어 윙을 떨어뜨림) · 1인칭에서 맵 밖
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/offmap-shot.py [출력 폴더] [그래픽 low|mid|high]
"""
import sys, time, json
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}'
# i: 코스 표본, side: 1 왼쪽 / -1 오른쪽으로 향함, 그쪽 가드레일을 뚫어 둠
PLACE = """(a) => { const s = window.__sf, c = s.car, t = s.track, R = t.rails, i = a.i;
  const sd = a.side > 0 ? 0 : 1;
  for (let k = -14; k <= 14; k++) R.breakPanel(sd, R.panelAt(t.s[(i + k + t.count) % t.count]), {});
  const h = Math.atan2(t.ty[i], t.tx[i]) + a.side * Math.PI / 2;
  c.reset(t.x[i], t.y[i], h, t.z[i]); c.hint = i; c.u = a.kmh / 3.6; c.gear = 2; }"""
STATE = """(() => { const c = window.__sf.car, o = c.out; return { kmh: +c.kmh.toFixed(0), out: !!o, up: o ? o.upright : null, kind: o ? o.kind : -1,
  float: o ? !!o.floating : false, d: +c.trackD.toFixed(1), z: +c.z.toFixed(2), hp: +c.dmg.hp.toFixed(1),
  dirt: window.__sf.world.wreck.fx.main.dirt.n, drop: window.__sf.world.wreck.fx.main.drop.n, smoke: window.__sf.world.wreck.fx.main.smoke.n,
  tip: document.getElementById('tip') ? document.getElementById('tip').textContent : '' }; })()"""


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

        def start(view):
            pg.click('#menu button[data-k="mode"][data-v="free"]')
            pg.eval_on_selector(f'#menu button[data-k="view"][data-v="{view}"]', 'b => b.click()')  # (v0.045 설정 판 안)
            pg.click('#startBtn', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
            pg.wait_for_function("window.__sf.mode === 'free'", timeout=120000)
            pg.evaluate("window.__sf.world.debugTod = 0.42")

        def menu():
            pg.keyboard.press('Escape')
            pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)

        kb = pg.keyboard
        # ① 모래사장 → 바다
        start('tp')
        pg.evaluate(f"({PLACE})({{i: 60, side: -1, kmh: 45}})")
        kb.down('w')
        seen = []
        for k in range(7):
            time.sleep(0.7); seen.append(pg.evaluate(STATE))
            pg.screenshot(path=f'{OUT}/off-sea-{k}.png', timeout=60000)
        kb.up('w')
        time.sleep(2.5); seen.append(pg.evaluate(STATE))
        pg.screenshot(path=f'{OUT}/off-sea-float.png', timeout=60000)
        print('sea', json.dumps(seen, ensure_ascii=False))
        kb.press('r'); time.sleep(0.6)
        print('after R', json.dumps(pg.evaluate(STATE), ensure_ascii=False))
        menu()
        # ② 풀밭 (왼쪽) + 도로 가장자리
        start('tp')
        pg.evaluate(f"({PLACE})({{i: 1740, side: 1, kmh: 35}})")
        kb.down('w')
        seen = []
        for k in range(5):
            time.sleep(0.6); seen.append(pg.evaluate(STATE))
            pg.screenshot(path=f'{OUT}/off-grass-{k}.png', timeout=60000)
        kb.down('a'); time.sleep(1.6); kb.up('a')
        for k in range(3):
            time.sleep(0.6); seen.append(pg.evaluate(STATE))
            pg.screenshot(path=f'{OUT}/off-back-{k}.png', timeout=60000)
        kb.up('w')
        print('grass', json.dumps(seen, ensure_ascii=False))
        # ③ 부품 알림: 리어 윙을 떨어뜨림 (뒤에서 세게)
        pg.evaluate("(() => { const d = window.__sf.car.dmg; d.hit(32, -2.25, 0, -1, 0); d.hit(30, -2.25, 0.3, -1, 0); })()")
        time.sleep(0.5)
        pg.screenshot(path=f'{OUT}/off-notes.png', timeout=60000)
        print('notes', pg.evaluate("[...document.querySelectorAll('#notes .note')].map(n => n.textContent)"))
        menu()
        # ④ 1인칭 맵 밖
        start('fp')
        pg.evaluate(f"({PLACE})({{i: 60, side: -1, kmh: 45}})")
        kb.down('w'); time.sleep(1.6)
        pg.screenshot(path=f'{OUT}/off-fp-0.png', timeout=60000)
        time.sleep(1.2)
        pg.screenshot(path=f'{OUT}/off-fp-1.png', timeout=60000)
        kb.up('w')
        menu()
        b.close()
    print('errors', [e for e in errors if 'requestFullscreen' not in e][:6])


main()
