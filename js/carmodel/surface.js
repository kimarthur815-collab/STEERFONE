// 차 몸통 겉면: 매개변수 (t, w) → 점. 오른쪽 절반 (x ≥ 0), 왼쪽은 거울로
// t: 단면을 도는 값 0~11 (정수 = 단면 제어점 P0~P11, 0 = 위 가운데, 8 = 아래 끝/바퀴 구멍 테두리, 11 = 바닥 가운데)
// w: 앞뒤로 가는 값 0~5 (0 앞면 가운데 → 1 앞면 테두리 → 2 몸통 시작 → 3 몸통 끝 → 4 뒷면 테두리 → 5 뒷면 가운데)
import { mono, crSeg, hermite, lerp, smooth, smax, clamp } from './math.js';
import { CAR_DIM as D, SECTION as S, NOSE, TAIL, noseZ, tailZ } from './layout.js';

const EPSZ = 0.01;

export class BodySurface {
  constructor() {
    this.K = {};
    for (const k of Object.keys(S)) if (Array.isArray(S[k])) this.K[k] = mono(S[k]);
    this.z1 = D.loftF;
    this.z2 = D.loftR;
    const mk = () => Array.from({ length: 12 }, () => [0, 0]);
    this._cp = mk();
    this._cpZ = NaN;
    this.cpF = this.controls(this.z1, mk());
    this.cpFb = this.controls(this.z1 + EPSZ, mk());
    this.cpR = this.controls(this.z2, mk());
    this.cpRb = this.controls(this.z2 - EPSZ, mk());
    this._g0 = [0, 0];
    this._g1 = [0, 0];
    this._o = [0, 0];
    this._o2 = [0, 0];
    this._h = [0, 0, 0];
  }

  // 바퀴 구멍 위 끝 높이 (구멍 밖이면 −1)
  archY(z) {
    let y = -1;
    for (const [za, R] of [[D.axleF, D.archF], [D.axleR, D.archR]]) {
      const dz = z - za;
      if (Math.abs(dz) < R) y = Math.max(y, D.wheelR + Math.sqrt(R * R - dz * dz));
    }
    return y;
  }
  // 바퀴 구멍 근처 정도 (0~1)
  archMask(z) {
    let m = 0;
    for (const [za, R] of [[D.axleF, D.archF], [D.axleR, D.archR]]) m = Math.max(m, 1 - smooth(R - 0.03, R + 0.05, Math.abs(z - za)));
    return m;
  }

  // 단면 제어점 P0~P11 (z에서)
  controls(z, out) {
    const K = this.K, cp = out;
    const yc = K.yC(z);
    const lip = Math.max(K.ySill(z), this.archY(z));
    const am = this.archMask(z);
    const y7 = smax(K.y7(z), lip + 0.035, 0.02);
    const y6 = smax(K.y6(z), y7 + 0.045, 0.03);
    const y5 = smax(K.y5(z), y6 + 0.025, 0.02);
    const y4 = smax(K.y4(z), y5 + 0.015, 0.02);
    const x6 = K.x6(z);
    // 바퀴집 안쪽 벽 / 문턱 아래 끝. 몸통 양 끝(범퍼 쪽)에선 바깥 끝과 같게 → 앞뒷면 아래 모서리가 곧게 떨어짐
    const endK = Math.max(smooth(this.z1 + 0.16, this.z1, z), smooth(this.z2 - 0.14, this.z2, z));
    const x8 = lerp(K.x8(z), x6 - 0.008, am);
    const xin = lerp(lerp(S.xInSill, S.xInWell, am), x8 - 0.004, endK);
    cp[0][0] = 0; cp[0][1] = yc;
    cp[1][0] = K.x1(z); cp[1][1] = yc - K.drop1(z);
    cp[2][0] = K.x2(z); cp[2][1] = K.y2(z);
    cp[3][0] = K.x3(z); cp[3][1] = K.y3(z);
    cp[4][0] = K.x4(z); cp[4][1] = y4;
    cp[5][0] = K.x5(z); cp[5][1] = y5;
    cp[6][0] = x6; cp[6][1] = y6;
    cp[7][0] = lerp(K.x7(z), x6 + 0.002, am); cp[7][1] = y7;
    cp[8][0] = x8; cp[8][1] = lip;
    cp[9][0] = xin; cp[9][1] = lerp(lip, (lip + D.floorY) / 2, endK);
    cp[10][0] = xin; cp[10][1] = D.floorY;
    cp[11][0] = 0; cp[11][1] = D.floorY;
    return cp;
  }

  // 단면 위 점 (제어점 cp, t 0~11)
  secFrom(cp, t, out) {
    const seg = Math.min(10, Math.max(0, Math.floor(t))), s = t - seg;
    if (seg >= 8) {
      const a = cp[seg], b = cp[seg + 1];
      out[0] = a[0] + (b[0] - a[0]) * s;
      out[1] = a[1] + (b[1] - a[1]) * s;
      return out;
    }
    let p0 = cp[seg - 1], p3 = cp[seg + 2];
    if (seg === 0) { p0 = this._g0; p0[0] = -cp[1][0]; p0[1] = cp[1][1]; }
    if (seg === 7) { p3 = this._g1; p3[0] = 2 * cp[8][0] - cp[7][0]; p3[1] = 2 * cp[8][1] - cp[7][1]; }
    crSeg(p0, cp[seg], cp[seg + 1], p3, s, out);
    if (seg === 0 || t === 0) out[0] = Math.max(0, out[0]);
    return out;
  }

  sec(z, t, out) {
    if (z !== this._cpZ) { this.controls(z, this._cp); this._cpZ = z; }
    return this.secFrom(this._cp, t, out);
  }

  // 제어점마다 정한 값을 t에 따라 보간
  static per(arr, t) {
    const i = Math.min(10, Math.floor(t)), f = t - i;
    return arr[i] + (arr[i + 1] - arr[i]) * f;
  }

  // (t, w) → 점 [x, y, z]
  point(t, w, out = [0, 0, 0]) {
    t = clamp(t, 0, 11);
    w = clamp(w, 0, 5);
    if (w >= 2 && w <= 3) {
      const z = lerp(this.z1, this.z2, w - 2);
      this.sec(z, t, this._o);
      out[0] = this._o[0]; out[1] = this._o[1]; out[2] = z;
      return out;
    }
    const front = w < 2;
    const P = front ? NOSE : TAIL, zf = front ? noseZ : tailZ;
    const zE0 = front ? this.z1 : this.z2;
    const O = this.secFrom(front ? this.cpF : this.cpR, t, this._o);
    const O2 = this.secFrom(front ? this.cpFb : this.cpRb, t, this._o2);
    const sv = BodySurface.per(P.s, t);
    const cy = P.c;
    const ex = O[0] * sv, ey = cy + (O[1] - cy) * sv;
    const ez = zf(ex, ey);
    // 면의 심: 가운데 높이의 가로 선분 (0 ~ xc). 테두리 점은 심 위 가장 가까운 점 쪽으로 줄어듦 (넓은 면도 접히지 않게)
    const cx = Math.min(ex, P.xc);
    const r = front ? w : 5 - w; // 면 위: 0 심 ~ 1 테두리
    if (r <= 1) {
      const x = cx + (ex - cx) * r, y = cy + (ey - cy) * r;
      out[0] = x; out[1] = y; out[2] = zf(x, y);
      return out;
    }
    const phi = front ? 2 - w : w - 3; // 0 몸통 끝 ~ 1 면 테두리
    const k0 = BodySurface.per(P.k0, t), k1 = BodySurface.per(P.k1, t);
    // 몸통 끝에서 바깥쪽(앞이면 −z, 뒤면 +z)으로 나가는 접선. O2는 몸통 안쪽으로 ε 들어간 단면
    const tx = -(O2[0] - O[0]) / EPSZ, ty = -(O2[1] - O[1]) / EPSZ, tz = front ? -1 : 1;
    const L = Math.abs(ez - zE0);
    let l = Math.hypot(tx, ty, tz);
    const TA = [(tx / l) * k0 * L, (ty / l) * k0 * L, (tz / l) * k0 * L];
    const czf = zf(cx, cy);
    let bx = cx - ex, by = cy - ey, bz = czf - ez;
    l = Math.hypot(bx, by, bz) || 1;
    const m = k1 * Math.max(0.02, Math.hypot(ex - O[0], ey - O[1]));
    const TB = [(bx / l) * m, (by / l) * m, (bz / l) * m];
    return hermite([O[0], O[1], zE0], TA, [ex, ey, ez], TB, phi, out);
  }

  // 바깥쪽 법선 (수치 미분)
  normal(t, w, out = [0, 0, 0]) {
    let tw = w;
    if (tw < 0.03) tw = 0.03;
    if (tw > 4.97) tw = 4.97;
    const dt = 2e-3, dw = 2e-3;
    const t0 = Math.max(0, t - dt), t1 = Math.min(11, t + dt);
    const w0 = Math.max(0, tw - dw), w1 = Math.min(5, tw + dw);
    const a = this.point(t0, tw), b = this.point(t1, tw);
    const c = this.point(t, w0), d = this.point(t, w1);
    const pt = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const pw = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
    let nx = pw[1] * pt[2] - pw[2] * pt[1], ny = pw[2] * pt[0] - pw[0] * pt[2], nz = pw[0] * pt[1] - pw[1] * pt[0];
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) { out[0] = 0; out[1] = 1; out[2] = 0; return out; }
    out[0] = nx / l; out[1] = ny / l; out[2] = nz / l;
    if (t <= 1e-6 || t >= 11 - 1e-6) out[0] = 0; // 가운데 선은 좌우 대칭
    return out;
  }
}
