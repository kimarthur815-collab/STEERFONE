"""달리는 화면의 글과 단추가 서로 겹치는지 자동으로 찾음 (v0.250): 진짜 게임을 빠르게 돌리면서 필살기·사고·드리프트·맵 밖을 마구 섞고, 0.17초마다 보이는 글의 자리를 견줌
준비: tools/dev/snap.sh (8125) 또는 PORT=…. 실행: [SOLO=btn|tilt] python3 tools/dev/overlap.py <폭x높이[t]> <탈것,…> <맵,…> [race|free|split] [바퀴] [race|surv] [ko-KR|en-US]
  t = 터치 기기 · SOLO = '이 폰으로 하기' (진짜 폰이 보는 화면: 844x390t · 667x375t · 932x430t). 2인용은 탈것을 bike/classic처럼
  TIP=1 = 게이지 옆 두 글(처음 쓰는 법 · 뒤에서 오는 필살기)을 가장 긴 이름으로 늘 띄워 둠 (v0.251)
  겹치면 !! 한 줄과 /tmp/ovl-*.png (3D 그림은 멈춘 채라 글자판만 볼 것). 바뀌는 순간은 빼려고 0.4초 뒤에 한 번 더 봄"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fast import *
A = sys.argv[1:] + [''] * 7; SZ, KS, MPS = A[0], A[1].split(','), A[2].split(','); MODE, LAPS, RULE, LOC = A[3] or 'race', int(A[4] or 1), A[5] or 'race', A[6] or 'ko-KR'; SOLO = os.environ.get('SOLO', '')
touch = SZ.endswith('t'); w, hh = map(int, SZ.rstrip('t').split('x')); found = {}
GO = """(k) => { const S = BF.S, hit = (code) => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code, key: code, bubbles: true })); }; if (S.mode === 'race' && k % 14 === 13) { for (const c of [S.car, ...S.others]) if (c.ult) c.ult.g = 1; hit('KeyG'); hit('Quote'); } if (S.mode === 'race' && k % 45 === 44) S.car.dmg.hp = Math.min(S.car.dmg.hp, 3); BF.step(5, { wild: 0.3 }); return [S.mode, S.race ? S.race.time : 0]; }"""
TIP = """() => { for (const e of document.querySelectorAll('.ult')) { const en = document.documentElement.lang === 'en', q = (s) => e.querySelector(s); q('.u-h b').textContent = en ? 'Ultimate ready' : '필살기가 찼어요'; q('.u-h em').textContent = document.body.classList.contains('solo') || e.classList.contains('u-btn') ? (en ? 'Tap to use it' : '누르면 써요') : en ? 'Press G to use it' : 'G를 누르면 써요'; q('.u-bt b').textContent = en ? 'Shooter Mode' : '오토바이 날리기'; if (!q('.u-b i').innerHTML) q('.u-b i').innerHTML = q('.u-i').innerHTML; const on = !e.classList.contains('u-on'); q('.u-h').style.opacity = on && e.classList.contains('u-full') && !document.body.classList.contains('split') ? 1 : 0; q('.u-b').style.cssText = 'opacity:1;animation:none'; if (document.body.classList.contains('split')) q('.u-w').style.cssText = 'opacity:0;animation:none'; } }""" if os.environ.get('TIP') else ''
with sync_playwright() as p:
    b = launch(p); errs = []; g = b.new_context(locale=LOC, viewport={'width': w, 'height': hh}, has_touch=touch, is_mobile=touch, storage_state=seen({'steerfone.steer': 'btn'} if SOLO else None)).new_page(); g.set_default_timeout(300000); g.on('pageerror', lambda e: errs.append(str(e)[:300]))
    g.goto(f'{BASE}&q=min&map={MPS[0]}', wait_until='domcontentloaded'); g.wait_for_function('window.__sf && __sf.ready'); g.evaluate("() => { __sf.TEST.manual = true; __sf.TEST.rdt = 1 / 30; }"); g.evaluate(JS); g.evaluate(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'overlap.js')).read()); n = 0
    if SOLO:
        g.eval_on_selector('#solo', 'e => e.click()'); g.evaluate("async () => { for (let i = 0; i < 200 && __sf.mode !== 'menu'; i++) { BF.step(1, { idle: true }); await new Promise((r) => setTimeout(r, 5)); } }")
        if SOLO == 'tilt': g.evaluate("() => { __sf.menu.steer = 'tilt'; __sf.SOLO.zero = 0; __sf.SOLO.up = null; }")
    for i, k in enumerate(KS):
        a, _, c2 = k.partition('/'); m = MPS[i % len(MPS)]; t0 = time.time(); r = g.evaluate(START, {'mode': MODE, 'set': {'car': a, 'laps': LAPS, 'rule': RULE, **({'car2': c2} if c2 else {})}, 'map': m})
        if r not in ('grid', 'race', 'free'): print('시작 안 됨', k, r); break
        for q in range(900):
            md, tm = g.evaluate(GO, q)
            if md not in ('grid', 'race', 'free') or tm > 100 or (MODE == 'free' and q > 260): break
            if TIP: g.evaluate(TIP)
            n += 1; new = [x[0] for x in g.evaluate('OVL.scan()') if x[0] not in found]
            if not new: continue
            g.wait_for_timeout(420); hit = [x for x in g.evaluate('OVL.scan()') if x[0] in new]
            for x in hit: found[x[0]] = 1; print(f'!! {k} {m} t={tm:.1f} {md}', *x, g.evaluate('document.body.className'), flush=True)
            if hit: g.screenshot(path=f'/tmp/ovl-{SZ}-{len(found)}.png')
        print(f'{k} {m} 끝 {md} t={tm:.0f} 본 것 {n} ({time.time() - t0:.0f}초) 오류 {errs[:2] or "없음"}', flush=True)
        g.evaluate("() => { if (BF.S.race && !BF.S.race.over) BF.S.race.endAt = BF.S.race.time + 0.1; }"); g.evaluate(BACK)
    print('겹친 것', len(found)); b.close()
