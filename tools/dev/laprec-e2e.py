"""(v0.181 인수인계) 준비: 저장소 폴더에서 python3 -m http.server 8000 --bind 127.0.0.1 · 레이스에서 내 차를 스스로 달리게 해서 바퀴 기록이 저장되는지"""
import json
from playwright.sync_api import sync_playwright
SEEN = {'cookies': [], 'origins': [{'origin': 'http://127.0.0.1:8000', 'localStorage': [{'name': k, 'value': v} for k, v in [('steerfone.tut', '1'), ('steerfone.ctrlSeen', 'btn,tilt,manual'), ('steerfone.music', 'off'), ('steerfone.ruleSeen', 'race')]]}]}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    g = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 640, 'height': 360}).new_page(); g.set_default_timeout(600000)
    errs = []; g.on('pageerror', lambda e: errs.append(str(e)[:300]))
    g.goto('http://127.0.0.1:8000/index.html?q=min&map=desert', wait_until='domcontentloaded'); g.wait_for_function("window.__sf && window.__sf.net && !document.getElementById('load')")
    g.evaluate("""async () => { const D = document, w = (ms) => new Promise((r) => setTimeout(r, ms)); D.querySelector('#lbMain .kb').click(); await w(300); D.querySelector('#mModes [data-v="race"]').click(); D.querySelector('#startBtn').click(); await w(400); D.querySelector('#pkNext').click(); await w(400); D.querySelector('#mapCards .mapcard.on').click(); }""")
    g.wait_for_function("window.__sf.mode === 'grid' || window.__sf.mode === 'race'")
    R = g.evaluate("""async () => { const S = __sf, W = S.world, K = S.KB, t = S.track, c = S.car; S.TEST.manual = true; S.TEST.rdt = 1 / 30; let T = performance.now();
      W.render = () => { W._frameNo = (W._frameNo || 0) + 1; W.time += 1 / 30; };
      const tips = []; const tip = document.getElementById('tip'); let lastTip = '';
      const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      for (let f = 0; f < 9000; f++) {
        if (S.mode === 'race') { const i = (c.hint + 14) % t.count, d = wrap(Math.atan2(t.y[i] - c.y, t.x[i] - c.x) - c.heading); K.a = K.d = false; K.steer = Math.max(-1, Math.min(1, -2.6 * d)); K.w = c.kmh < 105; K.s = false; }
        S.frame(T += 1000 / 30);
        const tx = tip && tip.textContent || ''; if (tx && tx !== lastTip) { lastTip = tx; tips.push(tx.slice(0, 60)); }
        if (S.mode !== 'race' && S.mode !== 'grid' && f > 300) break; }
      const keys = Object.keys(localStorage).filter((k) => /best|ghost/i.test(k)).map((k) => [k, (JSON.parse(localStorage.getItem(k)) || {}).t]);
      return { mode: S.mode, kind: c.kind, keys, tips: tips.filter((x) => /기록/.test(x)) }; }""")
    print(json.dumps(R, ensure_ascii=False), 'errors', errs[:3]); b.close()
