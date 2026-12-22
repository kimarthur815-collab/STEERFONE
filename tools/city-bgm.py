#!/usr/bin/env python3
"""도시 맵 배경 음악 (2026-12-22): 프로그램으로 만든 신스웨이브 반복 곡 → audio/bgm/city.mp3
일레븐랩스 무료 크레딧이 남지 않아(10000 가운데 9932 씀) 소리부터 직접 만듦. 104 BPM · 가단조 · 32마디(73.8초). 끝과 처음이 이어지게 모든 소리를 둥글게 감아 섞음.
쓰는 법: python3 tools/city-bgm.py"""
import json, os, subprocess
import numpy as np

SR = 44100
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
BPM, BARS = 104, 32
S16 = 60 / BPM / 4  # 16분음표 초
N = int(round(BARS * 16 * S16 * SR))
rng = np.random.default_rng(7)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
at = lambda bar, st=0.0: int(round((bar * 16 + st) * S16 * SR))

# ---------- 소리 재료 ----------
def saw(f, n, ph=0.0):  # 앨리어싱을 줄인 톱니파
    dt = f / SR
    p = (ph + dt * np.arange(n)) % 1.0 if np.isscalar(f) else (ph + np.cumsum(dt)) % 1.0
    y = 2 * p - 1; d = np.broadcast_to(dt, p.shape)
    a = p < d; t = p[a] / d[a]; y[a] -= t + t - t * t - 1
    b = p > 1 - d; t = (p[b] - 1) / d[b]; y[b] -= t * t + t + t + 1
    return y

def env(n, a, d, s, r, hold):  # 어택·감쇠·유지·놓음 (초)
    t = np.arange(n) / SR; e = np.minimum(t / max(a, 1e-4), 1)
    e *= s + (1 - s) * np.exp(-np.maximum(t - a, 0) / max(d, 1e-4))
    return e * np.clip(1 - (t - hold) / max(r, 1e-4), 0, 1)

def put(bus, x, i, gl=1.0, gr=1.0):  # 둥글게 감아 더함
    i %= N; n = len(x)
    while n > 0:
        k = min(n, N - i); bus[i:i + k, 0] += x[:k] * gl; bus[i:i + k, 1] += x[:k] * gr; x = x[k:]; n -= k; i = 0

F = np.fft.rfftfreq(N, 1 / SR)
def filt(bus, lo=None, hi=None, order=2, peak=None):  # 이어지는(순환) 거르개
    H = np.ones(len(F))
    if hi: H /= np.sqrt(1 + (F / hi) ** (2 * order))
    if lo: H *= (F / lo) ** order / np.sqrt(1 + (F / lo) ** (2 * order))
    if peak: H *= 1 + peak[1] * np.exp(-0.5 * (np.log2(np.maximum(F, 1) / peak[0]) / peak[2]) ** 2)
    return np.fft.irfft(np.fft.rfft(bus, axis=0) * H[:, None], N, axis=0)

def sweep(bus, cuts, curve):  # 여러 밝기로 걸러 둔 것을 곡 흐름에 맞춰 섞음 (curve: 0~1)
    L = [filt(bus, hi=c, order=2) for c in cuts]; k = np.clip(curve, 0, 1) * (len(cuts) - 1); i = np.minimum(k.astype(int), len(cuts) - 2); f = (k - i)[:, None]; out = np.zeros_like(bus)
    for j in range(len(cuts) - 1):
        m = i == j; out[m] = L[j][m] * (1 - f[m]) + L[j + 1][m] * f[m]
    return out

def reverb(bus, sec, lo=250, hi=6500, pre=0.018):
    n = int(sec * 1.4 * SR); t = np.arange(n) / SR; ir = rng.standard_normal((n, 2)) * np.exp(-6.9 * t / sec)[:, None]; ir[: int(0.004 * SR)] *= 0.3
    full = np.zeros((N, 2)); k = int(pre * SR); full[k:k + n] = ir / np.sqrt((ir ** 2).sum(0)); H = np.fft.rfft(full, axis=0)
    return filt(np.fft.irfft(np.fft.rfft(bus, axis=0) * H, N, axis=0), lo=lo, hi=hi, order=1)

def echo(bus, st, fb, hi=3200, taps=6):  # 좌우로 튀는 메아리
    out = np.zeros_like(bus); d = int(round(st * S16 * SR)); x = filt(bus, lo=300, hi=hi, order=1); g = 1.0
    for k in range(1, taps + 1):
        g *= fb; y = np.roll(x, d * k, axis=0); out += (y[:, ::-1] if k % 2 else y) * g
    return out

def curve(pts):  # [(마디, 값), …] → 곡 전체 곡선
    return np.interp(np.arange(N) / N * BARS, [p[0] for p in pts], [p[1] for p in pts])

# ---------- 화음: 마디마다 [밑음, 화음] ----------
CH = {'Am': (45, [57, 60, 64, 71]), 'F': (41, [57, 60, 65, 69]), 'Dm': (38, [57, 62, 65, 69]), 'E': (40, [56, 59, 64, 68]), 'G': (43, [59, 62, 67, 71]), 'C': (48, [60, 64, 67, 71]), 'Em': (40, [59, 64, 67, 71])}
VERSE = ['Am', 'Am', 'F', 'F', 'Dm', 'Dm', 'E', 'E']; CHO = ['F', 'G', 'Am', 'Am', 'F', 'G', 'C', 'E']
PROG = VERSE + CHO + ['Am', 'F', 'Dm', 'E', 'F', 'G', 'Am', 'E'] + CHO
SEC = lambda b: 'A' if b < 8 else 'B' if b < 16 else 'C' if b < 20 else 'R' if b < 24 else 'D'

# ---------- 북 ----------
def kick():
    n = int(0.42 * SR); t = np.arange(n) / SR; f = 47 + 125 * np.exp(-t * 34); return np.tanh(1.7 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 8.5)) * np.minimum(1, (0.42 - t) * 40) + 0.35 * rng.standard_normal(n) * np.exp(-t * 420)
def snare():
    n = int(0.36 * SR); t = np.arange(n) / SR; body = np.sin(2 * np.pi * (188 * t + 3.2 * (1 - np.exp(-t * 40)))) * np.exp(-t * 21); nz = rng.standard_normal(n); nz = np.diff(nz, prepend=0) * 0.6 + nz * 0.25
    gate = np.where(t < 0.19, 1, np.exp(-(t - 0.19) * 60)); return 0.8 * body + nz * (0.55 * np.exp(-t * 19) + 0.20 * gate)
def hat(d):
    n = int(d * 5 * SR); t = np.arange(n) / SR; x = rng.standard_normal(n); x = np.diff(np.diff(x, prepend=0), prepend=0); m = sum(np.sign(np.sin(2 * np.pi * f * t)) for f in (3271, 4513, 5417, 6271)); return (x * 0.24 + np.diff(m, prepend=0) * 0.10) * np.exp(-t / d)
def crash():
    n = int(3.2 * SR); t = np.arange(n) / SR; x = rng.standard_normal(n); return np.diff(x, prepend=0) * np.exp(-t * 1.6) * 0.5
def tom(f):
    n = int(0.45 * SR); t = np.arange(n) / SR; return np.sin(2 * np.pi * np.cumsum(f * (1 + 0.6 * np.exp(-t * 18))) / SR) * np.exp(-t * 8) + 0.12 * rng.standard_normal(n) * np.exp(-t * 60)
drums, room, duck = np.zeros((N, 2)), np.zeros((N, 2)), np.ones(N); K, Sn, H1, H2, Cr = kick(), snare(), hat(0.018), hat(0.075), crash()
kicks = []
for b in range(BARS):
    s = SEC(b); fill = b % 8 == 7
    for st in range(16):
        i = at(b, st)
        if s in 'BD' and st % 4 == 0 or s == 'A' and st in (0, 6, 8) or s == 'R' and st % 4 == 0 and b < 23 or s == 'C' and st == 0: kicks.append((i, 1.0 if s != 'C' else 0.7))
        if s in 'ABD' and st in (4, 12) or s == 'R' and st in (4, 12) and b < 23: put(drums, Sn, i, 0.62, 0.62); put(room, Sn, i, 0.5, 0.5)
        if b == 23: put(drums, Sn, i, 0.16 + 0.032 * st, 0.16 + 0.032 * st); put(room, Sn, i, 0.2, 0.2)  # 몰아치는 연타
        v = {0: 0.5, 1: 0.28, 2: 0.7, 3: 0.32}[st % 4] * (0.0 if s == 'C' and b < 18 else 0.55 if s in 'AC' else 0.8); put(drums, H1, i, 0.10 * v, 0.17 * v)
        if s in 'BD' and st % 4 == 2: put(drums, H2, i, 0.10, 0.06)
        if fill and b != 23 and st >= 10 and st % 2 == 0: T = tom({10: 150, 12: 118, 14: 92}[st]); put(drums, T, i, 0.5 - 0.04 * (st - 10), 0.3 + 0.05 * (st - 10)); put(room, T, i, 0.3, 0.3)
for b in (0, 8, 16, 24): put(drums, Cr, at(b), 0.26, 0.30); put(room, Cr, at(b), 0.10, 0.10)
D1 = int(0.30 * SR); dk = 1 - 0.72 * np.exp(-np.arange(D1) / SR * 11) * np.minimum(1, (0.30 - np.arange(D1) / SR) * 12)
for i, v in kicks:
    put(drums, K, i, 0.86 * v, 0.86 * v); j = (i + np.arange(D1)) % N; duck[j] = np.minimum(duck[j], 1 - (1 - dk) * v)

# ---------- 베이스 ----------
bass = np.zeros((N, 2)); PAT = [0, 0, 12, 0, 0, 12, 0, 7, 0, 0, 12, 0, 0, 12, 10, 12]
for b, c in enumerate(PROG):
    s = SEC(b); root = CH[c][0]
    if s == 'C': notes = [(0, 15.5, 0)]
    elif s == 'A': notes = [(st, 1.7, PAT[st]) for st in range(0, 16, 2)]
    else: notes = [(st, 0.9, PAT[st]) for st in range(16)]
    for st, ln, o in notes:
        f = hz(root + (12 if root < 40 and s == 'C' else 0) + (o if c != 'E' or o != 10 else 12) - (0 if root >= 40 else 0)); n = int((ln * S16 + 0.05) * SR); t = np.arange(n) / SR; p = rng.random()
        x = saw(f, n, p) * 0.6 + saw(f * 1.006, n, p + 0.3) * 0.45 + np.sign(np.sin(2 * np.pi * f * t)) * 0.12; from_hi = np.exp(-t * 14)
        k = np.exp(-2 * np.pi * (260 + (900 if s in 'BD' else 480)) / SR); y = x.copy()  # 밝은 쪽과 어두운 쪽을 섞어 '웅' 하고 닫히는 소리
        d = np.convolve(x, np.ones(41) / 41, 'same'); d = np.convolve(d, np.ones(41) / 41, 'same'); m = np.convolve(x, np.ones(9) / 9, 'same')
        y = d * 1.25 + (m - d) * from_hi * (0.75 if s in 'BD' else 0.5); sub = np.sin(2 * np.pi * (f if f < 70 else f / 2) * t) * 0.55; put(bass, (y + sub) * env(n, 0.004, 0.25, 0.75, 0.035, ln * S16), at(b, st), 0.33, 0.33)

# ---------- 패드 (여러 톱니파를 조금씩 어긋나게) ----------
pad = np.zeros((N, 2)); b = 0
while b < BARS:
    L = 2 if b + 1 < BARS and PROG[b + 1] == PROG[b] and b % 2 == 0 else 1; n = int((L * 16 * S16 + 0.5) * SR); e = env(n, 0.22, 1.2, 0.85, 0.5, L * 16 * S16)
    for m in CH[PROG[b]][1]:
        for q, det in enumerate((-0.13, -0.08, -0.03, 0.02, 0.07, 0.12)):
            x = saw(hz(m + det), n, rng.random()) * e; g = 0.052; w = q / 5; put(pad, x, at(b), g * (1.35 - 1.3 * w), g * (0.05 + 1.3 * w))
    b += L

# ---------- 아르페지오 ----------
arp = np.zeros((N, 2)); ORD = [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 1, 3, 2, 4, 3, 5]
for b, c in enumerate(PROG):
    T = CH[c][1]; T = [m + 12 for m in T] + [m + 24 for m in T]
    for st in range(16):
        if SEC(b) == 'A' and b < 4 and st % 2: continue
        n = int(0.34 * SR); t = np.arange(n) / SR; f = hz(T[ORD[st]]); p = rng.random(); x = saw(f, n, p) - 0.8 * saw(f, n, p + 0.31); m = np.convolve(x, np.ones(7) / 7, 'same'); y = m + (x - m) * np.exp(-t * 30) * 0.7; v = 0.16 * (1.0 if st % 4 == 0 else 0.72); w = 0.5 + 0.32 * np.sin(b * 1.7 + st * 0.9); put(arp, y * env(n, 0.002, 0.085, 0.12, 0.08, 0.20), at(b, st), v * (1.15 - w), v * (0.15 + w))

# ---------- 멜로디 (후렴 두 번) ----------
MEL = [[(69, 3), (72, 3), (76, 6), (74, 2), (72, 2)], [(74, 6), (71, 4), (67, 6)], [(69, 3), (72, 3), (76, 6), (79, 4)], [(76, 12), (74, 2), (72, 2)], [(69, 3), (72, 3), (77, 6), (76, 4)], [(74, 6), (76, 4), (79, 6)], [(76, 8), (72, 4), (74, 4)], [(71, 8), (68, 4), (71, 4)]]
lead = np.zeros((N, 2))
def line(b0, shift, g, wide):
    last = None
    for k, bar in enumerate(MEL):
        st = 0
        for m, ln in bar:
            n = int((ln * S16 + 0.16) * SR); t = np.arange(n) / SR; m2 = m + shift; glide = 0 if last is None else (last - m2) * np.exp(-t * 38); vib = 0.13 * np.sin(2 * np.pi * 5.3 * t) * np.clip((t - 0.28) * 3, 0, 1); f = hz(m2 + glide + vib); last = m2; p = rng.random(3)
            x = saw(f * 1.004, n, p[0]) + saw(f * 0.996, n, p[1]) + 0.5 * saw(f * 0.5, n, p[2]); x = np.convolve(x, np.ones(5) / 5, 'same') * env(n, 0.012, 0.5, 0.72, 0.12, ln * S16 * 0.94); put(lead, x, at(b0 + k, st), g * (1 - wide), g * (1 + wide)); st += ln
line(8, 0, 0.115, 0.0); line(24, 0, 0.115, -0.22); line(24, 12, 0.045, 0.45)
for b, m in ((16, 76), (18, 74), (20, 72), (21, 71), (22, 76)):  # 쉬는 데의 긴 음
    n = int(1.9 * 16 * S16 * SR * (0.5 if b > 19 else 1)); t = np.arange(n) / SR; x = saw(hz(m) * 1.003, n) + saw(hz(m) * 0.997, n, 0.4); x = np.convolve(x, np.ones(15) / 15, 'same'); put(lead, x * env(n, 0.4, 1.0, 0.7, 0.8, n / SR - 0.8), at(b), 0.05, 0.05)

# ---------- 올라가는 바람 소리 ----------
fx = np.zeros((N, 2))
for b in (7, 15, 23, 31):
    n = int(16 * S16 * SR); t = np.linspace(0, 1, n); x = np.diff(rng.standard_normal((n, 2)), axis=0, prepend=0); w = (t ** 2.2)[:, None] * 0.07; i = at(b); fx[i:i + n] += (x * w)[: N - i]

# ---------- 섞기 ----------
bright = curve([(0, .12), (7.5, .45), (8, .60), (15.5, .75), (16, .15), (19.5, .30), (23.5, .95), (24, .72), (31, .85), (32, .12)])
P = sweep(pad, [500, 1100, 2400, 5200], bright * 0.75) * curve([(0, .55), (8, .95), (16, 1.25), (20, 1.0), (24, 1.0), (31.5, .95), (32, .55)])[:, None]
A = sweep(arp, [900, 1900, 4200, 9000], bright) * curve([(0, .75), (8, .62), (16, .95), (24, .62), (32, .75)])[:, None]
B = filt(bass, lo=32, hi=2600, order=1); Le = filt(lead, lo=220, hi=7000, order=1, peak=(2600, 0.35, 0.5)); Dr = filt(drums, lo=30, hi=8200, order=1, peak=(62, 0.25, 0.4)) * 0.80; du = duck[:, None]; P *= 1.45; A *= 2.9; Le *= 1.8
mix = Dr * 0.92 + B * (0.25 + 0.75 * du) * 1.05 + P * (0.35 + 0.65 * du) * 0.95 + A * (0.6 + 0.4 * du) + Le + fx * 0.8
mix += echo(A, 3, 0.52) * 0.55 + echo(Le, 3, 0.48) * 0.42 + reverb(P * 0.5 + A * 0.35 + Le * 0.8, 2.6) * 0.42 + reverb(room, 0.9, lo=300, hi=7500) * 0.34
mix = filt(mix, lo=28, order=2); mix /= np.percentile(np.abs(mix), 99.9); mix = np.tanh(mix * 1.15) / np.tanh(1.15) * 0.9

def loudness(p):
    r = subprocess.run(['ffmpeg', '-v', 'info', '-i', p, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(json.loads(r[r.rindex('{'):])['input_i'])
wav = '/tmp/city-bgm.wav'; out = os.path.join(ROOT, 'audio', 'bgm', 'city.mp3')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', wav], input=(np.clip(mix, -1, 1) * 32767).astype(np.int16).tobytes(), check=True)
g = loudness(os.path.join(ROOT, 'audio', 'sunstruck-drive.mp3')) - loudness(wav)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', f'volume={g:.2f}dB,alimiter=limit=0.95:level=false', '-codec:a', 'libmp3lame', '-b:a', '128k', out], check=True)
print(f'{N / SR:.1f}s {g:+.1f}dB {os.path.getsize(out) // 1024}KB', 'LUFS', loudness(out))
for k, v in dict(드럼=Dr, 베이스=B, 패드=P, 아르페지오=A, 멜로디=Le).items(): print(k, round(20 * np.log10(np.sqrt((v ** 2).mean()) + 1e-9), 1), 'dB')
