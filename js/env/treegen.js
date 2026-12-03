// 나무 모양 만들기 (순수 JS, three 없이): 줄기·가지는 관(tube), 잎은 카드(해송·사이프러스) 또는 잎 띠(야자수)
// 해송(곰솔) · 몬터레이 사이프러스 · 야자수(코코넛) × 모양 여러 가지. 같은 번호면 늘 같은 모양 (씨앗값)
// 모든 나무는 +X 쪽으로 기울어 있게 만듦 → 심을 때 바람·바다 방향에 맞춰 돌림
// 정점 속성: pos·nor·uv, col(색 배율), wind(줄기 흔들림 m, 가지 휨 m, 위상 0~1, 잎 떨림 0~1), misc(가려짐 AO, 무늬/빛 비침)

export const SPECIES = ['pine', 'cypress', 'palm'];
const D2R = Math.PI / 180;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const perp = (t) => norm(Math.abs(t[1]) < 0.9 ? cross(t, [0, 1, 0]) : cross(t, [1, 0, 0]));
// v를 축 k(단위) 둘레로 a만큼 돌림
function rot(v, k, a) {
  const c = Math.cos(a), s = Math.sin(a), d = dot(k, v);
  const kv = cross(k, v);
  return [v[0] * c + kv[0] * s + k[0] * d * (1 - c), v[1] * c + kv[1] * s + k[1] * d * (1 - c), v[2] * c + kv[2] * s + k[2] * d * (1 - c)];
}
// 방위(0 = +X, 반시계 위에서 봐서 +Z 쪽으로)와 올려본 각으로 방향
const dirAE = (az, el) => [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
// 원하는 방향 쪽으로 최대 a만큼 돌리기
function turnToward(d, target, a) {
  const ax = cross(d, target);
  const s = len(ax);
  if (s < 1e-6) return d;
  const ang = Math.min(a, Math.atan2(s, dot(d, target)));
  return norm(rot(d, mul(ax, 1 / s), ang));
}

class Buf {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.wind = []; this.misc = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  vert(p, n, u, v, c, w, m) {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(u, v);
    this.col.push(c[0], c[1], c[2]); this.wind.push(w[0], w[1], w[2], w[3]); this.misc.push(m[0], m[1]);
  }
  arrays() {
    const n = this.count;
    return {
      position: new Float32Array(this.pos), normal: new Float32Array(this.nor), uv: new Float32Array(this.uv),
      color: new Float32Array(this.col), wind: new Float32Array(this.wind), misc: new Float32Array(this.misc),
      index: n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx),
    };
  }
}

// 가지 하나 = 점들 + 반지름들 + 흔들림 정보. 관으로 만듦 (평행 이동 틀로 비틀림 없이)
// windAt(i) → [줄기 흔들림, 가지 휨, 위상, 0]
// minor: 중간 거리 모양(LOD 1)에선 빼는 잔가지
function tube(buf, pts, rads, { sides, ao = () => 1, windAt, tint = [1, 1, 1], pattern = 1, uScale = 1, minor = false }) {
  if (LOD && minor) return;
  if (LOD) sides = sides >= 9 ? 5 : 3;
  const base = buf.count;
  let N = perp(norm(sub(pts[1], pts[0])));
  let L = 0;
  const rep = Math.max(1, Math.round((2 * Math.PI * rads[0]) / 0.35)) * uScale;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) L += len(sub(pts[i], pts[i - 1]));
    const tPrev = i > 0 ? norm(sub(pts[i], pts[i - 1])) : null;
    const tNext = i < pts.length - 1 ? norm(sub(pts[i + 1], pts[i])) : null;
    const T = tPrev && tNext ? norm(add(tPrev, tNext)) : tPrev || tNext;
    N = norm(sub(N, mul(T, dot(N, T))));
    const B = cross(T, N);
    // 굵기가 줄어드는 만큼 법선을 살짝 위로 (관 옆면 기울기)
    const dr = i < pts.length - 1 ? (rads[i] - rads[i + 1]) / Math.max(1e-3, len(sub(pts[i + 1], pts[i]))) : 0;
    const w = windAt(i);
    const a = ao(i);
    for (let k = 0; k <= sides; k++) {
      const ang = (k / sides) * Math.PI * 2;
      const d = add(mul(N, Math.cos(ang)), mul(B, Math.sin(ang)));
      buf.vert(add(pts[i], mul(d, rads[i])), norm(add(d, mul(T, dr))), (k / sides) * rep, L, tint, w, [a, pattern]);
    }
  }
  const S = sides + 1;
  for (let i = 0; i < pts.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const a = base + i * S + k, b = a + 1, c = a + S, d = c + 1;
      buf.idx.push(a, c, b, b, c, d);
    }
  }
}

// 잎 카드: 아래 가운데(p)에서 grow 방향으로 h만큼 뻗고, 너비 w. face = 카드가 바라보는 쪽(대략)
// shadeN = 조명용 법선 (덩어리 바깥쪽과 섞음), rect = 텍스처 자리 [u0, v0, u1, v1]
function card(buf, p, grow, face, w, h, shadeN, rect, tint, wind, ao, thick) {
  let side = cross(grow, face);
  if (len(side) < 1e-4) side = perp(grow);
  side = norm(side);
  const hw = w / 2;
  const top = add(p, mul(grow, h));
  const c = [add(p, mul(side, -hw)), add(p, mul(side, hw)), add(top, mul(side, hw)), add(top, mul(side, -hw))];
  const uv = [[rect[0], rect[1]], [rect[2], rect[1]], [rect[2], rect[3]], [rect[0], rect[3]]];
  const base = buf.count;
  for (let k = 0; k < 4; k++) {
    const tipW = k >= 2 ? 1 : 0.35; // 끝이 더 떨림
    buf.vert(c[k], shadeN, uv[k][0], uv[k][1], tint, [wind[0], wind[1], wind[2], tipW], [ao, thick]);
  }
  buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

// 흔들림 세기 (m): 꼭대기에서 줄기가 이만큼, 가지 끝이 이만큼 (바람 '살짝')
const SWAY = { pine: [0.09, 0.07], cypress: [0.06, 0.06], palm: [0.16, 0.2] };

// 텍스처 자리 (잎 카드 아틀라스 1024²: 해송 두 가지 · 사이프러스 두 가지)
export const ATLAS = {
  pine: [[0, 0.5, 0.5, 1], [0.5, 0.5, 1, 1]],
  cypress: [[0, 0, 0.5, 0.5], [0.5, 0, 1, 0.5]],
};
// 중간 거리(LOD 1)는 잎 덩어리 텍스처 (왼쪽 해송, 오른쪽 사이프러스)
const ATLAS_CLUMP = { pine: [[0, 0, 0.5, 1], [0, 0, 0.5, 1]], cypress: [[0.5, 0, 1, 1], [0.5, 0, 1, 1]] };
const rectOf = (sp, k) => (LOD ? ATLAS_CLUMP : ATLAS)[sp][k & 1];
// 덩어리 텍스처는 한 장이 다발 여러 개만큼 덮으니 수를 더 줄이고 크기는 덜 키움
const clumpK = () => (LOD ? 0.45 : 1);

// 잎 카드 밀도 (폰은 적게·크게: 덮는 넓이는 비슷하게) · 모양 단계(0 가까이, 1 중간: 잔가지 빼고 면 수 절반) — makeTree에서 정함
let DENS = 1;
let LOD = 0;

// ---------- 해송(곰솔): 바닷바람에 기운 굽은 줄기, 층층이 퍼진 가지를 따라 솔잎 구름 ----------
function pine(seed) {
  const r = rng(seed * 7919 + 11);
  const bark = new Buf(), leaf = new Buf();
  const H = lerp(10, 15, r());
  const R0 = lerp(0.24, 0.34, r());
  const lean = lerp(6, 20, r()) * D2R;
  const [swayTop, flexTip] = SWAY.pine;
  const sway = (y) => swayTop * clamp(y / H, 0, 1.2) ** 2;
  // 줄기: 아래가 더 기울고 위로 갈수록 곧추서는 곡선 + 구불구불
  const w1 = r() * 6.28, w2 = r() * 6.28, wa = lerp(0.15, 0.45, r());
  const trunk = [], tr = [];
  let p = [0, -1.2, 0];
  const seg = 0.45, nT = Math.ceil((H * 0.93 + 1.2) / seg);
  for (let i = 0; i <= nT; i++) {
    const t = clamp(p[1] / H, 0, 1);
    trunk.push(p);
    const flare = 1 + 0.6 * Math.exp(-(p[1] + 1.2) / 0.7);
    tr.push(Math.max(0.04, R0 * (1 - 0.8 * t) ** 0.8 * flare));
    const th = lean * (1.25 - 0.9 * t) + wa * 0.25 * Math.sin(t * 7 + w1);
    const tw = wa * 0.2 * Math.sin(t * 5 + w2);
    p = add(p, mul(norm([Math.sin(th), Math.cos(th), Math.sin(tw)]), seg));
  }
  const trunkAt = (t) => {
    const f = clamp(t, 0, 1) * (trunk.length - 1), i = Math.min(trunk.length - 2, Math.floor(f)), k = f - i;
    return [add(mul(trunk[i], 1 - k), mul(trunk[i + 1], k)), lerp(tr[i], tr[i + 1], k)];
  };
  tube(bark, trunk, tr, {
    sides: 12, windAt: (i) => [sway(trunk[i][1]), 0, 0, 0], ao: (i) => lerp(0.5, 1, clamp((trunk[i][1] + 0.5) / 4, 0, 1)),
  });
  const pads = [];
  const addPad = (c, rad, w) => pads.push({ c, r: rad, w });
  // 큰 가지: 아래(0.3~0.45H)부터 꼭대기까지. 바람 반대쪽(-X)은 짧고 바람 쪽(+X)은 길게
  const nb = 15 + Math.floor(r() * 8);
  const t0 = lerp(0.3, 0.45, r());
  for (let b = 0; b < nb; b++) {
    const rel = b / (nb - 1);
    const tb = lerp(t0, 0.95, rel ** 0.9) + (r() - 0.5) * 0.03;
    const [base, rT] = trunkAt(tb);
    const az = b * 2.39996 + (r() - 0.5) * 0.7;
    const lee = 1 + 0.4 * Math.cos(az);
    const Lb = Math.max(1.4, H * (0.4 - 0.26 * rel) * lee * lerp(0.75, 1.2, r()));
    const el = lerp(-10, 28, rel) * D2R + (r() - 0.5) * 0.3;
    let d = dirAE(az, el);
    const n = 8, step = Lb / n, phase = r();
    const pts = [base], rads = [];
    const rb = Math.min(0.5 * rT, 0.16);
    for (let i = 1; i <= n; i++) {
      d = turnToward(d, [0, 1, 0], (2 + 7 * (i / n) ** 1.5) * D2R * lerp(0.6, 1.3, r()));
      d = norm(rot(d, [0, 1, 0], (r() - 0.5) * 0.3));
      if (i < 4 && rel < 0.5) d = norm(add(d, [0, -0.08, 0])); // 아래 가지는 처졌다가 끝이 올라감
      pts.push(add(pts[i - 1], mul(d, step)));
    }
    for (let i = 0; i <= n; i++) rads.push(Math.max(0.014, rb * (1 - i / n) ** 1.1));
    const windB = (i) => [sway(pts[i][1]), flexTip * (i / n) ** 1.5, phase, 0];
    tube(bark, pts, rads, { sides: 6, windAt: windB, ao: () => lerp(0.55, 0.9, rel) });
    // 잔가지 3~5개 (양옆으로 거의 수평) → 끝에 솔잎 구름
    const ns = 3 + Math.floor(r() * 3);
    for (let s = 0; s < ns; s++) {
      const f = lerp(0.3, 0.85, (s + r() * 0.7) / ns);
      const i0 = Math.min(n - 1, Math.floor(f * n));
      const sp = pts[i0];
      const pd = norm(sub(pts[i0 + 1], pts[i0]));
      let sd = norm(rot(pd, [0, 1, 0], (s % 2 ? 1 : -1) * lerp(0.6, 1.1, r())));
      sd = norm([sd[0], sd[1] * 0.3 + 0.05, sd[2]]);
      const Ls = Lb * lerp(0.25, 0.42, r());
      const spts = [sp], srad = [];
      for (let i = 1; i <= 3; i++) { sd = turnToward(sd, [0, 1, 0], 0.14); spts.push(add(spts[i - 1], mul(sd, Ls / 3))); }
      const r1 = Math.max(0.012, rads[i0] * 0.5);
      for (let i = 0; i <= 3; i++) srad.push(Math.max(0.01, r1 * (1 - i / 3.2)));
      const fl0 = flexTip * f ** 1.5;
      tube(bark, spts, srad, { sides: 4, windAt: (i) => [sway(spts[i][1]), fl0 + flexTip * 0.6 * (i / 3), phase, 0], ao: () => 0.7, minor: true });
      addPad(add(spts[3], [0, 0.12, 0]), lerp(0.9, 1.4, r()) * clamp(Ls / 1.3, 0.85, 1.3), [sway(spts[3][1]), fl0 + flexTip * 0.6, phase]);
    }
    // 가지 바깥쪽 절반을 따라서도 구름 (가지가 솔잎에 덮여 보이게)
    for (const f of [0.55, 0.78, 1.0]) {
      const i0 = Math.round(f * n);
      addPad(add(pts[i0], [0, 0.18, 0]), lerp(1.0, 1.6, r()) * (f === 1 ? 1.1 : 0.85), [sway(pts[i0][1]), flexTip * f ** 1.5, phase]);
    }
  }
  addPad(add(trunk[trunk.length - 1], [0, 0.35, 0]), lerp(1.3, 1.8, r()), [sway(H), 0.02, r()]);
  // 솔잎 구름: 납작한 타원체 안을 솔잎 다발 카드로 채움 (겉쪽·윗면에 많이), 조명 법선은 구름 바깥쪽
  let maxR = 0, maxY = H;
  for (const pd of pads) {
    const ry = pd.r * lerp(0.36, 0.48, r());
    const cnt = Math.max(1, Math.round((17 * pd.r * pd.r + 5) * DENS * clumpK()));
    for (let k = 0; k < cnt; k++) {
      const u = norm([r() * 2 - 1, r() * 2 - 1 + 0.25, r() * 2 - 1]);
      const rho = 0.35 + 0.65 * Math.sqrt(r());
      const off = [u[0] * pd.r * rho, u[1] * ry * rho, u[2] * pd.r * rho];
      const pos = add(pd.c, off);
      const out = norm([off[0] / pd.r, (off[1] / ry) * 0.8 + 0.4, off[2] / pd.r]);
      const grow = norm(add(mul(norm([off[0], 0.001, off[2]]), 0.75), [0, 0.7 + r() * 0.5, 0]));
      const face = norm(add(out, [r() - 0.5, r() - 0.5, r() - 0.5]));
      const sz = lerp(0.7, 1.05, r()) / Math.sqrt(DENS);
      const ao = clamp(lerp(0.42, 1.0, rho) * lerp(0.72, 1.05, clamp(pos[1] / H, 0, 1)) * (out[1] < 0 ? 0.8 : 1), 0.3, 1);
      const tint = [lerp(0.88, 1.08, r()), lerp(0.9, 1.1, r()), lerp(0.88, 1.05, r())];
      const sn = norm(add(mul(out, 0.75), mul(face, 0.25)));
      card(leaf, add(pos, mul(grow, -sz * 0.4)), grow, face, sz, sz, sn, rectOf('pine', k), tint, pd.w, ao, 0.7);
      maxR = Math.max(maxR, Math.hypot(pos[0], pos[2]) + sz);
      maxY = Math.max(maxY, pos[1] + sz);
    }
  }
  return { bark: bark.arrays(), leaf: leaf.arrays(), leafTex: 'cards', radius: maxR, height: maxY };
}

// ---------- 몬터레이 사이프러스: 낮게 갈라진 굵은 줄기, 바람에 눌린 넓고 납작한 층층 덩어리 ----------
function cypress(seed) {
  const r = rng(seed * 104729 + 3);
  const bark = new Buf(), leaf = new Buf();
  const H = lerp(8, 13, r());
  const R0 = lerp(0.42, 0.62, r());
  const [swayTop, flexTip] = SWAY.cypress;
  const sway = (y) => swayTop * clamp(y / H, 0, 1.2) ** 2;
  // 밑동 줄기 (짧고 굵게, 조금 기움)
  const h0 = lerp(1.0, 2.4, r());
  const trunk = [], tr = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    trunk.push([H * 0.05 * t * t + (r() - 0.5) * 0.08, -1 + (h0 + 1) * t, (r() - 0.5) * 0.08]);
    tr.push(R0 * lerp(1.45, 1, Math.sqrt(t)));
  }
  tube(bark, trunk, tr, { sides: 14, windAt: (i) => [sway(trunk[i][1]), 0, 0, 0], ao: (i) => lerp(0.45, 0.75, i / 6) });
  const top = trunk[6];
  const tips = []; // 잎 층을 붙일 가지 자리들 (점, 흔들림)
  const branch = (start, d, L, rad, depth, phase, flex0) => {
    const n = depth === 0 ? 7 : 5;
    const pts = [start], rads = [];
    let dd = d;
    for (let i = 1; i <= n; i++) {
      // 위로 뻗다가 점점 옆으로 눕고(바람에 눌림), 비틀비틀
      dd = turnToward(dd, norm([0.8, 0.12, (dd[2] > 0 ? 0.6 : -0.6)]), lerp(0.03, 0.1, r()) * (depth + 1));
      dd = norm(add(dd, [(r() - 0.5) * 0.4, (r() - 0.6) * 0.3, (r() - 0.5) * 0.4]));
      pts.push(add(pts[i - 1], mul(dd, L / n)));
    }
    for (let i = 0; i <= n; i++) rads.push(Math.max(0.025, rad * (1 - 0.55 * (i / n))));
    const fl = (i) => flex0 + flexTip * 0.45 * (i / n) * (depth + 1) / 3;
    tube(bark, pts, rads, { sides: depth === 0 ? 10 : depth === 1 ? 7 : 5, windAt: (i) => [sway(pts[i][1]), fl(i), phase, 0], ao: () => 0.6, minor: depth === 2 });
    // 가지 바깥 절반 위에 잎 층 자리
    if (depth >= 1) for (let i = Math.ceil(n * 0.5); i <= n; i++) tips.push({ p: pts[i], w: [sway(pts[i][1]), fl(i), phase], end: i === n, depth });
    if (depth < 2) {
      const kids = depth === 0 ? 3 + Math.floor(r() * 2) : 3 + Math.floor(r() * 2);
      for (let k = 0; k < kids; k++) {
        const f = lerp(0.4, 1.0, (k + 0.5 + r() * 0.5) / kids);
        const i0 = Math.min(n - 1, Math.floor(f * n));
        let kd = norm(rot(norm(sub(pts[i0 + 1], pts[i0])), [0, 1, 0], (r() - 0.5) * 2.2));
        kd = norm([kd[0], clamp(kd[1] * 0.4 + lerp(-0.05, 0.25, r()), -0.1, 0.5), kd[2]]);
        branch(pts[i0], kd, L * lerp(0.5, 0.75, r()), rads[i0] * 0.65, depth + 1, depth === 0 ? r() : phase, fl(i0));
      }
    }
  };
  const limbs = 2 + Math.floor(r() * 3);
  for (let l = 0; l < limbs; l++) {
    const az = (l / limbs) * Math.PI * 2 + r() * 0.9;
    const d = norm(add(dirAE(az, lerp(42, 68, r()) * D2R), [0.3, 0, 0]));
    branch(top, d, H * lerp(0.5, 0.68, r()), R0 * lerp(0.55, 0.7, r()), 0, r(), 0);
  }
  // 잎 층: 가지 자리들 위에 납작한 덩어리 (윗면 평평, 바람 쪽으로 살짝 늘어짐). 너무 겹치면 건너뜀
  let maxR = 0, maxY = H;
  const plates = [];
  for (const t of tips) {
    const rx = (t.end ? lerp(2.0, 2.9, r()) : lerp(1.5, 2.2, r())) * (t.depth === 2 ? 1 : 0.85);
    const c = add(t.p, [0.2, lerp(0.15, 0.45, r()), 0]);
    if (plates.some((q) => len(sub(q.c, c)) < (q.rx + rx) * 0.3)) continue;
    plates.push({ c, rx, ry: rx * lerp(0.45, 0.6, r()), w: t.w });
  }
  for (const pl of plates) {
    const cnt = Math.max(1, Math.round((15 * pl.rx * pl.rx + 10) * DENS * clumpK()));
    for (let k = 0; k < cnt; k++) {
      const u = norm([r() * 2 - 1, (r() * 2 - 1) * 0.7 + 0.25, r() * 2 - 1]);
      const rho = 0.35 + 0.65 * Math.sqrt(r());
      const off = [u[0] * pl.rx * rho * 1.1, u[1] * pl.ry * rho, u[2] * pl.rx * rho];
      const pos = add(pl.c, off);
      const out = norm([(off[0] / pl.rx) * 0.6, off[1] / pl.ry + 0.5, (off[2] / pl.rx) * 0.6]);
      // 위를 보는 납작한 잎 뭉치 (사이프러스 층은 윗면이 평평), 아랫면은 아래를 봄
      const up = u[1] > -0.2 ? [0, 1, 0] : [0, -1, 0];
      const face = norm(add(up, [(r() - 0.5) * 1.2, 0, (r() - 0.5) * 1.2]));
      const g2 = norm(rot(norm(cross(face, perp(face))), face, r() * 6.28));
      const sz = lerp(0.85, 1.3, r()) / Math.sqrt(DENS);
      const ao = clamp(lerp(0.38, 1.0, rho) * (u[1] < -0.2 ? 0.6 : 1) * lerp(0.75, 1.05, clamp(pos[1] / H, 0, 1)), 0.22, 1);
      const tint = [lerp(0.9, 1.06, r()), lerp(0.92, 1.08, r()), lerp(0.9, 1.06, r())];
      card(leaf, add(pos, mul(g2, -sz * 0.5)), g2, face, sz, sz, norm(add(mul(out, 0.8), mul(face, 0.2))), rectOf('cypress', k), tint, pl.w, ao, 0.35);
      maxR = Math.max(maxR, Math.hypot(pos[0], pos[2]) + sz);
      maxY = Math.max(maxY, pos[1] + sz);
    }
  }
  return { bark: bark.arrays(), leaf: leaf.arrays(), leafTex: 'cards', radius: maxR, height: maxY };
}

// ---------- 야자수(코코넛): 바다 쪽으로 휜 가는 줄기(마디 무늬), 아치처럼 늘어진 깃 모양 잎 ----------
function palm(seed) {
  const r = rng(seed * 15485863 + 7);
  const bark = new Buf(), leaf = new Buf();
  const H = lerp(7, 12, r());
  const lean = lerp(8, 26, r()) * D2R;
  const R0 = lerp(0.18, 0.23, r());
  const [swayTop, flexTip] = SWAY.palm;
  const sway = (y) => swayTop * clamp(y / H, 0, 1.2) ** 2;
  const trunk = [], tr = [];
  let p = [0, -0.8, 0];
  const nT = Math.ceil((H + 0.8) / 0.4);
  for (let i = 0; i <= nT; i++) {
    const t = clamp(p[1] / H, 0, 1);
    trunk.push(p);
    tr.push(R0 * (1 + 1.1 * Math.exp(-(p[1] + 0.8) / 0.55)) * (1 - 0.2 * t));
    const th = lean * (1.3 - 1.05 * t ** 0.8); // 밑은 많이 기울고 위로 갈수록 곧게 (J 모양)
    p = add(p, mul([Math.sin(th), Math.cos(th), 0], (H + 0.8) / nT));
  }
  tube(bark, trunk, tr, { sides: 10, windAt: (i) => [sway(trunk[i][1]), 0, 0, 0], ao: (i) => lerp(0.6, 1, clamp((trunk[i][1] + 0.5) / 3, 0, 1)), uScale: 1 });
  const crown = trunk[trunk.length - 1];
  // 잎 밑동 덩어리 (crown shaft)
  const cs = [sub(crown, [0, 0.2, 0]), add(crown, [0, 0.25, 0]), add(crown, [0, 0.55, 0])];
  tube(bark, cs, [R0 * 1.05, R0 * 1.25, R0 * 0.6], { sides: 10, windAt: (i) => [sway(cs[i][1]), 0, 0, 0], ao: () => 0.7, tint: [0.85, 0.82, 0.68], pattern: 0 });
  // 코코넛 몇 개
  const nuts = Math.floor(r() * 7);
  for (let k = 0; k < nuts; k++) {
    const a = r() * 6.28, c = add(crown, [Math.cos(a) * R0 * 1.6, -0.1 - r() * 0.25, Math.sin(a) * R0 * 1.6]);
    const pts = [], rads = [];
    for (let i = 0; i <= 4; i++) { pts.push(add(c, [0, -0.13 + i * 0.065, 0])); rads.push(Math.max(0.01, 0.13 * Math.sin((i / 4) * Math.PI))); }
    tube(bark, pts, rads, { sides: 7, windAt: () => [sway(c[1]), 0.02, 0, 0], ao: () => 0.6, tint: [0.75, 0.68, 0.32], pattern: 0, minor: true });
  }
  const top = add(crown, [0, 0.45, 0]);
  let maxR = 0, maxY = H;
  // 잎(깃): 위쪽 새 잎은 서고, 아래쪽 묵은 잎은 처짐. 잎 띠 = 잎줄기 양쪽으로 V자로 접혀 늘어진 작은 잎들(텍스처)
  const nf = 24 + Math.floor(r() * 8);
  const fronds = [];
  for (let i = 0; i < nf; i++) fronds.push({ az: i * 2.39996 + r() * 0.3, el: lerp(70, -42, (i / (nf - 1)) ** 0.8) * D2R + (r() - 0.5) * 0.2, dead: false });
  const nd = 3 + Math.floor(r() * 4);
  for (let i = 0; i < nd; i++) fronds.push({ az: r() * 6.28, el: lerp(-72, -86, r()) * D2R, dead: true });
  for (const f of fronds) {
    const L = f.dead ? lerp(2.4, 3.4, r()) : lerp(4.2, 5.6, r()) * (f.el < -0.3 ? 0.92 : 1);
    const n = 11, phase = r();
    let d = dirAE(f.az, f.el);
    const pts = [add(top, mul(d, 0.15))];
    const droop = f.dead ? 0.03 : lerp(0.11, 0.19, r()) * (1.25 - Math.max(0, f.el) * 0.5);
    for (let i = 1; i <= n; i++) {
      d = turnToward(d, [0, -1, 0], droop * (0.5 + i / n));
      pts.push(add(pts[i - 1], mul(d, L / n)));
    }
    const rr = pts.map((_, i) => Math.max(0.008, 0.045 * (1 - i / n)));
    const fw = (i) => flexTip * (i / n) ** 1.6;
    const sw = (i) => sway(pts[i][1]);
    tube(bark, pts, rr, { sides: 4, windAt: (i) => [sw(i), fw(i), phase, 0], ao: () => 0.8, tint: f.dead ? [0.62, 0.52, 0.36] : [0.62, 0.66, 0.36], pattern: 0 });
    // 잎 띠 양쪽
    const Wmax = f.dead ? lerp(0.4, 0.55, r()) : lerp(0.75, 1.0, r());
    const fold = (f.dead ? lerp(55, 75, r()) : lerp(34, 52, r())) * D2R;
    const uo = f.dead ? 0.5 : 0; // 텍스처 오른쪽 절반 = 마른 잎
    for (const s of [-1, 1]) {
      const base = leaf.count;
      let arc = 0, emitted = 0;
      for (let i = 0; i <= n; i++) {
        if (i > 0) arc += len(sub(pts[i], pts[i - 1]));
        const t = i / n;
        const T = norm(i < n ? sub(pts[i + 1], pts[i]) : sub(pts[i], pts[i - 1]));
        let S = cross(T, [0, 1, 0]);
        S = len(S) < 0.05 ? norm(dirAE(f.az + Math.PI / 2, 0)) : norm(S);
        S = mul(S, s);
        const w = t < 0.1 ? 0 : Wmax * Math.sin(Math.PI * clamp((t - 0.1) / 0.92, 0, 1)) ** 0.55 * (0.85 + 0.15 * r());
        const S1 = norm(rot(S, T, s * fold * 0.55));
        const S2 = norm(rot(S, T, s * fold * 1.35));
        const p1 = add(pts[i], mul(S1, w * 0.5));
        const p2 = add(p1, mul(S2, w * 0.5));
        const up = norm(cross(S1, T));
        const nn = norm(add(mul(up, s > 0 ? 1 : -1), [0, 0.6, 0]));
        const ao = lerp(0.65, 1, t) * (f.dead ? 0.8 : 1);
        const wv = [sw(i), fw(i), phase];
        const tint = f.dead ? [1, 1, 1] : [lerp(0.92, 1.05, r()), lerp(0.95, 1.05, r()), 1];
        if (LOD && i % 2 === 1 && i !== n) continue; // 중간 거리: 마디 하나 건너 (난수 순서는 그대로)
        emitted++;
        // u: 잎줄기 0 → 잎 끝 0.5 (텍스처 한쪽 절반 안), v: 길이 (1m에 한 번 반복)
        leaf.vert(pts[i], nn, uo + 0.002, arc, tint, [wv[0], wv[1], wv[2], 0], [ao * 0.9, 1]);
        leaf.vert(p1, nn, uo + 0.25, arc, tint, [wv[0], wv[1], wv[2], 0.5], [ao, 1]);
        leaf.vert(p2, nn, uo + 0.498, arc, tint, [wv[0], wv[1], wv[2], 1], [ao, 1]);
        maxR = Math.max(maxR, Math.hypot(p2[0], p2[2]));
        maxY = Math.max(maxY, p2[1], pts[i][1]);
      }
      for (let i = 0; i < emitted - 1; i++) {
        for (let k = 0; k < 2; k++) {
          const a = base + i * 3 + k, b = a + 1, c = a + 3, dd = c + 1;
          leaf.idx.push(a, c, b, b, c, dd);
        }
      }
    }
  }
  maxR = Math.max(maxR, ...trunk.map((q) => Math.hypot(q[0], q[2]) + 0.3));
  return { bark: bark.arrays(), leaf: leaf.arrays(), leafTex: 'palm', radius: maxR, height: maxY + 0.2 };
}

// ---------- 덤불 (해안 관목): 낮은 둥근 덩어리, 짧은 줄기 몇 개 ----------
function bush(seed) {
  const r = rng(seed * 2654435 + 17);
  const bark = new Buf(), leaf = new Buf();
  const W = lerp(1.6, 3.4, r()), H = lerp(0.8, 1.8, r());
  const sway = (y) => 0.035 * clamp(y / H, 0, 1.2) ** 2;
  const ns = 3 + Math.floor(r() * 4);
  for (let k = 0; k < ns; k++) {
    const a = r() * 6.28;
    const d = norm([Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6]);
    const pts = [[0, -0.2, 0]];
    for (let i = 1; i <= 3; i++) pts.push(add(pts[i - 1], mul(norm(add(d, [(r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4])), H * 0.25)));
    tube(bark, pts, [0.05, 0.04, 0.03, 0.015], { sides: 4, windAt: (i) => [sway(pts[i][1]), 0.01 * i, r(), 0], ao: () => 0.5, tint: [0.32, 0.25, 0.18], pattern: 0 });
  }
  // 덩어리 자리 먼저 (모양 단계가 달라도 같은 덤불이 되게)
  const np = 3 + Math.floor(r() * 4);
  const pads = [];
  for (let p = 0; p < np; p++) {
    const a = r() * 6.28, rr = r() * W * 0.22;
    const rx = lerp(0.5, 0.75, r()) * W / 2, ry = Math.min(H * 0.55, rx * lerp(0.6, 0.85, r()));
    pads.push({ c: [Math.cos(a) * rr, Math.max(ry * 0.8, H - ry * 1.1), Math.sin(a) * rr], rx, ry });
  }
  let maxR = 0, maxY = H;
  for (const { c, rx, ry } of pads) {
    const cnt = Math.max(2, Math.round((22 * rx * rx + 8) * DENS * clumpK()));
    for (let k = 0; k < cnt; k++) {
      const u = norm([r() * 2 - 1, r() * 2 - 1 + 0.3, r() * 2 - 1]);
      const rho = 0.4 + 0.6 * Math.sqrt(r());
      const off = [u[0] * rx * rho, u[1] * ry * rho, u[2] * rx * rho];
      const pos = add(c, off);
      if (pos[1] < 0.05) continue;
      const out = norm([off[0] / rx, off[1] / ry + 0.3, off[2] / rx]);
      const face = norm(add(out, [(r() - 0.5) * 0.8, (r() - 0.5) * 0.8, (r() - 0.5) * 0.8]));
      const g2 = norm(rot(norm(cross(face, perp(face))), face, r() * 6.28));
      const sz = lerp(0.55, 0.85, r()) / Math.sqrt(DENS) ** (LOD ? 0.55 : 1); // 먼 모양이 더 커 보이지 않게
      const ao = clamp(lerp(0.4, 1.0, rho) * lerp(0.6, 1.0, clamp(pos[1] / H, 0, 1)), 0.25, 1);
      const t = lerp(0.85, 1.05, r());
      card(leaf, add(pos, mul(g2, -sz * 0.5)), g2, face, sz, sz, norm(add(mul(out, 0.8), mul(face, 0.2))), rectOf('cypress', k), [t * 1.02, t * 0.96, t * 0.72], [sway(pos[1]), 0.02, r()], ao, 0.4);
      maxR = Math.max(maxR, Math.hypot(pos[0], pos[2]) + sz);
      maxY = Math.max(maxY, pos[1] + sz);
    }
  }
  return { bark: bark.arrays(), leaf: leaf.arrays(), leafTex: 'cards', radius: maxR, height: maxY };
}

// ---------- 바위: 울퉁불퉁한 구를 납작하게, 아랫부분은 땅에 묻힘 (크기 1 기준) ----------
function hash3(x, y, z) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash3(ix + i, iy + j, iz + k);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
function rock(seed) {
  const r = rng(seed * 92821 + 3);
  // 정이십면체 → 3번 나눔
  const t = (1 + Math.sqrt(5)) / 2;
  let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let it = 0; it < (LOD ? 2 : 3); it++) {
    const mid = new Map(), NF = [];
    const m = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (!mid.has(k)) { V.push(norm(mul(add(V[a], V[b]), 0.5))); mid.set(k, V.length - 1); } return mid.get(k); };
    for (const [a, b, c] of F) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); NF.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    F = NF;
  }
  const o = [r() * 50, r() * 50, r() * 50];
  const flat = lerp(0.45, 0.8, r()), sx = lerp(0.8, 1.25, r());
  // 깎인 면: 무작위 평면 몇 개로 잘라 모서리가 생기게
  const cuts = [];
  for (let k = 0; k < 6; k++) cuts.push([norm([r() * 2 - 1, r() * 1.6 - 0.3, r() * 2 - 1]), lerp(0.62, 0.86, r())]);
  const P = V.map((d) => {
    const n1 = vnoise3(d[0] * 1.4 + o[0], d[1] * 1.4 + o[1], d[2] * 1.4 + o[2]);
    const n2 = vnoise3(d[0] * 3.5 + o[1], d[1] * 3.5 + o[2], d[2] * 3.5 + o[0]);
    // 깎인 면 느낌: 큰 굴곡 + 잔굴곡, 위는 조금 평평
    let k = 0.78 + 0.35 * n1 + 0.1 * n2;
    let p = mul(d, k);
    for (const [n, dd] of cuts) { const e = dot(p, n) - dd; if (e > 0) p = sub(p, mul(n, e * 0.92)); }
    p = [p[0] * sx, p[1] * flat, p[2]];
    if (p[1] < -0.15) p[1] = -0.15 + (p[1] + 0.15) * 0.35;
    return p;
  });
  // 법선 (면 법선 평균)
  const N = P.map(() => [0, 0, 0]);
  for (const [a, b, c] of F) {
    const n = cross(sub(P[b], P[a]), sub(P[c], P[a]));
    for (const i of [a, b, c]) N[i] = add(N[i], n);
  }
  const buf = new Buf();
  P.forEach((p, i) => {
    const n = norm(N[i]);
    const ao = clamp(0.55 + 0.45 * (p[1] + 0.15) / (0.95 * flat), 0.45, 1);
    buf.vert(p, n, (Math.atan2(p[2], p[0]) / (2 * Math.PI)) * 6 + 3, p[1] * 3, [1, 1, 1], [0, 0, 0, 0], [ao, 1]);
  });
  for (const [a, b, c] of F) buf.idx.push(a, c, b);
  return { bark: buf.arrays(), leaf: null, radius: 1.3, height: flat };
}

// 덤불·바위 (나무와 따로): kind 'bush' | 'rock', lod 1 = 먼 쪽 간단한 모양 (덤불은 잎 덩어리 카드, 바위는 면 수 1/4)
export function makeProp(kind, index, { leafDensity = 1, lod = 0, lodDensity = 0.3 } = {}) {
  DENS = leafDensity * (lod ? lodDensity : 1);
  LOD = lod;
  const t = (kind === 'bush' ? bush : rock)(index + 1);
  DENS = 1;
  LOD = 0;
  return t;
}

const GEN = { pine, cypress, palm };
// species: 'pine' | 'cypress' | 'palm', index: 0~ (같은 번호면 같은 모양)
// leafDensity: 잎 카드 수 배율 (1 = 기본, 폰은 0.55 정도)
// lod: 0 = 가까이 (기본), 1 = 중간 거리 (잎 카드 적고 크게, 잔가지 없음, 면 수 절반) — 같은 번호면 같은 나무 뼈대
export function makeTree(species, index, { leafDensity = 1, lod = 0, lodDensity = 0.22 } = {}) {
  DENS = leafDensity * (lod ? lodDensity : 1);
  LOD = lod;
  const t = GEN[species](index + 1);
  DENS = 1;
  LOD = 0;
  t.species = species;
  t.index = index;
  return t;
}
