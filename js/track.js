// 회색 상자 서킷: 중심선(닫힌 곡선) + 폭. 물리·화면·테스트가 같이 씀 (순수 JS)
// 평면 좌표(X 동쪽, Y 북쪽, 반시계 +), 단위 m

export const TRACK = {
  roadHalf: 6, // 도로 반폭 → 도로 폭 12m (임시값)
  wallHalf: 14, // 중심선에서 벽까지 → 도로 밖 여유 8m (임시값)
  // 중심선 제어점, 달리는 순서 (임시 코스: 긴 직선 · 큰 왼쪽 굽이 · S자 · 헤어핀 · 오른쪽 굽이)
  points: [
    [0, 0], [260, 0], [520, 0], [640, 30], [700, 130], [680, 240], [590, 300],
    [470, 300], [400, 340], [330, 300], [260, 340], [190, 400], [170, 500],
    [110, 560], [30, 530], [20, 440], [-10, 340], [-110, 290], [-170, 190],
    [-160, 80], [-100, 15],
  ],
};

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

// 구심 Catmull-Rom (꼬임·뾰족함 없이 제어점을 지나는 곡선)
function crPoint(p0, p1, p2, p3, u) {
  const t1 = Math.sqrt(dist(p0, p1)) || 1e-6;
  const t2 = t1 + (Math.sqrt(dist(p1, p2)) || 1e-6);
  const t3 = t2 + (Math.sqrt(dist(p2, p3)) || 1e-6);
  const t = t1 + (t2 - t1) * u;
  const lerp = (a, b, ta, tb) => {
    const k = (t - ta) / (tb - ta);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const a1 = lerp(p0, p1, 0, t1), a2 = lerp(p1, p2, t1, t2), a3 = lerp(p2, p3, t2, t3);
  const b1 = lerp(a1, a2, 0, t2), b2 = lerp(a2, a3, t1, t3);
  return lerp(b1, b2, t1, t2);
}

export class Track {
  constructor(def = TRACK, step = 1) {
    this.roadHalf = def.roadHalf;
    this.wallHalf = def.wallHalf;
    // 1) 촘촘한 꺾은선
    const P = def.points, n = P.length, raw = [];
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
    this.x = new Float64Array(N); this.y = new Float64Array(N);
    this.tx = new Float64Array(N); this.ty = new Float64Array(N);
    this.s = new Float64Array(N);
    let j = 0;
    for (let i = 0; i < N; i++) {
      const target = (i / N) * total;
      while (cum[j + 1] < target) j++;
      const a = raw[j], b = raw[(j + 1) % raw.length];
      const k = (target - cum[j]) / (cum[j + 1] - cum[j] || 1);
      this.x[i] = a[0] + (b[0] - a[0]) * k;
      this.y[i] = a[1] + (b[1] - a[1]) * k;
      this.s[i] = target;
    }
    this.seg = total / N; // 표본 사이 거리
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N;
      const dx = this.x[b] - this.x[a], dy = this.y[b] - this.y[a];
      const l = Math.hypot(dx, dy) || 1;
      this.tx[i] = dx / l; this.ty[i] = dy / l;
    }
  }

  // 출발 위치·방향
  start() {
    return { x: this.x[0], y: this.y[0], heading: Math.atan2(this.ty[0], this.tx[0]) };
  }

  // 점 (x, y)에서 가장 가까운 중심선 위치.
  // d = 옆으로 떨어진 거리(+ = 진행 방향 왼쪽), s = 출발선부터 거리
  // hint: 지난번 i (근처만 찾아서 빠름). 없거나 너무 멀면 전체에서 찾음
  closest(x, y, hint = -1) {
    const N = this.count;
    let best = -1, bestD2 = Infinity, bestK = 0;
    const test = (i) => {
      const i2 = (i + 1) % N;
      const ax = this.x[i], ay = this.y[i];
      const ex = this.x[i2] - ax, ey = this.y[i2] - ay;
      const L2 = ex * ex + ey * ey || 1;
      let k = ((x - ax) * ex + (y - ay) * ey) / L2;
      k = k < 0 ? 0 : k > 1 ? 1 : k;
      const px = ax + ex * k - x, py = ay + ey * k - y;
      const d2 = px * px + py * py;
      if (d2 < bestD2) { bestD2 = d2; best = i; bestK = k; }
    };
    if (hint >= 0) for (let o = -40; o <= 40; o++) test((hint + o + N) % N);
    if (hint < 0 || bestD2 > (this.wallHalf * 2) ** 2) for (let i = 0; i < N; i++) test(i);
    const i = best, i2 = (i + 1) % N;
    // 접선은 두 표본 사이를 보간
    let tx = this.tx[i] + (this.tx[i2] - this.tx[i]) * bestK;
    let ty = this.ty[i] + (this.ty[i2] - this.ty[i]) * bestK;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    const cx = this.x[i] + (this.x[i2] - this.x[i]) * bestK;
    const cy = this.y[i] + (this.y[i2] - this.y[i]) * bestK;
    const nx = -ty, ny = tx; // 왼쪽 방향
    const d = (x - cx) * nx + (y - cy) * ny;
    return { i, s: this.s[i] + this.seg * bestK, d, cx, cy, tx, ty, nx, ny };
  }

  // 노면: 0 = 도로, 1 = 도로 밖(벽 안쪽)
  surface(d) {
    return Math.abs(d) <= this.roadHalf ? 0 : 1;
  }
}
