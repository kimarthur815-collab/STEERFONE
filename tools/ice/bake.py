# 얼음 짜임 (썰매 필살기 '빙판'): python3 tools/ice/bake.py → assets/fx/ice.webp (1024 그림 네 장을 2×2로 붙인 회색 그림. 읽는 곳 js/ult/ice.js)
import os, subprocess, tempfile
import numpy as np, cv2
H = os.path.dirname(os.path.abspath(__file__)); D = tempfile.mkdtemp()
subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', f'{H}/ice.c', '-lm', '-o', f'{D}/ice']); subprocess.check_call([f'{D}/ice', f'{D}/o.raw'])
a = np.fromfile(f'{D}/o.raw', np.uint8).reshape(2048, 2048); out = f'{H}/../../assets/fx/ice.webp'
cv2.imwrite(out, a, [cv2.IMWRITE_WEBP_QUALITY, 52]); print(os.path.getsize(out) // 1024, 'KB')
cv2.imwrite(f'{D}/look.jpg', cv2.resize(a, (1400, 1400), interpolation=cv2.INTER_AREA)); print(f'{D}/look.jpg')
