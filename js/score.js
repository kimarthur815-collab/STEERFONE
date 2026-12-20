import { LL } from './i18n.js';
// 레이스 끝 점수 합산 (v0.047 사용자 요청: "게임 마지막에 순위(점수가 가장 높음)·순간 최고 속도·가장 멋진 드리프트·
//   부서트린 차(내구도를 많이 깎을수록 점수 업)·리타이어시킨 수·리타이어(마이너스)·내구도 깎인 정도(마이너스) … 마지막에 점수 합산,
//   다 비슷비슷하게 올라가서 긴장감, 점수 합산 1등이 승리")
// 사용자 결정: 순위는 합계의 절반쯤 · 항목마다 모두 같이 올라가다 낮은 사람부터 멈춤 · 1등이 들어오면 15초 안에 들어와야 함 ·
//   더 넣은 항목: 가장 빠른 바퀴·가장 긴 점프·깨끗한 주행
// 순수 JS (게임·테스트가 같이 씀). 점수 값은 임시값 — README '임의로 정한 것'

export const SCORE = {
  endWait: 15, // 맨 처음 차가 결승선을 지난 뒤 이만큼(초) 안에 들어와야 함 (사용자 결정)
  pos: [1000, 700, 450, 250], // 순위 (사용자 결정: 합계의 절반쯤, 가장 큰 항목)
  start: [150, 100, 60, 30], jumpStart: 150, // (v0.051 사용자 결정 '반응 순서대로') 빠른 출발: 반응이 빠른 차례대로, 부정 출발은 빼기 (js/start.js)
  top: { from: 100, k: 2, max: 360 }, // 최고 속도: 시속 100km 넘은 만큼 × 2
  lap: [200, 130, 70, 30], // 가장 빠른 바퀴: 빠른 차례대로
  drift: { minDeg: 10, endDeg: 6, endT: 0.35, minKmh: 30, base: 8, k: 0.1, max: 400, // 한 번 드리프트: (옆으로 미끄러진 각 − 8°) × 속도(m/s) × 초 × 0.1
  // (v0.060 사용자 요청 "드리프트 하는 거에 따라 bad·great·perfect, 잘하면 점수 높게" — 사용자 결정: 점수 + 깔끔함, PERFECT ×2 · GREAT ×1.5 · GOOD ×1 · BAD 0)
  //   끝날 때 쌓인 점수로 GOOD(min 넘게)·GREAT·PERFECT → 각 흔들림(처음 hold초·마지막 lag초 빼고 각의 표준편차)이 steady° 이하면 한 단계 위, sloppy° 넘으면 한 단계 아래 (GOOD~PERFECT, 잰 시간 measure초 밑이면 그대로),
  //   min 넘게 쌓였는데 벽·차에 닿거나 구르거나 복귀하거나 스핀(뒤로 미끄러짐)하면 BAD = 그 드리프트 0점. min 밑은 평가 없이 그대로
    rate: { min: 25, great: 70, perfect: 160, hold: 0.4, lag: 0.4, measure: 0.3, steady: 4, sloppy: 9, mult: { GOOD: 1, GREAT: 1.5, PERFECT: 2, BAD: 0 } } },
  jump: { minT: 0.25, k: 4, max: 300 }, // 가장 긴 점프: 0.25초 넘게 공중에 뜬 동안 간 거리(m) × 4
  // (v0.073 사용자 결정 '지름길 보너스: 줄인 거리만큼, 1m에 2점, 한 판 최대 300점'): 도로(가드레일 + road m) 밖으로 나가 코스 앞쪽에서 다시 들어오면
  //   건너뛴 코스 거리 − 실제로 간 거리 = 줄인 거리 (min m 넘을 때만, 건너뛴 게 코스의 skip배 넘으면 지름길로 안 봄 — 거꾸로 간 것과 헷갈리지 않게). 복귀하면 없던 걸로
  cut: { k: 2, max: 300, min: 10, road: 1.5, skip: 0.45 },
  clean: { k: 300 }, // 깨끗한 주행: 벽·차에 안 부딪히고 달린 가장 긴 거리 ÷ 레이스 거리 × 300
  dealt: { k: 3, max: 500 }, // 부순 정도: 남의 차 내구도를 깎은 % × 3
  kill: 250, // 완전히 부순 차 한 번마다
  taken: { k: 3, max: 300 }, // 깎인 내구도 % × 3 (빼기)
  broken: 150, // 완전히 부서질 때마다 (빼기) — (v0.110 사용자 결정 '부서질 때마다 −150', 예전엔 리타이어 한 번 −400)
  credit: 3, killCredit: 5, // 남의 차와 부딪힌 뒤 이만큼(초) 안에 내 차가 닳은 건 그 차가 깎은 것, 이 안에 완전히 부서지면 그 차가 부순 것
};

// 차 하나의 기록 (그 차를 모는 기기에서 물리 스텝마다 update). 온라인은 pack()으로 방장에게
export class CarStats {
  constructor() { this.reset(); }
  reset() {
    this.top = 0; // 최고 속도 (km/h, 바퀴로 달릴 때)
    this.drift = { pts: 0, sec: 0, deg: 0 }; // 가장 멋진 드리프트
    this.cur = null; // 지금 드리프트 { pts, sec, deg, low }
    this.jump = 0; this.air = null; // 가장 긴 점프 (m), 지금 공중 { x, y, t }
    this.cut = 0; this.cutBest = 0; this.off = null; this.lastS = null; this._cutTp = null; // (v0.073) 지름길로 줄인 거리 합 · 가장 큰 한 번 · 지금 도로 밖 { s0, dist, t0 } · 마지막 도로 위 코스 위치
    this.clean = 0; this.run = 0; // 깨끗한 주행: 가장 긴 거리, 지금 이어지는 거리 (m)
    this.taken = 0; this.hp = 100; // 깎인 내구도 (%, 수리한 건 안 빼 줌)
    this.recv = {}; // 남의 차 id → 그 차 때문에 닳은 %
    this.by = null; this.byT = -1e9; // 마지막으로 부딪힌 남의 차·때
    this.deaths = []; this.deadNow = false; // (v0.110) 완전히 부서진 때마다 { t, by 그 차 때문이면 그 차 id } · 지금 부서져 있나
    this.tp = null; // 복귀 횟수 (복귀하면 깨끗한 주행이 끊김)
    this.react = null; this.jumped = false; // (v0.051) 출발 반응 시간 (초) · 부정 출발
    this.rated = null; // (v0.060) 마지막 드리프트 평가 { n, rate, pts, raw }
    // (v0.057 리플레이) 순간들 (레이스 시간 초): 최고 속도 · 가장 멋진 드리프트 처음·끝 · 가장 긴 점프 내려앉은 때·뜬 시간 · 가장 크게 다친 때·그만큼 · 리타이어 · 부정 출발
    this.ev = { top: null, d0: null, d1: null, jT: null, jAir: 0, big: null, bigD: 0, jumpAt: null, c0: null, c1: null }; // (v0.073 c0·c1: 가장 큰 지름길 나간 때·들어온 때)
    this.hits = []; // 남이 나를 크게 친 것 (큰 차례로 6개) { by, t, d }
    this._t = 0;
    this.done = false;
  }

  // 남의 차(id)와 부딪힘 (t = 레이스 시간)
  contact(id, t) { if (!this.done) { this.by = id; this.byT = t; } }

  update(dt, car, t, track = null) {
    if (this.done) return;
    const out = car.out, grounded = !out || !!out.upright, sp = Math.hypot(car.u || 0, car.v || 0), kmh = sp * 3.6;
    this._t = t;
    // 손상: 줄어든 만큼 (부딪힌 남의 차가 3초 안이면 그 차 몫)
    const hp = car.dmg ? car.dmg.hp : 100, d = this.hp - hp;
    const recent = this.by !== null && t - this.byT <= SCORE.credit;
    if (d > 0) {
      this.taken += d;
      if (recent) this.recv[this.by] = (this.recv[this.by] || 0) + d;
      if (d > this.ev.bigD) { this.ev.bigD = d; this.ev.big = t; }
      if (recent && d >= 2) { this.hits.push({ by: this.by, t, d }); this.hits.sort((a, b) => b.d - a.d); this.hits.length = Math.min(6, this.hits.length); }
    }
    this.hp = hp;
    if (car.dmg && car.dmg.dead) { // (v0.110) 부서져 있는 동안은 아무것도 안 셈 (5초 뒤 새 차로 이어서)
      if (!this.deadNow && !car.canContinue) { // (v0.163 8비트 컨티뉴: 바로 이어서 달리니 부서진 걸로 안 셈)
        this.deadNow = true;
        this.deaths.push({ t, by: this.by !== null && t - this.byT <= SCORE.killCredit ? this.by : null });
        if (this.cur) this._badDrift('hit');
        if (this.run > this.clean) this.clean = this.run;
        this.run = 0; this.air = null; this.off = null; this.lastS = null; this.by = null; this.byT = -1e9;
      }
      return;
    }
    this.deadNow = false;
    if (grounded && kmh > this.top) { this.top = kmh; this.ev.top = t; }
    // 깨끗한 주행: 벽·가드레일·차·나무에 닿거나, 구르거나, 복귀하면 끊김
    const tp = car.teleported || 0;
    const hit = !!car.touched || (car.hit || 0) > 0.5 || (this.tp !== null && tp !== this.tp) || !grounded;
    this.tp = tp;
    if (hit) { if (this.run > this.clean) this.clean = this.run; this.run = 0; } else this.run += sp * dt;
    // 드리프트: 옆으로 10° 넘게 미끄러지며 시속 30km 넘게 — 6° 밑으로 0.35초 지나면 끝, 부딪히면 그 드리프트는 없던 걸로
    const D = SCORE.drift, beta = sp > 1 ? Math.abs(Math.atan2(car.v || 0, Math.abs(car.u || 0))) * (180 / Math.PI) : 0;
    const can = grounded && !hit && kmh > D.minKmh;
    let c = this.cur;
    if (can && beta > D.minDeg) {
      if (!c) { c = this.cur = { pts: 0, sec: 0, deg: 0, low: 0, t0: t, s0: 0, s1: 0, s2: 0 }; this._qh = this._qn = 0; this._qT = 0; }
      c.pts += (beta - D.base) * sp * dt * D.k; c.sec += dt; c.low = 0;
      if (beta > c.deg) c.deg = beta;
      if (c.sec > D.rate.hold) this._wobble(c, beta, dt); // (v0.060) 각 흔들림
      if ((car.u || 0) < -1) this._badDrift('spin'); // 스핀: 차가 뒤로 미끄러짐
    } else if (c) {
      if (hit) this._badDrift('hit'); // (v0.060 예전엔 조용히 없던 걸로 → 이제 BAD)
      else if (!can || beta < D.endDeg || (c.low += dt) > D.endT) this._endDrift();
    }
    if (track) this._cut(car, t, track, sp, dt); // (v0.073 지름길)
    // 점프: 맵 밖에서 바퀴·몸통이 다 땅에서 떨어진 동안 간 거리 (0.25초 넘게)
    const air = !!(out && car.tumble && car.tumble.air); // (v0.096 사용자 결정: 말이 제 능력으로 뛴 것도 '가장 긴 점프'에 셈)
    if (air) { if (!this.air) this.air = { x: car.x, y: car.y, t: 0 }; else this.air.t += dt; }
    else if (this.air) {
      const L = Math.hypot(car.x - this.air.x, car.y - this.air.y);
      if (this.air.t >= SCORE.jump.minT && L > this.jump) { this.jump = L; this.ev.jT = t; this.ev.jAir = this.air.t; }
      this.air = null;
    }
  }

  // (v0.073) 지름길: 도로 밖으로 나간 코스 위치 s0부터 실제로 간 거리를 재다가, 도로로 들어온 코스 위치가 앞쪽이면 줄인 만큼 더함
  _cut(car, t, track, sp, dt) {
    const C = SCORE.cut, L = track.length, tp = car.teleported || 0;
    if (this._cutTp !== null && tp !== this._cutTp) { this.off = null; this.lastS = null; } // 복귀(R·떨어져 돌아옴)는 지름길 아님
    this._cutTp = tp;
    if (Math.abs(car.trackD || 0) < track.wallHalf + C.road) {
      if (this.off) {
        const skip = (car.trackS - this.off.s0 + L) % L, saved = skip - this.off.dist;
        if (skip < L * C.skip && saved > C.min) {
          this.cut += saved;
          if (saved > this.cutBest) { this.cutBest = saved; this.ev.c0 = this.off.t0; this.ev.c1 = t; }
        }
        this.off = null;
      }
      this.lastS = car.trackS;
    } else if (this.lastS !== null) {
      if (!this.off) this.off = { s0: this.lastS, dist: 0, t0: t };
      this.off.dist += sp * dt;
    }
  }

  // 각 흔들림: lag초 늦게 쌓음 (끝날 때 각이 줄어드는 마지막 lag초는 안 셈) — 고리 버퍼 하나를 계속 씀
  _wobble(c, beta, dt) {
    const q = this._q || (this._q = new Float32Array(2 * 512)), N = 512;
    let i = (this._qh + this._qn) % N;
    if (this._qn === N) { this._pop(c); i = (this._qh + this._qn) % N; }
    q[2 * i] = beta; q[2 * i + 1] = dt; this._qn++; this._qT += dt;
    while (this._qn > 0 && this._qT - q[2 * this._qh + 1] >= SCORE.drift.rate.lag) this._pop(c);
  }
  _pop(c) {
    const q = this._q, b = q[2 * this._qh], w = q[2 * this._qh + 1];
    c.s0 += w; c.s1 += b * w; c.s2 += b * b * w;
    this._qT -= w; this._qh = (this._qh + 1) % 512; this._qn--;
  }

  _endDrift() {
    const c = this.cur;
    this.cur = null;
    if (!c) return;
    const rate = driftRate(c), pts = c.pts * (rate ? SCORE.drift.rate.mult[rate] : 1);
    if (rate) this._rated(rate, pts, c.pts);
    if (pts > this.drift.pts) { this.drift = { pts, sec: c.sec, deg: c.deg, rate, raw: c.pts }; this.ev.d0 = c.t0; this.ev.d1 = this._t; }
  }
  // 드리프트 실패 (부딪힘·구름·복귀·스핀): 조금만 했으면 그냥 없던 걸로, 많이 했으면 BAD
  _badDrift(why) {
    const c = this.cur;
    this.cur = null;
    if (c && c.pts >= SCORE.drift.rate.min) this._rated('BAD', 0, c.pts, why);
  }
  // 화면에 띄울 평가 (main.js가 n이 바뀌면 띄움)
  _rated(rate, pts, raw, why = null) { this.rated = { n: (this.rated ? this.rated.n : 0) + 1, rate, pts, raw, why }; }

  // 완주·레이스 끝: 이어지던 것 마무리하고 더는 안 셈
  finish() {
    if (this.done) return;
    if (this.cur) this._endDrift();
    if (this.run > this.clean) this.clean = this.run;
    this.run = 0;
    this.done = true;
  }

  // 방장에게 보낼 것 (짧게)
  pack() {
    const r1 = (v) => Math.round(v * 10) / 10;
    const recv = {};
    for (const k in this.recv) recv[k] = r1(this.recv[k]);
    return { cut: r1(this.cut), top: r1(this.top), drift: { pts: r1(this.drift.pts), sec: r1(this.drift.sec), deg: Math.round(this.drift.deg), rate: this.drift.rate || null }, jump: r1(this.jump), clean: Math.round(this.clean), taken: r1(this.taken), recv, deaths: this.deaths.map((d) => ({ t: Math.round(d.t * 100) / 100, by: d.by })),
      react: this.react == null ? null : Math.round(this.react * 1000) / 1000, jumped: this.jumped,
      ev: Object.fromEntries(Object.entries(this.ev).map(([k, v]) => [k, v === null ? null : Math.round(v * 100) / 100])), hits: this.hits.map((h) => ({ by: h.by, t: Math.round(h.t * 100) / 100, d: r1(h.d) })) };
  }
}

// (v0.060) 드리프트 평가: 쌓인 점수 단계 ± 고르게 (평가 없으면 null)
export function driftRate(c) {
  const R = SCORE.drift.rate;
  if (!c || c.pts < R.min) return null;
  let k = c.pts >= R.perfect ? 2 : c.pts >= R.great ? 1 : 0;
  const w = driftWobble(c);
  if (w !== null) { if (w <= R.steady) k++; else if (w > R.sloppy) k--; }
  return ['GOOD', 'GREAT', 'PERFECT'][Math.max(0, Math.min(2, k))];
}
// 각 흔들림 (표준편차 °) — 잰 시간이 짧으면 null
export function driftWobble(c) {
  if (!c || !(c.s0 >= SCORE.drift.rate.measure)) return null;
  const m = c.s1 / c.s0;
  return Math.sqrt(Math.max(0, c.s2 / c.s0 - m * m));
}

// 항목 (발표 차례: 비슷하게 쌓이는 것부터 → 빼기 → 마지막에 가장 큰 순위)
export const CATS = [
  { key: 'start', name: LL('빠른 출발', 'Quick start'), desc: LL('불이 다 꺼진 뒤 가속을 누르기까지 걸린 시간 (빠른 차례대로)', 'Time from lights out to pressing gas (fastest first)') }, // (v0.051)
  { key: 'top', name: LL('최고 속도', 'Top speed'), desc: LL('레이스 중 가장 빨랐던 순간', 'Fastest moment of the race') },
  { key: 'lap', name: LL('가장 빠른 바퀴', 'Fastest lap'), desc: LL('한 바퀴를 가장 빨리 돈 기록', 'Best single lap time') },
  { key: 'drift', name: LL('가장 멋진 드리프트', 'Best drift'), desc: LL('한 번에 가장 길고 크게 미끄러진 드리프트', 'Longest, widest single drift') },
  { key: 'jump', name: LL('가장 긴 점프', 'Longest jump'), desc: LL('공중에 떠서 날아간 거리', 'Distance flown through the air') },
  { key: 'cut', name: LL('지름길', 'Shortcuts'), desc: LL('도로 밖으로 질러가서 줄인 거리 (1m에 2점)', 'Distance saved by cutting off-road (2 pts per m)') }, // (v0.073)
  { key: 'clean', name: LL('깨끗한 주행', 'Clean driving'), desc: LL('벽·차에 안 부딪히고 달린 가장 긴 거리', 'Longest stretch without hitting walls or cars') },
  { key: 'dealt', name: LL('부순 정도', 'Damage dealt'), desc: LL('다른 차 내구도를 깎은 만큼', 'Durability knocked off other cars') },
  { key: 'kills', name: LL('완전히 부순 차', 'Wrecks'), desc: LL('내가 부딪혀 완전히 부서진 차', 'Cars you wrecked completely') },
  { key: 'jumpst', name: LL('부정 출발', 'False start'), desc: LL('불이 꺼지기 전에 출발하면 빼요', 'Minus points for going before lights out'), minus: true }, // (v0.051)
  { key: 'taken', name: LL('깎인 내구도', 'Damage taken'), desc: LL('내 차가 닳은 만큼 빼요', 'Minus points for wear on your ride'), minus: true },
  { key: 'broken', name: LL('리타이어', 'Retired'), desc: LL('리타이어할 때마다 빼요', 'Minus points for each retirement'), minus: true }, // (v0.110)
  { key: 'pos', name: LL('순위', 'Position'), desc: LL('결승선을 지난 차례 (못 들어온 차는 그때 달리던 차례)', 'Finishing order (unfinished cars by their running order)'), big: true },
];

const fmtLap = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

// 별명 (v0.112 사용자 요청 "몇 위인지 한번에 공개할 때 1위나 2위나 밑에 최고의 점프 그런 거 달아주게, 1위 못해도 안 속상하게"): 점수엔 안 들어가고 마지막에 이름 밑에 붙음
//   v = 클수록 좋은 값 (해당 없으면 null) — 모두 가운데 가장 큰 차만 그 별명을 받을 수 있음 · show = 같이 보일 기록 · 위에 있을수록 먼저 줌 (한 차가 여럿에서 가장 좋을 때)
//   하나도 가장 좋은 게 없으면 둘째로 잘한 것('점프 2위'), 그것도 없으면 '끝까지 달림'
const TITLES = [
  { key: 'kills', name: LL('최고의 파괴력', 'Top destroyer'), two: LL('파괴력', 'Destroyer'), v: (x) => x.kills || null, show: (x) => LL(`${x.kills}대 완전히 부숨`, `${x.kills} wrecked`) },
  { key: 'jump', name: LL('최고의 점프', 'Top jumper'), two: LL('점프', 'Jumper'), v: (x) => (x.st.jump >= 8 ? x.st.jump : null), show: (x) => `${Math.round(x.st.jump)}m` },
  { key: 'drift', name: LL('최고의 드리프트', 'Drift king'), two: LL('드리프트', 'Drifter'), v: (x) => (x.st.drift.pts >= SCORE.drift.rate.min ? x.st.drift.pts : null), show: (x) => LL(`${x.st.drift.sec.toFixed(1)}초 · ${Math.round(x.st.drift.deg)}°`, `${x.st.drift.sec.toFixed(1)}s · ${Math.round(x.st.drift.deg)}°`) },
  { key: 'start', name: LL('최고의 출발', 'Best start'), two: LL('출발', 'Starter'), v: (x) => (x.st.react != null && !x.st.jumped ? -x.st.react : null), show: (x) => LL(`${x.st.react.toFixed(3)}초`, `${x.st.react.toFixed(3)}s`) },
  { key: 'cut', name: LL('최고의 지름길', 'Shortcut master'), two: LL('지름길', 'Shortcuts'), v: (x) => (x.st.cut >= SCORE.cut.min ? x.st.cut : null), show: (x) => LL(`${Math.round(x.st.cut)}m 줄임`, `${Math.round(x.st.cut)}m saved`) },
  { key: 'top', name: LL('최고 속도', 'Top speed'), two: LL('속도', 'Speedster'), v: (x) => (x.st.top > SCORE.top.from ? x.st.top : null), show: (x) => LL(`시속 ${Math.round(x.st.top)}km`, `${Math.round(x.st.top)} km/h`) },
  { key: 'lap', name: LL('최고의 한 바퀴', 'Best lap'), two: LL('한 바퀴', 'Lap'), v: (x) => (x.e.best != null ? -x.e.best : null), show: (x) => fmtLap(x.e.best) },
  { key: 'back', name: LL('최고의 오뚝이', 'Comeback kid'), v: (x) => (x.st.deaths || []).length || null, show: (x) => LL(`${x.st.deaths.length}번 부서져도 다시 달림`, `Wrecked ${x.st.deaths.length}× and kept going`) },
  { key: 'dealt', name: LL('최고의 몸싸움', 'Top bruiser'), two: LL('몸싸움', 'Bruiser'), v: (x) => (x.dealt >= 15 ? x.dealt : null), show: (x) => LL(`내구도 ${Math.round(x.dealt)}% 깎음`, `Dealt ${Math.round(x.dealt)}% damage`) },
  { key: 'clean', name: LL('최고의 모범 운전', 'Model driver'), two: LL('모범 운전', 'Clean driver'), v: (x) => (x.st.clean >= 200 ? x.st.clean : null), show: (x) => LL(`안 부딪히고 ${x.st.clean >= 1000 ? `${(x.st.clean / 1000).toFixed(1)}km` : `${Math.round(x.st.clean)}m`}`, `${x.st.clean >= 1000 ? `${(x.st.clean / 1000).toFixed(1)}km` : `${Math.round(x.st.clean)}m`} without a hit`) },
  { key: 'safe', name: LL('가장 멀쩡함', 'Least scratched'), v: (x) => (x.st.taken != null && x.st.taken < 60 && !(x.st.deaths || []).length ? -x.st.taken : null), show: (x) => LL(`내구도 ${Math.round(x.st.taken)}%만 깎임`, `Only ${Math.round(x.st.taken)}% damage`) },
  { key: 'tough', name: LL('최고의 맷집', 'Toughest'), v: (x) => (x.st.taken >= 40 ? x.st.taken : null), show: (x) => LL(`내구도 ${Math.round(x.st.taken)}% 맞고도 달림`, `Took ${Math.round(x.st.taken)}% damage and kept going`) },
  { key: 'first', name: LL('가장 먼저 완주', 'First to finish'), v: (x) => (x.e.finished && x.e.order === 1 ? 1 : null), show: () => '' },
];
// list: [{ e: entries 하나, st: 그 기록, dealt, kills }] → 같은 차례로 [{ key, name, val }] (별명은 서로 다름)
export function giveTitles(list) {
  const out = list.map(() => null), n = list.length, left = [];
  for (const T of TITLES) {
    const vs = list.map((x) => T.v(x)), ord = [...vs.keys()].filter((k) => vs[k] !== null).sort((a, b) => vs[b] - vs[a] || (out[a] ? 1 : 0) - (out[b] ? 1 : 0) || list[a].e.order - list[b].e.order);
    if (!ord.length) continue;
    const k = ord[0]; // (똑같이 가장 좋으면 아직 별명 없는 차 먼저)
    if (!out[k]) out[k] = { key: T.key, name: T.name, val: T.show(list[k]) };
    if (ord.length > 1 && T.two) left.push([T, ord[1]]);
  }
  for (let k = 0; k < n; k++) {
    if (out[k]) continue;
    const s = left.find(([, j]) => j === k);
    out[k] = s ? { key: `${s[0].key}2`, name: LL(`${s[0].two} 2위`, `${s[0].two} runner-up`), val: s[0].show(list[k]) } : { key: 'heart', name: list[k].e.finished ? LL('끝까지 완주', 'Went the distance') : LL('끝까지 달림', 'Never gave up'), val: '' };
  }
  return out;
}

// entries: [{ id, name, num, color, order(최종 순위 1부터), finished, best(가장 빠른 바퀴 초|null), stats: pack() 모양 }]
// raceLen: 레이스 전체 거리 (m). 돌려줌: { cats: [{ key, name, desc, minus, big }], rows: [{ id, …, pts: { key: 점수 }, val: { key: 보이는 값 }, total, rank }], winner }
export function scoreRace(entries, raceLen) {
  const S = SCORE, n = entries.length;
  // 남의 차를 깎은 % · 완전히 부순 수: 당한 차의 기록에서 모음
  const dealt = {}, kills = {};
  for (const e of entries) {
    const st = e.stats || {};
    for (const by in st.recv || {}) dealt[by] = (dealt[by] || 0) + st.recv[by];
    for (const d of st.deaths || []) if (d.by) kills[d.by] = (kills[d.by] || 0) + 1;
  }
  const laps = entries.filter((e) => e.best != null).sort((a, b) => a.best - b.best);
  const reacts = entries.filter((e) => e.stats && e.stats.react != null && !e.stats.jumped).sort((a, b) => a.stats.react - b.stats.react); // (v0.051)
  const none = { top: 0, drift: { pts: 0, sec: 0, deg: 0 }, jump: 0, cut: 0, clean: 0, taken: 0 };
  const titles = giveTitles(entries.map((e) => ({ e, st: e.stats || { ...none, taken: null }, dealt: dealt[e.id] || 0, kills: kills[e.id] || 0 }))); // (v0.112 · 기록을 못 받은 차는 '가장 멀쩡함'에서 빠짐)
  const rows = entries.map((e, k) => {
    const st = e.stats || none;
    const pts = {}, val = {};
    const ri = reacts.indexOf(e); // (v0.051 빠른 출발·부정 출발)
    pts.start = ri >= 0 ? S.start[ri] ?? 0 : 0;
    val.start = st.jumped ? LL('부정 출발', 'False start') : st.react != null ? LL(`${st.react.toFixed(3)}초`, `${st.react.toFixed(3)}s`) : LL('기록 없음', 'No time');
    pts.jumpst = st.jumped ? -S.jumpStart : 0;
    val.jumpst = st.jumped ? LL('부정 출발', 'False start') : LL('없음', 'None');
    pts.top = Math.min(S.top.max, Math.max(0, Math.round((st.top - S.top.from) * S.top.k)));
    val.top = LL(`시속 ${Math.round(st.top)}km`, `${Math.round(st.top)} km/h`);
    const li = laps.indexOf(e);
    pts.lap = li >= 0 ? S.lap[li] ?? 0 : 0;
    val.lap = e.best != null ? fmtLap(e.best) : LL('기록 없음', 'No time');
    pts.drift = Math.min(S.drift.max, Math.round(st.drift.pts));
    val.drift = st.drift.pts > 0 ? LL(`${st.drift.rate ? `${st.drift.rate} · ` : ''}${st.drift.sec.toFixed(1)}초 · ${Math.round(st.drift.deg)}°`, `${st.drift.rate ? `${st.drift.rate} · ` : ''}${st.drift.sec.toFixed(1)}s · ${Math.round(st.drift.deg)}°`) : LL('없음', 'None');
    pts.jump = Math.min(S.jump.max, Math.round(st.jump * S.jump.k));
    val.jump = st.jump > 0 ? `${Math.round(st.jump)}m` : LL('없음', 'None');
    pts.cut = Math.min(S.cut.max, Math.round((st.cut || 0) * S.cut.k)); // (v0.073)
    val.cut = st.cut > 0 ? LL(`${Math.round(st.cut)}m 줄임`, `${Math.round(st.cut)}m saved`) : LL('없음', 'None');
    pts.clean = Math.round(S.clean.k * Math.min(1, raceLen > 0 ? st.clean / raceLen : 0));
    val.clean = st.clean >= 1000 ? `${(st.clean / 1000).toFixed(1)}km` : `${Math.round(st.clean)}m`;
    const dl = dealt[e.id] || 0;
    pts.dealt = Math.min(S.dealt.max, Math.round(dl * S.dealt.k));
    val.dealt = `${Math.round(dl)}%`;
    const kl = kills[e.id] || 0;
    pts.kills = kl * S.kill;
    val.kills = LL(`${kl}대`, `${kl}`);
    pts.taken = -Math.min(S.taken.max, Math.round(st.taken * S.taken.k)) || 0;
    val.taken = `${Math.round(st.taken)}%`;
    const bk = (st.deaths || []).length;
    pts.broken = -bk * S.broken || 0;
    val.broken = LL(`${bk}번`, `${bk}×`);
    pts.pos = S.pos[e.order - 1] ?? 0;
    val.pos = LL(`${e.order}위`, `P${e.order}`);
    let total = 0;
    for (const c of CATS) total += pts[c.key];
    // (v0.057 리플레이) 그 차의 순간들 + 들어온 때·가장 빠른 바퀴가 끝난 때·부서진 때들·남이 나를 크게 친 것
    const ev = { ...(st.ev || {}), hits: st.hits || [], deaths: st.deaths || [], fin: e.finT ?? null, bestAt: e.bestAt ?? null };
    return { id: e.id, name: e.name, num: e.num, color: e.color, order: e.order, fin: e.finished ? LL('완주', 'Finished') : LL('못 들어옴', 'DNF'), pts, val, total, ev, title: titles[k] };
  });
  // 합계 순 (같으면 순위가 앞선 차)
  const ranked = rows.slice().sort((a, b) => b.total - a.total || a.order - b.order);
  ranked.forEach((r, k) => { r.rank = k + 1; });
  return { cats: CATS.map(({ key, name, desc, minus, big }) => ({ key, name, desc, minus: !!minus, big: !!big })), rows, winner: ranked[0] ? ranked[0].id : null, n };
}

// 발표 순서표: 점수가 모두 0인 항목은 건너뜀 (순위는 늘). 항목마다 { key, 항목 정보, 끝난 뒤 합계 }
export function revealPlan(res) {
  const plan = [];
  const run = Object.fromEntries(res.rows.map((r) => [r.id, (res.base && res.base[r.id]) || 0])); // (v0.141 base: 그랑프리 지난 맵까지 점수)
  for (const c of res.cats) {
    const any = res.rows.some((r) => r.pts[c.key] !== 0);
    if (!any && c.key !== 'pos') continue;
    for (const r of res.rows) run[r.id] += r.pts[c.key];
    plan.push({ ...c, after: { ...run } });
  }
  return plan;
}
