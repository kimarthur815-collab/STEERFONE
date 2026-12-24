#!/usr/bin/env python3
"""온라인 점수 합산 (v0.047): 방장·친구 두 화면 → 1바퀴 레이스 → 조금 달림 → (시험: 방장 쪽 AI 하나를 완주로 표시)
  → 친구 화면에도 '남은 시간' → 15초 뒤 방장이 끝냄 → 친구가 기록을 보내고 → 둘 다 같은 점수로 발표 (이름은 각자 '나')
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/online-score-e2e.py [출력 폴더]
"""
import sys, time
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
URL = 'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q=low'
RES = """() => { const S = window.__sf.score; return S.res && { winner: S.res.winner, rows: S.res.rows.map((r) => [r.id, r.total, r.rank, r.pts.pos, r.val.top]).sort(),
  names: [...document.querySelectorAll('#scRows .sc-row')].map((li) => li.dataset.id + ':' + li.querySelector('.sc-name').firstChild.textContent) }; }"""


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
            '--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required'])
        pages = []
        for name in ('host', 'guest'):
            pg = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 960, 'height': 540}).new_page()
            pg.on('console', lambda m, n=name: m.type == 'error' and 'PeerJS' not in m.text and errors.append((n, m.text[:200])))
            pg.on('pageerror', lambda e, n=name: errors.append((n, str(e)[:200])))
            pg.goto(URL, wait_until='domcontentloaded', timeout=120000)
            pg.wait_for_function("window.__sf && window.__sf.net.peer", timeout=60000)
            pg.click('#lbMain .kb')
            pg.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
            pg.click('#mModes [data-v="online"]')
            pages.append(pg)
        host, guest = pages
        host.click('#onCreate')
        code = host.evaluate("window.__sf.online.code")
        guest.fill('#onCode', code)
        guest.click('#onJoin')
        host.wait_for_function("window.__sf.online.players.length === 2", timeout=30000)
        host.click('#menu .opt[data-k="laps"] i.l')
        guest.wait_for_function("window.__sf.menu.laps === 1", timeout=10000)
        host.click('#startBtn'); guest.wait_for_function('window.__sf.PK.on', timeout=30000); guest.click('#pkNext')  # (v0.220 친구 화면에도 탈것 고르기)
        host.click('#pkNext'); host.click('#mapCards .mapcard.on', timeout=120000)
        for pg in pages: pg.wait_for_function("window.__sf.mode === 'race'", timeout=90000)
        for pg in pages: pg.keyboard.down('w')
        time.sleep(6)
        for pg in pages: pg.keyboard.up('w')
        # 시험: 방장 쪽 AI a0을 완주로 → 방장이 남은 시간을 정해 알림
        host.evaluate("(() => { const r = window.__sf.race; r.racers.find((x) => x.car.meta.id === 'a0').finish = r.time; })()")
        guest.wait_for_function("window.__sf.race.endAt !== null && !document.getElementById('endCd').hidden", timeout=30000)
        left = guest.evaluate("window.__sf.race.endAt - window.__sf.race.time")
        print('guest countdown left', round(left, 1), guest.inner_text('#endCd').replace('\n', ' '))
        assert 8 < left <= 15.5
        guest.screenshot(path=f'{OUT}/os-1-guest-countdown.png')
        for pg in pages: pg.wait_for_function("window.__sf.mode === 'score'", timeout=180000, polling=300)
        for pg in pages: pg.wait_for_function("!!window.__sf.score.res", timeout=30000)
        print('host order', host.evaluate("window.__sf.race.final.map((r) => r.car.meta.id)"), 'guest order', guest.evaluate("window.__sf.race.final.map((r) => r.car.meta.id)"))
        time.sleep(1.5)
        guest.screenshot(path=f'{OUT}/os-2-guest-reveal.png')
        for pg in pages: pg.click('#rpSkip')
        for pg in pages: pg.wait_for_function("window.__sf.score.done", timeout=10000)
        rh, rg = host.evaluate(f"({RES})()"), guest.evaluate(f"({RES})()")
        print('host', rh); print('guest', rg)
        assert rh['rows'] == rg['rows'] and rh['winner'] == rg['winner'], '둘 다 같은 점수'
        assert 'p0:나' in rh['names'] and 'p1:나' in rg['names'] and 'p1:P2' in rh['names'] and 'p0:P1' in rg['names'], '이름은 각자'
        top_p1 = int(''.join(ch for ch in [r for r in rh['rows'] if r[0] == 'p1'][0][4] if ch.isdigit()))
        assert top_p1 > 30, f'친구가 보낸 기록(최고 속도 {top_p1})이 들어감'
        assert guest.evaluate("document.getElementById('scAgain').disabled"), '친구는 다시 하기 대신 방장 기다림'
        guest.screenshot(path=f'{OUT}/os-3-guest-final.png')
        host.click('#scMenu')
        guest.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
        print('back to room ok')
        print('errors', errors or 'none')
        b.close()


if __name__ == '__main__':
    main()
