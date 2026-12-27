// 탈것 승률·난이도 재기 (v0.206): 게임과 같은 규칙으로 레이스를 화면 없이 돌림 (한 판 4초쯤)
//   node tools/dev/winrate.mjs <맵,맵|all> <맵마다 판수> [난이도 easy|normal|hard] [씨앗] [사람 실력] [사람이 판마다 사고 나는 횟수]
//   사람 실력을 적으면 첫 차를 그 실력(한계 속도의 몇 배, 0.74 서툼 · 0.86 보통 · 0.97 잘함)으로 모는 사람으로 치고 그 사람의 순위를 알려 줌
//   ULT=1: 필살기를 켜고 (js/ult) · KINDS=classic,sport: 이 탈것들만 · ONE=classic: 첫 차는 늘 이것, 나머지는 다른 탈것 (한 탈것만 빨리 잴 때) · SET='arm.cost=.6,ult.classic=170': 값을 바꿔서
//   승률은 판수가 적으면 많이 흔들림: 탈것마다 100번쯤 나와야 ±4% (맵마다 45판 = 11분쯤)
import { MAPS, PLAY_MAPS } from '../../js/maps.js';
import { makeTrack } from '../../js/maketrack.js';
import { Car, collideCars, draftAll, rideAll, swapAll, kickAll } from '../../js/car.js';
import { ARM, armAll } from '../../js/classic/arm.js';
import { Rails } from '../../js/rails.js';
import { buildTerrain, makeGround } from '../../js/terrain.js';
import { buildObstacles } from '../../js/obstacles.js';
import { racingLine, speedPlan, Driver, AI, parkInput } from '../../js/ai.js';
import { Race, gridSpot } from '../../js/race.js';
import { CarStats, scoreRace } from '../../js/score.js';
import { ownerAll } from '../../js/rc/owner.js';
import { CHASE, chaseAll } from '../../js/chase.js';
import { towHit } from '../../js/sled/tow.js';
import { aiReact, launchFor } from '../../js/start.js';
import { VEHICLES } from '../../js/vehicles.js';
import { ULT, ULT_START, ultReset, ultAll } from '../../js/ult/ult.js';
import { MORPH, THROW } from '../../js/ult/classic.js';

const [maps = 'all', num = '10', level = 'normal', seed = '1', me = '0', oops = '0'] = process.argv.slice(2), ME = +me, dt = 1 / 240, held = { steer: 0, gas: 0, brake: 1, hold: true }, K = process.env.KINDS ? process.env.KINDS.split(',') : Object.keys(VEHICLES), ON = !!process.env.ULT;
let s = +seed * 7919 + 13; const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; Math.random = rnd;
for (const e of (process.env.SET || '').split(',').filter(Boolean)) { const [k, v] = e.split('='), [o, n, i] = k.split('.'); if (o === 'ult') ULT[n].cost = +v; else { const D = { arm: ARM, morph: MORPH, thr: THROW, chase: CHASE }[o]; if (i !== undefined) D[n][i] = +v; else D[n] = +v; if (o === 'morph' && n === 'dur') ULT.classic.dur = +v; } } const ONE = process.env.ONE || '';
const W = Object.fromEntries(K.map((k) => [k, { n: 0, win: 0, pos: 0, ult: 0, arm: 0 }])), A = { n: 0, chg: 0, still: 0, mePos: 0, meWin: 0, meLast: 0, near: 0, flip: 0, g2: 0, g4: 0 };
for (const id of maps === 'all' ? PLAY_MAPS : maps.split(',')) {
  const tr = makeTrack(MAPS[id]), T = buildTerrain(tr, tr.terrainOpts || undefined); tr.rails = new Rails(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T); tr.obstacles = buildObstacles(tr, T, {});
  const line = racingLine(tr), plan = speedPlan(tr, line);
  for (let g = 0; g < +num; g++) {
    tr.rails.reset(); tr.frost = null; const slots = [0, 1, 2, 3].sort(() => rnd() - 0.5), park = [{}, {}, {}, {}];
    const cars = slots.map((slot, k) => { const c = new Car(), q = gridSpot(tr, slot); { const O = ONE ? K.filter((k) => k !== ONE) : K; c.kind = ONE && !k ? ONE : O[Math.floor(rnd() * O.length)]; } c.abs = c.autoReturn = true; c.meta = { id: (ME && !k ? 'm' : 'a') + k }; c.reset(q.x, q.y, q.heading, q.z); c.hint = q.hint; c.step(0, held, tr); c.stats = new CarStats(); c.boostReset(); c.kind0 = c.kind; return c; });
    const D = cars.map((c, k) => { const d = new Driver(c, tr, line, plan, { seed: k + 1 }), hum = ME && !k; d.setLevel(hum ? 'normal' : level, { fit: !!ME && !hum, cut: hum ? 0 : AI.cut || 0 }); if (hum) { d.factor = ME; d.personal = 1; d.duel = false; } d.react = hum ? 0.3 + rnd() * 0.25 : aiReact(level, rnd); return d; });
    const race = new Race(tr, cars, 2), hit = Array.from({ length: +oops }, (_, k) => 15 + (110 / +oops) * (k + rnd())); let end = Infinity, lead = -1, chg = 0, near = 0, tot = 0;
    const X = { on: true, now: 0, t: 0, ev: [], rank: (c) => (race.rankOf(c) - 1) / 3, prog: (c) => race.progress(race.racer(c)), ok: (c) => !race.racer(c).done, ai: () => true }; if (ON) cars.forEach((c) => ultReset(c, ULT_START));
    for (let n = 0; !race.racers.every((r) => r.done) && race.time < end; n++) {
      const P = race.racers.map((r) => race.progress(r));
      cars.forEach((c, k) => {
        const d = D[k];
        if (c.dmg.dead) { if ((c.deadT += dt) < (c.canContinue ? 1.1 : 5)) { c.step(dt, parkInput(c, tr, park[k]), tr); return; } c.deadT = 0; if (c.canContinue) c.continueHere(tr); else { c.resetToTrack(tr); c.dmg.revive(); c.safeT = 2; } d.stuckT = d.backT = 0; d.side = 0; }
        if (race.racers[k].done) { c.step(dt, parkInput(c, tr, park[k]), tr); return; }
        if (ME && !k && hit.length && race.time > hit[0]) { // 사람 사고: 길가에 3.5초 서 있다가 복귀
          if (race.time > hit[0] + 3.5) { hit.shift(); c.resetToTrack(tr); } else { if (!c.stop) { c.stop = 1; const i = c.hint; c.x = tr.x[i] - tr.ty[i] * 5; c.y = tr.y[i] + tr.tx[i] * 5; } c.u = c.v = c.r = 0; c.step(dt, held, tr); return; }
        } else c.stop = 0;
        if (!d.go) { if (race.time < d.react) { c.step(dt, held, tr); return; } d.go = true; c.launchT = launchFor(d.react); c.stats.react = d.react; }
        if (ME && !k) d.factor = ME * (1 + 0.5 * CHASE.grip * c.chase); // (사람은 뒤처졌을 때 늘어난 접지를 씀)
        c.step(dt, d.control(ME && k ? P[0] - P[k] : 0, cars), tr); if (!(c.ownT > 0)) d.watchdog(dt, race.time);
      });
      draftAll(cars);
      for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) if (collideCars(cars[a], cars[b]) > 0.3) { cars[a].stats.contact(cars[b].meta.id, race.time); cars[b].stats.contact(cars[a].meta.id, race.time); }
      for (const c of cars) if (c.tow) for (const o of cars) if (o !== c) towHit(c, o);
      rideAll(cars, tr); swapAll(cars, tr, dt, null, []); kickAll(cars, dt, null, []); armAll(cars, tr, dt, null, [], race.time); ownerAll(cars, tr, dt, []);
      if (ON) { X.now += dt; X.t = race.time; X.on = race.time >= 0; ultAll(cars, tr, dt, X); for (const c of X.ev.splice(0)) W[c.kind0].ult++; if (cars.some((c) => !Number.isFinite(c.x + c.y + c.z + c.u))) throw new Error('NaN ' + cars.map((c) => c.kind)); }
      race.update(dt); chaseAll(cars, (c) => race.progress(race.racer(c)), dt); race.racers.forEach((r, k) => { if (r.done) cars[k].stats.finish(); else cars[k].stats.update(dt, cars[k], race.time, tr); });
      if (n % 24 === 0 && race.time > 8 && !race.racers.some((r) => r.done)) { const f = P.indexOf(Math.max(...P)); if (lead >= 0 && f !== lead) chg++; lead = f; tot++; if (P.some((p, k) => k && Math.abs(p - P[0]) < 40)) near++; }
      if (end === Infinity && race.racers.some((r) => r.finish !== null)) { end = race.time + 15; const Q = race.racers.map((r) => race.progress(r)).sort((a, b) => b - a); A.g2 += Q[0] - Q[1]; A.g4 += Q[0] - Q[3]; }
    }
    const st = race.standings(), res = scoreRace(st.map((r, k) => ({ id: r.car.meta.id, order: k + 1, finished: r.finish !== null, best: r.best, stats: (r.car.stats.finish(), r.car.stats.pack()) })), tr.length * 2);
    cars.forEach((c, k) => { const w = W[c.kind0]; w.n++; w.win += res.winner === c.meta.id; w.pos += st.findIndex((r) => r.car === c) + 1; w.arm += c.arms || 0; });
    A.flip += res.winner !== st[0].car.meta.id; A.n++; A.chg += chg; A.still += !chg; A.near += near / Math.max(1, tot); { const p = st.findIndex((r) => r.car === cars[0]) + 1; A.mePos += p; A.meWin += p === 1; A.meLast += p === 4; }
  }
}
const pc = (v) => `${Math.round(100 * v)}%`;
console.log(`1등이 들어올 때 2등까지 ${(A.g2 / A.n).toFixed(0)}m · 꼴찌까지 ${(A.g4 / A.n).toFixed(0)}m`);
if (ME) console.log(`사람(${ME}${+oops ? `, 사고 ${oops}번` : ''}) ${level} ${A.n}판: 평균 ${(A.mePos / A.n).toFixed(1)}등 · 1등 ${pc(A.meWin / A.n)} · 꼴찌 ${pc(A.meLast / A.n)} · 40m 안에 누가 있는 시간 ${pc(A.near / A.n)}`);
else for (const k of ONE ? [ONE] : K) { const w = W[k], p = w.win / Math.max(1, w.n); console.log(`${VEHICLES[k].name}: ${w.n}번 중 ${pc(p)} 이김 (±${Math.round(100 * Math.sqrt((p * (1 - p)) / Math.max(1, w.n)))}) · 평균 ${(w.pos / Math.max(1, w.n)).toFixed(1)}등${ON ? ` · 필살기 판마다 ${(w.ult / Math.max(1, w.n)).toFixed(1)}번` : ''}${w.arm ? ` · 로봇 팔 ${(w.arm / Math.max(1, w.n)).toFixed(1)}번` : ''}`); }
console.log(`${A.n}판 · 선두가 바뀐 횟수 판마다 ${(A.chg / A.n).toFixed(1)}번 · 한 번도 안 바뀐 판 ${pc(A.still / A.n)} · 먼저 들어온 차가 점수에서 진 판 ${pc(A.flip / A.n)}`);
