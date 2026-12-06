// 재질별로 정점·삼각형을 모으는 도구 (순수 JS). 정점마다: 위치, 법선, uv, 부품 번호, 패널 틈까지 거리, 테두리까지 거리
import { PART, mirrorPartId } from './partlist.js';

export class MeshBuilder {
  constructor() {
    this.groups = new Map();
  }
  group(mat) {
    let g = this.groups.get(mat);
    if (!g) {
      g = { pos: [], nrm: [], uv: [], part: [], cut: [], edge: [], col: [], idx: [] };
      this.groups.set(mat, g);
    }
    return g;
  }
  // 정점 하나 → 번호
  vert(mat, p, n, part = 0, uv = null, cut = 1, edge = 1, col = null) {
    const g = this.group(mat);
    const i = g.pos.length / 3;
    g.pos.push(p[0], p[1], p[2]);
    g.nrm.push(n[0], n[1], n[2]);
    g.uv.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
    g.part.push(part);
    g.cut.push(cut);
    g.edge.push(edge);
    if (col) g.col.push(col[0], col[1], col[2]);
    else g.col.push(1, 1, 1);
    return i;
  }
  tri(mat, a, b, c) {
    this.group(mat).idx.push(a, b, c);
  }
  // 다른 빌더 내용을 통째로 붙임 (transform: (p, n) → [p, n] 선택)
  append(other) {
    for (const [mat, src] of other.groups) {
      const g = this.group(mat), base = g.pos.length / 3;
      for (const k of ['pos', 'nrm', 'uv', 'part', 'cut', 'edge', 'col']) for (const v of src[k]) g[k].push(v);
      for (const i of src.idx) g.idx.push(i + base);
    }
  }
  // 지금까지 만든 것을 x = 0 거울로 한 벌 더 (부품도 오른쪽 ↔ 왼쪽). skip(mat): 거울 안 할 재질
  mirrorX(skip = null, flipU = (mat) => mat === 'tire') {
    for (const [mat, g] of this.groups) {
      if (skip && skip(mat)) continue;
      const fu = flipU(mat);
      const n = g.pos.length / 3, m = g.idx.length;
      for (let i = 0; i < n; i++) {
        g.pos.push(-g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]);
        g.nrm.push(-g.nrm[i * 3], g.nrm[i * 3 + 1], g.nrm[i * 3 + 2]);
        g.uv.push(fu ? -g.uv[i * 2] : g.uv[i * 2], g.uv[i * 2 + 1]);
        g.part.push(mirrorPartId(g.part[i]));
        g.cut.push(g.cut[i]);
        g.edge.push(g.edge[i]);
        g.col.push(g.col[i * 3], g.col[i * 3 + 1], g.col[i * 3 + 2]);
      }
      for (let k = 0; k < m; k += 3) g.idx.push(g.idx[k] + n, g.idx[k + 2] + n, g.idx[k + 1] + n);
    }
  }
  // 위치·법선 바꾸기 (행렬 대신 함수: (p, n) → 둘 다 덮어씀)
  transform(fn, from = null) {
    for (const [, g] of this.groups) {
      const n = g.pos.length / 3;
      for (let i = from ? from(g) : 0; i < n; i++) {
        const p = [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]], q = [g.nrm[i * 3], g.nrm[i * 3 + 1], g.nrm[i * 3 + 2]];
        fn(p, q);
        g.pos[i * 3] = p[0]; g.pos[i * 3 + 1] = p[1]; g.pos[i * 3 + 2] = p[2];
        g.nrm[i * 3] = q[0]; g.nrm[i * 3 + 1] = q[1]; g.nrm[i * 3 + 2] = q[2];
      }
    }
  }
  triCount() {
    let n = 0;
    for (const [, g] of this.groups) n += g.idx.length / 3;
    return n;
  }
  // 형식 배열로
  build() {
    const out = {};
    for (const [mat, g] of this.groups) {
      if (!g.idx.length) continue;
      const n = g.pos.length / 3;
      out[mat] = {
        position: new Float32Array(g.pos),
        normal: new Float32Array(g.nrm),
        uv: new Float32Array(g.uv),
        part: new Uint16Array(g.part),
        cut: new Float32Array(g.cut),
        edge: new Float32Array(g.edge),
        color: new Float32Array(g.col),
        index: n > 65535 ? new Uint32Array(g.idx) : new Uint16Array(g.idx),
        count: n,
      };
    }
    return out;
  }
}

export { PART };
