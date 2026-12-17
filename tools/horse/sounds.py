# 말 소리 다듬기 (v0.097): 일레븐랩스 흐름 'STEERFONE 효과음'에서 받은 /tmp/sf/el/horse-*.mp3 → audio/sfx (모노 44.1kHz, 25Hz 밑 빼기, 필요한 자리만 자름, 크기 맞춤)
import numpy as np, subprocess, os
SR = 44100; IN = '/tmp/sf/el'; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'audio', 'sfx')
def load(n):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{IN}/{n}.mp3', '-ac', '1', '-ar', str(SR), '-af', 'highpass=f=25:poles=2', '-f', 's16le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(r, np.int16).astype(float) / 32768
def cut(x, a, b, fi=0.002, fo=0.04):
    y = x[int(a * SR):int(b * SR)].copy(); i, o = int(fi * SR), int(fo * SR); y[:i] *= np.linspace(0, 1, i); y[-o:] *= np.linspace(1, 0, o) ** 2; return y
def save(n, y, db):
    y = y * 10 ** (db / 20) / np.abs(y).max()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k', '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '1', f'{OUT}/{n}.mp3'],
                   input=(y * 32767).astype(np.int16).tobytes(), check=True); print(n, round(len(y) / SR, 2))
save('horse-step', cut(load('horse-step-1'), .325, .46), -3)
save('horse-step-b', cut(load('horse-step-2'), 0, .14, .0005), -3.5)
save('horse-step-soft', cut(load('horse-step-soft'), .75, 1.0, .004, .12), -2.5)
save('horse-neigh', cut(load('horse-neigh'), .08, 1.86, .02, .12), -2)
save('horse-snort', cut(load('horse-snort'), .53, 1.1, .01, .12), -3)
x = load('horse-fall'); a = cut(x, 1.1, 1.45, .004, .12); b = cut(x, 1.66, 2.96, .1, .25) # 쿵 → 사이 빈 곳을 줄이고 → 끌리는 소리
k = int(.23 * SR); y = np.zeros(k + len(b)); y[:len(a)] += a; y[k:] += b; save('horse-fall', y, -1)
