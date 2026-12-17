// 클래식 차를 또렷하게 (v0.084 사용자 "클래식 자동차 너무 AI라서 뭉개진 느낌 — 다듬어줘" → '텍스처·모양 또렷하게' + '뭉개진 부품 새로 만들기')
// 실행: node tools/classic-crisp.mjs assets/classic/car-tripo.glb assets/classic/car.glb
//   (car-tripo.glb = tools/tripo-prep.mjs 결과 그대로. 이 결과 car.glb가 미리보기, tools/tripo-game.mjs가 게임 모양을 만듦)
// 하는 일
//   1) 유리 텍스처 섬 가장자리: 트리포 텍스처는 섬(UV 조각) 둘레가 1~2화소 하얗게 번져 있어, 줄인 게임 모양에서 가장자리를 집으면
//      유리에 흰 조각이 보임 → 유리만 섬 둘레 2화소를 안쪽 색으로 바꾸고, 섬 밖도 가까운 섬 색으로 채움
//      (흰 판은 그대로 — 판 틈 선이 섬 가장자리에 그려져 있어 바꾸면 들쭉날쭉해짐)
//   2) 바퀴 4개 (타이어 + 5스포크 휠 + 브레이크 디스크)를 새 3D 모양으로 (트리포 바퀴 11조각을 뺌)
//   3) 그릴: 은색 테 + 가로 바 2개 + 벌집 망 (트리포 그릴 5조각과 가운데 뭉개진 엠블럼을 뺌)
//   4) 뒷등: 원래 등 위에 5mm 띄운 새 렌즈 (모양은 원래 등 붉은 곳, 왼쪽·오른쪽 같게) + 또렷한 그림 (붉은 렌즈 + 가장자리 따라 빛 띠 + 가운데 맑은 띠)
//      (v0.085 사용자 "앞 LED등은 전이 더 나은 것 같은데" → 앞등은 원래 트리포 앞등 그대로. "왼쪽 LED등이 오른쪽보다 약간 검은 부분" →
//       왼쪽 앞등(35) 텍스처를 오른쪽 앞등(53)을 거울로 비춘 것으로: 35 겉면 점마다 거울 자리에서 가장 가까운 53 겉면의 색)
// 좌표: 게임 좌표(앞 +x, 위 +y, 오른쪽 +z, 미터)에서 만들고 트리포 좌표로 바꿔 넣음 (js/classic/tripo.js partsOf와 같은 맞춤)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, quantize, meshopt, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { carFair, FAIR_PARTS } from './tripo-normals.mjs';

const [,, IN, OUT] = process.argv;
if (!IN || !OUT) { console.log('node tools/classic-crisp.mjs car-tripo.glb car.glb'); process.exit(1); }
const LENGTH = 4.5; // js/classic/classic.js CLASSIC.carLength
const DROP = { wheel: [2, 3, 4, 5, 6, 8, 11, 16, 22, 40, 44], grille: [18, 34, 37, 38, 39] };
// 새 부품 번호 (js/classic/classic.js CAR · js/classic/game.js DMG_PARTS 와 맞춤)
const NEW = { tire: { fl: 70, fr: 72, rl: 74, rr: 76 }, rim: { fl: 71, fr: 73, rl: 75, rr: 77 }, grille: 78, grilleBack: 79, tail: { l: 82, r: 83 } }; // (80·81 앞등 렌즈는 v0.085에 뺌)
const WHEEL = { R: 0.3195, W: 0.245, rim: 0.222, x: { f: 1.3435, r: -1.315 }, z: 0.8625, seg: 12 }; // 반지름·폭·휠 반지름, 앞·뒤 축 자리, 가운데에서 옆, 4분의 1 바퀴마다 조각
const BADGE = { y: [0.932, 1.09], ref: [0.11, 0.22], step: 0.004, back: -0.1 }; // 엠블럼 자국 자리: 높이(m)·가운데에서 옆(안쪽까지 메우고, 바깥쪽 색을 본보기로)·높이 칸·뒤를 보는 면
const LAMP = { lift: 0.005, cell: 0.006, fine: 0.0015, smooth: 12, skirt: 0.007 };

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(IN);
await doc.transform(dequantize());
const R = doc.getRoot(), buffer = R.listBuffers()[0];
const num = (name) => +name.replace(/\D+/g, '');
const nodes = new Map(R.listNodes().filter((n) => n.getMesh()).map((n) => [num(n.getName()), n]));
const parent = [...nodes.values()][0].getParentNode();

// ---------- 맞춤 행렬 (트리포 → 게임), partsOf와 같음 ----------
const box = new THREE.Box3(), _v = new THREE.Vector3();
const worldOf = (n) => new THREE.Matrix4().fromArray(n.getWorldMatrix());
for (const n of nodes.values()) {
  const M = worldOf(n), a = n.getMesh().listPrimitives()[0].getAttribute('POSITION').getArray();
  for (let i = 0; i < a.length; i += 3) box.expandByPoint(_v.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(M));
}
const size = box.getSize(new THREE.Vector3()), k = LENGTH / size.z;
const base = new THREE.Matrix4().makeRotationY(Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(k, k, k));
{ const b2 = box.clone().applyMatrix4(base), c2 = b2.getCenter(new THREE.Vector3()); base.premultiply(new THREE.Matrix4().makeTranslation(-c2.x, -b2.min.y, -c2.z)); }
const inv = base.clone().invert();
const box0 = box.clone().applyMatrix4(base);
console.log('맞춤 크기', box0.getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(3)).join(' × '));

// 부품 삼각형 (게임 좌표)
const soup = new Map();
for (const [n, node] of nodes) {
  const M = worldOf(node).premultiply(base), p = node.getMesh().listPrimitives()[0];
  const a = p.getAttribute('POSITION').getArray(), pos = new Float32Array(a.length);
  for (let i = 0; i < a.length; i += 3) { _v.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(M); pos[i] = _v.x; pos[i + 1] = _v.y; pos[i + 2] = _v.z; }
  soup.set(n, { pos, idx: p.getIndices().getArray(), uv: p.getAttribute('TEXCOORD_0').getArray(), tex: p.getMaterial().getBaseColorTexture() });
}

// ---------- 1) 텍스처 섬 가장자리 ----------
const GLASS = [14, 17, 32, 41, 42, 47, 48, 56, 67];
const prims = [...nodes.entries()].map(([n, node]) => ({ n, prim: node.getMesh().listPrimitives()[0] }));
const byTex = new Map();
for (const e of prims) {
  if (DROP.wheel.includes(e.n) || DROP.grille.includes(e.n) || !GLASS.includes(e.n)) continue;
  const t = e.prim.getMaterial().getBaseColorTexture();
  if (!byTex.has(t)) byTex.set(t, []);
  byTex.get(t).push(e.prim);
}
const EDGE = { erode: 2, keep: 3, fill: 24 };
let fixed = 0;
for (const [tex, list] of byTex) {
  const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, m = new Uint8Array(W * H);
  for (const prim of list) {
    const uv = prim.getAttribute('TEXCOORD_0').getArray(), idx = prim.getIndices().getArray();
    for (let t = 0; t < idx.length; t += 3) {
      const ax = uv[idx[t] * 2] * W, ay = uv[idx[t] * 2 + 1] * H, bx = uv[idx[t + 1] * 2] * W, by = uv[idx[t + 1] * 2 + 1] * H, cx = uv[idx[t + 2] * 2] * W, cy = uv[idx[t + 2] * 2 + 1] * H;
      const ar = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(ar) < 1e-9) continue;
      const s = ar > 0 ? 1 : -1, x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 1)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx) + 1));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 1)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy) + 1));
      const e = (px, py, qx, qy, x, y) => s * ((qx - px) * (y - py) - (qy - py) * (x - px)) / Math.hypot(qx - px, qy - py);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const X = x + 0.5, Y = y + 0.5;
        if (e(ax, ay, bx, by, X, Y) > -0.6 && e(bx, by, cx, cy, X, Y) > -0.6 && e(cx, cy, ax, ay, X, Y) > -0.6) m[y * W + x] = 1;
      }
    }
  }
  // 깎인 속(섬 둘레 erode화소 안쪽) → 밖으로 번짐 (먼저 닿은 속 색)
  const core = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!m[y * W + x]) continue;
    let ok = 1;
    for (let dy = -EDGE.erode; dy <= EDGE.erode && ok; dy++) for (let dx = -EDGE.erode; dx <= EDGE.erode; dx++) {
      const X = x + dx, Y = y + dy;
      if (X < 0 || Y < 0 || X >= W || Y >= H || !m[Y * W + X]) { ok = 0; break; }
    }
    core[y * W + x] = ok;
  }
  const out = Buffer.from(data), dist = new Int16Array(W * H).fill(-1);
  let q = [];
  for (let i = 0; i < W * H; i++) if (core[i]) { dist[i] = 0; q.push(i); }
  for (let d = 1; d <= EDGE.fill && q.length; d++) {
    const nq = [];
    for (const i of q) {
      const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const j = Y * W + X;
        if (dist[j] >= 0) continue;
        dist[j] = d; out[j * 3] = out[i * 3]; out[j * 3 + 1] = out[i * 3 + 1]; out[j * 3 + 2] = out[i * 3 + 2];
        nq.push(j);
      }
    }
    q = nq;
  }
  for (let i = 0; i < W * H; i++) if (m[i] && !core[i] && (dist[i] < 0 || dist[i] > EDGE.keep)) { out[i * 3] = data[i * 3]; out[i * 3 + 1] = data[i * 3 + 1]; out[i * 3 + 2] = data[i * 3 + 2]; } // 얇은 섬은 그대로
  tex.setImage(new Uint8Array(await sharp(out, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 90 }).toBuffer())).setMimeType('image/webp');
  fixed++;
}
console.log('텍스처 섬 가장자리 고침', fixed, '장');

// ---------- 1c) 왼쪽 앞등(35) 텍스처 = 오른쪽 앞등(53)을 거울로 ----------
{
  const L = soup.get(35), Rr = soup.get(53);
  const texL = nodes.get(35).getMesh().listPrimitives()[0].getMaterial().getBaseColorTexture(), texR = nodes.get(53).getMesh().listPrimitives()[0].getMaterial().getBaseColorTexture();
  const dec = async (t) => { const { data, info } = await sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, W: info.width, H: info.height }; };
  const A = await dec(texL), B = await dec(texR);
  // 53 삼각형 (거울 쪽 좌표로 비교: 35 점 p를 z → −z 하여 53 겉면에서 가장 가까운 점)
  const RI = Rr.idx, RP = Rr.pos, RU = Rr.uv, nT = RI.length / 3;
  const cen = new Float32Array(nT * 3);
  for (let t = 0; t < nT; t++) for (let q = 0; q < 3; q++) cen[t * 3 + q] = (RP[RI[t * 3] * 3 + q] + RP[RI[t * 3 + 1] * 3 + q] + RP[RI[t * 3 + 2] * 3 + q]) / 3;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), tri = new THREE.Triangle(), cp = new THREE.Vector3(), bc = new THREE.Vector3(), P = new THREE.Vector3();
  const nearestUV = (p) => {
    // 가운데가 가까운 삼각형 24개만 자세히 (점 대 삼각형)
    const cand = [];
    for (let t = 0; t < nT; t++) { const d = (cen[t * 3] - p.x) ** 2 + (cen[t * 3 + 1] - p.y) ** 2 + (cen[t * 3 + 2] - p.z) ** 2; if (cand.length < 24 || d < cand[cand.length - 1][0]) { cand.push([d, t]); cand.sort((x, y) => x[0] - y[0]); if (cand.length > 24) cand.pop(); } }
    let best = Infinity, uv = null;
    for (const [, t] of cand) {
      a.fromArray(RP, RI[t * 3] * 3); b.fromArray(RP, RI[t * 3 + 1] * 3); c.fromArray(RP, RI[t * 3 + 2] * 3);
      tri.set(a, b, c); tri.closestPointToPoint(p, cp);
      const d = cp.distanceToSquared(p);
      if (d < best) { best = d; tri.getBarycoord(cp, bc); uv = [bc.x * RU[RI[t * 3] * 2] + bc.y * RU[RI[t * 3 + 1] * 2] + bc.z * RU[RI[t * 3 + 2] * 2], bc.x * RU[RI[t * 3] * 2 + 1] + bc.y * RU[RI[t * 3 + 1] * 2 + 1] + bc.z * RU[RI[t * 3 + 2] * 2 + 1]]; }
    }
    return uv && [uv[0], uv[1], Math.sqrt(best)];
  };
  const sampleB = (u, v) => { // 겹선형
    const cl = (q, lo, hi) => Math.min(hi, Math.max(lo, q)), x = cl(u * B.W - 0.5, 0, B.W - 1.001), y = cl(v * B.H - 0.5, 0, B.H - 1.001), i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, o = [0, 0, 0];
    for (const [di, dj, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) { const q = ((j + dj) * B.W + i + di) * 3; o[0] += B.data[q] * w; o[1] += B.data[q + 1] * w; o[2] += B.data[q + 2] * w; }
    return o;
  };
  // 35 텍스처 화소마다: UV 삼각형 안이면 그 3D 점 → 거울 → 53 색
  const out = Buffer.from(A.data), LI = L.idx, LP = L.pos, LU = L.uv, done = new Uint8Array(A.W * A.H);
  let n = 0;
  for (let t = 0; t < LI.length; t += 3) {
    const ia = LI[t], ib = LI[t + 1], ic = LI[t + 2];
    const ax = LU[ia * 2] * A.W, ay = LU[ia * 2 + 1] * A.H, bx = LU[ib * 2] * A.W, by = LU[ib * 2 + 1] * A.H, cx = LU[ic * 2] * A.W, cy = LU[ic * 2 + 1] * A.H;
    const ar = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(ar) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 1)), x1 = Math.min(A.W - 1, Math.ceil(Math.max(ax, bx, cx) + 1)), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 1)), y1 = Math.min(A.H - 1, Math.ceil(Math.max(ay, by, cy) + 1));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (done[y * A.W + x]) continue;
      const X = x + 0.5, Y = y + 0.5, w0 = ((bx - X) * (cy - Y) - (by - Y) * (cx - X)) / ar, w1 = ((cx - X) * (ay - Y) - (cy - Y) * (ax - X)) / ar, w2 = 1 - w0 - w1;
      if (w0 < -0.15 || w1 < -0.15 || w2 < -0.15) continue; // (섬 가장자리 조금 밖까지)
      P.set(0, 0, 0);
      for (const [iv, w] of [[ia, w0], [ib, w1], [ic, w2]]) { P.x += LP[iv * 3] * w; P.y += LP[iv * 3 + 1] * w; P.z += LP[iv * 3 + 2] * w; }
      P.z = -P.z;
      const uv = nearestUV(P);
      if (!uv) continue;
      // 53 겉면에서 먼 곳(35가 더 넓은 가장자리)은 원래 색 그대로 (3~8mm 사이 섞음)
      const col = sampleB(uv[0], uv[1]), q = (y * A.W + x) * 3, k = 1 - Math.min(1, Math.max(0, (uv[2] - 0.003) / 0.005));
      out[q] = A.data[q] + (col[0] - A.data[q]) * k; out[q + 1] = A.data[q + 1] + (col[1] - A.data[q + 1]) * k; out[q + 2] = A.data[q + 2] + (col[2] - A.data[q + 2]) * k;
      done[y * A.W + x] = 1; n++;
    }
  }
  texL.setImage(new Uint8Array(await sharp(out, { raw: { width: A.W, height: A.H, channels: 3 } }).webp({ quality: 92 }).toBuffer())).setMimeType('image/webp');
  console.log('왼쪽 앞등 텍스처를 오른쪽 거울로', n, '화소 (', A.W, '·', B.W, ')');
}

// ---------- 1d) 트렁크 가운데 엠블럼 지운 자국 (v0.094 사용자 "다 하고" = 세로 자국 지우기) ----------
// tripo-prep이 엠블럼을 단색 원으로 메워서 둘레와 색이 달랐음 → 그 자리 색을 같은 높이의 왼쪽·오른쪽 겉면 색으로 이어 줌 (텍스처 화소마다 3D 자리로)
{
  const S = soup.get(21), tex = nodes.get(21).getMesh().listPrimitives()[0].getMaterial().getBaseColorTexture();
  const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, I = S.idx, PP = S.pos, UU = S.uv, hit = new Float32Array(W * H * 2).fill(NaN); // 화소 → (높이 y, 옆 z)
  for (let t = 0; t < I.length; t += 3) {
    const v = [I[t], I[t + 1], I[t + 2]], X = v.map((i) => UU[i * 2] * W), Y = v.map((i) => UU[i * 2 + 1] * H), q = v.map((i) => [PP[i * 3], PP[i * 3 + 1], PP[i * 3 + 2]]);
    const e1 = q[1].map((c, k) => c - q[0][k]), e2 = q[2].map((c, k) => c - q[0][k]), n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (n[0] / (Math.hypot(...n) || 1) > BADGE.back || Math.min(...q.map((c) => Math.abs(c[2]))) > BADGE.ref[1]) continue; // 뒤를 보는 가운데 쪽 면만
    const ar = (X[1] - X[0]) * (Y[2] - Y[0]) - (Y[1] - Y[0]) * (X[2] - X[0]);
    if (Math.abs(ar) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(...Y) - 1)); y <= Math.min(H - 1, Math.ceil(Math.max(...Y) + 1)); y++) for (let x = Math.max(0, Math.floor(Math.min(...X) - 1)); x <= Math.min(W - 1, Math.ceil(Math.max(...X) + 1)); x++) {
      const px = x + 0.5, py = y + 0.5, w0 = ((X[1] - px) * (Y[2] - py) - (Y[1] - py) * (X[2] - px)) / ar, w1 = ((X[2] - px) * (Y[0] - py) - (Y[2] - py) * (X[0] - px)) / ar, w2 = 1 - w0 - w1;
      if (w0 < -0.1 || w1 < -0.1 || w2 < -0.1) continue;
      hit[(y * W + x) * 2] = w0 * q[0][1] + w1 * q[1][1] + w2 * q[2][1]; hit[(y * W + x) * 2 + 1] = w0 * q[0][2] + w1 * q[1][2] + w2 * q[2][2];
    }
  }
  const bins = Math.ceil((BADGE.y[1] - BADGE.y[0]) / BADGE.step), side = [0, 1].map(() => Array.from({ length: bins }, () => [[], [], []])), bin = (y) => Math.floor((y - BADGE.y[0]) / BADGE.step);
  for (let i = 0; i < W * H; i++) {
    const y = hit[i * 2], z = hit[i * 2 + 1], b = bin(y), az = Math.abs(z);
    if (!(b >= 0 && b < bins) || az < BADGE.ref[0] || az > BADGE.ref[1]) continue;
    for (let c = 0; c < 3; c++) side[z > 0 ? 1 : 0][b][c].push(data[i * 3 + c]);
  }
  const med = side.map((s) => s.map((r) => (r[0].length > 4 ? r.map((l) => l.sort((a, b) => a - b)[l.length >> 1]) : null)));
  const at = (s, y) => { const f = (y - BADGE.y[0]) / BADGE.step - 0.5, i = Math.floor(f), k = f - i, a = med[s][Math.max(0, i)] || med[s][i + 1], b = med[s][Math.min(bins - 1, i + 1)] || a; return a && b ? a.map((v, c) => v + (b[c] - v) * k) : null; };
  const out = Buffer.from(data), st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let n = 0;
  for (let i = 0; i < W * H; i++) {
    const y = hit[i * 2], z = hit[i * 2 + 1];
    if (!(y > BADGE.y[0] && y < BADGE.y[1]) || Math.abs(z) > BADGE.ref[0]) continue;
    const L = at(0, y), R = at(1, y); if (!L && !R) continue;
    const u = (z / BADGE.ref[0] + 1) / 2, w = (1 - st(BADGE.ref[0] * 0.8, BADGE.ref[0], Math.abs(z))) * st(BADGE.y[0], BADGE.y[0] + 0.006, y) * (1 - st(BADGE.y[1] - 0.01, BADGE.y[1], y));
    for (let c = 0; c < 3; c++) { const g = (L || R)[c] + ((R || L)[c] - (L || R)[c]) * u; out[i * 3 + c] = Math.round(data[i * 3 + c] + (g - data[i * 3 + c]) * w); }
    n++;
  }
  if (process.env.CRISP_DEBUG) console.log('높이별 색', med[0].map((m, i) => `${(BADGE.y[0] + i * BADGE.step).toFixed(3)}:${m ? m[1] : '-'}/${med[1][i] ? med[1][i][1] : '-'}`).join(' '));
  tex.setImage(new Uint8Array(await sharp(out, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 92 }).toBuffer())).setMimeType('image/webp');
  console.log('엠블럼 자국 이어 칠함', n, '화소');
}

// ---------- 그림 도우미 ----------
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
async function makeTex(name, W, H, shade) {
  const buf = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // 2×2 표본으로 가장자리를 부드럽게
    let r = 0, g = 0, b = 0;
    for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) { const c = shade((x + ox) / W, (y + oy) / H); r += c[0]; g += c[1]; b += c[2]; }
    const i = (y * W + x) * 3;
    buf[i] = Math.round(clamp(r / 4) * 255); buf[i + 1] = Math.round(clamp(g / 4) * 255); buf[i + 2] = Math.round(clamp(b / 4) * 255);
  }
  const img = await sharp(buf, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 92 }).toBuffer();
  if (process.env.CRISP_DEBUG) await sharp(buf, { raw: { width: W, height: H, channels: 3 } }).png().toFile(`${process.env.CRISP_DEBUG}/${name}.png`);
  return doc.createTexture(name).setMimeType('image/webp').setImage(new Uint8Array(img));
}
const srgb = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

// ---------- 새 부품 넣기 (게임 좌표 그물 → 트리포 좌표) ----------
const nrmM = new THREE.Matrix3().getNormalMatrix(inv);
function addPart(n, geo, tex) {
  geo = geo.index ? geo : geo; // (색인 있는 그물만)
  const p = geo.attributes.position.array, nm = geo.attributes.normal.array, uv = geo.attributes.uv.array;
  const P = new Float32Array(p.length), N = new Float32Array(nm.length);
  for (let i = 0; i < p.length; i += 3) {
    _v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(inv); P[i] = _v.x; P[i + 1] = _v.y; P[i + 2] = _v.z;
    _v.set(nm[i], nm[i + 1], nm[i + 2]).applyMatrix3(nrmM).normalize(); N[i] = _v.x; N[i + 1] = _v.y; N[i + 2] = _v.z;
  }
  const idx = geo.index.array, I = P.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
  const mat = doc.createMaterial(`tripo_part_${n}_material`).setBaseColorTexture(tex).setMetallicFactor(0).setRoughnessFactor(0.5).setDoubleSided(true);
  const prim = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', P)).setAttribute('NORMAL', acc('VEC3', N)).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(uv))).setIndices(acc('SCALAR', I)).setMaterial(mat);
  const node = doc.createNode(`tripo_part_${n}`).setMesh(doc.createMesh(`tripo_part_${n}`).addPrimitive(prim));
  parent.addChild(node);
  console.log('  + 부품', n, '삼각형', idx.length / 3);
}
// 그물 하나를 단색 칸(uv 한 점)으로
const paintUV = (geo, u, v) => { const a = geo.attributes.uv.array; for (let i = 0; i < a.length; i += 2) { a[i] = u; a[i + 1] = v; } return geo; };
const ready = (g) => { if (!g.index) g = g.toNonIndexed ? g : g; if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
const merge = (list) => { const g = mergeGeometries(list.map((x) => { x = x.index ? x : x; const y = x.index ? x : toIndexed(x); for (const k of Object.keys(y.attributes)) if (!['position', 'normal', 'uv'].includes(k)) y.deleteAttribute(k); return y; }), false); return g; };
function toIndexed(g) { const n = g.attributes.position.count, I = new Uint32Array(n); for (let i = 0; i < n; i++) I[i] = i; g.setIndex(new THREE.BufferAttribute(I, 1)); return g; }

// ---------- 2) 바퀴 ----------
// 타이어 단면 (반지름 r, 바깥쪽 w) — 안쪽 비드 → 안 옆면 → 어깨 → 트레드 → 바깥 어깨 → 바깥 옆면 → 비드
const W2 = WHEEL.W / 2, Rt = WHEEL.R;
const TIRE = [[0.226, -W2 + 0.012], [0.25, -W2], [0.28, -W2 - 0.002], [0.302, -W2 + 0.004], [0.314, -W2 + 0.015], [Rt, -W2 + 0.032],
  [Rt, 0], [Rt, W2 - 0.032], [0.314, W2 - 0.015], [0.302, W2 - 0.004], [0.28, W2 + 0.002], [0.25, W2], [0.226, W2 - 0.012]];
// 트레드 그림 (512²: 4줄 = 4분의 1 바퀴씩, 줄 안 위 → 아래 = 안쪽 비드 → 바깥 비드)
const tireV = (() => { const L = [0]; for (let i = 1; i < TIRE.length; i++) L.push(L[i - 1] + Math.hypot(TIRE[i][0] - TIRE[i - 1][0], TIRE[i][1] - TIRE[i - 1][1])); return L.map((l) => l / L[L.length - 1]); })();
const tread0 = tireV[5], tread1 = tireV[7];
const tireTex = await makeTex('crisp_tire', 512, 512, (u, v) => {
  const row = Math.floor(v * 4), t = v * 4 - row, a = u; // a: 4분의 1 바퀴 안 위치
  const rub = [0.085, 0.085, 0.09];
  if (t < tread0 - 0.02 || t > tread1 + 0.02) { // 옆면: 고무 + 테 줄 두 개
    const s = t < 0.5 ? t / (tread0 - 0.02) : (1 - t) / (1 - tread1 - 0.02);
    const ring = Math.exp(-(((s - 0.55) / 0.035) ** 2)) * 0.03 + Math.exp(-(((s - 0.25) / 0.02) ** 2)) * 0.02;
    return rub.map((c) => c * (0.85 + 0.3 * s) + ring);
  }
  const w = (t - tread0) / (tread1 - tread0); // 0~1 트레드 폭
  const groove = [0.22, 0.42, 0.58, 0.78].some((g) => Math.abs(w - g) < 0.022) ? 1 : 0;
  const sipe = Math.abs(((a * 32 + w * 0.6 + (w > 0.5 ? 0.5 : 0)) % 1) - 0.5) < 0.06 && w > 0.06 && w < 0.94 ? 1 : 0;
  const shoulder = w < 0.06 || w > 0.94 ? 0.6 : 1;
  const c = groove ? 0.035 : sipe ? 0.05 : 0.1 * shoulder;
  return [c, c, c * 1.04];
});
function tireGeo(outer) {
  const quarters = [];
  for (let q = 0; q < 4; q++) {
    const pts = TIRE.map(([r, w]) => new THREE.Vector2(r, w * outer));
    const g = new THREE.LatheGeometry(pts, WHEEL.seg, (q * Math.PI) / 2, Math.PI / 2);
    // uv: u = 4분의 1 바퀴 안 위치, v = 줄 q 안 단면 위치 (호 길이)
    const uv = g.attributes.uv.array, P = TIRE.length;
    for (let i = 0; i <= WHEEL.seg; i++) for (let j = 0; j < P; j++) {
      const o = (i * P + j) * 2, tv = outer > 0 ? tireV[j] : 1 - tireV[j];
      uv[o] = i / WHEEL.seg; uv[o + 1] = (q + clamp(tv, 0.01, 0.99)) / 4;
    }
    if (outer < 0) { const I = g.index.array; for (let t = 0; t < I.length; t += 3) { const s = I[t]; I[t] = I[t + 1]; I[t + 1] = s; } }
    quarters.push(g);
  }
  const g = mergeGeometries(quarters);
  g.rotateX(Math.PI / 2); // 돌림축 y → z (바깥 = +z 쪽이 outer)
  g.computeVertexNormals();
  return g;
}
// 휠: 색 칸 (128²: 왼위 은색 · 오른위 짙은 은색(안쪽 통) · 왼아래 디스크 · 오른아래 검정)
const rimTex = await makeTex('crisp_rim', 128, 128, (u, v) => (v < 0.5 ? (u < 0.5 ? srgb(0xcdd0d4) : srgb(0x55595e)) : u < 0.5 ? srgb(0x464749) : srgb(0x0a0a0b)));
const RIM_UV = { silver: [0.25, 0.25], barrel: [0.75, 0.25], disc: [0.25, 0.75], black: [0.75, 0.75] };
function rimGeo(outer) {
  const face = W2 - 0.018, list = [];
  const lathe = (pts, uv, seg = 36) => { const g = new THREE.LatheGeometry(pts.map(([r, w]) => new THREE.Vector2(r, w)), seg); g.rotateX(Math.PI / 2); return paintUV(g, ...uv); };
  // 바깥 테 (둥근 립) + 안쪽 통 (휠 폭 전체 — 가운데가 타이어와 같게)
  list.push(lathe([[0.2, face - 0.004], [0.212, face + 0.006], [0.2215, face + 0.012], [0.224, face + 0.016], [0.221, face + 0.019], [0.214, face + 0.018]], RIM_UV.silver));
  list.push(lathe([[0.214, face + 0.018], [0.222, face + 0.02], [0.224, -W2], [0.204, -W2 + 0.004], [0.202, face - 0.006], [0.2, face - 0.004]].reverse(), RIM_UV.barrel));
  // 스포크 5개: 허브(반지름 5.5cm)에서 테(20.5cm)까지 가늘어지는 판 (모서리 둥글게), 허브 쪽이 바깥으로 조금 나옴(오목)
  for (let s = 0; s < 5; s++) {
    const sh = new THREE.Shape(), r0 = 0.052, r1 = 0.207, w0 = 0.026, w1 = 0.04;
    sh.moveTo(r0, -w0); sh.lineTo(r1, -w1); sh.quadraticCurveTo(r1 + 0.006, 0, r1, w1); sh.lineTo(r0, w0); sh.quadraticCurveTo(r0 - 0.008, 0, r0, -w0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2, curveSegments: 5 });
    g.translate(0, 0, -0.016);
    g.rotateY(0.07); // 테 쪽이 안으로 (오목)
    g.translate(0, 0, face + 0.006);
    g.rotateZ((s * 2 * Math.PI) / 5 + Math.PI / 2);
    list.push(paintUV(g, ...RIM_UV.silver));
  }
  // 허브 + 너트 5개 + 가운데 캡
  list.push(lathe([[0, face + 0.012], [0.03, face + 0.012], [0.058, face + 0.008], [0.062, face - 0.004], [0.06, face - 0.02]], RIM_UV.silver, 40));
  for (let s = 0; s < 5; s++) {
    const a = (s * 2 * Math.PI) / 5 + Math.PI / 5, g = new THREE.CylinderGeometry(0.0085, 0.0095, 0.012, 6);
    g.rotateX(Math.PI / 2); g.translate(Math.cos(a) * 0.04, Math.sin(a) * 0.04, face + 0.016);
    list.push(paintUV(g, ...RIM_UV.silver));
  }
  list.push(lathe([[0, face + 0.024], [0.012, face + 0.022], [0.021, face + 0.017], [0.024, face + 0.012]], RIM_UV.barrel, 32));
  // 브레이크 디스크 (도는 쪽) + 안쪽 막음 (휠 사이로 차 속이 안 보이게)
  list.push(lathe([[0.075, face - 0.05], [0.168, face - 0.05], [0.168, face - 0.072], [0.075, face - 0.072]], RIM_UV.disc));
  list.push(lathe([[0, face - 0.09], [0.203, face - 0.09]], RIM_UV.black, 48));
  let g = merge(list.map((x) => x.index ? x : toIndexed(x)));
  if (outer < 0) { g.scale(1, 1, -1); const I = g.index.array; for (let t = 0; t < I.length; t += 3) { const s = I[t]; I[t] = I[t + 1]; I[t + 1] = s; } }
  g.computeVertexNormals();
  return g;
}
for (const [key, x, side] of [['fl', WHEEL.x.f, -1], ['fr', WHEEL.x.f, 1], ['rl', WHEEL.x.r, -1], ['rr', WHEEL.x.r, 1]]) {
  const t = tireGeo(side).translate(x, WHEEL.R, side * WHEEL.z), r = rimGeo(side).translate(x, WHEEL.R, side * WHEEL.z);
  addPart(NEW.tire[key], t, tireTex);
  addPart(NEW.rim[key], r, rimTex);
}

// ---------- 투영 도우미 (등·그릴): 평면(e1, e2, 법선 n) 위 칸에 부품 삼각형을 그려 덮인 곳·가장 앞 깊이 ----------
function basisOf(n) { const e1 = new THREE.Vector3(0, 1, 0).cross(n).normalize(), e2 = n.clone().cross(e1).normalize(); return { n: n.clone().normalize(), e1, e2 }; }
const rawTex = new Map();
async function texRaw(tex) { if (!rawTex.has(tex)) { const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true }); rawTex.set(tex, { data, W: info.width, H: info.height }); } return rawTex.get(tex); }
function rasterize(partNums, B, o, h, nx, ny, test = null) {
  const cover = new Float32Array(nx * ny), depth = new Float32Array(nx * ny).fill(-Infinity);
  const P = new THREE.Vector3();
  const proj = (pos, i) => { P.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).sub(o); return [P.dot(B.e1), P.dot(B.e2), P.dot(B.n)]; };
  for (const pn of partNums) {
    const { pos, idx, uv, tex } = soup.get(pn), R0 = test ? rawTex.get(tex) : null;
    for (let t = 0; t < idx.length; t += 3) {
      const a = proj(pos, idx[t]), b = proj(pos, idx[t + 1]), c = proj(pos, idx[t + 2]);
      const ar = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(ar) < 1e-12) continue;
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) / h)), x1 = Math.min(nx - 1, Math.ceil(Math.max(a[0], b[0], c[0]) / h));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) / h)), y1 = Math.min(ny - 1, Math.ceil(Math.max(a[1], b[1], c[1]) / h));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const X = x * h, Y = y * h;
        const w0 = ((b[0] - X) * (c[1] - Y) - (b[1] - Y) * (c[0] - X)) / ar, w1 = ((c[0] - X) * (a[1] - Y) - (c[1] - Y) * (a[0] - X)) / ar, w2 = 1 - w0 - w1;
        if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
        const i = y * nx + x, d = w0 * a[2] + w1 * b[2] + w2 * c[2];
        if (d <= depth[i]) continue;
        depth[i] = d;
        if (!test) { cover[i] = 1; continue; }
        const u = w0 * uv[idx[t] * 2] + w1 * uv[idx[t + 1] * 2] + w2 * uv[idx[t + 2] * 2], v = w0 * uv[idx[t] * 2 + 1] + w1 * uv[idx[t + 1] * 2 + 1] + w2 * uv[idx[t + 2] * 2 + 1];
        const px = Math.min(R0.W - 1, Math.max(0, Math.floor(u * R0.W))), py = Math.min(R0.H - 1, Math.max(0, Math.floor(v * R0.H))), q = (py * R0.W + px) * 3;
        cover[i] = test(R0.data[q] / 255, R0.data[q + 1] / 255, R0.data[q + 2] / 255) ? 1 : 0;
      }
    }
  }
  return { cover, depth };
}
function blur(f, nx, ny, r) {
  const t = new Float32Array(f.length), o = new Float32Array(f.length);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const X = x + k; if (X >= 0 && X < nx) { s += f[y * nx + X]; c++; } } t[y * nx + x] = s / c; }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const Y = y + k; if (Y >= 0 && Y < ny) { s += t[Y * nx + x]; c++; } } o[y * nx + x] = s / c; }
  return o;
}
function fillHoles(cover, nx, ny) { // 바깥에서 닿지 않는 빈칸은 덮인 것으로
  const out = new Uint8Array(nx * ny), st = [];
  for (let x = 0; x < nx; x++) { st.push(x, (ny - 1) * nx + x); } for (let y = 0; y < ny; y++) { st.push(y * nx, y * nx + nx - 1); }
  while (st.length) { const i = st.pop(); if (out[i] || cover[i] > 0.5) continue; out[i] = 1; const x = i % nx, y = (i / nx) | 0; if (x > 0) st.push(i - 1); if (x < nx - 1) st.push(i + 1); if (y > 0) st.push(i - nx); if (y < ny - 1) st.push(i + nx); }
  const f = new Float32Array(nx * ny); for (let i = 0; i < f.length; i++) f[i] = out[i] ? 0 : 1; return f;
}
function largest(f, nx, ny) { // 0.5 넘는 가장 큰 이어진 덩어리만
  const lab = new Int32Array(nx * ny).fill(-1); let best = -1, bestN = 0;
  for (let i0 = 0; i0 < f.length; i0++) { if (f[i0] < 0.5 || lab[i0] >= 0) continue; const st = [i0]; lab[i0] = i0; let c = 0;
    while (st.length) { const i = st.pop(); c++; const x = i % nx, y = (i / nx) | 0; for (const j of [x > 0 ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, y > 0 ? i - nx : -1, y < ny - 1 ? i + nx : -1]) if (j >= 0 && f[j] >= 0.5 && lab[j] < 0) { lab[j] = i0; st.push(j); } }
    if (c > bestN) { bestN = c; best = i0; } }
  const o = new Float32Array(f.length); for (let i = 0; i < f.length; i++) o[i] = lab[i] === best ? 1 : 0; return o;
}
const bil = (f, nx, ny, x, y) => { x = clamp(x, 0, nx - 1.001); y = clamp(y, 0, ny - 1.001); const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; return (f[j * nx + i] * (1 - a) + f[j * nx + i + 1] * a) * (1 - b) + (f[(j + 1) * nx + i] * (1 - a) + f[(j + 1) * nx + i + 1] * a) * b; };
// 채운 마칭 스퀘어: 값이 iso 넘는 곳을 삼각형으로 (가장자리 점은 사이 값으로) → { pts [s, t], tris }
function regionMesh(val, s0, t0, h, nx, ny, iso = 0.5) {
  const pts = [], keys = new Map(), tris = [];
  const P = (i, j) => [s0 + i * h, t0 + j * h], V = (i, j) => val(i, j);
  const vid = (key, mk) => { let k = keys.get(key); if (k === undefined) { k = pts.length; pts.push(mk()); keys.set(key, k); } return k; };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const C = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], F = C.map(([a, b]) => V(a, b)), poly = [];
    for (let q = 0; q < 4; q++) {
      const [ai, aj] = C[q], [bi, bj] = C[(q + 1) % 4], fa = F[q], fb = F[(q + 1) % 4];
      if (fa >= iso) poly.push(vid(`c${ai},${aj}`, () => P(ai, aj)));
      if ((fa >= iso) !== (fb >= iso)) {
        const key = ai * 100000 + aj < bi * 100000 + bj ? `e${ai},${aj},${bi},${bj}` : `e${bi},${bj},${ai},${aj}`;
        poly.push(vid(key, () => { const t = (iso - fa) / (fb - fa), [x0, y0] = P(ai, aj), [x1, y1] = P(bi, bj); return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]; }));
      }
    }
    for (let q = 1; q + 1 < poly.length; q++) tris.push(poly[0], poly[q], poly[q + 1]);
  }
  return { pts, tris };
}
// 거리 (덮인 칸 안에서 가장자리까지, m) — 펠젠스왈브 제곱 거리
function edt(inside, nx, ny, h) {
  const INF = 1e20, f = new Float64Array(nx * ny);
  for (let i = 0; i < f.length; i++) f[i] = inside[i] ? INF : 0;
  const d1 = (g, n) => { const v = new Int32Array(n), z = new Float64Array(n + 1), o = new Float64Array(n); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = (g[q] + q * q - (g[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k]) k--; else break; } while (k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; o[q] = (q - v[k]) ** 2 + g[v[k]]; } return o; };
  for (let x = 0; x < nx; x++) { const col = new Float64Array(ny); for (let y = 0; y < ny; y++) col[y] = f[y * nx + x]; const r = d1(col, ny); for (let y = 0; y < ny; y++) f[y * nx + x] = r[y]; }
  for (let y = 0; y < ny; y++) { const row = f.subarray(y * nx, y * nx + nx), r = d1(Float64Array.from(row), nx); for (let x = 0; x < nx; x++) f[y * nx + x] = r[x]; }
  const out = new Float32Array(nx * ny); for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(f[i]) * h; return out;
}
// 광선 (게임 좌표 삼각형 무리) — 가장 가까운 앞 면
function rayCaster(partNums, lo, hi) {
  const tri = [];
  for (const pn of partNums) {
    const { pos, idx } = soup.get(pn);
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const mn = [0, 1, 2].map((q) => Math.min(pos[a + q], pos[b + q], pos[c + q])), mx = [0, 1, 2].map((q) => Math.max(pos[a + q], pos[b + q], pos[c + q]));
      if (mx[0] < lo.x || mn[0] > hi.x || mx[1] < lo.y || mn[1] > hi.y || mx[2] < lo.z || mn[2] > hi.z) continue;
      tri.push(pos[a], pos[a + 1], pos[a + 2], pos[b], pos[b + 1], pos[b + 2], pos[c], pos[c + 1], pos[c + 2]);
    }
  }
  const T = Float32Array.from(tri);
  return (o, d) => { // → 거리 t (없으면 null)
    let best = Infinity;
    for (let i = 0; i < T.length; i += 9) {
      const e1x = T[i + 3] - T[i], e1y = T[i + 4] - T[i + 1], e1z = T[i + 5] - T[i + 2], e2x = T[i + 6] - T[i], e2y = T[i + 7] - T[i + 1], e2z = T[i + 8] - T[i + 2];
      const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) continue;
      const inv = 1 / det, tx = o.x - T[i], ty = o.y - T[i + 1], tz = o.z - T[i + 2], u = (tx * px + ty * py + tz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d.x * qx + d.y * qy + d.z * qz) * inv;
      if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (t > 0 && t < best) best = t;
    }
    return best < Infinity ? best : null;
  };
}
// 점 무리 (s, t) → 3D: 광선으로 원래 겉면 깊이 → 고르게 다듬고 lift 앞으로 (겉면보다 최소 2mm 앞)
function liftMesh(mesh, B, o, cast, lift, smoothN, mirror = false) {
  const n = mesh.pts.length, dep = new Float32Array(n), surf = new Float32Array(n), ok = new Uint8Array(n);
  const O = new THREE.Vector3(), D = B.n.clone().negate(), FAR = 0.4;
  mesh.pts.forEach(([s, t], i) => {
    O.copy(o).addScaledVector(B.e1, s).addScaledVector(B.e2, t).addScaledVector(B.n, FAR);
    const hit = cast(O, D);
    if (hit !== null) { surf[i] = FAR - hit; dep[i] = surf[i] + lift; ok[i] = 1; }
  });
  const nb = Array.from({ length: n }, () => new Set());
  for (let q = 0; q < mesh.tris.length; q += 3) { const [a, b, c] = mesh.tris.slice(q, q + 3); nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  for (let it = 0; it < 40; it++) for (let i = 0; i < n; i++) if (!ok[i]) { let s = 0, c = 0; for (const j of nb[i]) if (ok[j]) { s += surf[j]; c++; } if (c) { surf[i] = s / c; dep[i] = surf[i] + lift; ok[i] = 2; } }
  for (let it = 0; it < smoothN; it++) {
    const nd = Float32Array.from(dep);
    for (let i = 0; i < n; i++) { let s = 0, c = 0; for (const j of nb[i]) { s += dep[j]; c++; } if (c) nd[i] = 0.5 * dep[i] + 0.5 * (s / c); }
    for (let i = 0; i < n; i++) dep[i] = Math.max(nd[i], surf[i] + 0.002);
  }
  const pos = new Float32Array(n * 3);
  mesh.pts.forEach(([s, t], i) => { O.copy(o).addScaledVector(B.e1, s).addScaledVector(B.e2, t).addScaledVector(B.n, dep[i]); pos.set([O.x, O.y, O.z], i * 3); });
  return pos;
}
// 가장자리 (한 삼각형만 쓰는 변) → 안으로 skirt m 내린 벽
function skirtTris(tris, pos, uv, B, depthOff) {
  const cnt = new Map(), key = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (let q = 0; q < tris.length; q += 3) for (let e = 0; e < 3; e++) { const k2 = key(tris[q + e], tris[q + ((e + 1) % 3)]); cnt.set(k2, (cnt.get(k2) || 0) + 1); }
  const P = Array.from(pos), U = Array.from(uv), T = tris.slice(), dup = new Map();
  const low = (i) => { if (!dup.has(i)) { dup.set(i, P.length / 3); P.push(pos[i * 3] - B.n.x * depthOff, pos[i * 3 + 1] - B.n.y * depthOff, pos[i * 3 + 2] - B.n.z * depthOff); U.push(uv[i * 2], uv[i * 2 + 1]); } return dup.get(i); };
  for (let q = 0; q < tris.length; q += 3) for (let e = 0; e < 3; e++) {
    const a = tris[q + e], b = tris[q + ((e + 1) % 3)];
    if (cnt.get(key(a, b)) !== 1) continue;
    const a2 = low(a), b2 = low(b);
    T.push(b, a, a2, b, a2, b2);
  }
  return { pos: Float32Array.from(P), uv: Float32Array.from(U), tris: T };
}
function geoOf(pos, uv, tris, flip = false) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const I = Uint32Array.from(tris);
  if (flip) for (let q = 0; q < I.length; q += 3) { const s = I[q]; I[q] = I[q + 1]; I[q + 1] = s; }
  g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeVertexNormals();
  return g;
}

// ---------- 4) 등 ----------
// 원래 오른쪽 등 부품(앞 53, 뒤 51)의 모양을 평균 법선 평면에 그려 → 매끈한 테두리 → 그 안을 4mm 칸 그물로, 원래 겉면 4~5mm 앞에. 왼쪽은 거울
const MIR = (v) => new THREE.Vector3(v.x, v.y, -v.z);
function meanNormal(pn) {
  const { pos, idx } = soup.get(pn), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) { a.fromArray(pos, idx[t] * 3); b.fromArray(pos, idx[t + 1] * 3); c.fromArray(pos, idx[t + 2] * 3); n.add(b.sub(a).cross(c.sub(a))); }
  return n;
}
function centerOf(pn) { const { pos } = soup.get(pn), b = new THREE.Box3(); for (let i = 0; i < pos.length; i += 3) b.expandByPoint(_v.fromArray(pos, i)); return { c: b.getCenter(new THREE.Vector3()), b }; }
// mask: { right: [부품], left: [부품] } 모양 그대로, 또는 { color: 시험 } 둘레 모든 부품의 텍스처 색 (가장 앞 면)
// 닫기 (반지름 r m): 좁은 틈·홈을 메움 (등 속 맑은 띠가 가장자리까지 닿아 구멍이 바깥과 이어져도)
function closeMask(f, nx, ny, h, r) {
  const ins = new Uint8Array(f.length); for (let i = 0; i < f.length; i++) ins[i] = f[i] >= 0.5 ? 0 : 1; // (바깥에서 안까지 거리)
  const dOut = edt(ins, nx, ny, h), dil = new Uint8Array(f.length);
  for (let i = 0; i < f.length; i++) dil[i] = f[i] >= 0.5 || dOut[i] < r ? 1 : 0;
  const dIn = edt(dil, nx, ny, h), o = new Float32Array(f.length);
  for (let i = 0; i < f.length; i++) o[i] = dil[i] && dIn[i] > r ? 1 : f[i] >= 0.5 ? 1 : 0;
  return o;
}
async function lamp(kind, src, outward, mask, extM = 0.75) {
  // 평균 법선: 부품 겉 쪽 (차 가운데에서 바깥으로)
  const { c, b } = centerOf(src);
  let nrm = meanNormal(src);
  if (nrm.dot(outward) < 0) nrm.negate();
  const B = basisOf(nrm.normalize()), Bm = { n: MIR(B.n), e1: MIR(B.e1), e2: MIR(B.e2) };
  // 평면 위 칸 (fine) — 오른쪽 모양 ∪ 거울 왼쪽 모양 → 구멍 메우고, 가장 큰 덩어리, 부드럽게
  const ext = b.getSize(new THREE.Vector3()).length() * extM, h = LAMP.fine, nx = Math.ceil((2 * ext) / h), ny = nx;
  const o = c.clone().addScaledVector(B.e1, -ext).addScaledVector(B.e2, -ext), om = MIR(o);
  const all = [...soup.keys()].filter((pn) => !DROP.wheel.includes(pn) && !DROP.grille.includes(pn));
  if (mask.color) for (const pn of all) await texRaw(soup.get(pn).tex);
  const cr = mask.color ? rasterize(all, B, o, h, nx, ny, mask.color).cover : rasterize(mask.right, B, o, h, nx, ny).cover;
  const cl = mask.color ? rasterize(all, Bm, om, h, nx, ny, mask.color).cover : rasterize(mask.left, Bm, om, h, nx, ny).cover;
  const cover = cr.map((x, i) => Math.max(x, cl[i]));
  let f0 = blur(cover, nx, ny, 1).map((x) => (x > 0.4 ? 1 : 0));
  if (mask.close) f0 = closeMask(f0, nx, ny, h, mask.close); // (트렁크 틈으로 갈라진 등 두 조각을 잇고 맑은 띠 홈을 메움)
  f0 = largest(fillHoles(f0, nx, ny), nx, ny);
  const field = blur(f0, nx, ny, 6);
  if (process.env.CRISP_DEBUG) { const im = Buffer.alloc(nx * ny * 3); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = (ny - 1 - y) * nx + x, j = y * nx + x; im[i * 3] = cover[j] * 255; im[i * 3 + 1] = f0[j] * 255; im[i * 3 + 2] = cr[j] * 255; } await sharp(im, { raw: { width: nx, height: ny, channels: 3 } }).png().toFile(`${process.env.CRISP_DEBUG}/mask_${kind}.png`); }
  let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) if (field[y * nx + x] >= 0.5) { s0 = Math.min(s0, x * h); s1 = Math.max(s1, x * h); t0 = Math.min(t0, y * h); t1 = Math.max(t1, y * h); }
  const m = 0.006; s0 -= m; t0 -= m; s1 += m; t1 += m;
  // 거리 (가장자리까지) — 그림용
  const inside = new Uint8Array(nx * ny); for (let i = 0; i < inside.length; i++) inside[i] = field[i] >= 0.5 ? 1 : 0;
  const dist = edt(inside, nx, ny, h);
  const S = s1 - s0, T = t1 - t0;
  // 그물 (cell 칸)
  const cs = LAMP.cell, mx = Math.ceil(S / cs) + 1, my = Math.ceil(T / cs) + 1;
  const mesh = regionMesh((i, j) => bil(field, nx, ny, (s0 + i * cs) / h, (t0 + j * cs) / h), s0, t0, cs, mx, my);
  const uvOf = ([s, t]) => [(s - s0) / S, (t1 - t) / T];
  // 그림 (512²): (u, v) → (s, t) → 가장자리 거리 d (m), 가로 위치 a (0 안쪽 ~ 1 바깥 — 차 가운데에서 먼 쪽이 1)
  const outerSign = Math.sign(B.e1.dot(new THREE.Vector3(0, 0, Math.sign(c.z) || 1))) || 1;
  const dAt = (s, t) => bil(dist, nx, ny, s / h, t / h);
  const tex = await makeTex(`crisp_${kind}`, 512, 512, kind === 'tail' ? (u, v) => {
    const s = s0 + u * S, t = t1 - v * T, d = dAt(s, t), a = outerSign > 0 ? u : 1 - u, ht = (t - t0) / T;
    if (d <= 0.0005) return [0.05, 0.01, 0.01];
    let col = mix([0.36, 0.015, 0.02], [0.62, 0.04, 0.05], sstep(0.1, 0.9, ht)); // 붉은 렌즈 (위가 밝음)
    col = mix(col, col.map((x) => x * 0.8), 0.5 + 0.5 * Math.sin(t * 2 * Math.PI / 0.0045) > 0.75 ? 0.5 : 0); // 가는 가로 결
    const band = sstep(0.0058, 0.0068, d) * (1 - sstep(0.0102, 0.0112, d)); // 가장자리 따라 빛 띠
    col = mix(col, [1.0, 0.2, 0.16], band);
    const strip = (1 - sstep(0.0085, 0.0105, Math.abs(ht - 0.5) * T)) * sstep(0.012, 0.014, d) * (1 - sstep(0.72, 0.8, a)); // 가운데 맑은 띠 (안쪽 3/4)
    col = mix(col, mix([0.5, 0.52, 0.55], [0.74, 0.75, 0.77], sstep(0.4, 0.6, ht)), strip);
    const rim = (1 - sstep(0.001, 0.0028, d)); // 테 (짙게)
    return mix(col, [0.09, 0.015, 0.02], rim);
  } : (u, v) => {
    const s = s0 + u * S, t = t1 - v * T, d = dAt(s, t), a = outerSign > 0 ? u : 1 - u, ht = (t - t0) / T;
    if (d <= 0.0005) return [0.05, 0.05, 0.06];
    // 은색 반사판 (아래가 어둡고 위가 밝음 + 세로 결)
    let col = mix([0.4, 0.42, 0.45], [0.64, 0.66, 0.69], sstep(0.0, 1.0, ht));
    col = col.map((x) => x * (0.94 + 0.06 * Math.cos(s * 2 * Math.PI / 0.009)));
    // 아래 가장자리 짙은 띠
    col = mix(col, [0.09, 0.095, 0.1], (1 - sstep(0.2, 0.32, ht)) * sstep(0.004, 0.006, d) * 0.9);
    // 프로젝터 두 개 (안쪽 · 바깥쪽): 그 자리 위아래 가운데
    for (const fa of [0.38, 0.64]) {
      const ss = outerSign > 0 ? s0 + fa * S : s1 - fa * S;
      let lo = Infinity, hi = -Infinity;
      for (let tt = t0; tt <= t1; tt += 0.002) if (dAt(ss, tt) > 0.004) { lo = Math.min(lo, tt); hi = Math.max(hi, tt); }
      if (!(hi > lo)) continue;
      const tc = (lo + hi) / 2 + (hi - lo) * 0.05, rp = Math.min(0.042, (hi - lo) * 0.36), r = Math.hypot(s - ss, t - tc);
      const cup = 1 - sstep(rp + 0.002, rp + 0.012, r); // 둘레 오목한 반사 (밝게)
      col = mix(col, [0.74, 0.76, 0.79], cup * 0.3);
      const ring = sstep(rp - 0.006, rp - 0.0045, r) * (1 - sstep(rp - 0.0005, rp + 0.0005, r));
      col = mix(col, mix([0.5, 0.52, 0.55], [0.97, 0.97, 0.98], sstep(-0.8, 0.8, (t - tc) / rp)), ring);
      const lens = 1 - sstep(rp - 0.006, rp - 0.0045, r), rr = r / Math.max(1e-6, rp - 0.005);
      col = mix(col, mix([0.93, 0.94, 0.95], [0.7, 0.72, 0.75], sstep(0.2, 1.0, rr)), lens); // 젖빛 렌즈 (가운데가 밝게)
    }
    const drl = sstep(0.0045, 0.0055, d) * (1 - sstep(0.0088, 0.0098, d)) * sstep(0.5, 0.66, ht); // 위 가장자리 LED
    col = mix(col, [1, 1, 1], drl);
    const rim = 1 - sstep(0.001, 0.003, d);
    return mix(col, [0.07, 0.07, 0.08], rim);
  });
  const parts = []; // (L, R) 짝
  for (const side of ['r', 'l']) {
    const mir = side === 'l';
    const Bs = mir ? { n: MIR(B.n), e1: MIR(B.e1), e2: MIR(B.e2) } : B, os = mir ? MIR(o) : o;
    // 광선 대상: 등 둘레 부품 모두 (뺀 것 빼고)
    const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const [s, t] of mesh.pts) for (const dn of [-0.06, 0.4]) { _v.copy(os).addScaledVector(Bs.e1, s).addScaledVector(Bs.e2, t).addScaledVector(Bs.n, dn); lo.min(_v); hi.max(_v); }
    const near = [...soup.keys()].filter((pn) => !DROP.wheel.includes(pn) && !DROP.grille.includes(pn));
    const cast = rayCaster(near, lo.subScalar(0.01), hi.addScalar(0.01));
    const pos = liftMesh(mesh, Bs, os, cast, LAMP.lift, LAMP.smooth);
    const uv = new Float32Array(mesh.pts.length * 2); mesh.pts.forEach((p, i) => uv.set(uvOf(p), i * 2));
    // 안쪽은 줄임 (테두리는 그대로 — 매끈한 렌즈 곡면이라 많이 줄어듦)
    const [si] = MeshoptSimplifier.simplify(Uint32Array.from(mesh.tris), pos, 3, 0, 0.004, ['LockBorder']);
    const sk = skirtTris(Array.from(si), pos, uv, Bs, LAMP.skirt);
    parts.push({ side, geo: geoOf(sk.pos, sk.uv, sk.tris, mir) });
  }
  for (const p of parts) addPart(NEW[kind][p.side], p.geo, tex);
}
// 뒷등: 둘레 부품의 붉은 텍스처 (왼쪽 바깥 등은 트렁크 부품(21)에, 안쪽은 62 — 트리포가 나눈 대로)
await lamp('tail', 51, new THREE.Vector3(-1, 0, 0.6), { color: (r, g, b) => r > 0.3 && r > 2.2 * g && r > 2 * b, close: 0.012 }, 1.4);

// ---------- 3) 그릴 ----------
{
  const B = basisOf(new THREE.Vector3(1, 0, 0)); // 앞에서 봄: e1 = −z(화면 오른쪽), e2 = 위
  let bb = new THREE.Box3();
  for (const pn of DROP.grille) bb.union(centerOf(pn).b);
  const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
  const h = 0.0025, ext = Math.max(sz.y, sz.z) / 2 + 0.03, nx = Math.ceil((2 * ext) / h), ny = nx;
  const o = c.clone().addScaledVector(B.e1, -ext).addScaledVector(B.e2, -ext);
  const { cover, depth } = rasterize(DROP.grille, B, o, h, nx, ny);
  const field = blur(largest(fillHoles(blur(cover, nx, ny, 2).map((x) => (x > 0.3 ? 1 : 0)), nx, ny), nx, ny), nx, ny, 7);
  // 겉면 깊이: 덮인 칸 가장 앞 깊이에 2차 곡면 맞춤 (d = a + b s + c t + d s² + e t² + f s t)
  const rows = [], rhs = [];
  for (let y = 0; y < ny; y += 2) for (let x = 0; x < nx; x += 2) { const i = y * nx + x; if (field[i] > 0.9 && depth[i] > -Infinity) { const s = x * h - ext, t = y * h - ext; rows.push([1, s, t, s * s, t * t, s * t]); rhs.push(depth[i]); } }
  const A = Array.from({ length: 6 }, () => new Float64Array(6)), bv = new Float64Array(6);
  rows.forEach((r, q) => { for (let i = 0; i < 6; i++) { bv[i] += r[i] * rhs[q]; for (let j = 0; j < 6; j++) A[i][j] += r[i] * r[j]; } });
  for (let i = 0; i < 6; i++) { let p = i; for (let r = i + 1; r < 6; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [bv[i], bv[p]] = [bv[p], bv[i]]; for (let r = 0; r < 6; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let j = i; j < 6; j++) A[r][j] -= f * A[i][j]; bv[r] -= f * bv[i]; } }
  const co = bv.map((x, i) => x / A[i][i]);
  const surfD = (s, t) => co[0] + co[1] * (s - ext) + co[2] * (t - ext) + co[3] * (s - ext) ** 2 + co[4] * (t - ext) ** 2 + co[5] * (s - ext) * (t - ext); // (s, t: o 기준)
  const P3 = (s, t, dd) => o.clone().addScaledVector(B.e1, s).addScaledVector(B.e2, t).addScaledVector(B.n, surfD(s, t) + dd);
  // 테두리 (마칭 스퀘어 선) → 이어진 고리
  let t0 = Infinity, t1 = -Infinity, s0 = Infinity, s1 = -Infinity;
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) if (field[y * nx + x] >= 0.5) { t0 = Math.min(t0, y * h); t1 = Math.max(t1, y * h); s0 = Math.min(s0, x * h); s1 = Math.max(s1, x * h); }
  const segs = [];
  const fv = (i, j) => field[j * nx + i];
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const C = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], pts = [];
    for (let q = 0; q < 4; q++) { const [ai, aj] = C[q], [bi, bj] = C[(q + 1) % 4], fa = fv(ai, aj), fb = fv(bi, bj); if ((fa >= 0.5) !== (fb >= 0.5)) { const tt = (0.5 - fa) / (fb - fa); pts.push([(ai + (bi - ai) * tt) * h, (aj + (bj - aj) * tt) * h]); } }
    if (pts.length === 2) segs.push(pts);
  }
  // 고리 잇기 (가까운 끝점끼리)
  const used = new Uint8Array(segs.length), loop = [segs[0][0], segs[0][1]]; used[0] = 1;
  for (let guard = 0; guard < segs.length; guard++) {
    const end = loop[loop.length - 1]; let best = -1, bd = 1e9, flip = false;
    for (let q = 0; q < segs.length; q++) { if (used[q]) continue; for (const f of [0, 1]) { const p = segs[q][f], dd = Math.hypot(p[0] - end[0], p[1] - end[1]); if (dd < bd) { bd = dd; best = q; flip = f === 1; } } }
    if (best < 0 || bd > 2 * h) break;
    used[best] = 1; loop.push(flip ? segs[best][0] : segs[best][1]);
  }
  // 고르게 (가까운 점 빼고 Chaikin 두 번)
  let ring = [];
  for (const p of loop) if (!ring.length || Math.hypot(p[0] - ring[ring.length - 1][0], p[1] - ring[ring.length - 1][1]) > 0.024) ring.push(p);
  for (let it = 0; it < 1; it++) { const r2 = []; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; r2.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]); } ring = r2; }
  // 돌림 방향 (반시계)
  let area = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) ring.reverse();
  console.log('그릴 테두리', ring.length, '점, 폭', (s1 - s0).toFixed(3), '높이', (t1 - t0).toFixed(3));
  // 은색 칸 (128²: 위에서 아래로 밝음 → 어두움 — 바·테 단면 v에 맞춤) · 벌집 망 (512²)
  const satin = await makeTex('crisp_satin', 128, 128, (u, v) => mix([0.95, 0.955, 0.96], [0.42, 0.43, 0.45], sstep(0.15, 0.95, v)));
  const GW = s1 - s0, GH = t1 - t0;
  const hexTex = await makeTex('crisp_mesh', 512, 512, (u, v) => {
    const s = u * GW, t = (1 - v) * GH, R0 = 0.011; // 벌집 한 칸 반지름 (m)
    const qx = s / (R0 * 1.5), col = Math.floor(qx), yy = t / (R0 * Math.sqrt(3)) - (col % 2 ? 0.5 : 0), row = Math.floor(yy);
    // 가장 가까운 칸 가운데 (세 후보)
    let best = 1e9;
    for (const dc of [-1, 0, 1]) for (const dr of [-1, 0, 1]) { const cc = col + dc, rr = row + dr, cx = cc * R0 * 1.5, cy = (rr + 0.5 + (cc % 2 ? 0.5 : 0)) * R0 * Math.sqrt(3), dd = Math.hypot(s - cx, t - cy); if (dd < best) best = dd; }
    const edge = sstep(R0 * 0.62, R0 * 0.74, best);
    return mix([0.015, 0.015, 0.017], [0.16, 0.165, 0.17], edge);
  });
  // 뒤판 (벌집): 테두리 안, 겉면 3cm 뒤 + 테두리 벽
  const cs = 0.02, mxn = Math.ceil((s1 - s0 + 0.04) / cs) + 1, myn = Math.ceil((t1 - t0 + 0.04) / cs) + 1, gs0 = s0 - 0.02, gt0 = t0 - 0.02;
  const back = regionMesh((i, j) => bil(field, nx, ny, (gs0 + i * cs) / h, (gt0 + j * cs) / h), gs0, gt0, cs, mxn, myn);
  const bpos = new Float32Array(back.pts.length * 3), buv = new Float32Array(back.pts.length * 2);
  back.pts.forEach(([s, t], i) => { const p = P3(s, t, -0.03); bpos.set([p.x, p.y, p.z], i * 3); buv.set([clamp((s - s0) / GW, 0.002, 0.998), clamp((t1 - t) / GH, 0.002, 0.998)], i * 2); });
  // 벽: 테두리 고리를 겉면(0) ~ 뒤판(−3cm)
  const wall = [], wuv = [], wtri = [];
  ring.forEach(([s, t]) => { const a = P3(s, t, 0.002), b = P3(s, t, -0.032); wall.push(a.x, a.y, a.z, b.x, b.y, b.z); wuv.push(0.01, 0.01, 0.01, 0.01); });
  for (let i = 0; i < ring.length; i++) { const a = i * 2, b = ((i + 1) % ring.length) * 2; wtri.push(a, a + 1, b, b, a + 1, b + 1); }
  const backGeo = merge([geoOf(bpos, buv, back.tris), geoOf(Float32Array.from(wall), Float32Array.from(wuv), wtri)]);
  backGeo.computeVertexNormals();
  addPart(NEW.grilleBack, backGeo, hexTex);
  // 은색 테 + 가로 바 2개: 둥근 단면을 줄 따라 쓸어 만듦 (단면 v: 위 0 → 아래 1)
  const tube = (line, closed, rad, fwd, wide = 1) => {
    const prof = []; const K = 6;
    for (let q = 0; q <= K; q++) { const a = -Math.PI / 2 + (Math.PI * q) / K; prof.push([Math.sin(a) * rad * wide, Math.cos(a) * rad, q / K]); } // [평면 안 바깥쪽, 앞으로, v]
    const pos = [], uv = [], tri = [], L = line.length;
    for (let i = 0; i < L; i++) {
      const p = line[i], pp = line[(i - 1 + L) % L], pn = line[(i + 1) % L];
      let dx = (closed || i < L - 1 ? pn[0] : p[0]) - (closed || i > 0 ? pp[0] : p[0]), dy = (closed || i < L - 1 ? pn[1] : p[1]) - (closed || i > 0 ? pp[1] : p[1]);
      const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      const nxn = dy, nyn = -dx; // 평면 안 오른쪽 (반시계 고리면 바깥)
      for (const [w, f, v] of prof) { const P = P3(p[0] + nxn * w, p[1] + nyn * w, fwd + f); pos.push(P.x, P.y, P.z); uv.push(0.5, clamp(nyn >= 0 ? 1 - v : v, 0.02, 0.98)); }
    }
    const K1 = K + 1, segN = closed ? L : L - 1;
    for (let i = 0; i < segN; i++) for (let q = 0; q < K; q++) { const a = i * K1 + q, b = ((i + 1) % L) * K1 + q; tri.push(a, b, a + 1, a + 1, b, b + 1); }
    return geoOf(Float32Array.from(pos), Float32Array.from(uv), tri);
  };
  const frame = tube(ring, true, 0.009, 0.003);
  const bars = [];
  for (const f of [0.36, 0.66]) {
    const t = t0 + f * (t1 - t0), xs = [];
    for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; if ((a[1] - t) * (b[1] - t) < 0) xs.push(a[0] + ((t - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
    if (xs.length < 2) continue;
    const lo = Math.min(...xs) + 0.004, hi = Math.max(...xs) - 0.004, line = [];
    for (let s = lo; s <= hi + 1e-6; s += 0.04) line.push([Math.min(s, hi), t]);
    if (line[line.length - 1][0] < hi) line.push([hi, t]);
    bars.push(tube(line, false, 0.0075, -0.004, 0.9));
  }
  const gg = merge([frame, ...bars]); gg.computeVertexNormals();
  addPart(NEW.grille, gg, satin);
}

// ---------- 5) 칠한 큰 판 법선 고르게 (점 자리는 그대로 — tools/tripo-normals.mjs) ----------
{
  const t0 = Date.now(), parts = [...nodes.entries()].map(([n, node]) => ({ n, node, prim: node.getMesh().listPrimitives()[0] }));
  const { F, apply } = carFair(parts, LENGTH, process.env.FAIR ? JSON.parse(process.env.FAIR) : {}, (n) => DROP.wheel.includes(n) || DROP.grille.includes(n));
  let add = 0;
  for (const p of parts) if (FAIR_PARTS.includes(p.n)) add += apply(doc, p);
  console.log('판 법선 고르게', JSON.stringify(F.opt), '표본', F.samples, '모서리에서 나눈 점', add, ((Date.now() - t0) / 1000).toFixed(1) + '초');
}

// ---------- 뺄 부품 ----------
for (const n of [...DROP.wheel, ...DROP.grille]) { const node = nodes.get(n); node.getMesh().dispose(); node.dispose(); }
await doc.transform(prune(), dedup());
// 맞춤 크기가 그대로인지 (바퀴를 바꿔 바닥·길이가 달라지면 모든 게 밀림)
{
  const bx = new THREE.Box3();
  for (const n of R.listNodes()) { if (!n.getMesh()) continue; const M = new THREE.Matrix4().fromArray(n.getWorldMatrix()), a = n.getMesh().listPrimitives()[0].getAttribute('POSITION').getArray(); for (let i = 0; i < a.length; i += 3) bx.expandByPoint(_v.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(M)); }
  const g2 = bx.clone().applyMatrix4(base);
  console.log('새 상자 (게임 좌표)', g2.min.toArray().map((v) => v.toFixed(4)).join(','), '~', g2.max.toArray().map((v) => v.toFixed(4)).join(','), '| 원래', box0.min.toArray().map((v) => v.toFixed(4)).join(','), '~', box0.max.toArray().map((v) => v.toFixed(4)).join(','));
}
await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(OUT, doc);
console.log('→', OUT);
