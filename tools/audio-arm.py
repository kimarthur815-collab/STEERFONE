# 클래식 '로봇 팔'과 '변신' 소리 (v0.245, 직접 만든 소리 — 유료 도구 안 씀): python3 tools/audio-arm.py [이름…]  → audio/sfx/*.mp3
#   arm-fire 지붕이 철컥 열리며 팔이 서고(0.15초) 손이 펑 하고 나가며 쇠줄이 풀림 · arm-grab 쇠를 콱 움켜쥐고 팽팽해진 줄이 웅 떨림
#   arm-loop 줄을 감는 모터와 톱니 (반복 1.2초) · arm-back 줄이 다 감겨 손이 철컥 물리고 지붕이 닫힘
#   morph-on 로봇으로 일어서는 힘: 낮게 차오르다 0.845초에 두 발로 쿵 (v0.248 변신이 1.2초가 돼서 앞당김, 전엔 1.05초)
import sys, os
want = sys.argv[1:]; sys.argv = sys.argv[:1]
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(f'{HERE}/audio-ult.py').read().split('def ult_full()')[0].replace("sys.argv, want = sys.argv[:1], sys.argv[1:]", 'pass')  # (도우미만 빌려 씀)
exec(compile(src, 'ult', 'exec'))
src = open(f'{HERE}/audio-ult.py').read(); i = src.index('def metal('); j = src.index('def throw_grab()'); exec(compile(src[i:j], 'metal', 'exec'))
rng = np.random.default_rng(245)

def clack(n, at, f=1.0, a=1.0):  # 쇠붙이가 철컥 물림
    y = np.zeros(n); i = N(at); m = min(n - i, N(0.22)); t = T(m); y[i:i + m] = a * (noise(m) * np.exp(-t / 0.0018) * 0.9 + bpf(noise(m), 900 * f, 5200) * np.exp(-t / 0.011) * 1.1 + metal(m, [420 * f, 760 * f, 1310 * f, 2140 * f, 3320 * f], 0.035, [.5, .42, .34, .22, .12]) * 0.7 + np.sin(2 * np.pi * np.cumsum(190 * f * np.exp(-t * 30) + 70) / SR) * np.exp(-t / 0.03) * 0.9); return y
def servo(n, pts, amp):  # 힘을 쓰는 서보 모터: 음이 오르내림
    f = env(n, pts); ph = 2 * np.pi * np.cumsum(f) / SR; return (np.sin(ph) + 0.5 * np.sin(2 * ph + 0.6) + 0.32 * np.sin(3.01 * ph) + 0.16 * np.sin(6.03 * ph)) * env(n, amp)

def arm_fire():
    n = N(0.95); t = T(n); x = clack(n, 0.0, 1.15, 0.8) + clack(n, 0.055, 0.85, 0.6) + clack(n, 0.125, 1.0, 0.95)
    x += servo(n, [(0, 260), (0.13, 920), (0.2, 700), (0.95, 400)], [(0, 0), (0.02, 0.32), (0.13, 0.4), (0.18, 0), (0.95, 0)])
    i = N(0.15); m = n - i; q = T(m); x[i:] += np.sin(2 * np.pi * np.cumsum(170 * np.exp(-q * 17) + 48) / SR) * np.exp(-q / 0.085) * 1.9 + bpf(noise(m), 350, 3800) * np.exp(-q / 0.035) * 1.5 + noise(m) * np.exp(-q / 0.0025) * 1.1  # 펑
    z = 900 + 2600 * np.clip(q / 0.24, 0, 1); w = env(m, [(0, 0), (0.02, 0.9), (0.2, 1.0), (0.3, 0.35), (0.8, 0)])  # 쇠줄이 지이익 풀림: 촘촘한 톱니 소리가 빨라짐
    tick = np.zeros(m); at = 0.0
    while at < 0.42:
        k = N(at); L = N(0.004); c = noise(L) * np.exp(-T(L) / 0.0008); tick[k:k + L] += c[:max(0, min(L, m - k))]; at += 1 / (120 + 520 * min(1, at / 0.2))
    x[i:] += (bpf(tick, 1500, 9000) * 1.5 + np.sin(2 * np.pi * np.cumsum(z) / SR) * 0.10 + bpf(noise(m), 1400, 7000) * 0.22) * w
    return tail_out(peak_to(np.tanh(room(x, 0.4, 0.14) * 0.95), -1.2), 140)
def arm_grab():
    n = N(1.25); t = T(n); x = np.sin(2 * np.pi * np.cumsum(120 * np.exp(-t * 16) + 40) / SR) * np.exp(-t / 0.12) * 1.8 + noise(n) * np.exp(-t / 0.0022) * 1.2 + metal(n, [196, 331, 548, 811, 1240, 1893, 2710], 0.13, [.55, .5, .45, .34, .24, .15, .08]) * 0.8 + crunch(n, 0.0, 0.3, 40, 700, 5200) * 0.95
    x += clack(n, 0.04, 0.8, 0.8)
    # 팽팽해진 쇠줄: 낮은 현이 튕기며 음이 내려앉음
    i = N(0.05); m = n - i; q = T(m); f = 92 + 60 * np.exp(-q * 9); ph = 2 * np.pi * np.cumsum(f * (1 + 0.012 * np.sin(2 * np.pi * 11 * q))) / SR; s = sum(np.sin(k * ph * (1 + 0.0006 * k * k)) / k ** 0.9 * np.exp(-q * (2.2 + 1.5 * k)) for k in range(1, 12)); x[i:] += s * 0.62 * np.minimum(1, q / 0.004)
    return tail_out(peak_to(np.tanh(room(x, 0.8, 0.2) * 0.9), -1.0), 220)
def arm_loop():
    body = 1.2; n = N(body + 0.35); t = T(n); r = lambda f: round(f * body) / body; x = np.zeros(n)
    for f, a in ((r(310), .34), (r(620), .24), (r(935), .16), (r(1550), .08), (r(155), .3)): x += np.sin(2 * np.pi * f * t + 0.35 * np.sin(2 * np.pi * r(30) * t)) * a
    x *= 1 + 0.25 * np.sin(2 * np.pi * r(60) * t); at = 0.0; step = 1 / r(60)  # 톱니
    while at < body + 0.34:
        k = N(at); L = min(N(0.006), n - k); x[k:k + L] += noise(L) * np.exp(-T(L) / 0.0009) * 0.9; at += step
    x += bpf(pink(n), 300, 2400) * 0.35; return peak_to(np.tanh(loop(x, body) * 0.8), -4.0)
def arm_back():
    n = N(0.95); t = T(n); x = servo(n, [(0, 620), (0.26, 1500), (0.3, 500), (0.95, 240)], [(0, 0), (0.03, 0.22), (0.24, 0.34), (0.28, 0), (0.34, 0.2), (0.5, 0.18), (0.56, 0), (0.95, 0)]) + bpf(noise(n), 1600, 8000) * env(n, [(0, 0), (0.05, 0.2), (0.25, 0.45), (0.28, 0), (0.95, 0)])
    x += clack(n, 0.27, 0.85, 1.2) + clack(n, 0.315, 1.2, 0.5) + clack(n, 0.55, 0.7, 0.8); i = N(0.55); m = n - i; q = T(m); x[i:] += np.sin(2 * np.pi * np.cumsum(95 * np.exp(-q * 20) + 50) / SR) * np.exp(-q / 0.06) * 0.9
    return tail_out(peak_to(np.tanh(room(x, 0.35, 0.14)), -2.0), 120)
def morph_on():
    n = N(2.2); t = T(n); hit = 0.845; k = np.clip(t / hit, 0, 1); x = np.sin(2 * np.pi * np.cumsum(34 + 40 * k ** 2) / SR) * env(n, [(0, 0), (0.3, 0.5), (hit, 0.95), (hit + 0.05, 0), (2.2, 0)]) * 1.1 + lp(pink(n), 260) * env(n, [(0, 0), (0.5, 0.7), (hit, 1.4), (hit + 0.05, 0.2), (2.2, 0)])
    x += servo(n, [(0, 90), (0.35, 150), (0.5, 130), (hit, 330), (2.2, 80)], [(0, 0), (0.1, 0.3), (0.5, 0.34), (hit - 0.03, 0.5), (hit, 0), (2.2, 0)])
    for at, f, a in ((0.08, 1.2, .45), (0.2, .9, .5), (0.31, 1.35, .4), (0.43, 1.0, .55), (0.55, .8, .55), (0.66, 1.25, .5), (0.78, .95, .65), (0.9, .75, .7)): x += clack(n, at * hit / 1.05, f, a)  # 판이 차례로 물림
    i = N(hit); m = n - i; q = T(m); x[i:] += np.sin(2 * np.pi * np.cumsum(105 * np.exp(-q * 9) + 30) / SR) * np.exp(-q / 0.28) * 2.6 + lp(noise(m), 300) * np.exp(-q / 0.1) * 6 + metal(m, [131, 223, 361, 587, 911, 1480], 0.34, [.6, .5, .4, .28, .18, .1]) * 0.75 + crunch(m, 0.0, 0.6, 50, 400, 3600) * 0.9 + bpf(noise(m), 500, 4000) * env(m, [(0, 1), (0.1, 0.5), (0.6, 0.12), (1.3, 0)]) * 0.35
    return tail_out(peak_to(np.tanh(room(x, 1.3, 0.24, 160, 6000) * 0.85), -0.8), 350)

ALL = {'arm-fire': arm_fire, 'arm-grab': arm_grab, 'arm-loop': arm_loop, 'arm-back': arm_back, 'morph-on': morph_on}
for name in want or ALL:
    x = ALL[name](); save(name, x); print(name, round(len(x) / SR, 2), 's', round(20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9), 1), 'dB')
