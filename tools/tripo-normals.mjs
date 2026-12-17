// 트리포 GLB를 줄인 뒤 법선 다시 계산 (tools/tripo-prep.mjs · tools/tripo-game.mjs 같이 씀)
// 매끈한 법선: 줄인 뒤 남은 점의 원래 법선은 울퉁불퉁해서 반사가 각져 보임 → 줄인 모양에서 다시 계산
// (텍스처 이음매로 갈라진 같은 자리 점끼리 평균, 원래 법선과 60° 넘게 다른 면은 빼서 모서리는 살림)
export function smoothNormals(prim) {
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), I = prim.getIndices();
  if (!P || !N || !I) return;
  const n = P.getCount(), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), acc = new Float32Array(n * 3);
  const a = [], b = [];
  for (let i = 0; i < n; i++) { P.getElement(i, a); N.getElement(i, b); pos.set(a, i * 3); nor.set(b, i * 3); }
  const key = (i) => `${Math.round(pos[i * 3] * 1e5)},${Math.round(pos[i * 3 + 1] * 1e5)},${Math.round(pos[i * 3 + 2] * 1e5)}`;
  const groups = new Map(), gid = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = key(i); let g = groups.get(k); if (!g) { g = []; groups.set(k, g); } gid[i] = groups.size; g.push(i); }
  const lists = [...groups.values()], idx = I.getArray();
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]];
    const ax = pos[v[1] * 3] - pos[v[0] * 3], ay = pos[v[1] * 3 + 1] - pos[v[0] * 3 + 1], az = pos[v[1] * 3 + 2] - pos[v[0] * 3 + 2];
    const bx = pos[v[2] * 3] - pos[v[0] * 3], by = pos[v[2] * 3 + 1] - pos[v[0] * 3 + 1], bz = pos[v[2] * 3 + 2] - pos[v[0] * 3 + 2];
    const fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx, fl = Math.hypot(fx, fy, fz);
    if (fl < 1e-20) continue;
    for (const c of v) for (const w of lists[gid[c] - 1]) {
      if ((fx * nor[w * 3] + fy * nor[w * 3 + 1] + fz * nor[w * 3 + 2]) / fl < 0.5) continue;
      acc[w * 3] += fx; acc[w * 3 + 1] += fy; acc[w * 3 + 2] += fz;
    }
  }
  for (let i = 0; i < n; i++) {
    const x = acc[i * 3], y = acc[i * 3 + 1], z = acc[i * 3 + 2], l = Math.hypot(x, y, z);
    if (l > 1e-20) N.setElement(i, [x / l, y / l, z / l]);
  }
}

// (v0.091 사용자 "클래식 차 트렁크(차체) 반사가 울퉁불퉁하게 일렁임") 점은 그대로 두고 법선만 넓게 고르게, 큰 모서리는 살림
//   트리포 겉면은 5~20cm 물결이 있어 모양은 매끈해 보여도 반사가 일렁임. 점을 옮기면 부품 이음매가 들쭉날쭉해져서(해 보고 되돌림) 법선만 바꿈.
//   방법: 겉면에 고르게 뿌린 표본의 법선을 '굴러가는 길잡이 거르개'(rolling guidance)로 — 먼저 둘레 평균으로 잔 물결을 다 지운 길잡이를 만들고,
//   길잡이끼리 방향이 비슷한 이웃끼리만 다시 평균 내기를 되풀이 → 반지름보다 작은 물결은 사라지고, 양쪽이 넓은 모서리(트렁크 끝·보닛 옆)는 다시 또렷해짐
//   이웃은 부품을 가리지 않고 거리로 찾음 → 부품 이음매 양쪽 법선이 이어짐. 길잡이 면에서 depth보다 떨어진 겹(안쪽 판·움푹 팬 곳)은 덜 셈
//   점마다가 아니라 삼각형 귀퉁이마다 정함: 얇은 테두리와 넓은 면이 같이 쓰는 점은 방향이 split보다 벌어지면 둘로 나눔 (안 그러면 테두리 법선이 큰 삼각형에 번져 별 모양 얼룩)
// 법선을 고르게 할 부품 (칠한 큰 판들 — 거울·손잡이·안테나·등·유리·검은 플라스틱은 그대로)
export const FAIR_PARTS = [1, 7, 9, 10, 12, 13, 15, 21, 23, 24, 25, 26, 27, 30, 33, 46, 50, 55, 57];
// space 표본 사이 · sigma 고르게 하는 폭 · depth 겹 (m), angle 모서리로 보는 방향 차 (단위 벡터 차), iters 되풀이, crease·split 코사인
export const FAIR = { space: 0.013, sigma: 0.05, angle: 0.3, depth: 0.02, iters: 6, crease: 0.5, split: 0.9 };
// meshes: [{ pos(미터), idx }] → { at(x, y, z, 방향), near(x, y, z, 방향), samples }
export function fairField(meshes, opt = {}) {
  const O = { ...FAIR, ...opt }, sp = [], sn = [];
  // 1) 표본: 삼각형마다 넓이에 맞춰 고른 점 (낮은 어긋남 수열 R2)
  let carry = 0.5, seq = 0;
  const unit = O.space * O.space;
  for (const { pos, idx } of meshes) {
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
      if (l < 1e-14) continue;
      carry += (0.5 * l) / unit;
      const n = Math.floor(carry); carry -= n;
      for (let k = 0; k < n; k++) {
        seq++;
        let r = (seq * 0.7548776662466927) % 1, s = (seq * 0.5698402909980532) % 1;
        if (r + s > 1) { r = 1 - r; s = 1 - s; }
        sp.push(pos[a] + ux * r + vx * s, pos[a + 1] + uy * r + vy * s, pos[a + 2] + uz * r + vz * s); sn.push(x / l, y / l, z / l);
      }
    }
  }
  const N = sp.length / 3, P = new Float32Array(sp), N0 = new Float32Array(sn);
  // 2) 칸 (한 변 = 찾는 반지름)
  const R = 2.5 * O.sigma, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < N * 3; i++) { const q = i % 3; if (P[i] < lo[q]) lo[q] = P[i]; if (P[i] > hi[q]) hi[q] = P[i]; }
  const dim = lo.map((v, q) => Math.floor((hi[q] - v) / R) + 1), cellAt = (x, q) => Math.min(dim[q] - 1, Math.max(0, Math.floor((x - lo[q]) / R)));
  const cellOf = new Int32Array(N), start = new Int32Array(dim[0] * dim[1] * dim[2] + 1);
  for (let i = 0; i < N; i++) { cellOf[i] = (cellAt(P[i * 3 + 2], 2) * dim[1] + cellAt(P[i * 3 + 1], 1)) * dim[0] + cellAt(P[i * 3], 0); start[cellOf[i] + 1]++; }
  for (let i = 1; i < start.length; i++) start[i] += start[i - 1];
  const order = new Int32Array(N), at = start.slice();
  for (let i = 0; i < N; i++) order[at[cellOf[i]]++] = i;
  // 칸 차례로 다시 담기 (빠르게)
  const p2 = new Float32Array(N * 3), n2 = new Float32Array(N * 3);
  for (let k = 0; k < N; k++) for (let q = 0; q < 3; q++) { p2[k * 3 + q] = P[order[k] * 3 + q]; n2[k * 3 + q] = N0[order[k] * 3 + q]; }
  const ks = -0.5 / (O.sigma * O.sigma), ka = -0.5 / (O.angle * O.angle), kd = -0.5 / (O.depth * O.depth), R2 = R * R;
  // 한 점 (x, y, z)에서 길잡이 방향 g로 거른 법선. G = 이웃 길잡이 (없으면 첫 판: 원래 법선이 같은 쪽을 보는 이웃 평균)
  const out = [0, 0, 0];
  const filter = (x, y, z, gx, gy, gz, G) => {
    let sx = 0, sy = 0, sz = 0;
    const x0 = cellAt(x - R, 0), x1 = cellAt(x + R, 0), y0 = cellAt(y - R, 1), y1 = cellAt(y + R, 1), z0 = cellAt(z - R, 2), z1 = cellAt(z + R, 2);
    for (let cz = z0; cz <= z1; cz++) for (let cy = y0; cy <= y1; cy++) {
      const row = (cz * dim[1] + cy) * dim[0];
      for (let j = start[row + x0], e = start[row + x1 + 1]; j < e; j++) {
        const a = j * 3, dx = p2[a] - x, dy = p2[a + 1] - y, dz = p2[a + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > R2) continue;
        const h = dx * gx + dy * gy + dz * gz;
        let k = ks * d2 + kd * h * h;
        if (G) { const ex = G[a] - gx, ey = G[a + 1] - gy, ez = G[a + 2] - gz, e2 = ex * ex + ey * ey + ez * ez; if (e2 > 1) continue; k += ka * e2; } else if (n2[a] * gx + n2[a + 1] * gy + n2[a + 2] * gz < 0.2) continue;
        if (k < -9) continue;
        const w = Math.exp(k);
        sx += n2[a] * w; sy += n2[a + 1] * w; sz += n2[a + 2] * w;
      }
    }
    const l = Math.hypot(sx, sy, sz);
    if (l > 1e-9) { out[0] = sx / l; out[1] = sy / l; out[2] = sz / l; } else { out[0] = gx; out[1] = gy; out[2] = gz; }
    return out;
  };
  let G = null;
  for (let it = 0; it <= O.iters; it++) {
    const g2 = new Float32Array(N * 3), src = G || n2;
    for (let i = 0; i < N * 3; i += 3) { const o = filter(p2[i], p2[i + 1], p2[i + 2], src[i], src[i + 1], src[i + 2], G); g2[i] = o[0]; g2[i + 1] = o[1]; g2[i + 2] = o[2]; }
    G = g2;
  }
  // 3) 가까운 표본 길잡이 평균 (2cm → 5cm 안, n과 같은 쪽만 — 원래 방향과 많이 다른(crease) 것은 빼서 모서리 양쪽이 안 섞임)
  const near = (x, y, z, nx, ny, nz) => {
    let sx = 0, sy = 0, sz = 0;
    for (const r of [0.02, 0.05]) {
      const x0 = cellAt(x - r, 0), x1 = cellAt(x + r, 0), y0 = cellAt(y - r, 1), y1 = cellAt(y + r, 1), z0 = cellAt(z - r, 2), z1 = cellAt(z + r, 2);
      for (let cz = z0; cz <= z1; cz++) for (let cy = y0; cy <= y1; cy++) {
        const row = (cz * dim[1] + cy) * dim[0];
        for (let j = start[row + x0] * 3, e = start[row + x1 + 1] * 3; j < e; j += 3) {
          const d2 = (p2[j] - x) ** 2 + (p2[j + 1] - y) ** 2 + (p2[j + 2] - z) ** 2;
          if (d2 > r * r) continue;
          const c = G[j] * nx + G[j + 1] * ny + G[j + 2] * nz;
          if (c < O.crease) continue;
          const w = c * c * Math.exp((-4 * d2) / (r * r));
          sx += G[j] * w; sy += G[j + 1] * w; sz += G[j + 2] * w;
        }
      }
      const l = Math.hypot(sx, sy, sz);
      if (l > 1e-6) return [sx / l, sy / l, sz / l];
    }
    return null;
  };
  return { at: (x, y, z, g) => filter(x, y, z, g[0], g[1], g[2], G).slice(), near, samples: N, opt: O };
}
// 그물 하나 (pos·nor·uv, idx)에 고른 법선을 넣음 → 새 { pos, nor, uv, idx } (점 자리는 그대로, 모서리에서만 점을 나눔)
export function fairMesh({ pos, nor, uv, idx }, F) {
  const O = F.opt, P = Array.from(pos), U = Array.from(uv), Nn = new Array(pos.length).fill(0), I = new Uint32Array(idx.length);
  const slots = new Map(); // 원래 점 → [나눈 점 번호, 방향] 들
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    const ux = pos[v[1]] - pos[v[0]], uy = pos[v[1] + 1] - pos[v[0] + 1], uz = pos[v[1] + 2] - pos[v[0] + 2], wx = pos[v[2]] - pos[v[0]], wy = pos[v[2] + 1] - pos[v[0] + 1], wz = pos[v[2] + 2] - pos[v[0] + 2];
    const f = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx], ar = Math.hypot(...f), fn = ar > 1e-14 ? norm(f) : null;
    for (let c = 0; c < 3; c++) {
      const i = v[c], q = [0, 1, 2].map((k) => pos[i + k] * 0.85 + (pos[v[0] + k] + pos[v[1] + k] + pos[v[2] + k]) * 0.05); // (귀퉁이에서 조금 안쪽 — 이 삼각형 쪽 길잡이)
      const own = fn || [nor[i], nor[i + 1], nor[i + 2]];
      const g = F.near(q[0], q[1], q[2], own[0], own[1], own[2]);
      const n = g ? F.at(pos[i], pos[i + 1], pos[i + 2], g) : own, w = ar + 1e-12;
      let L = slots.get(idx[t + c]);
      if (!L) slots.set(idx[t + c], (L = []));
      let s = L.find((e) => { const d = norm(e.sum); return d[0] * n[0] + d[1] * n[1] + d[2] * n[2] > O.split; });
      if (!s) { s = { id: L.length ? P.length / 3 : idx[t + c], sum: [0, 0, 0] }; if (L.length) { P.push(pos[i], pos[i + 1], pos[i + 2]); U.push(uv[(i / 3) * 2], uv[(i / 3) * 2 + 1]); Nn.push(0, 0, 0); } L.push(s); }
      for (let k = 0; k < 3; k++) s.sum[k] += n[k] * w;
      I[t + c] = s.id;
    }
  }
  for (const L of slots.values()) for (const s of L) { const d = norm(s.sum); Nn[s.id * 3] = d[0]; Nn[s.id * 3 + 1] = d[1]; Nn[s.id * 3 + 2] = d[2]; }
  return { pos: new Float32Array(P), nor: new Float32Array(Nn), uv: new Float32Array(U), idx: I };
}
// 문서(GLB)의 차 전체 겉면으로 거르개를 만들고(field), 부품 그물에 넣음(apply). parts: [{ n, node, prim }], len: 차 길이(m, 가장 긴 축)
export function carFair(parts, len, opt = {}, skip = () => false) {
  const mul = (M, x, y, z, w) => [M[0] * x + M[4] * y + M[8] * z + M[12] * w, M[1] * x + M[5] * y + M[9] * z + M[13] * w, M[2] * x + M[6] * y + M[10] * z + M[14] * w];
  const world = (node, prim) => { const M = node.getWorldMatrix(), a = prim.getAttribute('POSITION').getArray(), o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) o.set(mul(M, a[i], a[i + 1], a[i + 2], 1), i); return o; };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], W = parts.map((p) => world(p.node, p.prim));
  for (const a of W) for (let i = 0; i < a.length; i++) { const q = i % 3; if (a[i] < lo[q]) lo[q] = a[i]; if (a[i] > hi[q]) hi[q] = a[i]; }
  const k = len / Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const list = parts.map((p, j) => ({ p, pos: W[j].map((x) => x * k), idx: p.prim.getIndices().getArray().slice() })).filter((e) => !skip(e.p.n));
  const F = fairField(list, opt);
  // (트리포 노드는 같은 크기로만 늘리고 돌림 → 법선은 행렬의 돌림만, 되돌리기는 뒤집은 것 = 전치)
  const apply = (doc, { node, prim }) => {
    const M = node.getWorldMatrix(), s = Math.hypot(M[0], M[1], M[2]), P0 = prim.getAttribute('POSITION'), N0 = prim.getAttribute('NORMAL'), U0 = prim.getAttribute('TEXCOORD_0'), a = P0.getArray(), nn = N0 ? N0.getArray() : new Float32Array(a.length);
    const pos = world(node, prim).map((x) => x * k), nor = new Float32Array(a.length);
    for (let i = 0; i < a.length; i += 3) nor.set(mul(M, nn[i], nn[i + 1], nn[i + 2], 0).map((x) => x / s), i);
    const n0 = a.length / 3, r = fairMesh({ pos, nor, uv: U0.getArray(), idx: prim.getIndices().getArray() }, F), n1 = r.pos.length / 3, local = new Float32Array(n1 * 3), ln = new Float32Array(n1 * 3);
    local.set(a);
    for (let i = n0 * 3; i < n1 * 3; i += 3) { // (새로 나눈 점: 원래 자리로 되돌림)
      const x = r.pos[i] / k - M[12], y = r.pos[i + 1] / k - M[13], z = r.pos[i + 2] / k - M[14];
      for (let c = 0; c < 3; c++) local[i + c] = (M[c * 4] * x + M[c * 4 + 1] * y + M[c * 4 + 2] * z) / (s * s);
    }
    for (let i = 0; i < n1 * 3; i += 3) for (let c = 0; c < 3; c++) ln[i + c] = (M[c * 4] * r.nor[i] + M[c * 4 + 1] * r.nor[i + 1] + M[c * 4 + 2] * r.nor[i + 2]) / s;
    const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(doc.getRoot().listBuffers()[0]);
    prim.setAttribute('POSITION', acc('VEC3', local)).setAttribute('NORMAL', acc('VEC3', ln)).setAttribute('TEXCOORD_0', acc('VEC2', r.uv)).setIndices(acc('SCALAR', n1 > 65535 ? r.idx : Uint16Array.from(r.idx)));
    return n1 - n0;
  };
  return { F, apply };
}
