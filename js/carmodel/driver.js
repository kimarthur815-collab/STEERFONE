// 운전자 (사용자 결정 v0.019: "좀 심플하게, 너무 저퀄은 아니게")
// 헬멧(차마다 바탕색 · 광택) + 짙은 바이저 + HANS + 레이싱 슈트(몸통·팔·다리) + 장갑 + 벨트.
// 왼쪽 운전석(layout.js COCKPIT)에 등을 붙이고 앉아 핸들 손잡이를 잡은 자세. 실내 부품(PART.interior)에 붙음
// → 부서짐(부품 나눔) 때 실내와 같이 움직임. 재질: helmet(차마다), projector(바이저), rim(버클: 짙은 금속), 나머지 interior(정점 색)
import { PART } from './partlist.js';
import { COCKPIT as CK, WHEEL } from './layout.js';
import { lathe, basisFor, box, tube, emitGrid, smoothPath } from './geom.js';
import { v3, smooth } from './math.js';

// 정점 색 (선형)
const SUIT = [0.085, 0.093, 0.112]; // 짙은 회청색 슈트
const SUIT_DARK = [0.028, 0.03, 0.036]; // 칼라·옆 판
const GLOVE = [0.016, 0.016, 0.018];
const BELT = [0.012, 0.012, 0.014];
const CARBON = [0.04, 0.04, 0.045];
const SEAL = [0.006, 0.006, 0.007];

// 마디마다 값 (t: 0~1) → 부드럽게 이음
const curve = (keys) => (t) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i], [t0, v0] = keys[i - 1];
    if (t <= t1) return v0 + (v1 - v0) * smooth(t0, t1, t);
  }
  return keys[keys.length - 1][1];
};

// 타원체 조각: 가운데 c, 축 e = [오른쪽, 위, 뒤], 반지름 a. φ: 위(0)→아래(π), θ: 앞(0)→오른쪽(+π/2)→뒤(±π)
// phi(θ) = [φ0, φ1], off: 겉으로 띄움(m)
export function ellPatch(mb, mat, part, c, e, a, { nu, nv, th0 = -Math.PI, th1 = Math.PI, phi = () => [0, Math.PI], off = 0, col = null }) {
  const pts = [], nrm = [];
  for (let i = 0; i <= nv; i++) {
    pts.push([]); nrm.push([]);
    for (let j = 0; j <= nu; j++) {
      const th = th0 + ((th1 - th0) * j) / nu;
      const [p0, p1] = phi(th);
      const ph = p0 + ((p1 - p0) * i) / nv;
      const sx = Math.sin(ph) * Math.sin(th), sy = Math.cos(ph), sz = -Math.sin(ph) * Math.cos(th);
      const n = v3.norm(v3.add(v3.add(v3.scale(e[0], sx / a[0]), v3.scale(e[1], sy / a[1])), v3.scale(e[2], sz / a[2])));
      let p = v3.add(v3.add(v3.add(c, v3.scale(e[0], a[0] * sx)), v3.scale(e[1], a[1] * sy)), v3.scale(e[2], a[2] * sz));
      if (off) p = v3.add(p, v3.scale(n, off));
      pts[i].push(p); nrm[i].push(n);
    }
  }
  emitGrid(mb, mat, part, pts, nrm, { col });
}

// 팔·다리 마디: a → b, 반지름 r0 → r1, 양 끝 둥글게 (돌림체)
export function limb(mb, part, a, b, r0, r1, seg, ends, col) {
  const d = v3.sub(b, a), L = v3.len(d);
  const prof = [];
  for (let k = ends; k >= 1; k--) { const q = (k / ends) * (Math.PI / 2); prof.push([r0 * Math.cos(q), -r0 * Math.sin(q) * 0.8]); }
  prof.push([r0, 0], [r1, L]);
  for (let k = 1; k <= ends; k++) { const q = (k / ends) * (Math.PI / 2); prof.push([r1 * Math.cos(q), L + r1 * Math.sin(q) * 0.8]); }
  lathe(mb, 'interior', part, prof, { c: a, ...basisFor(d) }, seg, { col });
}

// 축을 따라 단면이 바뀌는 면 P(t, θ) (몸통). 법선은 차분으로, 축(center)에서 바깥쪽
function sweep(mb, part, P, center, nT, nTh, col) {
  const pts = [], nrm = [], e = 1e-3;
  for (let i = 0; i <= nT; i++) {
    const t = i / nT;
    pts.push([]); nrm.push([]);
    for (let j = 0; j <= nTh; j++) {
      const th = (j / nTh) * Math.PI * 2;
      const p = P(t, th);
      const dt = v3.sub(P(Math.min(1, t + e), th), P(Math.max(0, t - e), th));
      const dth = v3.sub(P(t, th + e), P(t, th - e));
      let n = v3.norm(v3.cross(dth, dt));
      if (v3.dot(n, v3.sub(p, center(t))) < 0) n = v3.scale(n, -1);
      pts[i].push(p); nrm[i].push(n);
    }
  }
  emitGrid(mb, 'interior', part, pts, nrm, { col });
}

// 두 마디 팔·다리 굽히기: 어깨 a, 손목 c, 길이 L1·L2, 팔꿈치가 향할 쪽 pole
function ik(a, c, L1, L2, pole) {
  const d = v3.sub(c, a), D = Math.min(v3.len(d), L1 + L2 - 1e-4), dir = v3.norm(d);
  const x = (L1 * L1 - L2 * L2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, L1 * L1 - x * x));
  const p = v3.norm(v3.sub(pole, v3.scale(dir, v3.dot(pole, dir))));
  return v3.add(v3.add(a, v3.scale(dir, x)), v3.scale(p, h));
}

// 운전자 몸 틀 (순수 계산): 등받이를 따라 붙은 척추·몸통 단면·어깨·손목. 1인칭(fp.js)도 같은 값을 씀
const EX = 2.5; // 몸통 단면 각진 정도 (2 = 타원)
// W: 핸들 (layout.js WHEEL — 손 쥐는 자리)
export function driverRig(W = WHEEL) {
  const X = [1, 0, 0];
  const U = v3.norm(CK.seatUp), F = v3.norm([0, U[2], -U[1]]); // 등받이 위쪽 · 앞쪽
  const B = (s) => v3.add(CK.seatBase, v3.scale(U, s)); // 등받이 축
  const PAD = 0.025; // 시트 쿠션 두께 (등이 닿는 면)
  const S0 = 0.06, SL = 0.58;
  const w = curve([[0, 0.15], [0.25, 0.145], [0.5, 0.155], [0.72, 0.175], [0.86, 0.185], [0.94, 0.15], [1, 0.075]]);
  const d = curve([[0, 0.1], [0.25, 0.095], [0.5, 0.105], [0.72, 0.11], [0.86, 0.1], [0.94, 0.085], [1, 0.06]]);
  const spine = (t) => v3.add(B(S0 + t * SL), v3.scale(F, PAD + d(t)));
  // 몸통 앞면 위 점 (가로 xo, 겉으로 off)
  const front = (t, xo, off = 0) => {
    const k = Math.min(0.999, Math.abs(xo) / w(t));
    const f = d(t) * (1 - k ** EX) ** (1 / EX);
    return v3.add(v3.add(spine(t), v3.scale(X, xo)), v3.scale(F, f + off));
  };
  // 팔: 어깨, 손잡이 쥔 곳(g), 손목(wr) — 핸들 0°일 때. s = −1 왼팔, +1 오른팔
  const Wb = v3.norm(CK.wheelBack), Wu = v3.norm(CK.wheelUp);
  const arm = (s) => {
    const sh = v3.add(spine(0.86), v3.scale(X, s * 0.15));
    const g = v3.add(v3.add(CK.wheel, v3.scale(X, s * W.grip)), v3.scale(Wb, W.gripC)); // 손잡이 가운데 (cabin.js 핸들)
    const wr = v3.add(v3.add(v3.add(g, v3.scale(Wb, 0.08)), v3.scale(X, s * 0.012)), v3.scale(Wu, -0.012));
    return { s, sh, g, wr, pole: v3.norm([s * 0.2, -0.95, 0.2]) };
  };
  return { X, U, F, w, d, spine, front, arms: [arm(-1), arm(1)], L1: 0.29, L2: 0.265, Wb, Wu };
}
export { ik };

export const DRIVER = { on: true }; // (v0.095) 게임은 끔: 사람은 js/horse/rider.js (사용자가 트리포로 만든 사람) — 미리보기 페이지·시험은 예전 그대로
export function addDriver(mb, lod) {
  if (lod < 1 || !DRIVER.on) return;
  const hi = lod >= 2;
  const P = PART.interior, PH = PART.driver_head, PA = PART.driver_arms;
  const R = driverRig();
  const { X, U, F, w, d, spine, front } = R;

  // ---- 몸통: 등을 시트에 붙인 납작한 원통 (가로 반폭 w, 앞뒤 반두께 d), 단면은 조금 각진 타원
  const se = (v) => Math.sign(v) * Math.abs(v) ** (2 / EX);
  const torsoAt = (t, th) => v3.add(v3.add(spine(t), v3.scale(X, w(t) * se(Math.cos(th)))), v3.scale(F, d(t) * se(Math.sin(th))));
  sweep(mb, P, torsoAt, spine, hi ? 12 : 7, hi ? 20 : 12, SUIT);

  // ---- 목 + 헬멧
  const H = [CK.x, 0.955, 0.56]; // 헬멧 가운데 (지붕 안쪽에서 약 10cm 아래, 롤케이지 주 고리 앞)
  const ha = [0.122, 0.135, 0.148]; // 반지름: 가로·위·앞뒤
  limb(mb, PH, spine(0.95), v3.add(H, [0, -0.07, 0.01]), 0.06, 0.058, hi ? 12 : 8, 2, SUIT_DARK);
  // 껍데기 모양: 타원체에서 아래쪽을 덜 오므리고(넓게), 앞 아래(턱 보호대)를 앞·아래로 내밂
  // φ: 위(0)→아래, θ: 앞(0)→오른쪽(+π/2)→뒤(±π)
  const helm = (ph, th) => {
    const sx = Math.sin(ph) * Math.sin(th), sy = Math.cos(ph), sz = -Math.sin(ph) * Math.cos(th);
    const k = smooth(0, -1, sy), f = Math.max(0, Math.cos(th)) ** 2;
    const g = 1 + 0.1 * k;
    return v3.add(H, [ha[0] * sx * g, ha[1] * sy - 0.014 * k * f, ha[2] * sz * g - 0.024 * k * f]);
  };
  const helmN = (ph, th) => {
    const e = 1e-3, p0 = Math.max(ph, 2e-3);
    const n = v3.norm(v3.cross(v3.sub(helm(p0, th + e), helm(p0, th - e)), v3.sub(helm(p0 + e, th), helm(p0 - e, th))));
    return v3.dot(n, v3.sub(helm(p0, th), H)) < 0 ? v3.scale(n, -1) : n;
  };
  // θ 범위·φ(θ) 범위의 조각, off: 겉으로 띄움
  const hpatch = (mat, { th0 = -Math.PI, th1 = Math.PI, phi, nu, nv, off = 0, col = null }) => {
    const pts = [], nrm = [];
    for (let i = 0; i <= nv; i++) {
      pts.push([]); nrm.push([]);
      for (let j = 0; j <= nu; j++) {
        const th = th0 + ((th1 - th0) * j) / nu, [a, b] = phi(th), ph = a + ((b - a) * i) / nv;
        const n = helmN(ph, th);
        pts[i].push(v3.add(helm(ph, th), v3.scale(n, off))); nrm[i].push(n);
      }
    }
    emitGrid(mb, mat, PH, pts, nrm, { col });
  };
  const phiEnd = (th) => 2.42 + 0.22 * Math.cos(th) + 0.03 * Math.cos(2 * th); // 아래 끝: 턱이 낮고 뒤가 높게
  hpatch('helmet', { phi: (th) => [0, phiEnd(th)], nu: hi ? 30 : 16, nv: hi ? 16 : 8 });
  // 아래 테두리: 안으로 말린 검은 고무
  {
    const pts = [], nrm = [], nu = hi ? 30 : 16;
    for (const k of [0, 1]) {
      pts.push([]); nrm.push([]);
      for (let j = 0; j <= nu; j++) {
        const th = -Math.PI + (2 * Math.PI * j) / nu, q = helm(phiEnd(th), th);
        pts[k].push(k ? v3.add(H, v3.scale(v3.sub(q, H), 0.88)) : q); nrm[k].push([0, -1, 0]);
      }
    }
    emitGrid(mb, 'interior', PH, pts, nrm, { col: SEAL });
  }
  // 바이저 (짙은 유리, 앞을 감싸는 띠) + 둘레 검은 테 + 양옆 축
  const VT = 1.2;
  const vTop = (th) => 1.02 + 0.06 * (Math.min(VT, Math.abs(th)) / VT) ** 2, vBot = (th) => 1.62 - 0.05 * (Math.min(VT, Math.abs(th)) / VT) ** 2;
  hpatch('projector', { th0: -VT, th1: VT, phi: (th) => [vTop(th), vBot(th)], nu: hi ? 18 : 10, nv: hi ? 6 : 3, off: 0.0045 });
  if (hi) {
    const rim = { th0: -VT - 0.06, th1: VT + 0.06, nu: 18, nv: 1, off: 0.0025, col: SEAL };
    hpatch('interior', { ...rim, phi: (th) => [vTop(th) - 0.06, vTop(th)] });
    hpatch('interior', { ...rim, phi: (th) => [vBot(th), vBot(th) + 0.06] });
    for (const s of [-1, 1]) hpatch('interior', { th0: s > 0 ? VT : -VT - 0.06, th1: s > 0 ? VT + 0.06 : -VT, nu: 1, nv: 6, off: 0.0025, col: SEAL, phi: () => [vTop(VT) - 0.06, vBot(VT) + 0.06] });
    for (const s of [-1, 1]) {
      const th = s * 1.36, ph = 1.3, n = helmN(ph, th);
      lathe(mb, 'interior', PH, [[0, 0.007], [0.012, 0.0065], [0.019, 0.004], [0.021, 0]], { c: helm(ph, th), ...basisFor(n) }, 14, { col: SEAL, flip: true });
    }
  }
  // 이마 위 공기 구멍 + 뒤 꼭대기 작은 날개 (헬멧 스포일러)
  for (const [ph, th, sz] of [[0.68, 0, [0.06, 0.012, 0.028]], [0.95, Math.PI, [0.1, 0.012, 0.04]]]) {
    const n = helmN(ph, th), tg = v3.norm(v3.cross(X, n));
    box(mb, 'interior', PH, v3.add(helm(ph, th), v3.scale(n, 0.006)), sz, [X, n, tg], SEAL);
  }

  // ---- HANS: 어깨에 얹은 U자 테 + 목 뒤로 솟은 받침 (+ 헬멧 양옆으로 끈)
  {
    const t0 = 0.9, c = spine(t0), top = v3.add(c, v3.scale(U, 0.05));
    const pts = [];
    for (const s of [-1, 1]) {
      const side = [
        front(0.78, s * 0.1, 0.012),
        v3.add(v3.add(c, v3.scale(X, s * 0.125)), v3.add(v3.scale(U, 0.035), v3.scale(F, 0.02))),
        v3.add(v3.add(c, v3.scale(X, s * 0.075)), v3.add(v3.scale(U, 0.05), v3.scale(F, -0.05))),
      ];
      if (s < 0) pts.push(...side);
      else pts.push(v3.add(top, v3.scale(F, -0.07)), ...side.reverse());
    }
    tube(mb, 'interior', PH, smoothPath(pts, hi ? 4 : 2), 0.017, hi ? 8 : 6, CARBON);
    const collar0 = v3.add(top, v3.scale(F, -0.07)), collar1 = v3.add(collar0, v3.add(v3.scale(U, 0.075), v3.scale(F, 0.01)));
    limb(mb, PH, collar0, collar1, 0.028, 0.024, hi ? 10 : 6, 1, CARBON);
    if (hi) for (const s of [-1, 1]) tube(mb, 'interior', PH, [v3.add(collar1, v3.scale(X, s * 0.03)), v3.add(H, [s * 0.112, -0.035, 0.07])], 0.005, 5, BELT);
  }

  // ---- 벨트: 어깨 두 줄 + 허리 한 줄 + 가운데 버클
  const ribbon = (rows) => {
    const pts = rows.map(([a, b]) => [a, b]);
    const nrm = rows.map(([a]) => { const n = v3.norm(v3.sub(a, spine(0.5))); return [n, n]; });
    emitGrid(mb, 'interior', P, pts, nrm, { col: BELT });
  };
  const BW = 0.024; // 벨트 반폭
  for (const s of [-1, 1]) {
    const rows = [];
    for (const [t, xo] of [[0.97, 0.07], [0.92, 0.085], [0.82, 0.085], [0.68, 0.07], [0.52, 0.05], [0.38, 0.03], [0.3, 0.02]]) {
      rows.push([front(t, s * (xo - BW), 0.005), front(t, s * (xo + BW), 0.005)]);
    }
    ribbon(rows);
  }
  {
    const rows = [];
    for (let k = 0; k <= 8; k++) { const xo = -0.135 + (0.27 * k) / 8; rows.push([front(0.06, xo, 0.006), front(0.15, xo, 0.006)]); }
    ribbon(rows);
  }
  box(mb, 'rim', P, front(0.24, 0, 0.011), [0.065, 0.065, 0.014], [X, v3.norm(v3.cross(F, X)), F]);

  // ---- 팔: 어깨 → 팔꿈치(조금 바깥·아래) → 손목 (장갑은 핸들과 같이 도는 cabin.js 손)
  for (const { sh, wr, pole } of R.arms) {
    const el = ik(sh, wr, R.L1, R.L2, pole);
    limb(mb, PA, sh, el, 0.056, 0.047, hi ? 12 : 8, hi ? 3 : 2, SUIT);
    limb(mb, PA, el, wr, 0.045, 0.034, hi ? 12 : 8, hi ? 2 : 1, SUIT);
  }

  // ---- 다리 (대시보드 아래라 거의 안 보임: 가까운 단계만)
  if (hi) {
    for (const s of [-1, 1]) {
      const hip = v3.add(spine(0.05), v3.scale(X, s * 0.095));
      const knee = [CK.x + s * 0.11, 0.47, -0.08], ankle = [CK.x + s * 0.1, 0.22, -0.4];
      limb(mb, P, hip, knee, 0.075, 0.058, 10, 2, SUIT);
      limb(mb, P, knee, ankle, 0.055, 0.044, 10, 2, SUIT);
      limb(mb, P, ankle, v3.add(ankle, [0, -0.025, -0.11]), 0.045, 0.04, 8, 2, GLOVE); // 신발
    }
  }
}
