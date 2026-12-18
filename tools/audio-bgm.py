#!/usr/bin/env python3
"""맵 배경 음악 다듬기 (v0.148 사용자 요청 "맵마다 음악 넣기")
받은 파일: /tmp/sf/bgm/<맵>.mp3 (일레븐랩스 eleven_music_v2_5, 60초, 연주곡)
하는 일: 스테레오 44.1kHz, 끝의 페이드아웃 앞에서 박자가 처음과 맞는 곳을 찾아 반복 길이로 하고 그 뒤 2초를 처음에 겹쳐 섞음 (반복이 끊기지 않게),
소리 크기를 Sunstruck Drive와 같게 (게임 '배경 음량' 50% = 예전 크기), 128kbps mp3 → audio/bgm/<맵>.mp3
쓰는 법: python3 tools/audio-bgm.py coast circuit winter"""
import json, os, subprocess, sys
import numpy as np

SR = 44100
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
IN = '/tmp/sf/bgm'
OUT = os.path.join(ROOT, 'audio', 'bgm')
XF = 2.0  # 끝과 처음을 겹치는 초
# 곡 끝의 페이드아웃이 시작되기 전 (초, 받은 파일을 1초씩 재서 정함). 반복 끝점은 이 앞 6초 안에서 박자가 처음과 가장 잘 맞는 곳
END = {'coast': 60.0, 'circuit': 55.0, 'winter': 56.0}


def load(p):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '2', '-ar', str(SR), '-af', 'highpass=f=25:poles=2', '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float64).reshape(-1, 2) / 32768


def loudness(p):  # 통합 소리 크기 (LUFS)
    r = subprocess.run(['ffmpeg', '-v', 'info', '-i', p, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(json.loads(r[r.rindex('{'):])['input_i'])


HOP = 512


def flux(x):  # 박자 찾기용: 소리 결이 새로 생기는 정도 (스펙트럼 변화, 512샘플마다)
    m = x.mean(1); n = 2048; win = np.hanning(n)
    fr = np.lib.stride_tricks.sliding_window_view(m, n)[::HOP] * win
    S = np.log1p(100 * np.abs(np.fft.rfft(fr, axis=1)))
    d = np.maximum(0, np.diff(S, axis=0)).sum(1)
    d = d - np.convolve(d, np.ones(43) / 43, 'same')  # 천천히 바뀌는 크기는 빼고 박자만
    return d


def best_end(x, end_s):
    """반복 끝점 L: 곡 처음 6초와 L부터 6초의 박자 무늬가 가장 닮은 곳 (끝 앞 8초 안에서).
    그러면 L 뒤 2초를 처음 2초에 겹쳐 섞어도 박자가 같은 자리에서 만남"""
    o = flux(x); w = int(6 * SR / HOP); ref = o[:w]
    hi = min(int((end_s - XF) * SR / HOP), len(o) - w)  # L 뒤 XF초도 페이드 전이어야 함
    best, be = -9, hi
    for L in range(hi - int(8 * SR / HOP), hi + 1):
        c = o[L:L + w]
        v = float(np.dot(c, ref) / (np.linalg.norm(c) * np.linalg.norm(ref) + 1e-9))
        if v > best: best, be = v, L
    return be * HOP, best


def loop(x, end_s):
    """0~L을 반복. 처음 XF초에는 L 뒤의 원래 흐름을 겹쳐 서서히 넘겨, 끝(L) → 처음(0)이 원래 곡처럼 이어짐"""
    L, score = best_end(x, end_s)
    print(f'  반복 길이 {L / SR:.2f}s (박자 맞음 {score:.2f})')
    k = int(XF * SR)
    t = np.linspace(0, 1, k)[:, None]
    out = x[:L].copy()
    out[:k] = x[L:L + k] * np.cos(t * np.pi / 2) + x[:k] * np.sin(t * np.pi / 2)  # 같은 세기로 바꿔 넘김
    return out


def main(names):
    os.makedirs(OUT, exist_ok=True)
    target = loudness(os.path.join(ROOT, 'audio', 'sunstruck-drive.mp3'))
    for n in names:
        x = loop(load(os.path.join(IN, f'{n}.mp3')), END.get(n, 60.0))
        wav = os.path.join(IN, f'_{n}.wav')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', wav],
                       input=(np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes(), check=True)
        g = target - loudness(wav)
        out = os.path.join(OUT, f'{n}.mp3')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', f'volume={g:.2f}dB,alimiter=limit=0.95:level=false',
                        '-codec:a', 'libmp3lame', '-b:a', '128k', out], check=True)
        print(f'{n}: {len(x) / SR:.1f}s, {g:+.1f}dB, {os.path.getsize(out) // 1024}KB')


if __name__ == '__main__':
    main(sys.argv[1:] or ['coast', 'circuit', 'winter'])
