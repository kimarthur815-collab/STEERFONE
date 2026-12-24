#!/usr/bin/env python3
"""온라인 방 테스트: 게임 화면 두 개(방장·친구)를 띄워 방 만들기 → 코드로 들어가기 → 같이 출발 → 서로 차가 보이는지.
준비: 이 폴더에서 `python3 -m http.server 8000`, 다른 곳에서 `npx peerjs --port 9000 --host 127.0.0.1`
실행: python3 tools/online-e2e.py [출력 폴더]
"""
import sys, time
from playwright.sync_api import sync_playwright
from seen import SEEN  # (v0.075) 튜토리얼은 본 걸로 — 바로 메뉴

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
URL = 'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q=low'


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
            '--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required'])
        pages = []
        for name in ('host', 'guest'):
            pg = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 960, 'height': 540}).new_page()
            pg.on('console', lambda m, n=name: m.type == 'error' and errors.append((n, m.text)))
            pg.on('pageerror', lambda e, n=name: errors.append((n, str(e))))
            pg.goto(URL, wait_until='domcontentloaded', timeout=120000)
            pg.wait_for_function("window.__sf && window.__sf.net.peer", timeout=60000)
            pg.click('#lbMain .kb')
            pg.wait_for_function("window.__sf.mode === 'menu'", timeout=20000)
            pg.click('#mModes [data-v="online"]')
            pages.append(pg)
        host, guest = pages

        host.click('#onCreate')
        code = host.evaluate("window.__sf.online.code")
        print('room code', code)
        guest.fill('#onCode', code)
        guest.click('#onJoin')
        host.wait_for_function("window.__sf.online.players.length === 2", timeout=30000)
        guest.wait_for_function("window.__sf.online.role === 'guest' && window.__sf.online.slot === 1", timeout=30000)
        # 방장이 바퀴 1, AI 채움 → 친구 메뉴에 반영, 친구는 못 바꿈
        host.click('#menu .opt[data-k="laps"] i.l')
        guest.wait_for_function("window.__sf.menu.laps === 1", timeout=10000)
        assert guest.evaluate("document.getElementById('startBtn').disabled")
        host.screenshot(path=f'{OUT}/on-1-host-room.png')
        guest.screenshot(path=f'{OUT}/on-1-guest-room.png')

        host.click('#startBtn'); guest.wait_for_function('window.__sf.PK.on', timeout=30000); guest.click('#pkNext')  # (v0.220 친구 화면에도 탈것 고르기)
        host.click('#pkNext'); host.click('#mapCards .mapcard.on', timeout=120000)
        # (v0.208) 이 방식이 처음인 사람은 맵이 그대로여도 설명부터 보고, 다들 '알겠어요'를 누르면 같이 출발
        for pg in pages:
            pg.wait_for_selector('#lrOk', state='visible', timeout=30000)
        print('room rule', [pg.inner_text('#lrTitle') for pg in pages], guest.inner_text('#lrLines').split('\n'))
        guest.screenshot(path=f'{OUT}/on-1-guest-rule.png')
        for pg in pages:
            pg.click('#lrOk')
        for pg in pages:
            pg.wait_for_function("window.__sf.mode === 'grid'", timeout=30000)
        ids = [pg.evaluate("window.__sf.others.map((c) => c.meta.id + (c.remote ? '*' : ''))") for pg in pages]
        print('others host', ids[0], 'guest', ids[1])
        assert sorted(ids[0]) == ['a0*', 'a1*', 'p1*'] or 'p1*' in ids[0], ids
        assert 'p0*' in ids[1] and all(i.endswith('*') for i in ids[1]), ids
        # 같은 출발 자리: 방장의 p1 자리 ≈ 친구 자기 차
        for pg in pages:
            pg.wait_for_function("window.__sf.mode === 'race'", timeout=90000)
        for pg in pages:
            pg.keyboard.down('w')
        t0 = time.time()
        while time.time() - t0 < 60:
            h = host.evaluate("window.__sf.car.kmh"); g = guest.evaluate("window.__sf.car.kmh")
            if h > 40 and g > 40: break
            time.sleep(0.3)
        time.sleep(1)
        # 친구 차: 친구 화면의 실제 위치 vs 방장 화면의 대리 차
        gpos = guest.evaluate("[window.__sf.car.x, window.__sf.car.y]")
        hview = host.evaluate("(() => { const c = window.__sf.others.find((c) => c.meta.id === 'p1'); return [c.x, c.y]; })()")
        hpos = host.evaluate("[window.__sf.car.x, window.__sf.car.y]")
        gview = guest.evaluate("(() => { const c = window.__sf.others.find((c) => c.meta.id === 'p0'); return [c.x, c.y]; })()")
        ai_h = host.evaluate("(() => { const c = window.__sf.others.find((c) => c.meta.id === 'a0'); return [c.x, c.y]; })()")
        ai_g = guest.evaluate("(() => { const c = window.__sf.others.find((c) => c.meta.id === 'a0'); return [c.x, c.y]; })()")
        d = lambda a, b_: ((a[0] - b_[0]) ** 2 + (a[1] - b_[1]) ** 2) ** .5
        print('guest real vs host proxy', round(d(gpos, hview), 2), 'm; host real vs guest proxy', round(d(hpos, gview), 2), 'm; AI a0 host vs guest', round(d(ai_h, ai_g), 2), 'm')
        # (소프트웨어 렌더라 프레임이 느리고 두 화면을 따로 읽어서, 달리는 중 차이는 참고만) → 멈춘 뒤 비교
        assert d(gpos, hview) < 15 and d(hpos, gview) < 15
        host.screenshot(path=f'{OUT}/on-2-host-race.png')
        guest.screenshot(path=f'{OUT}/on-2-guest-race.png')
        for pg in pages:
            pg.keyboard.up('w'); pg.keyboard.down('s')
        left = list(pages); t0 = time.time()
        while left and time.time() - t0 < 90:
            for pg in list(left):
                if pg.evaluate("Math.abs(window.__sf.car.kmh)") < 3: pg.keyboard.up('s'); left.remove(pg)
            time.sleep(0.1)
        # (v0.092) 맞붙어 서면 화면마다 따로 밀어서 자리가 어긋남 → 비교 전에 친구 차를 60m 뒤 도로 가운데로
        guest.evaluate("(() => { const c = window.__sf.car, t = window.__sf.track, i = ((c.hint - Math.round(60 / t.seg)) % t.count + t.count) % t.count; c.reset(t.x[i], t.y[i], Math.atan2(t.ty[i], t.tx[i]), t.z[i]); c.hint = i; })()")
        time.sleep(4)
        print('speeds after stop', [pg.evaluate("[window.__sf.car.u, window.__sf.car.gear, window.__sf.car.kmh]") for pg in pages])
        gpos = guest.evaluate("[window.__sf.car.x, window.__sf.car.y]")
        hview = host.evaluate("(() => { const c = window.__sf.others.find((c) => c.meta.id === 'p1'); return [c.x, c.y]; })()")
        hpos = host.evaluate("[window.__sf.car.x, window.__sf.car.y]")
        gview = guest.evaluate("(() => { const c = window.__sf.others.find((c) => c.meta.id === 'p0'); return [c.x, c.y]; })()")
        print('stopped: guest real vs host proxy', round(d(gpos, hview), 3), 'm; host real vs guest proxy', round(d(hpos, gview), 3), 'm')
        dbg = guest.evaluate("(() => { const s = window.__sf, c = s.others.find((c) => c.meta.id === 'p0'); return { c: [c.x, c.y, c.u], t: [c.net.x, c.net.y], me: [s.car.x, s.car.y], near: s.others.concat([s.car]).map((o) => Math.hypot(o.x - c.x, o.y - c.y).toFixed(2)) }; })()")
        print('guest p0 proxy debug', dbg, 'host real', hpos, host.evaluate("window.__sf.car.kmh"))
        dbg2 = host.evaluate("(() => { const s = window.__sf, c = s.others.find((c) => c.meta.id === 'p1'); return { c: [c.x, c.y, c.u], t: c.net && [c.net.x, c.net.y], near: s.others.concat([s.car]).map((o) => o.meta.id + ':' + Math.hypot(o.x - c.x, o.y - c.y).toFixed(2)) }; })()")
        print('host p1 proxy debug', dbg2, 'guest real', gpos)
        # (v0.176) 비탈에선 선 차도 천천히 굴러감 → 구르는 빠르기만큼 늦게 보이는 거리(0.4초)를 봐줌
        lag = [0.5 + 0.4 * abs(pg.evaluate("window.__sf.car.u")) for pg in (guest, host)]
        assert d(gpos, hview) < lag[0] and d(hpos, gview) < lag[1], lag
        fps = [pg.evaluate("new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); })") for pg in pages]
        print('test fps', fps)
        # 손상 (v0.034): 방장 차·친구 차가 부서지면 상대 화면에도 (부품·내구도)
        host.evaluate("window.__sf.car.dmg.hit(150/3.6, 2.25, 0, 1, 0)")
        guest.evaluate("window.__sf.car.dmg.hit(120/3.6, -2.25, 0.3, -1, 0)")
        guest.wait_for_function("(() => { const c = window.__sf.others.find((c) => c.meta.id === 'p0'); return c.dmg.parts.join() === %s && Math.abs(c.dmg.hp - %f) < 0.2; })()"
                                % (repr(','.join(map(str, host.evaluate("[...window.__sf.car.dmg.parts]")))), host.evaluate("window.__sf.car.dmg.hp")), timeout=20000)
        host.wait_for_function("(() => { const c = window.__sf.others.find((c) => c.meta.id === 'p1'); return c.dmg.parts.join() === %s && c.dmg.dents.length === %d; })()"
                               % (repr(','.join(map(str, guest.evaluate("[...window.__sf.car.dmg.parts]")))), guest.evaluate("window.__sf.car.dmg.dents.length")), timeout=20000)
        print('damage synced both ways: host hp', round(host.evaluate("window.__sf.car.dmg.hp"), 1), 'guest hp', round(guest.evaluate("window.__sf.car.dmg.hp"), 1))
        tower = guest.evaluate("document.getElementById('tRows').innerText")
        print('guest tower:', tower.replace('\n', ' | '))

        # 친구가 나가면 방장 화면에서 '나감'
        # 관전 (v0.036): 친구가 먼저 끝나면(완주한 셈 침) → 3인칭 → 방장·AI 차 관전, 차를 바꾸면 그 차 뒤
        guest.evaluate("(() => { const s = window.__sf, r = s.race.racer(s.car); r.cross = s.race.laps + 1; r.finish = s.race.time; })()")
        guest.wait_for_function("window.__sf.mode === 'watch'", timeout=120000)
        w0 = guest.evaluate("window.__sf.WATCH.car.meta.id")
        guest.keyboard.press('ArrowRight')
        guest.wait_for_function(f"window.__sf.WATCH.car.meta.id !== '{w0}'", timeout=20000)
        host.wait_for_function("window.__sf.race.racer(window.__sf.others.find((c) => c.meta.id === 'p1')).finish !== null", timeout=20000)
        print('guest finished → watching', w0, '→', guest.evaluate("window.__sf.WATCH.car.meta.id"), '(host sees guest finished)')
        guest.screenshot(path=f'{OUT}/on-3-guest-watch.png')
        guest.close()
        host.wait_for_function("window.__sf.others.find((c) => c.meta.id === 'p1').gone", timeout=20000)
        print('guest left → host marks gone')
        host.keyboard.press('Escape'); host.click('#pzMenu')  # (v0.158 일시정지 판 → 메뉴로)
        host.wait_for_function("window.__sf.mode === 'menu'", timeout=10000)
        host.wait_for_function("window.__sf.online.players.length === 1", timeout=15000)
        print('host back to room, players 1')
        host.screenshot(path=f'{OUT}/on-3-host-after.png')
        b.close()
    bad = [e for e in errors if 'favicon' not in e[1] and 'AudioContext' not in e[1] and 'wss://' not in e[1] and 'ERR_' not in e[1]]
    print('errors', bad)
    assert not bad


main()
