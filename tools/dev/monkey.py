"""아무거나 눌러 보기 (v0.205): 단추·키·창 크기·그래픽 꺼짐·레이스 끝내기를 마구 섞고, 누를 때마다 화면이 앞뒤가 맞는지 봄
 (판이 둘 떠 있나 · 달리는데 메뉴가 보이나 · 자리가 숫자인가 · 화면이 까만가 · 덮개가 안 걷히나 · 오류)
준비: tools/map-e2e.py와 같음 (8000 · PeerJS 9000). 한 번에 하나씩 (메모리)
실행: python3 tools/dev/monkey.py <kb|touch|phone|online> <씨앗> <초> [all: 맵 넷을 다 드는 기기] [auto: 그래픽 자동 — '그래픽을 낮출까요'까지]   → 이상하면 /tmp/m-*.png
 말: LOC=en-US (online은 LOC=ko-KR,en-US처럼 A,B 따로) → 영어 화면에 뜬 한국어를 끝에 다 적음 (tools/dev/hangul.js)"""
import os, sys, time, random, json
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from playwright.sync_api import sync_playwright
from seen import SEEN
KIND, SEED, SECS = sys.argv[1], int(sys.argv[2]), float(sys.argv[3]); ALL = '&all' if 'all' in sys.argv[4:] else ''
R = random.Random(SEED); ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required']
SEEN['origins'][0]['localStorage'].append({'name': 'steerfone.ruleSeen', 'value': 'gp'}); SEEN['origins'][0]['origin'] = f"http://127.0.0.1:{os.environ.get('PORT', '8000')}"
LOOK = """() => { const S = window.__sf; if (!S) return null; const vis = (id) => { const e = document.getElementById(id); return !!e && !e.hidden && e.getClientRects().length > 0; }, L = document.getElementById('load'), g = document.getElementById('gl');
  const o = { mode: S.mode, map: S.menu.map, ready: S.ready, cover: !L.hidden && !L.classList.contains('done'), pk: S.PK.on, live: S.PK.live, pd: S.PD.on, tut: S.tut.on, split: !!(S.race && S.race.split), rule: S.menu.rule, menuMode: S.menu.mode, made: S.MADE.size, paused: S.paused, role: S.online.role, w: g.width, h: g.height, q: S.world.Q && S.world.Q.name, fin: [S.car.x, S.car.y, S.car.z, S.car.u].every(Number.isFinite) && S.others.every((c) => Number.isFinite(c.x + c.y + c.z + c.u)) };
  for (const id of ['lobby', 'menu', 'mMain', 'mSet', 'mMap', 'pick', 'ruleCard', 'slowBox', 'hud', 'finish', 'score', 'pause', 'pzBox', 'tut', 'soloZero', 'rotate', 'glLost', 'soloPad', 'soloBtnPad', 'haBox']) o[id] = vis(id); o.cls = document.body.className; return o; }"""
def bad(s, one):
    if not s or s['cover'] or not s['ready']: return []
    m, B = s['mode'], []; drive = m in ('grid', 'race', 'free')
    if not s['fin']: B.append('자리가 숫자가 아님')
    if s['w'] < 8 or s['h'] < 8: B.append('그림판 크기 0')
    if drive and (s['menu'] or s['pick'] or s['lobby'] or s['ruleCard'] or s['slowBox'] or s['score'] or s['finish']): B.append(f'달리는 중인데 다른 판이 보임 {[k for k in ("menu","pick","lobby","ruleCard","slowBox","score","finish") if s[k]]}')
    if m == 'menu' and s['menu'] + s['pick'] + s['ruleCard'] + s['slowBox'] != 1 and not s['soloZero']: B.append(f'메뉴인데 판이 {[k for k in ("menu","pick","ruleCard","slowBox") if s[k]]}')
    if m == 'menu' and s['menu'] and s['mMain'] + s['mSet'] + s['mMap'] != 1: B.append('메뉴 안 판이 하나가 아님')
    if s['live'] and m != 'menu': B.append('고르기 무대가 켜진 채')
    if s['pd'] and m != 'score': B.append('시상대가 켜진 채')
    if s['tut'] != ('tut' in s['cls'].split()): B.append('튜토리얼 표시')
    if s['tut'] and m != 'free': B.append('튜토리얼이 켜진 채')
    if s['pzBox'] and not drive: B.append('일시정지 판이 남음')
    if m == 'score' and not s['score']: B.append('점수 화면이 안 보임')
    if m == 'lobby' and not s['lobby'] and not s['soloZero']: B.append('처음 화면이 안 보임')
    if s['split'] != ('split' in s['cls'].split()) and m != 'score': B.append('2인용 표시')
    if one and s['made'] > 2: B.append(f'맵을 {s["made"]}개 듦')
    if s['glLost']: B.append('그래픽 멈춤 판')
    if m not in ('menu',) and s['map'] == 'circuit' and not s['tut'] and m != 'lobby': B.append('연습 서킷인데 튜토리얼이 아님')
    return B
CLICK = """(r) => { const L = [...document.querySelectorAll('button, [role=radio], #soloPad .gas, #soloPad .brake')].filter((b) => { if (b.disabled || !b.getClientRects().length) return false; const q = b.getBoundingClientRect(), e = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return e && (b === e || b.contains(e)); }).filter((b) => !/^(urlCopy|onCopy|haOk)$/.test(b.id) && !b.closest('a')); if (!L.length) return null; const b = L[Math.floor(r * L.length)], n = b.id || b.dataset.map || b.dataset.car || b.dataset.k || b.dataset.v || b.className || b.textContent.slice(0, 12), q = b.getBoundingClientRect(); return { n, x: q.x + q.width / 2, y: q.y + q.height / 2 }; }"""
KEYS = ['Enter', 'Enter', 'Escape', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyF', 'KeyR', 'KeyE', 'KeyQ', 'KeyD', 'KeyA', 'Slash', 'Period']
errs, log, found, pix = [], [], {}, []
LOC = os.environ.get('LOC', 'ko-KR').split(','); HAN = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hangul.js')).read(); EP = []
def newpage(b, name, url, **kw):
    lc = LOC[min({'A': 0, 'B': 1}.get(name, 1), len(LOC) - 1)]; pg = b.new_context(locale=lc, storage_state=SEEN, **kw).new_page(); pg.set_default_timeout(60000)
    if lc != 'ko-KR': pg.add_init_script(HAN); EP.append((name, pg))
    pg.on('console', lambda m: m.type == 'error' and 'wss://' not in m.text and 'favicon' not in m.text and errs.append(f'{name} {m.text[:260]}')); pg.on('pageerror', lambda e: errs.append(f'{name} {str(e)[:200]} {str(e.stack)[:500]}')); pg.goto(url, wait_until='domcontentloaded'); return pg
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=ARGS); U = f"http://127.0.0.1:{os.environ.get('PORT', '8000')}/index.html?peer=127.0.0.1:9000{'' if 'auto' in sys.argv[4:] else '&q=min'}&map=" + R.choice(['coast', 'desert', 'winter', 'city', 'block']) + ALL
    touch = KIND == 'touch'; P = [newpage(b, 'A', U, viewport={'width': 480, 'height': 270}, **({'is_mobile': True, 'has_touch': True} if touch else {}))]
    if KIND == 'online': P.append(newpage(b, 'B', U, viewport={'width': 480, 'height': 270}))
    for pg in P: pg.wait_for_function('window.__sf && __sf.ready'); pg.evaluate("() => { __sf.TEST.rdt = 0.1; }")
    if KIND == 'phone':
        ph = newpage(b, 'phone', P[0].evaluate('__sf.net.phoneUrl(0)') if P[0].wait_for_function("document.querySelector('#qr img')") else '', viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True); ph.click('#go'); ph.wait_for_function("document.querySelector('#status').classList.contains('ok')"); ph.click('#zeroBtn'); P.append(ph)
    if KIND == 'online':
        for q in P: q.click('#lbMain .kb'); q.click('#mModes [data-v="online"]')
        P[0].wait_for_function('__sf.net.code'); P[0].click('#onCreate'); P[1].fill('#onCode', P[0].evaluate('__sf.online.code')); P[1].click('#onJoin'); P[0].wait_for_function('__sf.online.players.length === 2')
    t0 = time.time(); n = 0; modes = {}; stuck = time.time(); lost = 0
    while time.time() - t0 < SECS:
        i = R.randrange(len(P)); pg = P[i]; isph = KIND == 'phone' and i == 1; x = R.random(); act = ''
        md = P[0].evaluate('__sf.mode')
        if md in ('grid', 'race') and R.random() < 0.6: x = R.choice([0.75, 0.83, 0.95, 0.95]); isph = False; i = 0; pg = P[0]  # 끝까지 가 보게
        if md == 'menu' and not isph and R.random() < 0.12 and (KIND != 'online' or i == 0): x = 2
        if md == 'menu' and KIND == 'online' and i == 1 and R.random() < 0.25: x = 3
        if R.random() < 0.02 and KIND != 'phone': pg.evaluate("() => { if (['race', 'free'].includes(__sf.mode)) { __sf.SLOWQ.want = 'mid'; __sf.world.Q = { ...__sf.world.Q, name: 'mid' }; } }")  # (v0.249 느렸던 척: 메뉴에서 '그래픽을 낮출까요')
        try:
            if x == 3: act = '준비'; pg.evaluate("() => { const $ = (i) => document.getElementById(i), L = $('load'); if (!L.hidden && !L.classList.contains('done')) return; /* (맵 사진에 덮인 동안은 사람이 못 누름) */ if (__sf.PK.on) $('pkNext').click(); else if ($('startBtn').getClientRects().length) $('startBtn').click(); }")
            elif x == 2:
                act = '바로 시작'; pg.evaluate("(m) => { const hit = (e) => { if (!e || !e.getClientRects().length) return false; const q = e.getBoundingClientRect(), t = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); if (!t || !(t === e || e.contains(t))) return false; e.click(); return true; }, $ = (i) => document.getElementById(i); hit($('startBtn')); hit($('rlOk')); for (let k = 0; k < 2; k++) hit($('pkNext')); if (__sf.MP.gp) { for (const c of document.querySelectorAll('#mapCards .mapcard')) if ($('mapGo').disabled) c.click(); hit($('mapGo')); } else hit(document.querySelector(`#mapCards [data-map=${m}]`)); }", R.choice(['coast', 'desert', 'winter', 'city', 'block']))
            elif x < 0.55:
                c = pg.evaluate(CLICK, R.random())
                if c:
                    act = f'클릭 {c["n"]}'; (pg.touchscreen.tap if (touch or isph) else pg.mouse.click)(c['x'], c['y'])
            elif x < 0.72 and not isph: k = R.choice(KEYS); act = f'키 {k}'; pg.keyboard.press(k)
            elif x < 0.80 and not isph: k = R.choice(['KeyW', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'ArrowUp']); act = f'누름 {k}'; pg.keyboard.down(k); pg.wait_for_timeout(R.randrange(100, 900)); pg.keyboard.up(k)
            elif x < 0.86 and not isph: act = '레이스 끝내기'; pg.evaluate("() => { if (__sf.race && !__sf.race.over && __sf.mode === 'race' && __sf.online.role !== 'guest') __sf.race.endAt = __sf.race.time + 0.2; if (__sf.mode === 'grid' && !__sf.TEST.hold) { } }")
            elif x < 0.875 and not isph and lost < 3 and KIND != 'online': act = '그래픽 꺼졌다 켜짐'; lost += 1; pg.evaluate("() => { const e = __sf.world.renderer && __sf.world.renderer.getContext().getExtension('WEBGL_lose_context'); if (e) { window.__lx = e; e.loseContext(); setTimeout(() => e.restoreContext(), 300); } }"); pg.wait_for_timeout(500)
            elif x < 0.90 and not isph and not touch: v = R.choice([(480, 270), (560, 260), (420, 300)]); act = f'창 {v}'; pg.set_viewport_size({'width': v[0], 'height': v[1]})
            else: pg.wait_for_timeout(R.randrange(30, 700)); act = '기다림'
        except Exception as e: act += f' ({str(e)[:80]})'
        if isph: act = '폰 ' + act
        elif len(P) > 1: act = 'AB'[i] + ' ' + act
        n += 1; log.append(act); log[:] = log[-14:]
        for j, q in enumerate(P):
            if KIND == 'phone' and j == 1: continue
            s = q.evaluate(LOOK); modes[s['mode']] = modes.get(s['mode'], 0) + 1
            for m in bad(s, not ALL):
                q.wait_for_timeout(350); s2 = q.evaluate(LOOK) # (바뀌는 순간이 아니라 정말 그런지)
                if m in bad(s2, not ALL) and m not in found: found[m] = 1; print(f'!! [{n}] {"AB"[j]} {m}\n   {json.dumps({k: v for k, v in s2.items() if v}, ensure_ascii=False)}\n   {log}', flush=True); q.screenshot(path=f'/tmp/m-{KIND}-{SEED}-{len(found)}.png')
        if all(q.evaluate("!!(window.__sf && __sf.ready)") for j, q in enumerate(P) if not (KIND == 'phone' and j == 1)): stuck = time.time()
        elif time.time() - stuck > 45: print('!! 45초 넘게 덮여 있음', [q.evaluate(LOOK) for j, q in enumerate(P) if not (KIND == 'phone' and j == 1)], log, flush=True); break
        if n % 6 == 0:
            for j, q in enumerate(P):
                if KIND == 'phone' and j == 1: continue
                r = q.evaluate("() => { const S = __sf, g = document.getElementById('gl'); if (!S.ready || !['grid', 'race', 'free', 'score'].includes(S.mode) || S.paused || +document.getElementById('fade').style.opacity > 0.05) return null; const c = document.createElement('canvas'); c.width = 32; c.height = 18; const x = c.getContext('2d'); S.frame(performance.now()); x.drawImage(g, 0, 0, 32, 18); const d = x.getImageData(0, 0, 32, 18).data; let a = 0, m = 0; for (let i = 0; i < d.length; i += 4) { const v = Math.max(d[i], d[i + 1], d[i + 2]); a += v; m = Math.max(m, v); } return [a / 576, m]; }")
                if r: pix.append(r[0])
                if r and (r[0] < 6 or r[1] < 30) and 'black' not in found: found['black'] = 1; print(f'!! [{n}] {"AB"[j]} 화면이 까맘 {r}', q.evaluate(LOOK), log, flush=True); q.screenshot(path=f'/tmp/m-{KIND}-{SEED}-black.png')
        if errs: print(f'!! [{n}] 오류', errs[:2], '\n   ', log, flush=True); errs.clear(); found['e'] = found.get('e', 0) + 1
        if found.get('e', 0) > 6: break
    print(KIND, SEED, '누른 횟수', n, '화면', modes, '밝기 잰 것', len(pix), round(min(pix or [0])), '찾은 것', list(found) or '없음', flush=True)
    for nm, q in EP: H = q.evaluate('window.__hanLook ? __hanLook() : []'); print(f'영어 화면 {nm}: 한국어 {len(H)}개'); [print('   ', t, '|', w) for t, w in H]
    b.close()
