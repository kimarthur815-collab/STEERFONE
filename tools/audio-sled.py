# 썰매 소리 (v0.142): 썰매 방울 — 달리는 동안 짤랑짤랑(bells-loop, 앞뒤 0.25초 이어 붙인 1.6초 반복) · 하늘로 날아오를 때 촤르르(bells-up)
# 실행: python3 tools/audio-sled.py → audio/sfx/*.mp3
import numpy as np, wave, subprocess, os
SR = 44100; rng = np.random.default_rng(142); HERE = os.path.dirname(os.path.abspath(__file__)); OUT = '/tmp/audsled'; os.makedirs(OUT, exist_ok=True)
def save(name, x, db):
    x = x * 10 ** (db / 20) / np.max(np.abs(x)); w = wave.open(f'{OUT}/{name}.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype(np.int16).tobytes()); w.close()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{OUT}/{name}.wav', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '128k', '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '1', f'{HERE}/../audio/sfx/{name}.mp3'], check=True)
BELL = [(f, rng.uniform(.96, 1.04, 5)) for f in rng.uniform(2300, 4300, 22)]  # 크기가 조금씩 다른 방울 22개
def ding(a, b):
    f, j = BELL[b % len(BELL)]; n = int(.32 * SR); t = np.arange(n) / SR; y = np.zeros(n)
    for k, (r, g, d) in enumerate([(1, 1, 22), (1.51, .55, 30), (2.07, .5, 38), (2.63, .28, 50), (3.4, .16, 70)]): y += g * np.sin(2 * np.pi * f * r * j[k] * t + k) * np.exp(-t * d)
    y[:30] *= np.linspace(0, 1, 30); return a * y
def shake(x, at, amp, n, spread, wrap=False):
    for _ in range(n):
        i = int((at + abs(rng.normal(0, spread))) * SR); y = ding(amp * rng.uniform(.25, 1), rng.integers(22))
        for q in range(0, 1): k = np.arange(i, i + len(y)); k = k % len(x) if wrap else k[k < len(x)]; np.add.at(x, k, y[:len(k)])
n = int(1.6 * SR); x = np.zeros(n)
for b in range(8): shake(x, b * .2, 1 if b % 2 == 0 else .55, 13 if b % 2 == 0 else 8, .022, True)
p = int(.25 * SR); save('bells-loop', np.concatenate([x[-p:], x, x[:p]]), -5)
n = int(1.5 * SR); x = np.zeros(n)
for k in range(26): shake(x, .035 * k, .35 + .65 * np.sin(np.pi * min(1, (k + 2) / 20)), 4, .02)
t = np.arange(n) / SR
for k, f in enumerate([1319, 1568, 1976, 2637, 3136]):  # 위로 올라가는 반짝임
    s = int(k * .085 * SR); u = t[:n - s]; x[s:] += 1.5 * np.sin(2 * np.pi * f * u) * np.exp(-u * 5.5) * np.minimum(1, u / .004)
x[-3000:] *= np.linspace(1, 0, 3000); save('bells-up', x, -3)
# 눈사람 펑 (v0.143): 푹신한 눈덩이가 터지는 소리 (snow-poof)
from scipy.signal import butter, sosfilt
f2 = lambda x, a, b: sosfilt(butter(2, [a, b], 'bandpass', fs=SR, output='sos'), x)
n = int(.7 * SR); t = np.arange(n) / SR; nz = rng.standard_normal(n)
x = f2(nz, 120, 900) * np.exp(-t * 17) * 2.2 + f2(nz, 900, 5200) * np.exp(-t * 11) * .55 + np.sin(2 * np.pi * (95 * t - 40 * t * t)) * np.exp(-t * 22) * .9
for _ in range(26): i = int((.03 + rng.random() ** 2 * .45) * SR); m = int(.02 * SR); x[i:i + m] += f2(rng.standard_normal(m), 700, 3600) * np.exp(-np.arange(m) / SR * 220) * rng.uniform(.1, .5)
x[:80] *= np.linspace(0, 1, 80); x[-2000:] *= np.linspace(1, 0, 2000); save('snow-poof', x, -2)
