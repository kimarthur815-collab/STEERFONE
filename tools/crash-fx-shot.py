#!/usr/bin/env python3
"""사고 연출 확인 (v0.049): 1) 1인칭 자유 주행에서 머리핀 바깥 가드레일을 시속 165km·40°로 뚫음 → 슬로모션 (사고 카메라·위아래 검은 띠·번쩍·색 번짐)
  2) 레이스에서 내 차를 리타이어시킴 → 폭발 (불덩이·검은 연기·불꽃·보닛·문이 날아감) → 불길
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/crash-fx-shot.py [출력 폴더] [그래픽 low|mid|high]
"""
import sys, time, json
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}'
PLACE = """(a) => { const s = window.__sf, c = s.car, t = s.track, i = a.i;
  const h = Math.atan2(t.ty[i], t.tx[i]), lx = -t.ty[i], ly = t.tx[i];
  c.reset(t.x[i] + lx * a.off, t.y[i] + ly * a.off, h + a.ang * Math.PI / 180, t.z[i]);
  c.hint = i; c.u = a.kmh / 3.6; c.gear = 5; }"""
SM = "(() => { const s = window.__sf, w = s.world, g = w.post.grade.uniforms; return { slomo: s.slomo.t, cine: document.body.classList.contains('cine'), flash: +g.uFlash.value.toFixed(2), ca: +g.uCA.value.toFixed(2), chase: +w._chaseT.toFixed(2), kmh: Math.round(s.car.kmh), hp: Math.round(s.car.dmg.hp) }; })()"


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
        pg.eval_on_selector('#menu button[data-k="view"][data-v="fp"]', 'b => b.click()')
        pg.click('#startBtn', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'free'", timeout=120000)
        pg.evaluate("window.__sf.world.debugTod = 0.4")
        time.sleep(1)
        place = lambda **a: pg.evaluate(f"({PLACE})({json.dumps(a)})")
        # 1) 가드레일 뚫기 → 슬로모션
        place(i=1052, off=2.0, ang=40, kmh=165)
        pg.wait_for_function("window.__sf.slomo.t >= 0", timeout=30000, polling=20)
        for k in range(4):
            time.sleep(0.3)
            print('slomo', k, pg.evaluate(SM)); pg.screenshot(path=f'{OUT}/cr-1-slomo{k}.png')
        pg.wait_for_function("window.__sf.slomo.t < 0", timeout=30000)
        print('after', pg.evaluate(SM))
        pg.screenshot(path=f'{OUT}/cr-2-after.png')
        assert not pg.evaluate("document.body.classList.contains('cine')")
        # 2) 레이스에서 리타이어 → 폭발 → 불길 (3인칭)
        pg.keyboard.press('Escape'); pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        pg.click('#menu button[data-k="mode"][data-v="race"]')
        pg.eval_on_selector('#menu button[data-k="view"][data-v="tp"]', 'b => b.click()')
        pg.click('#startBtn'); pg.click('#mapCards .mapcard.on', timeout=120000); pg.wait_for_function("window.__sf.mode === 'race'", timeout=120000)
        time.sleep(2.5)
        pg.evaluate("(() => { const c = window.__sf.car; c.dmg.hit(80, 2.2, 0, 1, 0); })()")
        for k, t in enumerate([0.12, 0.45, 1.6, 4.0]):
            time.sleep(t if k == 0 else t - [0.12, 0.45, 1.6, 4.0][k - 1])
            st = pg.evaluate("(() => { const w = window.__sf.world.wreck; return { flames: w.fx.main.flame.n, smoke: w.fx.main.smoke.n, booms: w.booms || 0, dead: window.__sf.car.dmg.dead, off: [...window.__sf.car.dmg.parts].filter((x) => x === 2).length }; })()")
            print('boom', t, st); pg.screenshot(path=f'{OUT}/cr-3-boom{k}.png')
        print('console errors:', errors or 'none')
        b.close()


if __name__ == '__main__':
    main()
