// 리플레이 (v0.057 사용자 요청 "점수 종목에 따라 리플레이 — 드리프트 점수 나올 때 그 사람이 했던 드리프트, 빠른 출발 때 빠르게 출발한 것")
// 레이스 동안 모든 차의 모습(자리·방향·바퀴·불빛…)을 1초에 hz번 적어 두었다가, 점수 발표 때 항목마다 그 항목 1등의 장면을 다시 보여 줌.
// 순수 JS (게임·시험이 같이 씀). 값은 임시값 — README '임의로 정한 것'
import { SCORE } from './score.js';
import { reach } from './env/citycam.js';
import { ko } from './ko.js';

export const REPLAY = {
  hz: 30, // 1초에 몇 번 적나
  real: 3.0, // 한 장면을 보여 주는 실제 시간 (초, 점수 한 항목 길이쯤) — v0.069 사용자 결정 '리플레이도 25% 짧게' (예전 4.0)
  // 항목마다: 빠르기(1 = 그대로, 작을수록 느리게) · 장면 속 그 순간의 자리(0 처음 ~ 1 끝) · 카메라 (돌기 시작 각 rad, 0 = 바로 뒤 · 1초에 도는 각 · 반지름·높이 m)
  cats: {
    start: { speed: 0.6, at: 0.3, cam: { from: 2.5, turn: 0.18, r: 6.2, h: 1.1 } },
    jumpst: { speed: 0.6, at: 0.4, cam: { from: 2.3, turn: 0.12, r: 6.2, h: 1.1 } },
    top: { speed: 0.8, at: 0.7, cam: { from: 0.35, turn: 0.1, r: 6.8, h: 1.5 } },
    lap: { speed: 0.8, at: 0.75, cam: { from: -0.4, turn: 0.12, r: 6.8, h: 1.6 } },
    drift: { speed: 0.7, at: 0.5, cam: { from: 1.1, turn: 0.22, r: 7.0, h: 1.6 } },
    jump: { speed: 0.5, at: 0.6, cam: { from: 1.5, turn: 0.15, r: 8.5, h: 1.4 } },
    cut: { speed: 0.7, at: 0.5, cam: { from: 1.2, turn: 0.14, r: 8.5, h: 2.2 } }, // (v0.073 지름길: 도로 밖으로 나가서 들어올 때까지)
    clean: { speed: 0.9, at: 0.9, cam: { from: -0.3, turn: 0.1, r: 6.8, h: 1.6 } },
    dealt: { speed: 0.5, at: 0.55, cam: { from: 0.8, turn: 0.15, r: 7.0, h: 1.8 } },
    kills: { speed: 0.5, at: 0.6, cam: { from: 0.9, turn: 0.15, r: 7.5, h: 1.9 } },
    taken: { speed: 0.5, at: 0.55, cam: { from: -0.8, turn: 0.15, r: 7.0, h: 1.8 } },
    broken: { speed: 0.5, at: 0.65, cam: { from: 0.7, turn: 0.15, r: 7.5, h: 1.9 } },
    pos: { speed: 0.6, at: 0.7, cam: { from: 2.8, turn: 0.15, r: 6.5, h: 1.2 } },
  },
};

// 한 차 한 번에 적는 것
const KEYS = ['x', 'y', 'z', 'heading', 'pitch', 'roll', 'u', 'v', 'delta', 'accLat', 'accLong', 'inGas', 'inBrk', 'gear', 'rpm', 'brk', 'hint', 'd', 'hp', 'tdx', 'tdy', 'tdz', 'tdh', 'flip', 'sw', 'th', 'tk']; // (th·tk: 필살기로 던지는 로봇의 단계 0~4·던지는 탈것 번호) · (v0.162 flip: 오토바이 공중 회전 각) (v0.149 썰매 자리: js/sled/tow.js towView) · (v0.150 sw: 자리 뺏기 — 섞지 않고 가까운 쪽)
const SW = KEYS.indexOf('sw'), TH = KEYS.indexOf('th'), TK = KEYS.indexOf('tk'), HI = KEYS.indexOf('hint'); // (hint: 코스 칸 번호라 안 섞음 — v0.235까지는 섞여서 소수가 됐고, 리플레이 속 오토바이 폭탄이 안 보이고 소리에서 오류가 났음)
const ARM0 = 10; // (v0.245 th가 이 위면 던지기가 아니라 클래식의 로봇 팔: 10 + 단계 0~3)
const F = KEYS.length + 1; // + 표시 (부스트·엔진 고장·사이드·길 밖·드리프트·구름·맵 밖·사라짐)
const FLAGS = ['boost', 'pen', 'hb', 'off', 'drift', 'out', 'offmap', 'gone', 'robot', 'down', 'air', 'big', 'ride', 'whl', 'own', 'gl', 'ult', 'burn']; // (v0.163 gl: 8비트 글리치) // (v0.081 robot: 클래식 로봇 · v0.095 down·air: 말이 쓰러짐·공중)
const ULT = 1 << FLAGS.indexOf('ult'); // (필살기를 켠 뒤 초 ut는 안 적고, 표시가 켜진 때부터 셈 — v0.249 예전엔 리플레이에서 말이 앞발을 드는 것 같은 켜는 몸짓이 안 나왔음)
const GONE = 1 << FLAGS.indexOf('gone'); // (v0.161 고침: 256으로 적혀 있어서 나간 친구의 차가 리플레이에서 안 숨고 로봇 표시가 됐음)
const ANG = new Set([3, 4, 5, KEYS.indexOf('flip')]); // 각도 (섞을 때 한 바퀴 넘김)

export class Recorder {
  constructor() { this.reset(0); }
  // n대를 새로 적기 시작 (레이스 시작 때)
  reset(n) {
    this.cars = n; this.n = 0; this.t = new Float64Array(1024); this.buf = new Float32Array(Math.max(1, n) * F * 1024);
    this.ults = Array.from({ length: n }, () => null); // 차마다 방금 본 필살기 [켠 시각, 끝난 시각]
    this.evs = Array.from({ length: n }, () => []); // (v0.058) 차마다 부서짐 [시각, 일] (js/damage.js 온라인 동기화와 같은 모양)
  }
  // 차 k의 부서짐 하나 (t = 레이스 시간)
  dmg(k, t, e) { if (this.evs[k]) this.evs[k].push([t, e]); }
  // t = 레이스 시간 (불이 꺼진 때 0, 그전은 음수), views = 차마다 보기 (main.js viewOf 모양)
  sample(t, views) {
    if (!this.cars || (this.n && t - this.t[this.n - 1] < 1 / REPLAY.hz - 1e-6)) return;
    if (this.n >= this.t.length) {
      const t2 = new Float64Array(this.t.length * 2); t2.set(this.t); this.t = t2;
      const b2 = new Float32Array(this.buf.length * 2); b2.set(this.buf); this.buf = b2;
    }
    const o = this.n * this.cars * F;
    for (let k = 0; k < this.cars; k++) {
      const v = views[k], p = o + k * F;
      if (!v) { this.buf[p + F - 1] = GONE; continue; } // (없어진 차)
      for (let j = 0; j < KEYS.length; j++) this.buf[p + j] = KEYS[j] === 'hp' ? (v.dmg ? v.dmg.hp : 100) : +v[KEYS[j]] || 0;
      if (v.arm > 0) { this.buf[p + TH] = ARM0 + v.arm; this.buf[p + TK] = v.armO; } // (v0.245 로봇 팔: 로봇일 때는 못 써서 던지기와 같은 칸을 나눠 씀)
      let fl = 0;
      for (let j = 0; j < FLAGS.length; j++) if (v[FLAGS[j]]) fl |= 1 << j;
      this.buf[p + F - 1] = fl;
    }
    this.t[this.n++] = t;
  }
  get from() { return this.n ? this.t[0] : 0; }
  get to() { return this.n ? this.t[this.n - 1] : 0; }
  // 차 k의 i번째 기록에서 켜져 있는 필살기를 켠 시각
  _ultFrom(k, t, i) {
    const c = this.ults[k]; if (c && t >= c[0] && t <= c[1]) return c[0]; const on = (q) => this.buf[(q * this.cars + k) * F + F - 1] & ULT; let a = i, b = i;
    while (a > 0 && on(a - 1)) a--; while (b < this.n - 1 && on(b + 1)) b++; this.ults[k] = [this.t[a], this.t[b]]; return this.t[a];
  }
  // 시각 t의 차 k 모습을 out에 (두 기록 사이를 섞음, 표시는 가까운 쪽)
  pose(k, t, out) {
    if (!this.n) return null;
    t = Math.min(this.to, Math.max(this.from, t));
    let lo = 0, hi = this.n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.t[m] <= t) lo = m; else hi = m; }
    const ta = this.t[lo], tb = this.t[hi], a = tb > ta ? Math.min(1, Math.max(0, (t - ta) / (tb - ta))) : 0;
    const pa = (lo * this.cars + k) * F, pb = (hi * this.cars + k) * F, B = this.buf;
    // 순간 이동(복귀)·구르다 뒤집힘은 섞지 않음
    const jump = Math.abs(B[pb] - B[pa]) + Math.abs(B[pb + 1] - B[pa + 1]) > 8;
    for (let j = 0; j < KEYS.length; j++) {
      let d = B[pb + j] - B[pa + j];
      if (ANG.has(j)) d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
      out[KEYS[j]] = jump || j === SW || j === TK || j === HI || (j === TH && Math.abs(d) > 0.6) ? (a < 0.5 ? B[pa + j] : B[pb + j]) : B[pa + j] + d * a;
    }
    const fl = B[(a < 0.5 ? pa : pb) + F - 1];
    for (let j = 0; j < FLAGS.length; j++) out[FLAGS[j]] = !!(fl & (1 << j));
    out.gear = Math.round(out.gear); out.ut = out.ult ? Math.max(0.001, t - this._ultFrom(k, t, a < 0.5 ? lo : hi)) : 0;
    const arm = out.th >= ARM0; out.arm = arm ? out.th - ARM0 : 0; out.armO = arm ? out.tk : -1; if (arm) { out.th = 0; out.tk = -1; }
    return out;
  }
}

// 점수 항목(cat)의 리플레이 장면: { id: 보여 줄 차, a: 시작 시각, b: 끝 시각, speed, cam, who: 그 항목 1등 이름 } 또는 없음
// res = scoreRace 결과 (rows[].ev = 그 차가 적어 둔 순간들, js/score.js CarStats.ev)
// (v0.176) quick: 짧게 보여 줄 장면 (SHOW.quick초, 긴 드리프트·점프도 가운데만)
export function replayFor(cat, res, rec, quick = false) {
  if (!cat || !res || !rec || rec.n < 2) return null;
  const S = REPLAY.cats[cat.key];
  if (!S) return null;
  const rows = res.rows, key = cat.key;
  const top = (f) => { let b = null; for (const r of rows) if (f(r) > 0 && (!b || f(r) > f(b))) b = r; return b; };
  let r = null, t = null, focus = null, span = null;
  const ev = (x) => (x && x.ev) || {};
  if (key === 'start') { r = top((x) => x.pts.start); t = 0; }
  else if (key === 'jumpst') { r = top((x) => -x.pts.jumpst); t = ev(r).jumpAt; }
  else if (key === 'top') { r = top((x) => x.pts.top); t = ev(r).top; }
  else if (key === 'lap') { r = top((x) => x.pts.lap); t = ev(r).bestAt; }
  else if (key === 'drift') { r = top((x) => x.pts.drift); const e = ev(r); if (e.d0 != null) span = [e.d0, Math.min(e.d1 ?? e.d0 + 3, e.d0 + 6)]; }
  else if (key === 'jump') { r = top((x) => x.pts.jump); const e = ev(r); if (e.jT != null) span = [e.jT - (e.jAir || 1) - 0.6, e.jT + 0.9]; }
  else if (key === 'cut') { r = top((x) => x.pts.cut); const e = ev(r); if (e.c0 != null) span = [e.c0 - 0.5, (e.c1 ?? e.c0 + 3) + 0.6]; }
  else if (key === 'clean') { r = top((x) => x.pts.clean); t = ev(r).fin ?? null; }
  else if (key === 'dealt') { // 그 차가 남에게 준 가장 큰 한 방
    r = top((x) => x.pts.dealt);
    let best = null;
    if (r) for (const v of rows) for (const h of ev(v).hits || []) if (h.by === r.id && (!best || h.d > best.d)) best = h;
    t = best ? best.t : null;
  } else if (key === 'kills') { // 그 차 때문에 완전히 부서진 차 (그 차를 보여 줌)
    r = top((x) => x.pts.kills);
    for (const v of r ? rows : []) { const d = (ev(v).deaths || []).find((x) => x.by === r.id); if (d && (t === null || d.t < t)) { focus = v; t = d.t; } }
  } else if (key === 'taken') { r = top((x) => -x.pts.taken); t = ev(r).big; }
  else if (key === 'broken') { r = top((x) => -x.pts.broken); t = ((ev(r).deaths || [])[0] || {}).t ?? null; }
  else if (key === 'pos') { r = rows.find((x) => x.order === 1) || null; t = ev(r).fin ?? null; }
  if (!r) return null;
  const len = (quick ? SHOW.quick : REPLAY.real) * S.speed;
  let a, b;
  if (span) { const mid = (span[0] + span[1]) / 2, w = quick ? len : Math.max(len, span[1] - span[0]); a = mid - w / 2; b = a + w; }
  else if (t != null) { a = t - len * S.at; b = a + len; }
  else return null;
  a = Math.max(rec.from, a); b = Math.min(rec.to, b);
  if (b - a < 0.4) return null;
  return { id: (focus || r).id, rid: r.id, a, b, speed: S.speed, cam: S.cam, who: r.name }; // (v0.064 rid: 기록을 세운 차 — 완전히 부순 차는 보여 주는 차와 다름)
}

// ---------- 난간·기둥이 차를 안 가리게 (v0.215) ----------
// 차를 도는 카메라가 난간 바깥이나 바로 옆에 놓이면 난간 기둥과 흰 유도봉이 차를 가렸음 → 장면 내내 미리 따라가 보고 가장 덜 가리는 자리를 고름:
//   원래 자리 · 차의 반대쪽 · 조금 높이 · 반대쪽 조금 높이 (비슷하면 앞의 것)
const CLEAR = { post: 1.3, up: 2.7, look: 0.8, out: 0.4, step: 0.1, tail: 1.5, like: [0, 0.04, 0.06, 0.1] }; // post: 난간·유도봉 높이 m · out: 차는 길 안인데 카메라만 난간 밖(나무·비탈)일 때 매기는 벌
// R = replayFor 결과, pose(시각) → { x, y, z, heading, hint, d } → 고친 cam { from, turn, r, h }
export function clearCam(R, pose, track, buf = []) {
  const C = CLEAR, W = track.wallHalf, Q = {}, end = (R.b - R.a) / R.speed + C.tail;
  const cost = (side, h) => {
    let sum = 0, n = 0;
    for (let ct = 0; ct <= end; ct += C.step, n++) {
      const p = pose(Math.min(R.b + C.tail * R.speed, R.a + ct * R.speed)); if (!p) return 0;
      const th = side * (R.cam.from + R.cam.turn * ct), c = Math.cos(p.heading), s = Math.sin(p.heading), l = R.cam.r * Math.sin(th), b = R.cam.r * Math.cos(th);
      const x = p.x - c * b + s * l, y = p.y - s * b - c * l, q = track.closest(x, y, p.hint, p.z, Q); let bad = reach(track.obstacles, [p.x, p.y, p.z + C.look], [x, y, p.z + h], buf) < 0.97;
      for (const e of [W, -W]) if ((p.d - e) * (q.d - e) < 0 && !(track.railGone && track.railGone(e > 0 ? 0 : 1, q.s))) { const u = (e - p.d) / (q.d - p.d); bad ||= p.z + C.look + (h - C.look) * u < q.z + C.post; }
      sum += bad ? 1 : Math.abs(p.d) < W && Math.abs(q.d) > W ? C.out : 0;
    }
    return sum / n;
  };
  const up = Math.max(R.cam.h, C.up), L = [[1, R.cam.h], [-1, R.cam.h], [1, up], [-1, up]]; let best = 0, low = Infinity;
  L.forEach(([side, h], i) => { if (low <= C.like[i]) return; const v = cost(side, h) + C.like[i]; if (v < low) { low = v; best = i; } });
  return { ...R.cam, from: L[best][0] * R.cam.from, turn: L[best][0] * R.cam.turn, h: L[best][1] };
}

// ---------- 무엇을 얼마나 보여 줄까 (v0.176) ----------
// 사용자 "리플레이 좀 줄일 부분 찾아줘" → '제일 멋진 3장면만'에 "다른 건 좀 없애는게 아니라 줄이는 방식으로" · "시간을 줄이고 없앨건 없애고"
//   가장 볼만한 best장면과 순위(결승선)는 제대로(full) · 나머지 장면은 quick초씩 휙휙(quick) · 볼 게 없는 항목(dull)과 장면을 못 찾은 항목은 점수만 한 번에 더함(rest, '나머지 점수')
export const SHOW = { best: 3, quick: 2.5, same: 1.5, dull: ['lap', 'clean', 'taken', 'jumpst'] };
// 얼마나 볼만한가: x = 그 항목에서 가장 큰 점수 ÷ 최고 점수 (0~1)
const FUN = { kills: () => 100, jump: (x) => 50 + 40 * x, drift: (x) => 50 + 35 * x, broken: () => 62, cut: (x) => 48 + 20 * x, dealt: (x) => 45 + 25 * x, start: () => 40, top: (x) => 30 + 15 * x };
// plan = revealPlan 결과 → 보여 줄 차례 (항목마다 show: 'full' | 'quick' | 'rest')
export function showPlan(plan, res, rec) {
  const pos = plan.filter((c) => c.key === 'pos'), L = plan.filter((c) => c.key !== 'pos');
  if (!L.length) return plan.map((c) => ({ ...c, show: 'full' }));
  const M = SCORE, max = { jump: M.jump.max, drift: M.drift.max, cut: M.cut.max, dealt: M.dealt.max, top: M.top.max };
  const S = L.map((c) => ({ c, sc: !SHOW.dull.includes(c.key) ? replayFor(c, res, rec) : null, fun: FUN[c.key] ? FUN[c.key](Math.min(1, Math.max(...res.rows.map((r) => Math.abs(r.pts[c.key] || 0))) / (max[c.key] || 1))) : 0 }));
  const byFun = S.filter((x) => x.sc).sort((a, b) => b.fun - a.fun), kept = [];
  for (const x of byFun) { const mid = (x.sc.a + x.sc.b) / 2; if (kept.some((y) => y.sc.id === x.sc.id && Math.abs((y.sc.a + y.sc.b) / 2 - mid) < SHOW.same)) x.sc = null; else kept.push(x); } // (같은 차의 같은 순간은 한 번만)
  const best = new Set(kept.slice(0, SHOW.best));
  const run = Object.fromEntries(res.rows.map((r) => [r.id, (res.base && res.base[r.id]) || 0])), out = [], rest = [];
  const push = (c, keys, show) => { for (const r of res.rows) for (const k of keys) run[r.id] += r.pts[k] || 0; out.push({ ...c, show, after: { ...run } }); };
  for (const x of S) if (x.sc) push(x.c, [x.c.key], best.has(x) ? 'full' : 'quick'); else rest.push(x.c);
  if (rest.length) {
    for (const r of res.rows) { r.pts.rest = rest.reduce((a, c) => a + (r.pts[c.key] || 0), 0); r.val.rest = ''; }
    push({ key: 'rest', name: ko('나머지 점수'), desc: rest.map((c) => c.name).join(', ') }, ['rest'], 'rest');
  }
  for (const c of pos) push(c, ['pos'], 'full');
  return out;
}
