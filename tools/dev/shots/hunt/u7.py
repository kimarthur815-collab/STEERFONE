# 필살기 도중에 멈춤 → 처음부터 / 메뉴로 → 새 판: 앞 판의 것이 남는지
from ubf import *
import ubf; _js = ubf._js
os.environ['PORT'] = '8127'; bf.PORT = '8127'
import h; h.PORT = '8127'; h.BASE = 'http://127.0.0.1:8127/index.html?peer=127.0.0.1:9000'
LEFT = """() => { const S = BF.S, w = S.world, o = [], cl = document.body.className; if (/\\bcine/.test(cl)) o.push('레터박스 ' + cl); if (w._fp && w._fp.k > 0.01) o.push('1인칭 ' + w._fp.k); if ((w._sky1 || 0) > 0.01) o.push('위에서 보는 화면'); if (Math.abs(w.camera.near - 0.8) > 0.03) o.push('near ' + w.camera.near); if (w._flm > 0.05) o.push('영화색 ' + w._flm); if (Math.abs((w._vlt && w._vlt.f) || 0) > 0.6) o.push('폭주 화각'); for (const c of [S.car, ...S.others]) { if (c.held || c.thrown || c.raid || c.volt || c.bomb || c.rush || c.herd || c.th) o.push('상태 남음 ' + c.kind); if ((c.slowK ?? 1) < 0.999) o.push('느림 ' + c.kind + c.slowK); if (c.ult && c.ult.t > 0) o.push('필살기 켜짐 ' + c.kind); if (c.robotOn) o.push('로봇 ' + c.kind); if (c.passT > 0.3) o.push('안 부딪힘 ' + c.kind + c.passT.toFixed(1)); if (c.dmg.hp < 99.9 && S.race && S.race.time < 1) o.push('닳은 채 ' + c.kind + c.dmg.hp); } if (S.sfx.bad) { o.push('소리 ' + S.sfx.bad); S.sfx.bad = null; } return o.concat(S.track.frost ? ['얼음 남음'] : []); }"""
KEY = "(k) => { window.dispatchEvent(new KeyboardEvent('keydown', { code: k, key: k, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: k, key: k, bubbles: true })); }"
with sync_playwright() as p:
    b, g, errs = ub(p, 'coast'); g.evaluate("() => { const u = window.UX; window.UX = null; }"); import random; random.seed(5)
    MODE = sys.argv[1] if len(sys.argv) > 1 else 'race'
    for k in ['bike', 'bike', 'classic']:
        for how in ('pzRestart', 'pzMenu'):
            if g.evaluate("BF.S.mode") not in ('grid', 'race', 'free'):
                r = g.evaluate(START, {'mode': MODE, 'set': {'car': k, 'car2': 'classic', 'laps': 2, 'rule': 'race'}, 'map': 'coast'})
            g.evaluate("() => BF.step(1200, { wild: 0, until: () => (BF.S.mode === 'race' && BF.S.race.time > 7) || (BF.S.mode === 'free' && BF.S.car.kmh > 60) })")
            for i in range(20):
                g.evaluate("() => { for (const c of [BF.S.car, ...BF.S.others]) if (c.ult) c.ult.g = 1; }"); g.evaluate(KEY, 'KeyG'); g.evaluate("() => BF.step(4, { wild: 0 })")
                if g.evaluate("BF.S.car.ult && BF.S.car.ult.t > 0"): break
            on = g.evaluate("BF.S.car.ult && +BF.S.car.ult.t.toFixed(1)"); n = random.choice([8, 25, 45, 60]); g.evaluate("(n) => BF.step(n, { wild: 0 })", n); st = g.evaluate("[BF.S.car.kind, +BF.S.car.ult.t.toFixed(1), document.body.className]")
            g.evaluate(KEY, 'Escape'); g.evaluate("() => BF.step(3, { idle: true })"); pz = g.evaluate('[BF.S.paused, !document.getElementById("pzBox").hidden]'); ok = g.evaluate("(id) => { const e = document.getElementById(id); if (e && !e.hidden) { e.click(); return true; } return false; }", how); g.evaluate("() => BF.step(6, { idle: true })"); m = g.evaluate("BF.S.mode"); L0 = g.evaluate(LEFT) if m == 'menu' else []
            if how == 'pzRestart': # 다시 고르기부터
                g.evaluate("""async () => { const S = BF.S, $ = BF.$, w = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 200 && !['grid', 'race', 'free'].includes(S.mode); i++) { BF.step(2, { idle: true }); await w(5); if (S.PK.on && S.PK.live && !$('pkNext').hidden) $('pkNext').click(); else if (!$('mMap').hidden) { const c = document.querySelector('#mapCards [data-map="coast"]'); if (c) c.click(); } } }""")
            else: g.evaluate(START, {'mode': MODE, 'set': {'car': k, 'car2': 'classic', 'laps': 2, 'rule': 'race'}, 'map': 'coast'})
            m2 = g.evaluate("BF.S.mode"); g.evaluate("() => { for (const c of [BF.S.car, ...BF.S.others]) if (c.ult) c.ult.g = 0; BF.step(20, { idle: true }); }"); L1 = g.evaluate(LEFT); g.evaluate("() => BF.step(200, { wild: 0, until: () => BF.S.mode === 'race' && BF.S.race.time > 0.6 })"); L2 = g.evaluate(LEFT)
            print(k, how, '켜짐', on, '→', st, '멈춤', pz, '눌림', ok, m, '→', m2, g.evaluate("BF.S.car.kind"), '남은 것:', L0 or '-', L1 or '-', L2 or '-', '오류', errs[:2] or '-', flush=True); errs.clear()
            if how == 'pzMenu': g.evaluate(KEY, 'Escape'); g.evaluate("() => BF.step(3, { idle: true })"); g.evaluate("() => { const e = document.getElementById('pzMenu'); if (e) e.click(); BF.step(6, { idle: true }); }")
    b.close()
