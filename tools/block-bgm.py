#!/usr/bin/env python3
"""네모 세상 배경 음악: 옛날 게임기 소리(사각파 셋 · 삼각파 · 잡음)로 직접 지은 반복 곡 → audio/bgm/block.mp3
가락·화음·북 모두 이 파일에 적은 것 (가져온 곡 없음). 116 BPM · 다장조 · 32마디(66.2초). 끝과 처음이 이어지게 모든 소리를 둥글게 감아 섞음 (tools/city-bgm.py와 같은 법).
쓰는 법: python3 tools/block-bgm.py"""
import json, os, subprocess
import numpy as np

SR = 44100; OS = 4  # 네 배로 만들어 줄임 (사각파가 지글거리지 않게)
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
BPM, BARS = 116, 32
S16 = 60 / BPM / 4
N = int(round(BARS * 16 * S16 * SR))
rng = np.random.default_rng(12)
hz = lambda m: 440 * 2 ** ((np.asarray(m, float) - 69) / 12)
at = lambda bar, st=0.0: int(round((bar * 16 + st) * S16 * SR))

# ---------- 소리 ----------
def down(x): return x[:len(x) // OS * OS].reshape(-1, OS).mean(1)
def phase(f, n, ph=0.0): f = np.broadcast_to(f, n) if np.ndim(f) else np.full(n, float(f)); return (ph + np.cumsum(np.repeat(f, OS)) / (SR * OS)) % 1
def pulse(f, n, duty=0.25, ph=0.0): p = phase(f, n, ph); d = np.repeat(duty, OS) if np.ndim(duty) else duty; return down(np.where(p < d, 1.0, -1.0)) - (2 * np.mean(duty) - 1)
def tri(f, n): p = phase(f, n); return down(np.round((4 * np.abs(p - 0.5) - 1) * 7.5) / 7.5)
def noise(rate, n): src = rng.choice([-1.0, 1.0], 32768); return src[(np.cumsum(np.broadcast_to(rate, n)) / SR).astype(int) % 32768]
def quant(e, lv=15, fps=60): k = max(1, int(SR / fps)); e = np.repeat(e[::k], k)[:len(e)]; return np.round(e * lv) / lv  # 크기를 1초에 60번, 열다섯 칸으로만 (옛날 게임기처럼)
def env(n, hold, a=0.004, d=0.18, s=0.62, r=0.06):
    t = np.arange(n) / SR; e = np.minimum(t / a, 1) * (s + (1 - s) * np.exp(-np.maximum(t - a, 0) / d)); return quant(e * np.clip(1 - (t - hold) / r, 0, 1))
def put(bus, x, i, gl=1.0, gr=1.0):  # 둥글게 감아 더함
    i %= N; n = len(x)
    while n > 0: k = min(n, N - i); bus[i:i + k, 0] += x[:k] * gl; bus[i:i + k, 1] += x[:k] * gr; x = x[k:]; n -= k; i = 0

# ---------- 화음 [밑음, 화음 음들] ----------
CH = {'F': (41, [65, 69, 72, 76]), 'G': (43, [67, 71, 74, 77]), 'Em': (40, [64, 67, 71, 74]), 'Am': (45, [69, 72, 76, 79]), 'Dm': (38, [62, 65, 69, 72]), 'C': (36, [64, 67, 72, 74]), 'C7': (36, [64, 67, 70, 72]), 'E7': (40, [64, 68, 71, 74]), 'G7': (43, [65, 67, 71, 74])}
PROG = ['F', 'G', 'Em', 'Am', 'Dm', 'G7', 'C', 'C7'] + ['F', 'G', 'Em', 'Am', 'Dm', 'G7', 'C', 'E7'] + ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'G7'] + ['Dm', 'Em', 'F', 'G', 'Dm', 'Em', 'F', 'G7']
SEC = lambda b: 'AABC'[b // 8] if b // 8 != 1 else 'D'  # A 첫 가락 · D 화음 넣은 첫 가락 · B 달리는 대목 · C 숨 고르기

# ---------- 가락 (음, 길이 16분) ----------
MEL = [
    [(72, 3), (74, 3), (76, 2), (79, 4), (76, 4)], [(74, 3), (76, 3), (74, 2), (71, 6), (0, 2)], [(71, 3), (72, 3), (74, 2), (76, 4), (74, 2), (72, 2)], [(72, 3), (71, 3), (72, 2), (69, 6), (0, 2)],
    [(69, 3), (71, 3), (72, 2), (77, 4), (76, 4)], [(74, 3), (72, 3), (74, 2), (79, 6), (77, 2)], [(76, 6), (74, 2), (72, 4), (67, 4)], [(72, 3), (74, 3), (76, 2), (82, 4), (79, 4)],
    [(72, 3), (74, 3), (76, 2), (79, 4), (81, 4)], [(79, 3), (76, 3), (74, 2), (71, 6), (0, 2)], [(71, 3), (72, 3), (74, 2), (76, 4), (79, 4)], [(76, 3), (74, 3), (72, 2), (69, 6), (0, 2)],
    [(77, 3), (76, 3), (74, 2), (81, 4), (77, 4)], [(76, 3), (77, 3), (79, 2), (83, 4), (79, 4)], [(84, 10), (0, 2), (79, 2), (76, 2)], [(74, 4), (76, 4), (80, 4), (83, 4)],
    [(81, 4), (76, 2), (81, 2), (79, 2), (76, 4), (74, 2)], [(72, 2), (74, 2), (77, 4), (76, 2), (74, 2), (72, 4)], [(79, 4), (76, 2), (79, 2), (77, 2), (76, 4), (72, 2)], [(74, 6), (76, 2), (74, 2), (71, 2), (67, 4)],
    [(81, 4), (76, 2), (81, 2), (83, 2), (84, 4), (81, 2)], [(81, 2), (79, 2), (77, 4), (76, 2), (77, 2), (81, 4)], [(79, 6), (77, 2), (76, 2), (74, 2), (71, 4)], [(74, 4), (76, 4), (77, 4), (79, 4)],
    [(77, 8), (76, 4), (74, 4)], [(79, 8), (76, 8)], [(81, 6), (79, 2), (77, 4), (76, 4)], [(74, 12), (0, 4)],
    [(77, 4), (79, 4), (81, 4), (84, 4)], [(83, 6), (79, 2), (76, 8)], [(81, 4), (79, 4), (77, 4), (81, 4)], [(79, 8), (67, 1), (69, 1), (71, 1), (72, 1), (74, 1), (76, 1), (77, 1), (79, 1)],
]
assert all(sum(l for _, l in b) == 16 for b in MEL), [i for i, b in enumerate(MEL) if sum(l for _, l in b) != 16]
SCALE = [0, 2, 4, 5, 7, 9, 11]
def below(m, k, ch):  # 다장조에서 k칸 아래 음 (E7에서는 솔샵)
    o, p = divmod(m, 12); near = min(range(7), key=lambda i: abs(SCALE[i] - p)); i = o * 7 + near - k; r = (i // 7) * 12 + SCALE[i % 7]; return r + 1 if ch == 'E7' and r % 12 == 7 else r
lead, harm = np.zeros((N, 2)), np.zeros((N, 2)); last = None
for b, bar in enumerate(MEL):
    st = 0; s = SEC(b)
    for m, ln in bar:
        if m:
            hold = ln * S16 * (0.92 if ln > 2 else 0.8); n = int((hold + 0.07) * SR); t = np.arange(n) / SR; vib = 0.16 * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - 0.22) * 4, 0, 1); slide = 0 if last is None or ln < 3 else np.clip(last - m, -2, 2) * np.exp(-t * 70)
            duty = 0.5 if s == 'C' else np.where(t < 0.05, 0.5, 0.25); x = pulse(hz(m + vib + slide), n, duty) * env(n, hold, d=0.35, s=0.68); put(lead, x, at(b, st), 0.5, 0.5); last = m
            if s in 'DB' or b >= 28:
                h = below(m, 2 if s != 'B' else 2, PROG[b]); y = pulse(hz(h + vib * 0.7), n, 0.125, 0.3) * env(n, hold, d=0.3, s=0.55); put(harm, y, at(b, st), 0.62, 0.38)
        st += ln

# ---------- 반주: 빠르게 도는 화음 · 16분 아르페지오 ----------
arp, stab = np.zeros((N, 2)), np.zeros((N, 2)); ORD = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 2, 1]
for b, c in enumerate(PROG):
    s = SEC(b); T = CH[c][1]
    if s in 'AD' or b >= 28:
        for st in range(16):
            if s == 'A' and b < 4 and st % 2: continue
            f = hz(T[ORD[st]] + (0 if s != 'C' else 0)); n = int(0.17 * SR); w = 0.5 + 0.34 * np.sin(b * 1.3 + st * 0.8); put(arp, pulse(f, n, 0.125) * env(n, 0.06, d=0.05, s=0.25, r=0.08) * (1 if st % 4 == 0 else 0.74), at(b, st), 1.1 - w, 0.1 + w)
    for st, ln in ([(2, 1.4), (6, 1.4), (10, 1.4), (14, 1.4)] if s == 'B' else [(4, 1.2), (12, 1.2)] if s in 'AD' else [(0, 15)] if b < 28 else [(0, 7), (8, 7)]):  # 한 목소리로 화음을 내려고 세 음을 1초에 50번 돌림
        hold = ln * S16; n = int((hold + 0.08) * SR); k = (np.arange(n) / SR * 50).astype(int) % 3; f = hz(np.array(T[1:4])[k]); q = 0.30 if s == 'C' and b < 28 else 0.5; put(stab, pulse(f, n, 0.25) * env(n, hold, a=0.05 if s == 'C' else 0.004, d=0.5 if s == 'C' else 0.12, s=0.8 if s == 'C' else 0.4) * q, at(b, st), 0.4, 0.6)

# ---------- 베이스: 삼각파 + 폰에서도 들리게 옅은 사각파 ----------
bass = np.zeros((N, 2))
for b, c in enumerate(PROG):
    s = SEC(b); R = CH[c][0] + (12 if CH[c][0] < 40 else 0); nx = CH[PROG[(b + 1) % BARS]][0]; nx += 12 if nx < 40 else 0; walk = nx - 2 if nx > R else nx + 2 if nx < R else R + 7
    if s in 'AD': P = [(0, 1.7, R), (2, 1.6, R + 12), (4, 1.7, R), (6, 1.6, R + 12), (8, 1.7, R), (10, 1.6, R + 12), (12, 1.7, R + 7), (14, 1.6, walk)]
    elif s == 'B': P = [(0, 1.8, R), (2, 1.8, R), (4, 1.6, R + 12), (6, 1.8, R), (8, 0.9, R), (9, 0.9, R), (10, 1.6, R + 12), (12, 1.8, R + 7), (14, 1.6, walk)]
    elif b < 28: P = [(0, 7.4, R), (8, 5.6, R + 7), (14, 1.6, walk)]
    else: P = [(st, 1.7, R + (12 if st % 4 == 2 else 0)) for st in range(0, 14, 2)] + [(14, 1.6, walk)]
    for st, ln, m in P:
        hold = ln * S16; n = int((hold + 0.03) * SR); f = hz(m); e = env(n, hold, a=0.002, d=0.4, s=0.85, r=0.025); put(bass, tri(f, n) * e, at(b, st), 0.5, 0.5); put(bass, pulse(f, n, 0.25) * env(n, hold, a=0.002, d=0.09, s=0.35, r=0.025) * 0.13, at(b, st), 0.5, 0.5)

# ---------- 북: 삼각파 쿵 · 잡음 탁 · 칙 ----------
def kick(): n = int(0.17 * SR); t = np.arange(n) / SR; return tri(46 + 150 * np.exp(-t * 42), n) * quant(np.exp(-t * 15)) * np.clip((0.17 - t) * 60, 0, 1) + 0.25 * noise(9000, n) * quant(np.exp(-t * 160))
def snare(g=1): n = int(0.20 * SR); t = np.arange(n) / SR; return (noise(np.linspace(15000, 7000, n), n) * quant(np.exp(-t * 19)) * 0.8 + tri(190 + 90 * np.exp(-t * 60), n) * quant(np.exp(-t * 28)) * 0.7) * np.clip((0.2 - t) * 60, 0, 1) * g
def hat(d): n = int((d * 4 + 0.01) * SR); t = np.arange(n) / SR; x = noise(44100, n); return np.diff(x, prepend=0) * 0.5 * quant(np.exp(-t / d))
def tom(f): n = int(0.16 * SR); t = np.arange(n) / SR; return tri(f * (1 + 0.8 * np.exp(-t * 30)), n) * quant(np.exp(-t * 13)) * np.clip((0.16 - t) * 60, 0, 1)
drums = np.zeros((N, 2)); K, Sn, H1, H2 = kick(), snare(), hat(0.014), hat(0.06)
for b in range(BARS):
    s = SEC(b); fill = b % 8 == 7
    for st in range(16):
        i = at(b, st)
        if (s in 'AD' and st % 4 == 0) or (s == 'B' and st in (0, 6, 8, 11)) or (s == 'C' and b < 28 and st in (0, 8)) or (b >= 28 and st % 4 == 0 and not (b == 31 and st >= 8)): put(drums, K, i, 0.62, 0.62)
        if st in (4, 12) and (s in 'ADB' or b >= 28) and not fill or (s == 'C' and b < 28 and st == 12): put(drums, Sn, i, 0.42, 0.42)
        if fill and s != 'C':
            if st in (4, 10, 11, 14, 15): put(drums, Sn, i, 0.30 + 0.008 * st, 0.30 + 0.008 * st)
            if st in (12, 13): put(drums, tom(170 if st == 12 else 128), i, 0.6, 0.6)
        if b == 31 and st >= 4: put(drums, Sn, i, 0.10 + 0.022 * st, 0.10 + 0.022 * st)
        v = {0: 0.55, 1: 0.3, 2: 0.8, 3: 0.34}[st % 4]
        if s != 'C' or b >= 28 or st % 2 == 0: put(drums, H1, i, 0.20 * v, 0.30 * v)
        if s in 'DB' and st % 4 == 2: put(drums, H2, i, 0.17, 0.11)
for b in (0, 8, 16, 28): n = int(1.1 * SR); t = np.arange(n) / SR; put(drums, noise(np.linspace(30000, 12000, n), n) * quant(np.exp(-t * 3.6)), at(b), 0.13, 0.17)

# ---------- 섞기 ----------
F = np.fft.rfftfreq(N, 1 / SR)
def filt(bus, lo=None, hi=None, order=1):
    H = np.ones(len(F))
    if hi: H /= np.sqrt(1 + (F / hi) ** (2 * order))
    if lo: H *= (F / lo) ** order / np.sqrt(1 + (F / lo) ** (2 * order))
    return np.fft.irfft(np.fft.rfft(bus, axis=0) * H[:, None], N, axis=0)
def echo(bus, st, fb, taps=4):
    out = np.zeros_like(bus); d = int(round(st * S16 * SR)); x = filt(bus, lo=350, hi=3800); g = 1.0
    for k in range(1, taps + 1): g *= fb; w = np.array([[1.25, 0.35]] if k % 2 else [[0.35, 1.25]]); out += np.roll(x, d * k, axis=0) * g * w
    return out
# (한쪽으로 치우친 파형의 직류를 빼고, 사각파의 날카로운 끝을 둥글림)
Le = filt(lead, lo=90, hi=7200) * 0.62; Ha = filt(harm, lo=140, hi=6200) * 0.46; Ar = filt(arp, lo=180, hi=6800) * 0.58; St = filt(stab, lo=160, hi=5200) * 0.62; Ba = filt(bass, lo=34, hi=5000) * 0.80; Dr = filt(drums, lo=34, hi=9500) * 1.18
mix = Le + Ha + Ar + St + Ba + Dr + echo(Le, 3, 0.42) * 0.50 + echo(Ar + Ha, 3, 0.45) * 0.42
mix = filt(mix, lo=30, order=2); mix /= np.percentile(np.abs(mix), 99.9); mix = np.tanh(mix * 1.1) / np.tanh(1.1) * 0.9

def loudness(p):
    r = subprocess.run(['ffmpeg', '-v', 'info', '-i', p, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(json.loads(r[r.rindex('{'):])['input_i'])
if __name__ == '__main__':
    wav = '/tmp/block-bgm.wav'; out = os.path.join(ROOT, 'audio', 'bgm', 'block.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', wav], input=(np.clip(mix, -1, 1) * 32767).astype(np.int16).tobytes(), check=True)
    g = loudness(os.path.join(ROOT, 'audio', 'bgm', 'city.mp3')) - loudness(wav)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', f'volume={g:.2f}dB,alimiter=limit=0.95:level=false', '-codec:a', 'libmp3lame', '-b:a', '128k', out], check=True)
    print(f'{N / SR:.1f}s {g:+.1f}dB {os.path.getsize(out) // 1024}KB', 'LUFS', loudness(out))
    for k, v in dict(가락=Le, 둘째=Ha, 아르페지오=Ar, 화음=St, 베이스=Ba, 북=Dr).items(): print(k, round(20 * np.log10(np.sqrt((v ** 2).mean()) + 1e-9), 1), 'dB')
