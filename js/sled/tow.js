// (v0.149) 루돌프 썰매를 끄는 헐렁한 줄 — 사용자 요청 **"줄 헐렁하게 해서 루돌프가 폰체고 시점이 가게 해주고 뒤에 썰매랑 레이서는 딸려오는 줄에 묶인 느낌으로 해서 조작 난이도 어렵게 그리고 줄 물리법칙좀 해주고"**
// 조종하는 몸(Car)은 이제 루돌프뿐이고, 썰매(+레이서)는 따로 움직이는 몸(질량·회전 관성)으로 루돌프 뒤 고리에 줄로 매여 있음. 순수 JS (게임·시험이 같이 씀).
//   줄: 고리 사이가 len(= rest + slack)보다 짧으면 늘어져 힘이 없고, 길어지면 스프링(k)+감쇠(c)로 당김 (밀지는 못함, 최대 max N).
//       당기는 힘은 루돌프에게도 반대로 걸림 → 썰매가 코너 바깥으로 쏠리면 루돌프 엉덩이가 끌려가고, 늘어졌다 팽팽해지면 '툭' 하고 당겨짐.
//   썰매 날: 앞뒤로는 잘 미끄러지고(muA, 길 밖 muOff), 옆으로는 버팀(muL — 앞날·뒷날 두 점, 옆 속도 slip m/s에서 다 버팀). 넘으면 옆으로 쓸려 나감.
//   부딪힘: 루돌프 몸(캡슐)과 썰매(캡슐)가 겹치면 밀어냄 (멈출 때 썰매가 뒤에서 들이받음), 가드레일, 다른 차(캡슐).
//   공중(하늘 날기·점프대·맵 밖 점프)에선 땅 마찰 없이 줄에만 매달려 따라옴.
// 온라인: 남의 썰매는 받은 루돌프 움직임으로 이 기기가 같은 셈을 해서 그림만 (힘은 안 돌려줌) — 보내는 값은 그대로.
// 값은 전부 임시값 (README '임의로 정한 것')
export const TOW = {
  deer: 1.1, // 루돌프 가운데 → 줄 고리 (뒤로 m)
  hook: 1.2, // 썰매 가운데 → 앞 고리 (m)
  rest: 1.0, // 모델(모양)에서 두 고리 사이 — 그림의 기본 자리
  slack: 1.6, // 그보다 더 늘어진 줄 → 줄 길이 len = 2.6m
  k: 16000, c: 900, max: 22000, side: 320, // 줄 스프링 N/m · 감쇠 N·s/m · 최대 장력 N · 팽팽할 때 줄 옆으로 흔들림을 줄이는 감쇠 N·s/m (마구·고삐 마찰)
  m: 340, I: 290, // 썰매+레이서 kg · 회전 관성 kg·m²
  muA: 0.06, muOff: 0.15, muBrk: 0.6, // 날 방향 마찰 (눈·얼음·도로 / 길 밖 풀·모래 / 브레이크를 밟으면 레이서가 썰매 브레이크도 — 안 그러면 멈출 때마다 썰매가 루돌프를 들이받음)
  muL: 1.05, slip: 1.0, run: 0.9, rear: 0.62, spin: 500, // 옆 마찰 μ · 다 버티는 옆 속도 m/s · 앞날·뒷날 점 (가운데에서 m) · 뒷날이 받는 무게 몫 (레이서가 뒤에 앉음 → 꼬리날개처럼 줄 쪽으로 바로 섬) · 날이 도는 걸 막는 힘 N·m·s
  drift: 0.25, // (v0.249 사용자 "드리프트 방향 확 꺾이는 거 잘 안되는 탈것들 좀 더 잘되게") 드리프트하는 동안 줄이 루돌프를 잡아당기는 정도 (썰매는 그대로 끌려옴) — 예전엔 꺾는 쪽 반대로 끌려가 덜 꺾이고 한 번에 시속 13km씩 느려졌음
  air: 0.1, // 공기 저항 N/(m/s)² (썰매·레이서 몫 — 최고 속력 251 → 약 236km/h)
  half: 0.6, // 썰매 반폭 (가드레일)
  deerR: 0.45, deerL: 0.7, sledR: 0.6, sledL: 1.0, // 부딪힘 캡슐: 반지름 · 가운데 선 반길이 (루돌프 / 썰매)
  e: 0.15, railE: 0.25, // 튕김
  lift: 7, // 공중에서 높이를 따라가는 빠르기
  top: [[-0.15, 1.4, 0.36], [0.45, 0.6, 0.42]], // 머리 위 것에 닿는 공 [앞, 높이, 반지름]: 레이서 윗몸 · 썰매 몸 (m)
};
TOW.len = TOW.rest + TOW.slack;
const G = 9.81;
const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

// 썰매를 루돌프 바로 뒤, 줄이 조금 늘어진 자리에 놓음
export function towPlace(c) {
  const T = TOW, ch = Math.cos(c.heading), sh = Math.sin(c.heading), back = T.deer + T.len * 0.9 + T.hook;
  const vx = (c.u || 0) * ch - (c.v || 0) * sh, vy = (c.u || 0) * sh + (c.v || 0) * ch;
  return { x: c.x - ch * back, y: c.y - sh * back, z: c.z || 0, vz: 0, vx, vy, h: c.heading, w: 0, hx: c.x - ch * T.deer, hy: c.y - sh * T.deer, hint: c.hint ?? -1, q: {}, ten: 0, air: false };
}

// 몸 c 위 (세상 좌표) 한 점의 속도 (맵 밖에서 구를 땐 몸 속도)
function deerVel(c, s, px, py, out) {
  if (c.out) { if (c.tumble) { out[0] = c.tumble.v[0]; out[1] = c.tumble.v[1]; } else { out[0] = s.hvx; out[1] = s.hvy; } return out; }
  const ch = Math.cos(c.heading), sh = Math.sin(c.heading), r = c.r || 0;
  out[0] = c.u * ch - c.v * sh - r * (py - c.y); out[1] = c.u * sh + c.v * ch + r * (px - c.x); return out;
}
// 루돌프에게 힘·충격 (세상 좌표 J = 힘×dt, 점 px,py)
function pushDeer(c, Jx, Jy, px, py) {
  const m = c.p.mass, I = c.p.yawInertia, tq = (px - c.x) * Jy - (py - c.y) * Jx;
  if (c.out) { if (c.tumble) { c.tumble.v[0] += Jx / m; c.tumble.v[1] += Jy / m; c.tumble.w[2] += tq / I; } return; }
  const ch = Math.cos(c.heading), sh = Math.sin(c.heading);
  c.u += (Jx * ch + Jy * sh) / m; c.v += (-Jx * sh + Jy * ch) / m; c.r += tq / I;
}
// 썰매에 충격 (점 px,py)
function pushSled(s, Jx, Jy, px, py) { const T = TOW; s.vx += Jx / T.m; s.vy += Jy / T.m; s.w += ((px - s.x) * Jy - (py - s.y) * Jx) / T.I; }
// 선분 a0-a1, b0-b1 가장 가까운 두 점 → out [ax, ay, bx, by]
function segSeg(a0x, a0y, a1x, a1y, b0x, b0y, b1x, b1y, out) {
  const dx = a1x - a0x, dy = a1y - a0y, ex = b1x - b0x, ey = b1y - b0y, rx = a0x - b0x, ry = a0y - b0y;
  const A = dx * dx + dy * dy, E = ex * ex + ey * ey, f = ex * rx + ey * ry, cc = dx * rx + dy * ry, b = dx * ex + dy * ey, den = A * E - b * b;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - cc * E) / den)) : 0, t = E > 1e-9 ? (b * s + f) / E : 0;
  if (t < 0) { t = 0; s = A > 1e-9 ? Math.min(1, Math.max(0, -cc / A)) : 0; } else if (t > 1) { t = 1; s = A > 1e-9 ? Math.min(1, Math.max(0, (b - cc) / A)) : 0; }
  out[0] = a0x + dx * s; out[1] = a0y + dy * s; out[2] = b0x + ex * t; out[3] = b0y + ey * t; return out;
}
const P4 = [0, 0, 0, 0], V2 = [0, 0], HIT = { nx: 0, ny: 0, nz: 0, pen: 0 };

// 캡슐 둘이 겹치면 밀어냄: 썰매 s ↔ 몸 c (반지름 R, 반길이 L, 무게 M; react = 그 몸에도 힘을 돌려줌). 부딪힌 세기(m/s) 돌려줌
function capsuleHit(s, c, R, L, M, react) {
  const T = TOW, ch = Math.cos(c.heading), sh = Math.sin(c.heading), fh = Math.cos(s.h), sf = Math.sin(s.h);
  segSeg(c.x + ch * L, c.y + sh * L, c.x - ch * L, c.y - sh * L, s.x + fh * T.sledL, s.y + sf * T.sledL, s.x - fh * T.sledL, s.y - sf * T.sledL, P4);
  let nx = P4[2] - P4[0], ny = P4[3] - P4[1]; const d = Math.hypot(nx, ny), lim = R + T.sledR;
  if (d >= lim) return 0;
  if (d > 1e-6) { nx /= d; ny /= d; } else { nx = -ch; ny = -sh; } // (몸 → 썰매)
  const pen = lim - d, ws = react ? M / (M + T.m) : 1; // 가벼운 썰매가 더 밀림
  s.x += nx * pen * ws; s.y += ny * pen * ws;
  if (react && !c.out) { c.x -= nx * pen * (1 - ws); c.y -= ny * pen * (1 - ws); }
  const qx = P4[2], qy = P4[3], vb = deerVel(c, s, qx, qy, V2), vsx = s.vx - s.w * (qy - s.y), vsy = s.vy + s.w * (qx - s.x);
  const vn = (vsx - vb[0]) * nx + (vsy - vb[1]) * ny;
  if (vn >= 0) return 0;
  const j = (-(1 + T.e) * vn) / (1 / T.m + (react ? 1 / M : 0));
  pushSled(s, nx * j, ny * j, qx, qy);
  if (react) pushDeer(c, -nx * j, -ny * j, qx, qy);
  return -vn;
}

// 물리 스텝마다 (Car.step 끝 · 온라인 남의 차는 proxyStep 끝). react: 줄·부딪힘 힘을 루돌프에게도 (내 기기가 모는 썰매만)
export function towStep(c, dt, track, react = true) {
  const T = TOW, ch = Math.cos(c.heading), sh = Math.sin(c.heading), hx = c.x - ch * T.deer, hy = c.y - sh * T.deer;
  let s = c.tow;
  if (!s || c.gone || Math.hypot(hx - s.hx, hy - s.hy) > 6 || Math.hypot(s.x - hx, s.y - hy) > T.len + T.hook + 9) s = c.tow = towPlace(c); // 처음·복귀(순간 이동)
  if (!(dt > 0)) { s.hx = hx; s.hy = hy; return s; }
  s.hvx = (hx - s.hx) / dt; s.hvy = (hy - s.hy) / dt; s.hx = hx; s.hy = hy;
  react = react && !c.remote && !c.ride;

  // --- 땅 · 공중 ---
  let ground = s.z, off = false, gap = false, rail = Infinity;
  if (track && track.closest) {
    const q = track.closest(s.x, s.y, s.hint, s.z, s.q); s.hint = q.i;
    const wall = track.wallAt ? track.wallAt(q.i) : track.wallHalf, up = !!track.city && q.z > Math.max(s.z, (c.z || 0) - 0.5) + 1.2, lid = !!track.tunnel && s.z > track.roof - 0.6 && q.s > track.tunnel[0] && q.s < track.tunnel[1]; // (v0.236 도시) up: 길이 머리 위 고가, lid: 터널 뚜껑 위 — 예전엔 고가 밑을 달리면 썰매만 고가 위로 올라붙어 줄이 하늘로 섰음
    const inside = Math.abs(q.d) < wall + 1 && !((up || lid) && track.groundAt);
    gap = !!track.gap && inside && track.inGap(q.s);
    ground = inside || !track.groundAt ? q.z : lid ? Math.max(track.groundAt(s.x, s.y), track.roof + 0.3) : track.groundAt(s.x, s.y);
    off = !inside || track.surface(q.d, q.i) === 1;
    if (track.rails && !c.out && !(c.skyT > 0) && Math.abs(c.trackD || 0) < wall) rail = wall - T.half; // (루돌프가 코스 안일 때만 — 뚫고 나가면 썰매도 따라 나감)
    s.q = q;
  } else if (track && track.groundAt) { ground = track.groundAt(s.x, s.y); off = true; } // (길 없는 땅만 있는 시험장 — 맵 밖처럼)
  const deerAir = c.sky > 0.02 || c.skyT > 0 || !!c.air || (c.out && c.tumble && c.tumble.air);
  const air = deerAir || gap;
  if (air) { const want = deerAir ? c.z - 0.3 * (c.sky || 0) : Math.max(ground, c.z); const nz = s.z + (want - s.z) * (1 - Math.exp(-dt * T.lift)); s.vz = (nz - s.z) / dt; s.z = nz; }
  else if (s.z > ground + 0.02) { s.vz -= G * dt; s.z = Math.max(ground, s.z + s.vz * dt); if (s.z === ground) s.vz = 0; }
  else { s.z = Math.min(ground, s.z + 0.05); s.vz = 0; } // (땅이 벽처럼 솟은 데서는 초속 12m로 이어서 올라감)
  const onGround = !air && s.z <= ground + 0.12;
  s.air = !onGround;

  // --- 줄 ---
  const fh = Math.cos(s.h), sf = Math.sin(s.h), ax = s.x + fh * T.hook, ay = s.y + sf * T.hook;
  let dx = ax - hx, dy = ay - hy; const dz = (s.z - (c.z || 0)) * 0.5, dist = Math.hypot(dx, dy, dz);
  s.ten = 0; s.dk = c.sl ? T.drift : Math.min(1, (s.dk ?? 1) + dt / 0.35); // (드리프트를 놓으면 0.35초에 걸쳐 원래대로)
  if (dist > T.len) {
    dx /= dist; dy /= dist; // 고리 → 썰매 (가로만)
    const vax = s.vx - s.w * (ay - s.y), vay = s.vy + s.w * (ax - s.x), rel = (vax - s.hvx) * dx + (vay - s.hvy) * dy;
    const ten = Math.min(T.max, Math.max(0, T.k * (dist - T.len) + T.c * rel)); s.ten = ten;
    pushSled(s, -dx * ten * dt, -dy * ten * dt, ax, ay); const pull = (s.wt || 0) > 0 ? 0.2 : s.dk; // (썰매가 건물 모서리에 걸린 동안은 루돌프를 덜 잡아당김 · v0.249 드리프트하는 동안도)
    if (react) pushDeer(c, dx * ten * dt * pull, dy * ten * dt * pull, hx, hy);
    const px = -dy, py = dx, vp = (vax - s.hvx) * px + (vay - s.hvy) * py, fp = Math.max(-1500, Math.min(1500, -T.side * vp)); // 옆 흔들림 감쇠
    pushSled(s, px * fp * dt, py * fp * dt, ax, ay);
    if (react) pushDeer(c, -px * fp * dt * pull, -py * fp * dt * pull, hx, hy);
  }

  // --- 떠 있는 동안 루돌프를 앞지르지 않게 (v0.237 공중에선 마찰이 없어서, 루돌프가 벽에 닿아 느려지면 썰매가 앞으로 가 버렸음) ---
  if (air) { const rel = (s.x - c.x) * ch + (s.y - c.y) * sh; if (rel > -2.6) { const v = deerVel(c, s, c.x, c.y, V2), d = (s.vx - v[0]) * ch + (s.vy - v[1]) * sh + 4; if (d > 0) { const k = d * (1 - Math.exp(-Math.min(18, 6 * (rel + 2.6)) * dt)); s.vx -= ch * k; s.vy -= sh * k; } } }

  // --- 날 · 공기 ---
  const lx = -sf, ly = fh; // 썰매 왼쪽
  if (onGround) {
    const N = T.m * G, va = s.vx * fh + s.vy * sf, mu = Math.max(off ? T.muOff : T.muA, T.muBrk * Math.min(1, Math.max(0, ((c.inBrk || 0) - 0.15) / 0.6))), Fa = -Math.sign(va) * Math.min(mu * N, (Math.abs(va) * T.m) / dt);
    s.vx += (Fa * fh * dt) / T.m; s.vy += (Fa * sf * dt) / T.m;
    for (const k of [T.run, -T.run]) {
      const px = s.x + fh * k, py = s.y + sf * k, vl = (s.vx - s.w * (py - s.y)) * lx + (s.vy + s.w * (px - s.x)) * ly;
      const F = -Math.max(-1, Math.min(1, vl / T.slip)) * T.muL * N * (k > 0 ? 1 - T.rear : T.rear);
      pushSled(s, lx * F * dt, ly * F * dt, px, py);
    }
  }
  const sp = Math.hypot(s.vx, s.vy), fd = Math.min(T.air * sp * dt / T.m, 0.5); s.vx -= s.vx * fd; s.vy -= s.vy * fd;
  if (onGround) s.w -= (T.spin * s.w * dt) / T.I; else s.w *= Math.exp(-dt * 2.5);

  // --- 루돌프 몸에 부딪힘 ---
  s.bump = capsuleHit(s, c, T.deerR, T.deerL, c.p.mass, react);

  // --- 움직임 ---
  s.x += s.vx * dt; s.y += s.vy * dt; s.h = wrap(s.h + s.w * dt);

  // --- 도시: 건물 벽·터널 벽 (v0.236 예전엔 루돌프가 벽에 박으면 썰매만 벽을 뚫고 10m 나갔다가 뒤로 옮겨졌음) ---
  if (s.wt > 0) s.wt -= dt; if (s.ovT > 0) s.ovT -= dt;
  if (track && (track.city || track.block) && track.obstacles) for (let n = 0; n < 2; n++) { const O = n ? (s.air ? track.air : null) : track.obstacles; if (O) for (const o of O.near(s.x, s.y, T.half + 0.15, s.ob || (s.ob = []))) {
    if (o.r < 0.3 || o.z > s.z + 1.2 || o.z + o.h < s.z + 0.3) continue; const dx = s.x - o.x, dy = s.y - o.y, l = Math.hypot(dx, dy) || 1, nx = dx / l, ny = dy / l, vn = s.vx * nx + s.vy * ny, mv = Math.min(o.r + T.half + 0.15 - l, 0.04 + Math.max(0, -vn) * dt);
    s.x += nx * mv; s.y += ny * mv; s.wt = 0.15; if (vn < 0) { s.vx -= 1.1 * vn * nx; s.vy -= 1.1 * vn * ny; s.w *= 0.98; } } }
  // --- 머리 위 것 (v0.242 js/over.js): 신호판·들보·천장에 썰매나 레이서가 걸림 ---
  if (track && track.over && s.air && s.q && s.q.tx !== undefined) { const O = track.over; s.q.px = s.x - s.vx * dt; s.q.py = s.y - s.vy * dt; const L = O.near(s.q, s.x, s.y, 1.6); if (L) for (const o of L) if (!o.soft) for (const [f, u, r] of T.top) {
    if (!O.touch(o, s.q, s.x + Math.cos(s.h) * f, s.y + Math.sin(s.h) * f, s.z + u, r, HIT)) continue; const { nx, ny, nz } = HIT, flat = nx * nx + ny * ny, vn = s.vx * nx + s.vy * ny + s.vz * nz;
    if (!o.kg || nz < -0.6) { const p = Math.min(0.2, HIT.pen) * 0.6; s.x += nx * p; s.y += ny * p; s.z += nz * p; } if (vn >= 0) continue; /* (밑에서 받치는 것은 매달린 신호판도 안 들림) */ const dv = -vn / (1 + (o.kg ? (T.m * flat) / o.kg : 0)), j = dv * (1 + T.e); s.vx += nx * j; s.vy += ny * j; s.vz += nz * j; s.w += (f * (Math.cos(s.h) * ny - Math.sin(s.h) * nx) * j * T.m) / T.I * 0.4; s.wt = 0.15;
    if (dv > 3 && !(s.ovT > 0)) { s.ovT = 0.35; c.overs = (c.overs || 0) + 1; c.overAt = { o, dv: dv * 0.6, x: s.x, y: s.y, z: s.z + u }; } if (o.kg && flat > 0.2) { O.shove(o, T.m, dv, nx, ny); break; } } }
  // --- 줄은 이보다 더 안 늘어남 ---
  { const ex = s.x - hx, ey = s.y - hy, l = Math.hypot(ex, ey), most = T.len + T.hook + 1.8; if (l > most) { const nx = ex / l, ny = ey / l, vn = (s.vx - s.hvx) * nx + (s.vy - s.hvy) * ny, mv = Math.min(l - most, 0.06 + Math.max(0, vn) * dt); s.x -= nx * mv; s.y -= ny * mv; if (vn > 0) { s.vx -= nx * vn; s.vy -= ny * vn; } } }

  // --- 가드레일 ---
  if (rail < Infinity && onGround && s.q) {
    const q = track.closest(s.x, s.y, s.hint, s.z, s.q), ad = Math.abs(q.d);
    if (ad > rail && ad < rail + 4) {
      const sg = Math.sign(q.d), nx = q.nx * sg, ny = q.ny * sg; // 바깥쪽
      const vn = s.vx * nx + s.vy * ny, mv = Math.min(ad - rail, 0.05 + Math.max(0, vn) * dt); s.x -= nx * mv; s.y -= ny * mv; // (날다가 내려앉으며 난간 위에 걸치면 조금씩 안으로)
      if (vn > 0) { s.vx -= (1 + T.railE) * vn * nx; s.vy -= (1 + T.railE) * vn * ny; const tx = q.tx, ty = q.ty, vt = s.vx * tx + s.vy * ty, cut = Math.min(Math.abs(vt), 0.3 * vn) * Math.sign(vt); s.vx -= cut * tx; s.vy -= cut * ty; s.w *= 0.7; s.railHit = vn; }
    }
  }
  return s;
}

// 썰매 s(내 기기가 모는 c의)와 다른 탈것 o가 겹치면 밀어냄 (o가 남의 기기 차면 썰매만). 부딪힌 세기(m/s)
export function towHit(c, o) {
  const s = c.tow;
  if (!s || o === c || s.air || o.gone || o.out || o.riding || o.passT > 0 || c.passT > 0 || (o.sky || 0) > 0.15 || Math.abs((o.z || 0) - s.z) > 2.5) return 0;
  const L = Math.max(0, o.p.halfLength - o.p.halfWidth), R = o.p.halfWidth, M = o.p.mass * (o.big ? 10 : 1);
  if (Math.hypot(o.x - s.x, o.y - s.y) > L + R + TOW.sledL + TOW.sledR + 0.5) return 0;
  const hit = capsuleHit(s, o, R, L, M, !o.remote);
  if (hit > 0.5 && !o.remote) o.touched = true;
  return hit;
}

// 보이는 값: 썰매 가운데 (루돌프 기준 앞 dx·왼쪽 dy·위 dz m, 방향 dh rad) — 리플레이에도 적힘
export function towView(c, v) {
  const s = c.tow;
  if (!s) { v.tdx = -(TOW.deer + TOW.rest + TOW.hook); v.tdy = v.tdz = v.tdh = 0; v.tten = 0; return v; }
  const ch = Math.cos(c.heading), sh = Math.sin(c.heading), x = s.x - c.x, y = s.y - c.y;
  v.tdx = x * ch + y * sh; v.tdy = -x * sh + y * ch; v.tdz = s.z - (c.z || 0); v.tdh = wrap(s.h - c.heading); v.tten = s.ten / TOW.max;
  return v;
}
