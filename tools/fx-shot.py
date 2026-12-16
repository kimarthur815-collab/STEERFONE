#!/usr/bin/env python3
"""달릴 때 이펙트·부스트 확인 (v0.048): 3인칭 자유 주행 — 부스트(W 두 번 누르고 있기) 불꽃·게이지·시야 → 가속을 떼면 배기 불꽃 타닥
  → 시속 200km에서 급브레이크 (디스크 달아오름) → 사이드 드리프트 연기 → 레이스에서 앞차 후미등 빛 꼬리 (1인칭)
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/fx-shot.py [출력 폴더] [그래픽 low|mid|high]
"""
import sys, time
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}'
PLACE = """(a) => { const s = window.__sf, c = s.car, t = s.track, i = a.i;
  c.reset(t.x[i], t.y[i], Math.atan2(t.ty[i], t.tx[i]), t.z[i]); c.hint = i; c.u = a.kmh / 3.6; c.gear = a.gear; }"""
FIND = """() => { const t = window.__sf.track, N = t.count, L = Math.round(300 / t.seg);
  let best = 0, bv = 1e9;
  for (let i = 0; i < N; i += 2) { let turn = 0; for (let k = 0; k < L; k++) { const a = (i + k) % N, b = (a + 1) % N; turn += Math.abs(Math.atan2(t.tx[a] * t.ty[b] - t.ty[a] * t.tx[b], t.tx[a] * t.tx[b] + t.ty[a] * t.ty[b])); } if (turn < bv) { bv = turn; best = i; } }
  return best; }"""
ST = "(() => { const c = window.__sf.car, w = window.__sf.world; return { kmh: Math.round(c.kmh), boost: c.boost.on, g: +c.boost.g.toFixed(2), n: c.boost.n, flames: w.wreck.fx.main.flame.n, smoke: w.wreck.fx.main.smoke.n, trails: w.wreck.trails.mesh.geometry.instanceCount, heat: +(w.wreck ? 0 : 0), fov: +w.camera.fov.toFixed(1) }; })()"


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = b.new_context(storage_state=SEEN, viewport={'width': 1280, 'height': 720}).new_page()
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text[:300]))
        pg.on('pageerror', lambda e: errors.append(str(e)[:300]))
        pg.goto(URL, wait_until='domcontentloaded', timeout=180000)
        pg.wait_for_function("window.__sf && window.__sf.net", timeout=180000)
        pg.click('.kb >> nth=0', timeout=180000)
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        pg.click('#menu button[data-k="mode"][data-v="free"]')
        pg.eval_on_selector('#menu button[data-k="view"][data-v="tp"]', 'b => b.click()')
        pg.click('#startBtn', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'free'", timeout=120000)
        pg.evaluate("window.__sf.world.debugTod = 0.45")
        i0 = pg.evaluate(f"({FIND})()")
        place = lambda kmh, gear: pg.evaluate(f"({PLACE})({{i: {i0}, kmh: {kmh}, gear: {gear}}})")
        shot = lambda n: pg.screenshot(path=f'{OUT}/{n}.png', timeout=120000)
        st = lambda: pg.evaluate(ST)
        # 1) 부스트: 시속 120에서 W 짧게 → 떼고 → 다시 누른 채로 (안 켜지면 다시)
        place(120, 4)
        pg.evaluate("window.__sf.car.boost.g = 1")
        # (소프트웨어 렌더는 프레임이 느려 키 사이가 벌어짐 → 페이지 안에서 W 누름·뗌·누름을 한 번에)
        KEY = "(t) => window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyW', key: 'w' }))"
        pg.evaluate(f"(() => {{ const f = {KEY}; f('keydown'); f('keyup'); f('keydown'); }})()")
        pg.wait_for_function("window.__sf.car.boost.on", timeout=10000)
        time.sleep(1.0)
        print('boost', st()); shot('fx-1-boost')
        assert pg.evaluate("window.__sf.car.boost.on || window.__sf.car.boost.n > 0"), '부스트가 켜짐'
        time.sleep(1.2)
        # 2) 가속 떼기 → 배기 불꽃 타닥
        pg.evaluate(f"(() => {{ const f = {KEY}; f('keyup'); }})()"); time.sleep(0.12)
        print('lift', st()); shot('fx-2-pop')
        # 3) 시속 200에서 급브레이크 → 디스크 달아오름
        place(205, 6); pg.keyboard.down('s'); time.sleep(1.6)
        heat = pg.evaluate("(() => { const w = window.__sf.world, mo = w._meOutside(), look = mo.userData.look, e = mo.models[0].own.disc.emissive; return [+(look.heat || 0).toFixed(2), +e.r.toFixed(2), +e.g.toFixed(2)]; })()")
        print('brake heat', heat, st()); shot('fx-3-brake')
        pg.keyboard.up('s'); time.sleep(0.4)
        # 4) 사이드 드리프트 연기
        place(100, 3); pg.keyboard.down('w'); pg.keyboard.down('a'); time.sleep(0.3); pg.keyboard.down('s'); time.sleep(0.6); pg.keyboard.up('s'); time.sleep(0.8)
        print('drift', st()); shot('fx-4-drift')
        pg.keyboard.up('a'); pg.keyboard.up('w')
        # 5) 내 차 후미등 꼬리 (3인칭, 시속 200)
        place(200, 6); pg.keyboard.down('w'); time.sleep(1.0)
        print('trail', st()); shot('fx-5-trail')
        pg.keyboard.up('w')
        # 6) 레이스 1인칭: 앞서 달리는 AI 차 후미등 꼬리
        pg.keyboard.press('Escape'); pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        pg.click('#menu button[data-k="mode"][data-v="race"]')
        pg.eval_on_selector('#menu button[data-k="view"][data-v="fp"]', 'b => b.click()')
        pg.click('#startBtn'); pg.click('#mapCards .mapcard.on', timeout=120000); pg.wait_for_function("window.__sf.mode === 'race'", timeout=120000)
        pg.wait_for_function("window.__sf.others.some((c) => c.kmh > 170)", timeout=240000, polling=200)
        # 그 AI 차 22m 뒤 같은 빠르기로 내 차를 옮겨 놓고 따라감
        pg.evaluate("(() => { const s = window.__sf, a = s.others.find((c) => c.kmh > 170), c = s.car, ch = Math.cos(a.heading), sh = Math.sin(a.heading); c.reset(a.x - ch * 22, a.y - sh * 22, a.heading, a.z); c.hint = a.hint; c.u = a.u; c.gear = a.gear; })()")
        pg.keyboard.down('w'); time.sleep(0.5)
        print('race trail', st()); shot('fx-6-race-trail')
        pg.keyboard.up('w')
        print('console errors:', errors or 'none')
        b.close()


if __name__ == '__main__':
    main()
