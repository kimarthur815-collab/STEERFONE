// 말 동작 (v0.095 사용자 "동작은 네가 만들어 줘"): 서기 · 걷기 · 빠른 걸음 · 전력 질주 · 점프 · 비틀거림 — 전부 셈으로 만듦 (GLB엔 뼈만 있고 동작은 없음)
// 좌표: 말 좌표 (오른쪽 +x, 위 +y, 뒤 +z, 땅 y = 0). 뼈 쉰 자세는 돌림이 없음 → 옆 축(x)으로 도는 각만으로 다리·등·목을 정함
// 발은 먼저 '발목이 지나갈 길'을 정하고, 거기에 닿도록 엉덩이·무릎을 굽힘 (땅을 딛는 동안 발이 땅에 붙어 있게)
// 순수 JS (three.js 없음: 시험도 같이 씀)
const PI2 = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;
const rot = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; }; // (y, z)를 x축 둘레로
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]];

export const LEGS = ['hl', 'fl', 'hr', 'fr'];
// 걸음새: 빠르기(m/s)마다 1초 걸음 수 · 땅 딛는 몫 · 다리마다 때 (왼뒤·왼앞·오른뒤·오른앞) · 발 드는 높이 (앞·뒤) · 몸 흔들림
//   질주는 네 발이 다 뜨는 때가 있음. 아주 빠르면 걸음 수는 안 늘고(1초 2.7걸음) 발이 미끄러짐 — 사람 눈엔 진짜 경주마 빠르기로 보임
const GAITS = [
  { v: 0.0, hz: 0.75, duty: 0.66, at: [0, 0.25, 0.5, 0.75], lift: [0.10, 0.08], bob: 0.010, pitch: 0.010, flex: 0.00, neck: 0.05, reach: 0.30, drop: 0.00 },
  { v: 1.6, hz: 0.95, duty: 0.62, at: [0, 0.25, 0.5, 0.75], lift: [0.16, 0.12], bob: 0.015, pitch: 0.014, flex: 0.01, neck: 0.07, reach: 0.36, drop: 0.01 },
  { v: 4.2, hz: 1.45, duty: 0.44, at: [0, 0.5, 0.5, 1.0], lift: [0.30, 0.22], bob: 0.035, pitch: 0.010, flex: 0.01, neck: 0.03, reach: 0.48, drop: 0.03 },
  { v: 9.0, hz: 1.95, duty: 0.32, at: [0, 0.44, 0.2, 0.66], lift: [0.46, 0.34], bob: 0.065, pitch: 0.075, flex: 0.10, neck: 0.09, reach: 0.64, drop: 0.07 },
  { v: 20.0, hz: 2.45, duty: 0.25, at: [0, 0.36, 0.12, 0.52], lift: [0.52, 0.42], bob: 0.060, pitch: 0.085, flex: 0.17, neck: 0.08, reach: 0.78, drop: 0.11 },
  { v: 45.0, hz: 2.75, duty: 0.23, at: [0, 0.35, 0.11, 0.49], lift: [0.54, 0.44], bob: 0.055, pitch: 0.085, flex: 0.19, neck: 0.08, reach: 0.82, drop: 0.13 },
];
const NUM = ['hz', 'duty', 'bob', 'pitch', 'flex', 'neck', 'reach', 'drop'];
export function gaitAt(v, out = {}) {
  let i = 0;
  while (i < GAITS.length - 2 && v > GAITS[i + 1].v) i++;
  const a = GAITS[i], b = GAITS[i + 1], k = ss(0, 1, (v - a.v) / (b.v - a.v));
  for (const n of NUM) out[n] = mix(a[n], b[n], k);
  out.at = a.at.map((x, j) => mix(x, b.at[j], k));
  out.lift = [mix(a.lift[0], b.lift[0], k), mix(a.lift[1], b.lift[1], k)];
  return out;
}

// rest: { 뼈 이름: [x, y, z] } (쉰 자세에서 뼈 자리, 말 좌표)
export class HorseMotion {
  constructor(rest) {
    this.rest = rest;
    const yz = (n) => [rest[n][1], rest[n][2]];
    this.J = Object.fromEntries(Object.keys(rest).map((n) => [n, yz(n)]));
    this.leg = {};
    for (const L of LEGS) {
      const j = [0, 1, 2, 3, 4].map((k) => yz(L + k)), front = L[0] === 'f';
      const g = { front, j, v: [0, 1, 2].map((k) => sub(j[k + 1], j[k])), f0: front ? -0.55 : -0.5, f1: front ? 1.35 : 1.25 };
      g.r0 = this._reach(g, 0)[2];
      this.leg[L] = g;
    }
    this.ph = Math.random(); this.t = Math.random() * 100;
    this.air = 0; this.mv = 0; this.stT = 9; this.stS = 1; this.vs = 0; this.turn = 0; this.lift = 0;
    this.tail = [0, 0, 0, 0, 0].map(() => ({ a: 0, av: 0, s: 0, sv: 0 }));
    this.out = { y: 0, z: 0, pitch: 0, roll: 0, a: {}, s: {}, dz: {} }; // a: 뼈마다 옆 축(x) 세상 각, s: 위 축(y) 각(목·꼬리 좌우), dz: 어깨뼈가 앞뒤로 밀린 거리
    this.steps = []; // 이번에 땅을 디딘 발 이름 (소리·먼지)
    this.on = {};
  }
  // 굽힘 f일 때 엉덩이(어깨)→발목: [y, z, 거리]
  _reach(g, f) {
    const r1 = g.front ? f : -f, r2 = g.front ? (f > 0 ? -1.9 * f : 0) : 1.12 * f;
    const a = rot(g.v[1], r1), b = rot(g.v[2], r1 + r2), y = g.v[0][0] + a[0] + b[0], z = g.v[0][1] + a[1] + b[1];
    return [y, z, Math.hypot(y, z), r1, r2];
  }
  // 다리 하나: 어깨·엉덩이 자리 J에서 발목이 T에 닿게 → 위·아래·발등 뼈 각
  _solve(g, J, T) {
    const d = sub(T, J), D = Math.hypot(d[0], d[1]);
    let lo = g.f0, hi = g.f1;
    for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (this._reach(g, m)[2] > D) lo = m; else hi = m; }
    const R = this._reach(g, (lo + hi) / 2), th = Math.atan2(d[1], d[0]) - Math.atan2(R[1], R[0]);
    const a0 = Math.atan2(Math.sin(th), Math.cos(th));
    return [a0, a0 + R[3], a0 + R[3] + R[4]];
  }
  stumble(s = 1) { if (this.stT > 0.5) { this.stT = 0; this.stS = s; } }

  // s.rear: (v0.115 시상대) 앞발을 들고 서기 0~1, s.paw: 앞발을 휘젓는 때 (초)
  // s: { v 앞으로 빠르기 m/s, air 공중, vz 위로 빠르기 m/s, steer -1~1 (+ 왼쪽), accLat m/s², accLong, low 몸을 낮춤 m }
  update(dt, s) {
    const o = this.out, J = this.J, v = Math.abs(s.v), back = s.v < -0.3 ? -1 : 1;
    dt = Math.min(dt, 0.1); this.t += dt; this.stT += dt;
    const K = (r) => 1 - Math.exp(-dt * r);
    this.vs += (v - this.vs) * K(7);
    this.mv += ((v > 0.35 ? 1 : 0) - this.mv) * K(6);
    this.air += ((s.air ? 1 : 0) - this.air) * K(s.air ? 14 : 11);
    this.turn += (clamp(s.steer || 0, -1, 1) - this.turn) * K(5);
    const G = gaitAt(this.vs, this._g || (this._g = {})), mv = this.mv, gal = ss(5.5, 10, this.vs), fast = ss(6, 30, this.vs);
    // 공중에선 다리를 안 젓고, 내려앉을 때 앞발부터 딛게 때를 맞춰 둠
    const dr = s.drift || 0, dk = ss(0, 1, Math.abs(dr)) * (1 - this.air), ds = dr < 0 ? -1 : 1; // (v0.145) 드리프트: 주저앉아 네 발로 버팀
    if (this.air < 0.5) this.ph = (this.ph + back * dt * G.hz * (1 - dk) * Math.max(0.25, mv) * (v > 0.2 ? 1 : mv)) % 1; else this.ph = (G.at[1] + 0.97) % 1;
    if (this.ph < 0) this.ph += 1;
    const p = this.ph * PI2, air = ss(0, 1, this.air), vz = clamp((s.vz || 0) / 7, -1.15, 1.15);
    const st = this.stT < 1 ? Math.sin(Math.min(1, this.stT / 0.22) * Math.PI / 2) * Math.exp(-this.stT * 3.2) * this.stS : 0; // 비틀거림
    // ---------- 몸통 ----------
    const g0 = 1 - air, br = Math.sin(this.t * 1.7);
    o.y = mix(-G.drop * mv + G.bob * mv * Math.sin(gal > 0.5 ? p + 0.4 : 2 * p), -0.02, air) + 0.004 * br * (1 - mv) - 0.13 * Math.max(0, st) - (s.low || 0);
    o.z = 0;
    o.pitch = g0 * (G.pitch * mv * Math.sin(p + 2.5) + 0.012 * clamp(s.accLong || 0, -8, 8) * 0.6) + air * (vz > 0 ? 0.36 : 0.3) * vz - 0.16 * st;
    o.roll = clamp((s.accLat || 0) * 0.02, -0.3, 0.3) * g0 + 0.16 * st * Math.sin(this.stT * 13) * 1.4;
    const rr = s.rear || 0; // 앞발 들기: 몸통을 뒤로 세우고, 엉덩이가 뒷발 위에 오게 올리며 뒤로
    if (rr) { o.pitch += 0.92 * rr; o.y += 0.3 * rr; o.z += 0.46 * rr; }
    if (dk) { const jt = 0.012 * Math.sin(this.t * 39); o.roll = mix(o.roll, ds * 0.3, dk); o.pitch = mix(o.pitch, 0.06 + jt, dk); o.y = mix(o.y, -0.3 + jt, dk); o.z += 0.04 * dk; }
    const tuck = G.flex * mv * g0 * (0.25 + Math.cos(p - 0.15)) + air * 0.12 * (1 - Math.abs(vz)); // 뒷다리가 앞으로 올 때 허리를 굽힘 (+)
    const a = o.a, piv = [1.42, -0.1], at = (q, base) => add(add(piv, rot(sub(q, piv), base)), [o.y, o.z]);
    const body = o.pitch;
    a.spine1 = body + tuck * 0.35; a.pelvis = body + tuck; a.spine2 = body - tuck * 0.12; a.chest = body - tuck * 0.35;
    if (rr) { a.pelvis -= 0.16 * rr; a.spine1 -= 0.06 * rr; a.chest += 0.08 * rr; } // (등이 활처럼)
    if (dk) { a.pelvis += 0.26 * dk; a.spine1 += 0.1 * dk; a.chest -= 0.06 * dk; }
    // 뼈대 순서: 몸통(가운데) → 허리 → 골반 / 가슴. 자리: 가운데(spine2 자리)에서 앞뒤로 이어 감
    const Pm = at(J.spine2, body); // spine2 자리
    const Pc = add(Pm, rot(sub(J.chest, J.spine2), a.spine2)), Ps = sub(Pm, rot(sub(J.spine2, J.spine1), a.spine1)), Pp = sub(Ps, rot(sub(J.spine1, J.pelvis), a.pelvis));
    o.pel = Pp;
    // ---------- 다리 ----------
    this.steps.length = 0;
    LEGS.forEach((L, i) => {
      const g = this.leg[L], f = g.front, home = g.j[3];
      let hip = f ? add(Pc, rot(sub(g.j[0], J.chest), a.chest)) : add(Pp, rot(sub(g.j[0], J.pelvis), a.pelvis));
      const u = (this.ph - G.at[i] + 2) % 1, st0 = u < G.duty, w = st0 ? u / G.duty : (u - G.duty) / (1 - G.duty);
      const half = Math.min(G.reach, (this.vs * G.duty) / G.hz / 2 + 0.02) * mv, c0 = home[1] + (f ? -0.1 : -0.2) * gal * mv; // (질주: 뒷발은 배 밑까지)
      const zf = c0 - half, zb = c0 + half;
      let tz, ty = home[0], hoof = 0, past = 0;
      if (st0) {
        tz = mix(zf, zb, w);
        const off = ss(0.72, 1, w) * mv * Math.min(1, half * 2.2), load = Math.sin(Math.PI * w) * gal;
        ty += 0.1 * off - 0.045 * load; hoof = -0.85 * off; past = 0.42 * load - 0.5 * off;
      } else {
        const t = w, m = 2 * half * Math.min(1.1, ((1 - G.duty) / G.duty) * 0.35), t2 = t * t, t3 = t2 * t; // 앞뒤 끝에서 땅 딛는 빠르기로 이어지게
        tz = (2 * t3 - 3 * t2 + 1) * zb + (t3 - 2 * t2 + t) * m + (-2 * t3 + 3 * t2) * zf + (t3 - t2) * m;
        const h = G.lift[f ? 0 : 1] * mv, up = Math.sin(Math.PI * Math.pow(t, f ? 0.8 : 0.72));
        ty += h * up + 0.1 * (1 - ss(0, 0.25, t)) * mv * Math.min(1, half * 2.2);
        const fold = Math.sin(Math.PI * clamp(t * 1.15, 0, 1)) * mv * Math.min(1, h * 3);
        hoof = -1.5 * fold - 0.85 * (1 - ss(0, 0.3, t)) * mv * Math.min(1, half * 2.2) + 0.2 * ss(0.8, 1, t) * gal * (1 - ss(0.94, 1, t)); past = -1.1 * fold - 0.3 * (1 - ss(0, 0.3, t)) * gal;
      }
      // 디딤 (소리·먼지)
      const on = st0 && mv > 0.5 && this.air < 0.4;
      if (on && !this.on[L] && v > 0.5) this.steps.push(L);
      this.on[L] = on;
      // 공중: 앞다리는 뜰 때 접고 내려앉을 때 앞으로 뻗음, 뒷다리는 뜰 때 뒤로 차고 가운데서 접었다 내려앉을 때 앞으로
      if (air > 0.001) {
        const side = L[1] === 'l' ? 0.04 : -0.04, kU = ss(0.1, 1, vz), kD = ss(-0.15, -0.95, vz);
        const A = f ? [mix(mix(-0.5, -0.62, kU), -0.93, kD), mix(mix(-0.28, -0.16, kU), -0.5, kD) + side] : [mix(mix(-0.82, -1.12, kU), -1.02, kD), mix(mix(0.5, 0.85, kU), 0.05, kD) + side];
        const q = add(hip, rot(A, body)), hf = f ? mix(-2.0, 0.05, kD) : mix(-0.9, -0.2, kD);
        ty = mix(ty, q[0], air); tz = mix(tz, q[1], air); hoof = mix(hoof, hf, air); past = mix(past, hf * 0.8, air);
      }
      if (rr && f) { // 앞발 들기: 앞다리를 접어 가슴 앞으로, 번갈아 휘저음
        const pw = Math.sin((s.paw || 0) * 9 + (L[1] === 'l' ? 0 : Math.PI)), q = add(hip, rot([-0.4 + 0.13 * pw, -0.4 - 0.1 * pw], body));
        ty = mix(ty, q[0], rr); tz = mix(tz, q[1], rr);
      }
      if (dk) { // 드리프트: 뒷발은 배 밑으로, 앞발은 앞으로 뻗어 버팀 (바깥 다리가 더 멀리)
        const ot = (L[1] === 'r') === (ds > 0) ? 1 : -1, jt = 0.02 * Math.sin(this.t * 43 + i * 2.1);
        ty = mix(ty, home[0] + (ot > 0 ? -0.1 : 0.12) - (f ? 0.13 : 0), dk); tz = mix(tz, home[1] + (f ? -0.24 : -0.4) - 0.07 * ot + jt, dk); hoof = mix(hoof, 0.16, dk); past = mix(past, 0.3, dk);
      }
      o.lr = dk * ds;
      if (f) { // 어깨뼈: 앞다리가 나가고 들어오는 쪽으로 어깨가 밀림 (사람 눈엔 어깨가 도는 것)
        const sh = clamp((tz - home[1]) * 0.27, -0.2, 0.16) ;
        o.dz[L + '0'] = sh; hip = add(hip, [Math.abs(sh) * 0.12, sh]);
      }
      const R = this._solve(g, hip, [ty, tz]);
      a[L + 0] = R[0]; a[L + 1] = R[1]; a[L + 2] = R[2];
      a[L + 3] = mix(past, R[2] + past, st0 ? 0.0 : Math.min(1, Math.sin(Math.PI * w) * 1.4) * mv * (1 - air) + air);
      a[L + 4] = mix(hoof, a[L + 3] + hoof * 0.35, st0 ? 0 : Math.min(1, Math.sin(Math.PI * w) * 1.4) * mv * (1 - air) + air);
      if (rr && f) { a[L + 3] = mix(a[L + 3], R[2] - 0.75, rr); a[L + 4] = mix(a[L + 4], R[2] - 1.1, rr); } // (발목은 늘어뜨림)
    });
    // ---------- 목·머리: 빠를수록 낮고 앞으로, 앞발이 닿을 때 끄덕 ----------
    const nod = G.neck * mv * g0 * Math.sin(p - (gal > 0.5 ? 2.2 : 0) + (gal > 0.5 ? 0 : p)), look = this.turn;
    const low = 0.12 * mv + 0.34 * fast, idle = (1 - mv) * (0.05 * Math.sin(this.t * 0.43) + 0.03 * Math.sin(this.t * 0.97));
    a.neck1 = -low * 0.75 + nod * 0.7 + idle + body * 0.45 - 0.5 * Math.max(0, st) + air * (-0.12 * (1 - vz * vz) - 0.1 * vz);
    a.neck2 = -low + nod + idle * 1.5 + body * 0.3 - 0.6 * Math.max(0, st) + air * -0.1;
    a.head = -low * 0.15 + nod * 0.5 + idle * 1.2 + body * 0.15 + 0.12 * gal - 0.3 * Math.max(0, st) + air * 0.1;
    if (dk) { a.neck1 = mix(a.neck1, 0.1, dk); a.neck2 = mix(a.neck2, 0.02, dk); a.head = mix(a.head, -0.2, dk); }
    if (rr) { const tw = 0.1 * Math.sin((s.paw || 0) * 7); a.neck1 -= (0.05 - tw) * rr; a.neck2 -= (0.12 - tw) * rr; a.head -= (0.42 - tw) * rr; } // 목을 둥글게 말고 턱을 당김, 조금 흔듦
    o.s.neck1 = look * 0.1; o.s.neck2 = look * 0.22 + (1 - mv) * 0.06 * Math.sin(this.t * 0.31); o.s.head = look * 0.3 + (1 - mv) * 0.12 * Math.sin(this.t * 0.31);
    if (dk) { o.s.neck1 += -ds * 0.16 * dk; o.s.neck2 += -ds * 0.22 * dk; o.s.head += -ds * 0.16 * dk; } // 미끄러지는 쪽을 봄
    o.s.spine2 = look * 0.03; o.s.pelvis = -look * 0.05;
    // ---------- 꼬리: 빠르면 뒤로 날리고 물결침 ----------
    const flow = ss(2, 22, this.vs), N = this.tail.length;
    for (let i = 0; i < N; i++) {
      const T = this.tail[i], wv = Math.sin(p - i * 0.85 + 0.6), sw = (1 - mv) * 0.22 * Math.pow(Math.max(0, Math.sin(this.t * 0.7)), 6) * Math.sin(this.t * 5 - i * 0.5);
      const ta = a.pelvis - 0.5 * dk - [0.35, 0.75, 0.95, 1.0, 0.95][i] * flow * (0.95 + 0.1 * Math.sin(this.t * 3.1)) + wv * (0.05 + 0.05 * i) * mv * (0.4 + 0.6 * flow) + air * vz * 0.3 + br * 0.01 - 0.62 * rr;
      const ts = -ds * 0.12 * dk * (i + 1) - look * 0.12 * (i + 1) * 0.6 + sw * (i + 1) * 0.5 + Math.sin(this.t * 4.3 - i * 0.9) * 0.05 * flow * i;
      const w = 16 - i * 1.8, z = 0.6;
      for (let h = dt; h > 1e-6; h -= 1 / 120) { const q = Math.min(h, 1 / 120); T.av += (w * w * (ta - T.a) - 2 * z * w * T.av) * q; T.a += T.av * q; T.sv += (w * w * (ts - T.s) - 2 * z * w * T.sv) * q; T.s += T.sv * q; }
      a['tail' + i] = T.a; o.s['tail' + i] = T.s;
    }
    return o;
  }
}
