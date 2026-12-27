// AI 운전자: 레이싱 라인(코너 안쪽을 파고드는 선) + 속도 계획 + 조향·페달 (순수 JS)
import { Car, CAR, HORSE, RUNNER, BIKE, SLED, STEAL, BIT, swapTarget } from './car.js';

import { iceGrip } from './ult/sled.js'; // (필살기 '빙판')
import { CHASE } from './chase.js'; // (v0.245)
import { ARM, armAi } from './classic/arm.js'; // (v0.245 클래식 '로봇 팔')

const G = 9.81;
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const human = (o) => !!o.meta && o.meta.id[0] !== 'a'; // 사람이 모는 차 (AI 이름표는 a0~a2 — js/main.js beginRace)

// 전부 임시값
export const AI = {
  levels: { easy: 0.84, normal: 0.91, hard: 0.97 }, // 한계 속도의 몇 %로 달리나
  band: 0.05, // 실력 따라 자동 보정: 최대 ±5% ('AI 실력 맞춤'을 끄면 이것)
  // (v0.124 사용자 요청 "ai 좀 유저에 맞춰서 난이도 조금 변경되게") 'AI 실력 맞춤'을 켜면(기본): 내가 뒤처지면 AI가 최대 7% 늦추고, 앞서가면 최대 4% 더 따라붙음
  bandBehind: 0.07, bandAhead: 0.04,
  // (v0.124 사용자 요청 "쉬움은 진짜 아예 맞춰주게") 쉬움 + AI 맞춤: 훨씬 세게 — 내가 60m 뒤처지면 AI가 35% 늦춰 기다리고, 앞서면 최대 10% 따라붙어 늘 가까이
  // (v0.251 사용자가 고른 5번 "쉬움이 아직 어려워요": 서툰 사람(0.74 실력, 사고 3번)이 30판에서 1등 2번 · 꼴찌 14번) 셋이 저마다 나보다 lead m 뒤에 있으려고 함 (출발하고 in초에 걸쳐).
  //   처음 하는 사람에게는 more m 더 뒤. 이길수록 줄고, 지면 다시 늘어남 (FIT.first → adapt)
  easyFit: { gap: 60, behind: 0.35, ahead: 0.1, lead: [46, 26, 6], more: 25, in: 10 },
  bandGap: 150, // 플레이어와 이만큼(m) 벌어지면 보정 최대
  // (v0.207 사용자 "더 기다려주게") 보통 + AI 맞춤: 내가 뒤처지면 gap m에서 최대 behind만큼 늦춤 (예전엔 150m에 7% — 어려움은 지금도 그 값). 보통 실력(0.86)이 꼴찌 하는 판 65% → 29%
  //   (v0.210 길을 넓히니 AI끼리 안 막혀서 사람 1등이 17% → 2%로 줄었음 → 80m 대신 50m부터 다 늦춤: 1등 13% · 평균 2.6등)
  normalWait: { gap: 50, behind: 0.28 },
  // (v0.207 사용자 "쉬움은 플레이어가 사고나서 못따라오면 ai도 사고나거나 해서 거리 많이 맞추게") 쉬움 + AI 맞춤: 사람이 slowT초 넘게 제 속도의 slow배도 못 내면(사고) keep초 동안 기억하고,
  //   그때 far m 넘게 앞서 있는 AI는 (사고가 아니어도 lost m 넘게 앞서면) delay초 안에 저마다 spin초쯤 미끄러지거나 넘어짐 → 사람이 다시 달려와 near m 안에 들 만큼 되면 turn(라디안/초)으로 돌아 나가 다시 출발 (길어도 wait초).
  //   한 번 나면 rest초, 출발하고 start초는 안 남
  oops: { slow: 0.35, slowT: 0.7, keep: 12, far: 30, lost: 70, near: 14, acc: 5, delay: [0.1, 1.8], spin: [0.35, 0.8], turn: 2.4, wait: 9, rest: 6, start: 8 },
  cut: 0.2, // (v0.207 사용자 "6.해": AI도 가끔) 지름길 앞을 지날 때마다 그리로 갈 확률
  // (v0.215 사용자가 고른 7번 "AI가 드리프트를 안 함") AI도 코너에 들어설 때 p 확률로 드리프트 (코너 하나에 한 번만 정함, 탈것 여덟 가지 다 — 점수가 한쪽으로 안 쏠리게).
  //   반지름 r m보다 좁은 코너가 len초 뒤에도 이어지고, 앞뒤 gap m 안에 다른 차가 없고, 빠르기가 v(m/s) 사이일 때만. 길어야 max초, 코너가 끝나면 놓음
  drift: { p: 0.4, r: 170, len: 0.8, v: [13, 50], gap: 9, max: 1.2 },
  // (v0.251 탈것 승률 고르게) AI가 모는 탈것마다 한계 속도 배율: 앞차를 바로 지나가는 능력(글리치·로봇 팔·뺏기·날기)이 없는 셋은 늘 늦게 들어왔음 (평균 2.8등, 나머지 2.3등). 사람 차에는 안 닿음
  pace: { sport: 1.003, horse: 1.007, bike: 1.003, classic: 0.996, sled: 0.998, runner: 0.998, rc: 0.997, bit: 0.997 },
  margin: 1.4, // 레이싱 라인이 도로 끝에서 떨어지는 거리 (m)
  brake: 10, // 속도 계획에 쓰는 제동 감속 (m/s²)
  // (v0.206 사용자 "1만 일단 고치고": 탈것 승률이 한쪽으로 쏠림) 앞차를 바로 제치는 능력이 없던 셋(need: 있어야 하는 게이지)은 곧은 길에서 옆으로 side m 나가 제침.
  //   speed: 제치는 동안 제 실력보다 이만큼(m/s) 더 냄 — 클래식은 로봇일 때, RC카는 거대할 때
  //   AI끼리만, 보통부터: 사람을 상대로는 예전처럼 뒤에서 따라가고, 쉬움에선 안 함 (재 보니 둘 다 안 막으면 쉬움이 어려워졌음)
  pass: { need: { sport: 0.3, horse: 1 / 3, sled: 0 }, speed: { sport: 10, horse: 10, sled: 8, classic: 10, rc: 2 }, side: 2.7 },
  // (v0.074 해안 맵 점프대 — 시속 110km는 돼야 넘음) 끊긴 자리 앞 jumpZone m 안에선 초속 jumpV m(시속 125km) 아래로 늦추지 않음
  jumpZone: 200, jumpV: 34.7, jumpMax: 41.7, // (v0.081 큰 점프대: 시속 150km 넘게 뛰면 직선 끝 커브 밖에 내려앉아서 AI는 그 아래로)
};

// (v0.124) 판이 끝날 때마다 AI 실력을 조금씩 맞춤 (혼자 하는 레이스만, 난이도마다 따로 기억)
//   1등이면 +1%, 꼴찌면 −1.5%, 그 사이는 순위에 따라 비례. 쌓여도 −6% ~ +3% 안 (임시값)
export const FIT = { key: 'steerfone.aiAdapt', win: 0.01, lose: 0.015, min: -0.06, max: 0.03, first: { easy: -0.06 }, slow: { easy: 0.5 } }; // (v0.251) first: 아직 그 난이도로 달린 적이 없을 때 — 쉬움은 가장 느긋한 데서 시작 · slow: 이겼을 때 오르는 폭 배율
const fitStore = () => { try { return JSON.parse(localStorage.getItem(FIT.key) || '{}') || {}; } catch (e) { return {}; } };
export function loadFit(level) { const v = +fitStore()[level]; return Number.isFinite(v) ? clamp(v, FIT.min, FIT.max) : FIT.first[level] || 0; }
// rank: 내 순위 (1부터), of: 달린 차 수 → 바뀐 값 (저장도 함)
export function fitNext(prev, rank, of, level = '') {
  if (!(of > 1) || !(rank >= 1)) return prev;
  const sc = (of + 1 - 2 * rank) / (of - 1); // 1등 +1 … 꼴찌 −1
  return clamp(prev + (sc > 0 ? sc * FIT.win * (FIT.slow[level] || 1) : sc * FIT.lose), FIT.min, FIT.max);
}
export function fitAfter(level, rank, of) {
  const v = fitNext(loadFit(level), rank, of, level);
  try { const all = fitStore(); all[level] = Math.round(v * 1e4) / 1e4; localStorage.setItem(FIT.key, JSON.stringify(all)); } catch (e) { /* 저장 안 되면 이번만 */ }
  return v;
}

// 레이싱 라인: 중심선에서 옆으로 얼마나(+ = 왼쪽) — 고무줄처럼 당겨서 덜 꺾이는 선
export function racingLine(track, margin = AI.margin) {
  const N = track.count, lim0 = track.roadHalf - margin, limAt = (i) => lim0 + (track.wide ? track.wide[i] * 0.8 : 0);
  const o = new Float64Array(N);
  const px = new Float64Array(N), py = new Float64Array(N);
  const relax = (k, iters) => {
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < N; i++) {
        px[i] = track.x[i] - track.ty[i] * o[i];
        py[i] = track.y[i] + track.tx[i] * o[i];
      }
      for (let i = 0; i < N; i++) {
        const a = (i - k + N) % N, b = (i + k) % N;
        const mx = (px[a] + px[b]) / 2 - track.x[i], my = (py[a] + py[b]) / 2 - track.y[i];
        const want = -mx * track.ty[i] + my * track.tx[i];
        const lim = limAt(i); o[i] = clamp(o[i] + (want - o[i]) * 0.5, -lim, lim);
      }
    }
  };
  relax(12, 260);
  relax(3, 40);
  return o;
}

// 전속력 가속도 (평지, 속도별) — 실제 차 물리로 한 번 재 둠
let accTable = null;
function accAt(v) {
  if (!accTable) {
    accTable = [];
    const c = new Car();
    const dt = 1 / 120;
    for (let i = 0; i < 60 / dt; i++) {
      const u0 = c.u;
      c.step(dt, { steer: 0, gas: 1, brake: 0 });
      if (i % 6 === 0) accTable.push([u0, (c.u - u0) / dt]);
    }
  }
  let best = accTable[0];
  for (const r of accTable) if (Math.abs(r[0] - v) < Math.abs(best[0] - v)) best = r;
  return Math.max(0, best[1]);
}

// 속도 계획: 레이싱 라인의 굽은 정도 → 코너 최고 속도, 앞뒤로 가속·제동 한계를 넣음
export function speedPlan(track, line, p = CAR) {
  const N = track.count;
  const x = new Float64Array(N), y = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    x[i] = track.x[i] - track.ty[i] * line[i];
    y[i] = track.y[i] + track.tx[i] * line[i];
  }
  const vmax = new Float64Array(N);
  const k = 6, dfk = p.downforce / p.mass;
  for (let i = 0; i < N; i++) {
    const a = (i - k + N) % N, b = (i + k) % N;
    const ax = x[i] - x[a], ay = y[i] - y[a], bx = x[b] - x[i], by = y[b] - y[i];
    const cross = ax * by - ay * bx, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by), lc = Math.hypot(x[b] - x[a], y[b] - y[a]);
    const R = Math.abs(cross) > 1e-6 ? (la * lb * lc) / (2 * Math.abs(cross)) : 1e6;
    const mu = p.mu * (track.ice ? track.gripAt(i) * (track.ice[i] ? 0.96 : 1) : 1), q = R * mu * dfk; // (v0.143 얼음)
    vmax[i] = Math.min(75, q < 1 ? Math.sqrt((R * mu * G) / (1 - q)) : 75);
  }
  const v = Float64Array.from(vmax), ds = track.seg;
  for (let pass = 0; pass < 3; pass++) {
    for (let j = 1; j <= N; j++) {
      const a = (j - 1) % N, b = j % N;
      const acc = accAt(v[a]) - G * track.gz[a];
      v[b] = Math.min(vmax[b], Math.sqrt(Math.max(0, v[a] * v[a] + 2 * acc * ds)));
    }
    for (let j = N - 1; j >= -1; j--) {
      const b = (j + 1 + N) % N, a = (j + N) % N;
      const dec = Math.max(2, AI.brake * (track.ice ? track.gripAt(a) : 1) + G * track.gz[a]);
      v[a] = Math.min(v[a], Math.sqrt(v[b] * v[b] + 2 * dec * ds));
    }
  }
  return v;
}

// (v0.207) 지름길 길 (맵의 cuts) → 1.5m마다 자리 X·Y와 그 굽이에서 낼 수 있는 빠르기 V, 들어가는 코스 자리 s0
export function cutPaths(track) {
  return (track._cuts ||= track.cuts.map(({ path: P, mu }) => {
    const X = [], Y = [], put = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
    for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], n = Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.5); for (let k = 0; k < n; k++) { X.push(put(a[0], b[0], c[0], d[0], k / n)); Y.push(put(a[1], b[1], c[1], d[1], k / n)); } }
    const n = X.length, V = X.map((x, i) => { const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3), A = Math.hypot(x - X[a], Y[i] - Y[a]), B = Math.hypot(X[b] - x, Y[b] - Y[i]), C = Math.hypot(X[b] - X[a], Y[b] - Y[a]), cross = Math.abs((x - X[a]) * (Y[b] - Y[a]) - (Y[i] - Y[a]) * (X[b] - X[a])); return cross < 1e-3 ? 75 : Math.min(75, Math.sqrt((mu * A * B * C) / (2 * cross))); });
    for (let i = n - 2; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[i + 1] ** 2 + 14 * Math.hypot(X[i + 1] - X[i], Y[i + 1] - Y[i]))); // (굽이 앞에서 미리 줄임)
    return { X, Y, V, dirt: mu < 9, s0: track.closest(P[0][0], P[0][1]).s };
  }));
}

// AI 한 명
export class Driver {
  constructor(car, track, line, plan, { level = 'normal', seed = 0 } = {}) {
    this.car = car; this.track = track; this.line = line; this.plan = plan; this.spot = Math.max(0, seed - 1) % AI.easyFit.lead.length;
    this.setLevel(level);
    this.personal = 1 + ((seed * 7919) % 7 - 3) * 0.006; // 차마다 아주 조금씩 다르게
    this.side = 0; // 추월하려고 옆으로 비킨 거리 (m)
    this.stuckT = 0; this.backT = 0; this.lookK = 0;
  }

  // fit: 'AI 실력 맞춤' 켬 (판 안 보정을 뒤처짐 7%·앞섬 4%로), adapt: 지난 판들로 맞춘 실력 (−0.06 ~ +0.03)
  //   spot: 이번 판에 몇 번째 자리(easyFit.lead)를 맡나
  setLevel(level, { fit = false, adapt = 0, cut = 0, spot = this.spot } = {}) { // cut: 지름길 앞을 지날 때마다 그리로 갈 확률 (게임은 AI.cut)
    this.base = AI.levels[level] || AI.levels.normal;
    this.factor = this.base * (1 + adapt);
    this.fit = fit; this.pass = null; // (새 판: 지난 판에 제치던 차를 잊음)
    this.lead = AI.easyFit.lead[spot] + AI.easyFit.more * clamp(adapt / FIT.min, 0, 1); this.leadT = 0; // (v0.251 쉬움: 나보다 이만큼 뒤에 m)
    this.duel = this.base > AI.levels.easy; // (v0.206) 다른 AI를 제치려고 함
    this.cutP = cut; this.cut = this.at = null; // (v0.207 지름길) 지금 가는 길 { p, j 지금 칸, slow 서 있은 초, tp } · 갈지 말지 이미 정한 입구
    this.dr = null; this.cor = false; // (v0.215 드리프트) 지금 하는 것 { s 도는 쪽, t 초 } · 이 코너는 이미 정했나
    this.oops = null; this.oo = { s: 0, v: 0, bad: 0, on: 0, rest: AI.oops.start, in: -1 }; // (v0.207 사고) 사람의 코스 자리·빠르기·느린 시간 · 사고를 기억하는 초 · 쉬는 초 · 몇 초 뒤에 날까
  }

  // gap: 플레이어가 나보다 얼마나 앞에 있나 (m, 뒤에 있으면 −). others: 다른 차들
  control(gap, others) {
    const c = this.car, t = this.track, N = t.count;
    const i = c.hint < 0 ? t.closest(c.x, c.y, -1, c.z).i : c.hint;
    const v = Math.max(0, c.u);

    // 실력 × 자동 보정
    const E = this.fit && this.base <= AI.levels.easy ? AI.easyFit : null;
    const W = this.fit && !E && gap < 0 && this.base <= AI.levels.normal ? AI.normalWait : null;
    const lead = E ? this.lead * Math.min(1, (this.leadT += 1 / 240) / E.in) : 0, g = clamp((gap - lead) / (E ? E.gap : W ? W.gap : AI.bandGap), -1, 1);
    const band = 1 + g * (!this.fit ? AI.band : E ? (g < 0 ? E.behind : E.ahead) : W ? W.behind : g < 0 ? AI.bandBehind : AI.bandAhead);
    const k = Math.min(0.99 * (1 + 0.5 * CHASE.grip * c.chase), this.factor * this.personal * (AI.pace[c.kind] || 1) * band);
    if (E) { const w = this._oops(gap, others, i, v); if (w) { this.dr = null; return w; } }
    if (t.cuts && this.cutP) { const w = this._short(others, v, k, gap); if (w) { this.dr = null; return w; } }

    // 앞차 피하기: 30m 안 앞에 있고 옆으로 겹치면 옆으로 비킴
    let wantSide = 0, follow = Infinity, blk = null, blkA = 1e9; // (blk: 바로 앞을 막은 차 — 말이 뛰어넘음)
    for (const o of others) {
      if ((c.big || (c.robotOn && this.duel && !human(o))) && !o.big && !o.robotOn) continue; // (v0.135 거대한 RC카는 안 비키고 그대로 밀고 감 · v0.206 클래식 로봇도 다른 AI는 밟고 지나감)
      if (o === c || o.gone || o.held || o.thrown || Math.abs(o.z - c.z) > 4) continue; // (held·thrown: 필살기로 던져지는 차 — 던지는 로봇이 제 손에 든 차를 보고 브레이크를 밟지 않게) // (v0.221 gone: 온라인에서 나간 사람의 차는 안 보이는데도, AI가 마지막 자리에서 피하고 멈칫했음)
      let ahead = o.trackS - c.trackS;
      if (ahead < -t.length / 2) ahead += t.length;
      if (ahead > t.length / 2) ahead -= t.length;
      if (ahead <= 0 || ahead > 30) continue;
      const myD = this.line[i] + this.side;
      if (Math.abs(o.trackD - myD) > 2.6) continue;
      if (ahead < blkA) { blkA = ahead; blk = o; }
      const room = t.roadHalf - 1.2 + (t.wide ? t.wide[i] * 0.8 : 0);
      wantSide = (o.trackD > 0 ? -room : room) - this.line[i];
      if (o.dmg && o.dmg.dead) continue; // 부서져서 길가에 선 차: 비켜 가기만 (따라 서지 않음)
      if (ahead < 9 && o.u < v && !(this.pass && this.pass.o === o && Math.abs(o.trackD - c.trackD) > 2.1)) follow = Math.min(follow, o.u - 0.5);
    }
    const P = c.kind in AI.pass.need ? this._pass(blk, i, v) : (this.pass = null), beside = !!P && Math.abs(P.o.trackD - c.trackD) > 1.5; // (v0.206) P: 지금 옆으로 제치는 중
    if (P) wantSide = P.d - this.line[i];
    this.side += clamp(wantSide - this.side, -0.05, 0.05);

    // 조향: 앞쪽 목표점을 따라가는 방식 (pure pursuit)
    const Ld = 7 + 0.45 * v;
    const j = (i + Math.round(Ld / t.seg)) % N;
    const hw = t.roadHalf - 1.1 + (t.wide ? t.wide[j] : 0), off = clamp(this.line[j] + this.side, -hw, hw);
    const tx = t.x[j] - t.ty[j] * off, ty = t.y[j] + t.tx[j] * off;
    const dx = tx - c.x, dy = ty - c.y;
    const ch = Math.cos(c.heading), sh = Math.sin(c.heading);
    const lx = dx * ch + dy * sh, ly = -dx * sh + dy * ch;
    const L = c.p.a + c.p.b;
    const delta = Math.atan((2 * L * ly) / (lx * lx + ly * ly || 1));
    const steer = c.steerFor(delta);

    // 속도: 계획 속도 × k
    const ahead = this.plan[(i + Math.round((v * 0.15) / t.seg)) % N];
    let target = ahead * k;
    // 부스트 (v0.048 사용자 결정 'AI도 씀'): 빠른 길(계획 시속 150km 넘게)에서 앞 150m 안에 브레이크 구간(계획 속도가 지금 자리보다 2% 넘게 줄어드는 곳)이
    //   없으면 쓰고, 쓰는 동안은 계획보다 초속 7m 더 — 브레이크 구간이 150m 안에 들어오면 끔. 실력이 높을수록 게이지를 덜 남기고 씀
    const B = c.boost;
    let boost = false;
    if (B && v > 15 && follow === Infinity && this.plan[i] > 41.7) {
      let minAhead = Infinity;
      for (let kk = 0, n = Math.round(150 / t.seg); kk < n; kk += 2) minAhead = Math.min(minAhead, this.plan[(i + kk) % N]);
      const keep = this.base >= AI.levels.hard ? 0 : this.base >= AI.levels.normal ? 0.12 : 0.3; // 남겨 둘 게이지
      boost = minAhead >= this.plan[i] * 0.98 && B.g > (B.on ? keep : keep + 0.3);
    }
    if (c.kind === 'classic') { // (v0.245) AI 클래식: 앞 9~42m에 차가 있고 곧 급한 굽이가 아니면 로봇 팔로 잡아당김 (한 번 쓰고 rest초 쉼)
      boost = false; this.hopT = Math.max(0, (this.hopT || 0) - 1 / 240);
      if (!this.hopT && B.g >= ARM.cost && this.lookK++ % 24 === 0 && armAi(c, others, t, human)) { boost = true; this.hopT = ARM.rest; }
    }
    if (P && c.kind === 'sport') boost = P.go && (beside || P.a > 9); // (v0.206 AI 스포츠카: 제칠 때 부스트)
    if (c.kind === 'horse') { // (v0.095 사용자 결정 'AI 말도 점프를 씀') 앞을 막은 느린 차를, 길이 곧을 때 뛰어넘음 (한 번 누른 셈, 뛰고 나서 3초는 또 안 뜀)
      boost = false;
      this.hopT = Math.max(0, (this.hopT || 0) - 1 / 240);
      if (blk && !this.hopT && !c.out && !(c.downT > 0) && v > 14 && B.g >= HORSE.cost && blkA > 4 && blkA < 6 + v * 0.35 && (v - Math.max(0, blk.u)) * 1.3 > blkA + 1) {
        const m = (i + Math.round((v * 1.6) / t.seg)) % N;
        if (t.tx[i] * t.tx[m] + t.ty[i] * t.ty[m] > 0.985 && !this._low(v * 1.6 + 8, 5.4)) { boost = true; this.hopT = 3; }
      } else if (beside && P.go && P.a < 14 && !this.hopT && !c.out && !(c.downT > 0) && B.g >= HORSE.cost) { // (v0.206 제칠 때: 뛸 때마다 빨라지니까 앞차 옆에서 뜀 — 내려앉을 자리(1.5초 뒤)가 길 안일 때만)
        const T = (2 * HORSE.v) / G, far = (c.u + HORSE.push) * T, m = (i + Math.round(far / t.seg)) % N, x = c.x + ch * far - sh * c.v * T - t.x[m], y = c.y + sh * far + ch * c.v * T - t.y[m];
        if (Math.abs(y * t.tx[m] - x * t.ty[m]) < t.roadHalf - 1 && !this._low(far + 8, 5.4)) { boost = true; this.hopT = 1.7; }
      }
    }
    if (c.kind === 'rc') { // (v0.135) AI RC카: 게이지가 가득이고 앞 4~22m에 따라잡는 차가 있으면 거대화
      boost = B.g >= 0.999 && v > 14 && !c.out && this.lookK++ % 24 === 0 && others.some((o) => { if (o === c || o.out || o.gone) return false; let d = o.trackS - c.trackS; d -= Math.round(d / t.length) * t.length; return d > 4 && d < 22 && v > o.u - 1; });
    }
    this.stealT = Math.max(0, (this.stealT || 0) - 1 / 240); // (v0.193 뺏기 쉬는 시간은 따로 — 예전엔 hopT를 같이 써서, 뺏은 말·오토바이·썰매·8비트의 능력을 AI가 못 씀)
    if (c.kind === 'runner') { // (v0.150) AI 마라토너: 앞(뒤로는 6m까지)에 뺏을 탈것이 있으면 자리 뺏기 (한 번 뺏고 12초는 쉼)
      boost = false;
      if (!this.stealT && B.g >= STEAL.cost && v > 16 && !c.out && !c.swap && !(c.downT > 0) && this.lookK++ % 24 === 0) { const o = swapTarget(c, others, t.length); if (o) { let d = o.trackS - c.trackS; d -= Math.round(d / t.length) * t.length; boost = d > -6; } }
      if (boost) this.stealT = 12;
    }
    if (c.kind === 'sled') { // (v0.142) AI 썰매: 앞을 막은 느린 차 위로 날아감 (한 번 날면 8초 쉼)
      this.hopT = Math.max(0, (this.hopT || 0) - 1 / 240);
      this.flyT = Math.max(0, (this.flyT || 0) - 1 / 240);
      if (!this.hopT && !!blk && blkA > 5 && blkA < 24 && v > 16 && v > blk.u - 0.5 && !c.out && !(c.skyT > 0) && B.g >= SLED.start + SLED.drain * SLED.ai && !this._low((v + 6) * (SLED.ai + SLED.up + SLED.down) + 10, SLED.h + 2)) { this.hopT = 8; this.flyT = SLED.ai; } // (v0.152 꾹 눌러 날기: AI는 ai초 동안 누름)
      boost = this.flyT > 0 && (c.skyT > 0 || this.flyT >= SLED.ai - 0.05);
      if (c.sky > 0.3) { follow = Infinity; if (!P) this.side *= 0.99; }
    }
    if (c.kind === 'bit') { // (v0.163) AI 8비트: 앞을 막은 차가 글리치로 지날 만큼 가까우면 지나감 · 게이지가 다 찼으면 곧은 길에서 그냥 씀 (한 번 쓰고 4초 쉼)
      boost = false; this.hopT = Math.max(0, (this.hopT || 0) - 1 / 240);
      const pass = !!blk && blkA > 4 && blkA < BIT.dist - 4 && v > blk.u - 1 && Math.abs(blk.trackD - c.trackD) < 2.2;
      if (!this.hopT && !c.out && !c.glitch && v > 18 && B.g >= BIT.cost && (pass || (B.g > 0.99 && Math.abs(c.delta) < 0.03))) { boost = true; this.hopT = 4; }
    }
    if (c.kind === 'bike') { // AI 오토바이: 앞을 막은 느린 차가 가까우면 비키지 않고 윌리로 밟고 넘음 (한 번 넘고 5초 쉼)
      this.hopT = Math.max(0, (this.hopT || 0) - 1 / 240);
      if (blk && !this.hopT && !c.out && !(c.downT > 0) && !blk.robotOn && !blk.big && v > 14 && blkA < 30 && (blkA - 3) / Math.max(0.5, v - Math.max(0, blk.u)) < 2.2 && B.g > 0.3 && Math.abs(blk.trackD - c.trackD) < 1.6) this.wh = 2.5; // (이만큼 초 동안 누름)
      if (this.wh > 0) {
        this.wh -= 1 / 240; boost = true; follow = Infinity;
        if ((c.climbs || 0) !== (this.whN || 0)) { this.wh = 0; this.hopT = 5; }
        else if (blk && !c.out) { this.side += clamp(clamp(blk.trackD, -hw, hw) - this.line[i] - this.side, -0.06, 0.06); }
      }
      this.whN = c.climbs || 0;
    }
    if (c.swap && !c.swap.thief) boost = false; // (v0.150 뺏은 탈것·끌려난 동안: 능력 없음 — 누르면 바로 내려 버림)
    const hop = boost && (c.kind === 'classic' || c.kind === 'horse' || c.kind === 'rc' || c.kind === 'runner' || c.kind === 'sled' || c.kind === 'bit');
    if (hop) boost = false;
    // 쓰는 동안: 계획 최고 + 초속 7m까지 / 끈 뒤 3초: 계획을 넘지 않는 만큼은 빨라진 속도 그대로 (부스트로 번 걸 바로 브레이크로 버리지 않게)
    if ((P && P.go) || (this.duel && (c.robotOn || c.big) && v > 20 && this._clear(i, 70, 0.88) && !others.some((o) => human(o) && this._ahead(o) > 0 && this._ahead(o) < 40))) { this.carry = 2; target += AI.pass.speed[c.kind]; } // (v0.206)
    else if (boost) { this.carry = 3; target = Math.max(target, ahead + 7); }
    else if ((c.arm && c.arm.ph < 2) || c.slingT > 0) { this.carry = 2.5; if (this._clear(i, 60, 0.92)) target = Math.max(target, ahead + 7); } // (v0.245 로봇 팔로 앞지르는 중)
    else if (this.carry > 0) { this.carry -= 1 / 240; target = Math.max(target, Math.min(v, ahead * 0.99)); }
    if (t.gap && (((t.gap[0] - c.trackS) % t.length) + t.length) % t.length < AI.jumpZone) target = Math.min(Math.max(target, AI.jumpV), AI.jumpMax);
    if (c.iceU > 0.3) { // (필살기 '빙판') 얼음 위: 앞 굽이를 보고 줄이려 하지만 얼음이라 급히는 못 섬
      let w = 0; const m = Math.max(1, Math.round(8 / t.seg)); for (let q = 0; q < 4; q++) { const a = (i + Math.round((v * (0.2 + 0.45 * q)) / t.seg)) % N, b = (a + m) % N; w = Math.max(w, Math.abs(t.tx[a] * t.ty[b] - t.ty[a] * t.tx[b]) / (m * t.seg)); }
      target = Math.min(target, Math.sqrt((1.2 * iceGrip(c.iceU) * c.p.mu * G) / Math.max(w, 1e-4)));
    }
    target = Math.min(target, follow);
    const err = target - v;
    let gas = 0, brake = 0;
    if (err > 1) gas = 1;
    else if (err > -0.5) gas = clamp(0.4 + err * 0.6, 0, 1);
    else if (err < -1.2) brake = clamp(-err / 4, 0.2, 1);
    const out = this._out || (this._out = { steer: 0, gas: 0, brake: 0, boost: false }); // 스텝마다 새로 만들지 않게 (v0.029)
    out.steer = steer; out.gas = gas; out.brake = brake; out.boost = boost && gas > 0.5;
    const dr = boost || hop || P || follow < Infinity ? (this.dr = null) : this._drift(others, i, v, tx, ty);
    if (dr !== null) { out.steer = dr; out.gas = out.brake = 1; }
    if (hop) { if (c.kind !== 'sled') { out.gas = 1; out.brake = 0; } out.boost = true; } // (v0.193 사용자 "고쳐주고": AI 썰매는 나는 동안에도 코너 앞에서 브레이크)
    return out;
  }

  // (v0.242) 앞 len m 안 머리 위에 길에서 h m보다 낮은 것(신호등·터널 천장)이 있나 — 있으면 안 뛰고 안 낢. 막힌 동안은 0.2초에 한 번만 다시 봄
  _low(len, h) { const c = this.car, O = this.track.over; if (!O) return false; if (this.lowT > 0) { this.lowT--; return true; } if (O.low(c.trackS, len, c.trackD, h)) { this.lowT = 48; return true; } return false; }
  // (v0.215) 코너에서 가끔 드리프트 → 이번 스텝 핸들 (+ = 오른쪽), 안 하면 null. (tx, ty): 레이싱 라인에서 지금 따라갈 점
  _drift(others, i, v, tx, ty) {
    const c = this.car, t = this.track, S = AI.drift, N = t.count, m = Math.max(1, Math.round(10 / t.seg)), D = this.dr;
    const bend = (s) => { const a = (i + Math.round((s * v) / t.seg)) % N, b = (a + m) % N; return (t.tx[a] * t.ty[b] - t.ty[a] * t.tx[b]) / (m * t.seg); }; // s초 뒤 자리에서 길이 꺾인 정도 (1/m, + = 왼쪽)
    const busy = () => c.out || c.downT > 0 || c.robotOn || c.big || c.glitch || c.skyT > 0 || c.whK > 0 || c.swap || c.ride || others.some((o) => o !== c && !o.gone && Math.abs(o.z - c.z) < 4 && Math.abs(this._ahead(o)) < S.gap);
    if (!D) {
      const near = bend(0.15), far = bend(S.len);
      if (Math.abs(near) < 1 / S.r) { if (Math.abs(near) < 0.6 / S.r) this.cor = false; return null; }
      if (this.cor) return null;
      this.cor = true;
      if (v < S.v[0] || v > S.v[1] || near * far < 0 || Math.abs(far) < 0.8 / S.r || Math.abs(c.trackD) > t.roadHalf || Math.random() > S.p || busy()) return null;
      this.dr = { s: Math.sign(near), t: 0 };
      return -this.dr.s * 0.7;
    }
    D.t += 1 / 240;
    if (D.t > S.max || v < 9 || c.touched || bend(0.45) * D.s < 0.5 / S.r || -D.s * c.trackD > t.roadHalf - 0.3 || D.s * c.trackD > t.roadHalf - 1.1 || busy()) { this.dr = null; return null; } // 코너가 끝남 · 바깥으로 밀림 · 안쪽 난간이 가까움 (비스듬히 서서 코가 먼저 닿음) · 부딪힘 · 옆에 차
    const V = Math.hypot(c.u, c.v), a = c.heading + Math.atan2(c.v, c.u), dx = tx - c.x, dy = ty - c.y, w = (2 * (dy * Math.cos(a) - dx * Math.sin(a)) * V) / (dx * dx + dy * dy || 1); // 가는 쪽에서 봐야 할 만큼 꺾임 (차는 비스듬히 서 있음)
    return -D.s * clamp((w * D.s) / ((c.sl && c.sl.cap) || 0.6), 0.35, 1);
  }

  // (v0.207) 쉬움: 사람이 사고로 뒤처졌으면 앞서던 AI도 사고가 남 → 이번 스텝 조종 (사고 중이 아니면 null)
  _oops(gap, others, i, v) {
    const c = this.car, t = this.track, S = AI.oops, M = this.oo, dt = 1 / 240, h = others.find(human); if (!h) return null;
    let ds = h.trackS - M.s; ds -= Math.round(ds / t.length) * t.length; M.s = h.trackS;
    if (Math.abs(ds) < 2) M.v += (ds / dt - M.v) * dt * 5; // (순간이동한 스텝은 뺌)
    M.bad = M.v < S.slow * this.plan[Math.max(0, h.hint)] ? M.bad + dt : 0;
    M.on = M.bad > S.slowT ? S.keep : Math.max(0, M.on - dt); M.rest = Math.max(0, M.rest - dt);
    const far = -gap - (Math.max(0, M.v) ** 2) / (2 * S.acc); // 내가 멈췄다가 다시 달리면 그동안 사람이 따라올 만큼을 뺀 거리
    let o = this.oops;
    if (!o) {
      if (M.rest || far < (M.on ? S.far : S.lost)) { M.in = -1; return null; }
      if (M.in < 0) M.in = S.delay[0] + Math.random() * (S.delay[1] - S.delay[0]);
      if ((M.in -= dt) > 0 || this.cut || c.out || c.downT > 0 || c.dmg.dead || c.robotOn || c.big || c.skyT > 0 || c.glitch || c.swap || c.ride || v < 12 || Math.abs(c.trackD) > t.roadHalf) { M.in = Math.max(0, M.in); return null; }
      if (t.gap && (((t.gap[0] - c.trackS) % t.length) + t.length) % t.length < 220) return null; // 점프대 앞에선 안 남
      o = this.oops = { t: 0, go: 0, legs: c.kind === 'horse' || c.kind === 'runner' || c.kind === 'bike', dir: c.trackD > 0 ? 1 : -1, spin: S.spin[0] + Math.random() * (S.spin[1] - S.spin[0]) }; // (앞이 길 안쪽을 보게 돎)
      if (o.legs) c.slam = 99; // 말·마라토너·오토바이는 넘어짐
    }
    o.t += dt; if (c.stats) c.stats.cur = null; // (미끄러진 건 드리프트 점수로 안 셈)
    const w = this._ow || (this._ow = { steer: 0, gas: 0, brake: 0, boost: false, hold: false }), a = Math.atan2(Math.sin(c.heading) * t.tx[i] - Math.cos(c.heading) * t.ty[i], Math.cos(c.heading) * t.tx[i] + Math.sin(c.heading) * t.ty[i]); // a: 코스 방향에서 왼쪽으로 돌아가 있는 각
    if (c.dmg.dead || c.out || c.swap || o.go > 2 || (o.go && Math.abs(a) < 0.12)) { this.oops = null; M.rest = S.rest; M.on = 0; M.in = -1; this.side = 0; return null; } // 다 돌아 나감 (맵 밖으로 날아갔거나 부서졌으면 거기서부터는 원래대로)
    let back = 0, nb = 0; for (const q of others) if (!human(q) && Math.abs(q.u) < 4) { const d = -this._ahead(q); if (d > 0 && d < 40) { nb++; back = Math.max(back, d); } } // 바로 뒤에 같이 서 있는 차들 (맨 뒤 차가 떠날 때에 맞춰 앞차부터 0.4초씩 먼저 — 한데 엉키지 않게)
    if (o.go || (o.t > 1 && far - back < S.near + M.v * ((o.legs ? 1 : 0.6) + 0.4 * nb)) || o.t > S.wait) { // 다시 출발: 바퀴를 헛돌리며 코스 쪽으로 돎 (도는 0.6초·일어나는 1초만큼 먼저)
      if (!(c.downT > 0)) { o.go += dt; c.r += (clamp(-a * 4, -S.turn, S.turn) - c.r) * Math.min(1, dt * 12); } else if (!o.go) o.go = 1e-6;
      w.steer = clamp(a * 2, -1, 1); w.gas = Math.abs(a) < 0.7 ? 1 : 0.3; w.brake = 0; w.hold = false; return w;
    }
    if (Math.abs(a) > 0.7) o.spin = 0; // (40°를 넘으면 사이드를 놓고 반대로 꺾음 — 뒤돌아 서 버리지 않게)
    const slide = !o.legs && o.t < o.spin;
    if (o.legs && c.downT > 0) c.downT = Math.max(c.downT, (c.kind === 'runner' ? RUNNER.upT : c.kind === 'bike' ? BIKE.upT : HORSE.up) + 0.1); // 누워 있다가 다시 출발할 때 일어남
    w.steer = slide ? o.dir : Math.abs(a) > 0.7 ? Math.sign(a) : 0; w.gas = slide ? 1 : 0; w.brake = slide ? 1 : v > 2 ? 0.45 : 1; w.hold = !slide;
    return w;
  }

  // (v0.207) 지름길: 입구에서 가끔(AI.cut) 그리로 → 이번 스텝 조종 (안 가면 null). 'AI 맞춤'이면 이미 나보다 30m 넘게 앞선 AI는 안 감 (더 달아나지 않게). 가드레일 밖이라 그동안만 사람처럼 맵 밖에서도 운전함(autoReturn 끔)
  _short(others, v, k, gap) {
    const c = this.car, t = this.track; let o = this.cut;
    if (!o) {
      for (const p of cutPaths(t)) {
        const d = (((p.s0 - c.trackS) % t.length) + t.length) % t.length; if (d > 6) { if (this.at === p) this.at = null; continue; } if (this.at === p) continue;
        this.at = p; if (Math.random() < this.cutP && (!this.fit || gap > -30) && v > 15 && !(c.out || c.downT > 0 || c.robotOn || c.big || c.skyT > 0 || c.glT > 0 || c.swap || c.ride || this.oops) && !others.some((q) => Math.abs(this._ahead(q)) < 9 && q.trackD > c.trackD)) { o = this.cut = { p, j: 0, slow: 0, tp: c.teleported || 0 }; c.autoReturn = false; }
      }
      if (!o) return null;
    }
    const { X, Y, V } = o.p, n = X.length, far = (j) => Math.hypot(X[j] - c.x, Y[j] - c.y); while (o.j < n - 2 && far(o.j + 1) < far(o.j)) o.j++;
    o.slow = v < 2 ? o.slow + 1 / 240 : 0;
    if (c.dmg.dead || c.swap || c.ride || (c.teleported || 0) !== o.tp || o.slow > 4 || (o.j > n - 4 && !c.out) || o.j >= n - 2) { this.cut = null; c.autoReturn = true; this.side = 0; return null; } // 다 옴 (또는 걸림·부서짐: 예전처럼 저절로 도로로)
    let m = o.j, a = 0; const look = 5 + v * 0.35; while (m < n - 1 && a < look) { a += Math.hypot(X[m + 1] - X[m], Y[m + 1] - Y[m]); m++; }
    const ch = Math.cos(c.heading), sh = Math.sin(c.heading), to = (x, y) => [(x - c.x) * ch + (y - c.y) * sh, (y - c.y) * ch - (x - c.x) * sh], [lx, ly] = to(X[m], Y[m]);
    let vt = V[o.j] * k * (o.p.dirt && c.kind === 'sled' ? 0.86 : 1); // (썰매는 흙에서 잘 밀림)
    for (const q of others) { if (q === c) continue; const [f, l] = to(q.x, q.y); if (f > 0 && f < 8 + v * 0.7 && Math.abs(l) < 2) vt = Math.min(vt, Math.max(0, q.speed + (f - 7) * 0.7)); } // 앞차에 안 박음
    const w = this._ow || (this._ow = { steer: 0, gas: 0, brake: 0, boost: false, hold: false }), e = vt - v;
    w.steer = clamp(c.steerFor(Math.atan((2 * (c.p.a + c.p.b) * ly) / (lx * lx + ly * ly || 1))), -1, 1); w.gas = e > 0.5 ? 1 : 0; w.brake = e < -1 ? Math.min(1, -e * 0.25) : 0; w.hold = false;
    return w;
  }

  _ahead(o) { const L = this.track.length, a = o.trackS - this.car.trackS; return a - Math.round(a / L) * L; } // o가 나보다 몇 m 앞 (뒤면 −)
  // 앞 m m 안에 지금보다 k배 밑으로 줄여야 하는 곳이 없나
  _clear(i, m, k) { const n = this.track.count, e = Math.round(m / this.track.seg); for (let j = 0; j < e; j += 2) if (this.plan[(i + j) % n] < this.plan[i] * k) return false; return true; }
  // (v0.206) 앞이 막혔고 길이 곧으면 앞차 옆으로 나가 다 지날 때까지 그 옆을 지킴 → { o 앞차, a 앞차까지 m, d 달릴 옆 자리, go 속도를 내도 되나 } (아니면 null)
  _pass(blk, i, v) {
    const c = this.car, t = this.track, S = AI.pass, lim = t.roadHalf - 1.2 + (t.wide ? t.wide[i] * 0.8 : 0);
    let P = this.pass;
    if (!P) {
      if (!this.duel || !blk || human(blk) || c.out || c.downT > 0 || v < 20 || c.boost.g < S.need[c.kind] || (blk.dmg && blk.dmg.dead) || !this._clear(i, 110, 0.9)) return null;
      P = this.pass = { o: blk, s: blk.trackD > 0 ? -1 : 1, t: 5, a: 0, d: 0, go: true };
    }
    P.a = this._ahead(P.o);
    P.go = (P.t -= 1 / 240) > 0 && this._clear(i, 45, 0.85); // 커브가 다가오면 속도는 그만 내고, 나란히 있으면 옆자리는 지킴 (바로 안으로 들어가면 옆차를 받음)
    if (P.a < -7 || P.a > (P.go ? 40 : 7) || P.t < -5 || (c.out && !c.out.hop) || c.downT > 0 || P.o.out) return (this.pass = null);
    P.d = clamp(P.o.trackD + P.s * S.side, -lim, lim);
    return P;
  }

  // 오래 멈춰 있거나 거꾸로 가면 도로로 복귀 (경주 중에만). 복귀하면 R처럼 조금 수리 (t: 초)
  // (부서진 차는 안 함: parkInput으로 길가에 섬)
  watchdog(dt, t = 0) {
    const c = this.car;
    if (c.out || c.ride || this.oops || (c.dmg && c.dmg.dead)) { this.stuckT = 0; this.backT = 0; return false; } // 맵 밖: 차가 알아서 복귀함
    this.stuckT = Math.abs(c.u) < 1 ? this.stuckT + dt : 0;
    this.backT = c.vAlong < -1 ? this.backT + dt : 0;
    if (this.stuckT > 2.5 || this.backT > 2) {
      c.resetToTrack(this.track);
      if (c.dmg) c.dmg.repair(t);
      this.stuckT = 0; this.backT = 0; this.side = 0;
      return true;
    }
    return false;
  }
}

// 부서진 차 (v0.034): 엔진은 꺼졌고, 가까운 길가로 붙으며 서서히 섬 (다른 차가 비켜 가게)
export function parkInput(c, track, out = {}) {
  const q = track.closest(c.x, c.y, c.hint, c.z);
  const side = (q.d >= 0 ? 1 : -1) * (track.roadHalf - 0.9); // 가까운 쪽 길가 (+ = 왼쪽)
  const N = track.count, j = (q.i + Math.round((6 + Math.max(0, c.u) * 0.5) / track.seg)) % N;
  const tx = track.x[j] - track.ty[j] * side, ty = track.y[j] + track.tx[j] * side;
  const dx = tx - c.x, dy = ty - c.y, ch = Math.cos(c.heading), sh = Math.sin(c.heading);
  const lx = dx * ch + dy * sh, ly = -dx * sh + dy * ch, L = c.p.a + c.p.b;
  out.steer = c.u > 0.5 ? c.steerFor(Math.atan((2 * L * ly) / (lx * lx + ly * ly || 1))) : 0;
  out.gas = 0;
  out.brake = c.u > 0.3 ? 0.35 : 1;
  out.hold = true;
  return out;
}
