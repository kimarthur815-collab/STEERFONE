"""(v0.181 인수인계) 준비: 저장소 폴더에서 python3 -m http.server 8000 --bind 127.0.0.1 · 탈것 고르기에서 마라토너 능력 미리보기 확인: 오류 · 시간별 사진"""
import json, base64, sys
from playwright.sync_api import sync_playwright
KIND = sys.argv[1] if len(sys.argv) > 1 else 'runner'
SEEN = {'cookies': [], 'origins': [{'origin': 'http://127.0.0.1:8000', 'localStorage': [{'name': k, 'value': v} for k, v in [('steerfone.tut', '1'), ('steerfone.ctrlSeen', 'btn,tilt,manual'), ('steerfone.music', 'off')]]}]}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    g = b.new_context(locale='ko-KR', storage_state=SEEN, viewport={'width': 844, 'height': 390}).new_page(); g.set_default_timeout(300000)
    errs = []; g.on('pageerror', lambda e: errs.append('PAGE ' + str(e)[:400]))
    g.on('console', lambda m: m.type == 'error' and 'peerjs' not in m.text.lower() and 'websocket' not in m.text.lower() and 'mqtt' not in m.text.lower() and errs.append(m.text[:300]))
    g.goto('http://127.0.0.1:8000/index.html?q=low&map=desert', wait_until='domcontentloaded'); g.wait_for_function("window.__sf && window.__sf.net && !document.getElementById('load')")
    g.evaluate("""async () => { const D = document, w = (ms) => new Promise((r) => setTimeout(r, ms)); D.querySelector('#lbMain .kb').click(); await w(300); D.querySelector('#mModes [data-v="race"]').click(); D.querySelector('#startBtn').click(); await w(500); }""")
    g.wait_for_function("window.__sf.PK.on")
    R = g.evaluate("""async (kind) => { const S = __sf, PK = S.PK, st = PK.stage, W = S.world, out = []; S.TEST.manual = true; let T = performance.now();
      PK.pick(kind, 1); for (let i = 0; i < 90; i++) S.frame(T += 1000 / 30);
      out.push(['before', PK.kind, st.kind, +st.light.toFixed(2), !!st.demo]);
      PK.skill(false); out.push(['play', !!st.demo]);
      const shots = []; for (let i = 0; i < 230; i++) { try { S.frame(T += 1000 / 30); } catch (e) { out.push(['ERR', String(e && e.stack || e).slice(0, 600)]); break; }
        if ([30, 60, 90, 140].includes(i)) { shots.push(W.renderer.domElement.toDataURL('image/jpeg', 0.8)); out.push(['t', i, st.demo ? +st.demo.t.toFixed(2) : null, st.prop ? st.prop.visible : null, st.racer ? st.racer.visible : null, +st.gauge.toFixed(2)]); } }
      out.push(['end', !!st.demo]); return { out, shots }; }""", KIND)
    for i, s in enumerate(R['shots']): open(f'/tmp/pick-{KIND}-{i}.jpg', 'wb').write(base64.b64decode(s.split(',')[1]))
    print(json.dumps(R['out'], ensure_ascii=False)); print('errors', errs[:5])
    b.close()
