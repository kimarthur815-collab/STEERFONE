# 시험 단추 없이 진짜 시간으로: 키보드 G를 눌러 컷신이 도는지 (느린 컴퓨터에서 프레임이 들쭉날쭉해도)
import sys, os, time
kd, mp = sys.argv[1:3]; port='8127'; os.environ['PORT']=port; sys.path.insert(0,'/home/claude/work/hunt'); sys.path.insert(0,'/home/claude/work')
import h; h.PORT=port
import bf; from bf import *
with sync_playwright() as p:
    b=launch(p); errs=[]; ctx=b.new_context(locale='ko-KR', storage_state=h.seen({'steerfone.level':'easy'}), viewport={'width':480,'height':270}); g=ctx.new_page(); g.set_default_timeout(300000); g.route(lambda u: not (u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:')), lambda r: r.abort()); g.on('pageerror', lambda e: errs.append(str(e)[:400]))
    g.goto(f'http://127.0.0.1:{port}/index.html?peer=127.0.0.1:9000&q=min&map={mp}&ais=sport,sport,sport', wait_until='domcontentloaded'); g.wait_for_function("window.__sf && window.__sf.ready"); g.evaluate("document.querySelector('#lbMain .kb').click()"); time.sleep(.5)
    g.evaluate("() => { __sf.TEST.manual = true; __sf.TEST.rdt = 1/30; }"); g.evaluate(bf.JS); g.evaluate("BF.step(4, {idle:true})"); g.evaluate(START, {'mode':'race','set':{'car':kd,'laps':2},'map':mp}); g.evaluate("() => { BF.step(900, { idle: true, until: () => __sf.mode === 'race' }); delete __sf.world.render; __sf.world._bf = 0; __sf.TEST.manual = false; __sf.TEST.rdt = undefined; }")
    g.evaluate('() => { requestAnimationFrame(__sf.frame); }'); g.keyboard.down('KeyW'); time.sleep(7)
    g.evaluate("""() => { const S = __sf; S.car.ult.g = 1; window._r = []; let was = performance.now(), n = 0; const f = () => { const t = performance.now(), C = S.UCUT.slot[0]; window._r.push([+((t - window._g0) / 1000).toFixed(2), +(t - was).toFixed(0), C ? +C.t.toFixed(2) : -1, C ? C.n : -1, +S.car.ult.t.toFixed(2), Math.round(S.car.kmh), +S.world.camera.fov.toFixed(0), +S.car.trackD.toFixed(1), document.body.className.includes('ucut1') ? 1 : 0]); was = t; if (++n < 400 && t - window._g0 < 4500) requestAnimationFrame(f); }; window._g0 = performance.now(); requestAnimationFrame(f); }""")
    g.keyboard.press('KeyG'); time.sleep(5.2); R=g.evaluate("window._r"); print(kd, mp, '장', len(R), '오류', errs[:4]); 
    for r in R[::max(1,len(R)//26)]: print('  ', r)
    print('끝', g.evaluate("[__sf.mode, !!__sf.world.film, __sf.UCUT.slow.length, document.body.className, Math.round(__sf.car.kmh)]")); b.close()
