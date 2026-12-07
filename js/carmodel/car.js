// 차 한 벌 그물 (모든 차가 같이 씀): 몸통 + 부품들. level: 'high' | 'mid' | 'low' | 'far' | 'fp'
import { buildBody } from './body.js';
import { BodySurface } from './surface.js';
import { MeshBuilder } from './mesh.js';
import { makeFeatures } from './features.js';
import { PART } from './partlist.js';
import { addDetails } from './details.js';
import { cabinStyle } from './layout.js';

export const LEVELS = {
  high: { h: 0.028, detail: 2 },
  mid: { h: 0.04, detail: 1 },
  low: { h: 0.055, detail: 1 },
  far: { h: 0.11, detail: 0 },
  fp: { h: 0.055, detail: 2 }, // 1인칭 내 차 (폰·태블릿): 겉은 낮은 단계, 실내는 자세히
};

// 통풍구 날개(루버): 구멍 안을 가로지르는 얇은 판 n장. axis = 판이 늘어선 방향 ('z' 앞뒤, 'y' 위아래)
function addSlats(mb, body, fi, cfg, mat, part) {
  const list = body.regions.get(fi);
  if (!list) return;
  const { P, Nn } = body;
  const ax = cfg.axis === 'y' ? 1 : 2;
  let lo = Infinity, hi = -Infinity, depth = body.F[fi].pocket.depth;
  for (const tri of list) for (const k of tri) { lo = Math.min(lo, P[k * 3 + ax]); hi = Math.max(hi, P[k * 3 + ax]); }
  const pad = (hi - lo) * 0.04;
  for (let s = 1; s <= cfg.n; s++) {
    const a = lo + pad + ((hi - lo - 2 * pad) * s) / (cfg.n + 1);
    // 평면 (축 = a)과 삼각형이 만나는 선분들 → 점 (위치, 법선)
    const pts = [];
    for (const [i, j, k] of list) {
      const v = [i, j, k];
      for (let e = 0; e < 3; e++) {
        const u = v[e], w = v[(e + 1) % 3];
        const du = P[u * 3 + ax] - a, dw = P[w * 3 + ax] - a;
        if ((du < 0) === (dw < 0) || du === dw) continue;
        const f = du / (du - dw);
        const p = [0, 1, 2].map((c) => P[u * 3 + c] + (P[w * 3 + c] - P[u * 3 + c]) * f);
        const n = [0, 1, 2].map((c) => Nn[u * 3 + c] + (Nn[w * 3 + c] - Nn[u * 3 + c]) * f);
        pts.push([p, n]);
      }
    }
    if (pts.length < 2) continue;
    // 판을 따라가는 방향으로 정렬 (축이 z면 x로, y면 z로)
    const along = cfg.axis === 'y' ? 2 : 0;
    pts.sort((p, q) => p[0][along] - q[0][along]);
    const uniq = [];
    for (const p of pts) if (!uniq.length || Math.abs(p[0][along] - uniq[uniq.length - 1][0][along]) > 0.004) uniq.push(p);
    if (uniq.length < 2) continue;
    const dir = [0, 0, 0];
    dir[ax] = 1;
    const th = 0.0025, d = depth * 0.92, tilt = cfg.tilt;
    for (const side of [-1, 1]) {
      const idx = [];
      for (const [p, n0] of uniq) {
        const l = Math.hypot(...n0) || 1, n = n0.map((c) => c / l);
        const top = [p[0] - n[0] * 0.004 + dir[0] * th * side, p[1] - n[1] * 0.004 + dir[1] * th * side, p[2] - n[2] * 0.004 + dir[2] * th * side];
        const bot = [p[0] - n[0] * d + dir[0] * (d * tilt + th * side), p[1] - n[1] * d + dir[1] * (d * tilt + th * side), p[2] - n[2] * d + dir[2] * (d * tilt + th * side)];
        // 판 면 법선: 기울어진 판에 수직 (side 쪽)
        const fn = [(dir[0] + n[0] * tilt) * side, (dir[1] + n[1] * tilt) * side, (dir[2] + n[2] * tilt) * side];
        const fl = Math.hypot(...fn) || 1;
        const nn = fn.map((c) => c / fl);
        idx.push([mb.vert(mat, top, nn, part), mb.vert(mat, bot, nn, part)]);
      }
      for (let i = 0; i + 1 < idx.length; i++) {
        const [a, b] = idx[i], [c, e] = idx[i + 1];
        // 앞뒷면 감기 방향을 side로
        if (side > 0) { mb.tri(mat, a, b, e); mb.tri(mat, a, e, c); } else { mb.tri(mat, a, e, b); mb.tri(mat, a, c, e); }
      }
    }
  }
}

export function buildCarMesh({ level = 'high', style = null } = {}) {
  const L = LEVELS[level] || LEVELS.high;
  style = style && style.W ? style : cabinStyle(style || {}); // 운전석 후보 (v0.022)
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const S = new BodySurface();
  const F = makeFeatures(S);
  const body = buildBody({ h: L.h, features: F, surface: S });
  const mb = new MeshBuilder();
  mb.append(body.mb);
  // 통풍구 날개
  F.forEach((f, fi) => {
    if (!f.pocket || !f.pocket.slats || !L.detail) return;
    const mat = f.pocket.slats.mat || (f.name === 'gill' ? 'black' : 'paint');
    addSlats(mb, body, fi, f.pocket.slats, mat, PART[f.pocket.part || 'body']);
  });
  // 부품들 (오른쪽 절반: 거울로 왼쪽까지)
  addDetails(mb, { S, level, L, half: true, body, style });
  mb.mirrorX();
  // 가운데 하나뿐인 부품 (거울 안 함)
  addDetails(mb, { S, level, L, half: false, style });
  const groups = mb.build();
  const stats = { tris: 0, verts: 0, ms: 0 };
  for (const g of Object.values(groups)) { stats.tris += g.index.length / 3; stats.verts += g.count; }
  stats.ms = Math.round((typeof performance !== 'undefined' ? performance.now() : 0) - t0);
  return { groups, stats, body };
}
