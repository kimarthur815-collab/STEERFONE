// F1 느낌 서킷 (v0.044 사용자 결정: 오리지널 서킷 · 지금 차 그대로 · 도로 밖은 실제 서킷처럼 (연석·탈출로·자갈밭·타이어 벽) · 낮 고정)
// 코스 = 직선·원호 조각을 이어 그림 (코너 반지름·각을 정확히) → 두 직선 길이를 풀어 닫힌 고리로 만듦
// 도로 밖 (양쪽 따로, 표본마다): 연석 → 탈출로 (아스팔트 · 자갈) 또는 풀 → 벽 (코너 바깥은 타이어 벽, 그 밖은 콘크리트 벽 + 철망)
// 벽은 다른 구간과 겹치지 않게 '가운데 금'(두 구간에서 같은 거리) 앞에서 멈춤. 물리·화면·테스트가 같이 씀 (순수 JS)

const D2R = Math.PI / 180;
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// 조각: ['S', 길이] 직선 · ['A', 반지름, 각(도, + 왼쪽)] 원호. 마지막 값(있으면) = 그 조각 끝 높이 m (사이는 거리로 이어 붙임)
// 시계 반대 방향, 출발선(0, 0)에서 동쪽으로. FREE 두 직선 길이는 고리가 닫히게 풀어서 정함
// (v0.160 사용자 요청 "서킷은 튜토리얼용으로 다시 만들고" — 사용자 결정 '짧고 쉬운 새 코스: 배우는 순서대로 곧은 길, 완만한 커브, 드리프트 커브, 부스트 직선') 예전 3.3km 16코너 → 약 1.5km, 길도 넓게
export const CIRCUIT_SPEC = [
  ['S', 130, 2], // 0 출발 직선 (출발 신호 연습도 여기)
  ['A', 115, -26, 2], // 1~3 달리기: 완만한 S자 (오른쪽 → 왼쪽 → 오른쪽)
  ['A', 115, 52, 2.5],
  ['A', 115, -26, 3],
  ['S', 70, 3],
  ['A', 42, 110, 3.5], // 5 드리프트: 넓고 긴 왼쪽
  ['S', 45, 3.5],
  ['A', 80, 70, 3.5], // 7 큰 왼쪽
  ['S', 0, 3], // 8 부스트 직선 (풀어서 정함)
  ['A', 55, 90, 2.5], // 9
  ['S', 0, 2], // 10 (풀어서 정함)
  ['A', 55, 90, 2], // 11 마지막 왼쪽 (출발 직선으로)
  ['S', 110, 2],
];
const FREE = [8, 10];
// 튜토리얼 단계마다 시작하는 자리: [조각 번호, 그 조각 처음에서 m, 도로 가운데에서 왼쪽 m, 처음 빠르기 km/h, 몸을 튼 각 rad] (js/main.js tutGo)
export const TUT_AT = { drive: [0, 20, 0, 0, 0], drift: [4, 0, 0, 50, 0], boost: [8, 15, 0, 60, 0], back: [8, 260, -16.5, 0, -1.25] };

// 조각을 따라 걸음: 점들 (step m마다) + 조각마다 시작·끝 거리
function walk(spec, step) {
  let x = 0, y = 0, h = 0, s = 0;
  const pts = [[0, 0, 0]], items = [];
  for (const e of spec) {
    const s0 = s;
    if (e[0] === 'S') {
      const L = e[1], n = Math.max(1, Math.round(L / step));
      for (let k = 1; k <= n; k++) pts.push([x + Math.cos(h) * L * k / n, y + Math.sin(h) * L * k / n, s + L * k / n]);
      x += Math.cos(h) * L; y += Math.sin(h) * L; s += L;
    } else {
      const R = e[1], a = e[2] * D2R, sg = Math.sign(a), n = Math.max(2, Math.round((Math.abs(a) * R) / step));
      const cx = x - Math.sin(h) * R * sg, cy = y + Math.cos(h) * R * sg;
      for (let k = 1; k <= n; k++) { const hh = h + (a * k) / n; pts.push([cx + Math.sin(hh) * R * sg, cy - Math.cos(hh) * R * sg, s + (Math.abs(a) * R * k) / n]); }
      h += a; x = pts[pts.length - 1][0]; y = pts[pts.length - 1][1]; s += Math.abs(a) * R;
    }
    items.push({ e, s0, s1: s });
  }
  return { pts, items, x, y, h, length: s };
}

// FREE 두 직선 길이를 풀어 끝점이 (0, 0)에 오게
function solveClosed(spec) {
  const sp = spec.map((e) => e.slice()), [a, b] = FREE;
  const end = (la, lb) => { sp[a][1] = la; sp[b][1] = lb; const w = walk(sp, 1e9); return [w.x, w.y]; };
  const e0 = end(0, 0), eA = end(1, 0), eB = end(0, 1);
  const ax = eA[0] - e0[0], ay = eA[1] - e0[1], bx = eB[0] - e0[0], by = eB[1] - e0[1], det = ax * by - ay * bx;
  const la = (-e0[0] * by + e0[1] * bx) / det, lb = (-ax * e0[1] + ay * e0[0]) / det;
  sp[a][1] = la; sp[b][1] = lb;
  return sp;
}

// 코스 정의 (Track에 그대로 넣음): 점 [x, y, 높이] 10m마다 + 코너 목록 (조각 거리 기준)
export function circuitDef() {
  const spec = solveClosed(CIRCUIT_SPEC);
  const w = walk(spec, 10);
  // 높이: 조각 끝에 적어 둔 값 사이를 거리로 이음
  const keys = [[0, spec[spec.length - 1][spec[spec.length - 1][0] === 'S' ? 2 : 3]]];
  w.items.forEach((it) => { const z = it.e[it.e[0] === 'S' ? 2 : 3]; if (z !== undefined) keys.push([it.s1, z]); });
  const zAt = (s) => { for (let k = 1; k < keys.length; k++) if (s <= keys[k][0]) { const [s0, z0] = keys[k - 1], [s1, z1] = keys[k]; return z0 + ((z1 - z0) * (s - s0)) / Math.max(1e-6, s1 - s0); } return keys[keys.length - 1][1]; };
  const points = w.pts.slice(0, -1).map(([x, y, s]) => [x, y, zAt(s)]);
  const corners = [];
  w.items.forEach((it, k) => { if (it.e[0] === 'A') corners.push({ item: k, s0: it.s0, s1: it.s1, R: it.e[1], deg: it.e[2], pre: straightBefore(w.items, k) }); });
  const tut = Object.fromEntries(Object.entries(TUT_AT).map(([k, [i, m, d, v, yaw]]) => [k, { s: w.items[i].s0 + m, d, v, yaw }]));
  return { name: '연습 서킷', roadHalf: 8, wallHalf: 10, open: true, tut, points, corners, specLength: w.length, grid: { back: 14, gap: 8, side: 2.9 }, groundReach: 140 };
}
// 그 코너 앞 직선 길이 (앞 코너까지) — 길면 세게 서니 탈출로를 넓게
function straightBefore(items, k) {
  let L = 0;
  for (let j = k - 1; j > k - items.length; j--) { const it = items[(j + items.length) % items.length]; if (it.e[0] !== 'S' && !(it.e[1] >= 250 && Math.abs(it.e[2]) < 20)) break; L += it.s1 - it.s0; }
  return L;
}

// ---------- 도로 밖 (표본마다, 양쪽 0 = 왼쪽(+d) · 1 = 오른쪽) ----------
export const EDGE = {
  kerbW: 1.25, kerbExitW: 1.5, // 연석 폭 (꼭짓점 안쪽, 나가는 바깥쪽)
  straight: 12, // 직선 옆 풀 폭 (도로 끝에서 벽까지)
  minBar: 5, // 벽은 도로 끝에서 적어도 이만큼
  taper: 0.55, // 탈출로·벽이 넓어지고 좁아지는 기울기 (옆 m / 앞 m)
  // 코너 종류별 탈출로 (도로 끝에서): 아스팔트 폭, 자갈 폭, 앞뒤로 더 (m) — 긴 직선 끝(세게 서는 곳)은 heavy만큼 더 깊게
  slow: { asph: 6, grav: 28, pre: 45, post: 45, heavy: 12 }, // 반지름 30m 밑
  medium: { asph: 10, grav: 16, pre: 35, post: 45, heavy: 8 }, // 100m 밑
  fast: { asph: 22, grav: 0, pre: 25, post: 55, heavy: 6 }, // 그 위
  pit: { s0: -85, s1: 105, wall: 5, lane: [6.2, 18], garage: [19, 35] }, // 메인 직선 왼쪽: 피트 벽 (도로 끝에서), 피트 길, 차고 (출발선 기준 s)
};

// 가까운 표본 찾기 (공간 칸): 서킷 모양을 계산할 때만 씀
function sampleGrid(track, cell = 20) {
  let x0 = Infinity, y0 = Infinity;
  for (let i = 0; i < track.count; i++) { x0 = Math.min(x0, track.x[i]); y0 = Math.min(y0, track.y[i]); }
  x0 -= 400; y0 -= 400;
  const map = new Map(), key = (gx, gy) => gx * 100003 + gy;
  for (let i = 0; i < track.count; i++) {
    const k = key(Math.floor((track.x[i] - x0) / cell), Math.floor((track.y[i] - y0) / cell));
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(i);
  }
  // (x, y)에서 가장 가까운 표본 (r m 안, 없으면 -1)
  return (x, y, r = 120) => {
    const gx = Math.floor((x - x0) / cell), gy = Math.floor((y - y0) / cell), n = Math.ceil(r / cell);
    let best = -1, bd = r * r;
    for (let a = gx - n; a <= gx + n; a++) for (let b = gy - n; b <= gy + n; b++) {
      const L = map.get(key(a, b));
      if (L) for (const i of L) { const d = (track.x[i] - x) ** 2 + (track.y[i] - y) ** 2; if (d < bd) { bd = d; best = i; } }
    }
    return best;
  };
}

// 서킷 둘레 만들기: track에 track.edge = { kerb, asph, grav, bar, barKind, vor, stands, … } (Float32Array 표본마다 [왼쪽, 오른쪽])
export function circuitLayout(track, def) {
  const N = track.count, R = track.roadHalf, seg = track.seg, k = track.length / def.specLength;
  const mk = () => [new Float32Array(N), new Float32Array(N)];
  const kerb = mk(), asph = mk(), grav = mk(), bar = mk(), vor = mk(), barKind = [new Uint8Array(N), new Uint8Array(N)], barOn = [new Uint8Array(N), new Uint8Array(N)];
  const idx = (s) => ((Math.round(s / seg) % N) + N) % N;
  const range = (s0, s1, fn) => { for (let s = s0; s <= s1; s += seg) fn(idx(s * 1), s); };
  // 1) 코너마다: 바깥 탈출로 (아스팔트 → 자갈), 꼭짓점 안쪽 연석, 나가는 바깥쪽 연석
  const corners = def.corners.map((c) => ({ ...c, s0: c.s0 * k, s1: c.s1 * k }));
  for (const c of corners) {
    const kink = c.R >= 250 && Math.abs(c.deg) < 20;
    if (kink) continue;
    const inside = c.deg > 0 ? 0 : 1, outside = 1 - inside, len = c.s1 - c.s0;
    const T = c.R < 30 ? EDGE.slow : c.R < 100 ? EDGE.medium : EDGE.fast, heavy = c.pre > 250 ? T.heavy : 0;
    range(c.s0 - T.pre, c.s1 + T.post, (i, s) => {
      const fade = Math.min(1, (s - (c.s0 - T.pre)) / 12, (c.s1 + T.post - s) / 12); // 끝은 살짝 좁게 (뒤에서 기울기로 다시 이음)
      asph[outside][i] = Math.max(asph[outside][i], (T.asph + (T.grav ? 0 : heavy)) * fade);
      grav[outside][i] = Math.max(grav[outside][i], (T.grav ? T.grav + heavy : 0) * fade);
    });
    // 꼭짓점 안쪽 연석: 급할수록 코너 전체, 완만하면 가운데만
    const ka = c.R < 50 ? 0.05 : 0.22;
    range(c.s0 + len * ka - 6, c.s1 - len * ka + 6, (i) => { kerb[inside][i] = EDGE.kerbW; });
    range(c.s1 - len * 0.35, c.s1 + 22, (i) => { kerb[outside][i] = Math.max(kerb[outside][i], EDGE.kerbExitW); }); // 나가는 바깥
    if (c.R < 50) range(c.s0 - 14, c.s0 + len * 0.2, (i) => { kerb[outside][i] = Math.max(kerb[outside][i], EDGE.kerbW); }); // 들어가는 바깥 (급커브)
  }
  // 2) 넓이를 앞뒤로 기울기 있게 이어 붙임 (갑자기 넓어지지 않게)
  const taper = (A) => {
    const d = EDGE.taper * seg;
    for (let rep = 0; rep < 2; rep++) {
      for (let i = 1; i < N * 2; i++) { const a = i % N, b = (i - 1) % N; A[a] = Math.max(A[a], A[b] - d); }
      for (let i = N * 2 - 2; i >= 0; i--) { const a = i % N, b = (i + 1) % N; A[a] = Math.max(A[a], A[b] - d); }
    }
  };
  for (const s of [0, 1]) { taper(asph[s]); taper(grav[s]); }
  // 3) 가운데 금: 이 표본에서 옆(법선)으로 t만큼 간 점이 표본 j와 같은 거리가 되는 t = |c_i − c_j|² / (2 n·(c_j − c_i)).
  //    가까운 j(코스로 60m 안 — 같은 코너, 안쪽은 굽은 중심에서 멈춤) = vorNear, 먼 j(다른 구간) = vor
  const X = track.x, Y = track.y, NEAR = Math.round(60 / seg), vorNear = mk();
  for (let i = 0; i < N; i++) {
    const nx = -track.ty[i], ny = track.tx[i];
    let fL = 140, fR = 140, nL = 140, nR = 140;
    for (let j = 0; j < N; j++) {
      let dj = Math.abs(j - i); dj = Math.min(dj, N - dj);
      if (dj <= 4) continue;
      const dx = X[j] - X[i], dy = Y[j] - Y[i], d2 = dx * dx + dy * dy;
      if (d2 > 280 * 280) continue;
      const pn = dx * nx + dy * ny;
      if (pn > 1e-6) { const t = d2 / (2 * pn); if (dj <= NEAR) nL = Math.min(nL, t); else fL = Math.min(fL, t); }
      else if (pn < -1e-6) { const t = d2 / (-2 * pn); if (dj <= NEAR) nR = Math.min(nR, t); else fR = Math.min(fR, t); }
    }
    vor[0][i] = fL; vor[1][i] = fR; vorNear[0][i] = nL; vorNear[1][i] = nR;
  }
  // 4) 벽 거리: 직선은 풀 EDGE.straight, 탈출로가 있으면 그 뒤 3m (타이어 벽), 가운데 금 1.2m 앞까지 (모자라면 탈출로도 줄임)
  const pit = EDGE.pit;
  const pitOut = (i) => { let s = track.s[i]; if (s > track.length / 2) s -= track.length; return s < pit.s0 ? pit.s0 - s : s > pit.s1 ? s - pit.s1 : 0; }; // 피트 구간 밖으로 몇 m
  for (const side of [0, 1]) {
    const B = bar[side];
    for (let i = 0; i < N; i++) {
      const run = asph[side][i] + grav[side][i];
      B[i] = R + Math.max(EDGE.straight, run > 0.5 ? run + 3 : 0);
      barKind[side][i] = run > 4 ? 0 : 1;
    }
    taper(B);
    for (let i = 0; i < N; i++) {
      if (side === 0) { // 피트 벽 (끝은 비스듬히 이어짐)
        const o = pitOut(i);
        if (o === 0) { B[i] = R + pit.wall; barKind[side][i] = 2; asph[side][i] = grav[side][i] = 0; } else if (o < 24) B[i] = Math.min(B[i], R + pit.wall + o * 0.45);
      }
      // 다른 구간과 가운데 금 1.2m 앞까지 (나란한 구간 사이엔 등을 맞댄 벽 두 줄)
      const lim = vor[side][i] - 1.2;
      if (B[i] > lim) B[i] = Math.max(R + EDGE.minBar, lim);
      barOn[side][i] = 1; // (코너 안쪽 꼬임은 벽 줄을 만들 때 잘라 냄 — wallLines)
      const room = B[i] - R - 2.5; // 탈출로는 벽 2.5m 앞까지
      if (asph[side][i] + grav[side][i] > room) {
        const over = asph[side][i] + grav[side][i] - Math.max(0, room);
        const g = Math.min(grav[side][i], over); grav[side][i] -= g; asph[side][i] = Math.max(0, asph[side][i] - (over - g));
      }
      if (kerb[side][i] > 0 && asph[side][i] > 0) asph[side][i] = Math.max(asph[side][i], kerb[side][i] + 1); // 연석 바로 뒤 아스팔트가 이어짐
    }
  }
  const edge = { kerb, asph, grav, bar, barKind, barOn, vor, vorNear, corners, pit };
  edge.lines = wallLines(track, edge);
  edge.walls = new Walls(edge.lines);
  edge.stands = standSpots(track, edge);
  edge.boards = brakeBoards(track, edge);
  return edge;
}

// 벽 줄 (양쪽): 표본마다 도로에서 벽 거리만큼 옆 점을 이은 줄. 코너 안쪽처럼 굽은 중심을 넘으면 줄이 꼬여 작은 고리가 생기는데
// (오프셋 곡선의 '제비꼬리'), 줄이 자기 자신과 만나는 곳을 찾아 고리를 잘라 냄 → 안쪽은 꺾인 모서리, 바깥은 둥근 벽. 한 바퀴 닫힌 줄
// 점 = { x, y, z, i(표본), kind(0 타이어·1 콘크리트·2 피트) }
function wallLines(track, edge) {
  const N = track.count, lines = [];
  for (const side of [0, 1]) {
    const sg = side === 0 ? 1 : -1, B = edge.bar[side];
    const P = (i) => { i = ((i % N) + N) % N; return { x: track.x[i] - track.ty[i] * B[i] * sg, y: track.y[i] + track.tx[i] * B[i] * sg, z: track.z[i], i, kind: edge.barKind[side][i] }; };
    // 시작: 곧은 곳 (벽이 바깥 테두리 위에 있는 곳) — 굽은 정도가 가장 작은 표본
    let start = 0, best = 1e9;
    for (let i = 0; i < N; i += 7) { const a = (i - 6 + N) % N, b2 = (i + 6) % N, k = Math.abs(track.tx[a] * track.ty[b2] - track.ty[a] * track.tx[b2]); if (k < best) { best = k; start = i; } }
    const out = [P(start)];
    let k = start;
    const LOOK = 420; // 이만큼(표본) 앞까지 꼬인 곳을 찾음
    while (k < start + N) {
      const a = P(k), b2 = P(k + 1);
      let cut = null;
      for (let m = k + 2; m < Math.min(k + LOOK, start + N); m++) {
        const c = P(m), d = P(m + 1), hit = segX(a, b2, c, d);
        if (hit) { cut = { m, x: hit[0], y: hit[1] }; }
        if (cut) break;
      }
      if (cut) { out.push({ x: cut.x, y: cut.y, z: a.z, i: a.i, kind: a.kind }); k = cut.m + 1; out.push(P(k)); continue; }
      out.push(b2); k++;
    }
    out[out.length - 1] = { ...out[0] };
    lines.push({ side, pts: out });
  }
  return lines;
}
// 두 선분 ab·cd가 만나면 [x, y]
function segX(a, b, c, d) {
  const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y, den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den, u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6 ? [a.x + rx * t, a.y + ry * t] : null;
}

// 벽 조각 (물리): 칸으로 나눠 가까운 것만 찾음. 면 방향 n = 도로 쪽
export class Walls {
  constructor(lines, cell = 16) {
    this.cell = cell; this.map = new Map(); this.list = [];
    for (const L of lines) {
      for (let k = 0; k + 1 < L.pts.length; k++) {
        const a = L.pts[k], b = L.pts[k + 1], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
        if (len < 1e-3) continue;
        const tx = dx / len, ty = dy / len, sg = L.side === 0 ? 1 : -1; // 왼쪽 벽은 도로가 오른쪽 → n = (ty, −tx)
        const w = { ax: a.x, ay: a.y, tx, ty, len, nx: ty * sg, ny: -tx * sg, z: Math.min(a.z, b.z), kind: a.kind };
        const id = this.list.push(w) - 1;
        const x0 = Math.floor((Math.min(a.x, b.x) - 2) / cell), x1 = Math.floor((Math.max(a.x, b.x) + 2) / cell);
        const y0 = Math.floor((Math.min(a.y, b.y) - 2) / cell), y1 = Math.floor((Math.max(a.y, b.y) + 2) / cell);
        for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) { const key = gx * 100003 + gy; let c = this.map.get(key); if (!c) this.map.set(key, (c = [])); c.push(id); }
      }
    }
  }
  // (x, y) 둘레 r m 안 벽 조각 (out 배열에 담음)
  near(x, y, r, out) {
    out.length = 0;
    const c = this.cell, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), y0 = Math.floor((y - r) / c), y1 = Math.floor((y + r) / c);
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
      const L = this.map.get(gx * 100003 + gy);
      if (L) for (const id of L) if (!out.includes(this.list[id])) out.push(this.list[id]);
    }
    return out;
  }
}

// 관중석 자리: 메인 직선 바깥(오른쪽)·T1 바깥·헤어핀 바깥·마지막 코너 바깥, 벽 뒤 8m (가운데 금 안에 들어갈 때만)
function standSpots(track, edge) {
  const out = [], N = track.count, seg = track.seg;
  const want = [{ s0: -80, s1: 110, side: 1, name: 'main' }, { s0: edge.corners[edge.corners.length - 2].s0 - 230, s1: edge.corners[edge.corners.length - 2].s0 - 60, side: 1, name: 'boost' }];
  for (const c of edge.corners) {
    const big = c.item === 5;
    if (big) want.push({ s0: c.s0 - 40, s1: c.s1 + 30, side: c.deg > 0 ? 1 : 0, name: `c${c.item}` });
  }
  for (const w of want) {
    let run = null;
    for (let s = w.s0; s <= w.s1; s += seg * 2) {
      const i = ((Math.round(s / seg) % N) + N) % N, B = edge.bar[w.side][i];
      const ok = edge.vor[w.side][i] > B + 32;
      if (ok) { if (!run) run = { side: w.side, name: w.name, from: i, to: i }; else run.to = i; }
      else if (run) { if (span(run, N) > 30 / seg) out.push(run); run = null; }
    }
    if (run && span(run, N) > 30 / seg) out.push(run);
  }
  return out;
}
const span = (r, N) => (r.to - r.from + N) % N;

// 제동 거리 판 (150 · 100 · 50 m): 긴 직선 끝 느린 코너 앞, 바깥쪽 벽 앞
function brakeBoards(track, edge) {
  const out = [];
  for (const c of edge.corners) {
    if (c.R > 60 || c.pre < 200) continue;
    const side = c.deg > 0 ? 1 : 0;
    for (const m of [150, 100, 50]) out.push({ s: c.s0 - m, side, m });
  }
  return out;
}

// 표본 i, 옆 거리 d(+ 왼쪽)의 땅 종류 (KIND): 0 도로·연석·아스팔트 탈출로·피트 · 1 풀 · 4 자갈. 벽 밖은 풀
export function edgeKind(edge, R, i, d) {
  const side = d >= 0 ? 0 : 1, ad = Math.abs(d);
  if (ad <= R + edge.kerb[side][i] + 0.02) return 0;
  if (ad <= R + edge.asph[side][i]) return 0;
  if (ad <= R + edge.asph[side][i] + edge.grav[side][i]) return 4;
  if (side === 0 && edge.barKind[0][i] === 2 && ad > R + EDGE.pit.wall) return 0; // 피트 길
  return 1;
}

// ---------- 땅 (지형·땅 종류) ----------
// 기본 지형: 서킷 둘레는 낮은 구릉, 멀리 갈수록 높은 언덕 (바다 없음)
export function circuitBase(x, y) {
  const r = Math.hypot(x - 100, y - 400);
  const roll = 5 * Math.sin(x * 0.0061 + 0.4) * Math.sin(y * 0.0053 + 1.1) + 2.5 * Math.sin(x * 0.017 + y * 0.013);
  const hills = 70 * smooth(900, 2600, r) * (0.55 + 0.45 * Math.sin(Math.atan2(y - 400, x - 100) * 3 + 0.8));
  const far = 180 * smooth(2200, 6000, r) * (0.6 + 0.4 * Math.sin(x * 0.0009 + 2) * Math.cos(y * 0.0011));
  return 8 + roll + hills + far;
}

// 지형 높이 칸 (terrain.js buildTerrain과 같은 모양): 벽 안쪽은 도로 높이 그대로 평평 (탈출로·풀), 벽 밖 70m에 걸쳐 기본 지형으로
// near = 가까운 도로까지 거리, nearI = 그 표본, roadDist = 나무·관중석 자리 (벽 밖 거리 + wallHalf)
export function buildCircuitTerrain(track, edge, { cell = 6, margin = 700, reach = 200 } = {}) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < track.count; i++) { x0 = Math.min(x0, track.x[i]); x1 = Math.max(x1, track.x[i]); y0 = Math.min(y0, track.y[i]); y1 = Math.max(y1, track.y[i]); }
  x0 -= margin; y0 -= margin; x1 += margin; y1 += margin;
  const nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1;
  const near = new Float32Array(nx * ny).fill(Infinity), nearI = new Int32Array(nx * ny).fill(-1), sd = new Float32Array(nx * ny);
  const r = Math.ceil(reach / cell);
  for (let i = 0; i < track.count; i += 2) {
    const cx = Math.round((track.x[i] - x0) / cell), cy = Math.round((track.y[i] - y0) / cell), tnx = -track.ty[i], tny = track.tx[i];
    for (let gy = Math.max(0, cy - r); gy <= Math.min(ny - 1, cy + r); gy++) {
      for (let gx = Math.max(0, cx - r); gx <= Math.min(nx - 1, cx + r); gx++) {
        const dx = x0 + gx * cell - track.x[i], dy = y0 + gy * cell - track.y[i], d = Math.hypot(dx, dy), kk = gy * nx + gx;
        if (d < near[kk]) { near[kk] = d; nearI[kk] = i; sd[kk] = dx * tnx + dy * tny; }
      }
    }
  }
  // 관중석·피트 건물 자리는 나무를 안 심음 (벽 밖으로 더 비움): 표본·쪽마다 m
  const clr = [new Float32Array(track.count), new Float32Array(track.count)], N = track.count;
  const mark = (side, from, to, m) => { for (let k = -15; k <= ((to - from + N) % N) + 15; k++) { const i = (from + k + N) % N; clr[side][i] = Math.max(clr[side][i], m); } };
  for (const st of edge.stands || []) mark(st.side, st.from, st.to, 30);
  if (edge.pit) mark(0, ((Math.round(edge.pit.s0 / track.seg) % N) + N) % N, ((Math.round(edge.pit.s1 / track.seg) % N) + N) % N, 44);
  const h = new Float32Array(nx * ny), beyond = new Float32Array(nx * ny);
  for (let gy = 0; gy < ny; gy++) {
    for (let gx = 0; gx < nx; gx++) {
      const kk = gy * nx + gx, x = x0 + gx * cell, y = y0 + gy * cell, b = circuitBase(x, y), i = nearI[kk];
      if (i < 0) { h[kk] = b; beyond[kk] = Infinity; continue; }
      const side = sd[kk] >= 0 ? 0 : 1, B = edge.bar[side][i], over = near[kk] - B;
      beyond[kk] = over - clr[side][i];
      const w = smooth(14, 80, over);
      h[kk] = (track.z[i] - 0.06) * (1 - w) + b * w;
    }
  }
  const heightAt = (x, y) => {
    const fx = Math.min(nx - 1.001, Math.max(0, (x - x0) / cell)), fy = Math.min(ny - 1.001, Math.max(0, (y - y0) / cell));
    const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const a = h[iy * nx + ix], b2 = h[iy * nx + ix + 1], c = h[(iy + 1) * nx + ix], d = h[(iy + 1) * nx + ix + 1];
    return (a * (1 - tx) + b2 * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };
  const at = (x, y) => { const gx = Math.round((x - x0) / cell), gy = Math.round((y - y0) / cell); return gx < 0 || gy < 0 || gx >= nx || gy >= ny ? -1 : gy * nx + gx; };
  // 나무·덤불 자리용: 벽 밖으로 얼마나 (+ wallHalf: forest·props가 wallHalf + 여유로 거름)
  const roadDist = (x, y) => { const kk = at(x, y); return kk < 0 ? Infinity : beyond[kk] + track.wallHalf; };
  return { x0, y0, cell, nx, ny, h, heightAt, roadDist, base: circuitBase, near, nearI };
}

// 뒷직선 가운데 육교: 코스 자리 · 양쪽 끝 (길 가운데에서 m) · 상판 밑과 위 (길 위 m) · 앞뒤 반폭 — 그림 js/env/circuitview.js, 부딪힘 js/over.js
export function footbridge(track) {
  const E = track.edge, N = track.count, c = E.corners.find((k) => k.item === 9) || E.corners[Math.floor(E.corners.length / 2)], i = ((Math.round(((c.s0 + c.s1) / 2 - 120) / track.seg) % N) + N) % N;
  return { i, s: track.s[i], left: E.bar[0][i] + 2, right: E.bar[1][i] + 2, z0: 7, z1: 8.6, half: 1.55 };
}

// 물리용 땅 (terrain.js makeGround와 같은 모양): 벽 안쪽은 도로 높이 + 종류(도로·연석·아스팔트·자갈·풀), 밖은 지형
export function makeCircuitGround(track, terrain) {
  const edge = track.edge, R = track.roadHalf, N = track.count;
  function near(x, y, z, hint, out) {
    const q = track.closest(x, y, hint, z, out);
    q.px = x; q.py = y; q.bridge = false;
    return q;
  }
  function at(x, y, q, out) {
    const th = terrain.heightAt(x, y);
    out.h = th; out.kind = 1; out.d = Infinity; out.rz = 0;
    if (!q) return out;
    const ox = x - q.px, oy = y - q.py, along = ox * q.tx + oy * q.ty;
    const d = q.d + ox * q.nx + oy * q.ny, ad = Math.abs(d), i = ((q.i + Math.round(along / track.seg)) % N + N) % N;
    const rz = q.z + q.gz * along, side = d >= 0 ? 0 : 1;
    out.d = d; out.rz = rz; out.i = i;
    if (ad > edge.bar[side][i] + 0.6) return out; // 벽 밖: 지형
    const kind = edgeKind(edge, R, i, d);
    out.kind = kind;
    out.h = rz + (ad <= R ? 0.03 : ad <= R + edge.kerb[side][i] ? 0.05 : kind === 0 ? 0.02 : kind === 4 ? 0 : -0.04);
    return out;
  }
  const kindOf = () => 1;
  return { near, at, kindOf, heightAt: terrain.heightAt };
}
