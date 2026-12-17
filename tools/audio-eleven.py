# 일레븐랩스로 만든 효과음 다듬기 (v0.086 사용자 요청 "일레븐 랩스 커넥터 한걸로 부족한 오디오들 좀 만들어줘")
# 받은 파일: /tmp/sf/el/<이름>.mp3 (한 개) 또는 <이름>-1·2·3.mp3 (여러 개 → 고름) — 일레븐랩스 흐름 'STEERFONE 효과음' (eleven_text_to_sound_v3)
# 하는 일 (tools/audio-make.py와 같게): 모노 44.1kHz, 25Hz 밑 빼기, 앞 빈 소리 자르기, 끝 페이드, 크기 맞추기 → audio/sfx/<이름>.mp3
# 반복 소리(boost-loop)는 앞뒤로 0.25초씩 이어 붙임 (js/audio.js PAD·LOOP)
import numpy as np, subprocess, json, os, glob
SR = 44100
IN = '/tmp/sf/el'; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'audio', 'sfx')
def load(p):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-af', 'highpass=f=25:poles=2', '-f', 's16le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768
def fade(x, fin=0.003, fout=0.05):
    x = x.copy(); a = int(fin * SR); b = min(len(x) // 2, int(fout * SR))
    if a: x[:a] *= np.linspace(0, 1, a) ** 2
    if b: x[-b:] *= np.linspace(1, 0, b) ** 2
    return x
def env(x, w=0.005):
    k = max(1, int(w * SR)); return np.sqrt(np.convolve(x ** 2, np.ones(k) / k, 'same'))
def onset(x, thr_db=-38, back=0.004):
    e = env(x) ; k = int(np.argmax(e > 10 ** (thr_db / 20) * np.max(e) / 10 ** (-0 / 20) * 1.0)) if np.max(e) > 0 else 0
    return max(0, k - int(back * SR))
def tail(x, thr_db=-50):  # 끝 빈 소리 자르기
    e = env(x, 0.02); idx = np.where(e > np.max(e) * 10 ** (thr_db / 20))[0]
    return x[:idx[-1] + int(0.02 * SR)] if len(idx) else x
def peak_to(x, db): return x * (10 ** (db / 20) / (np.max(np.abs(x)) + 1e-12))
def rms_to(x, db): return x * (10 ** (db / 20) / (np.sqrt(np.mean(x ** 2)) + 1e-12))
def pad(y, p=0.25):
    k = int(p * SR); return np.concatenate([y[-k:], y, y[:k]])
def save(name, x):
    x = np.clip(x, -1, 1); wav = f'/tmp/sf/el/_{name}.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', wav], input=(x * 32767).astype(np.int16).tobytes(), check=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', '128k',
                    '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '1', os.path.join(OUT, f'{name}.mp3')], check=True)
# 여러 개 받은 것 고르기 (들어 볼 수 없어서 소리 모양으로): 펑·틱은 가장 짧고 날카로운 것, 변신은 철컥이 가장 많은 것, 평가음은 가장 밝은 것
def crest(x):
    x = x[onset(x):][:int(0.3 * SR)]; return np.max(np.abs(x)) / (np.sqrt(np.mean(x ** 2)) + 1e-9)
def clicks(x):
    e = env(x, 0.004); thr = np.max(e) * 0.25; above = e > thr
    return int(np.sum(above[1:] & ~above[:-1]))
def bright(x):
    x = x[onset(x):][:int(0.4 * SR)]; f = np.abs(np.fft.rfft(x)); fr = np.fft.rfftfreq(len(x), 1 / SR)
    return float(np.sum(f * fr) / (np.sum(f) + 1e-9))
PICK = {'exhaust-pop': crest, 'score-tick': crest, 'transform': clicks, 'drift-rate': bright}
info = {}
def get(name):
    one = f'{IN}/{name}.mp3'
    if os.path.exists(one): return load(one)
    takes = sorted(glob.glob(f'{IN}/{name}-*.mp3')); xs = [load(p) for p in takes]; sc = [PICK[name](x) for x in xs]
    i = int(np.argmax(sc)); info[name + '-take'] = {'files': [os.path.basename(p) for p in takes], 'score': [round(v, 2) for v in sc], 'pick': os.path.basename(takes[i])}
    return xs[i]
def one(name, peak=-1.5, fout=0.08, cut=None):
    x = get(name); x = x[onset(x):]; x = tail(x)
    if cut: x = x[:int(cut * SR)]
    x = peak_to(fade(x, 0.003, fout), peak); save(name, x); info[name] = round(len(x) / SR, 3)
one('boost-start', -2.0, 0.25)
one('exhaust-pop', -1.0, 0.06)
one('jump-air', -3.0, 0.4)
one('jump-land', -1.0, 0.12)
one('splash', -1.5, 0.3)
one('transform', -1.5, 0.15)
one('robot-step', -1.0, 0.1)
one('stomp', -1.0, 0.15)
one('explosion', -0.5, 0.5)
one('firework', -1.5, 0.4)
one('score-tick', -3.0, 0.03, 0.12)
one('score-hit', -1.5, 0.15)
one('score-win', -1.5, 0.35)
one('drift-rate', -2.0, 0.12)
one('slowmo', -2.0, 0.3)
# 부스트 동안 (반복): 일레븐랩스가 이음매 없게 만든 2초 → 크기 출렁임만 조금 펴고 앞뒤 0.25초
x = get('boost-loop'); n = int(round(2.0 * SR)); y = x[:n] if len(x) >= n else x
save('boost-loop', rms_to(pad(y), -18)); info['boost-loop'] = round(len(y) / SR, 4)
print(json.dumps(info, indent=1, ensure_ascii=False))
