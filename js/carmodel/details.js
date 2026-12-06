// 몸통 밖 부품들: 바퀴(타이어·휠·브레이크), 스플리터·카나드, 사이드 스커트·배기구, 디퓨저, 뒷날개, 거울, 전조등 속, 실내
// half = true: 오른쪽 절반(또는 좌우 대칭 부품의 오른쪽 반)만 — 나중에 거울로 왼쪽이 생김. false: 한 벌뿐인 것 (실내 등)
import { PART } from './partlist.js';
import { CAR_DIM as D, COCKPIT as CK, noseZ, tailZ } from './layout.js';
import { addDriver } from './driver.js';
import { lathe, basisFor, box, plate, tube, emitGrid, emitQuad, smoothPath } from './geom.js';
import { v3, lerp, clamp, smooth } from './math.js';

// 몸통 옆면 x (몸통 구간 z에서 높이 y인 곳): 단면 P5~P8 사이를 찾아서
export function sideX(S, z, y) {
  let lo = 4.5, hi = 8;
  const p = [0, 0];
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    S.sec(z, m, p);
    if (p[1] > y) lo = m; else hi = m;
  }
  S.sec(z, (lo + hi) / 2, p);
  return p[0];
}
// 몸통 윗면 y (몸통 구간 z, 가로 x)
export function topY(S, z, x) {
  let lo = 0, hi = 4.5;
  const p = [0, 0];
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    S.sec(z, m, p);
    if (p[0] < x) lo = m; else hi = m;
  }
  S.sec(z, (lo + hi) / 2, p);
  return p[1];
}

// 몸통 구간 z에서 단면 t0~t1 사이 높이 y인 겉면 점·법선
export function surfAtY(S, z, y, t0, t1) {
  let lo = t0, hi = t1;
  const p = [0, 0];
  const dec = S.sec(z, t1, [0, 0])[1] < S.sec(z, t0, [0, 0])[1]; // t가 커지면 내려가는지
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    S.sec(z, m, p);
    if ((p[1] > y) === dec) lo = m; else hi = m;
  }
  const t = (lo + hi) / 2, w = 2 + (z - S.z1) / (S.z2 - S.z1);
  return { p: S.point(t, w, [0, 0, 0]), n: S.normal(t, w, [0, 0, 0]) };
}
// 몸통 구간 z에서 가로 x인 윗면 점·법선
export function surfAtX(S, z, x) {
  let lo = 0, hi = 4.5;
  const p = [0, 0];
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    S.sec(z, m, p);
    if (p[0] < x) lo = m; else hi = m;
  }
  const t = (lo + hi) / 2, w = 2 + (z - S.z1) / (S.z2 - S.z1);
  return { p: S.point(t, w, [0, 0, 0]), n: S.normal(t, w, [0, 0, 0]) };
}

// ---------- 바퀴 ----------
function wheel(mb, { c, R, W, front, lod }) {
  const ax = [1, 0, 0];
  const fr = { c, ax, u: [0, 0, -1], v: [0, 1, 0] }; // θ = 0 앞, 90° 위
  const spin = PART[front ? 'wheel_fr' : 'wheel_rr'];
  const hold = PART[front ? 'hub_fr' : 'body'];
  const seg = lod >= 2 ? 72 : lod === 1 ? 40 : 20;
  const h = W / 2, rb = 0.234;
  // 타이어 (슬릭): 옆면 볼록, 어깨 둥글게
  const tire = [
    [rb, -h + 0.014], [rb + 0.014, -h + 0.004], [0.268, -h + 0.0005], [0.298, -h + 0.002], [R - 0.014, -h + 0.01], [R - 0.004, -h + 0.026], [R, -h + 0.045],
    [R, h - 0.045], [R - 0.004, h - 0.026], [R - 0.014, h - 0.01], [0.298, h - 0.002], [0.268, h - 0.0005], [rb + 0.014, h - 0.004], [rb, h - 0.014],
  ];
  lathe(mb, 'tire', spin, tire, fr, seg, {
    uv: (i, f, p) => [(1 - f) * 2, p[1] > 0 ? clamp((p[0] - rb) / (R - 0.016 - rb), 0, 1) : 1], // 오른쪽에서 보면 시계 방향으로 읽힘
  });
  // 휠 림 안쪽 통 + 바깥 테
  lathe(mb, 'rim', spin, [[0.198, -h + 0.01], [0.206, -h + 0.025], [0.206, h - 0.06], [0.211, h - 0.035], [0.219, h - 0.024]], fr, seg, { flip: true });
  lathe(mb, 'rim', spin, [[0.212, h - 0.026], [0.226, h - 0.013], [0.234, h - 0.011], [0.239, h - 0.016], [0.239, h - 0.026], [0.236, h - 0.03]], fr, seg, { flip: true });
  // 살: 10개, 오목하게 (가운데가 안쪽으로)
  const nS = 10, r0 = 0.07, r1 = 0.209, st = lod >= 2 ? 8 : 4;
  const aFront = (r) => lerp(h - 0.075, h - 0.03, Math.pow(clamp((r - r0) / (r1 - r0), 0, 1), 0.75));
  for (let s = 0; s < nS; s++) {
    const ph = (s / nS) * Math.PI * 2 + 0.16;
    const rho = [0, Math.sin(ph), -Math.cos(ph)], tau = [0, Math.cos(ph), Math.sin(ph)];
    const rowsF = [], nF = [], rowsL = [], nL = [], rowsR = [], nR = [];
    for (let k = 0; k <= st; k++) {
      const r = lerp(r0, r1, k / st);
      const w = lerp(0.04, 0.026, k / st) / 2, af = aFront(r), ab = af - lerp(0.05, 0.03, k / st);
      const P = (side, a) => v3.add(v3.add(c, v3.scale(rho, r)), v3.add(v3.scale(tau, side * w), v3.scale(ax, a)));
      const da = (aFront(r + 0.002) - aFront(r - 0.002)) / 0.004;
      const nf = v3.norm(v3.sub(ax, v3.scale(rho, da)));
      rowsF.push([P(-1, af), P(1, af)]); nF.push([nf, nf]);
      // 옆면 (살짝 앞쪽이 좁게 → 모서리 빛)
      const nl = v3.norm(v3.add(v3.scale(tau, -1), v3.scale(ax, 0.15))), nr = v3.norm(v3.add(tau, v3.scale(ax, 0.15)));
      rowsL.push([P(-1, ab), P(-1, af)]); nL.push([nl, nl]);
      rowsR.push([P(1, af), P(1, ab)]); nR.push([nr, nr]);
    }
    emitGrid(mb, 'rim', spin, rowsF, nF);
    emitGrid(mb, 'rim', spin, rowsL, nL);
    emitGrid(mb, 'rim', spin, rowsR, nR);
  }
  // 가운데 허브 + 센터락 너트 (육각)
  lathe(mb, 'rim', spin, [[0.02, h - 0.07], [0.05, h - 0.072], [0.072, h - 0.076]], fr, 24, { flip: true });
  const hex = [];
  for (let k = 0; k <= 6; k++) hex.push(k);
  lathe(mb, 'nut', spin, [[0.044, h - 0.072], [0.044, h - 0.044], [0.04, h - 0.04], [0.026, h - 0.04], [0.024, h - 0.03], [0.012, h - 0.028]], fr, 6, { smooth: false, th0: Math.PI / 6, th1: Math.PI / 6 + Math.PI * 2 });
  // 브레이크 원판 (통풍: 두 장 + 사이 검은 틈) + 모자
  const da0 = -0.006;
  lathe(mb, 'disc', spin, [[0.104, da0], [0.19, da0]], fr, seg, { flip: true, uv: (i, f, p) => [f * 8, p[0]] });
  lathe(mb, 'disc', spin, [[0.19, da0 - 0.008], [0.19, da0]], fr, seg);
  lathe(mb, 'black', spin, [[0.189, da0 - 0.026], [0.189, da0 - 0.008]], fr, seg);
  lathe(mb, 'disc', spin, [[0.19, da0 - 0.034], [0.19, da0 - 0.026]], fr, seg);
  lathe(mb, 'disc', spin, [[0.104, da0], [0.104, h - 0.075], [0.03, h - 0.075]], fr, 32, { smooth: false });
  // 캘리퍼: 앞바퀴는 뒤쪽 위, 뒷바퀴는 앞쪽 위
  const t0 = front ? 1.82 : 0.28, t1 = front ? 2.85 : 1.31;
  const cr0 = 0.143, cr1 = 0.207, ca0 = -0.07, ca1 = 0.026, cseg = lod >= 2 ? 14 : 7;
  const arc = (r, a, th) => v3.add(c, [a, r * Math.sin(th), -r * Math.cos(th)]);
  const rows = (fn) => { const P = [], N = []; for (let i = 0; i <= cseg; i++) { const th = lerp(t0, t1, i / cseg); const [p, n] = fn(th); P.push(p); N.push(n); } return [P, N]; };
  // 바깥 면(살짝 깎인 모서리) · 바깥 둘레 · 안 둘레
  const outer = rows((th) => [[arc(cr0 + 0.006, ca1, th), arc(cr1 - 0.006, ca1, th)], [ax, ax]]);
  emitGrid(mb, 'caliper', hold, outer[0], outer[1]);
  const rimO = rows((th) => { const n = [0, Math.sin(th), -Math.cos(th)]; return [[arc(cr1 - 0.006, ca1, th), arc(cr1, ca1 - 0.008, th), arc(cr1, ca0, th)], [v3.norm(v3.add(n, ax)), n, n]]; });
  emitGrid(mb, 'caliper', hold, rimO[0], rimO[1]);
  const rimI = rows((th) => { const n = [0, -Math.sin(th), Math.cos(th)]; return [[arc(cr0, ca0, th), arc(cr0, ca1 - 0.008, th), arc(cr0 + 0.006, ca1, th)], [n, n, v3.norm(v3.add(n, ax))]]; });
  emitGrid(mb, 'caliper', hold, rimI[0], rimI[1]);
  for (const th of [t0, t1]) {
    const tn = [0, Math.cos(th), Math.sin(th)].map((v) => v * (th === t0 ? -1 : 1));
    emitQuad(mb, 'caliper', hold, arc(cr0, ca0, th), arc(cr1, ca0, th), arc(cr1, ca1, th), arc(cr0, ca1, th), tn);
  }
}

// ---------- 오른쪽 절반 부품 ----------
function halfParts(mb, S, lod) {
  const L = lod;
  wheel(mb, { c: [D.trackF, D.wheelR, D.axleF], R: D.wheelR, W: D.tireWF, front: true, lod: L });
  wheel(mb, { c: [D.trackR, D.wheelR, D.axleR], R: D.wheelR, W: D.tireWR, front: false, lod: L });

  // 스플리터: 코 아래 탄소 판 (앞으로 6cm, 옆은 바퀴 앞까지) + 옆 지느러미
  {
    const pts = [];
    const xs = [0, 0.12, 0.25, 0.38, 0.5, 0.6, 0.69, 0.76, 0.82, 0.86];
    for (const x of xs) pts.push([x, noseZ(x, 0.09) - 0.09]);
    pts.push([0.9, noseZ(0.86, 0.09) - 0.04], [0.925, -1.88], [0.925, -1.665], [0.87, -1.64], [0.0, -1.64]);
    const poly = pts.map(([x, z]) => [x, -z]); // 판 좌표 (u = x, v = −z) → 위에서 본 모양
    plate(mb, 'carbonMatte', PART.splitter, poly, { o: [0, 0.058, 0], u: [1, 0, 0], v: [0, 0, -1] }, 0.013, { uvScale: 4 });
    // 옆 지느러미 (세로 판)
    plate(mb, 'carbonMatte', PART.splitter, [[0, 0], [0.3, 0], [0.27, 0.075], [0.04, 0.11]], { o: [0.905, 0.062, -1.69], u: [0, 0, -1], v: [0, 1, 0] }, 0.006, { uvScale: 4 });
  }
  // 카나드: 앞범퍼 옆 모서리에 두 장씩
  if (L >= 1) {
    for (const [y, len, out] of [[0.26, 0.22, 0.075], [0.355, 0.18, 0.062]]) {
      const z0 = -1.78, z1 = z0 + len;
      const x0 = sideX(S, z0 + 0.02, y) - 0.01, x1 = sideX(S, z1 - 0.02, y) - 0.01;
      const poly = [[0, 0], [len, 0], [len, -0.012], [0.03, -out]];
      // 판: u = 뒤쪽(+z), v = 바깥(+x 살짝 앞)
      const o = [x0, y, z0], u = v3.norm([x1 - x0, 0.035, len]), v = [1, 0, 0];
      plate(mb, 'carbon', PART.bumperF, poly.map(([a, b]) => [a, -b]), { o, u, v }, 0.006, { uvScale: 4 });
    }
  }
  // 사이드 스커트: 문턱 아래 탄소 날 (바깥 면 수직, 아래 끝 날카롭게, 땅에서 7.5cm)
  {
    const zs = [];
    for (let z = D.axleF + D.archF + 0.035; z <= D.axleR - D.archR - 0.035; z += 0.05) zs.push(z);
    const faces = [[], [], []]; // 위 경사면, 바깥 면, 아랫면
    zs.forEach((z, i) => {
      const x8 = S.K.x8(z);
      const end = Math.min(1, Math.min(i, zs.length - 1 - i) / 2);
      const out = 0.05 * end;
      const p0 = [x8 - 0.02, 0.2, z], p1 = [x8 + out, 0.165, z], p2 = [x8 + out, 0.075, z], p3 = [x8 - 0.09, 0.075, z];
      faces[0].push([p0, p1]); faces[1].push([p1, p2]); faces[2].push([p2, p3]);
    });
    const norms = [v3.norm([0.6, 1, 0]), [1, 0, 0], [0, -1, 0]];
    faces.forEach((rows, k) => emitGrid(mb, 'carbon', PART.skirt_r, rows, rows.map(() => [norms[k], norms[k]])));
    // 배기구 하나 (옆으로, 뒷바퀴 바로 앞)
    const z = 0.9, x8 = S.K.x8(z);
    const fr = { c: [x8 + 0.055, 0.12, z], ...basisFor([1, 0, 0.15]) };
    const sg = L >= 2 ? 24 : 14;
    lathe(mb, 'exhaust', PART.body, [[0.043, -0.1], [0.043, -0.004], [0.046, 0.0], [0.048, -0.004], [0.038, -0.004], [0.038, -0.07]], fr, sg);
    lathe(mb, 'black', PART.body, [[0.0, -0.06], [0.038, -0.06]], fr, sg, { flip: true });
  }
  // 디퓨저 (오른쪽 반): 바닥에서 뒤로 갈수록 올라가는 검은 경사판(약 16°) + 바닥선부터 경사면까지 꽉 찬 세로 지느러미
  {
    const z0 = 1.55, z1 = 2.24, y0 = D.floorY + 0.002, y1 = 0.285;
    const yAt = (z) => y0 + (y1 - y0) * smooth(z0, z1, z) ** 0.85;
    const rows = [], nrm = [];
    for (let k = 0; k <= 12; k++) {
      const z = lerp(z0, z1, k / 12), y = yAt(z);
      const dy = (yAt(z + 0.01) - yAt(z - 0.01)) / 0.02;
      const n = v3.norm([0, -1, dy]);
      rows.push([[0, y, z], [0.8, y, z]]);
      nrm.push([n, n]);
    }
    emitGrid(mb, 'black', PART.diffuser, rows, nrm);
    for (const x of [0.17, 0.36, 0.53, 0.665]) {
      const wall = x > 0.6;
      const zA = wall ? 1.6 : 1.72, zB = 2.215;
      const top = [];
      for (let k = 0; k <= 10; k++) { const z = lerp(zA, zB, k / 10); top.push([z, yAt(z) + 0.002]); }
      const poly = [...top, [zB, y0 + 0.003], [zA, y0 + 0.003]];
      plate(mb, 'black', PART.diffuser, poly, { o: [x + 0.004, 0, 0], u: [0, 0, 1], v: [0, 1, 0] }, 0.008, { uvScale: 4 });
    }
  }
  // 뒷날개 (오른쪽 반): 거꾸로 된 날개꼴 두 장 (주 날개 + 뒤 위 보조 날개) + 얇은 끝판 + 거위목 받침
  {
    const span = 0.845;
    const N = L >= 2 ? 18 : 9;
    const camberOf = (k) => (x) => k * Math.sin(Math.PI * x) * (1 - 0.2 * x);
    const thick = (tk) => (x) => tk * (1.4845 * Math.sqrt(x) - 0.63 * x - 1.758 * x * x + 1.4215 * x ** 3 - 0.5075 * x ** 4);
    // 날개 한 장: 앞전 (zLE, yLE), 시위 c0, 받음각 aoa (뒤가 위로)
    const element = (zLE, yLE, c0, aoa, camber, tk) => {
      const up = [], lo = [];
      for (let i = 0; i <= N; i++) {
        const x = (1 - Math.cos((Math.PI * i) / N)) / 2;
        const yc = -camber(x), t = tk(x) / 2;
        up.push([x, yc + t]); lo.push([x, yc - t]);
      }
      const sec = [...up.slice().reverse(), ...lo.slice(1)];
      const ca = Math.cos(aoa), sa = Math.sin(aoa);
      const toCar = (x, y, X) => [X, yLE + x * c0 * sa + y * c0 * ca, zLE + x * c0 * ca - y * c0 * sa];
      const rows = [0, span].map((X) => sec.map(([x, y]) => toCar(x, y, X)));
      const nrm = sec.map((p, i) => {
        const a = sec[Math.max(0, i - 1)], b = sec[Math.min(sec.length - 1, i + 1)];
        const A = toCar(a[0], a[1], 0), B = toCar(b[0], b[1], 0);
        return v3.norm([0, -(B[2] - A[2]), B[1] - A[1]]);
      });
      emitGrid(mb, 'carbon', PART.wing, rows, [nrm, nrm]);
      return { te: toCar(1, -camber(1), 0), toCar };
    };
    const main = element(1.86, 1.1, 0.3, 0.1, camberOf(0.05), thick(0.12));
    const flap = element(main.te[2] - 0.03, main.te[1] + 0.028, 0.13, 0.5, camberOf(0.04), thick(0.1));
    // 보조 날개 뒷전 거니 플랩
    plate(mb, 'carbon', PART.wing, [[0, 0], [span, 0], [span, 0.016], [0, 0.016]], { o: [0, flap.te[1] - 0.002, flap.te[2] - 0.001], u: [1, 0, 0], v: [0, 1, 0.1] }, 0.003, { uvScale: 4 });
    // 끝판 (6mm): 두 장을 다 덮는 크기, 아래 앞쪽은 비스듬히 잘림
    const ep = [[1.84, 1.06], [1.96, 1.03], [2.26, 1.04], [2.28, 1.24], [2.15, 1.26], [1.89, 1.2], [1.83, 1.12]];
    plate(mb, 'carbonMatte', PART.wing, ep, { o: [span + 0.006, 0, 0], u: [0, 0, 1], v: [0, 1, 0] }, 0.006, { uvScale: 4 });
    // 거위목 받침 (1cm): 트렁크에서 뒤로 올라와 주 날개 윗면을 위에서 잡음
    const ytr = topY(S, 1.98, 0.3);
    const top = main.toCar(0.3, 0.06, 0)[1];
    const neck = [[1.92, ytr - 0.01], [2.06, ytr - 0.01], [2.05, ytr + 0.05], [2.02, top - 0.07], [2.0, top + 0.01], [1.97, top + 0.04], [1.93, top + 0.035], [1.915, top + 0.0], [1.95, top - 0.005], [1.965, top - 0.05], [1.97, ytr + 0.06]];
    plate(mb, 'carbonMatte', PART.wing, neck, { o: [0.32 + 0.005, 0, 0], u: [0, 0, 1], v: [0, 1, 0] }, 0.01, { uvScale: 4 });
  }
  // 보닛 핀 (보닛 앞 양쪽 모서리)
  if (L >= 1) {
    const { p, n } = surfAtX(S, -1.72, 0.42);
    const fr = { c: p, ...basisFor(n) };
    lathe(mb, 'chrome', PART.hood, [[0.0, 0.006], [0.016, 0.006], [0.02, 0.003], [0.021, 0.0]], fr, 14);
    lathe(mb, 'black', PART.hood, [[0.0, 0.0065], [0.007, 0.0065]], fr, 10, { flip: true });
  }
  // 거울 (문 위 앞쪽): 폭 3.5cm 납작한 받침 + 각진 쐐기 모양 머리(22×9.5×12.5cm) + 뒤쪽 거울
  {
    const mz = -0.24;
    const base = [S.K.x4(mz) - 0.015, S.K.y4(mz) + 0.0, mz];
    const pod = [base[0] + 0.16, base[1] + 0.1, mz - 0.03];
    const u = v3.norm(v3.sub(pod, base)), len = v3.len(v3.sub(pod, base));
    plate(mb, 'carbon', PART.mirror_r, [[0, -0.02], [len, -0.015], [len, 0.018], [0, 0.022]], { o: base, u, v: [0, 0, 1] }, 0.01, { uvScale: 4 });
    // 머리: 옆모양(z, y)을 x로 22cm 돌출 (앞은 둥글게 깎고 뒤는 평평)
    const prof = [[-0.09, -0.004], [-0.082, 0.022], [-0.06, 0.04], [-0.02, 0.048], [0.035, 0.046], [0.035, -0.044], [-0.02, -0.045], [-0.065, -0.034], [-0.085, -0.02]];
    plate(mb, 'paint', PART.mirror_r, prof, { o: [pod[0] + 0.11, pod[1], pod[2]], u: [0, 0, 1], v: [0, 1, 0] }, 0.22, { uvScale: 4 });
    // 거울 (뒷면에 1cm 안쪽)
    const zb = pod[2] + 0.0362;
    const mi = [[pod[0] - 0.1, pod[1] - 0.035], [pod[0] + 0.1, pod[1] - 0.035], [pod[0] + 0.1, pod[1] + 0.037], [pod[0] - 0.1, pod[1] + 0.037]];
    plate(mb, 'mirror', PART.mirror_r, mi, { o: [0, 0, zb], u: [1, 0, 0], v: [0, 1, 0] }, 0.001, { uvScale: 4, sides: false });
  }
  // 견인 고리 (빨간 끈 고리): 앞범퍼 아래 오른쪽
  if (L >= 1) {
    const z = noseZ(0.34, 0.15) + 0.01;
    tube(mb, 'interior', PART.bumperF, smoothPath([[0.31, 0.135, z + 0.03], [0.31, 0.132, z - 0.045], [0.318, 0.13, z - 0.06], [0.352, 0.13, z - 0.06], [0.36, 0.132, z - 0.045], [0.36, 0.135, z + 0.03]], 3), 0.0065, 6, [0.85, 0.08, 0.04]);
  }
}

// ---------- 한 벌뿐인 것 ----------
function singleParts(mb, S, lod) {
  if (lod < 1) return;
  const P = PART.interior;
  const cage = [0.13, 0.135, 0.14], dark = [0.03, 0.031, 0.034], carbon = [0.05, 0.05, 0.055], pad = [0.02, 0.02, 0.022], red = [0.6, 0.05, 0.04];
  // 바닥·앞 벽·대시보드 (몸통 안쪽에만)
  box(mb, 'interior', P, [0, 0.11, 0.25], [1.3, 0.02, 1.3], undefined, dark);
  box(mb, 'interior', P, [0, 0.47, -0.45], [1.1, 0.42, 0.03], undefined, dark);
  box(mb, 'interior', P, [0, 0.69, -0.31], [1.04, 0.08, 0.16], undefined, carbon);
  box(mb, 'interior', P, [-0.33, 0.745, -0.27], [0.28, 0.04, 0.1], undefined, carbon);
  // 운전석 (왼쪽): 탄소 버킷 시트 — 뒤가 기울어진 U자 껍데기 (안쪽 = 검은 쿠션)
  const sx = CK.x;
  const up = v3.norm(CK.seatUp);
  const fwd = v3.norm([0, up[2], -up[1]]); // 앞(−z) 쪽, 등받이에 수직
  const base = CK.seatBase;
  const rowsO = [], nO = [], rowsI = [], nI = [];
  for (let k = 0; k <= 8; k++) {
    const hh = k / 8, c = v3.add(base, v3.scale(up, hh * 0.78));
    const w = (hh < 0.65 ? 0.25 : lerp(0.25, 0.17, (hh - 0.65) / 0.35)), dep = hh < 0.6 ? 0.13 : 0.08;
    const ro = [], ri = [], no = [], ni = [];
    for (let j = 0; j <= 10; j++) {
      const a = Math.PI * (j / 10); // 0 오른쪽 → π 왼쪽
      const xx = Math.cos(a) * w, yy = Math.sin(a) * dep;
      const p = [c[0] + xx, c[1] + fwd[1] * (dep - yy), c[2] + fwd[2] * (dep - yy)];
      const n = v3.norm([Math.cos(a), -fwd[1] * Math.sin(a), -fwd[2] * Math.sin(a)]);
      ro.push(p); no.push(n);
      ri.push(v3.add(p, v3.scale(n, -0.025))); ni.push(n.map((v) => -v));
    }
    rowsO.push(ro); nO.push(no); rowsI.push(ri); nI.push(ni);
  }
  emitGrid(mb, 'interior', P, rowsO, nO, { col: carbon });
  emitGrid(mb, 'interior', P, rowsI, nI, { col: pad });
  box(mb, 'interior', P, [sx, 0.19, base[2] - 0.27], [0.44, 0.07, 0.48], undefined, carbon);
  box(mb, 'interior', P, [sx, 0.235, base[2] - 0.26], [0.34, 0.04, 0.4], undefined, pad);
  // 핸들 (사각 레이스 핸들: 손잡이 둘 + 가운데 화면) + 기둥
  const ht = [[1, 0, 0], v3.norm(CK.wheelUp), v3.norm(CK.wheelBack)];
  const hw = CK.wheel;
  box(mb, 'interior', P, hw, [0.22, 0.12, 0.035], ht, dark);
  for (const s2 of [-1, 1]) box(mb, 'interior', P, v3.add(hw, [s2 * CK.grip, 0, 0]), [0.045, 0.17, 0.045], ht, pad);
  box(mb, 'interior', P, v3.add(hw, v3.scale(ht[2], 0.019)), [0.1, 0.06, 0.006], ht, [0.12, 0.25, 0.3]); // 핸들 화면 (운전자 쪽)
  box(mb, 'interior', P, v3.add(hw, v3.scale(ht[2], -0.16)), [0.05, 0.05, 0.29], ht, dark); // 기둥: 대시보드 속으로
  // 롤케이지 (짙은 회색 관): 유리·몸통 안쪽으로 충분히 떨어지게
  const tr = (pts) => tube(mb, 'interior', P, pts, 0.019, 8, cage);
  const hoopZ = 0.7;
  for (const s2 of [-1, 1]) {
    tr(smoothPath([[s2 * 0.64, 0.13, hoopZ], [s2 * 0.6, 0.8, hoopZ], [s2 * 0.45, 1.11, hoopZ - 0.02]], 5)); // 주 고리 옆
    tr(smoothPath([[s2 * 0.58, 0.66, -0.36], [s2 * 0.53, 0.9, -0.1], [s2 * 0.46, 1.05, 0.25], [s2 * 0.44, 1.11, hoopZ - 0.04]], 6)); // A필러 → 지붕
    tr([[s2 * 0.64, 0.27, -0.34], [s2 * 0.64, 0.74, hoopZ - 0.04]]); // 문 쪽 X
    tr([[s2 * 0.62, 0.7, -0.32], [s2 * 0.64, 0.28, hoopZ - 0.04]]);
    tr(smoothPath([[s2 * 0.44, 1.1, hoopZ], [s2 * 0.5, 0.85, 1.1], [s2 * 0.55, 0.55, 1.45]], 5)); // 뒤 받침
  }
  tr([[-0.45, 1.11, hoopZ - 0.02], [0.45, 1.11, hoopZ - 0.02]]);
  tr([[-0.6, 0.8, hoopZ], [0.62, 0.15, hoopZ + 0.01]]); // 대각선
  tr([[-0.46, 1.05, 0.25], [0.46, 1.05, 0.25]]);
  // 소화기 (조수석 바닥)
  tube(mb, 'interior', P, [[0.34, 0.19, -0.2], [0.34, 0.19, 0.12]], 0.042, 12, red);
  // 지붕 안테나
  tube(mb, 'black', PART.body, [[0, 1.215, 0.62], [0, 1.31, 0.7]], 0.004, 6);
  // 급유구 (오른쪽 C필러 쪽창: 알루미늄 테 + 검은 뚜껑)
  {
    const { p, n } = surfAtY(S, 1.02, 0.97, 2, 3);
    const fr = { c: p, ...basisFor(n) };
    lathe(mb, 'chrome', PART.qwin_r, [[0.036, -0.004], [0.036, 0.008], [0.032, 0.012], [0.026, 0.012]], fr, 20);
    lathe(mb, 'black', PART.qwin_r, [[0.0, 0.016], [0.02, 0.015], [0.026, 0.01]], fr, 20);
  }
  // 와이퍼 하나 (앞유리 아래, 가운데 조금 오른쪽 축에서 왼쪽으로 누움)
  {
    const z = -0.355, pts = [];
    for (let x = 0.2; x >= -0.45; x -= 0.05) pts.push([x, topY(S, z + (0.2 - x) * 0.03, x) + 0.012, z + (0.2 - x) * 0.03]);
    tube(mb, 'black', PART.windshield, pts, 0.0065, 6);
    tube(mb, 'black', PART.windshield, [[0.24, topY(S, -0.41, 0.24) + 0.01, -0.41], [0.2, pts[0][1] + 0.006, z], [-0.1, pts[6][1] + 0.01, pts[6][2]]], 0.005, 6);
  }
  // 견인 고리 (뒤 가운데, 디퓨저 위)
  tube(mb, 'interior', PART.diffuser, smoothPath([[-0.025, 0.335, 2.2], [-0.025, 0.333, 2.27], [-0.017, 0.33, 2.285], [0.017, 0.33, 2.285], [0.025, 0.333, 2.27], [0.025, 0.335, 2.2]], 3), 0.0065, 6, [0.85, 0.08, 0.04]);
  // 빗길 등 (뒤 가운데, 디퓨저 위)
  box(mb, 'lampTail', PART.bumperR, [0, 0.37, tailZ(0, 0.37) - 0.004], [0.13, 0.05, 0.03]);
  // 운전자 (사용자 결정 v0.019: 단순하지만 너무 거칠지 않게)
  addDriver(mb, lod);
}

// 전조등 속: 렌즈 뒤 프로젝터 두 개(7cm) + 아래쪽 주간등 띠(1.2cm) (렌즈 영역 삼각형에서 위치를 잡음)
function headlightInside(mb, body, lod) {
  const fi = body.F.findIndex((f) => f.name === 'head');
  const list = body.regions.get(fi);
  if (!list || !list.length) return;
  const { P, Nn } = body;
  const ks = new Set();
  for (const t of list) for (const k of t) ks.add(k);
  let c = [0, 0, 0], n = [0, 0, 0];
  for (const k of ks) for (let q = 0; q < 3; q++) { c[q] += P[k * 3 + q]; n[q] += Nn[k * 3 + q]; }
  c = c.map((v) => v / ks.size); n = v3.norm(n);
  const depth = body.F[fi].pocket.depth;
  let a = null, b = null;
  for (const k of ks) { const p = [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]]; if (!a || p[0] < a[0]) a = p; if (!b || p[0] > b[0]) b = p; }
  const along = v3.norm(v3.sub(b, a)), span = v3.len(v3.sub(b, a));
  const up = v3.norm(v3.cross(along, n)); // 렌즈 면 위쪽 (대략)
  const upS = up[1] < 0 ? up.map((v) => -v) : up;
  const segs = lod >= 2 ? 24 : 12;
  for (const f of [-0.24, 0.1]) {
    const pc = v3.add(v3.add(v3.add(c, v3.scale(along, f * span)), v3.scale(n, -depth * 0.45)), v3.scale(upS, 0.008));
    const fr = { c: pc, ...basisFor(n) };
    lathe(mb, 'housing', PART.head_r, [[0.042, -0.03], [0.042, 0.008], [0.036, 0.014]], fr, segs, { smooth: false });
    lathe(mb, 'chrome', PART.head_r, [[0.036, 0.014], [0.034, 0.018]], fr, segs, { smooth: false });
    lathe(mb, 'projector', PART.head_r, [[0.0, 0.034], [0.014, 0.032], [0.026, 0.026], [0.033, 0.018], [0.034, 0.016]], fr, segs);
  }
  // 주간등 띠: 렌즈 아래쪽 테두리를 따라, 렌즈 면 1cm 뒤, 위로 1.5cm 들어와서 1.2cm 높이
  const cnt = new Map();
  const N = P.length / 3;
  const key = (u, v) => (u < v ? u * N + v : v * N + u);
  for (const [i, j, k] of list) for (const [u, v] of [[i, j], [j, k], [k, i]]) cnt.set(key(u, v), (cnt.get(key(u, v)) || 0) + 1);
  const bpts = [];
  for (const [i, j, k] of list) for (const [u, v] of [[i, j], [j, k], [k, i]]) if (cnt.get(key(u, v)) === 1) for (const w of [u, v]) bpts.push([P[w * 3], P[w * 3 + 1], P[w * 3 + 2]]);
  const low = bpts.filter((p) => v3.dot(v3.sub(p, c), upS) < -0.006).sort((p, q) => v3.dot(p, along) - v3.dot(q, along));
  const path = [];
  for (const p of low) if (!path.length || v3.dot(v3.sub(p, path[path.length - 1]), along) > 0.012) path.push(p);
  if (path.length < 3) return;
  const rows = [], nrm = [];
  for (const p of path.slice(1, -1)) {
    const q = v3.add(v3.add(p, v3.scale(n, -0.01)), v3.scale(upS, 0.013));
    rows.push([q, v3.add(q, v3.scale(upS, 0.012))]); nrm.push([n, n]);
  }
  emitGrid(mb, 'lampHead', PART.head_r, rows, nrm);
}

export function addDetails(mb, { S, level, L, half, body }) {
  const lod = L.detail;
  if (half) { halfParts(mb, S, lod); if (body && lod >= 1) headlightInside(mb, body, lod); }
  else singleParts(mb, S, lod);
}
