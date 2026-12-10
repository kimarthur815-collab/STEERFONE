// 맵 밖으로 떨어진 차의 3D 강체 (v0.038 사용자 요청 "가드레일 박고 땅에 떨어지면서 구를 때 너무 물리엔진을 무시하는 것 같고 부자연스러워")
// 예전엔 구르는 빠르기를 정해 두고 돌리다 땅에 닿으면 0·180°로 끌어당겼음 → 이젠 무게·관성·땅 닿는 점마다 충격·마찰로 저절로 구름
// 좌표: 게임 물리와 같음 (X 동, Y 북, Z 위, m). 몸 좌표 = (앞 f, 왼쪽 l, 위 u), 원점 = 무게중심
// 땅은 track.groundAt(x, y) — 무게중심 둘레 세 점으로 기운 평면을 만들어 씀. 0 아래(바다)는 물 위 0에서 뜨고 물에 막힘
// 순수 JS (three.js 없음: 물리·테스트가 같이 씀)

export const TUMBLE = {
  inertia: [560, 2200, 2400], // 몸 축 관성 (앞뒤 축으로 구름·옆 축으로 앞뒤 뒤집힘·위 축으로 돎, kg·m²) — 4.5×1.9×1.2m 상자 1350kg
  cg: 0.4, // 무게중심 높이 (바퀴 바닥에서, 물리 CAR.cgHeight)
  wheelK: 70000, wheelC: 6000, // 바퀴(서스펜션) 하나: 스프링 N/m · 댐퍼 N·s/m
  wheelLat: 0.95, wheelRoll: 0.03, // 바퀴로 섰을 때 옆 미끄러짐 마찰 · 굴러가는 저항 (구르는 쪽으로는 잘 굴러감)
  plow: 0.12, plowMax: 1.6, // 흙·풀에서 옆으로 미끄러지면 바퀴가 파고들어 마찰이 커짐 (초속 1m마다 +0.12, 최대 +1.6) → 빠르게 옆으로 밀리면 걸려 넘어감
  body: 0.55, // 몸통이 땅(흙·풀)에 끌릴 때 마찰
  bounce: 0.22, bounceMin: 2, // 몸통이 땅에 부딪혀 튀는 정도 (초속 2m 밑은 안 튐 — 바닥에서 떨지 않게)
  drag: 0.45, spinDrag: 0.15, // 공기 (½ρC·A, 1/s)
  buoy: 1.15, waterDrag: 900, // 물: 다 잠기면 무게의 1.15배로 뜸, 점마다 물 저항 N·s/m
  hitMin: 4, hitK: 1.25, hitCap: 15, // 몸통이 초속 4m 넘게 부딪히면 그 자리 손상 (벽에 박은 세기로 치면 ×1.25), 한 번 떨어질 때 모두 합쳐 15%까지
};

// 차 모양 점 (모델 좌표: x 오른쪽, y 위 (바퀴 바닥 0), z 뒤) — 바퀴 4 + 몸통 (범퍼 아래·어깨·코·꼬리·지붕·날개)
const WHEELS = [[0.8, -0.045, -1.2], [-0.8, -0.045, -1.2], [0.8, -0.045, 1.4], [-0.8, -0.045, 1.4]];
const BODY = [
  [0.88, 0.12, -2.2], [-0.88, 0.12, -2.2], [0.88, 0.15, 2.2], [-0.88, 0.15, 2.2], // 앞뒤 아래 귀퉁이
  [0.7, 0.6, -2.25], [-0.7, 0.6, -2.25], [0.82, 0.92, 2.25], [-0.82, 0.92, 2.25], // 코·꼬리 위
  [0.97, 0.7, -1.2], [-0.97, 0.7, -1.2], [0.97, 0.74, 1.4], [-0.97, 0.74, 1.4], // 펜더 어깨 (바퀴 위)
  [0.97, 0.3, -1.2], [-0.97, 0.3, -1.2], [0.97, 0.3, 1.4], [-0.97, 0.3, 1.4], // 바퀴 옆 (옆으로 누우면 바퀴·문턱으로 섬)
  [0.95, 0.45, 0.1], [-0.95, 0.45, 0.1], // 문 가운데
  [0.62, 1.2, -0.25], [-0.62, 1.2, -0.25], [0.62, 1.19, 0.8], [-0.62, 1.19, 0.8], // 지붕 네 귀
  [0.78, 0.95, -0.45], [-0.78, 0.95, -0.45], // 앞유리 아래 귀 (A필러)
  [0.85, 1.16, 1.95], [-0.85, 1.16, 1.95], // 리어 윙 끝
];
// 모델 좌표 → 몸 좌표 (앞, 왼쪽, 위 − 무게중심)
const toBody = (p) => [-p[2], -p[0], p[1] - TUMBLE.cg];
const WB = WHEELS.map(toBody), BB = BODY.map(toBody);

// ---------- 작은 벡터·사원수 ----------
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// 사원수 [w, x, y, z] → 회전 행렬 열 (몸 → 세상): [앞, 왼쪽, 위]
function axes(q) {
  const [w, x, y, z] = q;
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ];
}
function fromAxes(f, l, u) { // 열 f, l, u → 사원수
  const m00 = f[0], m11 = l[1], m22 = u[2], tr = m00 + m11 + m22;
  let w, x, y, z;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (l[2] - u[1]) / s; y = (u[0] - f[2]) / s; z = (f[1] - l[0]) / s; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; w = (l[2] - u[1]) / s; x = s / 4; y = (l[0] + f[1]) / s; z = (u[0] + f[2]) / s; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; w = (u[0] - f[2]) / s; x = (l[0] + f[1]) / s; y = s / 4; z = (u[1] + l[2]) / s; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; w = (f[1] - l[0]) / s; x = (u[0] + f[2]) / s; y = (u[1] + l[2]) / s; z = s / 4; }
  const n = Math.hypot(w, x, y, z);
  return [w / n, x / n, y / n, z / n];
}
const toWorld = (A, b) => [A[0][0] * b[0] + A[1][0] * b[1] + A[2][0] * b[2], A[0][1] * b[0] + A[1][1] * b[1] + A[2][1] * b[2], A[0][2] * b[0] + A[1][2] * b[1] + A[2][2] * b[2]];
const toLocal = (A, w) => [dot(A[0], w), dot(A[1], w), dot(A[2], w)];

export class Tumble {
  // car: 떨어지기 시작하는 차 (x·y·z = 바퀴 바닥 기준점, heading·pitch·roll, u·v·r, 세상 속도는 vel로)
  constructor(car, vel, spin = [0, 0, 0]) {
    const h = car.heading, p = car.pitch || 0, ch = Math.cos(h), sh = Math.sin(h), cp = Math.cos(p), sp = Math.sin(p);
    const f = [ch * cp, sh * cp, sp], l0 = [-sh, ch, 0];
    let u = cross(f, l0);
    const rl = car.roll || 0; // (지금은 0)
    let l = l0;
    if (rl) { const c = Math.cos(rl), s = Math.sin(rl); l = add(scl(l0, c), u, s); u = cross(f, l); }
    this.q = fromAxes(f, l, u);
    this.p = add([car.x, car.y, car.z], u, TUMBLE.cg); // 무게중심
    this.v = vel.slice();
    this.w = add([0, 0, car.r || 0], toWorld(axes(this.q), spin)); // 세상 각속도 (+ 몸 축 회전 spin)
    this.hits = []; // 이번 스텝 몸통이 세게 부딪힌 곳 [앞, 왼쪽, 세기] (손상용)
  }

  _ground(track) {
    const g = (x, y) => (track && track.groundAt ? track.groundAt(x, y) : -1e9);
    const x = this.p[0], y = this.p[1], h0 = g(x, y);
    if (h0 < -1e8) return { h0, gx: 0, gy: 0, n: [0, 0, 1], x, y };
    const gx = (g(x + 1.5, y) - g(x - 1.5, y)) / 3, gy = (g(x, y + 1.5) - g(x, y - 1.5)) / 3;
    return { h0, gx, gy, n: norm([-gx, -gy, 1]), x, y };
  }

  // dt초 (물리 1/240초 그대로)
  step(dt, track, m) {
    const T = TUMBLE, A = axes(this.q), I = T.inertia;
    const invIw = (vec) => { const b = toLocal(A, vec); return toWorld(A, [b[0] / I[0], b[1] / I[1], b[2] / I[2]]); };
    const G = this._ground(track), n = G.n;
    const hAt = (x, y) => G.h0 + G.gx * (x - G.x) + G.gy * (y - G.y);
    let F = [0, 0, -9.81 * m], tau = [0, 0, 0];
    const sp = len(this.v);
    F = add(F, this.v, -T.drag * sp);
    const water = G.h0 < 0; // 바다: 물 위는 0
    // 바퀴: 서스펜션 스프링·댐퍼 + 굴러가는 쪽은 잘 구르고 옆으로는 미끄러지지 않으려 함 (차가 바로 섰을 때만)
    const upDot = dot(A[2], n);
    if (upDot > 0.25) {
      for (const wb of WB) {
        const r = toWorld(A, wb), pt = add(this.p, r), depth = (hAt(pt[0], pt[1]) - pt[2]) * n[2];
        if (depth <= 0) continue;
        const vp = add(this.v, cross(this.w, r)), vn = dot(vp, n);
        const Fn = Math.max(0, T.wheelK * depth - T.wheelC * vn) * Math.min(1, (upDot - 0.25) / 0.35);
        if (Fn <= 0) continue;
        const vt = add(vp, n, -vn), d = norm(add(A[0], n, -dot(A[0], n))), vl = dot(vt, d), vlat = add(vt, d, -vl);
        const latL = len(vlat), mu = T.wheelLat + Math.min(T.plowMax, T.plow * latL);
        const fLat = latL > 1e-6 ? scl(vlat, -Math.min(mu * Fn, 9000 * latL) / latL) : [0, 0, 0];
        const fLong = scl(d, -Math.sign(vl) * Math.min(T.wheelRoll * Fn, 4000 * Math.abs(vl)));
        const f = add(add(scl(n, Fn), fLat), fLong);
        F = add(F, f); tau = add(tau, cross(r, f));
      }
    }
    // 물: 잠긴 점마다 뜨는 힘 + 물 저항
    if (water) {
      const all = WB.concat(BB), per = (T.buoy * m * 9.81) / all.length;
      for (const b of all) {
        const r = toWorld(A, b), pt = add(this.p, r);
        if (pt[2] >= 0) continue;
        const f = add([0, 0, per * Math.min(1, -pt[2] / 0.5)], add(this.v, cross(this.w, r)), -T.waterDrag);
        F = add(F, f); tau = add(tau, cross(r, f));
      }
    }
    // 힘 → 속도 (돌 때 관성 축이 달라 생기는 자이로 효과 포함)
    this.v = add(this.v, F, dt / m);
    const wb = toLocal(A, this.w), Lb = [I[0] * wb[0], I[1] * wb[1], I[2] * wb[2]], gyro = cross(wb, Lb);
    this.w = add(this.w, invIw(add(tau, toWorld(A, gyro), -1)), dt);
    this.w = scl(this.w, Math.exp(-T.spinDrag * dt));
    // 몸통: 땅에 닿은 점마다 충격(튕김)·마찰 — 몇 번 되풀이해 서로 맞춤
    this.hits.length = 0;
    let pen = 0;
    for (let it = 0; it < 4; it++) {
      for (const b of BB) {
        const r = toWorld(A, b), pt = add(this.p, r), depth = (hAt(pt[0], pt[1]) - pt[2]) * n[2];
        if (depth <= 0) continue;
        if (it === 0) pen = Math.max(pen, depth);
        const vp = add(this.v, cross(this.w, r)), vn = dot(vp, n);
        if (vn >= 0) continue;
        const rn = cross(r, n), kN = 1 / m + dot(cross(invIw(rn), r), n);
        const e = -vn > T.bounceMin ? T.bounce : 0;
        const jn = (-(1 + e) * vn) / kN;
        if (it === 0 && -vn > T.hitMin) this.hits.push([b[0], b[1], -vn]);
        let imp = scl(n, jn);
        const vt = add(vp, n, -vn), vtl = len(vt);
        if (vtl > 1e-5) {
          const t = scl(vt, 1 / vtl), rt = cross(r, t), kT = 1 / m + dot(cross(invIw(rt), r), t);
          imp = add(imp, t, -Math.min(vtl / kT, T.body * jn));
        }
        this.v = add(this.v, imp, 1 / m);
        this.w = add(this.w, invIw(cross(r, imp)));
      }
    }
    // 움직임
    this.p = add(this.p, this.v, dt);
    if (pen > 0.01) this.p = add(this.p, n, (pen - 0.01) * 0.6); // 땅 속에 박힌 만큼 조금씩 빼냄
    const [w0, x0, y0, z0] = this.q, [wx, wy, wz] = this.w, h = dt / 2;
    const q = [w0 + h * (-wx * x0 - wy * y0 - wz * z0), x0 + h * (wx * w0 + wy * z0 - wz * y0), y0 + h * (wy * w0 + wz * x0 - wx * z0), z0 + h * (wz * w0 + wx * y0 - wy * x0)];
    const qn = Math.hypot(...q);
    this.q = q.map((v) => v / qn);
  }

  // 차에 자세 써 넣기: x·y·z = 바퀴 바닥 기준점 (무게중심에서 몸 아래로 cg), heading·pitch·roll = 그림(three.js YXZ)과 같은 순서로 풀어 냄
  pose(car) {
    const A = axes(this.q), [f, l, u] = A;
    const o = add(this.p, u, -TUMBLE.cg);
    car.x = o[0]; car.y = o[1]; car.z = o[2];
    // three 좌표 (X, Z, −Y): 모델 x(오른쪽) = −l, y(위) = u, z(뒤) = −f
    const T3 = (a) => [a[0], a[2], -a[1]];
    const mx = T3(scl(l, -1)), my = T3(u), mz = T3(scl(f, -1));
    const m23 = mz[1], m13 = mz[0], m33 = mz[2], m21 = mx[1], m22 = my[1], m31 = mx[2], m11 = mx[0];
    const c23 = Math.max(-1, Math.min(1, m23));
    car.pitch = Math.asin(-c23);
    if (Math.abs(c23) < 0.9999999) { car.heading = Math.atan2(m13, m33) + Math.PI / 2; car.roll = Math.atan2(m21, m22); }
    else { car.heading = Math.atan2(-m31, m11) + Math.PI / 2; car.roll = 0; }
    const ch = Math.cos(car.heading), sh = Math.sin(car.heading);
    car.u = this.v[0] * ch + this.v[1] * sh; car.v = -this.v[0] * sh + this.v[1] * ch;
    car.r = dot(this.w, u);
  }

  // 구르기가 거의 끝남
  get settled() { return len(this.v) < 2.5 && len(this.w) < 1.2; } // 거의 멈춤 (복귀해도 되는 때)
}
