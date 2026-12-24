# 필살기 소리 (직접 만든 소리): python3 tools/audio-ult.py [이름…]  → audio/sfx/*.mp3
#   ult-full 게이지가 다 참 · fire-on 불이 확 붙음 · fire-loop 타는 소리 (반복 2초 + 앞뒤 0.25초)
#   throw-grab 로봇이 땅을 찍고 쇠를 움켜쥠 · throw-swing 들어 올려 넘김 (0.8초에 놓음) · throw-land 던져진 차가 떨어짐
#   herd-loop 말 떼가 달리는 땅울림 (반복 2.2초)
#   c4-stick 시한폭탄이 연료통에 탁 붙음 · c4-beep 타이머가 우는 삑
#   eject-rev 스로틀을 끝까지 감아 한계까지 치솟는 엔진 · eject-go 박차고 뛰어오르며 오토바이가 불을 뿜고 멀어짐 · eject-boom 큰 폭발 · eject-land 새 오토바이에 내려앉고 엔진이 확 붙음
#   rush-on 시간이 멎기 직전 딸깍하고 빨려 드는 소리 · rush-go 터져 나가며 세상 소리가 아래로 늘어짐 · rush-loop 느려진 세상: 심장 소리와 낮은 떨림 (반복 2.4초) · rush-off 시간이 돌아옴 · rush-step 지붕을 딛음
#   raid-up 네모가 흩어졌다 전투기로 착착 쌓이며 떠오름 · raid-shot 두 줄 총알 · raid-lock 조준 · raid-mis 유도탄이 나감 · raid-boom 옛날 게임 폭발 + 진짜 쿵 · raid-down 내려오며 차로 다시 쌓임 · raid-loop 전투기 엔진 (반복 2.4초)
#   volt-charge 코일이 치솟듯 울고 지직거림이 빨라짐 (0.85초에 튀어 나감) · volt-go 벼락처럼 쩍 하고 튀어 나감 · volt-loop 폭주하는 모터와 전기 (반복 2.4초) · volt-zap 굵은 번개가 건너뜀 · volt-pop 뚜껑이 열리며 배터리가 튀어나옴 (0.5초 뒤 터짐)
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

def four(n, f, load, rough=0.06):  # 네 기통 엔진: f = 폭발이 이어지는 빠르기 Hz (n개), load 0~1
    ph = 2 * np.pi * np.cumsum(f * (1 + rough * 0.25 * lp(noise(n), 60, 2) / (np.std(lp(noise(n), 60, 2)) + 1e-9) * 0.12)) / SR; y = np.zeros(n)
    for h, a in [(0.5, .55), (1, 1.0), (1.5, .42), (2, .62), (2.5, .2), (3, .42), (4, .3), (5, .2), (6, .15), (8, .09), (10, .05)]: y += a * np.sin(h * ph + h * h * 0.7) * np.clip(1.6 - f * h / 5200, 0, 1) * (0.55 + 0.45 * load) ** (h * 0.25)
    y = np.tanh(y * (0.8 + 1.7 * load)); nz = bpf(noise(n), 700, 5200) * (0.5 + 0.5 * np.sign(np.sin(ph))) * load; return y * 0.62 + nz * 0.20
def eject_rev():  # 0.5초에 한계 회전수에 닿고 끊기며 버팀
    n = N(0.98); t = T(n); f = env(n, [(0, 130), (0.08, 165), (0.30, 330), (0.49, 455), (0.98, 460)]); cut = np.where(t > 0.48, 0.35 + 0.65 * (np.sin(2 * np.pi * 21 * t) > -0.25), 1.0); cut = lp(cut, 260, 2)
    x = four(n, f * (1 - 0.03 * (1 - cut)), env(n, [(0, .3), (0.10, .9), (0.98, 1)])) * cut * env(n, [(0, 0), (0.04, 0.6), (0.28, 0.85), (0.5, 1), (0.80, 1), (0.98, 0)])
    x += lp(pink(n), 180) * env(n, [(0, 0), (0.46, 0.35), (0.82, 0.4), (0.98, 0)]); return tail_out(peak_to(np.tanh(room(x, 0.5, 0.14) * 1.1), -1.5), 60)
def c4_stick():  # 자석이 쇠판에 탁: 묵직한 툭 + 짧은 쇳소리 + 비닐이 눌리는 소리 → 딸깍 하고 켜짐
    n = N(0.42); t = T(n); x = np.sin(2 * np.pi * np.cumsum(150 * np.exp(-t * 38) + 72) / SR) * np.exp(-t / 0.045) * 1.5 + lp(noise(n), 420) * np.exp(-t / 0.022) * 3.2
    x += metal(n, [540, 1180, 1960, 3120, 4650], 0.028, [.6, .55, .4, .28, .14]) * 0.95 + bpf(noise(n), 1400, 6500) * np.exp(-t / 0.007) * 1.3 + bpf(noise(n), 700, 2600) * env(n, [(0, 0), (0.012, 0.5), (0.06, 0.18), (0.13, 0)]) * 0.8
    a = N(0.030); x[a:] += metal(n - a, [1650, 2900, 5200], 0.008, [.4, .5, .3]) * 0.6 + bpf(noise(n - a), 2500, 9000) * np.exp(-T(n - a) / 0.0022) * 0.9
    return tail_out(peak_to(np.tanh(room(x, 0.30, 0.14) * 1.1), -1.5), 80)
def c4_beep():  # 타이머가 우는 짧은 삑
    n = N(0.16); t = T(n); f = 2380; x = (np.sin(2 * np.pi * f * t) + 0.34 * np.sin(2 * np.pi * 2 * f * t + 0.6) + 0.30 * np.sin(2 * np.pi * 3 * f * t + 1.1)) * env(n, [(0, 0), (0.003, 1), (0.058, 0.92), (0.068, 0), (0.16, 0)])
    return tail_out(peak_to(room(x, 0.14, 0.16, 900, 9000), -4.0), 40)
def eject_go():  # 쿵 + 불을 뿜는 소리 → 엔진 소리가 앞으로 멀어지며 낮아짐 + 귀를 스치는 바람
    n = N(2.0); t = T(n); far = env(n, [(0, 0), (0.25, 0.12), (0.9, 0.6), (1.5, 1), (2.0, 1)]); f = 455 * (1 - 0.30 * far)
    e = four(n, f, np.ones(n)); k = np.zeros(n); lo = [9000, 5200, 2800, 1500, 800]; bands = [lp(e, c) for c in lo]; w = far * 4; i = np.clip(w.astype(int), 0, 3); fr = w - i; idx = np.arange(n); B = np.array(bands); k = B[i, idx] * (1 - fr) + B[i + 1, idx] * fr
    x = k * env(n, [(0, 1), (0.3, 0.8), (0.9, 0.34), (1.5, 0.12), (2.0, 0)]) * 0.9
    x += np.sin(2 * np.pi * np.cumsum(96 * np.exp(-t * 10) + 36) / SR) * np.exp(-t / 0.16) * 1.5 + lp(pink(n), 1300) * env(n, [(0, 1), (0.1, 0.8), (0.5, 0.32), (1.2, 0.08), (2.0, 0)]) * 1.1
    x += bpf(noise(n), 320, 1500) * env(n, [(0, 0), (0.1, 0.25), (0.4, 0.7), (1.0, 0.5), (1.6, 0.35), (2.0, 0)]) * 0.45; return tail_out(peak_to(np.tanh(room(x, 0.8, 0.16) * 0.95), -1.0), 220)
def eject_boom():  # 공기를 찢는 첫 소리 → 일그러진 낮은 쿵 → 먹먹하게 굴러가는 우르릉과 둘레에 부딪혀 돌아오는 소리 → 떨어지는 쇳조각
    n = N(4.6); t = T(n); b = pink(n)
    x = noise(n) * np.exp(-t / 0.0035) * 2.2 + bpf(noise(n), 1100, 9000) * np.exp(-t / 0.038) * 1.7
    low = np.sin(2 * np.pi * np.cumsum(118 * np.exp(-t * 10) + 33) / SR) * np.exp(-t / 0.40) * 2.4 + np.sin(2 * np.pi * np.cumsum(62 * np.exp(-t * 3) + 25) / SR) * np.exp(-t / 0.95) * 1.5 + lp(b, 300) * np.exp(-t / 0.30) * 2.8
    x += np.tanh(low * 1.5) * 1.9 + lp(b, 2600) * np.exp(-t / 0.13) * 2.6 + lp(b, 900) * env(n, [(0, 0.4), (0.04, 1), (0.35, 0.66), (1.2, 0.28), (3.0, 0.07), (4.6, 0)]) * 2.2
    r = lp(noise(n), 4.5, 2); x += lp(pink(n), 210) * np.clip(1 + 0.8 * r / np.std(r), 0.1, 2.6) * env(n, [(0, 0), (0.25, 1), (1.6, 0.62), (4.6, 0)]) * 1.8
    d = lp(x, 850); 
    for at, g in ((0.19, .34), (0.43, .27), (0.78, .20), (1.24, .12)): a = N(at); x[a:] += d[:n - a] * g
    x += crunch(n, 0.05, 1.1, 60, 500, 4600) * 0.6 + crackle(n, 20, 0.4) * env(n, [(0, 0), (0.4, 1), (3.0, 0.4), (4.6, 0)])
    for at in (0.95, 1.3, 1.62, 2.05, 2.4, 2.9): a = N(at); m = n - a; x[a:] += metal(m, [rng.uniform(300, 520), rng.uniform(700, 1100), rng.uniform(1500, 2400), rng.uniform(2800, 4200)], 0.09, [.5, .4, .25, .12]) * rng.uniform(0.10, 0.22)
    return tail_out(peak_to(np.tanh(room(x, 2.4, 0.32, 110, 4600) * 0.95), -0.5), 700)
def eject_land():  # 서스펜션이 끝까지 눌리는 쿵 + 타이어 끽 → 엔진이 확 붙어 올라감
    n = N(1.7); t = T(n); x = np.sin(2 * np.pi * np.cumsum(92 * np.exp(-t * 12) + 40) / SR) * np.exp(-t / 0.13) * 1.7 + lp(noise(n), 340) * np.exp(-t / 0.06) * 4.5 + metal(n, [240, 410, 690, 1130, 1840], 0.07, [.4, .4, .3, .2, .1]) * 0.45
    sq = env(n, [(0, 0), (0.015, 1), (0.10, 0.6), (0.2, 0)]); x += bpf(noise(n), 1500, 3300) * sq * 0.9 + np.sin(2 * np.pi * np.cumsum(1250 - 500 * np.clip(t / 0.2, 0, 1)) / SR) * sq * 0.16
    f = env(n, [(0, 130), (0.10, 150), (0.34, 400), (0.52, 445), (0.8, 330), (1.7, 300)]); x += four(n, f, env(n, [(0, .5), (0.3, 1), (0.6, 1), (0.9, .5), (1.7, .4)])) * env(n, [(0, 0), (0.09, 0.1), (0.2, 0.75), (0.5, 0.9), (0.85, 0.42), (1.7, 0)]) * 0.85
    return tail_out(peak_to(np.tanh(room(x, 0.6, 0.15) * 0.95), -1.0), 260)

def gliss(n, f, k=1.0, rough=0.0):  # 미끄러지는 톱니파 (f = Hz n개)
    ph = 2 * np.pi * np.cumsum(f) / SR; y = np.zeros(n)
    for h in range(1, 9): y += np.sin(h * ph + rough * h) / h ** k * np.clip(1.4 - f * h / 9000, 0, 1)
    return y
def rush_on():  # 딸깍 → 거꾸로 빨려 드는 소리가 0.36초에 뚝 끊김
    n = N(0.52); t = T(n); up = np.clip(t / 0.355, 0, 1); cut = np.where(t < 0.355, 1.0, np.exp(-(t - 0.355) / 0.012))
    x = metal(n, [2100, 3350, 5200, 7900], 0.018, [.5, .5, .4, .25]) * 0.7 + np.sin(2 * np.pi * np.cumsum(150 * np.exp(-t * 26) + 52) / SR) * np.exp(-t / 0.07) * 0.9
    f = 85 * (9.0 ** up); x += gliss(n, f, 1.25) * up ** 2.2 * cut * 0.34 + gliss(n, f * 1.505, 1.3, 0.7) * up ** 2.6 * cut * 0.2
    a = pink(n); x += (lp(a, 700) * (1 - up) + bpf(a, 700, 6500) * up) * up ** 2.4 * cut * 1.5; z = np.sin(2 * np.pi * 58 * t) > 0.35; x += bpf(noise(n), 2400, 9000) * z * up ** 1.5 * cut * 0.22
    return tail_out(peak_to(np.tanh(room(x, 0.4, 0.12) * 1.1), -2.0), 40)
def rush_go():  # 쾅 하고 터져 나감 → 세상 소리가 아래로 길게 늘어지며 먹먹해짐
    n = N(1.9); t = T(n); x = np.sin(2 * np.pi * np.cumsum(88 * np.exp(-t * 11) + 31) / SR) * np.exp(-t / 0.30) * 2.0 + noise(n) * np.exp(-t / 0.004) * 0.7
    a = pink(n); x += bpf(a, 900, 8000) * np.exp(-t / 0.07) * 1.6 + lp(a, 1500) * env(n, [(0, 1), (0.12, 0.7), (0.6, 0.2), (1.9, 0)]) * 1.3
    k = np.clip(t / 1.15, 0, 1); f = 660 * 0.115 ** (k ** 0.62); y = gliss(n, f, 1.1) + 0.7 * gliss(n, f * 1.335, 1.15, 1.1) + 0.5 * gliss(n, f * 2.02, 1.3, 2.0); lo = [lp(y, c) for c in (7000, 2600, 1000, 380)]; w = k * 3; i = np.clip(w.astype(int), 0, 2); fr = w - i; B = np.array(lo); ix = np.arange(n)
    x += (B[i, ix] * (1 - fr) + B[i + 1, ix] * fr) * env(n, [(0, 0.2), (0.05, 1), (0.6, 0.75), (1.3, 0.4), (1.9, 0)]) * 0.30
    x += bpf(noise(n), 3000, 11000) * env(n, [(0, 0), (0.04, 0.5), (0.3, 0.16), (1.0, 0.03), (1.9, 0)]) * 0.5 * (1 + 0.5 * np.sin(2 * np.pi * 31 * t))
    return tail_out(peak_to(np.tanh(room(x, 1.4, 0.26, 140, 6000) * 0.95), -0.8), 300)
def rush_loop():  # 심장 두 번 (2.4초에) + 낮게 떠는 소리 + 유리처럼 얇은 떨림
    n = N(2.75); t = T(n); y = np.zeros(n)
    for at in (0.12, 1.32, 2.52):
        for d, a, f0 in ((0, 1.0, 62), (0.21, 0.72, 74)):
            i = N(at + d); m = max(0, n - i); tt = T(m); y[i:] += a * np.sin(2 * np.pi * np.cumsum(f0 * np.exp(-tt * 14) + 40) / SR) * np.exp(-tt / 0.075) * np.minimum(1, tt / 0.006)
    b = np.zeros(n)
    for f, a in ((55, 1), (55.42, .9), (82.5, .55), (110.3, .4), (164.6, .22)): b += a * np.sin(2 * np.pi * round(f * 2.4) / 2.4 * t + f)
    w = lp(pink(n), 260) * 0.8; sh = bpf(noise(n), 5200, 11500) * (0.5 + 0.5 * np.sin(2 * np.pi * (20 / 2.4) * t)) ** 3
    x = y * 1.25 + b * 0.16 * (1 + 0.35 * np.sin(2 * np.pi * (2 / 2.4) * t)) + w * 0.5 + sh * 0.055 + bpf(pink(n), 260, 900) * 0.10
    return peak_to(np.tanh(loop(x, 2.4) * 0.9), -3.0)
def rush_off():  # 늘어졌던 소리가 위로 감기며 제 빠르기로 → 툭
    n = N(1.25); t = T(n); k = np.clip(t / 0.52, 0, 1); f = 74 * 8.2 ** (k ** 1.5); y = gliss(n, f, 1.15) + 0.6 * gliss(n, f * 1.335, 1.2, 1.1); e = env(n, [(0, 0), (0.1, 0.35), (0.46, 1), (0.54, 0.15), (0.75, 0)])
    x = lp(y, 5200) * e * 0.30; a = pink(n); x += (lp(a, 600) * (1 - k) + bpf(a, 500, 7000) * k) * env(n, [(0, 0), (0.2, 0.3), (0.5, 1), (0.6, 0.5), (1.25, 0)]) * 1.15
    i = N(0.52); m = n - i; tt = T(m); x[i:] += np.sin(2 * np.pi * np.cumsum(104 * np.exp(-tt * 12) + 42) / SR) * np.exp(-tt / 0.13) * 1.25; return tail_out(peak_to(np.tanh(room(x, 0.7, 0.18) * 0.95), -2.0), 200)
def rush_step():  # 지붕을 콩 딛고 전기가 지짐
    n = N(0.5); t = T(n); x = metal(n, [410, 690, 1180, 2050, 3300], 0.045, [.7, .6, .45, .3, .2]) * 0.6 + np.sin(2 * np.pi * np.cumsum(170 * np.exp(-t * 24) + 80) / SR) * np.exp(-t / 0.045) * 1.2
    z = np.sin(2 * np.pi * np.cumsum(3400 * np.exp(-t * 16) + 420) / SR + 2.2 * np.sin(2 * np.pi * 190 * t)); x += z * np.exp(-t / 0.05) * 0.38 + bpf(noise(n), 2600, 9500) * np.exp(-t / 0.035) * 0.55 * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 118 * t)))
    return tail_out(peak_to(np.tanh(room(x, 0.35, 0.16) * 1.05), -2.0), 90)

def pulse(n, f, duty=0.25):  # 옛날 게임기의 네모파 (모서리는 조금 둥글게)
    ph = (np.cumsum(np.full(n, f) if np.isscalar(f) else f) / SR) % 1.0; return lp(np.where(ph < duty, 1.0, -duty / (1 - duty)), 7200, 2)
def hold(n, f):  # 옛날 게임기의 잡음: f Hz마다 새 값
    ph = np.cumsum(np.full(n, f) if np.isscalar(f) else f) / SR; i = np.floor(ph).astype(int); return rng.uniform(-1, 1, i[-1] + 2)[i]
def ticks(n, pts, f0, f1, amp):  # 네모가 하나씩 붙는 소리: pts = 때(초) 목록
    y = np.zeros(n)
    for k, at in enumerate(pts):
        L = N(0.030); i = N(at); a = pulse(L, f0 * (f1 / f0) ** (k / max(1, len(pts) - 1)) * rng.uniform(0.94, 1.06), 0.25) * np.exp(-T(L) / 0.007); e = min(n, i + L); y[i:e] += a[:e - i] * amp * rng.uniform(0.6, 1)
    return y
def raid_up():  # 네모가 와르르 흩어져 → 점점 빨리 착착 쌓이며 위로 → 철컥
    n = N(1.7); t = T(n); k = np.clip(t / 0.86, 0, 1); x = hold(n, 5200 * np.exp(-t * 5) + 700) * np.exp(-t / 0.10) * 0.55 + np.sin(2 * np.pi * np.cumsum(120 * np.exp(-t * 14) + 50) / SR) * np.exp(-t / 0.12) * 0.9
    x += ticks(n, list(0.10 + 0.74 * np.linspace(0, 1, 38) ** 0.72), 420, 1750, 0.34)
    for f, a in ((110, .30), (165, .22), (220, .16)): x += pulse(n, f * 2 ** (1.6 * k ** 1.7), 0.125) * np.clip(k * 1.6, 0, 1) * np.where(t < 0.88, 1, np.exp(-(t - 0.88) / 0.05)) * a
    a = pink(n); x += (lp(a, 500) * (1 - k) + bpf(a, 400, 5200) * k) * env(n, [(0, 0), (0.25, 0.3), (0.84, 1), (0.95, 0.75), (1.7, 0)]) * 1.0
    i = N(0.87); m = n - i; tt = T(m); x[i:] += np.sin(2 * np.pi * np.cumsum(96 * np.exp(-tt * 9) + 44) / SR) * np.exp(-tt / 0.20) * 1.5 + metal(m, [330, 720, 1290, 2100], 0.05, [.5, .4, .3, .2]) * 0.55 + pulse(m, 880, 0.25) * np.exp(-tt / 0.05) * 0.2 + pulse(m, 1318.5, 0.25) * np.exp(-np.maximum(0, tt - 0.06) / 0.10) * (tt > 0.06) * 0.16
    return tail_out(peak_to(np.tanh(room(x, 0.6, 0.16) * 0.95), -1.2), 260)
def raid_shot():  # 짧게 '퓩' 두 겹
    n = N(0.16); t = T(n); f = 520 + 1500 * np.exp(-t / 0.018); x = pulse(n, f, 0.25) * np.exp(-t / 0.034) * 0.6 + pulse(n, f * 0.5, 0.5) * np.exp(-t / 0.05) * 0.4 + bpf(noise(n), 1200, 6500) * np.exp(-t / 0.010) * 0.8 + np.sin(2 * np.pi * np.cumsum(190 * np.exp(-t * 30) + 70) / SR) * np.exp(-t / 0.028) * 0.8
    return tail_out(peak_to(np.tanh(lp(x, 6800)), -3.0), 25)
def raid_lock():  # 띠·띠딕
    n = N(0.42); t = T(n); x = np.zeros(n)
    for at, f, d in ((0, 1046.5, .05), (0.11, 1318.5, .035), (0.165, 1568, .07)): i = N(at); m = n - i; tt = T(m); x[i:] += pulse(m, f, 0.25) * np.exp(-np.maximum(0, tt - d * 0.5) / 0.016) * np.minimum(1, tt / 0.002) * 0.6
    return tail_out(peak_to(lp(room(x, 0.25, 0.12), 6000), -4.0), 60)
def raid_mis():  # 푸슉 — 밀고 나가 멀어짐
    n = N(0.95); t = T(n); a = pink(n); x = bpf(a, 500, 6500) * env(n, [(0, 0), (0.012, 1.2), (0.12, 0.75), (0.45, 0.35), (0.95, 0)]) * 1.6 + lp(a, 420) * env(n, [(0, 0), (0.02, 1), (0.3, 0.3), (0.95, 0)]) * 1.5 + hold(n, 1500 + 3800 * np.exp(-t * 6)) * np.exp(-t / 0.16) * 0.42 + pulse(n, 240 + 620 * np.exp(-t * 4.5), 0.125) * np.exp(-t / 0.22) * 0.22 + np.sin(2 * np.pi * np.cumsum(110 * np.exp(-t * 12) + 46) / SR) * np.exp(-t / 0.10) * 1.0
    return tail_out(peak_to(np.tanh(room(x, 0.7, 0.18)), -1.5), 200)
def raid_boom():  # 옛날 게임의 터지는 잡음 + 진짜로 배를 치는 쿵
    n = N(1.9); t = T(n); x = hold(n, 260 + 7000 * np.exp(-t * 5.5)) * env(n, [(0, 1), (0.05, 0.9), (0.35, 0.42), (0.9, 0.12), (1.9, 0)]) * 0.85; b = pink(n)
    x += np.sin(2 * np.pi * np.cumsum(120 * np.exp(-t * 9) + 34) / SR) * np.exp(-t / 0.30) * 2.2 + lp(b, 900) * env(n, [(0, 1.2), (0.06, 1), (0.4, 0.45), (1.9, 0)]) * 1.9 + bpf(b, 900, 6000) * np.exp(-t / 0.09) * 1.5 + noise(n) * np.exp(-t / 0.003) * 0.7
    x += ticks(n, sorted(rng.uniform(0.25, 1.2, 26)), 900, 260, 0.16); return tail_out(peak_to(np.tanh(room(x, 1.3, 0.24, 120, 5200) * 0.95), -0.7), 320)
def raid_down():  # 거꾸로 풀리며 내려와 → 바퀴로 쿵
    n = N(1.75); t = T(n); k = np.clip(t / 0.88, 0, 1); x = ticks(n, list(0.04 + 0.80 * np.linspace(0, 1, 34) ** 1.15), 1700, 460, 0.32)
    for f, a in ((330, .22), (220, .22), (165, .16)): x += pulse(n, f * 2 ** (-1.5 * k ** 0.8), 0.125) * env(n, [(0, 0), (0.05, 1), (0.8, 0.8), (0.9, 0), (1.75, 0)]) * a
    a = pink(n); x += (bpf(a, 400, 5200) * (1 - k) + lp(a, 500) * k) * env(n, [(0, 0.8), (0.5, 0.7), (0.9, 0.35), (1.75, 0)]) * 0.9
    i = N(0.90); m = n - i; tt = T(m); x[i:] += np.sin(2 * np.pi * np.cumsum(98 * np.exp(-tt * 11) + 42) / SR) * np.exp(-tt / 0.15) * 1.8 + lp(noise(m), 380) * np.exp(-tt / 0.07) * 3.2 + metal(m, [270, 560, 980, 1700], 0.06, [.5, .4, .3, .2]) * 0.4
    return tail_out(peak_to(np.tanh(room(x, 0.6, 0.15) * 0.95), -1.2), 260)
def raid_loop():  # 낮게 우는 두 엔진 + 공기 + 얇은 네모파
    n = N(2.75); t = T(n); r = lambda f: round(f * 2.4) / 2.4; x = np.zeros(n)
    for f, a in ((r(61), .5), (r(91.6), .4), (r(122.3), .28)): x += lp(pulse(n, f, 0.25 + 0.08 * np.sin(2 * np.pi * (3 / 2.4) * t)) if False else pulse(n, f, 0.25), 900) * a
    w = pink(n); fl = lp(noise(n), 11, 2); x = x * (1 + 0.10 * np.sin(2 * np.pi * (14 / 2.4) * t)) + bpf(w, 180, 1500) * 0.75 * np.clip(1 + 0.25 * fl / np.std(fl), 0.4, 1.7) + bpf(w, 2200, 7000) * 0.22 + pulse(n, r(733), 0.125) * 0.020 * (1 + np.sin(2 * np.pi * (5 / 2.4) * t))
    return peak_to(np.tanh(loop(x, 2.4) * 0.9), -4.0)

# ---------- 배터리 과충전 ----------
def arc(n, f, jit=0.18, lo=900, hi=9500, body=0.5):  # 공기를 찢는 전기: 1초에 f번 (n개) 잘게 끊기는 지직 + 낮은 웅웅
    y = np.zeros(n); at = 0.0; L = N(0.006)
    while at < n - L - 2:
        c = noise(L) * np.exp(-T(L) / rng.uniform(0.0006, 0.0022)) * rng.uniform(0.35, 1.0); y[int(at):int(at) + L] += c; at += SR / max(20.0, f[int(at)] * (1 + jit * rng.standard_normal()))
    return bpf(y, lo, hi) + bpf(y, 140, 900) * body
def volt_charge():  # 코일이 우는 소리가 치솟고 지직거림이 빨라짐 → 0.85초에 뚝
    n = N(1.15); t = T(n); k = np.clip(t / 0.85, 0, 1); on = np.where(t < 0.85, 1, np.exp(-(t - 0.85) / 0.018)); f = 210 * (3300 / 210) ** (k ** 1.25); ph = 2 * np.pi * np.cumsum(f) / SR
    x = (np.sin(ph + 0.5 * np.sin(ph * 0.5)) * 0.40 + np.sin(2 * ph) * 0.13 + np.sin(0.5 * ph) * 0.22) * (0.25 + 0.75 * k) * (1 + 0.22 * np.sin(2 * np.pi * np.cumsum(18 + 42 * k) / SR)); x += arc(n, 26 + 170 * k ** 2) * (0.25 + 1.5 * k ** 1.5) * 1.5
    x += lp(gliss(n, 52 + 60 * k), 420) * (0.3 + 0.7 * k) * 0.8; x *= on * np.minimum(1, t / 0.02)
    for at, a in ((0.30, .5), (0.50, .7), (0.68, 1)): i = N(at); m = n - i; tt = T(m); x[i:] += bpf(noise(m), 700, 3200) * np.exp(-tt / 0.012) * a * 0.55 + np.sin(2 * np.pi * 620 * tt) * np.exp(-tt / 0.02) * a * 0.2  # (뚜껑이 뚝뚝 들리는 소리)
    return tail_out(peak_to(np.tanh(room(x, 0.4, 0.12) * 1.0), -1.8), 160)
def volt_go():  # 벼락처럼 '쩍' → 배를 치는 쿵 → 지지직 뻗으며 바람을 가르고 나감
    n = N(1.5); t = T(n); a = pink(n); x = noise(n) * np.exp(-t / 0.0022) * 1.5 + bpf(noise(n), 1500, 9000) * np.exp(-t / 0.020) * 1.4 + np.sin(2 * np.pi * np.cumsum(170 * np.exp(-t * 13) + 40) / SR) * np.exp(-t / 0.19) * 2.1
    x += arc(n, 240 * np.exp(-t * 2.4) + 60) * env(n, [(0, 2.6), (0.10, 1.8), (0.45, 0.7), (1.1, 0)]) + lp(a, 700) * env(n, [(0, 1), (0.08, 1.1), (0.5, 0.35), (1.5, 0)]) * 1.4 + bpf(a, 500, 5200) * env(n, [(0, 0), (0.12, 1.0), (0.4, 0.5), (1.5, 0)]) * 1.3
    f = 900 + 2300 * np.clip(t / 0.5, 0, 1); x += np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, [(0, 0), (0.08, 0.28), (0.5, 0.18), (1.1, 0)]); return tail_out(peak_to(np.tanh(room(x, 1.0, 0.2, 200, 6500) * 0.95), -0.8), 260)
def volt_loop():  # 한계를 넘어 도는 모터 + 쉬지 않고 지직거리는 전기 + 바람
    n = N(2.75); t = T(n); r = lambda f: round(f * 2.4) / 2.4; vib = 1 + 0.004 * np.sin(2 * np.pi * (12 / 2.4) * t); x = np.zeros(n)
    for f, a in ((r(388), .34), (r(776), .24), (r(1164), .15), (r(1552), .10), (r(2328), .05)): x += np.sin(2 * np.pi * np.cumsum(f * vib) / SR) * a
    x *= 1 + 0.18 * np.sin(2 * np.pi * r(97) * t); x += lp(gliss(n, np.full(n, r(97))), 600) * 0.30; b = lp(noise(n), 7, 2); x += arc(n, np.full(n, 118.0), 0.35) * np.clip(1 + 0.75 * b / np.std(b), 0.15, 2.6) * 1.05 + bpf(pink(n), 250, 2600) * 0.55
    return peak_to(np.tanh(loop(x, 2.4) * 0.85), -4.0)
def volt_zap():  # 굵은 번개가 건너뜀: 딱! 지지직 + 쇠가 떨림
    n = N(0.85); t = T(n); x = noise(n) * np.exp(-t / 0.0016) * 1.6 + bpf(noise(n), 1800, 10000) * np.exp(-t / 0.014) * 1.5 + np.sin(2 * np.pi * np.cumsum(210 * np.exp(-t * 18) + 58) / SR) * np.exp(-t / 0.09) * 1.5
    x += arc(n, 150 - 60 * np.clip(t / 0.5, 0, 1), 0.25) * env(n, [(0, 3.0), (0.05, 2.2), (0.24, 1.5), (0.30, 0.3), (0.38, 0.9), (0.55, 0), (0.85, 0)]) + metal(n, [410, 930, 1580, 2700], 0.07, [.4, .3, .25, .15]) * 0.35; return tail_out(peak_to(np.tanh(room(x, 0.5, 0.16)), -1.0), 180)
def volt_pop():  # 뚜껑이 펑 열리고 배터리가 튀어나옴 → 새는 가스 소리가 날카로워지고 배터리 경보음이 빨라짐 (0.5초 뒤 터짐)
    n = N(0.72); t = T(n); on = np.where(t < 0.5, 1, np.exp(-(t - 0.5) / 0.02)); x = np.sin(2 * np.pi * np.cumsum(260 * np.exp(-t * 26) + 95) / SR) * np.exp(-t / 0.05) * 1.6 + bpf(noise(n), 600, 4200) * np.exp(-t / 0.018) * 1.4 + metal(n, [520, 1180, 1990], 0.045, [.5, .35, .2]) * 0.4
    w = noise(n); k = np.clip(t / 0.5, 0, 1); x += (bpf(w, 1800, 6000) * (1 - k) + bpf(w, 3800, 11000) * k) * env(n, [(0, 0), (0.04, 0.5), (0.5, 1.15), (0.72, 1.15)]) * on * 0.9
    for at, L in ((0.06, .055), (0.17, .05), (0.265, .042), (0.345, .036), (0.41, .03), (0.462, .036)): i = N(at); m = N(L); tt = T(m); x[i:i + m] += (np.sin(2 * np.pi * 2730 * tt) * 0.6 + np.sin(2 * np.pi * 5460 * tt) * 0.12) * np.minimum(1, np.minimum(tt / 0.002, (L - tt) / 0.003)) * 0.55
    return tail_out(peak_to(np.tanh(room(x, 0.3, 0.1)), -1.5), 90)

ALL = {'volt-charge': volt_charge, 'volt-go': volt_go, 'volt-loop': volt_loop, 'volt-zap': volt_zap, 'volt-pop': volt_pop, 'raid-up': raid_up, 'raid-shot': raid_shot, 'raid-lock': raid_lock, 'raid-mis': raid_mis, 'raid-boom': raid_boom, 'raid-down': raid_down, 'raid-loop': raid_loop, 'rush-on': rush_on, 'rush-go': rush_go, 'rush-loop': rush_loop, 'rush-off': rush_off, 'rush-step': rush_step, 'eject-rev': eject_rev, 'c4-stick': c4_stick, 'c4-beep': c4_beep, 'eject-go': eject_go, 'eject-boom': eject_boom, 'eject-land': eject_land, 'ice-on': ice_on, 'ice-loop': ice_loop, 'ult-full': ult_full, 'fire-on': fire_on, 'fire-loop': fire_loop, 'throw-grab': throw_grab, 'throw-swing': throw_swing, 'throw-land': throw_land, 'herd-loop': herd_loop}
for name in want or ALL:
    x = ALL[name](); save(name, x); print(name, round(len(x) / SR, 2), 's', round(20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9), 1), 'dB')
