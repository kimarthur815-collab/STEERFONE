# 쓰는 법: gcc -O3 -march=native -ffast-math -fopenmp fire3d.c -o fire3d -lm && EK=12 ./fire3d a/big 1.25 9 76 55 2 14 1.8 1.0 0.9 0.31 0.75 && python3 bake.py a/big ../../assets/fx/fire.webp
# 낱장 76장 → 이어지는 64장 (끝 12장은 처음과 섞음) → 8×8 한 장. 값 = √(불의 세기)
import glob, sys, numpy as np, cv2
pre, out = sys.argv[1], sys.argv[2]; CW, CH = 128, 208
f = [cv2.imread(p, cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535 for p in sorted(glob.glob(pre + '_*.pgm'))]
N, X = 64, len(f) - 64
fr = [f[i + X] for i in range(N)]
for i in range(N - X, N): w = (i - (N - X) + 1) / (X + 1); w = w * w * (3 - 2 * w); fr[i] = fr[i] * (1 - w) + f[i - (N - X)] * w
h, w = fr[0].shape
y = 1 - (np.arange(h) + 0.5) / h; x = (np.arange(w) + 0.5) / w * 2 - 1
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
Y, Xg = np.meshgrid(y, x, indexing='ij')
win = sm(1.0, 0.9, Y) * sm(1.0, 0.82, np.abs(Xg))
base = sm(0.0, 0.075, Y) ; wide = np.clip(0.62 + 2.2 * Y, 0, 1)  # 바닥 판은 옅게, 밑동은 좁게
win *= 0.12 + 0.88 * base; win *= sm(wide + 0.12, wide - 0.28, np.abs(Xg))
A = np.zeros((CH * 8, CW * 8), np.float32)
for i, im in enumerate(fr):
    im = im * win; im = cv2.resize(im, (CW - 4, CH - 4), interpolation=cv2.INTER_AREA if h > CH else cv2.INTER_CUBIC).clip(0, 1); im = cv2.copyMakeBorder(im, 2, 2, 2, 2, cv2.BORDER_CONSTANT)
    r, c = divmod(i, 8); A[r * CH:(r + 1) * CH, c * CW:(c + 1) * CW] = im
m = np.quantile(A[A > 0.02], 0.995); A = (A / m).clip(0, 1); print('max', m, A.shape, A.mean())
g = (np.sqrt(A) * 255 + 0.5).astype(np.uint8)
cv2.imwrite(out, cv2.cvtColor(g, cv2.COLOR_GRAY2BGR), [cv2.IMWRITE_WEBP_QUALITY, 75])
