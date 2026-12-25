// 회색 상자 서킷: 중심선(닫힌 곡선) + 폭 + 높이. 물리·화면·테스트가 같이 씀 (순수 JS)
// 평면 좌표(X 동쪽, Y 북쪽, 반시계 +), Z = 높이(해수면 0), 단위 m

// 첫 코스: 산길·해안 '8자 고가' (사용자가 후보 C로 고름). 남서쪽이 바다
export const TRACK = {
  name: '8자 고가',
  roadHalf: 6.75, // 도로 폭 13.5m (v0.210 사용자 "길이 너무 좁아" → '1.5배, 13.5m' · '네 맵 다', 예전 9m)
  wallHalf: 8.25, // 중심선에서 가드레일까지 → 갓길 1.5m (예전 6)
  // 중심선 제어점 [x, y, 높이], 달리는 순서. (0,0)에서 한 번은 아래(10m), 한 번은 다리 위(22m)로 지나감
  // (v0.074 사용자 요청 "공중에서 차가 뒷 배경으로 석양 지나는 장면 — 도로 중간에 끊고 살짝 위로 솟게 해서 점프") 사용자 결정: 8자 다리 앞 언덕길,
  //   시속 110km는 돼야 넘음 → 출발선부터 s m에서 끊김(gap m), 그 앞 ramp m 동안 도로가 rise m까지 솟음 (끝 기울기 = 솟는 평균 기울기 × kick),
  //   끊긴 자리 앞뒤 span m는 고가(다리 상판 + 기둥, 밑은 맨땅). 건너편 끝 edge m 안에선 도로보다 face m 넘게 낮게 온 차에겐 도로가 없음 (끝 벽에 박혀 떨어짐)
  // (v0.081 사용자 요청 "점프 구간 길게 · 커브 다음이라 어려워 · 끊길 때 도로가 위로 휘어 높이 · 착지 손상 많이 줄여" — 사용자 결정 '많이 크게')
  //   다리(8자 교차) 건너 곧은 길로 옮김 (커브 끝에서 약 140m 곧게 달려가 솟기 시작), 끝 기울기 15° (rise·kick), 틈 35m
  jump: { s: 1290, gap: 35, ramp: 42, rise: 5.1, kick: 2.4, span: 50, edge: 2.5, face: 0.2 },
  points: [
    [-300, -60, 8], [-150, -80, 9], [-60, -50, 10], [0, 0, 10], [70, 60, 12], [150, 140, 18], [250, 160, 24],
    [320, 110, 30], [330, 20, 34], [280, -50, 33], [200, -80, 30], [130, -110, 26], [60, -60, 23], [0, 0, 22],
    [-60, 60, 21], [-150, 130, 18], [-260, 140, 14], [-350, 80, 11], [-380, 0, 9],
  ],
};

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]); // 수평 거리
const dist3 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

// 구심 Catmull-Rom (꼬임·뾰족함 없이 제어점을 지나는 곡선), 점은 [x, y, z]
function crPoint(p0, p1, p2, p3, u) {
  const t1 = Math.sqrt(dist3(p0, p1)) || 1e-6;
  const t2 = t1 + (Math.sqrt(dist3(p1, p2)) || 1e-6);
  const t3 = t2 + (Math.sqrt(dist3(p2, p3)) || 1e-6);
  const t = t1 + (t2 - t1) * u;
  const lerp = (a, b, ta, tb) => {
    const k = (t - ta) / (tb - ta);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  };
  const a1 = lerp(p0, p1, 0, t1), a2 = lerp(p1, p2, t1, t2), a3 = lerp(p2, p3, t2, t3);
  const b1 = lerp(a1, a2, 0, t2), b2 = lerp(a2, a3, t1, t3);
  return lerp(b1, b2, t1, t2);
}

// closest() 안에서 쓰는 자리 (가장 가까운 거리², 표본 번호, 두 표본 사이 위치) — 새 물건을 만들지 않게 (v0.029)
const BEST = new Float64Array(3);
function segTest(t, i, x, y, z) {
  const i2 = (i + 1) % t.count;
  const ax = t.x[i], ay = t.y[i];
  const ex = t.x[i2] - ax, ey = t.y[i2] - ay;
  const L2 = ex * ex + ey * ey || 1;
  let k = ((x - ax) * ex + (y - ay) * ey) / L2;
  k = k < 0 ? 0 : k > 1 ? 1 : k;
  const px = ax + ex * k - x, py = ay + ey * k - y;
  let d2 = px * px + py * py;
  if (z !== null) { const dz = t.z[i] + (t.z[i2] - t.z[i]) * k - z; d2 += 4 * dz * dz; }
  if (d2 < BEST[0]) { BEST[0] = d2; BEST[1] = i; BEST[2] = k; }
}

export class Track {
  constructor(def = TRACK, step = 1) {
    this.name = def.name;
    this.roadHalf = def.roadHalf;
    this.wallHalf = def.wallHalf;
    // (v0.044 서킷) open: 가드레일 없음 — wallHalf 밖으로는 그대로 나가 3D 물리 (탈출로·자갈·벽은 this.edge), grid: 출발 자리 간격
    this.open = !!def.open;
    this.grid = def.grid || null;
    this.groundReach = def.groundReach || this.wallHalf + 8; // 맵 밖 물리가 도로 옆 땅 종류를 보는 거리
    this.edge = null;
    // (v0.116 사막) desert: 사막 협곡 맵 (화면이 바다·숲 대신 협곡을 그림), railGaps: 처음부터 없는 가드레일 [{ side 0 왼쪽·1 오른쪽, s0, s1 }] (지름길 구멍)
    this.desert = !!def.desert;
    this.winter = !!def.winter; // (v0.143) 겨울 산장
    this.block = !!def.block; // (네모 세상) 갓길 블록도 포장
    this.city = !!def.city; this.decks = def.decks || []; this.tunnel = def.tunnel || null; // (도시) decks: 고가 구간 [[s0, s1]], tunnel: 천장이 있는 구간 [s0, s1]
    this.skyIn = def.skyIn || null; this.skyLow = def.skyLow || 0; this.roof = def.roof || 0; this.skyMax = def.skyMax || 0; // (네모 세상) skyMax: 이보다 키가 큰 것은 날아서 넘지 않음 · (도시) skyIn: 나는 썰매가 막히는 자리 (js/city.js citySky). 난간은 넘어가고 빌딩은 못 넘음 — 꼭대기가 skyLow보다 낮은 것(옹벽)만 넘음. roof: 터널 천장 높이
    this.railGaps = def.railGaps || []; this.cuts = def.cuts || null; // (v0.207) cuts: 지름길마다 AI가 다니는 길 [{ mu 땅 접지 m/s², path [[x, y]…] }] (js/ai.js)
    this.terrainOpts = def.terrain || null;
    // 1) 촘촘한 꺾은선 (높이 없으면 0)
    const P = def.points.map((q) => [q[0], q[1], q[2] || 0]), n = P.length, raw = [];
    for (let i = 0; i < n; i++) {
      const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      for (let k = 0; k < 120; k++) raw.push(crPoint(p0, p1, p2, p3, k / 120));
    }
    // 2) 일정 간격(step m)으로 다시 뽑기
    const cum = [0];
    for (let i = 1; i <= raw.length; i++) cum.push(cum[i - 1] + dist(raw[i - 1], raw[i % raw.length]));
    const total = cum[raw.length];
    const N = Math.max(8, Math.round(total / step));
    this.length = total;
    this.count = N;
    this.x = new Float64Array(N); this.y = new Float64Array(N); this.z = new Float64Array(N);
    this.tx = new Float64Array(N); this.ty = new Float64Array(N);
    this.gz = new Float64Array(N); // 오르막 기울기 dz/ds (+ = 오르막)
    this.s = new Float64Array(N);
    let j = 0;
    for (let i = 0; i < N; i++) {
      const target = (i / N) * total;
      while (cum[j + 1] < target) j++;
      const a = raw[j], b = raw[(j + 1) % raw.length];
      const k = (target - cum[j]) / (cum[j + 1] - cum[j] || 1);
      this.x[i] = a[0] + (b[0] - a[0]) * k;
      this.y[i] = a[1] + (b[1] - a[1]) * k;
      this.z[i] = a[2] + (b[2] - a[2]) * k;
      this.s[i] = target;
    }
    this.seg = total / N; // 표본 사이 거리
    // (v0.074) 점프대: 끊긴 자리 앞 도로가 살짝 솟음 (3차 곡선 — 처음 기울기 0, 끝 기울기 kick배)
    this.jump = def.jump || null;
    this.gap = null;
    if (this.jump) {
      const J = this.jump, m = J.kick;
      for (let i = 0; i < N; i++) {
        const t = (this.s[i] - (J.s - J.ramp)) / J.ramp;
        if (t > 0 && t <= 1) this.z[i] += J.rise * ((m - 2) * t ** 3 + (3 - m) * t * t);
      }
      this.gap = [J.s, J.s + J.gap];
      // 틈 속 점 높이는 양쪽 끝을 잇는 직선 (가까운 도로 찾기가 솟은 끝에서 머뭇거리지 않게 — 틈 속엔 도로가 없음)
      let a = 0;
      while (!this.inGap(this.s[a])) a = (a + 1) % N;
      a = (a - 1 + N) % N;
      let b = (a + 1) % N;
      while (this.inGap(this.s[b])) b = (b + 1) % N;
      const span = ((this.s[b] - this.s[a]) % total + total) % total;
      for (let i = (a + 1) % N; i !== b; i = (i + 1) % N) {
        const k = (((this.s[i] - this.s[a]) % total + total) % total) / span;
        this.z[i] = this.z[a] + (this.z[b] - this.z[a]) * k;
      }
      this.lip = [a, b]; // 틈 앞뒤 마지막 도로 점
    }
    // (v0.143 겨울) 얼음길: ice[i] 0~1 (접지 iceGrip배까지), wide[i] 도로가 양옆으로 더 넓어진 m
    this.ice = this.wide = null; this.iceGrip = 1;
    if (def.ice) {
      const I = def.ice; this.ice = new Float32Array(N); this.wide = new Float32Array(N); this.iceGrip = I.grip;
      for (let i = 0; i < N; i++) { const t = Math.min(this.s[i] - I.s0, I.s1 - this.s[i]), k = Math.min(1, Math.max(0, t / I.ramp)); this.ice[i] = Math.min(1, Math.max(0, t / 4)); this.wide[i] = I.wide * k * k * (3 - 2 * k); }
    }
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N;
      const dx = this.x[b] - this.x[a], dy = this.y[b] - this.y[a];
      const l = Math.hypot(dx, dy) || 1;
      this.tx[i] = dx / l; this.ty[i] = dy / l;
      this.gz[i] = (this.z[b] - this.z[a]) / l;
    }
    // (v0.074) 틈 가장자리 점은 틈 쪽 점을 빼고 한쪽으로 기울기 (안 그러면 솟은 끝과 틈 속 점 사이 높이 차가 기울기로 들어감)
    if (this.gap) for (let i = 0; i < N; i++) {
      if (this.inGap(this.s[i])) continue;
      const a = (i - 1 + N) % N, b = (i + 1) % N;
      if (this.inGap(this.s[b])) this.gz[i] = (this.z[i] - this.z[a]) / (Math.hypot(this.x[i] - this.x[a], this.y[i] - this.y[a]) || 1);
      else if (this.inGap(this.s[a])) this.gz[i] = (this.z[b] - this.z[i]) / (Math.hypot(this.x[b] - this.x[i], this.y[b] - this.y[i]) || 1);
    }
    // 다리: 다른 구간 위를 지나가는 곳 (수평으로는 가깝고 높이는 4m 넘게 위)
    this.bridge = new Uint8Array(N);
    { // (높이·가로 거리를 먼저 견줌 — 거의 다 여기서 걸러져서 훨씬 빠름, 결과는 같음)
      const X = this.x, Y = this.y, Z = this.z, S = this.s, R = this.wallHalf + 26;
      for (let i = 0; i < N; i++) {
        const x = X[i], y = Y[i], z = Z[i] - 4, s = S[i];
        for (let j = 0; j < N; j++) {
          if (!(z > Z[j])) continue;
          const dx = x - X[j], dy = y - Y[j]; if (dx >= R || dx <= -R || dy >= R || dy <= -R || dx * dx + dy * dy >= R * R) continue;
          const ds = Math.abs(s - S[j]); if (Math.min(ds, total - ds) < 150) continue;
          this.bridge[i] = 1; break;
        }
      }
    }
    if (this.city) this.bridge.fill(0); // (도시) 고가는 정해 둔 구간만
    for (const [a, b] of this.decks) for (let i = 0; i < N; i++) if (this.s[i] >= a && this.s[i] <= b) this.bridge[i] = 1;
    // (v0.074) 끊긴 자리 앞뒤는 고가 (상판 + 기둥, 밑은 맨땅 — 떨어지면 아래로)
    if (this.gap) for (let i = 0; i < N; i++) if (this.s[i] > this.gap[0] - this.jump.span && this.s[i] < this.gap[1] + this.jump.span) this.bridge[i] = 1;
  }

  // (v0.074) 코스 위치 s가 끊긴 자리(점프대 틈) 안인가
  inGap(s) {
    if (!this.gap) return false;
    const L = this.length, d = (((s - this.gap[0]) % L) + L) % L;
    return d < this.gap[1] - this.gap[0];
  }

  // (v0.116) 코스 위치 s, 쪽 side에 가드레일이 처음부터 없나 (지름길 구멍)
  railGone(side, s) {
    const L = this.length;
    for (const g of this.railGaps) {
      if (g.side !== side) continue;
      const d = (((s - g.s0) % L) + L) % L;
      if (d < g.s1 - g.s0) return true;
    }
    return false;
  }

  // 출발 위치·방향
  start() {
    return { x: this.x[0], y: this.y[0], z: this.z[0], heading: Math.atan2(this.ty[0], this.tx[0]) };
  }

  // 점 (x, y)에서 가장 가까운 중심선 위치.
  // d = 옆으로 떨어진 거리(+ = 진행 방향 왼쪽), s = 출발선부터 거리
  // hint: 지난번 i (근처만 찾아서 빠름). 없거나 너무 멀면 전체에서 찾음
  // z: 지금 높이를 주면 다리 위/아래처럼 겹친 곳에서 높이가 맞는 쪽을 고름
  // out: 결과를 담을 물건 (v0.029: 물리가 1초에 수천 번 부르니 새로 만들지 않게 — 없으면 새로)
  closest(x, y, hint = -1, z = null, out = null) {
    const N = this.count;
    BEST[0] = Infinity; BEST[1] = -1; BEST[2] = 0;
    if (hint >= 0) for (let o = -40; o <= 40; o++) segTest(this, (hint + o + N) % N, x, y, z);
    if (hint < 0 || BEST[0] > (this.wallHalf * 2) ** 2) this._scan(x, y, z);
    const i = BEST[1], bestK = BEST[2], i2 = (i + 1) % N;
    // 접선은 두 표본 사이를 보간
    let tx = this.tx[i] + (this.tx[i2] - this.tx[i]) * bestK;
    let ty = this.ty[i] + (this.ty[i2] - this.ty[i]) * bestK;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    const cx = this.x[i] + (this.x[i2] - this.x[i]) * bestK;
    const cy = this.y[i] + (this.y[i2] - this.y[i]) * bestK;
    const nx = -ty, ny = tx; // 왼쪽 방향
    const r = out || {};
    r.i = i; r.s = this.s[i] + this.seg * bestK; r.d = (x - cx) * nx + (y - cy) * ny;
    r.cx = cx; r.cy = cy; r.z = this.z[i] + (this.z[i2] - this.z[i]) * bestK;
    r.gz = this.gz[i] + (this.gz[i2] - this.gz[i]) * bestK;
    r.tx = tx; r.ty = ty; r.nx = nx; r.ny = ny;
    return r;
  }

  // 전체에서 가장 가까운 곳 (v0.059 최적화: 결과는 전부 훑기와 같음) — 격자 칸마다 그 칸에 걸친 구간을 적어 두고,
  // 점이 있는 칸부터 둘레로 넓혀 가며 찾다가, 아직 안 본 칸의 구간은 다 지금 찾은 것보다 멀다는 게 확실하면 멈춤
  // (예전엔 맵 밖을 달리는 차마다 물리 스텝마다 구간 전부를 훑었음)
  _scan(x, y, z) {
    const G = this._grid || this._buildGrid(), C = G.c;
    const cx = Math.floor((x - G.x0) / C), cy = Math.floor((y - G.y0) / C);
    const stamp = ++G.stamp, seen = G.seen;
    const maxR = Math.max(G.nx, G.ny) + Math.max(Math.abs(cx), Math.abs(cy), Math.abs(cx - G.nx), Math.abs(cy - G.ny));
    for (let r = 0; r <= maxR; r++) {
      for (let gy = cy - r; gy <= cy + r; gy++) {
        if (gy < 0 || gy >= G.ny) continue;
        const edge = gy === cy - r || gy === cy + r;
        for (let gx = cx - r; gx <= cx + r; gx += edge ? 1 : 2 * r || 1) {
          if (gx < 0 || gx >= G.nx) continue;
          const cell = G.cells[gy * G.nx + gx];
          if (cell) for (let j = 0; j < cell.length; j++) { const i = cell[j]; if (seen[i] !== stamp) { seen[i] = stamp; segTest(this, i, x, y, z); } }
        }
      }
      // 아직 안 본 구간까지의 가장 짧은 가로 거리 = 점에서 지금까지 본 네모 밖까지
      const lo = Math.min(x - (G.x0 + (cx - r) * C), G.x0 + (cx + r + 1) * C - x, y - (G.y0 + (cy - r) * C), G.y0 + (cy + r + 1) * C - y);
      if (lo > 0 && BEST[0] <= lo * lo) return;
    }
  }
  _buildGrid() {
    const N = this.count, C = 40;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < N; i++) { x0 = Math.min(x0, this.x[i]); y0 = Math.min(y0, this.y[i]); x1 = Math.max(x1, this.x[i]); y1 = Math.max(y1, this.y[i]); }
    const nx = Math.max(1, Math.ceil((x1 - x0) / C) + 1), ny = Math.max(1, Math.ceil((y1 - y0) / C) + 1), cells = new Array(nx * ny);
    for (let i = 0; i < N; i++) {
      const i2 = (i + 1) % N;
      const ax = Math.floor((Math.min(this.x[i], this.x[i2]) - x0) / C), bx = Math.floor((Math.max(this.x[i], this.x[i2]) - x0) / C);
      const ay = Math.floor((Math.min(this.y[i], this.y[i2]) - y0) / C), by = Math.floor((Math.max(this.y[i], this.y[i2]) - y0) / C);
      for (let gy = ay; gy <= by; gy++) for (let gx = ax; gx <= bx; gx++) (cells[gy * nx + gx] || (cells[gy * nx + gx] = [])).push(i);
    }
    return (this._grid = { c: C, x0, y0, nx, ny, cells, seen: new Uint32Array(N), stamp: 0 });
  }

  // 노면: 0 = 도로, 1 = 도로 밖(벽 안쪽). i(표본)를 주면 서킷 연석·아스팔트 탈출로도 도로
  surface(d, i = -1) {
    const ad = Math.abs(d);
    if (ad <= this.roadHalf || this.city || this.block) return 0; // (도시·네모 세상: 갓길도 포장 — 안 미끄럽고 흙도 없음)
    if (this.wide && i >= 0 && this.wide[i] > 0 && ad <= this.roadHalf + this.wide[i]) return 0; // (v0.143 얼음길)
    const e = this.edge;
    if (e && i >= 0) { const side = d >= 0 ? 0 : 1; if (ad <= this.roadHalf + Math.max(e.kerb[side][i], e.asph[side][i])) return 0; }
    return 1;
  }

  // (v0.143) 그 표본에서 가드레일·갓길 끝까지 · 접지 배율 (얼음)
  wallAt(i) { return this.wallHalf + (this.wide ? this.wide[i] : 0); }
  gripAt(i) { return this.ice ? 1 - (1 - this.iceGrip) * this.ice[i] : 1; }

  // (v0.044 서킷) 연석 폭 (그 표본·쪽, 없으면 0)
  kerbAt(d, i) {
    const e = this.edge;
    return e && i >= 0 ? e.kerb[d >= 0 ? 0 : 1][i] : 0;
  }
}
