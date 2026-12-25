// RC카 필살기 '배터리 과충전' (사용자가 고른 것: "리튬 배터리를 한계 넘게 밀어 넣어서 시속 400km로 폭주해요. 스치는 차마다 감전돼 튕기고, 마지막에 배터리가 터지면서 둘레 차들이 한꺼번에 나가떨어져요."):
//   누르면 charge초 동안 배터리에 전기를 밀어 넣고(뚜껑이 들리고 전기가 지직거림) → 튀어 나가 길을 따라 폭주 (굽이는 grip만큼 버티며 돎, 핸들은 옆자리만) → 스치는 차마다 전기가 튀어 옆으로 튕김
//   → 달리는 동안 한 번 더 누르면 (안 누르면 run초에 저절로) 배터리가 빵빵하게 부풀어 fuse초 뒤 차 안에서 터짐: 둘레 차들이 한꺼번에 나가떨어지고, kill m 안의 차와 쓴 RC카는 같이 리타이어
//   (v0.244 사용자 "그리고 배터리 과충전은 쓴 RC카 리타이어 돼고 터지는 시점 정하기 가능하게( 한번 더 누르면)" — 예전엔 배터리만 튀어나가 터지고 RC카는 빠져나왔음. 스스로 터진 건 리타이어 감점에 안 들어감: js/score.js)
// 순수 JS (물리 js/car.js · 시험 · 그림이 같이 씀). 값은 임시값
import { along, where, throwable, syncClock, easeIn } from './classic.js';
import { safeV, fling, bend, EJECT } from './bike.js';

export const VOLT = {
  dur: 12.7, charge: 0.85, run: 10.85, fuse: 0.22, // 켜져 있는 초 · 전기를 밀어 넣는 초 · 안 눌러도 저절로 터지기 시작하는 때 · 누른 뒤 터지기까지 초 (그동안 24m쯤 더 달림)
  top: 111.2, grip: 22, floor: 25, acc: [115, 64], stop: 56, // 가장 빠르게 m/s (시속 400km) · 굽이에서 버티는 옆 힘 m/s² · 아무리 굽어도 이만큼은 m/s · 치고 나가는 힘과 굽이 앞에서 줄이는 힘 m/s² · 완주한 뒤 줄이는 힘
  side: 17, edge: 1.1, // 핸들로 옆으로 가는 m/s · 벽에서 이만큼 안쪽까지
  zap: { s: 5, d: 5.0, again: 1.6, hp: 7, k: 0.16 }, // 전기가 튀는 거리 [앞뒤, 옆] m · 같은 차에 다시 튀기까지 초 · 내구도 % · 튕기는 세기 0~1
  r: 17, kill: 6, hp: [10, 42], late: 6, size: 0.45, wreck: 27, // 폭발이 닿는 반지름 m · 이 안에 있던 차는 같이 리타이어 m · 그 밖의 내구도 % [끝, 가운데] · AI: 이만큼 달린 뒤에는 한 대만 휘말려도 터뜨림 초 · 폭발 그림의 크기 (오토바이 폭탄이 1) · 부서진 제 차가 앞으로 날아가는 빠르기 m/s
  again: 0.25, after: 1.0, ai: [8, 170], // 달린 지 이만큼 지나면 한 번 더 눌러 터뜨릴 수 있음 (초) · 끝난 뒤에도 안 부딪히는 초 · AI: 이 거리에 앞차가 있으면 씀 m
};
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); }, wrap = (a) => a - Math.round(a / TAU) * TAU;
const P = {}, Q = {}, gapTo = (L, a, b) => { const d = a - b; return d - Math.round(d / L) * L; };
const live = (e, c, X) => e !== c && throwable(e) && !(X && X.ok && !X.ok(e));
export const voltNo = (c) => (c.out || c.air || c.sky > 0.05 ? 'off' : '');
export function voltAi(c, cars, track) { const L = track.length; for (const e of cars) { if (e === c || e.gone || e.dmg.dead) continue; const d = gapTo(L, e.trackS, c.trackS); if (d > VOLT.ai[0] && d < VOLT.ai[1]) return 1; } return 0; }
export const voltPast = (c) => !!c.volt && c.volt.ph >= 1; // (제 폭발로 부서진 뒤에도 그림과 카메라가 끝까지 이어지게)
export const voltTime = (c, lag = 0) => (c.volt ? Math.max(0.001, c.volt.t - lag) : 0);
// 켠 뒤 t초의 세기 0~1: 밀어 넣는 동안 차오르고, 달리는 동안 가득, 터지면 꺼짐
export const voltK = (t) => (t <= 0 ? 0 : t < VOLT.charge ? 0.85 * sm(t / VOLT.charge) ** 1.4 : t < VOLT.run + VOLT.fuse ? 1 : Math.max(0, 1 - (t - VOLT.run - VOLT.fuse) / 0.2));
// 터지기 직전 부푸는 정도 0~1 (0 = 아직, 1 = 터지는 순간)
export const voltFuse = (t) => clamp((t - VOLT.run) / VOLT.fuse, 0, 1);

// 이 길 s에서 낼 수 있는 빠르기: 앞 굽이까지 줄일 수 있는 만큼
function limit(track, s) {
  const i = Math.round(s / track.seg), m = Math.max(1, Math.round(8 / track.seg)); let v = VOLT.top;
  for (let x = 0; x < 130; x += 7) { const q = Math.abs(bend(track, i + Math.round(x / track.seg), m)); if (q > 1e-4) v = Math.min(v, Math.sqrt(VOLT.grip / q + 2 * VOLT.acc[1] * 0.8 * Math.max(0, x - 6))); } return Math.max(VOLT.floor, v);
}
// 이 길 s에서 u로 튀어 나가 T초 동안 가는 거리 m (v0.243 미리 보기: 상대를 터질 자리에 두려고)
export function voltFar(track, s, u, T) { let x = 0; for (let t = 0; t < T; t += 0.02) { const w = limit(track, (s + x) % track.length); u = w > u ? Math.min(w, u + VOLT.acc[0] * (1 - 0.62 * (u / VOLT.top) ** 2) * 0.02) : Math.max(w, u - VOLT.acc[1] * 1.25 * 0.02); x += u * 0.02; } return x; }
export function voltStart(c, cars, track) {
  c.volt = { t: 0, ph: 0, n: c.ult ? c.ult.n : 0, s: 0, d: 0, dv: 0, hit: new Map(), done: false }; c.vcoast = null; c.ultF = 1.35; c.volts = (c.volts || 0) + 1; if (c.boost) c.boost.on = c.boost.was = false; if (!c.remote) c.bigT = 0;
}
// 완주·탈락한 뒤: 안 터뜨리고 배터리를 끊음 — 필살기는 바로 끝나고, 길을 따라 몰 수 있는 빠르기까지 줄인 뒤 손을 놓음 (예전엔 시속 400km인 채로 손을 놓았음)
export function voltStop(c) { const S = c.volt; if (!S || S.ph < 1) return false; if (S.ph === 3) return true; if (!c.remote) { c.vcoast = S; S.off = 0; } c.volt = null; c.ultF = 1; const U = c.ult; if (U) { U.t = 0; U.k = null; } return true; }
export function voltEnd(c) { const S = c.volt; if (S && (S.ph === 1 || S.ph === 2) && !c.remote && c._vtT) { free(c); } c.volt = null; }
const free = (c) => { where(c, c._vtT, c.hint); c.roll = 0; c._vtT = null; c.passT = Math.max(c.passT || 0, VOLT.after); };
// 지금 터뜨리면 폭발이 닿을 차 수 (터지기까지 서로 움직이는 만큼을 셈에 넣음). r: 이 거리 안
export function voltCatch(c, cars, track, X, r = VOLT.r * 0.82) { let n = 0; const L = track && track.length, T = VOLT.fuse; if (!L) return 0; for (const e of cars) { if (!live(e, c, X) || e.gone) continue; const d = gapTo(L, e.trackS, c.trackS) + (e.vAlong || e.u) * T - c.u * T; if (Math.hypot(d, (e.trackD || 0) - (c.trackD || 0)) < r) n++; } return n; }
// 게이지에 보일 것: 0 = 아직 못 누름 · 1 = 한 번 더 누르면 터뜨림 · 2 = 지금 누르면 맞는 차가 있음
export const voltMore = (c, cars, track, X) => { const S = c.volt; return !S || S.ph !== 1 || S.t < VOLT.charge + VOLT.again ? 0 : voltCatch(c, cars, track, X) ? 2 : 1; };
// 달리는 동안 한 번 더 누름: 그 자리에서 터뜨림
export function voltAgain(c) { const S = c.volt; if (!S || S.ph !== 1 || c.remote || S.t < VOLT.charge + VOLT.again) return false; S.t = VOLT.run; if (c.ult) c.ult.t = VOLT.dur - VOLT.run; return true; }
export const voltRuns = (c) => !!((c.volt && (c.volt.ph === 1 || c.volt.ph === 2)) || c.vcoast); // 길에 붙어 달리는 중 (물리를 여기서 함)

// 폭주하는 한 걸음 (js/car.js _step 맨 앞): 길에 붙어 달림. 완주한 뒤(vcoast)에는 줄이기만 하고, 다 줄면 보통 달리기로
export function voltRun(c, inp, track, dt) {
  const S = c.volt || c.vcoast, V = VOLT; c._grow(dt); c.passT = Math.max(c.passT || 0, 0.2); c.dmg.god = true; c.v = c.r = 0; c.delta = 0; c.accLong = c.accLat = 0; c.hit = 0; c.railHit = null; c.skid = c.brkSkid = 0; c.surface = 0; c.slam = 0; c.touched = false; c.inBrk = 0; c.roll = 0; c.flung = null;
  if (!track || !track.length) return; c._vtT = track; const off = !c.volt, want = off ? Math.max(24, Math.min(c.u, safeV(c, track, S.s) * 0.95)) : limit(track, S.s); c.inGas = off ? 0 : 1;
  const a = want > c.u ? V.acc[0] * (1 - 0.62 * (c.u / V.top) ** 2) : -(off ? V.stop : V.acc[1] * 1.25), u0 = c.u; c.u = want > c.u ? Math.min(want, c.u + a * dt) : Math.max(want, c.u + a * dt); c.accLong = clamp((c.u - u0) / dt, -30, 30); S.s += c.u * dt;
  const to = c.autoReturn ? clamp((S.aim ?? S.d) - S.d, -1, 1) * 11 : -clamp(+inp.steer || 0, -1, 1) * V.side; S.dv += (to - S.dv) * (1 - Math.exp(-dt * 8)); const q = along(track, S.s, P), lim = easeIn(S, track.wallHalf + (track.wide ? track.wide[q.i] : 0) - V.edge, dt); S.d = clamp(S.d + S.dv * dt, -lim, lim); if (Math.abs(S.d) >= lim && S.dv * S.d > 0) S.dv = 0;
  // 굽이에서는 꽁무니가 바깥으로 밀림
  const k = bend(track, q.i, Math.max(1, Math.round(6 / track.seg))), sl = clamp(k * c.u * 0.32, -0.36, 0.36); S.sl += (sl - S.sl) * (1 - Math.exp(-dt * 6)); c.hb = false; c.accLat = clamp(k * c.u * c.u, -30, 30);
  const e = 1 - sm((S.t - V.charge) / 0.35), z = hop(track, S.s, q.z); c.x = q.x - q.ty * S.d; c.y = q.y + q.tx * S.d; c.heading = q.h + S.dh * e + Math.atan2(S.dv, Math.max(20, c.u)) * 0.8 + S.sl; const p1 = along(track, S.s + 1.5, Q); c.pitch = z > q.z + 0.05 ? 0 : Math.atan((p1.z - q.z) / 1.5); c.z = z + S.z * e; where(c, track, q.i);
  if (off && ((S.off += dt) > 2 || c.u < want + 1) && !(track.gap && z > q.z + 0.05)) { c.vcoast = null; free(c); }
}
// 끊긴 길: 이쪽 끝에서 저쪽 끝으로 붕 떠서 건넘
function hop(track, s, z) { if (!track.gap) return z; const L = track.length, g = track.gap, w = g[1] - g[0] + 4, x = gapTo(L, s, g[0] - 2); if (x <= 0 || x >= w) return z; const a = along(track, g[0] - 2, Q).z, b = along(track, g[1] + 2, Q).z, k = x / w; return Math.max(z, a + (b - a) * k + 4 * 2.1 * k * (1 - k)); }

// 켜져 있는 동안 물리 스텝마다 (모두 움직인 뒤): 시계 · 튀어 나감 · 감전 · 배터리
export function voltStep(c, cars, track, dt, X) {
  let S = c.volt; const U = c.ult, V = VOLT; if (!S || (U && S.n !== U.n)) { voltStart(c, cars, track); S = c.volt; if (U) S.t = Math.max(0, V.dur - U.t); if (S.t > V.run + V.fuse) { S.ph = 3; S.done = true; } } // (온라인 남의 것을 늦게 봤음: 이미 터진 걸로)
  S.t += dt; if (c.remote && U) syncClock(S, V.dur - U.t); c.passT = Math.max(c.passT || 0, 0.12); if (!c.remote) c.ultF = S.ph === 0 ? 1.35 : 1; if (!track || !track.length) return; const L = track.length;
  if (S.ph === 0 && S.t >= V.charge) {
    if (!c.remote && (c.out || c.held || c.thrown)) { c.volt = null; U.t = 0; U.k = null; U.g = 1; c.ultF = 1; return; } // (그새 길 밖으로 나감: 게이지를 돌려줌)
    const q = along(track, c.trackS, Q); S.ph = 1; S.s = c.trackS; S.d = c.trackD || 0; S.dv = 0; S.dh = wrap(c.heading - q.h); S.z = c.remote ? 0 : c.z - q.z; S.sl = 0; if (!c.remote) c.u = Math.max(c.u, 30);
  }
  if (S.ph === 1) {
    // AI: 앞차 옆을 스치게 비켜 감 · 폭발에 둘 넘게 휘말리거나, 앞에 더 없거나 오래 달렸으면 하나라도 휘말릴 때 터뜨림
    if (!c.remote && c.autoReturn && (S.tick = (S.tick || 0) - dt) <= 0) { S.tick = 0.12; let b = null, bd = 150; for (const e of cars) { if (!live(e, c, X)) continue; const d = gapTo(L, e.trackS, c.trackS); if (d > 3 && d < bd) { bd = d; b = e; } } const n = voltCatch(c, cars, track, X), k = voltCatch(c, cars, track, X, V.kill); if (b && bd < 70) { const w = track.wallHalf - V.edge, d = b.trackD || 0; S.aim = clamp(d + (d > 0 ? -2.6 : 2.6), -w, w); } else S.aim = 0; if (k >= 2 || (n >= 3 && k) || (k && S.t > V.charge + V.late)) voltAgain(c); }
    for (const e of cars) {
      if (!live(e, c, X) || S.t - (S.hit.get(e) ?? -9) < V.zap.again) continue; const d = gapTo(L, e.trackS, c.trackS), dd = (e.trackD || 0) - (c.trackD || 0); if (Math.abs(d) > V.zap.s + e.p.halfLength || Math.abs(dd) > V.zap.d || Math.abs(e.z - c.z) > 3) continue;
      S.hit.set(e, S.t); e.zaps = (e.zaps || 0) + 1; e.zapT = 1.2; c.shocks = (c.shocks || 0) + 1; if (c.meta && e.stats) e.stats.contact(c.meta.id, X ? X.t : 0); if (!e.remote) { e.touched = true; fling(e, track, c, { k: V.zap.k, sd: Math.abs(dd) > 0.3 ? Math.sign(dd) : (e.trackD || 0) > 0 ? -1 : 1, fw: 1, side: true, hp: V.zap.hp }); }
    }
    if (S.t >= V.run) { S.ph = 2; c.fuses = (c.fuses || 0) + 1; }
  }
  if (S.ph === 2 && !S.done && S.t >= V.run + V.fuse) { S.done = true; S.ph = 3; voltBoom(c, cars, track, { s: c.trackS, d: c.trackD || 0 }, X); if (!c.remote) doom(c, track, S); }
}
// 배터리가 차 안에서 터짐: 쓴 RC카도 부서진 채 앞으로 날아감 (다른 리타이어처럼 5초 뒤 새 차 — js/main.js respawnTick)
function doom(c, track, S) {
  where(c, track, c.hint); c.roll = 0; c._vtT = null; c.u = VOLT.wreck / EJECT.slow; c.v = c.r = 0; c.dmg.god = false; c.dmg.self = true; c.dmg.blast(); c.dmg.notes.length = 0; fling(c, track, c, { k: 0.72, sd: S.dv ? Math.sign(S.dv) : (c.trackD || 0) > 0 ? -1 : 1, fw: 0, side: false, hp: 0.01 }); c.thrown.by = null; c.ultF = 1;
}
// 폭발: 가까이 있던 차는 같이 리타이어, 그 둘레 차들은 하늘로 · 보고 있던 사람은 모두 잠깐 느려짐 (오토바이 폭발과 같은 셈 — js/ult/bike.js hushAll)
export function voltBoom(c, cars, track, at, X) {
  const V = VOLT, L = track.length; c.vbooms = (c.vbooms || 0) + 1; c.boomS = at.s; c.boomD = at.d;
  for (const e of cars) if (!e.gone && (e === c || !(e.dmg && e.dmg.dead)) && Math.abs(gapTo(L, e.trackS, at.s)) < EJECT.see && !(X && X.ok && !X.ok(e))) { e.hushT = 0; e.hushes = (e.hushes || 0) + 1; }
  for (const e of cars) {
    if (e === c || e.remote || e.gone || !e.dmg || e.dmg.dead) continue; const ds = gapTo(L, e.trackS, at.s), dd = (e.trackD || 0) - at.d, D = Math.hypot(ds, dd); if (D > V.r || !live(e, c, X)) { if (D < V.r && (e.robotOn || e.big) && !(X && X.ok && !X.ok(e))) { e.v += Math.sign(dd || 1) * 3; e.hit = Math.max(e.hit || 0, 6); } continue; }
    const k = 1 - clamp((D - 4) / (V.r - 4), 0, 1), kill = D < V.kill + e.p.halfLength * 0.4; if (c.meta && e.stats) e.stats.contact(c.meta.id, X ? X.t : 0); e.touched = true; e.volted = (e.volted || 0) + 1; if (kill) { e.dmg.god = false; e.dmg.blast(); }
    fling(e, track, c, { k: 0.12 + 0.75 * k, sd: Math.abs(dd) > 0.3 ? Math.sign(dd) : (e.trackD || 0) > 0 ? -1 : 1, fw: ds >= 0 ? 1 : -1, side: Math.abs(dd) > Math.abs(ds) * 0.6, hp: V.hp[0] + (V.hp[1] - V.hp[0]) * k });
  }
}
