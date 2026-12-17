#!/usr/bin/env python3
"""달리는 화면 글자판 겹침 확인 (v0.093): 기기·조작마다 출발 신호 / 달리는 중(들어올 시간) / 관전 / 튜토리얼을 찍고,
  메뉴·복귀 단추와 다른 판들이 서로 겹치는 쌍 + 출발 신호 문(3D)과 겹치는 판을 적음
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/hud-shot.py [출력 폴더] [기기들: btn,tilt,pc,split,small]
"""
import sys, json, time
from playwright.sync_api import sync_playwright
from seen import SEEN

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
WHO = (sys.argv[2] if len(sys.argv) > 2 else 'btn,tilt,pc,split').split(',')
DEV = {'btn': (844, 390, True), 'tilt': (844, 390, True), 'small': (667, 375, True), 'pc': (1280, 720, False), 'split': (1280, 720, False)}
RECTS = """() => { const ids = { '메뉴': '#menuBtn', '복귀': '#soloReset', '가운데': '#soloRezero', '들어올 시간': '#endCd', '순위표': '#raceHud', '랩 시간': '#freeHud', '미니맵': '#mmap', '미니맵2': '#mmap2',
    '내구도': '#dmgBox', '속도판': '#meter', '2P표': '#p2Tag', '튜토리얼': '#tut', '도움말': '#tip:not(.off)', '관전': '#watchBar', '반응': '#react', '역주행': '#wrong', '드리프트': '#drift', '연결': '#conn',
    '◀': '#soloBtnPad [data-b="left"]', '▶': '#soloBtnPad [data-b="right"]', '사이드': '#soloBtnPad [data-b="side"]', '부스트': '#soloBtnPad [data-b="boost"]', '브레이크': '#soloBtnPad [data-b="brake"]', '가속': '#soloBtnPad [data-b="gas"]', '가속(기울이기)': '#soloPad .gas span' };
  const R = {}; for (const [k, q] of Object.entries(ids)) { const e = document.querySelector(q); if (!e || !e.offsetParent && getComputedStyle(e).position !== 'fixed' || !e.getClientRects().length) continue; const r = e.getBoundingClientRect(); if (r.width > 1 && r.height > 1) R[k] = [r.left, r.top, r.right, r.bottom].map(Math.round); }
  const w = window.__sf.world, g = w.gantry; // 출발 신호 문의 불판 자리 (화면 화소)
  if (window.__sf.mode === 'grid') { const V = w.camera.position.constructor, b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }, W = innerWidth / (w.split ? 2 : 1), H = innerHeight;
    for (const u of [2.6, -1.8]) for (const dx of [-1.3, 1.3]) for (const y of [5.2, 6.6]) { const p = new V(-u + dx, y, 0).applyMatrix4(g.matrixWorld).project(w.camera); b.x0 = Math.min(b.x0, (p.x + 1) / 2 * W); b.x1 = Math.max(b.x1, (p.x + 1) / 2 * W); b.y0 = Math.min(b.y0, (1 - p.y) / 2 * H); b.y1 = Math.max(b.y1, (1 - p.y) / 2 * H); }
    R['신호등'] = [b.x0, b.y0, b.x1, b.y1].map(Math.round); }
  const n = Object.keys(R), hit = []; for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) { const a = R[n[i]], c = R[n[j]], ox = Math.min(a[2], c[2]) - Math.max(a[0], c[0]), oy = Math.min(a[3], c[3]) - Math.max(a[1], c[1]); if (ox > 2 && oy > 2) hit.push(`${n[i]}×${n[j]} ${ox}x${oy}`); }
  return { hit, R }; }"""


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for who in WHO:
            W, H, touch = DEV[who]
            pg = b.new_context(storage_state=SEEN, viewport={'width': W, 'height': H}, is_mobile=touch, has_touch=touch, device_scale_factor=2 if touch else 1).new_page()
            pg.on('pageerror', lambda e: errors.append((who, str(e)[:300])))
            pg.goto('http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q=low', wait_until='domcontentloaded', timeout=180000)
            pg.wait_for_function("window.__sf && window.__sf.net", timeout=180000)
            ck = lambda q: pg.eval_on_selector(q, 'e => e.click()')
            if touch:
                ck('#solo'); pg.wait_for_function("!document.getElementById('soloZero').hidden", timeout=20000)
                if who == 'tilt':
                    pg.evaluate("window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 0, gamma: -60 }))"); ck('#soloZeroBtn')
                else: ck('#soloBtnMode')
            else: ck('.kb >> nth=0')
            pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)

            def shot(tag):
                time.sleep(0.8); r = pg.evaluate(f"({RECTS})()")
                pg.screenshot(path=f'{OUT}/hud-{who}-{tag}.png', timeout=120000)
                print(who, tag, '겹침:', r['hit'] or '없음')

            def start(mode):
                ck(f'#menu button[data-k="mode"][data-v="{mode}"]'); ck('#startBtn'); ck('#pkNext')
                if mode == 'split': ck('#pkNext')
                pg.wait_for_selector('#mapCards .mapcard.on', timeout=60000); ck('#mapCards .mapcard.on')
            pg.evaluate("window.__sf.TEST.hold = true"); start('split' if who == 'split' else 'race')
            pg.wait_for_function("window.__sf.mode === 'grid'", timeout=120000); pg.evaluate("window.__sf.TEST.lights = 3"); time.sleep(1.5); shot('grid')
            pg.evaluate("window.__sf.TEST.lights = null; window.__sf.TEST.hold = false"); pg.wait_for_function("window.__sf.mode === 'race'", timeout=120000)
            pg.evaluate("(() => { const s = window.__sf, r = s.race; r.racer(s.others[0]).finish = r.time; r.endAt = r.time + 60; })()"); time.sleep(1.5); shot('end')
            if who != 'split':
                pg.evaluate("(() => { const s = window.__sf; s.race.racer(s.car).finish = s.race.time; })()")
                pg.wait_for_function("window.__sf.mode === 'watch'", timeout=120000); shot('watch')
            pg.evaluate("document.getElementById('menuBtn').click()"); pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
            if who != 'split':
                ck('#menu button[data-k="mode"][data-v="free"]'); ck('#tutBtn'); pg.wait_for_function("window.__sf.mode === 'free' && window.__sf.tut.on", timeout=90000); shot('tut')
            pg.context.close()
        b.close()
    print('errors', [e for e in errors if 'requestFullscreen' not in e[1]][:6])


if __name__ == '__main__':
    main()
