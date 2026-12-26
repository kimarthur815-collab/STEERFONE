# 한 장 그리는 데 걸리는 시간 (그래픽 카드가 없는 컴퓨터라 비율만 봄): 평소 뒤 카메라 ↔ 컷신
import sys, os, time, json
q, wh, kinds, mp = sys.argv[1:5]; W,H=[int(x) for x in wh.split('x')]; port='8127'; os.environ['PORT']=port; sys.path.insert(0,'/home/claude/work/hunt'); sys.path.insert(0,'/home/claude/work')
import h; h.PORT=port
import bf; from bf import *
UJS=open('/home/claude/work/ult/u.js').read(); src=open('/home/claude/work/cut/ur.py').read(); PUT=src.split('PUT="""')[1].split('"""')[0]
with sync_playwright() as p:
    b=launch(p); ctx=b.new_context(locale='ko-KR', storage_state=h.seen({'steerfone.level':'easy'}), viewport={'width':W,'height':H}); g=ctx.new_page(); g.set_default_timeout(900000); g.route(lambda u: not (u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:')), lambda r: r.abort())
    g.goto(f'http://127.0.0.1:{port}/index.html?peer=127.0.0.1:9000&q={q}&map={mp}&ais=sport,sport,sport', wait_until='domcontentloaded'); g.wait_for_function("window.__sf && window.__sf.ready"); g.evaluate("document.querySelector('#lbMain .kb').click()"); time.sleep(.5); g.evaluate("() => { __sf.TEST.manual = true; __sf.TEST.rdt = 1/30; }"); g.evaluate(bf.JS); g.evaluate(UJS); g.evaluate("BF.step(4, {idle:true})")
    g.evaluate(START, {'mode':'race','set':{'car':'classic','laps':2},'map':mp}); g.evaluate("() => { BF.step(900, { idle: true, until: () => __sf.mode === 'race' }); U.run(30 * 5); }")
    TM="""(n) => { const S = __sf, gl = S.world.renderer.getContext(), px = new Uint8Array(4), a = []; for (let i = 0; i < n; i++) { const t = performance.now(); U.go(1, { dt: 1 / 60 }); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); a.push(performance.now() - t); } a.sort((x, y) => x - y); return [+a[n >> 1].toFixed(0), S.world.renderer.info.render.triangles, S.world.dyn.scale]; }"""
    for kd in kinds.split(','):
        g.evaluate("(k) => { const S = __sf; if (S.car.kind !== k) { S.car.kind = k; S.world.setPlayerKind(k); } }", kd)
        for _ in range(100):
            if not g.evaluate("(k) => __sf.world.missing([k]).length", kd): break
            time.sleep(.2)
        g.evaluate(PUT, [0, 42]); g.evaluate("U.fine(20)"); a=g.evaluate(TM, 9); g.evaluate("() => { __sf.car.ult.g = 1; __sf.car.ult.req = true; }"); g.evaluate("U.fine(20)"); c=g.evaluate(TM, 9); g.evaluate("U.fine(160)"); d=g.evaluate(TM, 9); print(kd, '평소', a, '컷신', c, '필살기 중', d, flush=True)
    b.close()
