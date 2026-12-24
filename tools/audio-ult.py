# 필살기 소리 (직접 만든 소리): python3 tools/audio-ult.py [이름…]  → audio/sfx/*.mp3
#   ult-full 게이지가 다 참 · fire-on 불이 확 붙음 · fire-loop 타는 소리 (반복 2초 + 앞뒤 0.25초)
#   throw-grab 로봇이 땅을 찍고 쇠를 움켜쥠 · throw-swing 들어 올려 넘김 (0.8초에 놓음) · throw-land 던져진 차가 떨어짐
#   herd-loop 말 떼가 달리는 땅울림 (반복 2.2초)
#   ice-on 땅이 쩍 갈라지며 얼어붙음 · ice-loop 얼음 위를 도는 찬 바람과 잔금 가는 소리 (반복 2.4초)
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

def metal(n, fr, d, amps=None):  # 찌그러지는 쇠판 울림 (어긋난 음 여러 개)
    t = T(n); y = np.zeros(n)
    for k, f in enumerate(fr): y += (amps[k] if amps else 1) * np.sin(2 * np.pi * f * t * (1 - 0.02 * np.minimum(1, t / 0.2)) + rng.uniform(0, 6)) * np.exp(-t / (d * rng.uniform(0.6, 1.3)))
    return y
def crunch(n, t0, dur, rate, lo, hi):  # 우지끈: 잘게 부서지는 소리가 몰려 나옴
    y = np.zeros(n)
    for _ in range(rate):
        at = N(t0 + dur * rng.beta(1.2, 2.6)); L = N(rng.uniform(0.004, 0.03)); c = noise(L) * np.exp(-T(L) / rng.uniform(0.002, 0.009)); f = rng.uniform(lo, hi); add(y, np.concatenate([np.zeros(at), bpf(np.concatenate([c, np.zeros(400)]), f * 0.6, f * 1.6) * rng.uniform(0.3, 1)])[:n], 0)
    return y
def throw_grab():  # 쿵 하고 내려앉으며 쇠를 움켜쥠
    n = N(0.95); t = T(n)
    thud = np.sin(2 * np.pi * np.cumsum(74 * np.exp(-t * 11) + 33) / SR) * np.exp(-t / 0.17) * 1.5 + lp(noise(n), 240) * np.exp(-t / 0.09) * 5
    grit = bpf(noise(n), 700, 5200) * env(n, [(0, 1), (0.05, 0.5), (0.25, 0.22), (0.95, 0)]) * 0.32
    m = metal(n, [213, 347, 512, 689, 934, 1370, 1912], 0.16, [.5, .5, .42, .3, .25, .16, .1]) * env(n, [(0, 0), (0.045, 0), (0.06, 1), (0.95, 0.8)])
    x = thud + grit + m * 0.55 + crunch(n, 0.05, 0.42, 46, 500, 4200) * 0.9
    return tail_out(peak_to(np.tanh(room(x, 0.7, 0.18) * 0.9), -1.0), 120)
def throw_swing():  # 힘을 쓰는 모터가 올라가다가 0.8초에 크게 휙
    n = N(1.55); t = T(n); f = env(n, [(0, 62), (0.18, 70), (0.8, 205), (1.0, 120), (1.55, 60)]); ph = 2 * np.pi * np.cumsum(f) / SR
    servo = (np.sin(ph) + 0.55 * np.sin(2 * ph + 0.7) + 0.4 * np.sin(3.01 * ph) + 0.22 * np.sin(7.02 * ph) + 0.12 * np.sin(11.03 * ph)) * env(n, [(0, 0), (0.12, 0.35), (0.5, 0.6), (0.78, 0.85), (0.86, 0.15), (1.2, 0)]) * 0.3
    w = env(n, [(0, 0), (0.3, 0.04), (0.6, 0.35), (0.8, 1), (0.92, 0.55), (1.2, 0.14), (1.55, 0)]); y = np.zeros(n); src = noise(n)
    for k, (lo, hi) in enumerate([(120, 420), (380, 1100), (1000, 3200)]): y += bpf(src, lo, hi) * w ** (1 + 0.45 * k) * [1.5, 1.0, 0.42][k]
    hit = np.zeros(n); a = N(0.8); m = n - a; tt = T(m); hit[a:] = np.sin(2 * np.pi * np.cumsum(120 * np.exp(-tt * 14) + 42) / SR) * np.exp(-tt / 0.1) * 0.9
    return tail_out(peak_to(np.tanh((servo + y * 0.8 + hit) * 1.0), -1.2), 200)
def throw_land():  # 뒤집혀 돌던 차가 네 바퀴로 쿵: 서스펜션이 바닥을 치고 쇠가 끌림
    n = N(1.35); t = T(n); x = np.zeros(n)
    for at, g in [(0, 1.0), (0.19, 0.42), (0.34, 0.2)]:
        a = N(at); m = n - a; tt = T(m); x[a:] += g * (np.sin(2 * np.pi * np.cumsum(88 * np.exp(-tt * 13) + 36) / SR) * np.exp(-tt / 0.13) * 1.6 + lp(noise(m), 320) * np.exp(-tt / 0.07) * 5 + metal(m, [168, 291, 463, 742, 1180, 1730], 0.13, [.6, .5, .4, .28, .16, .1]) * 0.6)
    x += crunch(n, 0.0, 0.5, 40, 700, 5200) * 0.8 + bpf(noise(n), 1400, 6200) * env(n, [(0, 0.2), (0.12, 0.7), (0.5, 0.32), (1.35, 0)]) * 0.28
    return tail_out(peak_to(np.tanh(room(x, 0.8, 0.2) * 0.9), -1.0), 200)

def herd_loop():  # 열여섯 마리의 네 박자 질주가 겹친 땅울림
    body = 2.2; n = N(body + 0.35); x = np.zeros(n + N(0.3)); hz = 6 / body  # (한 바퀴에 여섯 걸음 — 반복해도 박자가 이어짐)
    for h in range(16):
        ph = rng.uniform(0, 1); near = rng.uniform(0.25, 1) ** 1.6; lo = rng.uniform(62, 96); rate = hz * (1 if h % 3 else 7 / 6 if h % 2 else 5 / 6)
        for b in range(int((body + 0.35) * rate) + 2):
            for off, g in [(0.0, 0.8), (0.12, 1.0), (0.36, 0.95), (0.5, 0.7)]:
                at = (b + ph + off + rng.normal(0, 0.008)) / rate
                if at < 0 or N(at) >= n: continue
                m = N(0.2); t = T(m); th = np.sin(2 * np.pi * np.cumsum(lo * (1 + 0.9 * np.exp(-t * 60))) / SR) * np.exp(-t / 0.045) * 1.1
                dirt = bpf(noise(m), 260, 1500) * np.exp(-t / 0.022) * 0.55 + bpf(noise(m), 1400, 4200) * np.exp(-t / 0.01) * 0.22 * near
                add(x, (th + dirt) * g * near * rng.uniform(0.75, 1.1), at)
    x = x[:n]; rum = lp(pink(n), 95) * 0.5; a = lp(noise(n), 7, 2); rum *= np.clip(1 + 0.5 * a / np.std(a), 0.3, 2)
    return peak_to(np.tanh(loop(x * 0.42 + rum, body) * 0.95), -2.0)

def pew(n, at, f0, f1, tau, amp, d):  # 호수 얼음이 갈라질 때의 '피융': 높은 소리가 먼저 오고 뚝 떨어짐
    y = np.zeros(n); a = N(at); m = min(n - a, N(d * 6)); t = T(m); f = f1 + (f0 - f1) * np.exp(-t / tau); ph = 2 * np.pi * np.cumsum(f) / SR
    y[a:a + m] = amp * (np.sin(ph) + 0.35 * np.sin(2.01 * ph) + 0.12 * np.sin(3.03 * ph)) * np.exp(-t / d) * np.minimum(1, t / 0.0015); return y
def glass(n, rate, lo, hi, e):  # 잔 얼음 알갱이: 맑고 짧은 울림이 촘촘히
    y = np.zeros(n)
    for _ in range(rate):
        at = float(np.interp(rng.uniform(0, 1), e[0], e[1])); m = N(rng.uniform(0.012, 0.07)); t = T(m); f = np.exp(rng.uniform(np.log(lo), np.log(hi)))
        add(y, (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.483 * t) + 0.6 * rng.standard_normal(m) * np.exp(-t / 0.0012)) * np.exp(-t / rng.uniform(0.004, 0.016)) * rng.uniform(0.12, 1) ** 1.7, at)
    return y[:n]
def ice_on():  # 쿵 하고 땅이 얼며 금이 사방으로 뻗음
    n = N(2.3); t = T(n)
    thud = np.sin(2 * np.pi * np.cumsum(82 * np.exp(-t * 10) + 34) / SR) * np.exp(-t / 0.2) * 1.5 + lp(noise(n), 260) * np.exp(-t / 0.08) * 4
    x = thud + crunch(n, 0.0, 0.75, 60, 900, 6500) * 0.75
    for at, f0, f1, tau, amp, d in [(0.0, 7200, 300, 0.028, 0.85, 0.09), (0.07, 5200, 210, 0.04, 0.6, 0.12), (0.21, 6400, 360, 0.03, 0.42, 0.1), (0.4, 4300, 180, 0.05, 0.4, 0.15), (0.78, 5600, 260, 0.045, 0.2, 0.16)]: x += pew(n, at, f0, f1, tau, amp, d)
    x += glass(n, 260, 2200, 9500, ([0, 0.35, 0.75, 1], [0.03, 0.35, 0.9, 2.1])) * 0.3
    w = bpf(noise(n), 900, 5200) * env(n, [(0, 0), (0.06, 0.55), (0.3, 0.8), (0.9, 0.3), (2.3, 0)]) * 0.3; x += w
    return tail_out(peak_to(np.tanh(room(x, 1.5, 0.34, 400, 9000) * 0.9), -1.0), 300)
def ice_loop():  # 찬 바람 + 잔금
    n = N(2.75); y = np.zeros(n); a = lp(noise(n), 2.2, 2); a = np.clip(1 + 0.6 * a / np.std(a), 0.25, 2.2); b = lp(noise(n), 3.4, 2); b = np.clip(1 + 0.6 * b / np.std(b), 0.2, 2.2)
    y += bpf(noise(n), 420, 1100) * a * 0.55 + bpf(noise(n), 1300, 3600) * b * 0.24 + bpf(noise(n), 5200, 11000) * a * 0.07
    y += glass(n, 46, 2600, 9000, ([0, 1], [0, 2.7])) * 0.34
    for _ in range(3): y += pew(n, rng.uniform(0.1, 2.3), rng.uniform(3200, 5200), rng.uniform(200, 380), 0.04, 0.2, 0.08)
    return peak_to(np.tanh(loop(room(y, 0.9, 0.2, 500, 9000), 2.4) * 0.8), -4.0)

ALL = {'ice-on': ice_on, 'ice-loop': ice_loop, 'ult-full': ult_full, 'fire-on': fire_on, 'fire-loop': fire_loop, 'throw-grab': throw_grab, 'throw-swing': throw_swing, 'throw-land': throw_land, 'herd-loop': herd_loop}
for name in want or ALL:
    x = ALL[name](); save(name, x); print(name, round(len(x) / SR, 2), 's', round(20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9), 1), 'dB')
