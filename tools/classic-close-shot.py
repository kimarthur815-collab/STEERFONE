#!/usr/bin/env python3
"""게임 속 클래식 차를 가까이 찍기 (v0.091): 자유 주행에서 차를 세워 두고, 카메라를 트렁크·뒤·옆·보닛 가까이 놓고 한 장씩
  모델 파일만 바꿔 같은 자리·같은 빛으로 찍을 수 있어서 고치기 전후 비교용 (셋째 인자: game-car.glb 대신 쓸 파일, '-' = 지금 것)
준비: python3 -m http.server 8000, npx peerjs --port 9000 --host 127.0.0.1
실행: python3 tools/classic-close-shot.py [출력 폴더] [그래픽 low|mid|high] [가까운 모양 GLB] [때 0~1] [시점들 예: trunk,rear34] [색 번호 LIVERIES]
"""
import sys, json, time
from playwright.sync_api import sync_playwright
from seen import SEEN

A = sys.argv + [None] * 8
OUT, Q, GLB = A[1] or '/tmp', A[2] or 'mid', A[3]
TOD, VIEWS, LV = float(A[4] or 0.45), A[5], A[6]
URL = f'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q={Q}'
# 차 좌표 (오른쪽 x, 위 y, 뒤 z): 카메라 자리 → 보는 점, 세로 시야
CAMS = {
    'trunk': ([0.5, 1.75, 3.9], [0.0, 0.85, 1.9], 34), 'trunkL': ([-1.5, 1.55, 3.7], [-0.15, 0.85, 1.9], 34),
    'rear34': ([2.6, 1.45, 4.3], [0.1, 0.7, 0.9], 36), 'side': ([4.4, 1.1, 0.9], [0.0, 0.65, 0.1], 36),
    'badge': ([0.25, 1.35, 3.1], [0.0, 0.95, 2.1], 26), 'corner': ([1.9, 1.3, 3.6], [0.75, 0.72, 2.0], 30), 'cornerL': ([-1.9, 1.3, 3.6], [-0.75, 0.72, 2.0], 30), 'hood': ([1.3, 1.7, -4.0], [0.0, 0.75, -1.5], 36), 'chase': ([0.0, 2.8, 5.8], [0.0, 0.9, 0.0], 50),
}
PLACE = """(i) => { const c = window.__sf.car, t = window.__sf.track; c.reset(t.x[i], t.y[i], Math.atan2(t.ty[i], t.tx[i]), t.z[i]); c.hint = i; c.u = 0; }"""
HOOK = """() => { const w = window.__sf.world, r = w.render.bind(w); window.__cam = null;
  w.render = (...a) => { const k = window.__cam; if (k) { const c = w.cam, V = c.position.constructor, M = c.matrix.constructor;
      const p = new V(...k[0]), q = new V(...k[1]); c.position.copy(p); c.quaternion.setFromRotationMatrix(new M().lookAt(p, q, new V(0, 1, 0)));
      w.camera.position.set(0, 0, 0); w.camera.fov = k[2]; w.camera.updateProjectionMatrix(); w.car.updateMatrixWorld(true); } return r(...a); }; }"""


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        st = json.loads(json.dumps(SEEN))
        for o in st['origins']: o['localStorage'].append({'name': 'steerfone.car', 'value': 'classic'})
        pg = b.new_context(storage_state=st, viewport={'width': 1280, 'height': 720}).new_page()
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text[:300]))
        pg.on('pageerror', lambda e: errors.append(str(e)[:300]))
        if GLB and GLB != '-':
            pg.route('**/assets/classic/game-car.glb*', lambda r: r.fulfill(path=GLB, content_type='model/gltf-binary'))
        t0 = time.time()
        pg.goto(URL, wait_until='domcontentloaded', timeout=240000)
        pg.wait_for_function("window.__sf && window.__sf.net", timeout=240000)
        pg.eval_on_selector('.kb >> nth=0', 'b => b.click()')
        pg.wait_for_function("window.__sf.mode === 'menu'", timeout=90000)
        pg.eval_on_selector('#menu button[data-k="mode"][data-v="free"]', 'b => b.click()')
        pg.eval_on_selector('#startBtn', 'b => b.click()')
        pg.eval_on_selector('#pkNext', 'b => b.click()')  # (v0.098 탈것 고르기)
        pg.wait_for_selector('#mapCards .mapcard.on', timeout=90000)
        pg.eval_on_selector('#mapCards .mapcard.on', 'b => b.click()')
        pg.wait_for_function("window.__sf.mode === 'free' && window.__sf.world.classicKit", timeout=240000)
        pg.evaluate("window.__sf.TEST.rdt = 1 / 30; window.__sf.TEST.manual = true")
        pg.wait_for_timeout(1500)
        pg.evaluate(f"window.__sf.world.debugTod = {TOD}")
        if LV: pg.evaluate(f"import('./js/scene.js').then((m) => window.__sf.world.setPlayerLivery(m.LIVERIES[{LV}]))")
        pg.evaluate(HOOK); pg.evaluate(f"({PLACE})(200)")
        pg.add_style_tag(content='body > *:not(canvas) { visibility: hidden !important } canvas { visibility: visible !important }')
        pg.evaluate("window.__T = performance.now()")
        step = lambda n: pg.evaluate(f"(() => {{ for (let k = 0; k < {n}; k++) window.__sf.frame(window.__T += 1000 / 30); }})()")
        print('준비', round(time.time() - t0), '초')
        for i, v in enumerate((VIEWS or ','.join(CAMS)).split(',')):
            pg.evaluate(f"window.__cam = {json.dumps(CAMS[v])}")
            step(12 if i == 0 else 5)
            pg.screenshot(path=f'{OUT}/close-{v}.png', timeout=180000)
            print(v, round(time.time() - t0), '초')
        b.close()
    print('errors', [e for e in errors if 'requestFullscreen' not in e][:6])


if __name__ == '__main__':
    main()
