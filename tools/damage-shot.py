#!/usr/bin/env python3
"""손상 모습 확인 (v0.034): 출발 신호를 멈춰 두고 AI 차 하나를 내 앞에 세워, 부딪힌 셈 쳐서 부서진 모습·연기·불꽃을 찍음
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/damage-shot.py [출력 폴더] [그래픽 low|mid|high]
"""
import sys, time
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}'
CLIP = {'x': 280, 'y': 150, 'width': 760, 'height': 320}
PLACE = """(a) => { const s = window.__sf, me = s.car, c = s.bots[0], h = me.heading;
  c.x = me.x + Math.cos(h) * a.d + Math.sin(h) * (a.s || 0); c.y = me.y + Math.sin(h) * a.d - Math.cos(h) * (a.s || 0); c.heading = h + a.ang; c.u = c.v = c.r = 0; c.z = me.z; }"""


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 1280, 'height': 720}).new_page()
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text[:400]))
        pg.on('pageerror', lambda e: errors.append(str(e)[:400]))
        pg.goto(URL, wait_until='domcontentloaded', timeout=180000)
        pg.wait_for_function("window.__sf && window.__sf.net", timeout=120000)
        pg.click('#lbMain .kb', timeout=180000)
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        pg.evaluate("window.__sf.TEST.hold = true")
        pg.click('#startBtn', timeout=120000); pg.click('#pkNext', timeout=120000); pg.click('#mapCards .mapcard.on', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'grid'", timeout=60000)
        pg.evaluate("window.__sf.world.debugTod = 0.15")
        shot = lambda name, clip=CLIP: pg.screenshot(path=f'{OUT}/{name}.png', timeout=120000, clip=clip)
        place = lambda d, ang, side=0: pg.evaluate(f"({PLACE})({{d: {d}, ang: {ang}, s: {side}}})")
        place(7, 2.3, 0.6); time.sleep(2); shot('d0-clean')
        # 앞 왼쪽 시속 120, 왼옆 95, 앞 80 → 범퍼·스플리터·보닛·전조등·미러·문
        pg.evaluate("(() => { const d = window.__sf.bots[0].dmg; d.hit(120/3.6, 2.25, 0.7, 0.95, 0.3); d.hit(95/3.6, 0.2, 0.95, 0, 1); d.hit(80/3.6, 2.25, -0.3, 1, 0); })()")
        time.sleep(0.5); shot('d1-hit')
        time.sleep(4); shot('d2-after')
        place(6.5, 0.9, -0.4); time.sleep(1.2); shot('d2b-left')
        print('bot hp', round(pg.evaluate("window.__sf.bots[0].dmg.hp"), 1), 'parts', pg.evaluate("[...window.__sf.bots[0].dmg.parts].map((v,i)=>v?i+':'+v:'').filter(Boolean).join(' ')"))
        # 뒤·오른쪽
        pg.evaluate("(() => { const d = window.__sf.bots[0].dmg; d.hit(130/3.6, -2.25, -0.5, -1, 0); d.hit(90/3.6, -1.9, -0.95, 0, -1); })()")
        place(7, -0.6, 0.6); time.sleep(3); place(7, -0.6, 0.6); time.sleep(1); shot('d3-rear')
        # 내 차: 정면 시속 110 → 보닛 덜렁·유리 금·범퍼, 내구도 20% → 연기
        pg.evaluate("(() => { const d = window.__sf.car.dmg; d.hit(110/3.6, 2.25, 0.3, 1, 0); d.hit(70/3.6, 1.9, -0.95, 0.2, -0.98); })()")
        time.sleep(3); shot('d4-me', {'x': 0, 'y': 0, 'width': 1280, 'height': 720})
        pg.evaluate("(() => { const d = window.__sf.car.dmg; d.hp = 20; d.ver++; })()")
        time.sleep(3); shot('d5-smoke', {'x': 0, 'y': 0, 'width': 1280, 'height': 720})
        # 불꽃: 12m 앞 1m 높이
        place(30, 0, 3)
        pg.evaluate("""(() => { const s = window.__sf, me = s.car, h = me.heading;
          for (let i = 0; i < 16; i++) s.FX.sparks.push({ x: me.x + Math.cos(h) * 12 + Math.sin(h) * 1.5, y: me.y + Math.sin(h) * 12 - Math.cos(h) * 1.5, z: me.z + 1, vx: -Math.cos(h) * 10, vy: -Math.sin(h) * 10, k: 1 }); })()""")
        time.sleep(0.1); shot('d6-sparks')
        # 남의 차 리타이어: 검은 연기 + 바퀴
        pg.evaluate("(() => { const d = window.__sf.bots[0].dmg; d.hit(150/3.6, 2.25, 0.8, 1, 0); d.hit(150/3.6, 2.25, 0.8, 1, 0); })()")
        place(9, 2.3, 1.5); time.sleep(3); place(9, 2.3, 1.5); time.sleep(0.6); shot('d7-dead')
        print('bot dead', pg.evaluate("window.__sf.bots[0].dmg.dead"), 'debris', pg.evaluate("window.__sf.world.wreck.debris.list.length"), 'hud', pg.evaluate("document.getElementById('dmgPct').textContent"))
        b.close()
    print('errors', [e for e in errors if 'requestFullscreen' not in e][:8])


main()
