// 필살기 (사용자 결정 2026-12-24): 탈것마다 하나씩, 화면 아래 가운데 동그란 게이지가 다 차면 단추 한 번으로 씀
//   채우기 = 사용자 "1,2로 하고 사기성에 따라 게이지 바뀌게": 잘 달리면 차고(추월 · 드리프트 · 점프대 · 지름길 · 부수기) + 가만히 있어도 차는데 뒤처질수록 빨리.
//   센 필살기일수록 많이 모아야 함 (ULT[종류].cost). 값은 모두 임시값 — README '임의로 정한 것'
// 순수 JS (게임·시험이 같이 씀). 그림은 js/ult/view.js, 동그란 게이지는 js/ult/hud.js
import { ko } from '../ko.js';
import { SCORE } from '../score.js';
import { FIRE, fireStart, fireStep, fireBurn, fireAi } from './sport.js';
import { HERD, herdStart, herdStep, herdEnd, herdAi, herdAll } from './horse.js';
import { ICE, iceStart, iceStep, iceAll, iceAi } from './sled.js';
import { EJECT, ejectStart, ejectStep, ejectEnd, ejectStop, ejectAi, ejectNo, ejectTarget, hushAll } from './bike.js';
import { RUSH, rushStart, rushStep, rushEnd, rushStop, rushAll, rushAi } from './runner.js';
import { RAID, raidStart, raidStep, raidEnd, raidStop, raidAi, raidNo } from './raid.js';
import { VOLT, voltStart, voltStep, voltEnd, voltStop, voltAi, voltNo, voltAgain, voltMore, voltPast } from './volt.js';
import { MORPH, morphStart, morphStep, morphEnd, morphStop, morphAi, morphAgain, morphMore, morphThink, throwTarget, throwClear, carriedPlace, carried, ultBusy } from './classic.js';
export { ultBusy };

// cost: 다 차는 데 드는 점수 (사용자 "사기성에 따라 게이지 바뀌게": tools/dev/ultpower.mjs로 잰 세기 차례 — 20초 뒤 남들과 벌어진 거리 + 깎은 내구도) · dur: 켜져 있는 초 · start/step/end/ai: 켜는 순간 · 켜져 있는 동안 물리 스텝마다 · 끝날 때 · AI가 지금 쓰면 좋은지 0~1
//   no: 지금은 못 쓰는 까닭 (''이면 쓸 수 있음 — 못 쓰면 게이지는 그대로) · aim: 노리는 상대 (표시용) · free: 노리는 상대가 없어도 쓸 수 있음 · again: 쓰는 동안 한 번 더 누르면 · more: 지금 그럴 수 있나 (0 아니오 · 1 예 · 2 지금이 좋음) · act: 그 이름 · mark: 그때 노리는 상대 (표시용) · think: 쓰는 동안 AI가 할 일 (0.1초마다) · past: 부서진 뒤에도 마저 이어감 · stop: 완주·탈락한 뒤에도 하던 걸 마저 끝내야 하면 true (떠 있으면 내려앉고, 폭주 중이면 줄이고 — 없거나 false면 바로 끝)
export const ULT = {
  sport: { name: () => ko('불길'), cost: 95, dur: FIRE.dur, start: fireStart, step: fireStep, ai: fireAi },
  horse: { name: () => ko('말 떼'), cost: 110, dur: HERD.dur, start: herdStart, step: herdStep, end: herdEnd, ai: herdAi },
  sled: { name: () => ko('빙판'), cost: 115, dur: ICE.dur, start: iceStart, step: iceStep, ai: iceAi },
  classic: { name: () => ko('변신'), cost: 160, dur: MORPH.dur, start: morphStart, step: morphStep, end: morphEnd, stop: morphStop, ai: morphAi, again: morphAgain, more: morphMore, mark: (c, cars, track, o) => (morphMore(c, cars, track, o) ? throwTarget(c, cars, track, o && o.ok) : null), think: morphThink, act: () => ko('앞차 던지기') },
  bike: { name: () => ko('오토바이 날리기'), cost: 105, dur: EJECT.dur, start: ejectStart, step: ejectStep, end: ejectEnd, stop: ejectStop, ai: ejectAi, no: ejectNo, aim: (c, cars, track, o) => ejectTarget(c, cars, track, o), free: true },
  runner: { name: () => ko('잔상'), cost: 125, dur: RUSH.dur, start: rushStart, step: rushStep, end: rushEnd, stop: rushStop, ai: rushAi },
  bit: { name: () => ko('슈팅 모드'), cost: 175, dur: RAID.dur, start: raidStart, step: raidStep, end: raidEnd, stop: raidStop, ai: raidAi, no: raidNo },
  rc: { name: () => ko('배터리 과충전'), cost: 150, dur: VOLT.dur, start: voltStart, step: voltStep, end: voltEnd, stop: voltStop, ai: voltAi, no: voltNo, again: voltAgain, more: voltMore, act: () => ko('눌러서 터뜨리기'), past: voltPast },
};
// 1초마다 저절로 [1등, 꼴찌] · 추월 (같은 차는 wait초에 한 번) · 드리프트 (미끄러지며 돈 굽이 1°에 turn × 평가마다 — v0.235 사용자 "그냥 대충 왼오로 드리프트 마구하면 궁이 차는 문제": 예전엔 평가 한 번마다 4·8·14점이라 곧은 길에서 흔들기만 해도 1분에 두세 번 찼음) · 점프대 · 지름길 [줄인 1m에, 최대] · 깎은 내구도 1%에 · 완전히 부숨
export const FILL = { time: [0.45, 1.2], pass: 12, wait: 20, gap: 1.5, early: 4, drift: { turn: 0.08, GOOD: 0.5, GREAT: 1, PERFECT: 1.4 }, jump: 8, cut: [0.1, 15], dealt: 0.6, kill: 25 };
const TICK = 0.1, WANT = 0.7; // 채우기는 1초에 10번만 셈 · 누른 걸 기억하는 초
const AI_USE = { wait: [0.6, 2.6], late: 9 }; // AI: 쓰기 좋은 때가 온 뒤 이만큼 있다가 · 다 찬 뒤 이만큼 지나면 그냥 씀 (초)

export const ultNew = () => ({ g: 0, t: 0, n: 0, k: null, req: false, full: 0, add: null, adds: 0, w: null, ai: 0, no: '', nos: 0, aim: null, want: 0, cut: false }); // (no·nos: 눌렀는데 못 쓴 까닭·횟수)
export const ULT_START = 0.3; // (v0.238 사용자가 고른 3번) 레이스는 이만큼 찬 채로 출발: 2바퀴로는 셋 중 한 판이 한 번도 못 쓰고 끝났음
export const ultReset = (c, g = 0) => { c.ult = ultNew(); c.ult.g = g; c.ultF = 1; c.burnT = c.burnK = 0; throwClear(c); c.herd = null; c.iceU = 0; c.bomb = c.bombO = null; c.rush = c.raid = c.volt = c.vcoast = null; c.slowK = c.coldK = 1; c.hushT = -1; return c.ult; };
export const ultName = (kind) => (ULT[kind] ? ULT[kind].name() : '');
export const ultOn = (c) => !!(c.ult && c.ult.t > 0); // 지금 쓰는 중
export const ultHas = (c) => !!ULT[c.kind] && !c.swap; // 이 탈것에 필살기가 있음 (자리를 뺏거나 뺏긴 동안은 못 씀)

// 채움: why = 화면에 잠깐 보일 까닭 ('추월' …, 없으면 안 보임)
export function ultFill(c, pts, why = '') {
  const U = c.ult; if (!U || !(pts > 0) || U.t > 0 || !ultHas(c)) return;
  const was = U.g; U.g = Math.min(1, U.g + pts / ULT[c.kind].cost);
  if (why && was < 1 && Math.round((U.g - was) * 100) > 0) U.add = { n: ++U.adds, why, p: Math.round((U.g - was) * 100) }; // (1%도 안 되면 글은 안 띄움)
}

// 지금 쓸 수 있나 (구르는 중·부서짐·쓰러짐이면 못 씀 — 게이지는 그대로)
export const ultCan = (c) => !!c.ult && c.ult.g >= 1 && !(c.ult.t > 0) && ultHas(c) && !c.dmg.dead && !(c.out && !c.out.upright) && !c.down && !c.riding && !c.gone && !carried(c); // (들려 있거나 날아가는 중에도 못 씀 — 예전엔 켜졌다가 내려앉으며 자리가 튀었음)

export function ultStart(c, cars, track, o = null) {
  const U = c.ult, D = ULT[c.kind]; if (!U || !D) return false;
  const no = D.no ? D.no(c, cars, track, o) : ''; if (no) { U.no = no; U.nos++; return false; }
  U.g = 0; U.full = 0; U.t = D.dur; U.k = c.kind; U.n++; U.ai = 0; U.aim = null;
  if (D.start) D.start(c, cars, track, o);
  return true;
}
export function ultEnd(c) { const U = c.ult; if (!U) return; const D = ULT[U.k]; U.t = 0; U.k = null; c.ultF = 1; if (D && D.end) D.end(c); }

// 물리 스텝마다 (모두 움직인 뒤에 한 번).
//   o: { on 지금 쓰고 채울 수 있음(레이스 중), rank(c) 0 = 1등 ~ 1 = 꼴찌, prog(c) 간 거리 m (없으면 추월 안 셈), ok(c) 아직 달리는 차, t 레이스 시각, ev: [] 이 기기에서 켠 것, fill(c) 저절로 차는 빠르기 배율 }
export function ultAll(cars, track, dt, o) {
  for (const c of cars) {
    const U = c.ult; if (!U) continue;
    if (U.cut) { U.cut = false; if (U.t > 0) ultEnd(c); } // (몸을 옮기던 중에 다른 데로 놓임 — js/car.js reset)
    if (U.t > 0) {
      const D = ULT[U.k], h = c.rush ? dt : dt * (c.slowK ?? 1); U.t = Math.max(0, U.t - h); // (느려진 탈것은 필살기도 느리게 흐름)
      if (U.k !== c.kind || c.gone || !D || (c.dmg.dead && !(D.past && D.past(c)))) { ultEnd(c); continue; }
      if (D.step) D.step(c, cars, track, h, o);
      if (!(U.t > 0)) ultEnd(c);
    }
    if (c.remote) { U.req = false; continue; }
    if (!o.on || (o.ok && !o.ok(c))) { U.req = false; U.want = 0; if (U.t > 0 && o.ok && !o.ok(c)) { const D = ULT[U.k]; if (!(D && D.stop && D.stop(c, cars, track))) ultEnd(c); } continue; }
    if ((U.tick = (U.tick || 0) + dt) >= TICK) {
      fill(c, cars, U.tick, o); const D = ULT[c.kind], bot = !!(o.ai && o.ai(c)); if (bot) { if (!(U.t > 0)) think(c, cars, track, U.tick); else if (ULT[U.k] && ULT[U.k].think) ULT[U.k].think(c, cars, track, o); } U.tick = 0;
      U.aim = bot || !D ? null : U.t > 0 ? (D.mark ? D.mark(c, cars, track, o) : null) : D.aim && ultCan(c) ? D.aim(c, cars, track, o) : null;
    }
    if (U.req) { U.req = false; const D = ULT[U.k]; if (U.t > 0) { if (D && D.again) D.again(c, cars, track, o); } else if (U.g >= 1) U.want = WANT; }
    if (U.want > 0) { // 누른 뒤 잠깐은 기억함: 떠 있거나 구르는 동안 눌렀으면 바퀴가 땅에 닿자마자 켜짐 (예전엔 그냥 안 먹었음)
      U.want -= dt; const D = ULT[c.kind], no = !ultCan(c) ? 'wait' : D.no ? D.no(c, cars, track, o) : '';
      if (!(U.g >= 1) || U.t > 0) U.want = 0; else if (no === '' || !['wait', 'off'].includes(no) || (no === 'off' && U.want <= 0)) { U.want = 0; if (ultStart(c, cars, track, o) && o.ev) o.ev.push(c); }
    }
  }
  for (const c of cars) if (c.held || c.thrown) { const by = c.held ? c.held.by.meta && c.held.by.meta.id : c.thrown.by; if (by && c.stats) c.stats.contact(by, o.t); if (c.held) carriedPlace(c, track); } // (던진 쪽이 깎은 것으로 셈 · 로봇이 움직인 자리에 맞게)
  herdAll(cars, dt); fireBurn(cars, dt, o); iceAll(cars, track, dt, o); rushAll(cars, track, dt, o); hushAll(cars, dt);
}

// 이번 0.1초 동안 잘 달린 만큼
function fill(c, cars, dt, o) {
  const U = c.ult, S = c.stats, W = U.w || (U.w = { rated: S && S.rated ? S.rated.n : 0, jumps: c.jumps || 0, cut: S ? S.cut : 0, seen: new Map() });
  const F = FILL, r = o.rank ? o.rank(c) : 1;
  ultFill(c, (F.time[0] + (F.time[1] - F.time[0]) * r) * dt * (o.fill ? o.fill(c) : 1));
  if (S) {
    if (S.rated && S.rated.n !== W.rated) { W.rated = S.rated.n; ultFill(c, F.drift.turn * (S.rated.turn || 0) * (F.drift[S.rated.rate] || 0), ko('드리프트')); }
    if (S.cut > W.cut) { ultFill(c, Math.min(F.cut[1], (S.cut - W.cut) * F.cut[0]), ko('지름길')); }
    W.cut = S.cut;
  }
  if ((c.jumps || 0) > W.jumps) ultFill(c, F.jump, ko('점프'));
  W.jumps = c.jumps || 0;
  const me = o.prog && c.meta ? o.prog(c) : null;
  for (const e of cars) {
    if (e === c || !e.meta) continue;
    let q = W.seen.get(e); if (!q) W.seen.set(e, (q = { side: 0, at: -1e9, hp: e.dmg.hp, dead: e.dmg.dead }));
    // 추월: 뒤에 있다가 앞으로 (gap m 넘게 차이 날 때만 앞·뒤로 침)
    if (me !== null) { const d = me - o.prog(e), s = d > F.gap ? 1 : d < -F.gap ? -1 : q.side; if (s > 0 && q.side < 0 && o.t > F.early && o.t - q.at > F.wait && !e.dmg.dead && !(e.out && !e.out.upright) && (!o.ok || o.ok(e))) { q.at = o.t; ultFill(c, F.pass, ko('추월')); } q.side = s; }
    // 부수기: 내가 부딪힌(태운) 뒤 줄어든 내구도 — 점수 합산과 같은 기준 (js/score.js SCORE.credit)
    const E = e.stats, lost = q.hp - e.dmg.hp, mine = E && E.by === c.meta.id && o.t - E.byT <= SCORE.credit;
    if (!q.dead && e.dmg.dead) { const D = E && !e.remote ? E.deaths[E.deaths.length - 1] : null; if (D ? D.by === c.meta.id : E && E.by === c.meta.id && o.t - E.byT <= SCORE.killCredit) ultFill(c, F.kill, ko('부숨')); }
    else if (lost > 0 && mine) { q.sum = (q.sum || 0) + lost; if (q.sum >= 3) { ultFill(c, q.sum * F.dealt, ko('부딪힘')); q.sum = 0; } }
    q.hp = e.dmg.hp; q.dead = e.dmg.dead;
  }
}

// AI: 다 차면 쓰기 좋은 때를 기다렸다가 씀
function think(c, cars, track, dt) {
  const U = c.ult; if (!ultCan(c)) { U.ai = U.full = 0; return; }
  U.full += dt; const k = ULT[c.kind].ai ? ULT[c.kind].ai(c, cars, track) : 1;
  if (k > 0) { if (!(U.ai > 0)) U.ai = AI_USE.wait[0] + Math.random() * (AI_USE.wait[1] - AI_USE.wait[0]); U.ai -= dt * k; if (U.ai <= 0) U.req = true; }
  if (U.full > AI_USE.late) U.req = true;
}
