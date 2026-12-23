"""도시: 길 자리마다 정말 보이는 건물·물건만 적어 둠 (v0.212) → tools/city-vis.json. tools/build.mjs가 묶을 때 dist/city1·2.json에 넣음
   화면에 들어오는 600개 가운데 앞 건물에 안 가리고 보이는 건 100개쯤 → 나머지는 그래픽 칩에 보내지 않음 (js/env/cityvis.js)
   건물 자리(js/city.js · js/env/cityplan.js)나 코스를 고치면 다시: python3 tools/stamp.py; python3 -m http.server 8000 & python3 tools/city-vis.py   (두 갈래로 20분쯤)
   방법: 칸(8m)마다 옆 셋·높이 둘·앞뒤 둘 자리에서 다섯 쪽을 건물 번호로 칠해 그려 봄. 길에 비친 모습은 세상을 길 평면으로 뒤집어 그려, 젖은 길이 보이는 자리만. 높이 뜬 자리(나는 썰매·점프)는 따로"""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright
URL = 'http://127.0.0.1:8000/index.html?peer=127.0.0.1:9000&q=mid&map=city'
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
INIT = r"""() => { const S = __sf, w = S.world, r = w.renderer, V = w.cityW.view, T = V.towers, list = V.data.list, n = list.length, N = 512; S.TEST.manual = true; V.update = () => {}; T.see(null); V.U.uPxH.value = 700; // (지금 표로 가려 둔 것도 다 꺼냄. 700: 네온 띠 굵기를 진짜 화면만큼 — 작은 창에서 재면 띠가 굵어져서 틈으로 보이는 건물을 놓침)
  const Cam = w.camera.constructor, V3 = w.camera.position.constructor, M4 = w.camera.matrixWorld.constructor, RT = V.mirror.rt.constructor, sc = new w.scene.constructor(), pl = { value: new V.U.uReflP.value.constructor(0, 1, 0, -1e6) }, on = { value: 0 };
  const cut = 'uniform vec4 uPl; uniform float uCut; void main() { float D = dot(vW, uPl.xyz) - uPl.w; if (uCut > .5 && D < 0.) discard; ', uni = (u) => ({ ...u, uPl: pl, uCut: on });
  // 건물 묶음(js/env/cityglass.js Batch)마다: 조각 번호 → 건물 번호 + 1 을 적은 그림을 읽어 그 번호로 칠함
  const id = T.bats.map((B) => { const k = B.data.length / 12, a = new Float32Array(k * 4); T.items.forEach((t, i) => t.P.forEach((q) => { if (q.bat === B) a[q.id * 4] = i + 1; })); const tex = new B.tex.constructor(a, k, 1, B.tex.format, B.tex.type); tex.needsUpdate = true;
    const m = B.plain.clone(); m.uniforms = { ...uni(B.plain.uniforms), uIds: { value: tex } }; m.vertexShader = 'flat varying float vId; uniform sampler2D uIds; ' + B.plain.vertexShader.replace('int id = ', 'vId = texelFetch(uIds, ivec2(int(getIndirectIndex(gl_DrawID)), 0), 0).r; int id = '); m.fragmentShader = 'varying vec3 vW; flat varying float vId; ' + cut + 'float i = floor(vId + .5); gl_FragColor = vec4(mod(i, 256.) / 255., floor(i / 256.) / 255., 0., 1.); }'; m.side = 2; return m; });
  const id2 = id.map((m) => { const c = m.clone(); c.uniforms = m.uniforms; c.depthWrite = false; return c; }), ink = (L) => T.bats.forEach((B, i) => { B.mesh.material = L[i]; });
  // 가리는 것: 건물 · 길 · 땅 · 고가 · 터널 (부서질 수 있는 난간과 물건은 못 가리는 걸로 침). 젖은 길 자리는 65535로 칠함
  const black = [V.road, V.ground, V.tunnel.children[0], ...V.over.children];
  for (const o of black) { const m = o.material.clone(), wet = o === V.road || o === V.ground; m.uniforms = uni(o.material.uniforms); m.fragmentShader = 'varying vec3 vW; ' + cut + `float k = ${wet ? 'step(abs(D), 1.5)' : '0.'}; gl_FragColor = vec4(k, k, 0., 1.); }`; m.side = 2; o.material = m; }
  for (const o of [T.mesh, ...black]) sc.add(o); ink(id); const isProp = list.map((b) => !!b.prop), props = list.flatMap((b, i) => (b.prop ? [i] : [])), wet = [V.road, V.ground];
  const rt = new RT(N, N), px = new Uint8Array(N * N * 4), px32 = new Uint32Array(px.buffer), mask = new Uint8Array(N * N), F = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]].map((d) => { const c = new Cam(90, 1, 0.25, 3000); c.up.set(...(d[1] ? [1, 0, 0] : [0, 1, 0])); return [c, new V3(...d), !!d[1]]; }), R4 = new M4(), W = 6;
  const draw = (c) => { r.setRenderTarget(rt); r.setClearColor(0, 1); r.autoClear = false; r.clear(); r.render(sc, c); }, read = () => r.readRenderTargetPixels(rt, 0, 0, N, N, px);
  const seen = (p, nn, dd, A, B) => { T.update(p); for (const [c, d, up] of F) { c.position.copy(p); c.lookAt(p.clone().add(d)); c.updateMatrixWorld(); on.value = 0; for (const o of black) o.visible = true;
      for (const i of props) T._vis(T.items[i], false); ink(id); draw(c);
      for (let i = 0; i < n; i++) T._vis(T.items[i], isProp[i]); ink(id2); for (const o of black) o.visible = false; r.render(sc, c); for (let i = 0; i < n; i++) T._vis(T.items[i], true);
      read(); let was = 0; for (let k = 0; k < px32.length; k++) { const v = px32[k] & 0xffff; if (v !== was) { was = v; if (v && v !== 65535) A[(v - 1) >> 3] |= 1 << ((v - 1) & 7); } } if (up) continue;
      // 젖은 길이 보이는 자리를 위아래로 넓힘
      let any = 0; for (let x = 0; x < N; x++) { let left = 0; for (let y = 0; y < N; y++) { if ((px32[y * N + x] & 0xffff) === 65535) { left = W; any = 1; } mask[y * N + x] = left > 0 ? 1 : 0; left--; } left = 0; for (let y = N - 1; y >= 0; y--) { if ((px32[y * N + x] & 0xffff) === 65535) left = W; if (left > 0) mask[y * N + x] = 1; left--; } } if (!any) continue;
      R4.set(1 - 2 * nn.x * nn.x, -2 * nn.x * nn.y, -2 * nn.x * nn.z, 2 * dd * nn.x, -2 * nn.x * nn.y, 1 - 2 * nn.y * nn.y, -2 * nn.y * nn.z, 2 * dd * nn.y, -2 * nn.x * nn.z, -2 * nn.y * nn.z, 1 - 2 * nn.z * nn.z, 2 * dd * nn.z, 0, 0, 0, 1);
      c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false; const inv = c.matrixWorldInverse.clone(); c.matrixWorldInverse.multiply(R4); const mw = c.matrixWorld.clone(); c.matrixWorld.copy(c.matrixWorldInverse).invert(); on.value = 1; for (const o of black) o.visible = !wet.includes(o); ink(id); draw(c); read(); c.matrixWorldInverse.copy(inv); c.matrixWorld.copy(mw); c.matrixAutoUpdate = c.matrixWorldAutoUpdate = true;
      was = 0; for (let k = 0; k < px32.length; k++) if (mask[k]) { const v = px32[k] & 0xffff; if (v !== was) { was = v; if (v) B[(v - 1) >> 3] |= 1 << ((v - 1) & 7); } } } };
  const t = S.track, at = (s) => { const i = ((Math.round(s / t.seg) % t.count) + t.count) % t.count; return { x: t.x[i], y: t.y[i], z: t.z[i], tx: t.tx[i], ty: t.ty[i], gz: t.gz[i] }; }, b64 = (a) => btoa(String.fromCharCode(...a));
  window.visCell = (S0, D, H) => { const A = new Uint8Array(Math.ceil(n / 8)), B = A; for (const s of S0) { const p = Array.isArray(s) ? { x: s[0], y: s[1], z: s[2], tx: s[3], ty: s[4], gz: 0 } : at(s), nn = new V3(-p.tx * p.gz, 1, p.ty * p.gz).normalize(), o = new V3(p.x, p.z, -p.y), dd = nn.dot(o); pl.value.set(nn.x, nn.y, nn.z, dd);
      for (const d of D) for (const h of H) seen(new V3(p.x - p.ty * d, p.z + h, -(p.y + p.tx * d)), nn, dd, A, B); } return b64(A); };
  return { n, L: t.length, black: black.length }; }"""
CELL, D, H, HI, AP = 8, [-6, 0, 6], [1.3, 3.8], [6, 9], [[351, 66], [351, 110], [347, 160], [349, 210], [345, 268]]
def alley():  # 뒷골목 가운데 선을 4m마다 [x, y, z, 앞쪽] (js/city.js CITY.alley.path)
    pts = []; run_ = 0
    for (ax, ay), (bx, by) in zip(AP, AP[1:]):
        l = ((bx - ax) ** 2 + (by - ay) ** 2) ** .5; t = (2 - run_) % 4
        while t < l: pts.append([ax + (bx - ax) * t / l, ay + (by - ay) * t / l, 9.7, (bx - ax) / l, (by - ay) / l]); t += 4
        run_ += l
    return [pts[i:i + 2] for i in range(0, len(pts), 2)]
def opened(p):
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS); ctx = b.new_context(locale='ko-KR', viewport={'width': 320, 'height': 180}); ctx.add_init_script("try { localStorage.setItem('steerfone.tut', '1'); localStorage.setItem('steerfone.ctrlSeen', 'btn,tilt,manual'); } catch (e) {}"); pg = ctx.new_page(); pg.set_default_timeout(120000)
    pg.on('pageerror', lambda e: print('E', str(e)[:300], flush=True)); pg.goto(URL, wait_until='domcontentloaded'); pg.wait_for_function('window.__sf && __sf.ready'); pg.evaluate("document.querySelector('#lbMain .kb').click()"); pg.wait_for_function("__sf.mode === 'menu'")
    pg.evaluate("() => { document.querySelector('#mModes [data-v=free]').click(); document.getElementById('startBtn').click(); document.getElementById('pkNext').click(); document.querySelector('#mapCards [data-map=city]').click(); }"); pg.wait_for_function("__sf.ready && __sf.menu.map === 'city' && __sf.mode === 'free'"); pg.wait_for_timeout(3000)
    return b, pg, pg.evaluate(INIT)
def run(k, n):
    with sync_playwright() as p:
        b, pg, I = opened(p); N = int(-(-I['L'] // CELL)); al = alley(); jobs = [[c * CELL + 2, c * CELL + 6] for c in range(N)] + al; R = {}; t0 = time.time(); print(I, 'cells', N, '+', len(al), flush=True)
        for c in range(k, len(jobs), n):
            e = 5 if c < N else 3; R[c] = pg.evaluate('([a, d, h, k]) => [visCell(a, d, h), visCell(a.slice(0, 1), k, d.hi)]'.replace('d.hi', json.dumps(HI)), [jobs[c], D if c < N else [-3, 3], H, [-e, e]])
            if c // n % 10 == 0: print(k, c, f'{time.time() - t0:.0f}s', flush=True)
        b.close(); json.dump({'n': I['n'], 'cells': N, 'alley': len(al), 'R': R}, open(f'/tmp/cityvis{k}.json', 'w')); print(k, 'done', f'{time.time() - t0:.0f}s', flush=True)
if __name__ == '__main__':
    if sys.argv[1:2] == ['check']: # 칸 몇 개만 다시 셈해 지금 표와 견줌
        J = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'city-vis.json'))); import base64; bits = lambda t: {i for i, x in enumerate(''.join(f'{b:08b}'[::-1] for b in base64.b64decode(t))) if x == '1'}
        with sync_playwright() as p:
            b, pg, I = opened(p); print(I)
            for c in [int(x) for x in sys.argv[2:]]:
                r = pg.evaluate('([a, d, h, k, hi]) => [visCell(a, d, h), visCell(a.slice(0, 1), k, hi)]', [[c * CELL + 2, c * CELL + 6], D, H, [-5, 5], HI])
                for nm, x, y in (('낮은 데', r[0], J['see'][c]), ('높은 데', r[1], J['high'][c])): X, Y = bits(x), bits(y); print(c, nm, len(X), '개 · 새로 보임', len(X - Y), '· 안 보임', len(Y - X), flush=True)
            b.close(); sys.exit()
    if len(sys.argv) > 1: run(int(sys.argv[1]), int(sys.argv[2])); sys.exit()
    P = [subprocess.Popen([sys.executable, __file__, str(k), '2']) for k in (0, 1)]
    for q in P: assert q.wait() == 0
    X = [json.load(open(f'/tmp/cityvis{k}.json')) for k in (0, 1)]; R = {int(c): v for x in X for c, v in x['R'].items()}; N, A, n = X[0]['cells'], X[0]['alley'], X[0]['n']
    here = os.path.dirname(os.path.abspath(__file__)); key = subprocess.check_output(['node', '--input-type=module', '-e', "import { visKey } from './tools/build.mjs'; import { readFileSync } from 'node:fs'; console.log(visKey(JSON.parse(readFileSync('dist/city1.json', 'utf8')).list))"], cwd=f'{here}/..', text=True).strip()
    json.dump({'n': n, 'cell': CELL, 'cells': N, 'alley': A, 'key': key, 'see': [R[c][0] for c in range(N + A)], 'high': [R[c][1] for c in range(N + A)]}, open(f'{here}/city-vis.json', 'w'), indent=0); print('tools/city-vis.json', os.path.getsize(f'{here}/city-vis.json'), key)
