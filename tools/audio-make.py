# 받은 효과음 다듬기 (v0.030): 모노 44.1kHz, 25Hz 밑 웅웅 소리 빼기, 앞뒤 빈 소리 자르기, 끝 페이드, 크기 맞추기,
# 반복 소리(엔진·타이어·바람)는 끝과 처음을 겹쳐 이음매 없이 + 앞뒤로 0.25초씩 이어 붙여 둠 (mp3 앞 지연이 있어도 이음매가 안 생기게)
import numpy as np, wave, subprocess, json
SR = 44100
def load(i):
    w = wave.open(f'/tmp/aud/in/f{i}.wav'); return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768
def hp(x, fc=25):  # 1차 고역 통과 두 번
    a = np.exp(-2 * np.pi * fc / SR)
    for _ in range(2):
        y = np.zeros_like(x); prev_x = prev_y = 0.0
        for n in range(len(x)):  # (짧은 파일이라 그냥 돌림)
            prev_y = a * (prev_y + x[n] - prev_x); prev_x = x[n]; y[n] = prev_y
        x = y
    return x
def fade(x, fin=0.005, fout=0.05):
    x = x.copy(); a = int(fin * SR); b = int(fout * SR)
    if a: x[:a] *= np.linspace(0, 1, a) ** 2
    if b: x[-b:] *= np.linspace(1, 0, b) ** 2
    return x
def onset(x, thr_db=-40, back=0.01):
    env = np.convolve(x ** 2, np.ones(441) / 441, 'same'); k = np.argmax(env > 10 ** (thr_db / 10)); return max(0, k - int(back * SR))
def peak_to(x, db): return x * (10 ** (db / 20) / (np.max(np.abs(x)) + 1e-12))
def rms_to(x, db): return x * (10 ** (db / 20) / (np.sqrt(np.mean(x ** 2)) + 1e-12))
def flatten(x, win):  # 크기 출렁임 펴기 (반복할 때 울컥거리지 않게)
    k = int(win * SR); env = np.sqrt(np.convolve(x ** 2, np.ones(k) / k, 'same')) + 1e-6
    return x / env * np.mean(env)
def loop(body, xf):
    n = int(xf * SR); L = len(body) - n; y = body[:L].copy(); t = np.linspace(0, 1, n)
    y[:n] = body[:n] * np.sqrt(t) + body[L:L + n] * np.sqrt(1 - t)
    return y
def pad(y, p=0.25):
    k = int(p * SR); return np.concatenate([y[-k:], y, y[:k]])
def save(name, x):
    x = np.clip(x, -1, 1); w = wave.open(f'/tmp/aud/out/{name}.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((x * 32767).astype(np.int16).tobytes()); w.close()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'/tmp/aud/out/{name}.wav', '-ac', '1', '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', '128k',
                    '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '1', f'/home/claude/steerfone/audio/sfx/{name}.mp3'], check=True)
info = {}
# 1 엔진 시동·부릉 (한 번)
x = hp(load(1)); x = x[onset(x, -45):]; x = x[:int(4.6 * SR)]; save('engine-start', peak_to(fade(x, 0.004, 0.8), -1.5)); info['engine-start'] = len(x) / SR
# 엔진 계속 (반복)
x = hp(load(7)); y = loop(x[int(2.0 * SR):int(10.5 * SR)], 0.5); save('engine-loop', rms_to(pad(y), -18)); info['engine-loop'] = len(y) / SR
# 2 타이어 끼익 (반복)
x = hp(load(2)); b = flatten(x[int(0.30 * SR):int(0.92 * SR)], 0.05); y = loop(b, 0.12); save('tire-loop', rms_to(pad(y), -18)); info['tire-loop'] = len(y) / SR
# 4 바람 (반복)
x = hp(load(3)); b = flatten(x[int(0.4 * SR):int(2.6 * SR)], 0.25); y = loop(b, 0.3); save('wind-loop', rms_to(pad(y), -18)); info['wind-loop'] = len(y) / SR
# 8 차끼리 충돌
x = hp(load(4)); x = x[onset(x, -35, 0.005):]; save('crash', peak_to(fade(x, 0.002, 0.4), -1.0)); info['crash'] = len(x) / SR
# 12 출발 신호: 짧은 삐(불 하나) + 긴 삐(GO)
x = hp(load(5)); b = x[:int(0.95 * SR)]; b = b[onset(b, -40, 0.003):]; save('start-beep', peak_to(fade(b, 0.002, 0.2), -3)); info['start-beep'] = len(b) / SR
g = x[int(3.9 * SR):int(5.4 * SR)]; g = g[onset(g, -40, 0.003):]; save('start-go', peak_to(fade(g, 0.002, 0.3), -3)); info['start-go'] = len(g) / SR
# 13 완주·한 바퀴
x = hp(load(6)); x = x[onset(x, -45):]; save('finish', peak_to(fade(x, 0.004, 0.4), -2)); info['finish'] = len(x) / SR
# 옆 차 지나감 (가장 클 때가 몇 초인지 적어 둠 — 차가 바로 옆을 지날 때 맞춰 틂)
x = hp(load(8)); x = x[int(0.25 * SR):]; env = np.convolve(x ** 2, np.ones(2205) / 2205, 'same')
save('pass-by', peak_to(fade(x, 0.03, 0.3), -1.5)); info['pass-by'] = len(x) / SR; info['pass-by-peak'] = float(np.argmax(env) / SR)
print(json.dumps(info, indent=1))
