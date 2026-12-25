// 필살기 하나가 얼마나 센지 (사용자 "사기성에 따라 게이지 바뀌게"): 같은 판을 두 번 돌려서(쓴 판·안 쓴 판) 20초 뒤 남들과의 거리 차이가 얼마나 달라졌는지
//   node tools/dev/ultpower.mjs <탈것,탈것|all> <탈것마다 판수> [씨앗] [뒤 초]  → 탈것마다 번 거리 m(±표준 오차) · 제가 앞으로 간 것과 남이 늦어진 것 · 바뀐 순위 · 남이 잃은 내구도
//   SET='rc.run=4.3' 처럼 값을 바꿔 재 볼 수 있음
//   한 판 = AI 넷이 달리다가 18초쯤에 첫 차의 게이지가 다 참 (쓰는 때는 AI가 고름). 두 판은 그때까지 똑같음
import { MAPS, PLAY_MAPS } from '../../js/maps.js';
import { makeTrack } from '../../js/maketrack.js';
import { Car, collideCars, draftAll, rideAll, swapAll, kickAll } from '../../js/car.js';
import { Rails } from '../../js/rails.js';
import { buildTerrain, makeGround } from '../../js/terrain.js';
import { buildObstacles } from '../../js/obstacles.js';
import { racingLine, speedPlan, Driver, AI, parkInput } from '../../js/ai.js';
import { Race, gridSpot } from '../../js/race.js';
import { CarStats } from '../../js/score.js';
import { ownerAll } from '../../js/rc/owner.js';
import { chaseAll } from '../../js/chase.js';
import { towHit } from '../../js/sled/tow.js';
import { aiReact, launchFor } from '../../js/start.js';
import { VEHICLES } from '../../js/vehicles.js';
import { ultReset, ultAll, ULT } from '../../js/ult/ult.js';
import { VOLT } from '../../js/ult/volt.js'; import { RAID } from '../../js/ult/raid.js'; import { FIRE } from '../../js/ult/sport.js'; import { HERD } from '../../js/ult/horse.js'; import { ICE } from '../../js/ult/sled.js'; import { MORPH, THROW } from '../../js/ult/classic.js'; import { ARM, armAll } from '../../js/classic/arm.js'; import { EJECT } from '../../js/ult/bike.js'; import { RUSH } from '../../js/ult/runner.js';

// 값을 바꿔서 재 보기: SET='rc.run=4.3,rc.dur=6.3' node tools/dev/ultpower.mjs rc 20
for (const e of (process.env.SET || '').split(',').filter(Boolean)) { const [k, v] = e.split('='), [o, n, i] = k.split('.'), D = { rc: VOLT, bit: RAID, sport: FIRE, horse: HERD, sled: ICE, classic: MORPH, thr: THROW, arm: ARM, bike: EJECT, runner: RUSH }[o]; if (i !== undefined) D[n][i] = +v; else D[n] = +v; if (n === 'dur' && ULT[o]) ULT[o].dur = +v; }

const [kinds = 'all', num = '20', seed0 = '1', after = '20'] = process.argv.slice(2), dt = 1 / 240, held = { steer: 0, gas: 0, brake: 1, hold: true }, KS = Object.keys(VEHICLES);
let s = 1; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const M = {}; const world = (id) => M[id] || (M[id] = (() => { const tr = makeTrack(MAPS[id]), T = buildTerrain(tr, tr.terrainOpts || undefined); tr.rails = new Rails(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T); tr.obstacles = buildObstacles(tr, T, {}); const line = racingLine(tr); return { tr, line, plan: speedPlan(tr, line) }; })());
function play(id, kind, seed, on) {
  const { tr, line, plan } = world(id); s = seed * 7919 + 13; tr.rails.reset(); tr.frost = null; const slots = [0, 1, 2, 3].sort(() => Math.random() - 0.5), park = [{}, {}, {}, {}], T0 = 14 + 8 * Math.random();
  const cars = slots.map((slot, k) => { const c = new Car(), q = gridSpot(tr, slot); c.kind = k ? KS[Math.floor(Math.random() * KS.length)] : kind; c.abs = c.autoReturn = true; c.meta = { id: 'a' + k }; c.reset(q.x, q.y, q.heading, q.z); c.hint = q.hint; c.step(0, held, tr); c.stats = new CarStats(); c.boostReset(); return c; }), me = cars[0];
  const D = cars.map((c, k) => { const d = new Driver(c, tr, line, plan, { seed: k + 1 }); d.setLevel('normal', { cut: AI.cut || 0 }); d.react = aiReact('normal', Math.random); return d; }), race = new Race(tr, cars, 3), X = { on: true, now: 0, t: 0, ev: [], rank: () => 0, prog: null, ok: (c) => !race.racer(c).done, ai: () => true };
  let used = -1; const end = T0 + 9 + +after; for (let n = 0; race.time < (used >= 0 ? used + +after : end); n++) {
    const P = race.racers.map((r) => race.progress(r)); cars.forEach((c, k) => { const d = D[k]; if (c.dmg.dead) { if ((c.deadT += dt) < (c.canContinue ? 1.1 : 5)) { c.step(dt, parkInput(c, tr, park[k]), tr); return; } c.deadT = 0; if (c.canContinue) c.continueHere(tr); else { c.resetToTrack(tr); c.dmg.revive(); c.safeT = 2; } d.stuckT = d.backT = 0; d.side = 0; } if (!d.go) { if (race.time < d.react) { c.step(dt, held, tr); return; } d.go = true; c.launchT = launchFor(d.react); } c.step(dt, d.control(0, cars), tr); if (!(c.ownT > 0)) d.watchdog(dt, race.time); });
    draftAll(cars); for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) if (collideCars(cars[a], cars[b]) > 0.3) { cars[a].stats.contact(cars[b].meta.id, race.time); cars[b].stats.contact(cars[a].meta.id, race.time); }
    for (const c of cars) if (c.tow) for (const o of cars) if (o !== c) towHit(c, o); rideAll(cars, tr); swapAll(cars, tr, dt, null, []); kickAll(cars, dt, null, []); armAll(cars, tr, dt, null, [], race.time); ownerAll(cars, tr, dt, []);
    if (on && race.time >= T0) { if (!me.ult) { ultReset(me); me.ult.g = 1; me.g0 = 1; } me.ult.g = used >= 0 ? 0 : 1; X.now += dt; X.t = race.time; ultAll(cars, tr, dt, X); if (X.ev.splice(0).length && used < 0) { used = race.time; me.hp0 = cars.map((c) => c.dmg.hp); } }
    if (process.env.TRACE && n % 120 === 0 && race.time > T0 - 1) (play.tr = play.tr || []).push([on ? 1 : 0, +race.time.toFixed(1), Math.round(race.progress(race.racers[0])), Math.round(me.kmh), used >= 0 ? +(race.time - used).toFixed(1) : -1, cars.slice(1).map((c, k) => Math.round(race.progress(race.racers[k + 1]))).join('/')]); race.update(dt); chaseAll(cars, (c) => race.progress(race.racer(c)), dt); race.racers.forEach((r, k) => { cars[k].stats.update(dt, cars[k], race.time, tr); }); if (!on && used < 0 && play.at >= 0 && race.time >= play.at) used = play.at; // (안 쓴 판은 쓴 판과 같은 때까지)
  }
  play.at = on ? used : -1; const P = race.racers.map((r) => race.progress(r)); return { used, me: P[0], ot: (P[1] + P[2] + P[3]) / 3, rank: 1 + P.slice(1).filter((p) => p > P[0]).length, hp: cars.slice(1).reduce((a, c) => a + (c.dmg.dead ? 100 : 100 - c.dmg.hp), 0) / 3 };
}
play.at = -1; const st = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return [m, Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1) / a.length)]; };
for (const kind of kinds === 'all' ? KS : kinds.split(',')) {
  const G = [], A = [], B = [], RK = [], HP = []; let no = 0; for (let i = 0; i < +num; i++) { const id = PLAY_MAPS[i % PLAY_MAPS.length], sd = +seed0 * 1000 + i, a = play(id, kind, sd, true); if (a.used < 0) { no++; play.at = -1; continue; } const b = play(id, kind, sd, false); play.at = -1; G.push(a.me - a.ot - (b.me - b.ot)); A.push(a.me - b.me); B.push(b.ot - a.ot); RK.push(b.rank - a.rank); HP.push(a.hp - b.hp); }
  const g = st(G), f = (x) => (x >= 0 ? '+' : '') + x.toFixed(0); console.log(`${kind.padEnd(8)} 번 거리 ${f(g[0])}m ±${g[1].toFixed(0)} (내가 ${f(st(A)[0])} · 남이 ${f(-st(B)[0])}) · 순위 ${st(RK)[0].toFixed(2)}칸 · 남 내구도 −${st(HP)[0].toFixed(0)}% · 지금 값 ${ULT[kind].cost}${no ? ` · 못 씀 ${no}` : ''}`);
}
if (process.env.TRACE) { const A = play.tr.filter((a) => a[0]), B = play.tr.filter((a) => !a[0]); A.forEach((a) => { const b = B.find((q) => q[1] === a[1]); if (b) console.log(a[1], 'ult', a[4], 'me', a[2], a[3] + 'km/h', '| 없이', b[2], b[3] + 'km/h', '| 차이', a[2] - b[2], '| 남', a[5], '없이', b[5]); }); }
