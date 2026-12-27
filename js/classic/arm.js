// 클래식 발동 능력 '로봇 팔' (v0.245 사용자 "클래식 궁을 변신으로 하고 발동능력을 다르게 바꾸자" → 고른 것 1번 "차인 채로 로봇 팔만 튀어나와 앞차를 잡아당기고, 그 힘으로 앞질러 나가요")
//   가속 두 번 (폰은 능력 단추): 지붕이 열리며 로봇 팔이 서고(open초) 쇠줄에 매달린 손이 날아가(fly초) 앞차 꽁무니를 움켜쥠
//   → 줄을 감음: 잡힌 차는 뒤로 당겨져 느려지고, 나는 앞으로 끌려가 그 차 옆으로 비켜 앞질러 나감 (길에 붙어 가고 그동안 안 부딪힘 — 어느 옆으로 갈지는 핸들로)
//   → 곁에 오면 손을 놓고, 다 앞지르면 sling초 동안 부스트처럼 더 밀림
//   앞에 잡을 차가 없으면 앞길 바닥을 움켜쥐고 조금 덜 세게 튀어 나감 (1등일 때도 쓸모 있게)
// 순수 JS (물리 js/car.js · 시험 · 그림 js/classic/armview.js가 같이 씀). 값은 임시값 — README '임의로 정한 것'
import { along, where, throwable, gripOf, easeIn, wear, carried } from '../ult/classic.js';
import { bend } from '../ult/bike.js';

export const ARM = {
  hold: 1.4, // 로봇인 동안 누른 걸 이만큼 기억함 초 (일어서는 중이거나 던지는 중에 눌러도 되게)
  cost: 0.5, fill: 0.43, // 게이지 (다 차면 두 번) · 차는 빠르기 (부스트의 이만큼)
  ahead: [5, 48], side: 9, // 앞 몇 m까지 · 옆으로 몇 m까지
  open: 0.15, fly: [0.1, 0.25, 180], // 팔이 서는 초 · 손이 날아가는 초 [가까울 때, 멀 때] · 1초에 나는 m
  pull: 42, top: [10, 1.0, 33], least: 10, // 끌어당기는 힘 m/s² · 앞차보다 빠른 만큼 m/s [바탕, 거리 1m마다, 최대] · 굽이에서도 앞차보다 이만큼은 빠르게
  gap: 0.6, past: 1.0, near: 1.5, // 옆으로 비키는 사이 m · 앞지른 뒤 더 가는 m · 꽁무니가 이만큼 가까우면 손을 놓음 m
  drag: 8, low: 0.5, hp: 4, wob: 0.8, // 잡힌 차: 1초에 느려지는 m/s · 잡힐 때 빠르기의 이만큼까지만 · 내구도 % · 휘청거리는 초
  road: { far: 32, acc: 28, add: 15 }, // 바닥을 잡을 때: 앞으로 m · 힘 m/s² · 더 빨라지는 m/s
  grip: 27, brake: 40, floor: 16, // 끌려가는 동안 굽이에서 버티는 옆 힘 m/s² · 굽이 앞에서 줄이는 힘 m/s² · 아무리 굽어도 이만큼은 m/s
  long: 2.0, sling: 0.4, back: 0.55, after: 0.4, // 많아야 이만큼 끌려감 초 · 놓은 뒤 밀어 주는 초 · 손이 돌아와 접히는 초 · 놓은 뒤 안 부딪히는 초
  gapNo: 130, ai: [9, 42], rest: 14, spare: 14, // 끊긴 길 앞 이만큼에서는 못 씀 m · AI: 이 거리에 앞차가 있으면 씀 m · 한 번 쓰고 쉬는 초 · 같은 사람은 이만큼 안에 두 번 안 잡음 초
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2, wrap = (a) => a - Math.round(a / TAU) * TAU, P = {}, Q = {};
const sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
const gapTo = (L, a, b) => { const d = a - b; return d - Math.round(d / L) * L; };

// 못 쓰는 까닭 (없으면 '') — robot 로봇인 동안 · off 길 밖·공중 · gap 끊긴 길 바로 앞
export function armNo(c, track) {
  if (c.robotOn) return 'robot';
  if (c.out || c.air || carried(c) || !track || !track.length || Math.abs(c.trackD || 0) > track.wallHalf + (track.wide && c.hint >= 0 ? track.wide[c.hint] || 0 : 0) + 0.5) return 'off';
  if (track.gap) { const a = gapTo(track.length, track.gap[0], c.trackS); if (a < ARM.gapNo && a > track.gap[0] - track.gap[1] - 8) return 'gap'; }
  return '';
}
// 잡을 차: 앞 ahead m 안 가장 가까운 탈것 (로봇·거대한 RC카·필살기로 날거나 달리는 중인 차는 안 잡힘)
export function armTarget(c, cars, track, ok = null) {
  const L = track.length; let best = null, bd = ARM.ahead[1];
  for (const o of cars) {
    if (o === c || !throwable(o) || Math.abs(o.z - c.z) > 4 || (ok && !ok(o))) continue;
    const d = gapTo(L, o.trackS, c.trackS); if (d < ARM.ahead[0] || d > bd || Math.abs((o.trackD || 0) - (c.trackD || 0)) > ARM.side || Math.hypot(o.x - c.x, o.y - c.y) > ARM.ahead[1] + 6 || Math.cos(o.heading - c.heading) < 0.4) continue;
    bd = d; best = o;
  }
  return best;
}
// 손이 바닥을 잡을 자리 (코스 s): 손이 닿을 때 far m 앞
export const armSpot = (s, u, T) => s + u * T + ARM.road.far;
// o: 잡을 차 (없으면 바닥) · t: 이미 지난 초 (온라인으로 늦게 받은 만큼)
export function armStart(c, o, track, t = 0) {
  const D = o ? Math.max(0, gapTo(track.length, o.trackS, c.trackS)) : ARM.road.far, T = ARM.open + clamp(D / ARM.fly[2], ARM.fly[0], ARM.fly[1]);
  c.arm = { o: o || null, ph: 0, t, T, g: 0, r: -1, at: o ? 0 : armSpot(c.trackS, c.u, T), ad: c.trackD || 0, side: 0, steer: 0, D: 0, ou: 0, u0: 0, s: 0, d: 0, dv: 0, dh: 0, z: 0 }; c.arms = (c.arms || 0) + 1; return c.arm; // (ph: 0 손이 날아감 · 1 끌려감 · 2 다 앞지름 · g 잡은 뒤 초 · r 손을 놓은 뒤 초, −1이면 아직 · at·ad 바닥 자리: 코스 s·옆 d)
}
export const armRuns = (c) => !!(c.arm && c.arm.ph === 1); // 줄에 끌려가는 중 (물리를 여기서 함)
export const armClear = (c) => { c.arm = null; c.armReq = false; c.slingT = 0; };
// 그림·리플레이에 쓰는 단계: 0 없음 · 0~1 팔이 서고 손이 날아감 · 1~2 잡고 당김 (1초에 0.36) · 2~3 손이 돌아와 접힘
export const armPhase = (c, lag = 0) => { const S = c.arm, k = (x) => clamp(x, 0.001, 0.999); return !S ? 0 : S.r >= 0 ? 2 + k((S.r - lag) / ARM.back) : S.ph === 0 ? k((S.t - lag) / S.T) : 1 + k((S.g - lag) * 0.36); };

const letGo = (S) => { if (S.r < 0) S.r = 0; };
const width = (c, o) => c.p.halfWidth + o.p.halfWidth + ARM.gap, wall = (c, track, i) => track.wallHalf + (track.wide ? track.wide[i] || 0 : 0) - c.p.halfWidth - 0.35;
// 어느 옆으로 앞지를까: 길에 자리가 있고, 가깝고, 다른 차가 없고, 핸들을 꺾은 쪽 (+1 왼쪽 · −1 오른쪽)
function pickSide(c, o, cars, track, steer) {
  const w = width(c, o), lim = wall(c, track, Math.max(0, o.hint || 0)), L = track.length; let best = 1, bc = 1e9;
  for (const s of [1, -1]) {
    const d = (o.trackD || 0) + s * w; let k = Math.abs(d - (c.trackD || 0)) + (Math.abs(d) > lim ? 40 + Math.abs(d) - lim : 0) + Math.max(0, Math.abs(d) - lim + 1.6) * 2 + (Math.abs(steer) > 0.25 && steer * s > 0 ? 7 : 0);
    for (const e of cars) { if (e === c || e === o || e.gone || e.out) continue; const a = gapTo(L, e.trackS, o.trackS); if (a > -30 && a < 14 && Math.abs((e.trackD || 0) - d) < c.p.halfWidth + e.p.halfWidth + 0.2) k += 9; }
    if (k < bc) { bc = k; best = s; }
  }
  return best;
}
// 이 길 s에서 줄에 매달려 낼 수 있는 빠르기: 앞 굽이까지 줄일 수 있는 만큼. soft: 손을 놓은 뒤 — 제 바퀴로 돌 수 있는 만큼 (빠를수록 눌리는 힘까지 — js/ai.js speedPlan과 같은 셈, 조금 넉넉하게)
function limit(c, track, s, soft) {
  const n = track.count, i = Math.round(s / track.seg), m = Math.max(1, Math.round(8 / track.seg)), p = c.p, mu = 0.88 * (p.mu || 1.2) * (track.ice ? track.gripAt(((i % n) + n) % n) : 1), k = ((p.downforce || 0) / (p.mass || 1350)) * mu; let v = 90;
  for (let x = 0; x < 150; x += 8) { const q = Math.abs(bend(track, i + Math.round(x / track.seg), m)); if (q > 1e-4) v = Math.min(v, Math.sqrt((soft ? (q > k * 1.05 ? (mu * 9.81) / (q - k) : 8100) : ARM.grip / q) + 2 * (soft ? 8 : ARM.brake * 0.7) * Math.max(0, x - 8))); } return Math.max(ARM.floor, v);
}
// 잡힌 차가 아직 잡혀 있을 수 있나
const still = (c, o, track, ok) => !(o.gone || o.out || o.robotOn || o.big || o.held || o.thrown || o.dmg.dead || o.sky > 0.15 || o.raid || (ok && !ok(o))) && Math.abs(gapTo(track.length, o.trackS, c.trackS)) < 75;

// 물리 스텝마다 (모두 움직인 뒤 한 번). ok(c): 아직 달리는 차 · ev: 이 기기에서 쏜 것 [{ a, b 또는 null }] (온라인으로 알림) · now: 레이스 시각 (누가 깎았나)
export function armAll(cars, track, dt, ok = null, ev = null, now = 0) {
  for (const c of cars) {
    if (c.tugQ > 0) c.tugQ -= dt;
    if (c.armReq) {
      c.armReq = false; const toss = c.robotOn && !c.remote && !!c.ult && c.ult.t > 0, no = toss || c.remote || c.arm || (ok && !ok(c)) ? 'x' : armNo(c, track); if (toss) c.thrT = ARM.hold; // (v0.247 로봇인 동안은 앞차 던지기: js/ult/classic.js)
      if (!no) { const S = armStart(c, armTarget(c, cars, track, ok), track); c.boost.g = Math.max(0, c.boost.g - ARM.cost); c.boost.n++; if (ev) ev.push({ a: c, b: S.o }); }
      else if (no !== 'x') { c.armWhy = no; c.armNos = (c.armNos || 0) + 1; }
    }
    if (c.arm) step(c, cars, track, dt * (c.slowK ?? 1), ok, now);
  }
}
function step(c, cars, track, dt, ok, now) {
  const S = c.arm, A = ARM, o = S.o, L = track.length; S.t += dt;
  if (S.r >= 0) S.r += dt;
  if (S.ph === 2) { if (S.r >= A.back) c.arm = null; return; }
  if (c.gone || c.dmg.dead || carried(c) || c.robotOn || c.out || c.bomb || c.th || c.rush || (ok && !ok(c))) { // (부서지거나 날아가거나 완주함: 손만 돌아옴)
    letGo(S); if (S.ph === 1 && !c.remote && !(c.dmg.dead || carried(c) || c.out)) free(c, track); S.ph = 2; return;
  }
  if (S.ph === 0) {
    if (S.t < S.T) return;
    if (o && (!throwable(o) || !still(c, o, track, ok) || gapTo(L, o.trackS, c.trackS) < 3)) { letGo(S); S.ph = 2; if (!c.remote && c.boost) c.boost.g = Math.min(1, c.boost.g + A.cost); return; } // (그새 못 잡게 됨: 게이지를 돌려받음)
    S.ph = 1; S.g = 0; c.grips = (c.grips || 0) + 1; if (o) hooked(c, o, S, L, now);
    if (!c.remote) {
      const q = along(track, c.trackS, Q), h = wrap(c.heading - q.h), u = c.u * Math.cos(h) - c.v * Math.sin(h);
      S.s = c.trackS; S.d = c.trackD || 0; S.dv = c.u * Math.sin(h) + c.v * Math.cos(h); S.dh = h - Math.atan2(S.dv, Math.max(12, u)); S.z = c.z - q.z; S.u0 = c.u = Math.max(0, u); S.side = o ? pickSide(c, o, cars, track, S.steer) : 0; S.od = o ? o.trackD || 0 : 0; S.vo = 0;
    }
    return;
  }
  S.g += dt;
  if (S.r < 0) {
    const left = o ? gapTo(L, o.trackS, c.trackS) - gripOf(o.kind)[0] : gapTo(L, S.at, c.trackS);
    if ((o && !still(c, o, track, ok)) || left < (o ? A.near : 3) || S.g > A.long) letGo(S);
    else if (o && !o.remote) { const lo = Math.max(7, S.ou * A.low); if (o.u > lo) o.u = Math.max(lo, o.u - A.drag * dt * (o.slowK ?? 1)); } // (줄에 당겨져 느려짐)
  }
  if (c.remote && S.r >= 0) S.ph = 2;
}
// 움켜쥠: 잡힌 차가 덜컥 (그 차를 모는 기기가)
function hooked(c, o, S, L, now) {
  S.ou = Math.max(0, o.u); S.D = gapTo(L, o.trackS, c.trackS); if (o.remote) return;
  if (c.meta && o.stats) o.stats.contact(c.meta.id, now);
  wear(o, ARM.hp * 0.7, -2.1, 0.5, 0); wear(o, ARM.hp * 0.3, -2.1, -0.5, 0);
  o.hit = Math.max(o.hit || 0, 7); o.kickL = (o.kickL || 0) - 3; o.wobT = Math.max(o.wobT || 0, ARM.wob); o.wobS = (o.trackD || 0) > (c.trackD || 0) ? 1 : -1; o.tugs = (o.tugs || 0) + 1; o.tugQ = ARM.spare;
}
// 줄에 끌려가는 한 걸음 (js/car.js _step 맨 앞): 길에 붙어 앞차 옆으로. 앞차보다 rel m/s 빠르게, 굽이 앞에서는 줄이며
export function armRun(c, inp, track, dt) {
  const S = c.arm, A = ARM, o = S.o, L = track.length, st = c.autoReturn ? 0 : clamp(+inp.steer || 0, -1, 1);
  c.passT = Math.max(c.passT || 0, 0.2); c.dmg.god = c.safeT > 0; c.v = c.r = 0; c.delta = 0; c.hit = 0; c.railHit = null; c.skid = c.brkSkid = 0; c.surface = 0; c.slam = 0; c.touched = false; c.inGas = 1; c.inBrk = 0; c.roll = 0; c.flung = null; c.hb = false; c.sl = null; c.driftT = 0; c.kerb = 0; if (c.boost) c.boost.on = c.boost.was = true;
  let want, acc = A.pull, over = false, by = false, W = S.d; const u0 = c.u;
  if (o) {
    const ou = Math.max(0, o.u), D = gapTo(L, o.trackS, S.s), w = width(c, o), long = c.p.halfLength + o.p.halfLength, nose = D - long - 0.4, need = w - A.gap + 0.2 - Math.abs((o.trackD || 0) - S.d); // (nose: 앞 범퍼에서 꽁무니까지 · need: 아직 더 비켜야 하는 만큼)
    const lo = wall(c, track, Math.max(0, o.hint || 0)), room = Math.abs((o.trackD || 0) - S.side * w) <= lo; if (nose > 0 && room && (Math.abs((o.trackD || 0) + S.side * w) > lo + 0.2 || (st && S.g < 0.35 && Math.abs(st) > 0.45 && st * S.side > 0 && nose > 5))) S.side = -S.side; // (앞차가 벽 쪽으로 붙어 자리가 없어졌거나, 막 잡았을 때 핸들을 꺾으면 반대쪽으로)
    want = ou + Math.min(A.top[2], A.top[0] + A.top[1] * S.D); by = D < -long - A.past; const v1 = S.r >= 0 ? limit(c, track, S.s, true) : 0; want = Math.min(want, S.r < 0 ? Math.max(limit(c, track, S.s, false), ou + A.least) : by ? v1 : Math.max(v1, ou + A.least)); // (by: 다 앞지름 — 제 바퀴로 돌 수 있는 빠르기가 되면 놓음)
    if (need > 0 && nose > 0) want = Math.min(want, ou + 1.5 + nose / (0.1 + (0.32 * need) / w)); // (다 비키기 전에는 안 들이받을 만큼만)
    if (dt > 0) { S.vo += (clamp(((o.trackD || 0) - S.od) / dt, -12, 12) - S.vo) * (1 - Math.exp(-dt * 12)); S.od = o.trackD || 0; } // (앞차도 옆으로 흘러감: 그 빠르기만큼은 같이)
    W = (o.trackD || 0) + S.side * w; over = (by && c.u < v1 + 2 && Math.abs(S.dv) < 1.2) || (S.r >= 0 && !still(c, o, track, null)) || S.g > A.long + 1.2;
  } else { want = Math.min(S.u0 + A.road.add, Math.max(limit(c, track, S.s, true), Math.min(S.u0, 20))); acc = A.road.acc; over = S.r >= 0; }
  c.u = want > c.u ? Math.min(want, c.u + acc * dt) : Math.max(want, c.u - A.brake * dt); c.accLong = clamp((c.u - u0) / dt, -30, 30); S.s += c.u * dt;
  if (by) S.dv *= Math.exp(-dt * 9); else if (o) S.dv += clamp((W - S.d) * 64 - (S.dv - S.vo) * 16, -48, 48) * dt; /* (다 앞지르면 길과 나란히) */ else S.dv += (-st * 7 - S.dv) * (1 - Math.exp(-dt * 6));
  const q = along(track, S.s, P), lim = easeIn(S, wall(c, track, q.i), dt); S.d = clamp(S.d + S.dv * dt, -lim, lim); if (Math.abs(S.d) >= lim && S.dv * S.d > 0) S.dv = 0;
  const e = 1 - sm(S.g / 0.3), k = bend(track, q.i, Math.max(1, Math.round(6 / track.seg))), p1 = along(track, S.s + 1.5, Q); c.accLat = clamp(k * c.u * c.u, -30, 30);
  c.x = q.x - q.ty * S.d; c.y = q.y + q.tx * S.d; c.z = q.z + S.z * e; c.heading = q.h + S.dh * e + Math.atan2(S.dv, Math.max(12, c.u)); c.pitch = Math.atan((p1.z - q.z) / 1.5); where(c, track, q.i);
  if (over) { free(c, track); S.ph = 2; letGo(S); }
}
// 줄에서 풀려 제 바퀴로: 가던 쪽을 보고, 잠깐 부스트처럼 밀림
function free(c, track) {
  const S = c.arm, q = where(c, track, c.hint); c.heading = Math.atan2(q.ty, q.tx) + Math.atan2(S.dv, Math.max(12, c.u)); c.v = c.r = 0; c.roll = 0; c.passT = Math.max(c.passT || 0, ARM.after); c.slingT = limit(c, track, c.trackS, true) > c.u + 5 ? ARM.sling : 0.1; // (곧 굽이면 더 안 밂)
}
// AI가 지금 쏘면 좋은지: 앞 9~42m에 잡을 차가 있고 곧 급한 굽이가 아닐 때 (사람은 잇달아 안 잡음). 게이지가 가득이면 곧은 길에서 바닥을 잡고라도 씀
export function armAi(c, others, track, human) {
  if (c.arm || c.u < 14 || armNo(c, track)) return false; const L = track.length; if (track.gap) { const a = gapTo(L, track.gap[0], c.trackS); if (a > 0 && a < 300) return false; } const // (점프대 앞에서는 어차피 뛸 빠르기까지 줄여야 해서 아낌)
     v = limit(c, track, c.trackS, true); let k = c.boost.g > 0.995 && v > c.u + 18;
  const o = armTarget(c, others, track); if (o) { const d = gapTo(L, o.trackS, c.trackS); k = d > ARM.ai[0] && d < ARM.ai[1] && v > o.u + 9 && !(human && human(o) && o.tugQ > 0); } return k;
}
