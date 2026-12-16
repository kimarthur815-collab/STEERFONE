#!/usr/bin/env python3
"""충돌 모습 확인 (v0.038)
  1) 가드레일 뚫고 맵 밖으로: 오른쪽 머리핀 바깥(왼쪽, 비탈 아래 약 11m) 가드레일을 시속 160km·45°로 뚫음 → 떨어져 구르는 모습을 3인칭으로 여러 장
  2) 차끼리: AI 차 하나를 앞에 세우고 시속 90km로 옆을 들이받음 → 부딪히는 순간·뒤 (1인칭)
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/crash-shot.py [출력 폴더] [그래픽 low|mid|high] [rail|car|all]
"""
import sys, time, json
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
WHAT = sys.argv[3] if len(sys.argv) > 3 else 'all'
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}'
# 코스 i번 점 왼쪽 off m, 코스 방향에서 ang° (+ 왼쪽), 시속 kmh
PLACE = """(a) => { const s = window.__sf, c = a.bot ? s.bots[0] : s.car, t = s.track, i = a.i;
  const h = Math.atan2(t.ty[i], t.tx[i]), lx = -t.ty[i], ly = t.tx[i];
  c.reset(t.x[i] + lx * a.off, t.y[i] + ly * a.off, h + a.ang * Math.PI / 180, t.z[i]);
  c.hint = i; c.u = a.kmh / 3.6; c.gear = a.kmh > 100 ? 5 : 3; }"""
STATE = "(() => { const c = window.__sf.car; return { t: c.out ? +c.out.t.toFixed(2) : -1, z: +c.z.toFixed(2), pitch: +(c.pitch * 57.3).toFixed(0), roll: +(c.roll * 57.3).toFixed(0), kmh: +c.kmh.toFixed(0), hp: +c.dmg.hp.toFixed(1) }; })()"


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
        place = lambda **a: pg.evaluate(f"({PLACE})({json.dumps(a)})")
        if WHAT in ('rail', 'all'):
            pg.click('#menu button[data-k="mode"][data-v="free"]')
            pg.eval_on_selector('#menu button[data-k="view"][data-v="tp"]', 'b => b.click()')  # (v0.045 설정 판 안)
            pg.click('#startBtn', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
            pg.wait_for_function("window.__sf.mode === 'free'", timeout=120000)
            pg.evaluate("window.__sf.world.debugTod = 0.4")
            time.sleep(1)
            # 머리핀 바깥 비탈 (아래 약 11m) · 그 뒤 낮은 둑 (아래 약 8m)
            for n, (i, ang, kmh) in enumerate([(1052, 40, 165), (1108, 35, 160)]):
                place(i=i, off=2.0, ang=ang, kmh=kmh, bot=False)
                pg.wait_for_function("!!window.__sf.car.out", timeout=60000)
                seen = []
                for k in range(24):
                    st = pg.evaluate(STATE)
                    if st['t'] < 0: break
                    pg.screenshot(path=f'{OUT}/rail{n}-{k:02d}.png', timeout=60000)
                    seen.append(st)
                print('rail', n, json.dumps(seen))
                print('rail', n, 'parts off', pg.evaluate("window.__sf.car.dmg.parts.reduce((a, s, i) => s === 2 ? a + 1 : a, 0)"), 'dead', pg.evaluate("window.__sf.car.dmg.dead"))
                if pg.evaluate("!!window.__sf.car.out"): pg.keyboard.press('r')  # (v0.040부터 사람 차는 R로만 복귀)
                pg.wait_for_function("!window.__sf.car.out", timeout=60000)
                time.sleep(0.5)
            pg.keyboard.press('Escape')
            pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        if WHAT in ('car', 'all'):
            pg.click('#menu button[data-k="mode"][data-v="race"]')
            pg.eval_on_selector('#menu button[data-k="view"][data-v="fp"]', 'b => b.click()')  # (v0.045 설정 판 안)
            pg.evaluate("window.__sf.TEST.hold = true")
            pg.click('#startBtn', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
            pg.wait_for_function("window.__sf.mode === 'grid'", timeout=120000)
            pg.evaluate("window.__sf.world.debugTod = 0.4")
            pg.evaluate("window.__sf.TEST.botsHeld = true; window.__sf.TEST.hold = false")
            pg.wait_for_function("window.__sf.mode === 'race'", timeout=120000)
            # 앞 30m에 AI 차를 비스듬히 세우고 시속 95km로 들이받음
            place(i=36, off=-0.4, ang=75, kmh=0, bot=True)
            place(i=10, off=-0.4, ang=0, kmh=95, bot=False)
            shots = []
            for k in range(10):
                shots.append(pg.evaluate("(() => { const s = window.__sf, c = s.car, o = s.bots[0]; return [+Math.hypot(c.x - o.x, c.y - o.y).toFixed(1), +c.kmh.toFixed(0), +o.kmh.toFixed(0), +(o.r).toFixed(2), +c.dmg.hp.toFixed(1), +o.dmg.hp.toFixed(1)]; })()"))
                pg.screenshot(path=f'{OUT}/car{k:02d}.png', timeout=60000)
            print('car [dist, me kmh, ai kmh, ai yaw rate, me hp, ai hp]', shots)
        b.close()
    print('errors', [e for e in errors if 'requestFullscreen' not in e][:6])


main()
