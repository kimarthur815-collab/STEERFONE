#!/usr/bin/env python3
"""탈것 고르기 카드·핸들 폰에 쓰는 탈것 그림 (투명 배경 WebP) 만들기 (v0.098)
게임 안의 진짜 모델을 작은 스튜디오 조명에서 찍음 → img/vehicles/{sport,classic,horse,rc,runner,sled,bike,bit}-{색 번호 0~5 = js/scene.js LIVERIES}.webp
쓰는 법: python3 -m http.server 8123 (저장소에서) 뒤에 python3 tools/vehicle-thumbs.py [주소] [탈것 하나만]"""
import base64, io, pathlib, sys
from PIL import Image
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8123'
W, H = 1440, 900  # 이 크기로 찍어 반으로 줄임
JS = """async ({W, H, ONLY}) => {
  const T = await import('three'), { LIVERIES } = await import('./js/scene.js'), S = __sf, out = {};
  const c = document.createElement('canvas'), r = new T.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(W, H, false); r.setClearColor(0, 0); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
  // 스튜디오: 어두운 방에 큰 빛판 셋 (위·왼쪽 앞·오른쪽 뒤)
  const room = new T.Scene(); room.background = new T.Color(0.05, 0.055, 0.07);
  const panel = (w, h, x, y, z, i, col = 0xffffff) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  panel(9, 5, 0, 7, 0, 1.7); panel(5, 4, 7, 2.5, -5, 4); panel(3, 5, -7, 2, 4, 5, 0xffd9b8); panel(12, 2, 0, 0.8, -10, 1.6);
  const pm = new T.PMREMGenerator(r), env = pm.fromScene(room, 0.02).texture;
  const sc = new T.Scene(); sc.environment = env; sc.environmentIntensity = 1.1;
  const key = new T.DirectionalLight(0xfff4e6, 2.6); key.position.set(4, 6, -5); const rim = new T.DirectionalLight(0xffe0c0, 2.0); rim.position.set(-6, 4, 6); sc.add(key, rim);
  for (const [k, ang, tilt, fov] of [['sport', 0.72, 0.16, 20], ['classic', 0.72, 0.16, 20], ['horse', 0.95, 0.07, 20], ['rc', 0.72, 0.2, 20], ['runner', 0.75, 0.05, 20], ['sled', 0.82, 0.14, 20], ['bike', 0.8, 0.12, 20], ['bit', 0.72, 0.24, 20]].filter(([k]) => !ONLY || k === ONLY)) {
    S.world.setPlayerKind(k); const m = S.world._meOutside(), par = m.parent;
    m.visible = true; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
    if (m.drive) for (let i = 0; i < 44; i++) m.drive({ u: 0, wu: k === 'runner' || k === 'sled' ? 14 : 0, v: 0, accLat: 0, accLong: 0, dmg: S.car.dmg }, 1 / 30, 1);
    (m.levels || []).forEach((l, i) => { l.object.visible = i === 0; }); m.autoUpdate = false;
    if (m.rider) m.rider.visible = true; if (m.rc) { m.showOp = false; if (m.op) m.op.visible = false; m.guts.visible = false; }
    sc.add(m); m.updateMatrixWorld(true);
    const box = new T.Box3(), v = new T.Vector3();
    const L = k === 'bike' ? [0.42, 1.62, 1.06] : k === 'sled' ? [0.66, 2.5, 3] : k === 'runner' ? [0.5, 1.82, 0.6] : k === 'rc' ? [0.335, 0.49, 0.5] : k === 'horse' ? [0.45, 2.62, 1.45] : k === 'bit' ? [1.0, 1.28, 2.25] : [1.0, k === 'sport' ? 1.28 : 1.48, 2.32];
    const cam = new T.PerspectiveCamera(fov, W / H, 0.1, 100);
    // 앞(−z)이 화면 오른쪽 앞을 봄
    const dir = new T.Vector3(Math.sin(ang), Math.tan(tilt), -Math.cos(ang)).normalize(); // 카메라가 있는 쪽
    const fit = (d, at) => { cam.position.copy(at).addScaledVector(dir, d); cam.lookAt(at); cam.updateMatrixWorld(true); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const a of [-1, 1]) for (const b of [0, 1]) for (const e of [-1, 1]) { v.set(a * L[0], b * L[1], e * L[2]).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } return [x0, x1, y0, y1]; };
    const at = new T.Vector3(0, L[1] / 2, 0); let lo = 1, hi = 60;
    for (let i = 0; i < 24; i++) { const d = (lo + hi) / 2, f = fit(d, at); if (f[1] - f[0] > 1.9 || f[3] - f[2] > 1.9) lo = d; else hi = d; }
    fit(hi, at);
    const hidden = []; m.traverse((o) => { if (o.isMesh && o.material && (o.material === (S.world.kit && S.world.kit.aoMat) || o.name === 'ao')) { hidden.push(o); o.visible = false; } });
    for (let i = 0; i < LIVERIES.length; i++) { m.setLivery(LIVERIES[i]); r.render(sc, cam); r.render(sc, cam); out[`${k}-${i}`] = c.toDataURL('image/png'); }
    for (const o of hidden) o.visible = true; m.autoUpdate = true; par.add(m);
  }
  return out;
}"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    g = b.new_page(viewport={'width': 640, 'height': 360})
    g.on('pageerror', lambda e: print('E', str(e)[:500])); g.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and print('C', m.text[:600]))
    g.goto(f'{url}/index.html?q=high', wait_until='domcontentloaded')
    g.wait_for_function("window.__sf&&__sf.world.horseKit&&__sf.world.classicKit&&__sf.world.riderKit&&__sf.world.rcKit&&__sf.world.runKit&&__sf.world.sledKit&&__sf.world.bikeKit&&__sf.world.bitKit", timeout=240000)
    g.evaluate("__sf.TEST.manual=true"); g.wait_for_timeout(1500)
    res = g.evaluate(JS, {'W': W, 'H': H, 'ONLY': sys.argv[2] if len(sys.argv) > 2 else None}); b.close()
(root / 'img/vehicles').mkdir(parents=True, exist_ok=True)
for k, d in res.items():
    im = Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGBA')
    box = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox(); im = im.crop(box)
    s = min(1, 600 / im.width, 430 / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    f = root / f'img/vehicles/{k}.webp'; im.save(f, quality=84, method=6, exact=False); print(k, im.size, f.stat().st_size)
