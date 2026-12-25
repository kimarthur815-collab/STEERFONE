// 무작위로 모는 사람 + AI로 레이스를 화면 없이 돌리며 이상한 상태를 찾음
//   node tools/dev/fuzz.mjs <맵> <씨앗 시작> <판수> [초] [사람 수]
import { MAPS } from '../../js/maps.js';
import { makeTrack } from '../../js/maketrack.js';
import { Car, collideCars, draftAll, rideAll, swapAll, kickAll } from '../../js/car.js';
import { armAll } from '../../js/classic/arm.js';
import { Rails } from '../../js/rails.js';
import { buildTerrain, makeGround } from '../../js/terrain.js';
import { buildObstacles } from '../../js/obstacles.js';
import { racingLine, speedPlan, Driver, AI, parkInput } from '../../js/ai.js';
import { Race, gridSpot } from '../../js/race.js';
import { CarStats, scoreRace } from '../../js/score.js';
import { ownerAll } from '../../js/rc/owner.js';
import { chaseAll } from '../../js/chase.js';
import { towHit } from '../../js/sled/tow.js';
import { aiReact, launchFor } from '../../js/start.js';
import { VEHICLES } from '../../js/vehicles.js';

const [id = 'desert', seed0 = '1', num = '5', secs = '60', hum = '1', only = ''] = process.argv.slice(2), dt = 1 / 240, held = { steer: 0, gas: 0, brake: 1, hold: true }, K = Object.keys(VEHICLES);
let s = 1; const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; Math.random = rnd;
const tr = makeTrack(MAPS[id]), T = buildTerrain(tr, tr.terrainOpts || undefined); tr.rails = tr.open ? null : new Rails(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T); tr.obstacles = buildObstacles(tr, T, {});
const line = racingLine(tr), plan = speedPlan(tr, line), H = +hum;
const found = new Map();
const say = (k, g, race, c, extra) => { const key = `${k}|${c.kind0 || c.kind}`; const f = found.get(key) || { n: 0, ex: '' }; f.n++; if (!f.ex) f.ex = `씨앗 ${g} t=${race.time.toFixed(2)} ${extra}`; found.set(key, f); };
for (let g = +seed0; g < +seed0 + +num; g++) {
  s = g * 7919 + 13; if (tr.rails) tr.rails.reset();
  const slots = [0, 1, 2, 3], park = [{}, {}, {}, {}];
  const cars = slots.map((slot, k) => { const c = new Car(), q = gridSpot(tr, slot); c.kind = only && !k ? only : K[Math.floor(rnd() * K.length)]; c.abs = c.autoReturn = k >= H; c.meta = { id: (k < H ? 'm' : 'a') + k }; c.reset(q.x, q.y, q.heading, q.z); c.hint = q.hint; c.step(0, held, tr); c.stats = new CarStats(); c.boostReset(); c.kind0 = c.kind; return c; });
  const D = cars.map((c, k) => { const d = new Driver(c, tr, line, plan, { seed: k + 1 }); d.setLevel(['easy', 'normal', 'hard'][Math.floor(rnd() * 3)], { fit: false, cut: AI.cut || 0 }); d.react = aiReact('normal', rnd); return d; });
  const race = new Race(tr, cars, 2), M = cars.map(() => ({ steer: 0, gas: 1, brake: 0, boost: false, taps: 0, tS: 0, tG: 0, tB: 0, aim: 0, mode: 0, tM: 0 })), W = cars.map(() => ({}));
  for (let n = 0; race.time < +secs && !race.racers.every((r) => r.done); n++) {
    cars.forEach((c, k) => {
      const d = D[k];
      if (c.dmg.dead) { if ((c.deadT += dt) < (c.canContinue ? 1.1 : 5)) { c.step(dt, parkInput(c, tr, park[k]), tr); return; } c.deadT = 0; if (c.canContinue) c.continueHere(tr); else { c.resetToTrack(tr); c.dmg.revive(); c.safeT = 2; } d.stuckT = d.backT = 0; d.side = 0; }
      if (race.racers[k].done) { c.step(dt, parkInput(c, tr, park[k]), tr); return; }
      if (!d.go) { if (race.time < d.react) { c.step(dt, held, tr); return; } d.go = true; c.launchT = launchFor(d.react); c.stats.react = d.react; }
      if (k < H) { // 사람: 한동안 AI처럼 달리다가(mode 0) 마구 누름(mode 1)
        const m = M[k]; if ((m.tM -= dt) <= 0) { m.mode = rnd() < 0.45 ? 0 : 1; m.tM = 1 + rnd() * 5; }
        let inp;
        if (m.mode === 0) { const q = d.control(0, cars); m.steer = q.steer; m.gas = q.gas; m.brake = q.brake; m.boost = q.boost; inp = m; }
        else {
          if ((m.tS -= dt) <= 0) { m.aim = [-1, -0.5, 0, 0, 0.5, 1][Math.floor(rnd() * 6)]; m.tS = 0.1 + rnd() * 1.2; } m.steer += Math.max(-4 * dt, Math.min(4 * dt, m.aim - m.steer));
          if ((m.tG -= dt) <= 0) { const r = rnd(); m.gas = r < 0.75 ? 1 : 0; m.brake = r > 0.6 ? 1 : 0; if (r > 0.95) { m.gas = m.brake = 0; } m.tG = 0.15 + rnd() * 1.5; }
          if ((m.tB -= dt) <= 0) { m.boost = !m.boost && m.gas > 0.5 && rnd() < 0.7; if (m.boost) m.taps++; m.tB = 0.1 + rnd() * (m.boost ? 3 : 1.5); }
          if (rnd() < dt * 0.06 && !(c.ownT > 0)) { c.resetToTrack(tr); c.dmg.repair(race.time); W[k].tp = 1; }
          inp = m;
        }
        c.step(dt, inp, tr);
      } else { c.step(dt, d.control(0, cars), tr); if (!(c.ownT > 0)) d.watchdog(dt, race.time); }
    });
    draftAll(cars);
    for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) if (collideCars(cars[a], cars[b]) > 0.3) { cars[a].stats.contact(cars[b].meta.id, race.time); cars[b].stats.contact(cars[a].meta.id, race.time); }
    for (const c of cars) if (c.tow) for (const o of cars) if (o !== c) towHit(c, o);
    rideAll(cars, tr); swapAll(cars, tr, dt, (c) => !race.racer(c).done, []); kickAll(cars, dt, (c) => !race.racer(c).done, []); armAll(cars, tr, dt, (c) => !race.racer(c).done, [], race.time); ownerAll(cars, tr, dt, []);
    race.update(dt); chaseAll(cars, (c) => race.progress(race.racer(c)), dt); race.racers.forEach((r, k) => { if (r.done) cars[k].stats.finish(); else cars[k].stats.update(dt, cars[k], race.time, tr); });
    // 살피기
    cars.forEach((c, k) => {
      const w = W[k], r = race.racers[k], P = race.progress(r), tp = c.teleported || 0, ex = `${k < H ? '사람' : 'AI'} ${c.kind} s=${c.trackS.toFixed(0)} d=${c.trackD.toFixed(1)} z=${c.z.toFixed(1)} u=${c.u.toFixed(1)}`;
      for (const f of ['x', 'y', 'z', 'u', 'v', 'r', 'heading', 'pitch', 'roll', 'trackS', 'trackD', 'rpm', 'delta']) if (!Number.isFinite(c[f])) say(`NaN ${f}`, g, race, c, ex);
      if (!(c.boost.g >= 0 && c.boost.g <= 1)) say('게이지 범위', g, race, c, `${ex} g=${c.boost.g}`);
      if (!(c.dmg.hp >= 0 && c.dmg.hp <= 100)) say('내구도 범위', g, race, c, `${ex} hp=${c.dmg.hp}`);
      if (c.speed > 130) say('너무 빠름', g, race, c, `${ex} v=${c.speed.toFixed(0)}`);
      const jumped = w.x !== undefined && Math.hypot(c.x - w.x, c.y - w.y) > 1.5 && tp === w.tele && !c.glitch && !w.gl && c.swap === w.sw;
      if (jumped) say('순간 이동', g, race, c, `${ex} ${Math.hypot(c.x - w.x, c.y - w.y).toFixed(1)}m`);
      if (w.P !== undefined && tp === w.tele && c.swap === w.sw && Math.abs(P - w.P) > 200) say('진행 거리 튐', g, race, c, `${ex} ${w.P.toFixed(0)} → ${P.toFixed(0)} 바퀴 ${r.cross}`);
      if (w.z !== undefined && tp === w.tele && c.swap === w.sw && Math.abs(c.z - w.z) > 1.2 && !c.sky) say('높이 튐', g, race, c, `${ex} ${w.z.toFixed(1)} → ${c.z.toFixed(1)} out=${!!c.out} was=${w.out}`);
      const gz = tr.ground ? (() => { const q = tr.closest(c.x, c.y, c.hint, c.z, w.q || (w.q = {})); return q.z; })() : 0;
      if (!c.out && !(c.sky > 0) && Math.abs(c.z - gz) > 1.5) say('길과 높이 다름', g, race, c, `${ex} 길 ${gz.toFixed(1)}`);
      if (c.out && c.z < T.heightAt(c.x, c.y) - 6 && !(c.out.fell)) say('땅 밑', g, race, c, `${ex} 땅 ${T.heightAt(c.x, c.y).toFixed(1)}`);
      const stay = (key, on, max) => { w[key] = on ? (w[key] || 0) + dt : 0; if (w[key] > max && w[key] < max + dt * 1.5) say(`오래: ${key}`, g, race, c, `${ex} ${max}초 넘게`); };
      stay('down', c.down && !c.dmg.dead, 9); stay('air', c.air && !c.sky, 12); stay('glT', c.glT > 0, 1); stay('robot', c.robotOn, 11); stay('big', c.bigT > 0, 9.5); stay('swap', !!c.swap, 16); stay('dead', c.dmg.dead && !r.done, 5.5); stay('bash', c.bashT > 0, 8); stay('wob', c.wobT > 0, 6); stay('fell', !!(c.out && c.out.fell), 5); stay('own', c.ownT > 0, 9); stay('safe', c.safeT > 0, 9); stay('flip', c.flip > 0, 8);
      stay('god', c.dmg.god && !c.robotOn && !c.big && !(c.safeT > 0) && !(c.glT > 0) && !c.ride && !c.swap, 0.5);
      stay('sky', c.sky > 0, 14);
      if (k >= H) stay('AI 멈춤', !r.done && !c.dmg.dead && c.speed < 1.5 && race.time > 6 && !(c.ownT > 0), 14);
      if (k >= H) stay('AI 거꾸로', !r.done && c.vAlong < -3 && !c.out, 8);
      w.x = c.x; w.y = c.y; w.z = c.z; w.P = P; w.tele = tp; w.gl = c.glitch; w.sw = c.swap; w.out = !!c.out;
    });
  }
}
for (const [k, f] of [...found].sort()) console.log(`${id} ${k}: ${f.n}  (${f.ex})`);
if (!found.size) console.log(`${id} ${seed0}+${num}: 이상 없음`);
