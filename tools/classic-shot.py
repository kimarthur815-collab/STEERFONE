#!/usr/bin/env python3
"""클래식 미리보기 사진 (v0.076): 시점·변신 단계마다 한 장씩 (그리기 고리를 멈추고 필요한 장만 그림)
준비: python3 -m http.server 8000
실행: python3 tools/classic-shot.py [출력 폴더] [그래픽 low|mid|high] [env: beach|studio] [단계들 예: 0,0.5,1] [시점들 예: 34f,side] [가로x세로]
"""
import sys, json
from playwright.sync_api import sync_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
ENV = sys.argv[3] if len(sys.argv) > 3 else 'studio'
STEPS = [float(x) for x in (sys.argv[4] if len(sys.argv) > 4 else '0').split(',')]
VIEWS = (sys.argv[5] if len(sys.argv) > 5 else '34f').split(',')
W, H = (int(x) for x in (sys.argv[6] if len(sys.argv) > 6 else '1280x720').split('x'))
EXTRA = sys.argv[7] if len(sys.argv) > 7 else ''
URL = f'http://127.0.0.1:8000/preview/classic.html?q={Q}' + ('&env=studio' if ENV == 'studio' else '') + EXTRA


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = b.new_context(locale='ko-KR', viewport={'width': W, 'height': H}).new_page()
        pg.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and errors.append(m.text[:400]))
        pg.on('pageerror', lambda e: errors.append(str(e)[:400]))
        pg.on('response', lambda r: r.status >= 400 and not r.url.endswith('favicon.ico') and errors.append(f'{r.status} {r.url}'))
        pg.goto(URL, wait_until='domcontentloaded', timeout=240000)
        pg.wait_for_function("window.__classic && document.getElementById('load').classList.contains('done')", timeout=240000)
        pg.evaluate("window.__manual = true; window.__fixedDt = 1 / 30; window.__classic.hideUi(true, true)")
        pg.wait_for_timeout(1500)
        pg.evaluate("window.__T = performance.now()")
        draw = lambda n: pg.evaluate(f"(() => {{ for (let k = 0; k < {n}; k++) window.__classic.frame(window.__T += 33.3); }})()")
        print('tris', pg.evaluate("window.__classic.classic.tris"))
        for v in VIEWS:
            pg.evaluate(f"window.__classic.setView({json.dumps(v)})")
            for s in STEPS:
                pg.evaluate(f"window.__classic.setStep({s})")
                draw(4)
                pg.screenshot(path=f'{OUT}/classic-{v}-{s:.2f}.jpg', type='jpeg', quality=88, timeout=120000)
        b.close()
    print('errors', errors[:6])


if __name__ == '__main__':
    main()
