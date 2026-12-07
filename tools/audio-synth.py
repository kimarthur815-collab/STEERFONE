# 직접 만든 효과음 (v0.031, 사용자 요청 "딴 소리는 너가 만들어줘"): 긁힘·길 밖 덜컹(반복), 변속·메뉴 버튼(한 번)
# 반복 소리는 주파수 영역에서 원형으로 만들어 처음과 끝이 저절로 이어짐 → make.py와 같이 앞뒤 0.25초 덧붙임
import numpy as np, wave, subprocess
SR = 44100
rng = np.random.default_rng(31)
def save(name, x):
    x = np.clip(x, -1, 1); w = wave.open(f'/tmp/aud/out/{name}.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((x * 32767).astype(np.int16).tobytes()); w.close()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'/tmp/aud/out/{name}.wav', '-ac', '1', '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', '128k',
                    '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '1', f'/home/claude/steerfone/audio/sfx/{name}.mp3'], check=True)
def pad(y, p=0.25): k = int(p * SR); return np.concatenate([y[-k:], y, y[:k]])
def rms_to(x, db): return x * (10 ** (db / 20) / (np.sqrt(np.mean(x ** 2)) + 1e-12))
def peak_to(x, db): return x * (10 ** (db / 20) / (np.max(np.abs(x)) + 1e-12))
def shaped(n, gain_of_f):  # 원형 잡음을 주파수 모양대로 (끝과 처음이 이어짐)
    X = np.fft.rfft(rng.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR)
    return np.fft.irfft(X * gain_of_f(f), n)
def circ_smooth(x, k):  # 원형으로 부드럽게 (반복 이음매 없음)
    K = np.zeros(len(x)); K[:k] = 1 / k; return np.real(np.fft.ifft(np.fft.fft(x) * np.fft.fft(np.roll(K, -k // 2))))
bp = lambda f0, q: (lambda f: 1 / (1 + ((f - f0) / (f0 / q)) ** 2))

# 긁힘: 금속이 벽에 갈리는 소리 — 2~6kHz 잡음 + 끽끽 공명 몇 개, 알갱이처럼 출렁이는 크기
n = int(1.2 * SR)
base = shaped(n, lambda f: np.where(f > 300, 1, 0) * (1 / (1 + (f / 6500) ** 4)) * np.minimum(1, f / 1800))
res = sum(shaped(n, bp(f0, 25)) * a for f0, a in [(1750, 1.2), (2930, 1.0), (4420, 0.7), (6100, 0.4)])
grain = np.abs(circ_smooth(rng.standard_normal(n), int(0.012 * SR))); grain = 0.35 + grain / grain.max()
slow = 0.75 + 0.25 * np.sin(2 * np.pi * np.arange(n) / n * 3 + 1.0)
x = (base * 0.6 + res * 0.9) * grain * slow
save('scrape-loop', rms_to(pad(x), -18))

# 길 밖 덜컹: 낮은 웅웅 울림 + 흙·자갈 튀는 딱딱 소리 (반복 1.6초)
n = int(1.6 * SR); t = np.arange(n) / SR
rum = shaped(n, lambda f: np.where(f > 25, 1, 0) / (1 + (f / 140) ** 4))
bumps = np.abs(circ_smooth(rng.standard_normal(n), int(0.05 * SR))); bumps = 0.4 + bumps / bumps.max()
grav = np.zeros(n)
for _ in range(90):  # 자갈 하나 = 짧게 사라지는 딱 소리
    at = rng.integers(0, n); L = int(rng.uniform(0.004, 0.02) * SR); env = np.exp(-np.arange(L) / (L / 4))
    burst = rng.standard_normal(L) * env * rng.uniform(0.2, 1.0)
    idx = (at + np.arange(L)) % n; grav[idx] += burst
G = np.fft.rfft(grav); f = np.fft.rfftfreq(n, 1 / SR); grav = np.fft.irfft(G * (f > 700) / (1 + (f / 4500) ** 2), n)
x = rum * bumps * 1.0 + grav * 0.35 * (np.std(rum) / (np.std(grav) + 1e-9))
save('offroad-loop', rms_to(pad(x), -18))

# 변속: 기어 들어가는 묵직한 "턱" + 짧은 딸깍
n = int(0.22 * SR); t = np.arange(n) / SR
thump = np.sin(2 * np.pi * (95 * t - 40 * t ** 2)) * np.exp(-t / 0.035)
click = rng.standard_normal(n) * np.exp(-t / 0.004); C = np.fft.rfft(click); f = np.fft.rfftfreq(n, 1 / SR)
click = np.fft.irfft(C * np.exp(-((f - 3200) / 1500) ** 2), n)
x = thump * 1.0 + click * 0.5 * (np.std(thump) / (np.std(click) + 1e-9)); x[:int(0.001 * SR)] *= np.linspace(0, 1, int(0.001 * SR))
save('shift', peak_to(x, -3))

# 메뉴 버튼: 짧고 깨끗한 "톡" (살짝 내려가는 음)
n = int(0.09 * SR); t = np.arange(n) / SR
x = np.sin(2 * np.pi * (1500 * t - 2500 * t ** 2)) * np.exp(-t / 0.018) + 0.4 * np.sin(2 * np.pi * 3000 * t) * np.exp(-t / 0.006)
x[:int(0.0015 * SR)] *= np.linspace(0, 1, int(0.0015 * SR))
save('ui-click', peak_to(x, -6))
print('ok')
