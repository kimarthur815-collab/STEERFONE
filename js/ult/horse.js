// 말 필살기 '말 떼' (사용자가 고른 것 "예전 것 중 추천은 … 말만 쓰고" — 말 떼가 앞차를 쓸고 감):
//   누르면 뒤쪽 먼지 속에서 주인 없는 말 n마리가 몰려나와 양옆으로 앞질러 가며 길을 메우고, 앞에 있는 차를 들이받아 옆으로 밀쳐냄.
//   받힌 차는 옆으로 밀리며 조금 돌고, 잠깐 힘이 빠지고, 내구도가 닳음 (뒤이어 오는 말에 밟히면 조금씩 더). 가벼운 탈것은 날아가고, 다리로 달리는 것은 넘어짐.
//   나는 떼에 섞여 달리는 동안 조금 더 빠름. 로봇·거대한 RC카는 안 밀리고, 뛰거나 날면 안 닿음
// 순수 JS (물리·시험·그림이 같이 씀). 떼는 길(코스 s·가운데에서 d)을 따라 달려서 모든 기기에서 같은 자리에 있음. 그림은 js/ult/herd.js. 값은 임시값
export const HERD = {
  dur: 6.6, back: 23, rel: 24, min: 26, // 달리는 초 · 맨 앞 말이 나오는 자리 (내 뒤로 m) · 켤 때 내 빠르기보다 빠른 m/s · 내가 느려도 적어도 이 빠르기로 달리던 셈 m/s
  force: 1.45, // 섞여 달리는 동안 미는 힘 배율
  reach: [1.35, 0.42], up: 1.5, // 말 몸 반 길이·반폭 m · 이보다 높이 떠 있으면 안 닿음 m
  shove: 6.5, spin: 0.9, keep: 0.72, slow: 1.3, hp: 11, // 처음 받힘: 옆으로 m/s · 도는 rad/s · 남는 빠르기 · 힘이 빠지는 초 · 내구도 %
  step: 0.16, more: [1.6, 0.965, 1.2], wait: 2.2, // 뒤이어 밟힘: 이만큼 초마다 [내구도 %, 남는 빠르기, 옆으로 m/s] · 이만큼 안 받혔으면 다시 '처음 받힘'
  fade: [0.3, 0.8], // 먼지 속에서 나타나고 사라지는 초
  ai: [6, 110], // AI: 앞 이 거리 안에 차가 있으면 씀 m
};
// 떼의 짜임: [앞뒤 m, 옆 m, 크기, 털 빛 번호 (js/ult/herd.js COAT), 때]
export const PACK = [
  [0, 0.5, 1.09, 0, 0.0], [-3.1, -2.6, 1.0, 1, 0.31], [-3.8, 3.1, 1.02, 3, 0.62], [-6.4, -5.2, 0.97, 2, 0.83], [-7.0, 0.1, 1.04, 4, 0.12], [-6.1, 5.4, 0.98, 1, 0.47],
  [-10.1, -2.9, 1.01, 5, 0.7], [-10.8, 2.5, 1.0, 0, 0.25], [-11.6, 5.6, 0.95, 2, 0.95], [-13.4, -5.5, 1.0, 1, 0.55], [-14.0, -0.4, 0.98, 2, 0.05],
  [-16.9, 2.9, 1.02, 1, 0.38], [-17.3, -2.7, 0.97, 4, 0.77], [-18.1, 5.3, 0.99, 0, 0.18], [-20.8, -4.8, 0.96, 3, 0.9], [-21.3, 0.6, 1.0, 1, 0.42],
];
const TAU = 2 * Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); }, wrap = (a) => a - Math.round(a / TAU) * TAU;

export function herdStart(c, cars, track) { c.ultF = HERD.force; c.herd = { t: 0, s: c.trackS || 0, v: Math.max(HERD.min, c.u) + HERD.rel, n: (c.ult && c.ult.n) || 0, own: c, dm: c.trackD || 0, hit: new Map() }; c.herds = (c.herds || 0) + 1; }
// i번째 말의 자리 → out { s 코스 거리, d 가운데에서 옆으로 (+ 왼쪽), k 보이는 정도 0~1 }. od: 주인이 있는 옆 자리 (비켜 감)
export function herdAt(H, i, track, out) {
  const p = PACK[i], t = H.t, W = (track.wallHalf || 8) - 1.25, a = i * 2.4; // (갓길까지 — 벽에 붙어도 못 피하게)
  const s = H.s - HERD.back + p[0] + H.v * t + 0.9 * Math.sin(t * 0.9 + a) - 0.9 * Math.sin(a); let d = p[1] * (W / 5.9) + 0.4 * Math.sin(t * 1.25 + a * 1.7);
  const o = H.own; if (o && track.length) { // 내 옆을 지날 땐 옆으로 비켜 감 (벽 쪽 자리가 없으면 반대쪽으로)
    let ds = s - o.trackS; ds -= Math.round(ds / track.length) * track.length; const w = Math.exp(-((ds / 5.5) ** 2)), e = d - o.trackD, need = 1.75;
    if (w > 0.01) { const sg = e === 0 ? (i % 2 ? 1 : -1) : Math.sign(e), no = Math.abs(o.trackD + sg * need) > W, m = no ? clamp((need + 0.9 - Math.abs(e)) / 0.9, 0, 1) : Math.abs(e) < need ? 1 : 0; d += (o.trackD + (no ? -sg : sg) * need - d) * w * m; }
  }
  out.s = s; out.d = clamp(d, -W, W); out.k = Math.min(sm(t / HERD.fade[0]), sm(((H.end ?? HERD.dur) - t) / HERD.fade[1])); out.size = p[2]; return out;
}
const Q = {};
export function herdStep(c, cars, track, dt, o) {
  const U = c.ult; if (!c.herd || (U && c.herd.n !== U.n)) { herdStart(c, cars, track); if (U) c.herd.t = Math.max(0, HERD.dur - U.t); } // (온라인 남의 말: 켜졌다는 소식을 받은 때부터 이 기기에서)
  if (!c.remote) c.ultF = HERD.force; const H = c.herd; H.t += dt; if (!track || !track.length) return;
  const L = track.length, lead = H.s - HERD.back + H.v * H.t; // (떼 한가운데에서 먼 차는 안 봄)
  if (H.t < HERD.fade[0] || H.t > (H.end ?? HERD.dur) - 0.35) return;
  for (const e of cars) {
    if (e === c || e.remote || !e.dmg || e.gone || e.out || e.held || e.thrown || e.riding || e.dmg.dead || e.sky > 0.15 || e.safeT > 0 || e.glitch || e.down || e.th || e.bomb || e.rush || e.raid || e.volt || (o.ok && !o.ok(e))) continue; // (제 필살기로 안 다치는 동안은 안 받힘)
    let q = lead - e.trackS; q -= Math.round(q / L) * L; if (q < -6 || q > 30) continue; const I = H.hit.get(e) || { at: -9, big: -9 };
    if (H.t - I.at < HERD.step) continue;
    for (let i = 0; i < PACK.length; i++) {
      herdAt(H, i, track, Q); let ds = Q.s - e.trackS; ds -= Math.round(ds / L) * L; if (Math.abs(ds) > HERD.reach[0] + e.p.halfLength || Math.abs(Q.d - e.trackD) > HERD.reach[1] + e.p.halfWidth || (track.z && e.z - track.z[e.hint < 0 ? 0 : e.hint] > HERD.up)) continue;
      trample(e, c, H, I, Q.d, o); H.hit.set(e, I); break;
    }
  }
}
// 말에 받힘
function trample(e, c, H, I, d, o) {
  const big = H.t - I.big > HERD.wait, solid = e.robotOn || e.big, side = Math.abs(e.trackD - d) > 0.25 ? Math.sign(e.trackD - d) : Math.sign(e.trackD) || 1; I.at = H.t; if (c.meta && e.stats) e.stats.contact(c.meta.id, o.t); e.touched = true;
  if (solid) return;
  I.n = (I.n || 0) + 1; if (big) { I.big = H.t; e.tramples = (e.tramples || 0) + 1; }
  const v = big ? HERD.shove : HERD.more[2]; e.v += side * v; e.kickT = (e.kickT || 0) + side * (big ? 4 : 1.6) * (I.n % 2 ? 1 : -0.7); e.kickL = (e.kickL || 0) + (big ? 3 : 1.2);
  e.dmg.roll(((big ? HERD.hp : HERD.more[0]) * e.dmg.tough) / clamp(e.dmg.tough, 0.7, 1.3), -1.9, 0.6 * -side, 0); e.hit = Math.max(e.hit || 0, big ? 9 : 4);
  if (!big) { e.u *= HERD.more[1]; return; }
  e.u *= HERD.keep; e.r += side * HERD.spin; e.bashT = Math.max(e.bashT || 0, HERD.slow);
  if (e.kind === 'rc' || e.kind === 'runner') { const h = e.heading; e.flung = { v: 8, nx: -Math.sin(h) * side, ny: Math.cos(h) * side, s: side }; } else if (e.legs || e.kind === 'bike') e.slam = 99;
}
// 끝: 다 달렸으면 바로, 주인이 먼저 끝났으면(완주·부서짐) 먼지 속으로 사라질 때까지 마저 달림 (예전엔 그 자리에서 한꺼번에 사라졌음)
export function herdEnd(c) { const H = c.herd; if (!H) return; const end = H.end ?? HERD.dur; if (H.t > end - 0.05) { c.herd = null; return; } H.end = Math.min(end, H.t + HERD.fade[1]); H.free = true; }
export function herdAll(cars, dt) { for (const c of cars) { const H = c.herd; if (H && H.free && (c.gone || (H.t += dt * (c.slowK ?? 1)) >= H.end)) c.herd = null; } }
export function herdAi(c, cars, track) { const L = track.length, A = HERD.ai; for (const e of cars) { if (e === c || e.gone || e.dmg.dead) continue; let d = e.trackS - c.trackS; d -= Math.round(d / L) * L; if (d > A[0] && d < A[1]) return 1; } return 0; }
