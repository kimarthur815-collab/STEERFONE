#!/usr/bin/env python3
"""맵 바꾸기 (v0.202: 페이지를 다시 안 불러오고 맵만 갈아 끼움)
 first  처음 하는 사람: 코드가 오자마자 '키보드로 하기' → 연습 서킷에서 튜토리얼 → 그만두면 원래 맵의 메뉴
 solo   아직 맵을 만드는 중에 메뉴·시작·탈것을 빨리 누름 → 덮개 → 고르기 → 다른 맵 → 달림 → 또 다른 맵 → 튜토리얼 갔다 옴 → 그래픽 바꾸기 → 결과 화면의 '다음 맵'
 gp     그랑프리: 맵 둘을 이어서 (점수가 이어지나)
 online 방장 겨울·친구 해안 → 들어가면 방장 맵으로 → 방장이 맵을 바꾸면 같이 → 같이 출발 → 그랑프리 다음 맵도 같이 (방은 그대로)
        → (v0.205) 방장이 혼자 다른 맵에서 놀다가 출발해도 친구를 바로 부름, 기다리는 동안 '시작'을 또 눌러도 한 번만 출발
 phone  (v0.205) 폰에서 맵을 고르고, 바뀌는 동안 '시작'을 또 눌러도 탈것 고르기가 달리는 화면 위에 안 뜸
 lost   (v0.205) 그래픽이 꺼졌다 돌아와도 그림이 그대로 (하늘 표·먼 나무·도시 둘레 비침을 다시 굽나)
 tier   (v0.205) 느려서 등급을 낮춘 뒤 전에 만든 맵으로 돌아가도 화면이 나옴
준비: python3 -m http.server 8000 · PeerJS 서버(9000, npm 'peer' 패키지의 peerjs --port 9000 --host 127.0.0.1)
실행: python3 tools/map-e2e.py [first,solo,gp,online,phone,lost,tier] [출력 폴더]
"""
import sys, time
from playwright.sync_api import sync_playwright
from seen import SEEN, opt

WHAT = (sys.argv[1] if len(sys.argv) > 1 else 'first,solo,gp,online,phone,lost,tier').split(',')
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp'
BASE = 'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q=min'
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required']
errors = []


def page(b, name, url, seen=True, init='', size=(640, 360), **kw):
    pg = b.new_context(locale='ko-KR', storage_state=SEEN if seen else None, viewport={'width': size[0], 'height': size[1]}, **kw).new_page()
    if init: pg.add_init_script(init)
    pg.set_default_timeout(120000)
    pg.on('console', lambda m: m.type == 'error' and 'wss://' not in m.text and errors.append((name, m.text[:300])))
    pg.on('pageerror', lambda e: errors.append((name, str(e)[:300] + ' ' + str(e.stack)[:500])))
    pg.goto(url, wait_until='domcontentloaded')
    pg.evaluate('window.__same = 1')  # 다시 불러오면 사라짐
    return pg


def state(pg):
    return pg.evaluate("({ map: __sf.menu.map, tut: !!__sf.track.edge, mode: __sf.mode, ready: __sf.ready, made: [...__sf.MADE.keys()].join(), same: window.__same, cover: !document.getElementById('load').hidden && !document.getElementById('load').classList.contains('done'), W: __sf.world.track === __sf.track, D: __sf.drivers.length })")


def at(pg, map_id, mode, t=120000):
    pg.wait_for_function("([m, k]) => window.__sf && __sf.ready && __sf.menu.map === m && k.includes(__sf.mode)", arg=[map_id, mode.split(',')], timeout=t)
    s = state(pg)
    assert s['same'] == 1 and s['W'] and s['D'] == 3 and not s['cover'], s
    return s


def drives(pg, v=12):
    pg.wait_for_function("['race', 'free'].includes(__sf.mode)", timeout=180000)
    pg.keyboard.down('w')
    pg.wait_for_function(f"__sf.car.kmh > {v}", timeout=180000)
    pg.keyboard.up('w')


def to_menu(pg):
    pg.keyboard.press('Escape')
    pg.click('#pzMenu')
    pg.wait_for_function("__sf.mode === 'menu'")


def pick(pg, map_id, now=False):
    """시작 → 탈것 → 맵 카드. now: 눌러지나 기다리지 않고 바로바로"""
    if now:
        pg.evaluate("document.getElementById('startBtn').click()")
        pg.wait_for_function("!document.getElementById('pick').hidden")
    else:
        pg.click('#startBtn')
    pg.click('#pkNext')
    assert sorted(pg.evaluate("[...document.querySelectorAll('#mapCards [data-map]')].map((x) => x.dataset.map)")) == ['city', 'coast', 'desert', 'winter']
    pg.click(f'#mapCards [data-map="{map_id}"]')


def results(pg):
    """점수 발표까지 가서 건너뜀 → 마지막 결과"""
    pg.wait_for_function("__sf.mode === 'score' && !!__sf.score.res", timeout=240000)
    pg.evaluate("document.getElementById(document.getElementById('rpSkip').offsetParent ? 'rpSkip' : 'scSkip').click()")
    pg.wait_for_function("__sf.score.done", timeout=60000)


def finish(pg):
    """레이스를 바로 끝냄"""
    pg.wait_for_function("__sf.mode === 'race'", timeout=180000)
    pg.evaluate("__sf.race.endAt = __sf.race.time + 0.5")
    results(pg)


def first(b):
    pg = page(b, 'first', BASE + '&map=desert', seen=False)
    pg.evaluate("document.querySelector('#lbMain .kb').click()")  # 세상이 아직 없을 때
    s = at(pg, 'circuit', 'free')
    assert s['tut'] and pg.evaluate('__sf.tut.on'), s
    print('first: 바로 튜토리얼', s['map'])
    drives(pg, 8)
    pg.keyboard.press('Escape')
    pg.screenshot(path=f'{OUT}/map-first.png')
    pg.click('#pzMenu')
    s = at(pg, 'desert', 'menu')
    print('first: 그만두면', s['map'], '만든 것', s['made'])
    pg.context.close()


def solo(b):
    pg = page(b, 'solo', BASE + '&map=coast')
    pg.evaluate("document.querySelector('#lbMain .kb').click()")
    pg.evaluate("document.querySelector('#mModes [data-v=\"free\"]').click()")
    pick(pg, 'desert', now=True)
    s = at(pg, 'desert', 'free')
    print('solo: 켜자마자 눌러서', s['map'], '만든 것', s['made'])
    assert s['made'] == 'desert', s
    drives(pg)
    to_menu(pg)
    for m in ('city', 'winter', 'coast'):
        t = time.time(); pick(pg, m); s = at(pg, m, 'free'); drives(pg); print(f'solo: → {m}', round(time.time() - t, 1), '초', s['made'])
        pg.screenshot(path=f'{OUT}/map-{m}.png'); to_menu(pg)
    # 튜토리얼: 연습 서킷으로 갔다가 하던 맵으로
    pg.click('#tutBtn'); s = at(pg, 'circuit', 'free'); assert s['tut'] and pg.evaluate('__sf.tut.on'), s
    pg.keyboard.press('Escape'); pg.click('#pzMenu'); s = at(pg, 'coast', 'menu'); print('solo: 튜토리얼 갔다가', s['map'], s['made'])
    # 그래픽: 같은 맵을 새로
    pg.evaluate('window.__w = __sf.world'); pg.click('#setBtn'); opt(pg, '#mSet .opt[data-k=gfx]', '중간'); pg.click('#setDone')
    pg.wait_for_function('__sf.ready && __sf.world !== __w'); s = at(pg, 'coast', 'menu'); assert pg.evaluate('__w.gone && __sf.menu.gfx') == 'mid'; print('solo: 그래픽', s)
    # 레이스 → 결과 → '다음 맵' (결과를 보는 동안 미리 만들어짐)
    pg.click('#mModes [data-v="race"]'); pg.click('#startBtn'); pg.click('#pkNext'); pg.click('#mapCards .mapcard.on'); s = at(pg, 'coast', 'grid,race')
    finish(pg)
    pg.wait_for_timeout(5000); assert pg.evaluate("__sf.MADE.size === 2 && !!__sf.MADE.get('coast').e"); print('solo: 결과 화면, 만드는 중', state(pg)['made'])  # (만드는 중에 눌러도 이어서 — 멈추지 않나)
    nxt = pg.evaluate("[...__sf.MADE.keys()].find((k) => k !== 'coast')"); pg.screenshot(path=f'{OUT}/map-result.png'); t = time.time(); pg.click('#scNextMap'); s = at(pg, nxt, 'grid,race'); print('solo: 다음 맵', s['map'], round(time.time() - t, 1), '초', s['made']); assert s['made'] == nxt, s
    pg.context.close()


def gp(b):
    pg = page(b, 'gp', BASE + '&map=winter')
    pg.click('#lbMain .kb'); pg.click('#mModes [data-v="race"]'); pg.evaluate("localStorage.setItem('steerfone.ruleSeen', 'race,gp,surv')")
    opt(pg, '#mMain .opt[data-k=rule]', '그랑프리'); pg.click('#startBtn')
    if pg.evaluate("!document.getElementById('ruleCard').hidden"): pg.click('#rlOk')
    pg.click('#pkNext'); s = at(pg, 'winter', 'grid,race'); cars = pg.evaluate("__sf.others.map((c) => c.kind + c.meta.lv.id).join()")
    finish(pg)
    tot = pg.evaluate("Object.fromEntries(__sf.score.res.rows.map((r) => [r.id, r.total]))"); nxt = pg.inner_text('#scAgain'); print('gp: 1번째 맵 점수', tot, nxt)
    pg.click('#scAgain'); pg.wait_for_function("window.__sf.ready && ['grid', 'race'].includes(__sf.mode) && __sf.menu.map !== 'winter'"); s = state(pg); print('gp: 2번째 맵', s['map'], s['made'])
    assert s['same'] == 1 and cars == pg.evaluate("__sf.others.map((c) => c.kind + c.meta.lv.id).join()")
    finish(pg)
    t2 = pg.evaluate("Object.fromEntries(__sf.score.res.rows.map((r) => [r.id, r.total]))"); print('gp: 합계', t2); assert all(t2[k] > tot[k] for k in tot), (tot, t2)
    pg.context.close()


def go2(q): q.wait_for_function('__sf.PK.on'); q.click('#pkNext')  # (v0.220 방장이 시작하면 친구도 탈것 고르기)
def online(b):
    host = page(b, 'host', BASE + '&map=winter'); guest = page(b, 'guest', BASE + '&map=coast')
    for q in (host, guest):
        q.click('#lbMain .kb'); q.click('#mModes [data-v="online"]')
    host.wait_for_function('window.__sf && __sf.net.code'); host.click('#onCreate'); code = host.evaluate('__sf.online.code')
    guest.wait_for_function('window.__sf'); guest.fill('#onCode', code); guest.click('#onJoin')
    host.wait_for_function('__sf.online.players.length === 2'); s = at(guest, 'winter', 'menu'); print('online: 들어가니', s['map'])
    assert guest.evaluate("__sf.online.role === 'guest' && __sf.menu.mode === 'online'")
    # 방장이 다른 맵으로 출발 → 친구도 같이 (다 될 때까지 기다렸다 같이)
    opt(host, '#mMain .opt[data-k=rule]', '그랑프리')
    host.click('#startBtn')
    if host.evaluate("!document.getElementById('ruleCard').hidden"): host.click('#rlOk')
    host.click('#pkNext'); go2(guest)
    at(host, 'winter', 'grid,race'); at(guest, 'winter', 'grid,race'); print('online: 같이 출발')
    for q in (host, guest): q.wait_for_function("__sf.mode === 'race'", timeout=180000)
    host.evaluate('__sf.race.endAt = __sf.race.time + 0.5')
    for q in (host, guest): results(q)
    print('online: 결과', host.evaluate("__sf.score.res.rows.map((r) => r.id + ':' + r.total).join(' ')"), '|', guest.evaluate("__sf.score.res.rows.map((r) => r.id + ':' + r.total).join(' ')"))
    host.click('#scAgain')
    for q in (host, guest): q.wait_for_function("__sf.ready && __sf.menu.map !== 'winter' && ['grid', 'race'].includes(__sf.mode)")
    a, c = state(host), state(guest); print('online: 다음 맵', a['map'], c['map'], '방', host.evaluate('__sf.online.code') == code, host.evaluate('__sf.online.players.length'))
    assert a['map'] == c['map'] and a['same'] == c['same'] == 1 and host.evaluate('__sf.online.players.length') == 2
    # 방으로 돌아가서 그냥 레이스로 맵을 바꿈
    host.keyboard.press('Escape'); host.click('#pzMenu'); guest.wait_for_function("__sf.mode === 'menu'")
    opt(host, '#mMain .opt[data-k=rule]', '기본'); pick(host, 'desert'); go2(guest)
    at(host, 'desert', 'grid,race'); at(guest, 'desert', 'grid,race'); print('online: 메뉴에서 맵을 바꿔도 같이')
    guest.screenshot(path=f'{OUT}/map-guest.png')
    # 방을 연 채 방장이 혼자 다른 맵에서 놀다가 출발: 친구를 바로 부르나 (예전엔 25초를 다 기다림), 시작을 또 눌러도 한 번만
    host.keyboard.press('Escape'); host.click('#pzMenu'); guest.wait_for_function("__sf.mode === 'menu'"); host.click('#mModes [data-v="free"]'); pick(host, 'coast'); at(host, 'coast', 'free'); to_menu(host)
    host.evaluate("() => { window.__n = 0; const s = __sf.online.start; __sf.online.start = function (m) { window.__n++; return s.call(this, m); }; }"); host.click('#mModes [data-v="online"]'); t = time.time()
    host.evaluate("() => { const $ = (i) => document.getElementById(i); for (let i = 0; i < 2; i++) { $('startBtn').click(); $('pkNext').click(); document.querySelector('#mapCards [data-map=coast]').click(); } window.__m = __sf.mode; }"); assert host.evaluate('__m') == 'menu'; go2(guest); at(guest, 'coast', 'grid,race'); at(host, 'coast', 'grid,race'); t = time.time() - t; host.wait_for_timeout(1500)
    print('online: 혼자 놀다 와서 출발', round(t, 1), '초, 출발', host.evaluate('__n'), '번'); assert t < 20 and host.evaluate('__n') == 1; host.context.close(); guest.context.close()


def phone(b):
    d = page(b, 'display', BASE + '&map=coast'); d.wait_for_function("window.__sf && __sf.ready && document.querySelector('#qr img')")
    ph = page(b, 'phone', d.evaluate('__sf.net.phoneUrl(0)'), size=(844, 390), is_mobile=True, has_touch=True); ph.click('#go'); ph.wait_for_function("document.querySelector('#status').classList.contains('ok')"); ph.click('#zeroBtn')
    ph.wait_for_function("!document.getElementById('menuScreen').hidden"); ph.click('#pModes [data-v="free"]'); ph.click('#mStart'); ph.click('#pcGo'); ph.wait_for_function("!document.getElementById('mapScreen').hidden"); ph.evaluate("document.querySelector('#pMapCards [data-map=city]').click()")
    ph.wait_for_function("!document.getElementById('menuScreen').hidden"); n = ph.evaluate("async () => { let n = 0; while (!document.getElementById('menuScreen').hidden) { document.getElementById('mStart').click(); n++; await new Promise((f) => setTimeout(f, 200)); } return n; }")
    at(d, 'city', 'free'); d.wait_for_timeout(2500); s = d.evaluate("({ mode: __sf.mode, pick: __sf.PK.on, live: __sf.PK.live })"); print('phone: 바뀌는 동안 시작을', n, '번 더 누름', s); assert n and s == {'mode': 'free', 'pick': False, 'live': False}
    ph.context.close(); d.context.close()


def lost(b):
    import io
    from PIL import Image, ImageChops, ImageStat
    pg = page(b, 'lost', BASE + '&map=coast'); pg.click('#lbMain .kb'); pg.click('#mModes [data-v="free"]')
    for m in ('coast', 'desert', 'winter', 'city', 'block'):
        pick(pg, m); at(pg, m, 'free'); pg.wait_for_timeout(800); pg.evaluate("__sf.world.dyn.frozen = true"); shot = lambda: Image.open(io.BytesIO(pg.screenshot())).convert('RGB').resize((64, 36), Image.BOX); a = shot()
        pg.evaluate("() => { const e = __sf.world.renderer.getContext().getExtension('WEBGL_lose_context'); e.loseContext(); setTimeout(() => e.restoreContext(), 300); }"); pg.wait_for_timeout(600); pg.wait_for_function('__sf.ready'); pg.wait_for_timeout(1500)
        d = sum(ImageStat.Stat(ImageChops.difference(a, shot())).mean) / 3; print('lost:', m, '달라진 밝기', round(d, 1)); assert d < 9, (m, d); to_menu(pg)
    pg.context.close()


def tier(b):
    gpu = "{ const g = WebGL2RenderingContext.prototype.getParameter; WebGL2RenderingContext.prototype.getParameter = function (k) { return k === 7937 || k === 37446 ? 'Intel(R) UHD Graphics 630' : g.call(this, k); }; }"
    pg = page(b, 'tier', BASE.replace('&q=min', '') + '&map=desert&all', init=gpu, size=(320, 180)); pg.wait_for_function('window.__sf && __sf.ready'); pg.evaluate("document.querySelector('#lbMain .kb').click()"); pg.evaluate("document.querySelector('#mModes [data-v=free]').click()"); assert pg.evaluate('__sf.world.Q.name') == 'mid'
    go = lambda m: (pg.evaluate("(m) => { document.getElementById('startBtn').click(); document.getElementById('pkNext').click(); document.querySelector(`#mapCards [data-map=${m}]`).click(); }", m), at(pg, m, 'free'))
    go('winter'); pg.evaluate('__sf.world.dyn.onFloor(20)'); pg.keyboard.press('Escape'); pg.evaluate("document.getElementById('pzMenu').click()"); go('desert'); s = pg.evaluate("({ q: __sf.world.Q.name, w: document.getElementById('gl').width, s: __sf.world.dyn.scale })"); print('tier: 낮춘 뒤 돌아온 맵', s); assert s['q'] == 'low' and s['w'] > 50, s
    pg.context.close()


with sync_playwright() as p:
    for w in WHAT:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=ARGS)
        try:
            {'first': first, 'solo': solo, 'gp': gp, 'online': online, 'phone': phone, 'lost': lost, 'tier': tier}[w](b)
        except Exception:
            for c in b.contexts: print(w, '멈춘 자리', state(c.pages[0]), c.pages[0].evaluate("({ on: __sf.online.role, n: __sf.online.players.length, tip: document.getElementById('tip') && document.getElementById('tip').textContent })"))
            raise
        finally:
            print(w, '오류', errors[:4] or '없음'); b.close()
assert not errors, errors
