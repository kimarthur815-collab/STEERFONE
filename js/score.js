// 레이스 끝 점수 합산 (v0.047 사용자 요청: "게임 마지막에 순위(점수가 가장 높음)·순간 최고 속도·가장 멋진 드리프트·
//   부서트린 차(내구도를 많이 깎을수록 점수 업)·리타이어시킨 수·리타이어(마이너스)·내구도 깎인 정도(마이너스) … 마지막에 점수 합산,
//   다 비슷비슷하게 올라가서 긴장감, 점수 합산 1등이 승리")
// 사용자 결정: 순위가 가장 큰 항목 (처음엔 합계의 절반쯤 → v0.207 그 반) · 항목마다 모두 같이 올라가다 낮은 사람부터 멈춤 · 1등이 들어오면 15초 안에 들어와야 함 ·
//   더 넣은 항목: 가장 빠른 바퀴·가장 긴 점프·깨끗한 주행
// 순수 JS (게임·테스트가 같이 씀). 점수 값은 임시값 — README '임의로 정한 것'
import { ko, clock } from './ko.js';

export const SCORE = {
  endWait: 15, // 맨 처음 차가 결승선을 지난 뒤 이만큼(초) 안에 들어와야 함 (사용자 결정)
  // (v0.238 사용자가 고른 2번) 1위 500 → 650: 필살기로 남을 부순 점수가 커져서 1등으로 들어와도 셋 중 한 번(169판 중 54판)은 우승을 놓쳤음 → 다섯 판에 한 번쯤. 결승선을 못 넘은 차는 순위 점수가 없고 우승도 못 함
  pos: [650, 350, 225, 125], // 순위 (가장 큰 항목. v0.207 사용자 "순위점수 반으로": 1000·700·450·250이었는데, 먼저 들어온 차가 점수에서 거의 안 져서 발표가 싱거웠음)
  start: [150, 100, 60, 30], jumpStart: 150, // (v0.051 사용자 결정 '반응 순서대로') 빠른 출발: 반응이 빠른 차례대로, 부정 출발은 빼기 (js/start.js)
  top: { from: 100, k: 2, max: 360 }, // 최고 속도: 시속 100km 넘은 만큼 × 2 (v0.251 필살기와 로봇 팔로 낸 빠르기는 안 셈: RC카는 시속 400km로 폭주해서 이 항목만으로 남보다 150점을, 클래식은 앞차에 끌려가서 70점을 더 받았음)
  lap: [200, 130, 70, 30], // 가장 빠른 바퀴: 빠른 차례대로
  drift: { minDeg: 10, endDeg: 6, endT: 0.35, minKmh: 30, base: 8, k: 0.05, max: 400, // 한 번 드리프트: (옆으로 미끄러진 각 − 8°) × 속도(m/s) × 초 × 0.05 (v0.209 누르는 동안 버티게 바뀌어 길게 하기 쉬워진 만큼 0.1 → 0.05)
  // (v0.060 사용자 요청 "드리프트 하는 거에 따라 bad·great·perfect, 잘하면 점수 높게" — 사용자 결정: 점수 + 깔끔함, PERFECT ×2 · GREAT ×1.5 · GOOD ×1 · BAD 0)
  // (v0.235 사용자 "드리프트 퍼펙트가 너무 쉽게 나오고") 이제 굽이를 얼마나 미끄러지며 돌았나를 봄: turn = 도는 쪽으로 길이 굽은 각 (곧은 길에서 왼쪽 오른쪽으로 흔드는 건 0)
  //   GOOD min점 · GREAT great점 + 굽이 turn[0]° · PERFECT perfect점 + 굽이 turn[1]° + 평균 각 deep° (굽이 하나를 깊게 끝까지). 각 흔들림(처음 hold초·마지막 lag초 빼고 각의 표준편차)이 sloppy° 넘으면 한 단계 아래 (잰 시간 measure초 밑이면 그대로)
  //   예전(v0.210)엔 1초쯤이면 GREAT, 고르게 잡으면 한 단계 위여서 — 드리프트는 저절로 고르게 버티니 — 대충 1.2초만 미끄러져도 PERFECT였음
  //   BAD(0점)는 사용자 결정 '세게 박거나 뒤집혔을 때만': 벽에 초속 hard m 넘게 · 한 번에 내구도 hurt% 넘게 닳음 · 구름 · 복귀. 살짝 스치면 이어지고, 끝날 때 한 단계만 내려감
    rate: { min: 6, great: 28, perfect: 60, turn: [30, 80], deep: 26, hold: 0.4, lag: 0.4, measure: 0.7, sloppy: 9, hard: 5, hurt: 1, mult: { GOOD: 1, GREAT: 1.5, PERFECT: 2, BAD: 0 } } },
  jump: { minT: 0.25, k: 4, max: 300 }, // 가장 긴 점프: 0.25초 넘게 공중에 뜬 동안 간 거리(m) × 4
  // (v0.073 사용자 결정 '지름길 보너스: 줄인 거리만큼, 1m에 2점, 한 판 최대 300점'): 도로(가드레일 + road m) 밖으로 나가 코스 앞쪽에서 다시 들어오면
  //   건너뛴 코스 거리 − 실제로 간 거리 = 줄인 거리 (min m 넘을 때만, 건너뛴 게 코스의 skip배 넘으면 지름길로 안 봄 — 거꾸로 간 것과 헷갈리지 않게). 복귀하면 없던 걸로
  cut: { k: 2, max: 300, min: 10, road: 1.5, skip: 0.45 },
  clean: { k: 300 }, // 깨끗한 주행: 벽·차에 안 부딪히고 달린 가장 긴 거리 ÷ 레이스 거리 × 300
  dealt: { k: 3, max: 500 }, // 방해한 정도: 남의 차 내구도를 깎은 % × 3
  pest: 40, // + 부수지 않고 방해한 한 번마다 (v0.251 탈것 뺏기 · 잔상으로 느리게 하기 · 얼음에 미끄러뜨리기 — 마라토너와 썰매는 남을 못 부숴서 이 항목이 늘 0점이었음)
  kill: 250, // 완전히 부순 차 한 번마다
  taken: { k: 3, max: 300 }, // 깎인 내구도 % × 3 (빼기)
  broken: 150, // 완전히 부서질 때마다 (빼기) — (v0.110 사용자 결정 '부서질 때마다 −150', 예전엔 리타이어 한 번 −400)
  credit: 3, killCredit: 5, // 남의 차와 부딪힌 뒤 이만큼(초) 안에 내 차가 닳은 건 그 차가 깎은 것, 이 안에 완전히 부서지면 그 차가 부순 것
};

// 차 하나의 기록 (그 차를 모는 기기에서 물리 스텝마다 update). 온라인은 pack()으로 방장에게
export class CarStats {
  constructor() { this.reset(); }
  reset() {
    this.top = 0; this.pull = 0; // 최고 속도 (km/h, 바퀴로 제 힘으로 달릴 때) · 끌려가서 빨라진 것이 가라앉는 초
    this.drift = { pts: 0, sec: 0, deg: 0 }; // 가장 멋진 드리프트
    this.cur = null; // 지금 드리프트 { pts, sec, deg, low }
    this.jump = 0; this.air = null; // 가장 긴 점프 (m), 지금 공중 { x, y, t }
    this.cut = 0; this.cutBest = 0; this.off = null; this.lastS = null; this._cutTp = null; // (v0.073) 지름길로 줄인 거리 합 · 가장 큰 한 번 · 지금 도로 밖 { s0, dist, t0 } · 마지막 도로 위 코스 위치
    this.clean = 0; this.run = 0; // 깨끗한 주행: 가장 긴 거리, 지금 이어지는 거리 (m)
    this.taken = 0; this.hp = 100; // 깎인 내구도 (%, 수리한 건 안 빼 줌)
    this.recv = {}; // 남의 차 id → 그 차 때문에 닳은 %
    this.pest = {}; // (v0.251) 남의 차 id → 그 차가 부수지 않고 나를 방해한 횟수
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

  // (v0.251) 닳지는 않았지만 남의 차(id)에게 당함: 탈것을 뺏김 · 잔상에 느려짐 · 얼음에 미끄러짐
  bother(id) { if (this.done || this.deadNow || id == null) return; this.pest[id] = (this.pest[id] || 0) + 1; this.hits.push({ by: id, t: this._t, d: 3 }); this.hits.sort((a, b) => b.d - a.d); this.hits.length = Math.min(6, this.hits.length); } // (hits: 리플레이가 그 순간을 보여 줌)

  // (v0.251) 제 힘으로 달린 빠르기가 아님: 필살기를 쓰는 동안 · 로봇 팔에 끌려가는 동안과 그 뒤 2초 (놓은 뒤에도 한참 빠름)
  _thrust(car, dt) { if ((car.arm && car.arm.ph === 1) || car.slingT > 0) this.pull = 2; else if (this.pull > 0) this.pull -= dt; return this.pull > 0 || !!(car.ult && car.ult.t > 0) || !!(car.volt || car.raid || car.bomb); }

  update(dt, car, t, track = null) {
    if (this.done) return;
    const out = car.out, grounded = !out || !!out.upright, sp = Math.hypot(car.u || 0, car.v || 0), kmh = sp * 3.6;
    this._t = t;
    // 손상: 줄어든 만큼 (부딪힌 남의 차가 3초 안이면 그 차 몫)
    const hp = car.dmg ? car.dmg.hp : 100, d = this.hp - hp;
    const recent = this.by !== null && t - this.byT <= SCORE.credit, self = !!(car.dmg && car.dmg.self); // (self: 배터리 과충전으로 스스로 터짐 — 받은 피해도 리타이어도 아님)
    if (d > 0 && !self) {
      this.taken += d;
      if (recent) this.recv[this.by] = (this.recv[this.by] || 0) + d;
      if (d > this.ev.bigD) { this.ev.bigD = d; this.ev.big = t; }
      if (recent && d >= 2) { this.hits.push({ by: this.by, t, d }); this.hits.sort((a, b) => b.d - a.d); this.hits.length = Math.min(6, this.hits.length); }
    }
    this.hp = hp;
    if (car.dmg && car.dmg.dead) { // (v0.110) 부서져 있는 동안은 아무것도 안 셈 (5초 뒤 새 차로 이어서)
      if (!this.deadNow && !car.canContinue) { // (v0.163 8비트 컨티뉴: 바로 이어서 달리니 부서진 걸로 안 셈)
        this.deadNow = true;
        if (!self) this.deaths.push({ t, by: this.by !== null && t - this.byT <= SCORE.killCredit ? this.by : null });
        if (this.cur) this._badDrift();
        if (this.run > this.clean) this.clean = this.run;
        this.run = 0; this.air = null; this.off = null; this.lastS = null; this.by = null; this.byT = -1e9;
      }
      return;
    }
    this.deadNow = false;
    const own = !this._thrust(car, dt); if (grounded && own && kmh > this.top) { this.top = kmh; this.ev.top = t; }
    // 깨끗한 주행: 벽·가드레일·차·나무에 닿거나, 구르거나, 복귀하면 끊김
    const tp = car.teleported || 0;
    const lost = (this.tp !== null && tp !== this.tp) || !grounded, hit = !!car.touched || (car.hit || 0) > 0.5 || lost;
    this.tp = tp;
    if (hit) { if (this.run > this.clean) this.clean = this.run; this.run = 0; } else this.run += sp * dt;
    // 드리프트: 옆으로 10° 넘게 미끄러지며 시속 30km 넘게 — 6° 밑으로 0.35초 지나면 끝, 세게 박으면 BAD
    const D = SCORE.drift, crash = lost || (car.hit || 0) > D.rate.hard || d >= D.rate.hurt, beta = sp > 1 ? Math.abs(Math.atan2(car.v || 0, Math.abs(car.u || 0))) * (180 / Math.PI) : 0;
    const can = !crash && kmh > D.minKmh && !(car.sky > 0.15); // (v0.235 하늘을 나는 썰매가 옆으로 흐르는 건 드리프트가 아님)
    let c = this.cur;
    if (c && hit) c.scrape = true;
    if (can && beta > D.minDeg) {
      if (!c) { c = this.cur = { pts: 0, sec: 0, deg: 0, sum: 0, turn: track && track.tx ? 0 : null, low: 0, t0: t, s0: 0, s1: 0, s2: 0 }; this._qh = this._qn = 0; this._qT = 0; this._rh = null; }
      c.pts += (beta - D.base) * sp * dt * D.k; c.sec += dt; c.sum += beta * dt; c.low = 0; if (c.turn !== null) this._turn(c, car, track);
      if (beta > c.deg) c.deg = beta;
      if (c.sec > D.rate.hold) this._wobble(c, beta, dt); // (v0.060) 각 흔들림
      if ((car.u || 0) < -1) { c.scrape = true; this._endDrift(); } // 스핀(차가 뒤로 미끄러짐): 거기까지만 치고 한 단계 아래
    } else if (c) {
      if (crash) this._badDrift();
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

  // (v0.235) 미끄러지며 돈 굽이: 차가 도는 쪽으로 길이 굽은 만큼만 (반대로 미끄러지는 동안 굽은 건 뺌)
  _turn(c, car, track) {
    const i = car.hint; if (!(i >= 0)) return; const h = Math.atan2(track.ty[i], track.tx[i]), was = this._rh; this._rh = h; if (was === null) return;
    const d = (h - was - Math.round((h - was) / (2 * Math.PI)) * 2 * Math.PI) * (180 / Math.PI); if (d && Math.abs(d) < 25) c.turn += car.v < 0 ? d : -d;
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
    if (rate) this._rated(rate, pts, c.pts, c.turn || 0);
    if (pts > this.drift.pts) { this.drift = { pts, sec: c.sec, deg: c.deg, rate, raw: c.pts }; this.ev.d0 = c.t0; this.ev.d1 = this._t; }
  }
  // 드리프트 실패 (세게 박음·구름·복귀): 조금만 했으면 그냥 없던 걸로, min 넘게 했으면 BAD
  _badDrift() {
    const c = this.cur;
    this.cur = null;
    if (c && c.pts >= SCORE.drift.rate.min) this._rated('BAD', 0, c.pts);
  }
  // 화면에 띄울 평가 (main.js가 n이 바뀌면 띄움)
  _rated(rate, pts, raw, turn = 0) { this.rated = { n: (this.rated ? this.rated.n : 0) + 1, rate, pts, raw, turn: Math.max(0, turn) }; } // (turn: 미끄러지며 돈 굽이 ° — 필살기 게이지는 이만큼 참)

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
    return { cut: r1(this.cut), top: r1(this.top), drift: { pts: r1(this.drift.pts), sec: r1(this.drift.sec), deg: Math.round(this.drift.deg), rate: this.drift.rate || null }, jump: r1(this.jump), clean: Math.round(this.clean), taken: r1(this.taken), recv, pest: { ...this.pest }, deaths: this.deaths.map((d) => ({ t: Math.round(d.t * 100) / 100, by: d.by })),
      react: this.react == null ? null : Math.round(this.react * 1000) / 1000, jumped: this.jumped,
      ev: Object.fromEntries(Object.entries(this.ev).map(([k, v]) => [k, v === null ? null : Math.round(v * 100) / 100])), hits: this.hits.map((h) => ({ by: h.by, t: Math.round(h.t * 100) / 100, d: r1(h.d) })) };
  }
}

// (v0.060 · v0.235) 드리프트 평가: 단계(점수 + 돈 굽이 + 깊이) − 흔들림 − 스침 (평가 없으면 null)
export function driftRate(c) {
  const k = driftLevel(c); if (k < 0) return null; const w = driftWobble(c);
  return ['GOOD', 'GREAT', 'PERFECT'][Math.max(0, k - (w !== null && w > SCORE.drift.rate.sloppy ? 1 : 0) - (c.scrape ? 1 : 0))];
}
// 단계: −1 아직 · 0 GOOD · 1 GREAT · 2 PERFECT (turn이 null이면 길을 모르는 것 — 시험)
export function driftLevel(c) {
  const R = SCORE.drift.rate; if (!c || c.pts < R.min) return -1; const t = c.turn ?? 1e9;
  return c.pts >= R.perfect && t >= R.turn[1] && c.sum >= R.deep * c.sec ? 2 : c.pts >= R.great && t >= R.turn[0] ? 1 : 0;
}
// 다음 단계까지 간 정도 (화면의 막대 0~1): 셋으로 나눠 GOOD · GREAT · PERFECT
export function driftGrow(c) {
  const R = SCORE.drift.rate, k = driftLevel(c), t = c ? c.turn ?? 1e9 : 0, f = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a))); if (!c) return 0;
  return (k < 0 ? f(c.pts, 0, R.min) : k === 0 ? 1 + 0.98 * Math.min(f(c.pts, R.min, R.great), f(t, 0, R.turn[0])) : k === 1 ? 2 + 0.98 * Math.min(f(c.pts, R.great, R.perfect), f(t, R.turn[0], R.turn[1])) : 3) / 3;
}
// 각 흔들림 (표준편차 °) — 잰 시간이 짧으면 null
export function driftWobble(c) {
  if (!c || !(c.s0 >= SCORE.drift.rate.measure)) return null;
  const m = c.s1 / c.s0;
  return Math.sqrt(Math.max(0, c.s2 / c.s0 - m * m));
}

// 항목 (발표 차례: 비슷하게 쌓이는 것부터 → 빼기 → 마지막에 가장 큰 순위)
export const CATS = [
  { key: 'start', name: ko('빠른 출발'), desc: ko('불이 다 꺼진 뒤 가속을 누르기까지 걸린 시간 (빠른 차례대로)') }, // (v0.051)
  { key: 'top', name: ko('최고 속도'), desc: ko('필살기나 로봇 팔 없이 가장 빨랐던 순간') },
  { key: 'lap', name: ko('가장 빠른 바퀴'), desc: ko('한 바퀴를 가장 빨리 돈 기록') },
  { key: 'drift', name: ko('가장 멋진 드리프트'), desc: ko('한 번에 가장 길고 크게 미끄러진 드리프트') },
  { key: 'jump', name: ko('가장 긴 점프'), desc: ko('공중에 떠서 날아간 거리') },
  { key: 'cut', name: ko('지름길'), desc: ko('도로 밖으로 질러가서 줄인 거리 (1m에 2점)') }, // (v0.073)
  { key: 'clean', name: ko('깨끗한 주행'), desc: ko('아무 데도 안 부딪히고 달린 가장 긴 거리') },
  { key: 'dealt', name: ko('방해한 정도'), desc: ko('다른 차를 부수거나, 뺏고 느리게 하고 미끄러뜨린 만큼') },
  { key: 'kills', name: ko('완전히 부순 차'), desc: ko('내가 부딪혀 완전히 부서진 차') },
  { key: 'jumpst', name: ko('부정 출발'), desc: ko('불이 꺼지기 전에 출발하면 빼요'), minus: true }, // (v0.051)
  { key: 'taken', name: ko('깎인 내구도'), desc: ko('내 차가 닳은 만큼 빼요'), minus: true },
  { key: 'broken', name: ko('리타이어'), desc: ko('리타이어할 때마다 빼요'), minus: true }, // (v0.110)
  { key: 'pos', name: ko('순위'), desc: ko('결승선을 지난 차례 (못 들어온 차는 그때 달리던 차례)'), big: true },
];

const fmtLap = (t) => clock(t, 2);

// 별명 (v0.112 사용자 요청 "몇 위인지 한번에 공개할 때 1위나 2위나 밑에 최고의 점프 그런 거 달아주게, 1위 못해도 안 속상하게"): 점수엔 안 들어가고 마지막에 이름 밑에 붙음
//   v = 클수록 좋은 값 (해당 없으면 null) — 모두 가운데 가장 큰 차만 그 별명을 받을 수 있음 · show = 같이 보일 기록 · 위에 있을수록 먼저 줌 (한 차가 여럿에서 가장 좋을 때)
//   하나도 가장 좋은 게 없으면 둘째로 잘한 것('점프 2위'), 그것도 없으면 '끝까지 달림'
const TITLES = [
  { key: 'kills', name: ko('최고의 파괴력'), two: ko('파괴력'), v: (x) => x.kills || null, show: (x) => ko`${x.kills}대 완전히 부숨` },
  { key: 'jump', name: ko('최고의 점프'), two: ko('점프'), v: (x) => (x.st.jump >= 8 ? x.st.jump : null), show: (x) => `${Math.round(x.st.jump)}m` },
  { key: 'drift', name: ko('최고의 드리프트'), two: ko('드리프트'), v: (x) => (x.st.drift.pts >= SCORE.drift.rate.min ? x.st.drift.pts : null), show: (x) => ko`${x.st.drift.sec.toFixed(1)}초, ${Math.round(x.st.drift.deg)}°` },
  { key: 'start', name: ko('최고의 출발'), two: ko('출발'), v: (x) => (x.st.react != null && !x.st.jumped ? -x.st.react : null), show: (x) => ko`${x.st.react.toFixed(3)}초` },
  { key: 'cut', name: ko('최고의 지름길'), two: ko('지름길'), v: (x) => (x.st.cut >= SCORE.cut.min ? x.st.cut : null), show: (x) => ko`${Math.round(x.st.cut)}m 줄임` },
  { key: 'top', name: ko('최고 속도'), two: ko('속도'), v: (x) => (x.st.top > SCORE.top.from ? x.st.top : null), show: (x) => ko`시속 ${Math.round(x.st.top)}km` },
  { key: 'lap', name: ko('최고의 한 바퀴'), two: ko('한 바퀴'), v: (x) => (x.e.best != null ? -x.e.best : null), show: (x) => fmtLap(x.e.best) },
  { key: 'back', name: ko('최고의 오뚝이'), v: (x) => (x.st.deaths || []).length || null, show: (x) => ko`${x.st.deaths.length}번 부서져도 다시 달림` },
  { key: 'dealt', name: ko('최고의 몸싸움'), two: ko('몸싸움'), v: (x) => (x.dealt >= 15 ? x.dealt : null), show: (x) => ko`내구도 ${Math.round(x.dealt)}% 깎음` },
  { key: 'clean', name: ko('최고의 모범 운전'), two: ko('모범 운전'), v: (x) => (x.st.clean >= 200 ? x.st.clean : null), show: (x) => ko`안 부딪히고 ${x.st.clean >= 1000 ? `${(x.st.clean / 1000).toFixed(1)}km` : `${Math.round(x.st.clean)}m`}` },
  { key: 'safe', name: ko('가장 멀쩡함'), v: (x) => (x.st.taken != null && x.st.taken < 60 && !(x.st.deaths || []).length ? -x.st.taken : null), show: (x) => (Math.round(x.st.taken) ? ko`내구도 ${Math.round(x.st.taken)}%만 깎임` : ko('하나도 안 깎임')) },
  { key: 'tough', name: ko('최고의 맷집'), v: (x) => (x.st.taken >= 40 ? x.st.taken : null), show: (x) => ko`내구도 ${Math.round(x.st.taken)}% 맞고도 달림` },
  { key: 'first', name: ko('가장 먼저 완주'), v: (x) => (x.e.finished && x.e.order === 1 ? 1 : null), show: () => '' },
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
    out[k] = s ? { key: `${s[0].key}2`, name: ko`${s[0].two} 2위`, val: s[0].show(list[k]) } : { key: 'heart', name: list[k].e.finished ? ko('끝까지 완주') : ko('끝까지 달림'), val: '' };
  }
  return out;
}

// entries: [{ id, name, num, color, order(최종 순위 1부터), finished, best(가장 빠른 바퀴 초|null), stats: pack() 모양 }]
// raceLen: 레이스 전체 거리 (m). 돌려줌: { cats: [{ key, name, desc, minus, big }], rows: [{ id, …, pts: { key: 점수 }, val: { key: 보이는 값 }, total, rank }], winner }
export function scoreRace(entries, raceLen) {
  const S = SCORE, n = entries.length;
  // 남의 차를 깎은 % · 완전히 부순 수: 당한 차의 기록에서 모음
  const dealt = {}, kills = {}, pest = {};
  for (const e of entries) {
    const st = e.stats || {};
    for (const by in st.recv || {}) dealt[by] = (dealt[by] || 0) + st.recv[by];
    for (const by in st.pest || {}) pest[by] = (pest[by] || 0) + st.pest[by];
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
    val.start = st.jumped ? ko('부정 출발') : st.react != null ? ko`${st.react.toFixed(3)}초` : ko('기록 없음');
    pts.jumpst = st.jumped ? -S.jumpStart : 0;
    val.jumpst = st.jumped ? ko('부정 출발') : ko('없음');
    pts.top = Math.min(S.top.max, Math.max(0, Math.round((st.top - S.top.from) * S.top.k)));
    val.top = ko`시속 ${Math.round(st.top)}km`;
    const li = laps.indexOf(e);
    pts.lap = li >= 0 ? S.lap[li] ?? 0 : 0;
    val.lap = e.best != null ? fmtLap(e.best) : ko('기록 없음');
    pts.drift = Math.min(S.drift.max, Math.round(st.drift.pts));
    val.drift = st.drift.pts > 0 ? ko`${st.drift.rate ? `${st.drift.rate}, ` : ''}${st.drift.sec.toFixed(1)}초, ${Math.round(st.drift.deg)}°` : ko('없음');
    pts.jump = Math.min(S.jump.max, Math.round(st.jump * S.jump.k));
    val.jump = st.jump > 0 ? `${Math.round(st.jump)}m` : ko('없음');
    pts.cut = Math.min(S.cut.max, Math.round((st.cut || 0) * S.cut.k)); // (v0.073)
    val.cut = st.cut > 0 ? ko`${Math.round(st.cut)}m 줄임` : ko('없음');
    pts.clean = Math.round(S.clean.k * Math.min(1, raceLen > 0 ? st.clean / raceLen : 0));
    val.clean = st.clean >= 1000 ? `${(st.clean / 1000).toFixed(1)}km` : `${Math.round(st.clean)}m`;
    const dl = dealt[e.id] || 0, ps = pest[e.id] || 0;
    pts.dealt = Math.min(S.dealt.max, Math.round(dl * S.dealt.k) + ps * S.pest);
    val.dealt = [Math.round(dl) || !ps ? `${Math.round(dl)}%` : '', ps ? ko`${ps}번 방해` : ''].filter(Boolean).join(', ');
    const kl = kills[e.id] || 0;
    pts.kills = kl * S.kill;
    val.kills = ko`${kl}대`;
    pts.taken = -Math.min(S.taken.max, Math.round(st.taken * S.taken.k)) || 0;
    val.taken = `${Math.round(st.taken)}%`;
    const bk = (st.deaths || []).length;
    pts.broken = -bk * S.broken || 0;
    val.broken = ko`${bk}번`;
    pts.pos = e.finished ? S.pos[e.order - 1] ?? 0 : 0;
    val.pos = e.finished ? ko`${e.order}위` : ko('못 들어옴');
    let total = 0;
    for (const c of CATS) total += pts[c.key];
    // (v0.057 리플레이) 그 차의 순간들 + 들어온 때·가장 빠른 바퀴가 끝난 때·부서진 때들·남이 나를 크게 친 것
    const ev = { ...(st.ev || {}), hits: st.hits || [], deaths: st.deaths || [], fin: e.finT ?? null, bestAt: e.bestAt ?? null };
    return { id: e.id, name: e.name, num: e.num, color: e.color, order: e.order, fin: e.finished ? ko('완주') : ko('못 들어옴'), pts, val, total, ev, title: titles[k] };
  });
  // 합계 순 (같으면 순위가 앞선 차)
  const ranked = rows.slice().sort((a, b) => b.total - a.total || a.order - b.order);
  { const k = ranked.findIndex((r) => entries.find((e) => e.id === r.id).finished); if (k > 0) ranked.unshift(ranked.splice(k, 1)[0]); } // (우승은 결승선을 넘은 차 중에서)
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
