# 필살기 소리 (직접 만든 소리): python3 tools/audio-ult.py [이름…]  → audio/sfx/*.mp3
#   ult-full 게이지가 다 참 · fire-on 불이 확 붙음 · fire-loop 타는 소리 (반복 2초 + 앞뒤 0.25초)
import sys, os
import numpy as np
sys.argv, want = sys.argv[:1], sys.argv[1:]
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import importlib.util
src = open(f'{HERE}/audio-synth2.py').read().split('# ---------- 유리 깨짐')[0]  # (저장·거르기 도우미만 빌려 씀)
exec(compile(src, 'synth2', 'exec'))
rng = np.random.default_rng(77)
N = lambda s: int(s * SR)
T = lambda n: np.arange(n) / SR
def env(n, pts):  # [(초, 값)…]
    return np.interp(T(n), [p[0] for p in pts], [p[1] for p in pts])
def noise(n): return rng.standard_normal(n)
def pink(n):  # 낮은 데가 많은 잡음
    f = np.fft.rfft(rng.standard_normal(n)); k = np.arange(len(f)); k[0] = 1; return np.fft.irfft(f / np.sqrt(k), n) * 12
def room(x, s=0.7, wet=0.25, lo=300, hi=7000):  # 짧은 울림
    n = N(s); h = rng.standard_normal(n) * np.exp(-T(n) / (s / 5)); h = bpf(h, lo, hi); h /= np.sqrt(np.sum(h ** 2)); y = np.convolve(x, h)[:len(x)]; return x + wet * y
def loop(x, body):  # 앞뒤 PAD를 이어 붙인 반복 소리 (x 길이 = body + 겹칠 만큼)
    b, ov, pad = N(body), len(x) - N(body), N(0.25); w = np.linspace(0, 1, ov); y = x[:b].copy(); y[:ov] = x[:ov] * np.sqrt(w) + x[b:b + ov] * np.sqrt(1 - w); return np.concatenate([y[-pad:], y, y[:pad]])
def crackle(n, rate, amp=1.0):  # 타닥타닥
    y = np.zeros(n)
    for _ in range(rng.poisson(rate * n / SR)):
        L = N(rng.uniform(0.002, 0.012)); c = noise(L) * np.exp(-T(L) / rng.uniform(0.0008, 0.0035)); add(y, bpf(np.concatenate([c, np.zeros(200)]), rng.uniform(900, 2500), rng.uniform(4000, 11000)) * rng.uniform(0.15, 1) ** 2 * amp, rng.uniform(0, (n - L - 200) / SR))
    return y

def ult_full():  # 묵직하게 '쿵' 내려앉고 위로 맑게 뻗는 쇠 울림
    n = N(1.25); t = T(n); x = np.zeros(n)
    f = 118 * np.exp(-t * 9) + 46; x += np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.16) * 0.95
    sw = bpf(noise(n), 900, 5200) * env(n, [(0, 0), (0.10, 1), (0.16, 0.12), (0.5, 0)]) * 0.22; x += sw
    for k, (fr, d, a) in enumerate([(587.33, .55, .30), (880.0, .62, .34), (1174.66, .48, .22), (1761.2, .34, .12), (2637, .2, .06), (3520, .15, .05)]):
        at = N(0.075); m = n - at; tt = T(m); x[at:] += a * np.sin(2 * np.pi * fr * tt + 0.6 * np.sin(2 * np.pi * fr * 2.01 * tt) * np.exp(-tt / 0.05)) * np.exp(-tt / d) * np.minimum(1, tt / 0.004)
    return tail_out(peak_to(room(x, 0.9, 0.22), -1.5), 120)

def fire_on():  # 훅 하고 불이 번지는 소리
    n = N(1.7); t = T(n)
    body = lp(pink(n), 900) * env(n, [(0, 0), (0.05, 0.5), (0.16, 1), (0.42, 0.62), (0.9, 0.25), (1.7, 0)])
    hiss = bpf(noise(n), 1500, 9000) * env(n, [(0, 0), (0.08, 0.55), (0.18, 0.9), (0.4, 0.3), (1.2, 0.05), (1.7, 0)]) * 0.35
    th = np.sin(2 * np.pi * np.cumsum(92 * np.exp(-t * 7) + 38) / SR) * np.exp(-t / 0.22) * 1.6 * np.minimum(1, t / 0.012)
    flut = 1 + 0.35 * lp(noise(n), 24, 2) / 0.03 * 0.03 * 6
    x = body * 1.4 * np.clip(flut, 0.4, 1.7) + hiss + th + crackle(n, 26, 0.5) * env(n, [(0, 0), (0.25, 1), (1.7, 0.2)])
    return tail_out(peak_to(np.tanh(x * 0.9), -1.0), 200)

def fire_loop():  # 달리며 타는 불: 낮게 우르릉 + 펄럭임 + 타닥
    n = N(2.35); lowr = lp(pink(n), 520); mid = bpf(noise(n), 500, 2600)
    a = lp(noise(n), 9, 2); a = 1 + 0.55 * a / np.std(a) * 0.55; b = lp(noise(n), 17, 2); b = 1 + 0.6 * b / np.std(b) * 0.6
    x = lowr * np.clip(a, 0.25, 2.2) * 1.5 + mid * np.clip(b, 0.1, 2.4) * 0.16 + crackle(n, 20, 0.55)
    return peak_to(np.tanh(loop(x, 2.0) * 0.8), -3.0)

ALL = {'ult-full': ult_full, 'fire-on': fire_on, 'fire-loop': fire_loop}
for name in want or ALL:
    x = ALL[name](); save(name, x); print(name, round(len(x) / SR, 2), 's', round(20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9), 1), 'dB')
