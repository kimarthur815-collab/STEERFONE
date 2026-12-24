# 쓰는 법: gcc -O3 -march=native -ffast-math -fopenmp boom3d.c -o boom3d -lm && EXPAN=98 KICK=3.8 R0=0.10 BUOY=1.9 CONF=3 TURB=5 RATE=8 COOL=0.95 SG=42 SGL=15 HEAVY=0.35 SOOT=1.9 DAMP=1.5 KE=14 ./boom3d a/big 1.6 8 48 && python3 bake.py a/big ../../assets/fx/boom.webp
# 낱장 48장 → 8×6 세 판을 세로로 쌓은 흑백 한 장: 위에서 비친 빛 · √(1−e^−불빛) · 가림
import glob, sys, numpy as np, cv2
pre, out = sys.argv[1], sys.argv[2]; CW, CH, NC, NR = 208, 184, 8, 6
def ld(p): b = open(p, 'rb').read(); w, h = np.frombuffer(b, np.int32, 2); return np.frombuffer(b, np.float32, offset=8).reshape(h, w, 4).copy()
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
fs = sorted(glob.glob(pre + '_*.f32')); assert len(fs) >= NC * NR
A = np.zeros((3, CH * NR, CW * NC), np.uint8); st = []
for i, p in enumerate(fs[:NC * NR]):
    a = ld(p); h, w = a.shape[:2]; y = 1 - (np.arange(h) + .5) / h; x = np.abs((np.arange(w) + .5) / w * 2 - 1); Y, X = np.meshgrid(y, x, indexing='ij')
    win = sm(1.0, .86, Y) * sm(1.0, .82, X); al = a[..., 3] * win; e = a[..., 2] * win; st.append((e.max(), np.quantile(e[a[..., 3] > .5], .5) if (a[..., 3] > .5).any() else 0))
    # 빈 자리의 빛 값은 둘레에서 번지게 (가장자리에 검은 테가 안 생기게)
    m = (a[..., 3] > .02).astype(np.float32); l = np.where(m > 0, 0.5 * (a[..., 0] + a[..., 1]), 0).astype(np.float32); ws = cv2.GaussianBlur(m, (0, 0), 6) + 1e-4; l = np.where(m > 0, l, cv2.GaussianBlur(l, (0, 0), 6) / ws)
    f = np.dstack([l, np.sqrt(1 - np.exp(-e)), al]).astype(np.float32); f = cv2.resize(f, (CW - 4, CH - 4), interpolation=cv2.INTER_AREA if w > CW else cv2.INTER_CUBIC).clip(0, 1); f = cv2.copyMakeBorder(f, 2, 2, 2, 2, cv2.BORDER_REPLICATE)
    r, c = divmod(i, NC); A[:, r * CH:(r + 1) * CH, c * CW:(c + 1) * CW] = np.moveaxis(f * 255 + .5, 2, 0).astype(np.uint8)
A = A.reshape(3 * CH * NR, CW * NC) # 위에서부터 빛 · 불빛 · 가림 (흑백 한 장)
print('불빛 최대·가운데값', [(round(float(a), 1), round(float(b), 2)) for a, b in st[::5]])
import os; cv2.imwrite(out, cv2.cvtColor(A, cv2.COLOR_GRAY2BGR), [cv2.IMWRITE_WEBP_QUALITY, int(sys.argv[3]) if len(sys.argv) > 3 else 80]); print(A.shape, os.path.getsize(out) // 1024, 'KB')
