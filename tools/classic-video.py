#!/usr/bin/env python3
"""클래식 변신 영상 (v0.076): 미리보기 페이지의 시계를 한 장씩 넘기며 찍어 mp4로 (그리기 고리는 멈춤)
준비: python3 -m http.server 8000
실행: python3 tools/classic-video.py [출력.mp4] [그래픽 low|mid|high] [가로x세로] [초당 장수] [주소 덧붙임 예: &lit=100]
흐름: 차 0.6초 → 변신 5.2초 → 로봇 1.6초 (카메라는 앞 비스듬히에서 조금씩 돎)
"""
import sys, os, shutil, subprocess, tempfile
from playwright.sync_api import sync_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/classic.mp4'
Q = sys.argv[2] if len(sys.argv) > 2 else 'mid'
W, H = (int(x) for x in (sys.argv[3] if len(sys.argv) > 3 else '960x540').split('x'))
FPS = int(sys.argv[4]) if len(sys.argv) > 4 else 24
EXTRA = sys.argv[5] if len(sys.argv) > 5 else ''
URL = f'http://127.0.0.1:8000/preview/classic.html?q={Q}' + EXTRA
HOLD0, HOLD1, DUR = 0.6, 1.8, 5.0  # DUR = preview-classic.js 와 같게
YAW0, YAW1 = 0.95, 0.55  # 카메라: 오른쪽 앞에서 조금 더 옆으로


def main():
    frames = tempfile.mkdtemp(prefix='classic-frames-')
    errors = []
    n = int((HOLD0 + DUR + HOLD1) * FPS)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = b.new_context(locale='ko-KR', viewport={'width': W, 'height': H}).new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)[:400]))
        pg.goto(URL, wait_until='domcontentloaded', timeout=240000)
        pg.wait_for_function("window.__classic && document.getElementById('load').classList.contains('done')", timeout=240000)
        pg.evaluate(f"window.__manual = true; window.__fixedDt = 1 / {FPS}; window.__classic.hideUi(true, true); window.__classic.setView('34f'); window.__classic.setStep(0)")
        pg.wait_for_timeout(1200)
        pg.evaluate("window.__T = performance.now(); for (let k = 0; k < 6; k++) window.__classic.frame(window.__T += 40)")  # (빛·바다가 자리 잡게)
        for i in range(n):
            tt = i / FPS
            if abs(tt - HOLD0) < 0.5 / FPS:
                pg.evaluate("window.__classic.play(1)")
            yaw = YAW0 + (YAW1 - YAW0) * min(1, tt / (HOLD0 + DUR + HOLD1))
            pg.evaluate(f"window.__classic.view.yaw = {yaw}; window.__classic.frame(window.__T += {1000 / FPS})")
            pg.screenshot(path=f'{frames}/{i:04d}.jpg', type='jpeg', quality=90, timeout=120000)
        b.close()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', f'{frames}/%04d.jpg', '-c:v', 'libx264', '-preset', 'veryfast',
                    '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT], check=True)
    shutil.rmtree(frames, ignore_errors=True)
    print('frames', n, 'errors', errors[:5], '->', OUT, os.path.getsize(OUT) // 1024, 'KB')


if __name__ == '__main__':
    main()
