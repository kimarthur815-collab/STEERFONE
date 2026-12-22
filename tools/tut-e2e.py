#!/usr/bin/env python3
"""튜토리얼 확인 (v0.075): 처음 열면 '키보드로 하기' 뒤 바로 튜토리얼 → 키보드로 여덟 단계를 해냄 → 메뉴로,
   다시 열면 저절로 안 나옴, 메뉴 '튜토리얼'로 다시 시작 → Esc로 끝. 단계마다 스크린샷.
   핸들 폰: 처음 연결하면 튜토리얼 (핸들 폰 문구) → 폰 '메뉴'로 끝 → 폰 메뉴 '튜토리얼'로 다시 → 폰 '복귀'로 복귀 단계까지 세는지
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/tut-e2e.py [출력 폴더] [그래픽 low|mid|high]
"""
import sys, time
from playwright.sync_api import sync_playwright
from e2e import orient  # (폰 기울기 흉내)

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'low'
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}&map=coast'
ST = "(() => { const s = window.__sf, t = s.tut; return { mode: s.mode, on: t.on, i: t.i, ok: t.ok > 0, end: t.end > 0, kmh: Math.round(s.car.kmh), panel: !document.getElementById('tut').hidden, num: document.getElementById('tuNum').textContent, title: document.getElementById('tuTitle').textContent, text: document.getElementById('tuText').textContent, val: document.getElementById('tuVal').textContent }; })()"


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        ctx = b.new_context(locale='ko-KR', viewport={'width': 1280, 'height': 720})
        pg = ctx.new_page()
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text[:300]))
        pg.on('pageerror', lambda e: errors.append(str(e)[:300]))
        st = lambda: pg.evaluate(ST)
        shot = lambda n: pg.screenshot(path=f'{OUT}/tut-{n}.jpg', type='jpeg', quality=85, timeout=120000)

        def until(cond, secs, what):
            t0 = time.time()
            while time.time() - t0 < secs:
                s = st()
                if cond(s): return s
                time.sleep(0.25)
            raise SystemExit(f'timeout: {what} {st()}')

        pg.goto(URL, wait_until='domcontentloaded', timeout=180000)
        pg.wait_for_function("window.__sf && window.__sf.net", timeout=180000)
        pg.evaluate("localStorage.removeItem('steerfone.tut')")
        pg.eval_on_selector('#lbMain .kb', 'b => b.click()')
        s = until(lambda s: s['mode'] == 'free' and s['on'] and s['panel'], 60, '처음 한 번 자동')
        print('1 자동 시작', s)
        pg.evaluate("window.__sf.TEST.rdt = 1 / 30")
        time.sleep(1.5); shot('1-gas')
        # 1) 가속 (v0.093 가속을 먼저)
        s = st(); print(s['title'], '|', s['text'])
        pg.keyboard.down('w'); time.sleep(4); shot('1b-gas')
        s = until(lambda s: s['ok'] or s['i'] >= 1, 120, '시속 80'); print('가속 끝', s['kmh'])
        # 2) 조향: 달리면서
        s = until(lambda s: s['i'] == 1 and not s['ok'], 30, '조향 단계'); print(s['title'], '|', s['text'], s['kmh'])
        pg.keyboard.down('a'); until(lambda s: '✓' in s['val'].split('▶')[0][:4] or s['ok'], 30, '왼쪽'); pg.keyboard.up('a'); shot('2-steer')
        pg.keyboard.down('d'); s = until(lambda s: s['ok'] or s['i'] >= 2, 30, '오른쪽'); pg.keyboard.up('d'); print('조향 끝', s)
        # 3) 브레이크
        s = until(lambda s: s['i'] == 2 and not s['ok'], 30, '브레이크 단계'); print(s['title'], '|', s['text'], s['kmh'])
        pg.keyboard.up('w'); pg.keyboard.down('s'); s = until(lambda s: s['ok'] or s['i'] >= 3, 90, '시속 30 아래'); pg.keyboard.up('s'); print('브레이크 끝', s['kmh'])
        # 4) 사이드 드리프트: 시속 65km까지 가속 → 꺾으면서 W+S
        s = until(lambda s: s['i'] == 3 and not s['ok'], 30, '드리프트 단계'); print(s['title'], '|', s['text'])
        pg.keyboard.down('w'); until(lambda s: s['kmh'] >= 65, 120, '시속 65')
        pg.keyboard.down('a'); pg.keyboard.down('s'); time.sleep(1.2); shot('4-drift')
        s = until(lambda s: s['ok'] or s['i'] >= 4, 90, '드리프트'); pg.keyboard.up('s'); pg.keyboard.up('a'); pg.keyboard.up('w'); print('드리프트 끝', s)
        # 5) 길게 드리프트: W+S로 미끄러뜨렸다가 W만
        s = until(lambda s: s['i'] == 4 and not s['ok'], 30, '길게 드리프트 단계'); print(s['title'], '|', s['text'])
        def sim(sec):  # 게임 시간으로 sec초
            t1 = pg.evaluate('window.__sf.world.time') + sec
            pg.wait_for_function(f'window.__sf.world.time >= {t1}', timeout=60000, polling=20)
        for n in range(8):
            pg.keyboard.press('r'); pg.keyboard.down('w'); d0 = [85, 78, 92, 70][n % 4]  # (커브 앞 자리에서 d0 m 달려가 꺾음 — 코스를 따라 살짝씩 조향)
            pg.evaluate('''(d0) => new Promise((ok) => { const s = window.__sf, t = s.track, c = s.car, s0 = 540; const f = () => { const g = c.trackS - s0; if (g >= d0) { s.KB.a = s.KB.d = false; ok(); return; }
              const j = Math.round((c.trackS + 14) / t.seg) % t.count; let e = Math.atan2(t.y[j] - c.y, t.x[j] - c.x) - c.heading; e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI; s.KB.a = e > 0.04; s.KB.d = e < -0.04; requestAnimationFrame(f); }; f(); })''', d0)
            side = 'd'
            pg.keyboard.down(side); sim(0.2); pg.keyboard.down('s'); sim(0.5)
            if n == 0: shot('5-long')
            sim(0.1); pg.keyboard.up('s'); pg.keyboard.up(side); sim(1.0); s = st(); print('  길게', n, s['val'], s['ok'], s['i']); pg.keyboard.up('w')
            if s['ok'] or s['i'] >= 5: break
        s = until(lambda s: s['ok'] or s['i'] >= 5, 10, 'GOOD 이상'); print('길게 드리프트 끝', s)
        # 6) 부스트: W 두 번 누르고 꾹
        s = until(lambda s: s['i'] == 5 and not s['ok'], 30, '부스트 단계'); print(s['title'], '|', s['text'], s['val'])
        pg.keyboard.down('w'); time.sleep(0.05); pg.keyboard.up('w'); time.sleep(0.05); pg.keyboard.down('w')
        time.sleep(1); shot('6-boost')
        s = until(lambda s: s['ok'] or s['i'] >= 6, 90, '부스트'); pg.keyboard.up('w'); print('부스트 끝', s)
        # 7) 복귀
        s = until(lambda s: s['i'] == 6 and not s['ok'], 30, '복귀 단계'); print(s['title'], '|', s['text'])
        shot('7-reset'); pg.keyboard.press('r')
        # 8) 출발 신호 (v0.111): 먼저 누르면 부정 출발 → 떼면 처음부터 → 꺼지면 바로
        s = until(lambda s: s['i'] == 7 and not s['ok'], 30, '출발 신호 단계'); print(s['title'], '|', s['text'])
        pg.wait_for_function("window.__sf.tut.lamps >= 2", timeout=60000, polling=20); pg.keyboard.down('w')
        pg.wait_for_function("window.__sf.tut.badT >= 0", timeout=20000); shot('8-jump'); pg.keyboard.up('w')
        pg.wait_for_function("window.__sf.tut.badT < 0 && window.__sf.tut.lamps >= 1", timeout=60000)
        pg.wait_for_function("window.__sf.tut.outAt > 0", timeout=90000, polling=20); pg.keyboard.down('w')
        s = until(lambda s: s['ok'] or s['end'], 30, '출발'); pg.keyboard.up('w'); print('출발 신호 끝', s['val'])
        s = until(lambda s: s['end'], 60, '끝 판'); time.sleep(0.8); shot('7b-end'); print('끝 판', s['title'], '|', s['text'])
        s = until(lambda s: s['mode'] == 'menu' and not s['panel'], 120, '메뉴로'); print('메뉴로', s['mode'])
        print('저장', pg.evaluate("localStorage.getItem('steerfone.tut')"))
        shot('9-menu')
        # 다시 열면 저절로 안 나옴 → 메뉴 '튜토리얼' → Esc
        pg.evaluate("window.__sf.TEST.rdt = null")
        pg.reload(wait_until='domcontentloaded', timeout=180000)
        pg.wait_for_function("window.__sf && window.__sf.net", timeout=180000)
        pg.eval_on_selector('#lbMain .kb', 'b => b.click()')
        time.sleep(3); s = st(); print('다시 열기', s['mode'], s['on'])
        assert s['mode'] == 'menu' and not s['on']
        pg.eval_on_selector('#tutBtn', 'b => b.click()')
        s = until(lambda s: s['mode'] == 'free' and s['on'] and s['num'] == '1/8', 60, '메뉴 튜토리얼'); print('메뉴 튜토리얼', s['num'])
        pg.keyboard.press('Escape')
        s = until(lambda s: s['mode'] == 'menu' and not s['on'] and not s['panel'], 60, 'Esc'); print('Esc → 메뉴')
        pg.close(); ctx.close()
        # 핸들 폰 (처음 열기)
        ctx = b.new_context(locale='ko-KR', viewport={'width': 960, 'height': 540})
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)[:300]))
        pg.goto(URL.replace('&map=coast', ''), wait_until='domcontentloaded', timeout=180000)
        pg.wait_for_function("window.__sf && document.querySelector('#qr img')", timeout=180000)
        url = pg.evaluate('window.__sf.net.phoneUrl(0)')
        ph = b.new_context(locale='ko-KR', viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2).new_page()
        ph.on('pageerror', lambda e: errors.append('phone ' + str(e)[:300]))
        ph.goto(url)
        ph.click('#go')
        for _ in range(5): orient(ph, 0); time.sleep(0.05)
        ph.wait_for_function("document.querySelector('#status').classList.contains('ok')", timeout=30000)
        ph.click('#zero')
        s = until(lambda s: s['mode'] == 'free' and s['on'], 60, '핸들 폰 처음 연결 → 튜토리얼'); print('핸들 폰 자동', s['num'], '|', s['text'])
        assert '폰' in s['text'], s['text']
        pg.screenshot(path=f'{OUT}/tut-9-wheel.jpg', type='jpeg', quality=85)
        ph.wait_for_function("!document.getElementById('pad').hidden", timeout=30000)
        ph.click('#padMenu')
        s = until(lambda s: s['mode'] == 'menu' and not s['on'], 60, '폰 메뉴 → 끝'); print('폰 메뉴 → 메뉴')
        ph.wait_for_function("!document.getElementById('menuScreen').hidden && !document.getElementById('pTut').hidden", timeout=30000)
        ph.screenshot(path=f'{OUT}/tut-10-phone-menu.png')
        ph.click('#pTut')
        s = until(lambda s: s['mode'] == 'free' and s['on'] and s['num'] == '1/8', 60, '폰 메뉴 튜토리얼'); print('폰 메뉴 튜토리얼', s['num'])
        pg.evaluate("window.__sf.tut.i = 6; window.__sf.tut.ok = -1; window.__sf.tut.resets = 0")  # (복귀 단계로 건너뛰어 폰 '복귀' 확인)
        ph.wait_for_function("!document.getElementById('pad').hidden", timeout=30000)
        time.sleep(1); ph.click('#reset')
        s = until(lambda s: s['ok'] or s['end'], 60, '폰 복귀'); print('폰 복귀 → 해냄')
        b.close()
    print('errors', [e for e in errors if 'requestFullscreen' not in e][:6])


if __name__ == '__main__':
    main()
