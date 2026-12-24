#!/usr/bin/env python3
"""점수 합산 (v0.047) 끝까지: 레이스 1바퀴 (나는 출발선에 서 있고 AI 셋이 달림) → 맨 처음 AI가 들어오면 '남은 시간' 15초
  → 시간이 다 되면 점수 합산 (항목마다 같이 올라감 → 줄 바꿈 → 우승) → 다시 하기 → 남은 시간을 1초로 줄여 바로 끝내고 Enter로 건너뛰기
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/score-e2e.py [출력 폴더]
"""
import sys, time, json
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
URL = 'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q=low'
ROWS = """() => [...document.querySelectorAll('#scRows .sc-row')].map((li) => ({ id: li.dataset.id, i: +getComputedStyle(li).getPropertyValue('--i'),
  name: li.querySelector('.sc-name').firstChild.textContent, total: li.querySelector('.sc-total').textContent, win: li.classList.contains('win') }))"""


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 1280, 'height': 720}).new_page()
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text[:300]))
        pg.on('pageerror', lambda e: errors.append(str(e)[:300]))
        pg.goto(URL, wait_until='domcontentloaded', timeout=180000)
        pg.wait_for_function("window.__sf && window.__sf.net", timeout=180000)
        pg.click('#lbMain .kb', timeout=180000)
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=60000)
        pg.click('#mModes [data-v="race"]')
        pg.click('#menu .opt[data-k="laps"] i.l')
        pg.click('#startBtn'); pg.click('#pkNext'); pg.click('#mapCards .mapcard.on', timeout=120000)
        pg.wait_for_function("window.__sf.mode === 'race'", timeout=60000)
        t0 = time.time()
        # 맨 처음 AI가 들어올 때까지 (나는 가만히)
        pg.wait_for_function("window.__sf.race.endAt !== null", timeout=600000, polling=500)
        st = pg.evaluate("(() => { const r = window.__sf.race; return { t: +r.time.toFixed(1), endAt: +r.endAt.toFixed(1), fin: r.racers.filter((x) => x.finish !== null).length }; })()")
        print('first finish', st, 'real', round(time.time() - t0), 's')
        assert abs(st['endAt'] - st['t'] - 15) < 1.5, st
        time.sleep(1.5)
        assert pg.is_visible('#endCd'), '남은 시간이 보임'
        print('countdown', pg.inner_text('#endCd').replace('\n', ' '), 'hurry', pg.evaluate("document.getElementById('endCd').classList.contains('hurry')"))
        pg.screenshot(path=f'{OUT}/s1-countdown.png')
        pg.wait_for_function("window.__sf.mode === 'score'", timeout=300000, polling=300)
        over = pg.evaluate("(() => { const r = window.__sf.race; return { t: +r.time.toFixed(1), endAt: +r.endAt.toFixed(1), order: r.final.map((x) => x.car.meta.id), fin: r.final.map((x) => x.finish !== null) }; })()")
        print('race over', over)
        assert over['order'][-1] == 'me' and not over['fin'][-1], '못 들어온 나는 맨 뒤'
        pg.wait_for_function("!!window.__sf.score.res", timeout=30000)
        res = pg.evaluate("(() => { const S = window.__sf.score; return { plan: S.plan.map((c) => c.key), rows: S.res.rows.map((r) => ({ id: r.id, total: r.total, rank: r.rank, pts: r.pts, val: r.val })), winner: S.res.winner }; })()")
        print('plan', res['plan'])
        for r in res['rows']: print(' ', r['id'], r['rank'], r['total'], json.dumps(r['pts'], ensure_ascii=False), json.dumps(r['val'], ensure_ascii=False))
        assert res['plan'][-1] == 'pos' and len(res['plan']) >= 3
        for r in res['rows']: assert r['total'] == sum(v for k, v in r['pts'].items() if k != 'rest')  # (v0.176 'rest' = 한꺼번에 보여 주는 나머지 항목의 합)
        # 발표 중간: 두 번째 항목이 올라가는 동안
        pg.wait_for_function("window.__sf.score.i >= 1 && window.__sf.score.ph === 'count'", timeout=60000, polling=50)
        time.sleep(0.35)
        pg.screenshot(path=f'{OUT}/s2-reveal.png')
        print('mid', pg.evaluate(ROWS))
        pg.wait_for_function("window.__sf.score.i === window.__sf.score.plan.length - 1", timeout=120000, polling=100)
        time.sleep(0.9)
        pg.screenshot(path=f'{OUT}/s3-last.png')
        pg.wait_for_function("window.__sf.score.done", timeout=60000)
        time.sleep(0.8)
        pg.screenshot(path=f'{OUT}/s4-winner.png')
        rows = pg.evaluate(ROWS)
        print('final', rows, 'title', pg.inner_text('#scTitle'))
        top = min(rows, key=lambda r: r['i'])
        assert top['id'] == res['winner'] and top['win'], '우승 줄이 맨 위에 밝게'
        assert pg.is_visible('#scAgain') and pg.is_visible('#scMenu')
        print('reveal real seconds', round(time.time() - t0), 'total')
        # 다시 하기 → 출발 → 남은 시간을 1초로 → 끝 → 다음·건너뛰기
        pg.click('#scAgain')
        pg.wait_for_function("__sf.mode === 'menu' && !document.getElementById('pick').hidden") # (v0.229 탈것 고르기부터)
        pg.click('#pkNext'); pg.click('#mapCards [data-map]')
        pg.wait_for_function("window.__sf.mode === 'race'", timeout=60000)
        assert pg.is_hidden('#score') and pg.is_hidden('#endCd')
        time.sleep(1.0)
        pg.evaluate("window.__sf.race.endAt = window.__sf.race.time + 1")
        pg.wait_for_function("!!(window.__sf.score.res)", timeout=60000)
        # (v0.112) Enter·'다음' = 한 항목씩, '건너뛰기' = 끝까지
        pg.wait_for_function("window.__sf.score.i >= 0", timeout=20000)
        i0 = pg.evaluate("window.__sf.score.i"); pg.keyboard.press('Enter'); i1 = pg.evaluate("window.__sf.score.i"); pg.click('#rpNext'); i2 = pg.evaluate("window.__sf.score.i")
        print('next', i0, i1, i2); assert (i1, i2) == (i0 + 1, i0 + 2) or pg.evaluate("window.__sf.score.done")
        if not pg.evaluate("window.__sf.score.done"): pg.click('#rpSkip')
        pg.wait_for_function("window.__sf.score.done", timeout=5000)
        print('skip ok', pg.inner_text('#scTitle'), pg.evaluate("[...document.querySelectorAll('.sc-ttl')].map((e) => e.innerText)"))
        assert pg.evaluate("[...document.querySelectorAll('.sc-ttl b')].every((e) => e.textContent)"), '모두 별명이 있음'
        pg.screenshot(path=f'{OUT}/s5-skip.png')
        pg.keyboard.press('Escape'); pg.evaluate("(() => { const b = document.getElementById('pzMenu'); if (b && b.offsetParent) b.click(); })()")  # (v0.158 일시정지 판 → 메뉴로)
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=30000)
        print('console errors:', errors or 'none')
        b.close()


if __name__ == '__main__':
    main()
