# 쓰는 법 (tools/eject 에서): 폭발을 3D로 계산하고(boom3d.c, 약 8분) 낱장마다 잔 소용돌이를 얹어 그린 뒤(boomren.c, 약 5분) 한 장으로 모음
#   F="-O3 -march=native -ffast-math -fopenmp"; gcc $F boom3d.c -o boom3d -lm && gcc $F boomren.c -o boomren -lm && mkdir -p a
#   BW=176 BH=152 BD=146 TOT=3.4 GAM=1.8 EXPAN=92 KICK=3.8 R0=0.10 BUOY=1.9 CONF=5 TURB=7 RATE=7 COOL=0.80 SG=42 SGL=15 HEAVY=0.35 SOOT=2.0 DAMP=1.5 FC=3.4 ./boom3d a/s 0.85 8 64
#   for f in $(seq 0 63); do KE=0.16 NEXP=1.0 MOT=0.3 AMP=0.8 ./boomren a/s $f 1056 912 a/d; done
#   python3 bake.py a/d ../../assets/fx/boom.webp ../../assets/fx/boom-s.webp   → 맨 끝에 나오는 배율 표를 js/ult/boom.js BOOM.sc 에
# 낱장 64장 × 세 판(비친 빛 · 달궈진 정도 · 가림) → 12×16칸 흑백 한 장. 낱장마다 불덩이 크기에 맞춰 잘라 담음 (작을 때도 또렷하게, 사이 장은 커지는 만큼 맞춰 섞임)
import glob, sys, os, numpy as np, cv2
pre, out, small = sys.argv[1], sys.argv[2], sys.argv[3]; CW, CH, NC, N = 288, 244, 12, 64; BW, BH = 1.76, 1.52; ASP = CH / CW; TMAX = 1.68; PADC = 3
def ld(p): b = open(p, 'rb').read(); w, h = np.frombuffer(b, np.int32, 2); return np.frombuffer(b, np.float32, offset=8).reshape(h, w, 4).copy()
fs = [f'{pre}_{i:03d}.f32' for i in range(N)]; ims = [ld(p) for p in fs]; H, W = ims[0].shape[:2]
# 담을 크기: 가로 s (1 = 100칸)
need = []
for a in ims:
    m = (a[..., 3] > 0.03) | (a[..., 2] > 0.02); xs = np.where(m.any(0))[0]; ys = np.where(m.any(1))[0]
    hw = max(W / 2 - xs[0], xs[-1] + 1 - W / 2) / W * BW if len(xs) else 0.05; hh = (H - ys[0]) / H * BH if len(ys) else 0.05; need.append(max(2 * hw * 1.07, hh * 1.07 / ASP))
s = np.maximum.accumulate(np.array(need)); k = np.exp(-0.5 * (np.arange(-6, 7) / 2.2) ** 2); k /= k.sum(); sm = np.convolve(np.pad(s, 6, mode='edge'), k, 'valid'); sm = np.maximum.accumulate(np.maximum(sm, s)); s = sm
A = np.zeros((3 * N // NC * CH, NC * CW), np.uint8); st = []
for i, a in enumerate(ims):
    w = s[i] / BW * W; h = s[i] * ASP / BH * H; iw, ih = CW - 2 * PADC, CH - 2 * PADC; M = np.float32([[w / iw, 0, W / 2 - w / 2 + 0.5 * w / iw - 0.5], [0, h / ih, H - h + 0.5 * h / ih - 0.5]])
    al = a[..., 3]; E = a[..., 2]; m = (al > 0.02).astype(np.float32); L = 0.66 * a[..., 0] + 0.34 * a[..., 1]; g = max(2.0, W / 140); ws = cv2.GaussianBlur(m, (0, 0), g) + 1e-4; L = np.where(m > 0, L, cv2.GaussianBlur(L * m, (0, 0), g) / ws)
    T = np.clip(E, 0, 8) ** 0.25 / TMAX; f = np.dstack([L, T, al]).astype(np.float32); q = max(w / iw, 1.0); f = cv2.GaussianBlur(f, (0, 0), 0.42 * q) if q > 1.15 else f
    c = cv2.warpAffine(f, M, (iw, ih), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_CONSTANT); c = cv2.copyMakeBorder(c, PADC, PADC, PADC, PADC, cv2.BORDER_REPLICATE)
    for d in range(3): r, q2 = divmod(i + d * N, NC); A[r * CH:(r + 1) * CH, q2 * CW:(q2 + 1) * CW] = np.clip(c[..., d] * 255 + 0.5, 0, 255).astype(np.uint8)
    st.append((round(float(E.max()), 2), round(float(al.max()), 2)))
Q = int(os.environ.get('Q', 80)); cv2.imwrite(out, cv2.cvtColor(A, cv2.COLOR_GRAY2BGR), [cv2.IMWRITE_WEBP_QUALITY, Q]); B = cv2.resize(A, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA); cv2.imwrite(small, cv2.cvtColor(B, cv2.COLOR_GRAY2BGR), [cv2.IMWRITE_WEBP_QUALITY, Q])
print(A.shape, os.path.getsize(out) // 1024, 'KB', B.shape, os.path.getsize(small) // 1024, 'KB', st[::8]); print('sc: [' + ', '.join(f'{x:.3f}' for x in s) + ']')
