# 오토바이 게임용 모델 1단계: 사용자가 트리포로 만든 빨간 스포츠 바이크 (490만 삼각형, 부품 30개) → 게임 부품으로 나눔
# 실행: python3 tools/bike/prep.py red_sport_motorcycle_3d_model.glb 작업폴더  →  node pack.mjs low 작업폴더 → python3 bake.py 작업폴더 → node pack.mjs glb 작업폴더 assets/bike
# 하는 일: 앞 −z · 오른쪽 +x로 돌리고 길이 2.1m로 · 몸통에 붙어 나온 앞 흙받이·옆 덮개(빨간 곳)를 떼고 · 앞바퀴 오른쪽 원판을 캘리퍼에서 뗌 ·
#          빨간 칠인 정도(게임에서 자리 색으로 물들일 곳, 금색 포크·뒷등은 빼고)를 재고, 연료통의 뭉개진 글자 자국 지움
import json, struct, io, sys, os
import numpy as np
from PIL import Image
from scipy import ndimage
IN, OUT = sys.argv[1:3]
SC = 2.1
d = open(IN, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); B = memoryview(d)[28 + n:]
T = {5126: 'f4', 5125: 'u4', 5123: 'u2'}; C = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; return np.frombuffer(B, T[a['componentType']], a['count'] * C[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1)
v = j['bufferViews'][j['images'][0]['bufferView']]; tex = np.asarray(Image.open(io.BytesIO(bytes(B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]))).convert('RGB')).astype('f4') / 255
W = tex.shape[0]
def redness(c):
    r, g, b = np.moveaxis(c, -1, 0); mx = np.maximum(g, b); r1 = np.maximum(r, 1e-3)
    return np.clip(((r - mx) / r1 - .14) / .4, 0, 1) * np.clip(r / .16, 0, 1) * np.clip(1 - ((g - b) / r1 - .1) * 6, 0, 1)
PARTS = {'wheel_f': [6, 12, 14, 18, 27], 'wheel_r': [13, 4], 'steer': [9, 19, 5, 8, 1, 15, 25], 'hood': [10], 'mirror_l': [22], 'mirror_r': [21], 'bumperR': [20], 'skirt_r': [16]}
of = {k: n for n, l in PARTS.items() for k in l}
out = {}; notint = np.zeros((W, W), bool); badge = np.zeros((W, W), bool)
def mark(M, U, I):  # 삼각형이 덮는 텍셀 (가운데·꼭짓점·변 가운데)
    u = U[I]
    for w in ((1, 1, 1), (1, 0, 0), (0, 1, 0), (0, 0, 1), (1, 1, 0), (0, 1, 1), (1, 0, 1)):
        w = np.array(w, 'f4') / sum(w); q = np.einsum('k,tkc->tc', w, u); M[np.clip(q[:, 1] * W, 0, W - 1).astype(int), np.clip(q[:, 0] * W, 0, W - 1).astype(int)] = True
def put(name, P, U, N, I):
    if not len(I): return
    u, inv = np.unique(I, return_inverse=True); q = P[u] * [-SC, SC, -SC]; m = N[u] * [-1, 1, -1]
    out.setdefault(name, []).append((q.astype('f4'), m.astype('f4'), U[u].astype('f4'), inv.reshape(-1, 3).astype('u4')))
def vote(I, inv, lab, n):  # 들쭉날쭉한 경계 다듬기: 이웃 삼각형 다수결
    J = inv[I]; nv = inv.max() + 1; k = lab.max() + 1
    for _ in range(n):
        s = np.zeros((nv, k), 'f4')
        for c in range(3): np.add.at(s, (J[:, c], lab), 1)
        s /= s.sum(1, keepdims=True) + 1e-9; lab = s[J].sum(1).argmax(1)
    return lab
for nd in j['nodes']:
    if 'mesh' not in nd: continue
    k = int(nd['name'].split('_')[-1]); p = j['meshes'][nd['mesh']]['primitives'][0]; P = acc(p['attributes']['POSITION']); U = acc(p['attributes']['TEXCOORD_0']); I = acc(p['indices']).reshape(-1, 3).astype(np.int64)
    _, inv = np.unique(P, axis=0, return_inverse=True); inv = inv.ravel()
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); s = np.zeros((inv.max() + 1, 3))
    for c in range(3): np.add.at(s, inv[I[:, c]], fn)
    G = s / (np.linalg.norm(s, axis=1, keepdims=True) + 1e-12); J3 = inv[I]; fa = np.linalg.norm(fn, axis=1)  # 잔물결 없애기: 꺾인 모서리는 두고 같은 쪽을 보는 이웃끼리 방향을 고르게
    for _ in range(24):
        f_ = G[J3].mean(1); f_ /= np.linalg.norm(f_, axis=1, keepdims=True) + 1e-12; s = G * 1e-9
        for c in range(3):
            w = np.clip((f_ * G[J3[:, c]]).sum(1) - .9, 0, .1) * fa
            for q in range(3): s[:, q] += np.bincount(J3[:, c], w * f_[:, q], len(G))
        G = s / (np.linalg.norm(s, axis=1, keepdims=True) + 1e-20)
    N = G[inv]
    if k == 13:  # 뒤 타이어: 흙받이에 가려진 위쪽이 망가져 나옴 → 멀쩡한 아래 반쪽을 반 바퀴 돌려 채움
        keep = np.sin(np.arctan2(P[I][..., 1].mean(1) - .158, P[I][..., 2].mean(1) + .342) - np.radians(5)) < 0; I = I[keep]; o = len(P)
        P = np.concatenate([P, P * [1, -1, -1] + [0, .316, -.684]]).astype('f4'); N = np.concatenate([N, N * [1, -1, -1]]); U = np.concatenate([U, U]); I = np.concatenate([I, I + o])
    c = P[I].mean(1); x, y, z = c.T; ax = np.abs(x); uc = U[I].mean(1); col = tex[np.clip(uc[:, 1] * W, 0, W - 1).astype(int), np.clip(uc[:, 0] * W, 0, W - 1).astype(int)]
    if k in (23, 16, 11, 9, 19, 12, 4, 6, 13): mark(notint, U, I)  # 뒷등·배기통·포크·바퀴엔 칠이 없음
    if k == 0:
        zb = np.interp(y, [.19, .207, .228, .26, .295, .325], [.196, .1945, .203, .2225, .25, .262])
        fender = (y < .325) & (z > zb) & (ax < .078)
        rd = redness(col)
        door = ~fender & (rd > .3) & (ax > .042) & (z > -.16) & (y < .375 + (z + .05) * .18) & (z < .30 + (.41 - y) * .85)
        lab = np.where(fender, 1, np.where(door, np.where(x > 0, 2, 3), 0)); lab = vote(I, inv, lab, 25); lab = np.where(fender, 1, np.where(lab == 1, 0, lab))
        tank = (y > .4) & (z > -.07) & (z < .18); bad = (rd < .97) & tank & (ax > .055) & (y > .42) & (y < .462) & (z > .085) & (z < .127); mark(badge, U, I[bad]); print('글자 자국 삼각형', bad.sum())
        for q, nm in enumerate(['body', 'splitter', 'door_l', 'door_r']): put(nm, P, U, N, I[lab == q]); print(nm, (lab == q).sum())
    elif k == 1:
        disc = (x > -.0475) & (np.hypot(y - .149, z - .352) < .0795); put('wheel_f', P, U, N, I[disc]); put('steer', P, U, N, I[~disc])
    else: put(of.get(k, 'body'), P, U, N, I)
os.makedirs(OUT, exist_ok=True)
# 부품마다: 같은 자리 점을 합친 그물(줄이기용 P·N·I) + 색을 옮길 때 쓸 점(삼각형 가운데: 자리·방향·색·칠)
badge = ndimage.binary_dilation(badge, iterations=7); m = redness(tex); m[ndimage.binary_dilation(notint, iterations=2)] = 0
good = ~badge & (m > .8); w = ndimage.gaussian_filter(good.astype('f4'), 14); t2 = np.stack([ndimage.gaussian_filter(tex[..., c] * good, 14) / np.maximum(w, 1e-4) for c in range(3)], -1)
sb = ndimage.gaussian_filter(badge.astype('f4'), 2)[..., None]; tex = tex * (1 - sb) + t2 * sb; m = np.maximum(m, sb[..., 0])
r = tex[..., 0]; gray = np.clip(r * 1.05, 0, 1); rgba = np.concatenate([tex + (gray[..., None] - tex) * m[..., None], m[..., None]], -1)
for nm, l in out.items():
    o = 0; J = []; S = []
    for (q, n_, u, i) in l:
        J.append(i + o); o += len(q); uc = u[i].mean(1); px = np.clip((uc * W).astype(int), 0, W - 1)
        nn = n_[i].mean(1); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9; S.append(np.concatenate([q[i].mean(1), nn, rgba[px[:, 1], px[:, 0]]], 1).astype('f4'))
    P = np.concatenate([e[0] for e in l]); N = np.concatenate([e[1] for e in l]); I = np.concatenate(J).astype(np.int64)
    u, ix, inv = np.unique(P, axis=0, return_index=True, return_inverse=True); I = inv.ravel()[I]; I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    u.astype('f4').tofile(f'{OUT}/{nm}.P'); N[ix].astype('f4').tofile(f'{OUT}/{nm}.N'); I.astype('u4').tofile(f'{OUT}/{nm}.I'); np.save(f'{OUT}/{nm}.S.npy', np.concatenate(S))
    print(nm, u.min(0).round(3), u.max(0).round(3), len(I))
