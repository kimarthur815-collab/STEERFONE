# RC카 소리 (v0.131): 전기 모터 윙 (rc-loop, 앞뒤 0.25초 이어 붙인 1초 반복) · 전파 방해 지직 (rc-zap) · 켤 때 삐빅 (rc-on)
# 실행: python3 tools/audio-rc.py → audio/sfx/*.mp3
import numpy as np, wave, subprocess, os
from scipy.signal import butter, sosfilt
SR = 44100; rng = np.random.default_rng(131); HERE = os.path.dirname(os.path.abspath(__file__)); OUT = '/tmp/audrc'; os.makedirs(OUT, exist_ok=True)
def save(name, x, db):
    x = x * 10 ** (db / 20) / np.max(np.abs(x)); w = wave.open(f'{OUT}/{name}.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype(np.int16).tobytes()); w.close()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{OUT}/{name}.wav', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '128k', '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '1', f'{HERE}/../audio/sfx/{name}.mp3'], check=True)
bp = lambda x, a, b: sosfilt(butter(2, [a, b], 'bandpass', fs=SR, output='sos'), x)
# 모터: 440Hz 기둥 + 배음(극 수만큼 센 6배), 기어 맞물림, 브러시 잡음 — 1초에 딱 맞는 주파수만 써서 이음매 없음
n = SR; t = np.arange(n) / SR; ph = 2 * np.pi * 440 * t + 0.25 * np.sin(2 * np.pi * 22 * t)
x = sum(a * np.sin(k * ph + k) for k, a in [(0.5, .35), (1, 1), (2, .55), (3, .38), (4, .16), (6, .3), (9, .08)])
x += 0.16 * np.sign(np.sin(2 * np.pi * 88 * t)) * np.sin(2 * np.pi * 1760 * t)
nz = rng.standard_normal(n); nz = bp(np.tile(nz, 3), 1800, 6500)[n:2 * n]; x += 0.5 * nz * (0.6 + 0.4 * np.sin(2 * np.pi * 44 * t))
p = int(.25 * SR); save('rc-loop', np.concatenate([x[-p:], x, x[:p]]), -5)
# 지직: 아래로 떨어지는 전파음 + 끊기는 잡음
n = int(.85 * SR); t = np.arange(n) / SR
f = 2600 * np.exp(-t * 3.2) + 180; y = np.sin(2 * np.pi * np.cumsum(f) / SR + 2.2 * np.sin(2 * np.pi * 63 * t)) * np.exp(-t * 3.4)
gate = np.repeat(rng.random(n // 420 + 1) > .42, 420)[:n]; s = bp(rng.standard_normal(n), 1200, 8000) * gate * np.exp(-t * 4) * .9
y += s + .5 * np.sin(2 * np.pi * 70 * t) * np.exp(-t * 9); y[:60] *= np.linspace(0, 1, 60); y[-2000:] *= np.linspace(1, 0, 2000); save('rc-zap', y, -2)
# 삐빅
n = int(.34 * SR); t = np.arange(n) / SR; z = np.zeros(n)
for a, f in [(0, 1760), (.14, 2349)]:
    q = (t >= a) & (t < a + .1); u = t[q] - a; z[q] = (np.sin(2 * np.pi * f * u) + .3 * np.sin(6 * np.pi * f * u)) * np.minimum(1, u / .004) * np.minimum(1, (.1 - u) / .012)
save('rc-on', z, -6)
