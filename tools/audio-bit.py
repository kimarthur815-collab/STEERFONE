# 8비트 소리 (v0.163): 옛날 게임기처럼 사각파·삼각파·잡음만으로 직접 만듦 (가져온 소리 없음)
#   bit-loop 엔진 (앞뒤 0.25초 이어 붙인 1초 반복) · bit-on 켜는 소리 · bit-shift 변속 · bit-hit 네모가 흩어짐 · bit-back 돌아와 붙음 · bit-drop 네모 하나 떨어짐 · bit-glitch 글리치 · bit-boom 터짐 · bit-build 다시 쌓임 · bit-cont 컨티뉴
# 실행: python3 tools/audio-bit.py → audio/sfx/bit-*.mp3
import numpy as np, wave, subprocess, os
SR = 44100; rng = np.random.default_rng(8); HERE = os.path.dirname(os.path.abspath(__file__)); OUT = '/tmp/audbit'; os.makedirs(OUT, exist_ok=True)
def save(name, x, db):
    x = x * 10 ** (db / 20) / np.max(np.abs(x)); w = wave.open(f'{OUT}/{name}.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype(np.int16).tobytes()); w.close()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{OUT}/{name}.wav', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '96k', '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '1', f'{HERE}/../audio/sfx/{name}.mp3'], check=True)
OS = 4  # 네 배로 만들어 줄임 (사각파가 지글거리지 않게)
def down(x): x = x[:len(x) // OS * OS].reshape(-1, OS); return x.mean(1)
def pulse(f, n, duty=.5, ph0=0.): # f: 수 또는 배열(Hz)
    f = np.broadcast_to(np.repeat(np.atleast_1d(f), OS) if np.size(f) > 1 else np.full(n * OS, float(f)), n * OS); ph = (ph0 + np.cumsum(f) / (SR * OS)) % 1; return down(np.where(ph < duty, 1., -1.))
def tri(f, n): # 게임기 삼각파: 16계단
    f = np.broadcast_to(np.repeat(np.atleast_1d(f), OS) if np.size(f) > 1 else np.full(n * OS, float(f)), n * OS); ph = (np.cumsum(f) / (SR * OS)) % 1; return down(np.round((4 * np.abs(ph - .5) - 1) * 7.5) / 7.5)
def noise(rate, n, short=False): # 잡음 한 칸을 rate(Hz)로 늘임 (short: 쇳소리 나는 짧은 잡음)
    m = int(n * rate / SR) + 4 if np.size(rate) == 1 else n; src = rng.choice([-1., 1.], 93 if short else max(m, 4000)); ph = np.cumsum(np.broadcast_to(rate, n)) / SR; return src[ph.astype(int) % len(src)]
env = lambda n, a, d: np.minimum(1, np.arange(n) / max(1, a * SR)) * np.exp(-np.arange(n) / SR / d)
step = lambda x, fps=60: np.repeat(x[::int(SR / fps)], int(SR / fps))[:len(x)] if len(x) else x # 크기를 1초에 60번만 바꿈 (옛날 게임기처럼 계단)
def put(buf, at, x): i = int(at * SR); buf[i:i + len(x)] += x[:max(0, len(buf) - i)]
# 엔진: 낮은 사각파 둘(살짝 어긋난 폭) + 삼각파 + 잡음 톡톡. 1초에 딱 맞는 수만 써서 이음매 없음
n = SR; t = np.arange(n) / SR; f0 = 96
lfo = np.where(np.sin(2 * np.pi * 24 * t) > 0, 1., .62)
x = .5 * pulse(f0, n, .25) * lfo + .34 * pulse(f0 * 1.5, n, .5) * lfo[::-1] + .5 * tri(f0 / 2, n) + .15 * noise(6000, n, True) * (np.sin(2 * np.pi * 48 * t) > .55)
p = int(.25 * SR); save('bit-loop', np.concatenate([x[-p:], x, x[:p]]), -7)
# 켤 때: 도-솔-도 딩동 + 낮은 부릉
n = int(.62 * SR); z = np.zeros(n)
for k, (at, f, l) in enumerate([(0, 523.25, .07), (.07, 784, .07), (.14, 1046.5, .3)]): m = int(l * SR); put(z, at, .5 * pulse(f, m, .25) * step(env(m, .002, .14)))
m = int(.4 * SR); put(z, .16, .5 * pulse(np.linspace(60, 130, m), m, .5) * step(env(m, .02, .2))); save('bit-on', z, -6)
# 변속: 짧게 두 칸
n = int(.1 * SR); z = np.zeros(n); put(z, 0, pulse(330, int(.035 * SR), .25)); put(z, .035, pulse(494, int(.05 * SR), .25) * env(int(.05 * SR), .001, .03)); save('bit-shift', z, -9)
# 흩어짐: 잡음 쾅 + 위로 튀는 음이 우수수
n = int(.75 * SR); z = np.zeros(n); m = int(.22 * SR); put(z, 0, 1.0 * noise(np.linspace(9000, 1400, m), m) * step(env(m, .001, .07))); put(z, 0, .8 * tri(np.linspace(190, 45, m), m) * env(m, .001, .09))
at = .03
for k in range(15): m = int(.045 * SR); f = [1568, 1318, 1760, 1175, 1976, 988][k % 6] * (1 - .035 * k) * (1 + .1 * rng.standard_normal()); put(z, at, .3 * (1 - k / 19) * pulse(f, m, [.125, .25, .5][k % 3]) * env(m, .001, .02)); at += .03 + .004 * k
save('bit-hit', z, -3)
# 돌아와 붙음: 착착착 점점 높게 → 딱
n = int(.72 * SR); z = np.zeros(n); sc = [392, 440, 523.25, 587.3, 659.3, 784, 880, 1046.5, 1174.7, 1318.5]
for k, f in enumerate(sc): m = int(.05 * SR); at = .42 * (k / 9) ** .8; put(z, at, .4 * pulse(f, m, .25) * step(env(m, .001, .028))); put(z, at, .2 * noise(12000, int(.012 * SR)))
m = int(.2 * SR); put(z, .47, .55 * pulse(1568, m, .25) * step(env(m, .001, .07)) + .4 * tri(392, m) * env(m, .001, .06)); save('bit-back', z, -5)
# 네모 하나 떨어짐: 또록
n = int(.2 * SR); z = np.zeros(n)
for at, f in [(0, 880), (.05, 587), (.1, 740)]: m = int(.06 * SR); put(z, at, pulse(f, m, .125) * env(m, .001, .022))
save('bit-drop', z, -8)
# 글리치: 끊기며 치솟는 음 + 지직 → 나타날 때 띵
n = int(.7 * SR); z = np.zeros(n); m = int(.34 * SR); k = np.arange(m); f = np.repeat(np.array([180, 720, 240, 960, 320, 1280, 427, 1707, 570, 2276, 760, 3000]), int(np.ceil(m / 12)))[:m]
put(z, 0, .55 * pulse(f, m, .25) * np.where((k // int(.0142 * SR)) % 3 == 2, .25, 1)); put(z, 0, .35 * noise(np.linspace(3000, 14000, m), m, True) * np.linspace(.9, .3, m)); m = int(.3 * SR)
for d, f in [(0, 1046.5), (.045, 1568)]: put(z, .345 + d, .5 * pulse(f, m, .25) * step(env(m, .001, .08)))
put(z, .345, .6 * tri(np.linspace(160, 70, m), m) * env(m, .001, .07)); save('bit-glitch', z, -4)
# 터짐: 길게 내려가는 잡음 + 낮은 쿵 + 떨어지는 음
n = int(1.5 * SR); z = np.zeros(n); m = int(1.3 * SR); put(z, 0, noise(np.geomspace(11000, 500, m), m) * step(env(m, .001, .3), 30)); m = int(.6 * SR); put(z, 0, 1.1 * tri(np.geomspace(150, 28, m), m) * env(m, .001, .25))
for k in range(9): m = int(.06 * SR); put(z, .2 + k * .07, .32 * pulse(880 * .84 ** k, m, .5) * env(m, .001, .04))
save('bit-boom', z, -2)
# 다시 쌓임: 낮은 데서 높은 데로 두 손가락 차르륵 → 완성 화음
n = int(1.35 * SR); z = np.zeros(n); L = [196, 247, 294, 392, 494, 587, 784, 988, 1175, 1568, 1976, 2349]
for k in range(24): m = int(.045 * SR); f = L[k // 2] * (1 if k % 2 == 0 else 1.5); put(z, .03 + k * .034, .34 * pulse(f, m, .25) * env(m, .001, .03)); put(z, .03 + k * .034, .12 * noise(13000, int(.01 * SR)))
m = int(.42 * SR)
for f, d in [(784, .25), (988, .25), (1175, .5)]: put(z, .88, .3 * pulse(f, m, d) * step(env(m, .002, .15)))
put(z, .88, .5 * tri(196, m) * step(env(m, .002, .15))); save('bit-build', z, -4)
# 컨티뉴: 짧은 세 음 (내가 지은 가락)
n = int(.85 * SR); z = np.zeros(n)
for at, f, l in [(0, 587.3, .1), (.1, 587.3, .05), (.15, 880, .12), (.27, 784, .08), (.35, 1174.7, .4)]: m = int(l * SR * 1.15); put(z, at, .42 * pulse(f, m, .25) * step(env(m, .002, .22))); put(z, at, .42 * tri(f / 4, m) * env(m, .002, .2)); put(z, at, .22 * pulse(f * .749, m, .5) * step(env(m, .002, .16)))
save('bit-cont', z, -4)
