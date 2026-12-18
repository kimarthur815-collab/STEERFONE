#!/usr/bin/env python3
"""모래 먼지·모래 줄기 그림 만들기 (v0.118): assets/fx/sand.webp (1024×512, 256짜리 8칸)
  윗줄 4칸 = 먼지 덩이 (부피 있는 구름을 빛으로 훑어 구운 것), 아랫줄 = 모래 줄기 3칸 + 굵은 알갱이 1칸 (가로 = 날아가는 쪽)
  R·G 빛이 오른쪽·위에서 올 때 더 밝은 정도 (0.5 = 같음) · B 밝기 · A 짙기 (쓰는 곳 js/env/sand.js)
준비: pip install numpy scipy pillow
실행: python3 tools/sand-tex.py [나갈 파일 = assets/fx/sand.webp]
"""
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as ndi
OUT = sys.argv[1] if len(sys.argv) > 1 else 'assets/fx/sand.webp'
N, NZ = 256, 160
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def noise3(seed, lo, hi, beta=2.4):
    """잡음 덩어리 (평균 0, 표준편차 1): 크기 lo~hi (상자 하나에 물결 몇 번)"""
    r = np.random.default_rng(seed)
    f = np.fft.rfftn(r.standard_normal((NZ, N, N)).astype(np.float32))
    kz = np.fft.fftfreq(NZ)[:, None, None] * NZ; ky = np.fft.fftfreq(N)[None, :, None] * N; kx = np.fft.rfftfreq(N)[None, None, :] * N
    k = np.sqrt((kz * N / NZ * 0.625) ** 2 + ky ** 2 + kx ** 2).astype(np.float32); k[0, 0, 0] = 1
    amp = k ** (-beta / 2) * ss(lo * 0.6, lo, k) * (1 - ss(hi, hi * 1.4, k)); amp[0, 0, 0] = 0
    o = np.fft.irfftn(f * amp, s=(NZ, N, N), axes=(0, 1, 2)).astype(np.float32)
    return (o - o.mean()) / (o.std() + 1e-9)

def puff(seed, soft, sigma, lobes):
    r = np.random.default_rng(seed)
    zz, yy, xx = np.meshgrid(np.linspace(-0.625, 0.625, NZ, dtype=np.float32), np.linspace(1, -1, N, dtype=np.float32), np.linspace(-1, 1, N, dtype=np.float32), indexing='ij')
    w = [noise3(seed * 10 + i, 1, 4) * 0.055 for i in range(3)]
    X, Y, Z = xx + w[0], yy + w[1], zz * 1.25 + w[2]
    s = None; K = 0.1 # 둥근 덩이 여러 개를 부드럽게 이어 붙임
    for i in range(lobes):
        a = r.uniform(0, 6.283); q = 0.5 * np.sqrt(r.random()); c = (np.cos(a) * q, np.sin(a) * q * 0.85, r.uniform(-0.3, 0.3)); R = r.uniform(0.22, 0.4) * (1.15 - q)
        d = np.sqrt((X - c[0]) ** 2 + (Y - c[1]) ** 2 + (Z - c[2]) ** 2) - R
        e = np.exp(-d / K); s = e if s is None else s + e
    sdf = -K * np.log(s + 1e-9)
    bil = lambda sd, lo, hi: np.abs(noise3(seed * 10 + sd, lo, hi)) - 0.8 # 뭉게뭉게 (둥근 혹 + 잔 골)
    sdf -= 0.1 * bil(4, 3, 6) + 0.062 * bil(5, 6, 13) + 0.032 * bil(6, 13, 28) + 0.016 * bil(7, 28, 64)
    den = ss(0, soft, -sdf + soft * 0.35) * (0.62 + 0.38 * ss(-1.2, 1.2, noise3(seed * 10 + 8, 2, 9)))
    edge = np.sqrt(xx ** 2 + yy ** 2 + (zz * 1.3) ** 2)
    den *= 1 - ss(0.84, 0.98, edge)
    dx = 2.0 / N; dz = 1.25 / NZ
    tv = np.cumsum(den[::-1], axis=0)[::-1] * dz * sigma # 보는 쪽(+z)에서 거기까지
    A = 1 - np.exp(-den.sum(0) * dz * sigma)
    W = np.exp(-(tv - den * dz * sigma * 0.5)) * (1 - np.exp(-den * dz * sigma)); WS = W.sum(0)
    def lit(axis, flip, d):
        a = den[(slice(None),) * axis + (slice(None, None, -1),)] if flip else den
        t = np.cumsum(a, axis=axis); t = t[(slice(None),) * axis + (slice(None, None, -1),)] if flip else t
        t = t * d * sigma * 0.85
        T = 0.56 * np.exp(-t) + 0.3 * np.exp(-0.32 * t) + 0.14 * np.exp(-0.09 * t) # 한 번 + 여러 번 흩어진 빛
        return (W * T).sum(0)
    L = dict(r=lit(2, True, dx), l=lit(2, False, dx), u=lit(1, False, dx), d=lit(1, True, dx), f=lit(0, True, dz), b=lit(0, False, dz))
    b = lambda v: ndi.gaussian_filter(v, 3.0) # 옅은 가장자리 값은 둘레에서 (검은 테 안 생기게)
    k = ss(0.0, 0.1, A)
    C = {q: k * v / np.maximum(WS, 1e-4) + (1 - k) * b(v) / np.maximum(b(WS), 1e-5) for q, v in L.items()}
    far = A < 2e-4
    for q in C: C[q] = np.where(far, np.median(C[q][A > 0.3]), np.clip(C[q], 0, 1))
    return A, C

def grains(seed, n, rad, sx, sy, strands, haze, long):
    """모래 줄기: 가로(날아가는 쪽)로 이어진 실 몇 가닥 + 흩어진 알갱이. long: 알갱이가 날아가는 쪽으로 늘어진 정도 (달리는 카메라에서 본 것처럼)"""
    r = np.random.default_rng(seed); M = N * 2
    al = np.zeros((M, M), np.float32); br = np.full((M, M), 0.8, np.float32)
    st = [(r.normal(0, sy * 0.8), r.normal(0, 0.14), r.uniform(0.012, 0.05), r.uniform(-0.2, 0.2)) for _ in range(strands)]
    for _ in range(n):
        an = 0.0
        if strands and r.random() < 0.68:
            y0, k, w, x0 = st[r.integers(strands)]; x = x0 + r.normal(0, sx); y = y0 + k * x + r.normal(0, w); an = np.arctan(k)
        else: x = r.normal(0, sx * 1.1); y = r.normal(0, sy * 1.15)
        q = np.hypot(x / 0.47, y / 0.47)
        if q > 0.93: continue
        R = (rad[0] + (rad[1] - rad[0]) * r.random() ** 2.6) * 2; ex = r.uniform(long[0], long[1]); Rx = R * ex
        px, py = (x + 0.5) * M, (0.5 - y) * M; e, f = int(Rx + 3), int(R + 3 + Rx * 0.25)
        x0i, y0i = int(px) - e, int(py) - f
        if x0i < 0 or y0i < 0 or x0i + 2 * e + 1 > M or y0i + 2 * f + 1 > M: continue
        yy, xx = np.mgrid[y0i:y0i + 2 * f + 1, x0i:x0i + 2 * e + 1]
        an += r.normal(0, 0.06); u = ((xx - px) * np.cos(an) - (yy - py) * np.sin(an)) / ex; v = (xx - px) * np.sin(an) + (yy - py) * np.cos(an)
        d = np.hypot(u, v); a = (1 - ss(R * 0.35, R + 0.8, d)) * r.uniform(0.55, 1) * (1 - ss(0.7, 0.93, q)) # 끝으로 갈수록 옅게
        sl = (slice(y0i, y0i + 2 * f + 1), slice(x0i, x0i + 2 * e + 1))
        br[sl] = br[sl] * (1 - a) + a * np.clip(r.normal(0.78, 0.18), 0.35, 1.0); al[sl] = 1 - (1 - al[sl]) * (1 - a)
    al = al.reshape(N, 2, N, 2).mean((1, 3)); br = br.reshape(N, 2, N, 2).mean((1, 3))
    if haze: # 눈에 안 보이게 고운 모래
        h = ndi.gaussian_filter(al, (5, 12)); al = 1 - (1 - al) * (1 - np.clip(h * haze, 0, 0.75))
        yy, xx = np.mgrid[0:N, 0:N] / (N - 1) - 0.5; al *= 1 - ss(0.4, 0.49, np.hypot(xx, yy))
    return al, br

atlas = np.zeros((N * 2, N * 4, 4), np.float32); atlas[..., 0:2] = 0.5; atlas[..., 2] = 0.5
fit = []
for i, (seed, soft, sigma, lobes) in enumerate([(3, 0.1, 8.0, 17), (8, 0.13, 7.0, 15), (14, 0.2, 5.0, 14), (21, 0.28, 3.8, 12)]):
    A, C = puff(seed, soft, sigma, lobes)
    m = (C['r'] + C['l'] + C['u'] + C['d']) / 4; gx = (C['r'] - C['l']) / 2; gy = (C['u'] - C['d']) / 2
    s = A > 0.05; fit.append(np.stack([m[s], A[s], C['f'][s], C['b'][s]]))
    print(i, 'A max %.2f mean %.2f | m %.2f..%.2f | gx sd %.3f gy sd %.3f max %.2f | front %.2f back %.2f' % (A.max(), A.mean(), m[s].min(), m[s].max(), gx[s].std(), gy[s].std(), np.abs(gy[s]).max(), C['f'][s].mean(), C['b'][s].mean()))
    c = atlas[0:N, i * N:(i + 1) * N]; c[..., 0] = 0.5 + gx; c[..., 1] = 0.5 + gy; c[..., 2] = m; c[..., 3] = A
F = np.concatenate(fit, 1); m, a, f, b = F
X = np.stack([np.ones_like(m), m, a, m * a], 1)
for nm, y in (('front', f), ('back', b)):
    k, *_ = np.linalg.lstsq(X, y, rcond=None); e = y - X @ k; print(nm, '= %.3f %+.3f m %+.3f a %+.3f m a  (오차 %.3f)' % (*k, e.std()))
for i, g in enumerate([(31, 1300, (0.7, 2.2), 0.19, 0.12, 15, 0.9, (2, 5)), (32, 760, (0.8, 2.9), 0.2, 0.14, 12, 0.7, (2, 5)), (33, 360, (0.9, 3.0), 0.21, 0.16, 8, 0.5, (1.8, 4.5)), (34, 46, (1.0, 2.9), 0.2, 0.19, 0, 0, (1.3, 2.8))]):
    al, br = grains(*g); c = atlas[N:, i * N:(i + 1) * N]; c[..., 2] = br; c[..., 3] = al
    print('g', i, 'A max %.2f mean %.3f' % (al.max(), al.mean()))
im = Image.fromarray((np.clip(atlas, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
os.makedirs(os.path.dirname(OUT) or '.', exist_ok=True)
im.save(OUT, quality=88, alpha_quality=90, method=6, exact=True) if OUT.endswith('.webp') else im.save(OUT)
print(OUT, os.path.getsize(OUT) // 1024, 'KB')
