# 직접 만든 효과음 2 (v0.038, 사용자 요청 "소리 너가 잘 좀 해서 넣어보고" · v0.039 사이드브레이크 "이펙트 맛도리로"):
#   부품 떨어짐 (무거운 판·바퀴 = part-metal, 범퍼·윙·미러 같은 가벼운 것 = part-light), 유리 깨짐 (glass-break), 앞유리 금 (glass-crack),
#   리타이어 엔진 꺼짐 (engine-die: 점점 느려지며 툭툭 끊기는 폭발 + 마지막 콜록 + 김 빠지는 쉬익)
# 실행: python3 tools/audio-synth2.py  → audio/sfx/*.mp3 (모노 44.1kHz 128k)
import numpy as np, wave, subprocess, os
from scipy.signal import butter, sosfilt

SR = 44100
rng = np.random.default_rng(38)
OUT = '/tmp/aud2'
os.makedirs(OUT, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))


def save(name, x):
    x = np.clip(x, -1, 1)
    w = wave.open(f'{OUT}/{name}.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((x * 32767).astype(np.int16).tobytes()); w.close()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{OUT}/{name}.wav', '-ac', '1', '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', '128k',
                    '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '1', f'{HERE}/../audio/sfx/{name}.mp3'], check=True)


def peak_to(x, db): return x * (10 ** (db / 20) / (np.max(np.abs(x)) + 1e-12))
def hp(x, f, o=2): return sosfilt(butter(o, f, 'highpass', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'lowpass', fs=SR, output='sos'), x)
def bpf(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'bandpass', fs=SR, output='sos'), x)
def fade_in(x, ms=1.0):
    k = max(1, int(ms / 1000 * SR)); x[:k] *= np.linspace(0, 1, k); return x
def tail_out(x, ms=30):
    k = int(ms / 1000 * SR); x[-k:] *= np.linspace(1, 0, k); return x


def modes(n, freqs, decays, amps, detune=0.0):
    """때리면 울리는 판: 사인 여러 개가 각자 빠르기로 사라짐"""
    t = np.arange(n) / SR
    y = np.zeros(n)
    for f, d, a in zip(freqs, decays, amps):
        f = f * (1 + rng.uniform(-detune, detune))
        y += a * np.sin(2 * np.pi * f * t + rng.uniform(0, 2 * np.pi)) * np.exp(-t / d)
    return y


def burst(n, decay, lo=None, hi=None):
    t = np.arange(n) / SR
    y = rng.standard_normal(n) * np.exp(-t / decay)
    if lo and hi: y = bpf(y, lo, hi)
    elif lo: y = hp(y, lo)
    elif hi: y = lp(y, hi)
    return y


def add(dst, src, at):
    i = int(at * SR)
    if i >= len(dst): return
    m = min(len(src), len(dst) - i)
    dst[i:i + m] += src[:m]


# ---------- 유리 깨짐: 쨍 하는 처음 + 쏟아지는 유리 조각 (처음 0.15초에 몰리고 1.2초까지 드문드문 떨어짐) ----------
def glass_break():
    n = int(1.5 * SR)
    x = np.zeros(n)
    add(x, fade_in(burst(int(0.03 * SR), 0.006, lo=1800)) * 1.0, 0.0)  # 쨍
    add(x, fade_in(modes(int(0.08 * SR), [140, 230], [0.025, 0.018], [0.5, 0.3])), 0.0)  # 맞는 순간 묵직한 툭
    for k in range(420):
        at = rng.exponential(0.12) if k < 300 else rng.uniform(0.1, 1.25)
        if at > 1.3: continue
        L = int(rng.uniform(0.015, 0.09) * SR)
        g = modes(L, rng.uniform(2600, 11000, 3), rng.uniform(0.004, 0.03, 3), rng.uniform(0.3, 1.0, 3))
        g += burst(L, 0.0015, lo=3000) * 0.6
        amp = rng.uniform(0.15, 1.0) * (1.0 if at < 0.2 else 0.55 * np.exp(-(at - 0.2) / 0.5))
        add(x, fade_in(g, 0.3) * amp * 0.35, at)
    x = hp(x, 120)
    return tail_out(peak_to(x, -1.0), 60)


# ---------- 앞유리 금: 딱 + 짧게 갈라지는 소리 ----------
def glass_crack():
    n = int(0.45 * SR)
    x = np.zeros(n)
    for at, a in [(0.0, 1.0), (0.012, 0.7), (0.031, 0.5), (0.06, 0.3)]:
        add(x, fade_in(burst(int(0.02 * SR), 0.0025, lo=1500)) * a, at)
    for k in range(40):  # 갈라지며 지지직
        at = rng.uniform(0.005, 0.22)
        L = int(0.03 * SR)
        add(x, fade_in(modes(L, rng.uniform(1400, 5200, 2), rng.uniform(0.003, 0.012, 2), [1, 0.6]), 0.2) * rng.uniform(0.1, 0.45) * np.exp(-at / 0.09), at)
    return tail_out(peak_to(hp(x, 300), -1.0), 40)


# ---------- 부품 떨어짐: 처음 쾅 → 통통 튀다가 → 끌리며 멈춤 ----------
def part(heavy):
    n = int((1.8 if heavy else 1.2) * SR)
    x = np.zeros(n)
    if heavy:  # 탄소·금속 판, 바퀴: 낮고 오래 울림
        F = np.array([170, 395, 640, 1080, 1650, 2400, 3300]); D = np.array([0.18, 0.15, 0.12, 0.09, 0.06, 0.045, 0.03]); A = np.array([1.0, 0.8, 0.7, 0.55, 0.4, 0.3, 0.2])
        hits = [(0.0, 1.0), (0.34, 0.55), (0.58, 0.33), (0.75, 0.2), (0.86, 0.12), (0.93, 0.07)]
        slide = (0.95, 0.75, 700, 2600)
    else:  # 범퍼·윙·미러: 가볍고 딸깍
        F = np.array([520, 980, 1600, 2500, 3700, 5200]); D = np.array([0.06, 0.045, 0.035, 0.025, 0.018, 0.012]); A = np.array([0.9, 1.0, 0.7, 0.5, 0.35, 0.2])
        hits = [(0.0, 1.0), (0.22, 0.6), (0.37, 0.4), (0.47, 0.28), (0.54, 0.18), (0.59, 0.12), (0.63, 0.08)]
        slide = (0.62, 0.45, 1200, 5000)
    for k, (at, a) in enumerate(hits):
        L = int(0.5 * SR)
        y = modes(L, F * (1 + 0.04 * k), D * (1 - 0.08 * k), A * rng.uniform(0.7, 1.0, len(A)), detune=0.03)
        y += burst(L, 0.004 if not heavy else 0.007, hi=6000 if heavy else 9000) * (1.4 if k == 0 else 0.6)
        if heavy: y += modes(L, [70, 105], [0.05, 0.04], [1.2, 0.7]) * (1 if k == 0 else 0.5)  # 바닥에 쿵
        add(x, fade_in(y, 0.4) * a, at + rng.uniform(-0.01, 0.01))
    # 끌림: 알갱이 같은 마찰 잡음이 점점 줄어듦
    at, dur, lo, hi = slide
    L = int(dur * SR); t = np.arange(L) / SR
    grain = np.abs(lp(rng.standard_normal(L), 60)); grain = 0.3 + grain / (grain.max() + 1e-9)
    s = bpf(rng.standard_normal(L), lo, hi) * grain * np.exp(-t / (dur / 3)) * np.minimum(1, t / 0.03)
    add(x, s * 0.25 * np.max(np.abs(x)) / (np.max(np.abs(s)) + 1e-9), at)
    return tail_out(peak_to(hp(x, 40), -1.0), 80)


# ---------- 엔진 꺼짐: 폭발 간격이 점점 벌어지고(초당 45 → 6번) 가끔 건너뜀, 마지막 콜록 두 번, 쇠 '틱' + 김 빠지는 쉬익 ----------
def engine_die():
    n = int(2.6 * SR)
    x = np.zeros(n)
    t0, k = 0.0, 0
    while t0 < 1.75:
        rate = 45 * np.exp(-t0 / 0.62) + 5
        miss = t0 > 0.35 and rng.random() < 0.18 + 0.25 * t0
        if not miss:
            L = int(0.09 * SR)
            a = 0.5 + 0.5 * rng.random()
            pop = burst(L, 0.012 + 0.01 * t0, hi=420 + 200 * rng.random()) * 1.6
            pop += modes(L, [62 + 25 * rng.random(), 128], [0.03, 0.02], [1.0, 0.4])
            if rng.random() < 0.06 + 0.1 * t0:  # 뒤에서 '팡' (불완전 연소)
                pop += burst(L, 0.006, lo=500, hi=3500) * 1.2
            add(x, fade_in(pop, 0.5) * a * (1 - 0.35 * t0 / 1.75), t0)
        t0 += 1 / rate * rng.uniform(0.85, 1.15)
        k += 1
    # 돌던 소리(낮은 웅웅)가 같이 내려가며 사라짐
    L = int(1.9 * SR); t = np.arange(L) / SR
    f = 95 * np.exp(-t / 0.7) + 18
    hum = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.4 * np.sin(4 * np.pi * np.cumsum(f) / SR)
    add(x, lp(hum, 300) * np.exp(-t / 0.55) * 0.35, 0.0)
    # 마지막 콜록 두 번
    for at, a in [(1.95, 0.9), (2.12, 0.6)]:
        L = int(0.14 * SR)
        add(x, fade_in(burst(L, 0.03, hi=350) * 1.5 + modes(L, [55, 90], [0.06, 0.04], [1, 0.5])) * a, at)
    # 쇠 틱 (식으며) + 김 쉬익
    add(x, fade_in(modes(int(0.2 * SR), [2900, 4700], [0.02, 0.012], [1, 0.6])) * 0.12, 2.28)
    L = int(0.5 * SR); t = np.arange(L) / SR
    add(x, hp(rng.standard_normal(L), 2500) * np.minimum(1, t / 0.05) * np.exp(-t / 0.18) * 0.045, 2.05)
    return tail_out(peak_to(hp(x, 30), -1.0), 100)


# ---------- 사이드브레이크 (v0.039): 드르륵 톱니 걸리는 딸깍 여섯 번 + 마지막 철컥 ----------
def handbrake():
    n = int(0.42 * SR)
    x = np.zeros(n)
    at = 0.0
    for k in range(6):
        L = int(0.05 * SR)
        c = burst(L, 0.0012, lo=1800) * 0.9 + modes(L, rng.uniform(2300, 4200, 2), [0.008, 0.005], [0.6, 0.35])
        add(x, fade_in(c, 0.2) * (0.55 + 0.08 * k), at)
        at += 0.024 + 0.006 * k
    L = int(0.2 * SR)  # 철컥 (걸림)
    add(x, fade_in(modes(L, [180, 420, 1250, 2600], [0.05, 0.035, 0.02, 0.012], [0.9, 0.6, 0.45, 0.3]) + burst(L, 0.004, hi=5000) * 0.8) * 1.0, at + 0.01)
    return tail_out(peak_to(hp(x, 60), -1.0), 40)


save('glass-break', glass_break())
save('glass-crack', glass_crack())
save('part-metal', part(True))
save('part-light', part(False))
save('engine-die', engine_die())
save('handbrake', handbrake())  # (맨 뒤: 앞 소리들의 난수가 v0.038과 같게)
print('ok')
