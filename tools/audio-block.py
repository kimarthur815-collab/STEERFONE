# 네모 세상 소리: 옛날 게임기처럼 사각파·삼각파·잡음만으로 직접 만듦 (가져온 소리 없음, 가락도 직접 지음)
#   coin 동전 (이어 먹으면 게임이 한 음씩 높여 틂) · pad-go 부스트 발판 · stage 스테이지 문
# 실행: python3 tools/audio-block.py → audio/sfx/{coin,pad-go,stage}.mp3
import os, re, numpy as np
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'audio-bit.py'), encoding='utf8').read()
exec(src[:src.index('# 엔진:')].replace("__file__", repr(os.path.abspath(__file__)))) # 같은 악기를 씀 (save·pulse·tri·noise·env·step·put)
# 동전: 솔 → 높은 레 → 솔 세 음이 아주 짧게 + 반짝이는 꼬리
n = int(.42 * SR); z = np.zeros(n)
for at, f, l, d in [(0, 1568, .035, .25), (.035, 1174.7 * 2, .04, .25), (.075, 1568 * 2, .3, .5)]: m = int(l * SR); put(z, at, .5 * pulse(f, m, d) * step(env(m, .001, .075 if l > .1 else .06)))
m = int(.24 * SR); put(z, .09, .22 * tri(784, m) * env(m, .001, .07)); put(z, .08, .10 * pulse(1568 * 4, m, .125) * step(env(m, .001, .05))); save('coin', z, -6)
# 부스트 발판: 낮은 데서 치솟는 음 + 바람 가르는 잡음 + 두 음 번쩍
n = int(.8 * SR); z = np.zeros(n); m = int(.42 * SR); k = np.arange(m)
f = np.repeat(np.geomspace(130, 1040, 14), int(np.ceil(m / 14)))[:m]; put(z, 0, .5 * pulse(f, m, .25) * np.where((k // int(.012 * SR)) % 4 == 3, .5, 1) * np.linspace(1, .65, m)); put(z, 0, .5 * tri(np.geomspace(65, 520, m), m))
put(z, .02, .42 * noise(np.geomspace(1800, 15000, int(.6 * SR)), int(.6 * SR)) * step(env(int(.6 * SR), .05, .22)))
for d, f, w in [(.30, 1046.5, .25), (.36, 1568, .25)]: m = int(.34 * SR); put(z, d, .34 * pulse(f, m, w) * step(env(m, .002, .12)))
save('pad-go', z, -4)
# 스테이지 문: 도·미·솔·시 빠르게 올라가 높은 도 화음 (경쾌한 팡파르, 1.3초)
n = int(1.35 * SR); z = np.zeros(n)
for i, f in enumerate([523.25, 659.3, 784, 987.8, 784, 987.8, 1174.7]): m = int(.075 * SR); put(z, i * .062, .42 * pulse(f, m, .25) * env(m, .001, .06)); put(z, i * .062, .3 * tri(f / 2, m) * env(m, .001, .06))
m = int(.85 * SR)
for f, d, g in [(1046.5, .25, .4), (1318.5, .25, .3), (1568, .5, .26)]: v = 1 + .006 * np.sin(2 * np.pi * 6.5 * np.arange(m) / SR) * np.minimum(1, np.arange(m) / (.2 * SR)); put(z, .44, g * pulse(f * v, m, d) * step(env(m, .002, .32)))
put(z, .44, .55 * tri(261.6, m) * step(env(m, .002, .3)));
for at in (0, .124, .248, .44): m = int(.05 * SR); put(z, at, .3 * noise(9000, m) * env(m, .001, .018))
save('stage', z, -5)
