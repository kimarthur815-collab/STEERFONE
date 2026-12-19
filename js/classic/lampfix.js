// 클래식 앞등 테두리 바로잡기 (v0.161 사용자 "클래식 앞쪽 라이트 한쪽이 검은색 부분 있는 거 고쳐줘")
//   트리포가 부품을 나눌 때 오른쪽 앞등(53)의 위쪽 절반을 보닛(1)·범퍼(23)에 붙여 놔서 거기에 차 색이 묻었음 (검정 차면 그 자리만 검게).
//   반대로 앞등 부품 둘레에는 흰 페인트가 조금씩 붙어 있어서 차 색이 안 묻은 흰 테로 보였음
//   → 앞(+x)에서 본 앞등 테두리 OUT을 따라 삼각형을 잘라, 안쪽은 앞등으로·바깥쪽은 옆 페인트 부품으로 옮김 (가까운·먼 모양 둘 다, 불러올 때 한 번)
import * as THREE from 'three';

// 앞등 테두리 (텍스처의 검은 테를 1.5mm 간격으로 재서): [옆으로 |z| m, 아래 y, 위 y] — 왼쪽(−z)·오른쪽(+z)이 대칭
const OUT = [[0.503, 0.611, 0.616], [0.51, 0.6085, 0.65], [0.521, 0.6095, 0.685], [0.528, 0.6105, 0.7235], [0.55, 0.613, 0.7315], [0.58, 0.617, 0.741], [0.61, 0.6195, 0.7515], [0.64, 0.622, 0.761], [0.67, 0.6265, 0.768],
  [0.7, 0.63, 0.7755], [0.73, 0.6345, 0.783], [0.76, 0.639, 0.7865], [0.79, 0.6435, 0.793], [0.82, 0.648, 0.796], [0.85, 0.6525, 0.803], [0.88, 0.6645, 0.8165], [0.895, 0.673, 0.806], [0.908, 0.688, 0.79], [0.916, 0.69, 0.71]];
const X0 = 1.55; // 이보다 앞쪽 삼각형만 (m)
const LAMPS = { 53: { side: 1, body: { hood: 1, fender: 9, bumper: 23 } }, 35: { side: -1, body: { hood: 1, fender: 15, bumper: 25 } } };
const num = (name) => +name.replace(/\D+/g, '');

// 삼각형(점 = [x y z nx ny nz u v])을 선 하나로 자름: f(점) ≥ 0 쪽과 아닌 쪽
function cut(poly, f) {
  const a = [], b = [], n = poly.length, d = poly.map(f);
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n], s = d[i], t = d[(i + 1) % n];
    (s >= 0 ? a : b).push(p);
    if (s >= 0 !== t >= 0) { const k = s / (s - t), m = p.map((v, j) => v + (q[j] - v) * k); a.push(m); b.push(m); }
  }
  return [a.length > 2 ? a : null, b.length > 2 ? b : null];
}
// 볼록 조각을 테두리로 나눔 → inside·outside에 쌓음
function split(poly, side, inside, outside) {
  const z = (p) => p[2] * side; let rest = poly;
  const L = (i) => [OUT[i], OUT[i + 1]];
  { const [keep, out] = cut(rest, (p) => z(p) - OUT[0][0]); if (out) outside.push(out); rest = keep; }
  for (let i = 0; rest && i < OUT.length - 1; i++) {
    const [A, B] = L(i), [next, here] = cut(rest, (p) => z(p) - B[0]); rest = next;
    if (!here) continue;
    const w = (p) => (z(p) - A[0]) / (B[0] - A[0]);
    const [up, low] = cut(here, (p) => p[1] - (A[1] + (B[1] - A[1]) * w(p))); if (low) outside.push(low);
    if (!up) continue;
    const [top, mid] = cut(up, (p) => p[1] - (A[2] + (B[2] - A[2]) * w(p))); if (top) outside.push(top); if (mid) inside.push(mid);
  }
  if (rest) outside.push(rest);
}
export function fixLamps(car) {
  const by = new Map(car.parts.map((p) => [num(p.name), p])), T = new Map(); // T: 부품 번호 → 새 점 목록 (클래식 좌표)
  const M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), v = new THREE.Vector3();
  const read = (p) => { // 부품 → 삼각형 목록
    const g = p.mesh.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index, n = P.count, at = [];
    M.makeTranslation(p.pivot.position.x, p.pivot.position.y, p.pivot.position.z).multiply(p.mesh.matrix); N3.getNormalMatrix(M);
    for (let j = 0; j < n; j++) { const q = v.fromBufferAttribute(P, j).applyMatrix4(M).toArray(); v.fromBufferAttribute(N, j).applyMatrix3(N3).normalize(); at.push([...q, v.x, v.y, v.z, U.getX(j), U.getY(j)]); }
    const out = []; for (let j = 0, m = I ? I.count : n; j < m; j += 3) out.push([0, 1, 2].map((q) => at[I ? I.getX(j + q) : j + q])); return out;
  };
  for (const n of [1, 9, 15, 23, 25, 35, 53]) { const p = by.get(n); if (!p) return; T.set(n, read(p)); }
  const z0 = OUT[0][0] - 0.02, z1 = OUT[OUT.length - 1][0] + 0.03;
  for (const [id, { side, body }] of Object.entries(LAMPS)) {
    const lamp = +id, add = [];
    const near = (t) => t.some((p) => p[0] > X0) && t.some((p) => p[2] * side > z0) && t.some((p) => p[2] * side < z1) && t.some((p) => p[1] > 0.6) && t.some((p) => p[1] < 0.83);
    for (const n of [body.hood, body.bumper]) { // 보닛·범퍼에 붙은 앞등 조각 → 앞등
      const keep = [];
      for (const t of T.get(n)) { if (!near(t)) { keep.push(t); continue; } const a = [], b = []; split(t, side, a, b); if (!a.length) keep.push(t); else { add.push(...a); keep.push(...b); } }
      T.set(n, keep);
    }
    const keep = [];
    for (const t of T.get(lamp)) { // 앞등에 붙은 페인트 조각 → 옆 부품
      const a = [], b = []; split(t, side, a, b);
      if (!b.length) { keep.push(t); continue; }
      keep.push(...a);
      for (const q of b) { const c = [0, 1, 2].map((i) => q.reduce((s, p) => s + p[i], 0) / q.length), zz = c[2] * side; T.get(zz > 0.8 && c[1] > 0.7 ? body.fender : c[1] > 0.7 ? body.hood : body.bumper).push(q); }
    }
    T.set(lamp, [...keep, ...add]);
  }
  for (const [n, list] of T) { // 다시 그물로 (손잡이 좌표 = 클래식 좌표 − 손잡이 자리)
    const p = by.get(n), c = p.pivot.position, A = [], at = new Map(), I = [], id = (q) => { let i = at.get(q); if (i === undefined) { i = A.length; A.push(q); at.set(q, i); } return i; }; // (같은 점은 한 번만)
    for (const t of list) for (let i = 1; i < t.length - 1; i++) I.push(id(t[0]), id(t[i]), id(t[i + 1]));
    const pos = new Float32Array(A.length * 3), nor = new Float32Array(A.length * 3), uv = new Float32Array(A.length * 2);
    A.forEach((q, j) => { pos.set([q[0] - c.x, q[1] - c.y, q[2] - c.z], j * 3); v.set(q[3], q[4], q[5]).normalize(); nor.set([v.x, v.y, v.z], j * 3); uv.set([q[6], q[7]], j * 2); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(I); g.computeBoundingBox(); g.computeBoundingSphere();
    p.mesh.geometry = g; p.mesh.matrix.identity(); p.mesh.matrixWorldNeedsUpdate = true; p.tris = I.length / 3;
  }
}
