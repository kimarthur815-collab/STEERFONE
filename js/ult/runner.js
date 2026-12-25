// 마라토너 필살기 '잔상' (사용자 "마라토너는 약간 사이버펑크 느낌으로 싼데비스탄처럼 오마주" — 이름과 모습은 우리 것):
//   누르면 dur초 동안 세상이 느려짐: 나는 조금만(me배), 나머지는 많이(k배) — 사용자 "마라토너도 조금만 느려지고 따른 애들은 0.3배". 달린 자리에는 네온 잔상이 남음 (그림 js/ult/neon.js)
//   남의 탈것은 시간이 k배로 흐름 (c.slowK — js/car.js step이 물리 스텝을 그만큼 짧게 셈): 달리던 빠르기를 그대로 간직한 채 천천히 움직이다가, 끝나면 이어서 달림
//   나는 그동안 안 넘어지고 안 부딪힘. 앞에 있는 차는 지붕을 딛고 넘어감 (딛힌 차는 내구도가 조금 닳음)
// 온라인: 켠 사람은 켰다는 소식만 보내고, 느려지는 것과 딛히는 것은 모든 기기가 제 차를 스스로 셈. 순수 JS (물리·시험·그림이 같이 씀). 값은 임시값
import { syncClock } from './classic.js';

export const RUSH = {
  dur: 4.6, force: 1.25, // 켜져 있는 초 · 미는 힘 배율
  k: 0.3, me: 0.8, in: 0.22, out: 0.6, // 남의 시간이 흐르는 빠르기 · 내 시간이 흐르는 빠르기 · 느려지는 데·돌아오는 데 걸리는 초
  stop: [0.14, 0.05, 0.07], // (혼자 할 때만) 켜는 순간 모두 이만큼 느려짐 · 그대로 있는 초 · 풀리는 초 (게임 시간으로)
  hp: 4, again: 1.5, reach: [0.3, 0.35], // 딛힌 차가 닳는 내구도 % · 같은 차를 또 딛기까지 초 · 발이 닿는 여유 [앞뒤, 옆] m
  after: 0.6, // 끝난 뒤에도 안 부딪히는 초
  hop: { far: [7.5, 6.5], side: [0.25, 1.1], over: { horse: 2.05, runner: 1.6, bike: 1.3, sled: 1.0, rc: 0.3, sport: 0.84, classic: 1.13, bit: 0.96 }, roof: { sport: 1.17, classic: 1.47, bit: 1.28, sled: 1.2 } }, // 넘기 시작하는·내려서는 거리 m · 옆으로 [다, 안] 뜨는 거리 · 탈것마다 뜨는 높이 m (발은 접고 있어서 지붕보다 낮게) · 발이 닿는 지붕 높이
  ai: [5, 170], // AI: 이 거리 안에 앞차가 있으면 씀 m
};
const STEPS = new Set(['sport', 'classic', 'bit', 'sled']); // 딛고 넘어가는 탈것 (나머지는 그냥 뛰어넘음)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };

// 켠 뒤 t초: 얼마나 들어와 있나 0~1 · 그때 남의 시간이 흐르는 빠르기
export const rushIn = (t) => (t > 0 && t < RUSH.dur ? Math.min(sm(t / RUSH.in), sm((RUSH.dur - t) / RUSH.out)) : 0);
export const rushK = (t) => 1 - (1 - RUSH.k) * rushIn(t);
export const rushMe = (t) => 1 - (1 - RUSH.me) * rushIn(t);
export const rushTime = (c, lag = 0) => (c.rush ? Math.max(0.001, c.rush.t - lag) : 0); // 켠 뒤 초 (그림)
export function rushSlow(t) { const [k, a, b] = RUSH.stop; return 1 - (1 - k) * (1 - sm((t - a) / b)); } // (혼자 할 때 켜는 순간: 시간이 멎는 듯하게)
// 지금 세상이 흐르는 빠르기 (필살기를 켠 마라토너가 있으면 느림)
export function rushWorld(cars) { let k = 1; for (const c of cars) if (c && c.rush) k = Math.min(k, rushK(c.rush.t)); return k; }

export function rushStart(c) { c.rush = { t: 0, n: c.ult ? c.ult.n : 0, hit: new Map() }; c.ultF = RUSH.force; c.slowK = 1; c.rushes = (c.rushes || 0) + 1; }
export function rushStep(c, cars, track, dt) {
  const U = c.ult; if (!c.rush || (U && c.rush.n !== U.n)) { rushStart(c); if (U) c.rush.t = Math.max(0, RUSH.dur - U.t); } // (온라인 남의 마라토너)
  const S = c.rush; S.t += dt; if (c.remote && U) syncClock(S, RUSH.dur - U.t);
  if (!c.remote) c.ultF = RUSH.force; c.passT = Math.max(c.passT || 0, 0.12);
}
// 완주·탈락한 뒤: 바로 멎지 않고 out초에 걸쳐 풀림 (다 풀릴 때까지 true)
export function rushStop(c) { const S = c.rush, R = RUSH; if (!S) return false; const t = R.dur - R.out * Math.min(1, S.t / R.in); if (S.t < t) { S.t = t; if (c.ult) c.ult.t = Math.max(1e-6, R.dur - t); } return true; }
export function rushEnd(c) { c.rush = null; c.passT = Math.max(c.passT || 0, RUSH.after); }

// 물리 스텝마다 (모두 움직인 뒤): 저마다 시간이 흐르는 빠르기 + 이 기기의 차가 딛혔나
export function rushAll(cars, dt, o) {
  let any = null; for (const c of cars) if (c.rush) (any || (any = [])).push(c);
  if (!any) { for (const c of cars) if (c.slowK !== 1) c.slowK = c.coldK = 1; return; }
  for (const c of cars) {
    if (c.rush) { c.slowK = c.coldK = rushMe(c.rush.t); continue; } let k = 1; for (const e of any) k = Math.min(k, rushK(e.rush.t)); c.slowK = c.coldK = k; // (coldK: 세상 색이 차가워지는 몫 — 폭발로 느려질 때는 안 바뀜)
    if (c.remote || !c.dmg || c.gone || c.out || c.dmg.dead || c.held || c.thrown || c.robotOn || c.big || c.sky > 0.15 || c.safeT > 0 || c.glitch || !STEPS.has(c.kind) || (o && o.ok && !o.ok(c))) continue;
    for (const e of any) {
      const at = e.rush.hit.get(c); if (e.gone || e.out || rushIn(e.rush.t) < 0.5 || (at !== undefined && e.rush.t - at < RUSH.again) || !over(e, c, RUSH.reach[0], RUSH.reach[1])) continue;
      e.rush.hit.set(c, e.rush.t); tread(c, e, o);
    }
  }
}
// e가 c의 지붕 위에 있나
function over(e, c, f, l) { const dx = e.x - c.x, dy = e.y - c.y, ch = Math.cos(c.heading), sh = Math.sin(c.heading); return Math.abs(dx * ch + dy * sh) < c.p.halfLength + f && Math.abs(-dx * sh + dy * ch) < c.p.halfWidth + l && Math.abs(e.z - c.z) < 2.5; }
function tread(c, e, o) { // 지붕을 딛고 감: 살짝 눌렸다 올라오고 조금 닳음
  if (e.meta && c.stats) c.stats.contact(e.meta.id, o ? o.t : 0); c.touched = true; c.treads = (c.treads || 0) + 1;
  c.dmg.roll((RUSH.hp * c.dmg.tough) / clamp(c.dmg.tough, 0.7, 1.3), 0, 0, 1); c.kickL = (c.kickL || 0) + 2.2; c.hit = Math.max(c.hit || 0, 3);
}
export function rushAi(c, cars, track) { // 앞에 따라잡을 차가 있을 때 (굽이가 이어지는 곳은 아껴 둠)
  const L = track.length, A = RUSH.ai; for (const e of cars) { if (e === c || e.gone || e.dmg.dead) continue; let d = e.trackS - c.trackS; d -= Math.round(d / L) * L; if (d > A[0] && d < A[1]) return 1; } return 0;
}

// 앞에 있는 탈것을 넘느라 뜬 높이 m (보이는 자리만으로 셈 — 온라인·리플레이에서도 같음). v 마라토너, o 남의 탈것 { x, y, heading }, k 종류, hl·hw 반 길이·너비
export function rushHop(v, o, k, hl, hw) {
  const H = RUSH.hop, dx = v.x - o.x, dy = v.y - o.y, ch = Math.cos(o.heading), sh = Math.sin(o.heading), side = Math.cos(v.heading - o.heading) >= 0 ? 1 : -1, p = (dx * ch + dy * sh) * side, q = Math.abs(-dx * sh + dy * ch);
  const a = -hl - H.far[0], b = hl + H.far[1]; if (p <= a || p >= b || q >= hw + H.side[1] || Math.abs(v.z - o.z) > 2.5) return 0;
  const w = 1 - sm((q - hw - H.side[0]) / (H.side[1] - H.side[0])), s = p < 0 ? (p - a) / (-a) : (b - p) / b; return (H.over[k] || 1.3) * Math.sin(Math.min(1, s * 1.12) * Math.PI * 0.5) ** 0.85 * w;
}
export const rushTreads = (k) => STEPS.has(k); // 딛고 넘어가는 탈것인가 (그림)
