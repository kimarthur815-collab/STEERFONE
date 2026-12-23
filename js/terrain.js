// 지형: 도로 둘레는 도로 높이에 맞추고(성토·절토), 멀어질수록 기본 지형으로.
// 기본 지형 = 남서쪽 바다 → 모래사장 → 안쪽으로 올라가는 언덕. 다리 구간은 땅에 붙이지 않음 (아래 도로가 지나가게)
// 순수 JS: 화면(scene.js)과 테스트가 같이 씀. 높이 단위 m, 해수면 0
import { coastY, landDist, beachHeight } from './env/coast.js';
import { run } from './steps.js';

export { coastY };

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// 결정적 값 노이즈 (0~1)
function hash2(ix, iy) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// 산등성이 노이즈 (0~1): 날카로운 능선
function ridged(x, y) {
  let s = 0, amp = 0.5, f = 1, w = 1, norm = 0;
  for (let i = 0; i < 6; i++) {
    let n = 1 - Math.abs(vnoise(x * f + i * 17.3, y * f - i * 9.1) * 2 - 1);
    n = n * n * w;
    w = Math.min(1, n * 1.7);
    s += n * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return s / norm;
}
// 뒤쪽 산: 해안에서 250m 넘어가면 솟기 시작해 3km쯤 안쪽은 500m 넘는 능선 (임시값)
export function mountains(x, y, c) {
  if (c < 250) return 0;
  const base = 560 * smooth(250, 3200, c);
  const rid = (ridged(x / 1500, y / 1500) - 0.33) * 560 * smooth(300, 2400, c);
  return Math.max(0, base + rid);
}

// 기본 지형 높이: 바닷속·모래사장은 해변 단면 그대로, 모래사장 뒤로는 언덕
export function baseHeight(x, y) {
  const c = landDist(x, y); // 해안에서 안쪽으로 얼마나 들어왔나 (바다 쪽 −)
  const beach = beachHeight(c);
  if (c <= 45) return beach;
  const hills = 16 * Math.exp(-((x - 250) ** 2 + (y - 40) ** 2) / (2 * 110 ** 2))
    + 10 * Math.exp(-((x + 220) ** 2 + (y - 40) ** 2) / (2 * 90 ** 2));
  const bumps = 3 * Math.sin(x * 0.013 + 1.3) * Math.sin(y * 0.011 + 0.7) + 1.5 * Math.sin(x * 0.031 + y * 0.027);
  const inland = 2.5 + Math.min(c, 400) * 0.06 + hills + bumps * smooth(45, 100, c) + mountains(x, y, c);
  return beach + (inland - beach) * smooth(45, 80, c);
}

// (v0.116 사막) base: 기본 지형 함수 (없으면 해안), kindOf: 땅 종류 함수 (x, y, h) → KIND (없으면 해안 — 모래사장·풀·바다)
// (v0.117) reachAt(x, y): 그 자리만 다른 [도로 높이를 지키는 폭, 제 높이가 되는 거리] — 없으면 null (사막: 길 바로 옆 낭떠러지)
export const buildTerrain = (track, o) => run(terrainSteps(track, o));
export function* terrainSteps(track, { cell = 6, margin = 500, reach = 32, base = baseHeight, kindOf = null, reachAt = null } = {}) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < track.count; i++) {
    x0 = Math.min(x0, track.x[i]); x1 = Math.max(x1, track.x[i]);
    y0 = Math.min(y0, track.y[i]); y1 = Math.max(y1, track.y[i]);
  }
  x0 -= margin; y0 -= margin; x1 += margin; y1 += margin;
  const nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1;
  const near = new Float32Array(nx * ny).fill(Infinity); // 가장 가까운 도로까지 거리
  const roadZ = new Float32Array(nx * ny);
  const r = Math.ceil(reach / cell);
  for (let i = 0; i < track.count; i++) {
    if (track.bridge[i]) continue;
    if (i % 200 === 0) yield;
    const cx = Math.round((track.x[i] - x0) / cell), cy = Math.round((track.y[i] - y0) / cell);
    for (let gy = Math.max(0, cy - r); gy <= Math.min(ny - 1, cy + r); gy++) {
      for (let gx = Math.max(0, cx - r); gx <= Math.min(nx - 1, cx + r); gx++) {
        const k = gy * nx + gx, dx = x0 + gx * cell - track.x[i], dy = y0 + gy * cell - track.y[i];
        if (dx * dx + dy * dy > near[k] * near[k] * 1.000001) continue; // (더 먼 게 뻔하면 건너뜀 — 결과는 같음)
        const d = Math.hypot(dx, dy);
        if (d < near[k]) { near[k] = d; roadZ[k] = track.z[i]; }
      }
    }
  }
  const h = new Float32Array(nx * ny);
  const inner = track.wallHalf + 1.5, edge = track.wallHalf + 0.3, cd = cell * 1.42; // cd: 칸 대각선
  for (let gy = 0; gy < ny; gy++) {
    if (gy % 6 === 0) yield;
    for (let gx = 0; gx < nx; gx++) {
      const k = gy * nx + gx;
      const b = base(x0 + gx * cell, y0 + gy * cell);
      if (near[k] < reach) {
        const R = reachAt && reachAt(x0 + gx * cell, y0 + gy * cell);
        const w = R ? smooth(R[0], R[1], near[k]) : smooth(inner, reach, near[k]);
        h[k] = (roadZ[k] - 0.3) * (1 - w) + b * w;
        if (!R && near[k] < edge + cd) h[k] = Math.min(h[k], roadZ[k] - 0.3 + (0.25 * cd) / (edge + cd - near[k])); // (v0.210) 가파른 산비탈의 세모 그물이 갓길 위로 안 솟게
      } else h[k] = b;
    }
  }
  const heightAt = (x, y) => {
    const fx = Math.min(nx - 1.001, Math.max(0, (x - x0) / cell)), fy = Math.min(ny - 1.001, Math.max(0, (y - y0) / cell));
    const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const a = h[iy * nx + ix], b2 = h[iy * nx + ix + 1], c = h[(iy + 1) * nx + ix], d = h[(iy + 1) * nx + ix + 1];
    return (a * (1 - tx) + b2 * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };
  const roadDist = (x, y) => near[Math.round((y - y0) / cell) * nx + Math.round((x - x0) / cell)] ?? Infinity;
  return { x0, y0, cell, nx, ny, h, heightAt, roadDist, near: kindOf ? near : undefined, base: base === baseHeight ? undefined : base, kindOf };
}

// ---------- 맵 밖 운전 (v0.040 사용자 요청 "맵 나가도 어디 부딪히는 거만 아니면 괜찮게", 지름길) ----------
// 땅 높이 + 종류: 물리(js/tumble.js)와 바퀴 효과(모래·물 튐)가 같이 씀
// 종류 kind: 0 도로(아스팔트·갓길) · 1 풀·흙 · 2 모래 · 3 바닷속 바닥 (물 깊이 = −높이)
export const GROUND = {
  verge: 2.5, // 갓길 끝(가드레일 0.3m 바깥)에서 땅까지 내려가는 비탈 폭 (m) — 도로 판이 땅보다 33cm 높음 (약 7.5°, 범퍼가 덜 걸리게)
  sandC: 50, sandH: 3.2, // 해안에서 이만큼 안쪽(m)까지, 이보다 낮은(m) 곳은 모래 (땅 셰이더와 같은 대략값)
};
export const KIND = { road: 0, grass: 1, sand: 2, sea: 3, gravel: 4, ice: 5, snow: 6 }; // (gravel: v0.044 서킷 자갈밭)

// q: track.closest 결과 (가까운 곳 한 번 찾아 둔 것) — (x, y)가 q를 찾은 점에서 몇 m 안이면 직선으로 옮겨 씀
export function makeGround(track, terrain) {
  const W = track.wallHalf, R = track.roadHalf, V = GROUND.verge;
  const kindOf = terrain.kindOf || ((x, y, h) => (h < 0 ? KIND.sea : (landDist(x, y) < GROUND.sandC && h < GROUND.sandH ? KIND.sand : KIND.grass)));
  // 가까운 도로 찾기 (z: 지금 높이 — 다리 위·아래 고름). 결과에 찾은 점(px, py)을 같이 둠
  function near(x, y, z, hint, out) {
    const q = track.closest(x, y, hint, z, out);
    q.px = x; q.py = y;
    q.bridge = track.bridge[q.i] === 1;
    q.gapS = track.gap ? q.s : null; // (v0.074) 끊긴 자리: 바퀴마다 코스 위치로 봄
    return q;
  }
  // (x, y)의 땅: out.h 높이, out.kind 종류, out.d 도로 가운데에서 옆 거리(q 기준, 없으면 Infinity), out.rz 그 자리 도로 높이
  function at(x, y, q, out, zRef = null) {
    const th = terrain.heightAt(x, y);
    out.h = th; out.kind = kindOf(x, y, th); out.d = Infinity; out.rz = 0;
    if (!q) return out;
    const ox = x - q.px, oy = y - q.py;
    const d = q.d + ox * q.nx + oy * q.ny, ad = Math.abs(d);
    const rz = q.z + q.gz * (ox * q.tx + oy * q.ty);
    out.d = d; out.rz = rz;
    if (zRef !== null && rz > zRef + 1.2) return out; // 도로가 머리 위 (다리 밑)
    if (track.tunnel && zRef > track.roof - 0.6 && ad < 19.25) { const s = q.s + ox * q.tx + oy * q.ty; if (s > track.tunnel[0] && s < track.tunnel[1]) { out.h = Math.max(th, track.roof + 0.3); out.kind = KIND.road; return out; } } // (도시) 터널 뚜껑 위
    if (q.gapS !== null && q.gapS !== undefined) { // (v0.074) 틈: 도로 없음 → 맨땅. 건너편 끝은 도로보다 많이 낮게 온 차에겐 벽 (위로 올려 주지 않음)
      const sa = q.gapS + ox * q.tx + oy * q.ty;
      if (track.inGap(sa) || (zRef !== null && track.inGap(sa - track.jump.edge) && rz > zRef + track.jump.face)) return out;
    }
    const wd = track.wide ? track.wide[q.i] : 0, edge = q.bridge ? W + 0.4 : W + 0.3 + wd; // 다리는 상판 끝에서 뚝 떨어짐
    if (ad <= edge) { out.h = rz + (ad <= R + wd ? 0.03 : 0.02); out.kind = KIND.road; }
    else if (!q.bridge && ad < edge + V && th < rz) { // 갓길 → 땅 비탈
      const k = (ad - edge) / V;
      out.h = rz + 0.02 + (th - rz - 0.02) * k;
      out.kind = k < 0.25 ? KIND.road : out.kind;
    }
    return out;
  }
  return { near, at, kindOf, heightAt: terrain.heightAt };
}
