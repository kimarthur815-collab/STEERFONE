#!/usr/bin/env python3
"""3인칭 속도감 확인 (v0.046): 긴 직선에서 시속 60·150·230km, 가속 직후, 급브레이크, 코너
  카메라 자리(차 기준 뒤·위·옆)와 시야각·가장자리 흐림 세기를 함께 찍어 냄
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/tp-speed-shot.py [출력 폴더] [그래픽 low|mid|high] [맵 coast|circuit] [시점 tp|fp]
"""
import sys, time
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
MAP = sys.argv[3] if len(sys.argv) > 3 else 'coast'
VIEW = sys.argv[4] if len(sys.argv) > 4 else 'tp'
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}&map={MAP}'
# 코스 i번 점에 시속 kmh로 놓음 (도로 가운데, 코스 방향)
PLACE = """(a) => { const s = window.__sf, c = s.car, t = s.track, i = a.i;
  c.reset(t.x[i], t.y[i], Math.atan2(t.ty[i], t.tx[i]), t.z[i]); c.hint = i; c.u = a.kmh / 3.6; c.gear = a.gear; }"""
# 가장 곧은 긴 구간의 시작 (앞으로 len m 동안 방향이 가장 덜 바뀌는 곳) · 가장 급한 굽이 앞 (반지름이 작은 곳 80m 전)
FIND = """() => { const t = window.__sf.track, N = t.count, seg = t.seg, L = Math.round(260 / seg);
  let best = 0, bv = 1e9, tight = 0, tv = 0;
  for (let i = 0; i < N; i += 2) { let turn = 0; for (let k = 0; k < L; k++) { const a = (i + k) % N, b = (a + 1) % N; turn += Math.abs(Math.atan2(t.tx[a] * t.ty[b] - t.ty[a] * t.tx[b], t.tx[a] * t.tx[b] + t.ty[a] * t.ty[b])); } if (turn < bv) { bv = turn; best = i; } }
  const W = Math.round(40 / seg);
  for (let i = 0; i < N; i += 2) { let turn = 0; for (let k = 0; k < W; k++) { const a = (i + k) % N, b = (a + 1) % N; turn += Math.atan2(t.tx[a] * t.ty[b] - t.ty[a] * t.tx[b], t.tx[a] * t.tx[b] + t.ty[a] * t.ty[b]); } if (Math.abs(turn) > tv && Math.abs(turn) < 1.2) { tv = Math.abs(turn); tight = i; } }
  return { straight: best, corner: (tight - Math.round(25 / seg) + N) % N, cornerLeft: true, seg }; }"""
CAM = """() => { const w = window.__sf.world, c = w.cam.position, h = w.post.haze.uniforms, car = window.__sf.car;
  return { back: +c.z.toFixed(2), up: +c.y.toFixed(2), x: +c.x.toFixed(2), pitch: +(w.cam.rotation.x * 57.3).toFixed(1), vfov: +w.camera.fov.toFixed(1),
    blur: +h.uBlur.value.toFixed(2), kmh: Math.round(Math.hypot(car.u, car.v) * 3.6), aLong: +car.accLong.toFixed(1), aLat: +car.accLat.toFixed(1) }; }"""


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
        pg.click('.kb >> nth=0', timeout=180000)
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        pg.click('#menu button[data-k="mode"][data-v="free"]')
        pg.eval_on_selector(f'#menu button[data-k="view"][data-v="{VIEW}"]', 'b => b.click()')
        pg.click('#startBtn', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'free'", timeout=120000)
        pg.evaluate("window.__sf.world.debugTod = 0.45")
        f = pg.evaluate(f"({FIND})()")
        shot = lambda name: pg.screenshot(path=f'{OUT}/{name.replace("tp-", VIEW + "-")}.png', timeout=120000)
        place = lambda i, kmh, gear=5: pg.evaluate(f"({PLACE})({{i: {i}, kmh: {kmh}, gear: {gear}}})")
        cam = lambda: pg.evaluate(f"({CAM})()")
        # 1) 곧은 길 정속: 60 · 150 · 230 (가속을 잠깐 놓아 스프링이 가라앉게)
        for kmh, gear in [(60, 2), (150, 4), (230, 6)]:
            place(f['straight'], kmh, gear)
            pg.keyboard.down('w'); time.sleep(1.2); pg.keyboard.up('w'); time.sleep(0.8)
            print('steady', kmh, cam()); shot(f'tp-steady-{kmh}')
        # 2) 가속 직후: 시속 50에서 끝까지 밟고 0.8초
        place(f['straight'], 50, 2)
        time.sleep(0.6)
        pg.keyboard.down('w'); time.sleep(0.8)
        print('accel', cam()); shot('tp-accel')
        pg.keyboard.up('w')
        # 3) 급브레이크: 시속 200에서 꽉
        place(f['straight'], 200, 6)
        time.sleep(0.8)
        pg.keyboard.down('s'); time.sleep(0.5)
        print('brake', cam()); shot('tp-brake')
        pg.keyboard.up('s')
        # 4) 코너: 급한 굽이 앞 시속 110으로 들어가며 굽는 쪽으로 핸들
        place(f['corner'], 110, 4)
        pg.keyboard.down('w'); time.sleep(0.3)
        turn = pg.evaluate(f"(() => {{ const t = window.__sf.track, i = {f['corner']} + Math.round(30 / {f['seg']}), N = t.count, a = i % N, b2 = (a + 3) % N; return Math.sign(t.tx[a] * t.ty[b2] - t.ty[a] * t.tx[b2]); }})()")
        key = 'a' if turn > 0 else 'd'
        pg.keyboard.down(key); time.sleep(0.9)
        print('corner', 'left' if turn > 0 else 'right', cam()); shot('tp-corner')
        pg.keyboard.up(key); pg.keyboard.up('w')
        print('console errors:', errors or 'none')
        b.close()


if __name__ == '__main__':
    main()
