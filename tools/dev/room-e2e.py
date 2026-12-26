"""(v0.220) 온라인 방 시험: 준비 완료해야 출발 (v0.249) · 바퀴 수와 AI 실력이 방장 것 / 내 것으로 맞게 보이고 돌아오는지
준비: 저장소에서 python3 -m http.server 8000, 다른 곳에서 npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/dev/room-e2e.py [set] [A,B,C…]   (set = 바퀴·AI 실력, A 준비해야 시작 · B 다시 하기 · C 25초 기다려도 · D·E 방장이 그만둠·뒤로 · F 자유 주행 중 · G 튜토리얼 중 · H 다른 맵 · I 그랑프리 맵 고르기 · J 셋이서 · K 방이 닫힘)"""
import os, sys, time
from playwright.sync_api import sync_playwright

PORT = os.environ.get('PORT', '8000'); URL = f'http://127.0.0.1:{PORT}/index.html?peer=127.0.0.1:9000&q=min'
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns']
WHICH = set(','.join(sys.argv[1:]).split(',')) if len(sys.argv) > 1 else {'set', *'ABCDEFGHIJK'}
ok, errs = [], []


def page(b, name, ls=None, mp='desert'):
    st = {'steerfone.tut': '1', 'steerfone.ctrlSeen': 'btn,tilt,manual', 'steerfone.music': 'off', 'steerfone.ruleSeen': 'race,gp,surv', **(ls or {})}
    g = b.new_context(locale='ko-KR', viewport={'width': 960, 'height': 540}, storage_state={'cookies': [], 'origins': [{'origin': f'http://127.0.0.1:{PORT}', 'localStorage': [{'name': k, 'value': v} for k, v in st.items()]}]}).new_page()
    g.set_default_timeout(120000); g.on('pageerror', lambda e: errs.append((name, str(e)[:300])))
    g.route(lambda u: not (u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:')), lambda r: r.abort())
    g.goto(f'{URL}&map={mp}', wait_until='domcontentloaded'); g.wait_for_function('window.__sf && __sf.ready && __sf.net.code')
    return g


def menu(g, mode): click(g, '#lbMain .kb'); g.wait_for_function("__sf.mode === 'menu'"); tab(g, mode)
def click(g, sel): g.eval_on_selector(sel, 'b => b.click()')
def tab(g, m): click(g, f'#mModes [data-v="{m}"]')
def rule(g, v):
    while g.evaluate('__sf.menu.rule') != v: click(g, '#menu .opt[data-k=rule]')
def level(g, v):
    while g.evaluate('__sf.menu.level') != v: click(g, '#menu .opt[data-k=level]')
def laps(g, n):
    g.evaluate("(n) => { const b = document.querySelector('#menu .opt[data-k=laps]'), k = (t, code) => window.dispatchEvent(new KeyboardEvent(t, { code })); b.focus(); while (__sf.menu.laps !== n) { const c = __sf.menu.laps < n ? 'ArrowRight' : 'ArrowLeft'; k('keydown', c); k('keyup', c); } }", n)
def join(g, code): g.fill('#onCode', code); g.click('#onJoin'); g.wait_for_function("__sf.online.role === 'guest'"); time.sleep(.4)
def tomenu(host, *guests):
    host.keyboard.press('Escape'); click(host, '#pzMenu')
    for g in (host, *guests): g.wait_for_function("__sf.mode === 'menu' && __sf.ready")
    time.sleep(.4)
def yes(what, v, info=''): ok.append(bool(v)); print(('  ok ' if v else '!! 틀림 ') + what, info)
def eq(what, got, want): yes(what, got == want, f'{got}' if got == want else f'{got} (여야 함 {want})')
pk = lambda g: g.evaluate("({ on: __sf.PK.on, car: __sf.menu.car, screen: __sf.mode })")
tip = lambda g: g.evaluate("(() => { const t = document.getElementById('tip'); return t.classList.contains('off') ? '' : t.textContent; })()")
kinds = lambda g: g.evaluate("Object.fromEntries([[__sf.car.meta.id, __sf.car.kind], ...__sf.others.filter((c) => c.meta.id[0] === 'p').map((c) => [c.meta.id, c.kind])])")
S = lambda g: g.evaluate("(() => { const m = __sf.menu; return [m.mode, m.laps, m.level, m.rule, m.aifill]; })()")


def settings(b):
    host = page(b, 'host', {'steerfone.level': 'normal'}); guest = page(b, 'guest', {'steerfone.level': 'easy'})
    menu(host, 'race'); menu(guest, 'race')
    laps(host, 5); level(host, 'hard'); laps(guest, 3)
    tab(host, 'online'); tab(guest, 'online')
    host.click('#onCreate'); code = host.evaluate('__sf.online.code'); guest.fill('#onCode', code); guest.click('#onJoin'); guest.wait_for_function("__sf.online.role === 'guest'"); time.sleep(.5)
    eq('들어가면 방장 것이 보임', S(guest), ['online', 5, 'hard', 'race', 'on']); eq('  글자도', guest.evaluate("['laps', 'level'].map((k) => document.querySelector(`#menu .opt[data-k=${k}] b`).textContent)"), ['5', '어려움'])
    laps(host, 7); time.sleep(.3); eq('방장이 바꾸면 친구 화면도', S(guest)[1], 7)
    tab(guest, 'race'); eq('친구가 레이스 탭을 보면 내 것', S(guest), ['race', 3, 'easy', 'race', 'on'])
    laps(guest, 9); level(guest, 'normal'); eq('  거기서 바꿈', S(guest)[1:3], [9, 'normal'])
    level(host, 'easy'); laps(host, 4); time.sleep(.3); eq('  그동안 방장이 바꿔도 내 것 그대로', S(guest)[1:3], [9, 'normal'])
    tab(guest, 'online'); eq('  온라인 탭으로 오면 방장 것', S(guest)[1:3], [4, 'easy'])
    eq('  친구가 바꾸려 해도 안 바뀜', (click(guest, '#menu .opt[data-k=level]'), S(guest)[2])[1], 'easy')
    # 그랑프리로 한 판 (맵마다 한 바퀴) → 방장이 메뉴로 → 친구가 나감
    rule(host, 'gp'); ready(guest); click(host, '#startBtn'); host.wait_for_function('__sf.PK.on'); click(host, '#pkNext'); time.sleep(.2)
    for m in ('desert', 'coast', 'winter'): click(host, f'#mapCards [data-map={m}]')
    click(host, '#mapGo'); guest.wait_for_function("__sf.mode === 'grid'"); eq('그랑프리는 한 바퀴', [guest.evaluate('__sf.race.laps'), guest.evaluate('__sf.race.rule')], [1, 'gp'])
    host.keyboard.press('Escape'); click(host, '#pzMenu'); guest.wait_for_function("__sf.mode === 'menu'"); time.sleep(.3)
    eq('방으로 돌아온 친구 화면 (방장 것)', S(guest)[1:4], [4, 'easy', 'gp'])
    rule(host, 'surv'); ready(guest); click(host, '#startBtn'); host.wait_for_function('__sf.PK.on'); go(host); guest.wait_for_function("__sf.mode === 'grid'"); eq('서바이벌은 차 수 − 1', guest.evaluate('__sf.race.laps'), 3)
    # 친구가 일시정지 → 방에서 나가기
    guest.keyboard.press('Escape'); click(guest, '#pzMenu'); guest.wait_for_function("__sf.mode === 'menu' && !__sf.online.role"); eq('방에서 나오면 내 것 (예전엔 3바퀴·방장 난이도)', S(guest)[1:4], [9, 'normal', 'race'])
    host.keyboard.press('Escape'); click(host, '#pzMenu'); host.wait_for_function("__sf.mode === 'menu'"); rule(host, 'race')
    # 다시 들어갔는데 방장이 방을 닫음
    guest.fill('#onCode', code); guest.click('#onJoin'); guest.wait_for_function("__sf.online.role === 'guest'"); time.sleep(.3); eq('다시 들어감', S(guest)[1:4], [4, 'easy', 'race'])
    host.click('#onLeave'); guest.wait_for_function('!__sf.online.role'); time.sleep(.2); eq('방장이 방을 닫으면 내 것', S(guest)[1:4], [9, 'normal', 'race']); eq('방장 것은 그대로', S(host)[1:4], [4, 'easy', 'race'])
    # 이번엔 친구가 방장: 자기 것이 방에 실림
    guest.click('#onCreate'); code2 = guest.evaluate('__sf.online.code'); host.fill('#onCode', code2); host.click('#onJoin'); host.wait_for_function("__sf.online.role === 'guest'"); time.sleep(.3); eq('자리를 바꿔도 (새 방장 것)', S(host)[1:4], [9, 'normal', 'race'])
    host.reload(wait_until='domcontentloaded'); host.wait_for_function("window.__sf && window.__sf.ready", timeout=180000); menu(host, 'race'); eq('게임을 다시 열어도 내 바퀴 수', S(host)[1:3], [4, 'easy'])
    host.context.close(); guest.context.close()


def ready(g, down=0):
    """친구: 준비하기 → (탈것을 몇 칸 내려) → 준비 완료"""
    if not pk(g)['on']: click(g, '#startBtn'); g.wait_for_function('__sf.PK.on')
    for _ in range(down): g.keyboard.press('ArrowDown'); time.sleep(.15)
    click(g, '#pkNext'); time.sleep(.35)
def go(host, m='.mapcard.on'): click(host, '#pkNext'); time.sleep(.2); click(host, f'#mapCards {m}')
btn = lambda g: g.evaluate("[document.getElementById('startBtn').textContent, document.getElementById('startBtn').disabled]")
again = lambda g: g.evaluate('__sf.again()')
def grid(*G):
    for g in G: g.wait_for_function("__sf.mode === 'grid' && __sf.ready", timeout=90000)


def pick(b):
    host = page(b, 'host'); guest = page(b, 'guest', {'steerfone.car': 'classic'})
    menu(host, 'online'); menu(guest, 'online')
    host.click('#onCreate'); code = host.evaluate('__sf.online.code'); eq('혼자면 바로 시작할 수 있음', btn(host), ['시작', False]); join(guest, code)

    if 'A' in WHICH:
        print('A. 친구가 준비해야 시작할 수 있음')
        eq('방장 단추', btn(host), ['친구 준비 0/1', True]); eq('친구 단추', btn(guest), ['준비하기', False]); host.keyboard.press('Enter'); time.sleep(.3); eq('Enter로도 안 됨', pk(host)['on'], False)
        ready(guest, 1); eq('친구가 말로', pk(guest)['car'], 'horse'); eq('준비 뒤', [btn(host), btn(guest)], [['시작', False], ['준비 해제', False]]); yes('방장 화면에 알림', '준비 완료' in tip(host), tip(host))
        click(guest, '#startBtn'); time.sleep(.3); eq('준비 해제', [btn(host), btn(guest)], [['친구 준비 0/1', True], ['준비하기', False]]); click(guest, '#startBtn'); guest.wait_for_function('__sf.PK.on'); guest.keyboard.press('Escape'); time.sleep(.3); eq('고르다 뒤로 가면 준비 안 됨', btn(host)[1], True); ready(guest)
        click(host, '#startBtn'); host.wait_for_function('__sf.PK.on'); time.sleep(.4); eq('준비한 친구에게는 다시 안 물어봄', pk(guest)['on'], False); host.keyboard.press('ArrowDown'); t = time.time(); go(host); grid(guest); yes('안 기다리고 출발', time.time() - t < 5, f'{time.time() - t:.1f}초')
        eq('두 화면에서 탈것이 같음', [kinds(host), kinds(guest)], [{'p0': 'classic', 'p1': 'horse'}] * 2); tomenu(host, guest); eq('한 판 뒤엔 다시 준비', [btn(host), btn(guest)], [['친구 준비 0/1', True], ['준비하기', False]])

    if 'B' in WHICH:
        print('B. 다시 하기: 친구가 준비하는 동안 방장이 먼저 고름')
        again(host); guest.wait_for_function('__sf.PK.on'); yes('친구 화면에 고르기', True, tip(guest)); go(host); time.sleep(1)
        yes('방장은 기다림', pk(host)['screen'] == 'menu' and '기다리고 있어요' in tip(host), tip(host)); yes('친구에게 알림', '다들 기다리고' in tip(guest), tip(guest))
        for _ in range(3): guest.keyboard.press('ArrowDown'); time.sleep(.12)
        k = pk(guest)['car']; t = time.time(); ready(guest); grid(guest); yes('친구가 준비하면 바로 출발', time.time() - t < 5, f'{time.time() - t:.1f}초'); eq('탈것', [kinds(host)['p1'], kinds(guest)['p1']], [k, k]); tomenu(host, guest)

    if 'C' in WHICH:
        print('C. 친구가 25초 동안 준비 안 함')
        again(host); guest.wait_for_function('__sf.PK.on'); go(host); time.sleep(25); eq('그냥 출발하지 않음', pk(host)['screen'], 'menu'); ready(guest); grid(host, guest); tomenu(host, guest)

    if 'D' in WHICH:
        print('D. 방장이 그만둠 → 친구는 마저 고르고 준비 → 시작')
        again(host); guest.wait_for_function('__sf.PK.on'); host.keyboard.press('Escape'); time.sleep(.4)
        eq('방장은 메뉴, 친구는 마저 고름', [pk(host)['on'], pk(guest)['on']], [False, True]); ready(guest, 1); eq('시작할 수 있음', btn(host), ['시작', False])
        print('E. 기다리다 뒤로 → 저절로 출발하지 않음')
        click(guest, '#startBtn'); time.sleep(.3); again(host); guest.wait_for_function('__sf.PK.on'); go(host); time.sleep(.8); yes('기다림', '기다리고 있어요' in tip(host), tip(host)); click(host, '#mapBack'); time.sleep(.5); yes('기다리기를 멈춤', pk(host)['on']); ready(guest); time.sleep(1.5); eq('  친구가 준비해도 저절로 출발하지 않음', pk(host)['screen'], 'menu')
        host.keyboard.press('ArrowDown'); go(host); grid(host, guest); eq('탈것이 같음', kinds(host), kinds(guest)); tomenu(host, guest)

    if 'F' in WHICH:
        print('F. 친구가 혼자 자유 주행하던 중 · 설정을 보던 중')
        tab(guest, 'free'); click(guest, '#startBtn'); guest.wait_for_function('__sf.PK.on'); go(guest); guest.wait_for_function("__sf.mode === 'free'")
        guest.keyboard.down('ArrowUp'); time.sleep(.4)
        again(host); guest.wait_for_function('__sf.PK.on', timeout=10000); k = pk(guest)['car']; time.sleep(.3)
        for _ in range(6): guest.keyboard.down('ArrowUp'); time.sleep(.05)   # (누르고 있던 가속 키의 되풀이)
        eq('누르고 있던 키가 탈것을 안 바꿈', pk(guest)['car'], k); guest.keyboard.up('ArrowUp'); guest.keyboard.press('ArrowUp'); time.sleep(.2); yes('새로 누르면 바뀜', pk(guest)['car'] != k, pk(guest)['car'])
        ready(guest); eq('온라인 방 화면으로', guest.evaluate('[__sf.menu.mode, __sf.mode]'), ['online', 'menu'])
        go(host); grid(host, guest); eq('탈것이 같음', kinds(host), kinds(guest)); tomenu(host, guest)
        click(guest, '#setBtn'); again(host); guest.wait_for_function('__sf.PK.on'); yes('설정을 보던 중에도', guest.evaluate("document.getElementById('mSet').hidden")); ready(guest); host.keyboard.press('Escape'); time.sleep(.3)
        tab(host, 'free'); time.sleep(.2); click(guest, '#startBtn'); time.sleep(.3); yes('방장이 다른 탭을 봐도 알림', '준비 해제' in tip(host), tip(host)); tab(host, 'online')

    if 'G' in WHICH:
        print('G. 친구가 튜토리얼 중 (연습 서킷 → 원래 맵으로 돌아온 뒤 고르기)')
        tab(guest, 'race'); click(guest, '#tutBtn'); guest.wait_for_function("__sf.mode === 'free' && __sf.tut.on && __sf.ready", timeout=60000); eq('튜토리얼은 스포츠카', guest.evaluate('__sf.car.kind'), 'sport')
        again(host); guest.wait_for_function("__sf.PK.on && __sf.ready", timeout=60000); time.sleep(.5); eq('튜토리얼이 끝나고 고르기', guest.evaluate('[__sf.tut.on, __sf.menu.map, __sf.mode, document.getElementById("tut").hidden]'), [False, 'desert', 'menu', True])
        eq('고른 탈것 그대로', guest.evaluate('__sf.PK.kind === __sf.menu.car'), True); ready(guest); go(host); grid(host, guest); eq('탈것이 같음', kinds(host), kinds(guest)); tomenu(host, guest)

    if 'H' in WHICH:
        print('H. 방장이 다른 맵을 고름 (친구가 늦음)')
        again(host); guest.wait_for_function('__sf.PK.on'); go(host, '[data-map=coast]'); time.sleep(1); yes('맵도 친구가 준비한 뒤에', host.evaluate('__sf.menu.map') == 'desert' and pk(guest)['on'], tip(host)); ready(guest, 1); grid(host, guest)
        eq('둘 다 해안에서 같은 탈것', [host.evaluate('__sf.menu.map'), guest.evaluate('__sf.menu.map'), kinds(host) == kinds(guest)], ['coast', 'coast', True]); tomenu(host, guest)

    if 'I' in WHICH:
        print('I. 그랑프리: 맵을 차례로 고름')
        rule(host, 'gp'); ready(guest); click(host, '#startBtn'); host.wait_for_function('__sf.PK.on'); click(host, '#pkNext'); time.sleep(.3); eq('출발 단추는 잠김', host.evaluate("document.getElementById('mapGo').disabled"), True)
        for m in ('desert', 'coast', 'winter'): click(host, f'#mapCards [data-map={m}]')
        click(host, '#mapCards [data-map=coast]'); click(host, '#mapCards [data-map=city]'); eq('뺐다 넣기', host.evaluate('__sf.MP.sel'), ['desert', 'winter', 'city']); click(host, '#mapGo'); grid(host, guest)
        eq('두 화면의 맵 차례', [host.evaluate('__sf.GP.maps'), guest.evaluate('__sf.GP.maps'), guest.evaluate('__sf.menu.map')], [['desert', 'winter', 'city']] * 2 + ['desert']); eq('방식', guest.evaluate('__sf.race.rule'), 'gp'); tomenu(host, guest); rule(host, 'race')

    if 'J' in WHICH:
        print('J. 고르는 중에 새 친구가 들어옴 (셋이서)')
        g3 = page(b, 'guest3', {'steerfone.car': 'bike'}, mp=host.evaluate('__sf.menu.map')); menu(g3, 'online')
        again(host); guest.wait_for_function('__sf.PK.on'); join(g3, code); g3.wait_for_function('__sf.PK.on', timeout=8000); yes('들어오자마자 고르기', True)
        go(host); time.sleep(.6); yes('둘 다 기다림', 'P2, P3' in tip(host), tip(host)); ready(guest); time.sleep(.5); yes('한 명 남음', 'P3' in tip(host) and 'P2' not in tip(host), tip(host)); ready(g3); grid(host, guest, g3)
        eq('셋 다 같은 탈것', [kinds(guest), kinds(g3)], [kinds(host)] * 2); tomenu(host, guest, g3); ready(guest); eq('세 화면에 준비 표시', [g.evaluate("document.querySelectorAll('#onPlayers .rdy').length") for g in (host, guest, g3)], [1, 1, 1]); eq('방장 단추', btn(host), ['친구 준비 1/2', True])
        again(host); g3.wait_for_function('__sf.PK.on'); go(host); time.sleep(.5); g3.context.close(); t = time.time(); grid(host, guest); yes('준비 안 한 친구가 나가면 그만 기다림', time.time() - t < 12, f'{time.time() - t:.1f}초'); tomenu(host, guest)

    if 'K' in WHICH:
        print('K. 친구가 고르는 중에 방장이 방을 닫음')
        click(guest, '#startBtn'); guest.wait_for_function('__sf.PK.on'); host.click('#onLeave'); guest.wait_for_function('!__sf.online.role'); time.sleep(.3); print('   친구', pk(guest), tip(guest)); eq('단추 글', guest.evaluate("document.getElementById('pkNext').textContent"), '이걸로 하기'); click(guest, '#pkNext'); time.sleep(.3); eq('메뉴로', [pk(guest)['on'], guest.evaluate("document.getElementById('onMsg').textContent")], [False, '방장이 방을 닫았어요'])
        host.click('#onCreate'); join(guest, code); ready(guest); click(host, '#startBtn'); host.wait_for_function('__sf.PK.on'); go(host); grid(host, guest); yes('새 방에서도 됨', True)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    if 'set' in WHICH: settings(b)
    if WHICH - {'set'}: pick(b)
    print('errors', errs, '|', f'{sum(ok)}/{len(ok)}'); b.close()
sys.exit(0 if all(ok) and not errs else 1)
