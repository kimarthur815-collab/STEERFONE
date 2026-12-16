// 클래식 (v0.076, 사용자 요청 "평범한 현대 차 같은데 로봇으로 변신하는 차 — 3D 모델만, 최대한 공들여서"): 모양 만들기 도구
// 매개변수 면(두께·안쪽 면·가장자리 띠), 모서리 깎은 상자, 깎은 판(압출), 회전체, 관, 왼쪽 거울상
import * as THREE from 'three';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

// 1차원 부드러운 곡선 (단조 3차 Hermite — 넘치지 않음): pts = [[x, y], ...] (x 오름차순)
export function spline(pts) {
  const n = pts.length, X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]);
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) { // Fritsch–Carlson
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= X[0]) return Y[0] + m[0] * (x - X[0]);
    if (x >= X[n - 1]) return Y[n - 1] + m[n - 1] * (x - X[n - 1]);
    let i = 0;
    while (x > X[i + 1]) i++;
    const h = X[i + 1] - X[i], t = (x - X[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * Y[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// 매개변수 면: fn(u, v) → [x, y, z]. [u0,u1]×[v0,v1]을 nu×nv 칸으로.
// th > 0: 바깥 면(무리 0) + 안쪽 면(법선 반대로 th, 무리 1) + 네 가장자리 띠(무리 1) — 패널이 두께 있는 판처럼 보이게
// flip: 바깥 법선 방향 뒤집기. 법선은 삼각형 넓이로 평균 (모인 점(코 끝)도 안전)
// cut(p) → 붙일 점 [x,y,z] 또는 null: 구멍(바퀴집) — 세 점이 다 구멍 안인 삼각형은 버리고, 남는 삼각형의 구멍 안 점은 구멍 둘레로 붙임.
//   구멍 둘레에도 두께 띠를 둘러 판 두께가 보이게
export function patch(fn, u0, u1, v0, v1, nu, nv, { th = 0, flip = false, cut = null } = {}) {
  const W = nu + 1, H = nv + 1, n = W * H;
  const P = new Float32Array(n * 3);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = fn(lerp(u0, u1, i / nu), lerp(v0, v1, j / nv)), k = (j * W + i) * 3;
    P[k] = p[0]; P[k + 1] = p[1]; P[k + 2] = p[2];
  }
  const idx = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  let snapped = null;
  if (cut) {
    const snap = new Array(n);
    for (let q = 0; q < n; q++) snap[q] = cut([P[q * 3], P[q * 3 + 1], P[q * 3 + 2]]);
    const keep = [];
    for (let t = 0; t < idx.length; t += 3) if (!(snap[idx[t]] && snap[idx[t + 1]] && snap[idx[t + 2]])) keep.push(idx[t], idx[t + 1], idx[t + 2]);
    idx.length = 0; idx.push(...keep);
    snapped = new Uint8Array(n);
    for (const q of idx) if (snap[q] && !snapped[q]) { snapped[q] = 1; P[q * 3] = snap[q][0]; P[q * 3 + 1] = snap[q][1]; P[q * 3 + 2] = snap[q][2]; }
  }
  // 넓이 가중 법선
  const N = new Float32Array(n * 3), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), cr = new THREE.Vector3();
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    pa.fromArray(P, a * 3); pb.fromArray(P, b * 3); pc.fromArray(P, c * 3);
    cr.crossVectors(e1.subVectors(pb, pa), e2.subVectors(pc, pa));
    for (const q of [a, b, c]) { N[q * 3] += cr.x; N[q * 3 + 1] += cr.y; N[q * 3 + 2] += cr.z; }
  }
  for (let q = 0; q < n; q++) {
    const l = Math.hypot(N[q * 3], N[q * 3 + 1], N[q * 3 + 2]);
    if (l > 1e-12) { N[q * 3] /= l; N[q * 3 + 1] /= l; N[q * 3 + 2] /= l; } else N[q * 3 + 1] = 1;
  }
  // 모인 점(넓이 0인 칸만 닿은 점)은 옆 점 법선으로
  const pos = [], nor = [], uv = [], ind = [];
  const push = (x, y, z, nx, ny, nz, s, t) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(s, t); return pos.length / 3 - 1; };
  for (let q = 0; q < n; q++) push(P[q * 3], P[q * 3 + 1], P[q * 3 + 2], N[q * 3], N[q * 3 + 1], N[q * 3 + 2], (q % W) / nu, Math.floor(q / W) / nv);
  ind.push(...idx);
  const g = new THREE.BufferGeometry();
  g.addGroup(0, idx.length, 0);
  if (th > 0) {
    const base = n, inner = [];
    for (let q = 0; q < n; q++) inner.push(push(P[q * 3] - N[q * 3] * th, P[q * 3 + 1] - N[q * 3 + 1] * th, P[q * 3 + 2] - N[q * 3 + 2] * th, -N[q * 3], -N[q * 3 + 1], -N[q * 3 + 2], (q % W) / nu, Math.floor(q / W) / nv));
    const start = ind.length;
    for (let t = 0; t < idx.length; t += 3) ind.push(base + idx[t], base + idx[t + 2], base + idx[t + 1]);
    // 가장자리 띠: 둘레를 돌며 바깥 점 ↔ 안쪽 점 (띠 법선은 둘레 바깥쪽)
    const ring = [];
    for (let i = 0; i < W; i++) ring.push(i);
    for (let j = 1; j < H; j++) ring.push(j * W + nu);
    for (let i = nu - 1; i >= 0; i--) ring.push(nv * W + i);
    for (let j = nv - 1; j > 0; j--) ring.push(j * W);
    const L = ring.length, edges = [];
    for (let r = 0; r < L; r++) edges.push([ring[r], ring[(r + 1) % L]]);
    if (snapped) { // 구멍 둘레: 삼각형 하나에만 쓰인 변 중 두 점이 다 붙은 점인 것 (방향은 그 삼각형 감는 방향)
      const cnt = new Map(), key = (a, b) => (a < b ? a * n + b : b * n + a);
      for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; const k = key(a, b); cnt.set(k, (cnt.get(k) || 0) + 1); }
      for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; if (snapped[a] && snapped[b] && cnt.get(key(a, b)) === 1) edges.push(flip ? [b, a] : [a, b]); }
      // 바깥 네모 둘레 띠 중 구멍 안으로 들어간 변(버린 점·붙인 점끼리)은 빼기
      const used = new Uint8Array(n);
      for (const q of idx) used[q] = 1;
      for (let r = L - 1; r >= 0; r--) { const [a, b] = edges[r]; if (!used[a] || !used[b] || (snapped[a] && snapped[b])) edges.splice(r, 1); }
    }
    for (const [a, b] of edges) {
      const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2];
      const ex = bx - ax, ey = by - ay, ez = bz - az, nx = N[a * 3], ny = N[a * 3 + 1], nz = N[a * 3 + 2];
      let ox = ey * nz - ez * ny, oy = ez * nx - ex * nz, oz = ex * ny - ey * nx; // 둘레 방향 × 법선 = 바깥쪽(돌리는 방향에 따라)
      const ol = Math.hypot(ox, oy, oz) || 1;
      ox /= ol; oy /= ol; oz /= ol;
      if (flip) { ox = -ox; oy = -oy; oz = -oz; }
      const i0 = push(ax, ay, az, ox, oy, oz, 0, 0), i1 = push(bx, by, bz, ox, oy, oz, 1, 0);
      const i2 = push(ax - nx * th, ay - ny * th, az - nz * th, ox, oy, oz, 0, 1), i3 = push(bx - N[b * 3] * th, by - N[b * 3 + 1] * th, bz - N[b * 3 + 2] * th, ox, oy, oz, 1, 1);
      if (flip) ind.push(i0, i2, i1, i1, i2, i3); else ind.push(i0, i1, i2, i1, i3, i2);
    }
    g.addGroup(start, ind.length - start, 1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ind);
  return g;
}

// 왼쪽 거울상 (z → −z): 감는 방향·법선도 맞춤
export function mirrorZ(g) {
  const m = g.clone();
  const p = m.attributes.position, nr = m.attributes.normal;
  for (let i = 0; i < p.count; i++) { p.setZ(i, -p.getZ(i)); if (nr) nr.setZ(i, -nr.getZ(i)); }
  if (m.index) {
    const ix = m.index.array;
    for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    m.index.needsUpdate = true;
  } else { // 색인 없는 그물: 삼각형마다 두 점 자리 바꿈
    for (const a of Object.values(m.attributes)) {
      const k = a.itemSize, arr = a.array;
      for (let i = 0; i < a.count; i += 3) for (let c = 0; c < k; c++) { const t = arr[(i + 1) * k + c]; arr[(i + 1) * k + c] = arr[(i + 2) * k + c]; arr[(i + 2) * k + c] = t; }
      a.needsUpdate = true;
    }
  }
  return m;
}

// 모서리 깎은 상자 (가운데 0, 크기 sx·sy·sz, 깎는 반지름 r, 둥근 칸 seg)
export function rbox(sx, sy, sz, r = 0.02, seg = 2) {
  const g = new THREE.BoxGeometry(sx, sy, sz, 1 + seg * 2, 1 + seg * 2, 1 + seg * 2);
  const p = g.attributes.position, hx = sx / 2 - r, hy = sy / 2 - r, hz = sz / 2 - r, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(clamp(v.x, -hx, hx), clamp(v.y, -hy, hy), clamp(v.z, -hz, hz));
    v.sub(c);
    if (v.lengthSq() > 1e-12) v.setLength(r);
    p.setXYZ(i, c.x + v.x, c.y + v.y, c.z + v.z);
  }
  g.computeVertexNormals();
  return g;
}

// 깎은 판: 2차원 테두리(x, y)를 z로 depth만큼 (가운데 0), 모서리 bevel
export function slab(pts, depth, bevel = 0.012, curveSeg = 12) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: curveSeg });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  g.computeVertexNormals();
  return g;
}

// 둥근 모서리 사각형 테두리 점들 (가운데 cx, cy, 크기 w·h, 반지름 r)
export function roundRect(cx, cy, w, h, r, seg = 5) {
  const out = [], x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  const corner = (x, y, a0) => { for (let k = 0; k <= seg; k++) { const a = a0 + (k / seg) * (Math.PI / 2); out.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } };
  corner(x1 - r, y0 + r, -Math.PI / 2); corner(x1 - r, y1 - r, 0); corner(x0 + r, y1 - r, Math.PI / 2); corner(x0 + r, y0 + r, Math.PI);
  return out;
}

// 회전체: prof = [[반지름, 축 위치], ...], 축은 y (three LatheGeometry)
export function lathe(prof, seg = 32) {
  return new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), seg);
}

// 관: 점들을 지나는 둥근 관 (반지름 r)
export function tube(pts, r, seg = 8, n = 32) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(c, n, r, seg, false);
}

// 여러 그물을 하나로 (같은 재질끼리): [[geometry, matrix?], ...]
export function merge(list) {
  const gs = list.map(([g, m]) => { const c = (g.index ? g.toNonIndexed() : g.clone()); c.clearGroups(); if (m) c.applyMatrix4(m); for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k); if (!c.attributes.uv) c.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2)); return c; });
  let n = 0;
  for (const g of gs) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
  let o = 0;
  for (const g of gs) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  return out;
}

// 자리·돌림 행렬 (돌림은 도, 순서 XYZ)
export function mat(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  const m = new THREE.Matrix4(), D = Math.PI / 180;
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx * D, ry * D, rz * D)), new THREE.Vector3(s, s, s));
  return m;
}
