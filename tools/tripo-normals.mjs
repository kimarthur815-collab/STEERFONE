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
