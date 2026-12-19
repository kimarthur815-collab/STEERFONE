# 오토바이 모델 2단계: 줄인 모양(pack.mjs low)에 UV를 새로 펴고(xatlas), 원래 490만 삼각형의 색·방향을 그림 두 장(color 알파 = 칠, normal)에 옮김
import sys, numpy as np, xatlas
from PIL import Image
from scipy.spatial import cKDTree
from scipy import ndimage
D = sys.argv[1]; S = 2048
PARTS = ['body', 'steer', 'splitter', 'door_l', 'door_r', 'hood', 'mirror_l', 'mirror_r', 'skirt_r', 'bumperR', 'wheel_f', 'wheel_r']
rd = lambda n, k, t, c: np.fromfile(f'{D}/{n}.{k}', t).reshape(-1, c)
at = xatlas.Atlas(); M = {}
for n in PARTS:
    P, N, I = rd(n, 'lP', 'f4', 3), rd(n, 'lN', 'f4', 3), rd(n, 'lI', 'u4', 3); M[n] = (P, N, I); at.add_mesh(P, I, N)
co = xatlas.ChartOptions(); co.max_iterations = 2; co.max_cost = 3.0; co.normal_deviation_weight = 1.2; co.normal_seam_weight = 1.0
po = xatlas.PackOptions(); po.resolution = S; po.padding = 3; po.bilinear = True; po.create_image = False
at.generate(co, po); print('그림', at.width, at.height, '조각', at.chart_count, '장', at.atlas_count)
col = np.zeros((S, S, 4), 'f4'); nor = np.zeros((S, S, 3), 'f4'); cov = np.zeros((S, S), bool)
k = S / max(at.width, at.height)
for q, n in enumerate(PARTS):
    P, N, I = M[n]; vm, J, uv = at[q]; P, N = P[vm], N[vm]; N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9); J = J.astype(np.int64)
    uv = uv * [at.width, at.height] * k / S if uv.max() <= 1.001 else uv * k / S
    P.astype('f4').tofile(f'{D}/{n}.uP'); N.astype('f4').tofile(f'{D}/{n}.uN'); uv.astype('f4').tofile(f'{D}/{n}.uU'); J.astype('u4').tofile(f'{D}/{n}.uI')
    X, Y, Q, NN, TT, BB = [], [], [], [], [], []
    for a, b, c in J:
        t = uv[[a, b, c]] * S - .5; x0, y0 = np.floor(t.min(0)).astype(int); x1, y1 = np.ceil(t.max(0)).astype(int)
        e1, e2 = t[1] - t[0], t[2] - t[0]; det = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(det) < 1e-9: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); dx, dy = gx - t[0, 0], gy - t[0, 1]
        w1 = (dx * e2[1] - dy * e2[0]) / det; w2 = (dy * e1[0] - dx * e1[1]) / det; eps = 1.0 / max(1, np.sqrt(abs(det)))
        m = (w1 >= -eps) & (w2 >= -eps) & (w1 + w2 <= 1 + eps) & (gx >= 0) & (gy >= 0) & (gx < S) & (gy < S)
        if not m.any(): continue
        w1, w2 = w1[m], w2[m]; w0 = 1 - w1 - w2; p = P[[a, b, c]]; d1, d2 = p[1] - p[0], p[2] - p[0]
        T = (d1 * e2[1] - d2 * e1[1]) / det; Bt = (d2 * e1[0] - d1 * e2[0]) / det; l = len(w1)
        X.append(gx[m]); Y.append(gy[m]); Q.append(w0[:, None] * p[0] + w1[:, None] * p[1] + w2[:, None] * p[2]); NN.append(w0[:, None] * N[a] + w1[:, None] * N[b] + w2[:, None] * N[c]); TT.append(np.broadcast_to(T, (l, 3))); BB.append(np.broadcast_to(Bt, (l, 3)))
    X, Y, Q, NN, TT, BB = map(np.concatenate, (X, Y, Q, NN, TT, BB)); NN /= np.linalg.norm(NN, axis=1, keepdims=True) + 1e-9
    H = np.load(f'{D}/{n}.S.npy'); d, i = cKDTree(H[:, :3]).query(Q, 12, workers=-1)
    f = np.einsum('kqc,kc->kq', H[i, 3:6], NN); w = np.clip(f + .1, 0, 1) ** 2 / (d ** 2 + (.0007) ** 2); w[:, 0] += 1e-6  # 같은 쪽을 보는 가까운 점만 (얇은 판의 뒷면 색이 안 섞이게)
    w /= w.sum(1, keepdims=True); c = np.einsum('kq,kqc->kc', w, H[i, 6:10]); h = np.einsum('kq,kqc->kc', w, H[i, 3:6]); h /= np.linalg.norm(h, axis=1, keepdims=True) + 1e-9
    T = TT - NN * np.einsum('kc,kc->k', TT, NN)[:, None]; T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12; Bt = BB - NN * np.einsum('kc,kc->k', BB, NN)[:, None]; Bt /= np.linalg.norm(Bt, axis=1, keepdims=True) + 1e-12
    t = np.stack([np.einsum('kc,kc->k', h, T), np.einsum('kc,kc->k', h, Bt), np.clip(np.einsum('kc,kc->k', h, NN), .15, 1)], 1); t /= np.linalg.norm(t, axis=1, keepdims=True)
    col[Y, X] = c; nor[Y, X] = t; cov[Y, X] = True; print(n, '점', len(vm), '칸', len(X))
_, (iy, ix) = ndimage.distance_transform_edt(~cov, return_indices=True); col = col[iy, ix]; nor = nor[iy, ix]
col[..., 3] = (40 + 215 * np.clip(col[..., 3], 0, 1)) / 255  # (알파 0이면 압축이 색을 버려서 40부터)
Image.fromarray((np.clip(col, 0, 1) * 255 + .5).astype('u1'), 'RGBA').save(f'{D}/color.png'); Image.fromarray(((nor * .5 + .5) * 255 + .5).astype('u1'), 'RGB').save(f'{D}/normal.png'); print('채움', cov.mean().round(3))
