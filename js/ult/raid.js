// 8비트 필살기 '슈팅 모드' (사용자 결정 "위에서 보는 비행기 슈팅"):
//   누르면 차가 네모로 흩어져 전투기로 다시 쌓이며 떠오르고, 화면이 위로 올라가 옛날 오락실 슈팅처럼 내려다봄 (js/ult/ship.js · js/scene.js)
//   길을 따라 저절로 날아가며 핸들은 옆자리만 옮김. 앞으로 두 줄 총알이 저절로 나가고, 때마다 유도탄이 앞차를 쫓아가 터짐. 끝나면 내려와 차로 다시 쌓임
//   총알은 조금씩 깎고 늦추고, 유도탄은 튕겨 올림 (오토바이 폭발과 같은 길). 나는 동안은 안 부딪히고 안 다침. 길 밖이나 점프대에서 떠 있을 땐 못 씀
// 순수 JS (물리 js/car.js · 시험 · 그림이 같이 씀). 총알과 유도탄이 어디로 가는지도 여기서 정하고 그림이 같은 셈을 씀. 값은 임시값
import { along, where, throwable, syncClock, easeIn } from './classic.js';
import { safeV, fling } from './bike.js';

export const RAID = {
  dur: 7.6, up: 0.9, down: 0.95, // 켜져 있는 초 · 흩어졌다 전투기로 쌓이며 떠오르는 초 · 내려오며 차로 다시 쌓이는 초
  high: 2.9, // 나는 높이 m (출발선 신호 문과 터널 천장 밑으로)
  fast: 1.14, keep: [34, 66], // 이 길을 잘 모는 차보다 몇 배 빠르게 · 나는 빠르기 [적어도, 많아야] m/s
  side: 14, edge: 1.6, // 핸들로 옆으로 가는 m/s · 벽에서 이만큼 안쪽까지
  gun: { hz: 13, v: 100, life: 0.72, off: 0.60, w: 0.75, hp: 0.62, slow: 0.988 }, // 두 줄 총알: 1초에 몇 번 · 내 빠르기에 더해 m/s · 나는 초 · 두 줄 사이의 반 m · 차 옆으로 이만큼 비껴도 맞음 m · 내구도 % · 남는 빠르기
  mis: { at: [1.3, 2.35, 3.4, 4.45, 5.5], n: 2, reach: [6, 120], v: 95, t: [0.55, 1.15], hp: 5.5, k: 0.06, once: 1.6 }, // 유도탄: 쏘는 때 · 한 번에 몇 발 · 노리는 거리 m · 다가가는 빠르기 m/s · 날아가는 초 [짧아도, 길어도] · 내구도 % · 튕기는 세기 0~1 · 한 차에 다시 쏘기까지 초
  after: 1.2, ai: [10, 90], // 내려온 뒤에도 안 부딪히는 초 · AI: 이 거리에 앞차가 있으면 씀 m
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); }, TAU = Math.PI * 2, wrap = (a) => a - Math.round(a / TAU) * TAU;
const P = {}, gapTo = (L, a, b) => { const d = a - b; return d - Math.round(d / L) * L; };
export const raidOn = (c) => !!c.raid;
export const raidNo = (c) => (c.out || c.air ? 'off' : '');
export function raidAi(c, cars, track) { const L = track.length; let n = 0; for (const e of cars) { if (e === c || e.gone || e.dmg.dead) continue; const d = gapTo(L, e.trackS, c.trackS); if (d > RAID.ai[0] && d < RAID.ai[1]) n++; } return n ? 1 : 0; }
// 켠 뒤 t초의 모습: 떠 있는 높이 · 전투기로 바뀐 정도 0~1 · 쏘는 중인가
export const raidHigh = (t) => RAID.high * sm((t - 0.30) / (RAID.up - 0.15)) * sm((RAID.dur - 0.22 - t) / (RAID.down - 0.10));
export const raidShip = (t) => (t < RAID.up ? clamp(t / RAID.up, 0, 1) : clamp((RAID.dur - t) / RAID.down, 0, 1));
// 지금 내려오기 시작하면 끊긴 길(해안 점프대)에 닿나
function overGap(c, track) { if (!track.gap) return false; const w = track.gap[1] - track.gap[0], a = gapTo(track.length, track.gap[0], c.trackS), x = c.u * RAID.down; return a > -w - 6 && x > a - 40 && x < a + w + 24; }
export const raidFire = (t) => t > RAID.up + 0.08 && t < RAID.dur - RAID.down - 0.05;
export const raidTime = (c, lag = 0) => (c.raid ? Math.max(0.001, c.raid.t - lag) : 0);
// 한 번에 나가는 총알의 번호: 켠 뒤 t초까지 몇 번 쐈나
export const raidShots = (t) => Math.max(0, Math.floor((Math.min(t, RAID.dur - RAID.down - 0.05) - RAID.up - 0.08) * RAID.gun.hz) + (t > RAID.up + 0.08 ? 1 : 0));
export const shotTime = (n) => RAID.up + 0.08 + n / RAID.gun.hz; // n번째 총알이 나간 때

export function raidStart(c, cars, track) {
  c.raid = { t: 0, ph: 1, n: c.ult ? c.ult.n : 0, s: c.trackS, d: c.trackD || 0, dv: 0, z: 0, h: 0, dh: 0, u0: c.u, sent: 0, B: [], M: [], m: 0, hit: new Map(), aim: null };
  if (track && track.length) { const q = along(track, c.trackS, P); c.raid.z = c.z - q.z; c.raid.dh = wrap(c.heading - q.h); } if (c.boost) c.boost.on = c.boost.was = false; c.glT = c.glV = 0; c.glReq = false; c.flung = null; c.raids = (c.raids || 0) + 1; // (글리치로 흩어져 있던 중이면 거기서 끝 — 예전엔 나는 동안 내내 흩어진 채로 남았음)
}
// 완주·탈락한 뒤: 그만 쏘고, 떠 있던 높이에서 이어서 내려앉음 (다 내려앉을 때까지 true)
export function raidStop(c, cars, track) {
  const S = c.raid, R = RAID; if (!S || S.ph !== 1) return false; if (S.stop) return true; if (track && track.length && overGap(c, track)) return true; // (끊긴 길은 건넌 다음에)
  const h = S.h; let t = R.dur - R.down; while (t < R.dur && raidHigh(t) > h) t += 0.01; S.stop = true; S.t = Math.max(S.t, t); S.sent = raidShots(S.t); S.m = R.mis.at.length; if (c.ult) c.ult.t = Math.max(1e-6, R.dur - S.t); return true;
}
export function raidEnd(c) { if (c.raid && c.raid.ph === 1 && !c.remote && c._rdT) land(c, c._rdT); c.raid = null; }

// 나는 동안의 한 걸음 (js/car.js _step 맨 앞): 길을 따라 날고, 핸들은 옆자리만
export function raidFly(c, inp, track, dt) {
  const S = c.raid, R = RAID; c.passT = Math.max(c.passT || 0, 0.2); c.dmg.god = true; c.v = c.r = 0; c.delta = 0; c.accLong = c.accLat = 0; c.hit = 0; c.railHit = null; c.skid = c.brkSkid = 0; c.hb = false; c.surface = 0; c.slam = 0; c.touched = false; c.inGas = 1; c.inBrk = 0; c.pitch = 0;
  if (!track || !track.length) return; c._rdT = track; const left = R.dur - S.t, v0 = safeV(c, track, S.s), want = left < 1.1 ? Math.min(c.u, v0) : clamp(v0 * R.fast, ...R.keep); c.u += (want - c.u) * (1 - Math.exp(-dt * (want < c.u ? 2.6 : 1.7))); S.s += c.u * dt;
  const bot = c.autoReturn, to = bot ? clamp(((S.aim ? S.aim.trackD : 0) || 0) - S.d, -1, 1) * 9 : -clamp(+inp.steer || 0, -1, 1) * R.side; S.dv += (to - S.dv) * (1 - Math.exp(-dt * 7)); const q = along(track, S.s, P), lim = easeIn(S, track.wallHalf + (track.wide ? track.wide[q.i] : 0) - R.edge, dt);
  S.d = clamp(S.d + S.dv * dt, -lim, lim); if (Math.abs(S.d) >= lim && S.dv * S.d > 0) S.dv = 0;
  const e = 1 - sm(S.t / 0.7); c.x = q.x - q.ty * S.d; c.y = q.y + q.tx * S.d; S.h += clamp(raidHigh(S.t) - S.h, -9 * dt, 9 * dt); c.z = q.z + S.z * e + S.h; c.heading = q.h + S.dh * e + Math.atan2(S.dv, Math.max(12, c.u)) * 0.45; c.roll = 0; where(c, track, q.i);
}
function land(c, track) { const q = where(c, track, c.hint); c.z = q.z; c._rdT = null; if (c.raid) c.raid.ph = 2; c.passT = Math.max(c.passT || 0, RAID.after); c.roll = c.pitch = 0; c.gear = Math.max(1, c.gear || 1); }

// 켜져 있는 동안 물리 스텝마다 (모두 움직인 뒤): 시계 · 총알 · 유도탄
export function raidStep(c, cars, track, dt, X) {
  let S = c.raid; const U = c.ult; if (!S || (U && S.n !== U.n)) { raidStart(c, cars, track); S = c.raid; if (U) S.t = Math.max(0, RAID.dur - U.t); S.sent = raidShots(S.t); while (S.m < RAID.mis.at.length && RAID.mis.at[S.m] <= S.t) S.m++; }
  if (!c.remote && S.ph === 1 && track && track.length && S.t + dt >= RAID.dur - RAID.down && S.t < RAID.dur - RAID.down && overGap(c, track)) { if (U) U.t += dt; } else S.t += dt; // (끊긴 길 위에서는 건너편까지 그대로 낢)
  if (c.remote && U) syncClock(S, RAID.dur - U.t); c.passT = Math.max(c.passT || 0, 0.12); if (!c.remote) c.ultF = 1; if (!track || !track.length) return; const L = track.length, G = RAID.gun, Mi = RAID.mis, live = (e) => e !== c && throwable(e) && !e.raid && !(X && X.ok && !X.ok(e));
  if (!S.tick || (S.tick -= dt) <= 0) { S.tick = 0.1; let best = null, bd = 90; for (const e of cars) { if (!live(e)) continue; const d = gapTo(L, e.trackS, c.trackS); if (d > 4 && d < bd) { bd = d; best = e; } } S.aim = best; }
  // 총알: 두 줄
  while (S.sent < raidShots(S.t)) { S.sent++; for (const o of [-1, 1]) S.B.push({ s: c.trackS + 1.6, d: (c.trackD || 0) + o * G.off, v: c.u + G.v, t: 0 }); c.shots = (c.shots || 0) + 1; }
  if (S.B.length) { for (const b of S.B) { b.t += dt; const s0 = b.s; b.s += b.v * dt; for (const e of cars) { if (!live(e)) continue; const h = e.p.halfLength, a = gapTo(L, e.trackS - h, s0), z = gapTo(L, e.trackS + h, s0); if (z < 0 || a > b.v * dt || Math.abs((e.trackD || 0) - b.d) > e.p.halfWidth + G.w) continue; b.t = 9; if (!e.remote) bullet(e, c, X); e.pings = (e.pings || 0) + 1; break; } } S.B = S.B.filter((b) => b.t < G.life); }
  // 유도탄
  if (S.m < Mi.at.length && S.t >= Mi.at[S.m]) { S.m++; for (const e of missileAt(c, cars, track, S.t, live)) { const d = gapTo(L, e.trackS, c.trackS); S.M.push({ o: e, t: 0, T: clamp(d / Mi.v, ...Mi.t) }); S.hit.set(e, S.t); } c.missiles = (c.missiles || 0) + 1; }
  if (S.M.length) { for (const m of S.M) { m.t += dt; if (m.t >= m.T) { const e = m.o; m.t = 99; if (e.remote || !live(e)) continue; const dd = (e.trackD || 0) - (c.trackD || 0), sd = Math.abs(dd) > 0.4 ? Math.sign(dd) : S.m % 2 ? 1 : -1; if (c.meta && e.stats) e.stats.contact(c.meta.id, X ? X.t : 0); e.touched = true; e.booms8 = (e.booms8 || 0) + 1; fling(e, track, c, { k: Mi.k, sd, fw: 1, side: false, hp: Mi.hp }); } } S.M = S.M.filter((m) => m.t < 90); }
}
// 이번 유도탄이 노리는 차들: 앞 reach m 안에서 가까운 차부터, 조금 전에 맞힌 차는 빼고
export function missileAt(c, cars, track, t, live) {
  const L = track.length, Mi = RAID.mis, H = c.raid.hit, A = []; for (const e of cars) { if (!live(e) || t - (H.get(e) ?? -9) < Mi.once) continue; const d = gapTo(L, e.trackS, c.trackS); if (d > Mi.reach[0] && d < Mi.reach[1]) A.push([d, e]); } return A.sort((a, b) => a[0] - b[0]).slice(0, Mi.n).map((a) => a[1]);
}
function bullet(e, c, X) { const G = RAID.gun; if (c.meta && e.stats) e.stats.contact(c.meta.id, X ? X.t : 0); e.touched = true; e.dmg.burn(G.hp * e.dmg.tough / clamp(e.dmg.tough, 0.7, 1.3)); if (e.u > 8) e.u *= G.slow; }
// 총알·유도탄의 자리 (그림): 총알은 나간 때와 자리에서 곧게, 유도탄은 옆으로 부풀었다가 노린 차로 휘어 들어감 — k 0~1, sd 부푸는 쪽 → { s 앞으로 간 몫, side 옆 m, up 높이 m }
export function missilePath(k, sd, out) { const e = k ** 1.55; out.s = e; out.side = sd * 4.2 * Math.sin(Math.PI * Math.min(1, k * 1.08)) * (1 - 0.35 * k); out.up = 2.6 * Math.sin(Math.PI * k ** 0.8); return out; }
