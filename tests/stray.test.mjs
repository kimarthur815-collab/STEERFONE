// 질러가기 (v0.238 사용자가 고른 1번 "코스를 절반 가까이 건너뛸 수 있어요"): 크게 질러간 길은 인정 안 하고 나간 자리로, 작은 모퉁이와 정해 둔 지름길은 그대로
import assert from 'node:assert/strict';
import { STRAY, strayOk, strayStep, strayS, cutSpans } from '../js/stray.js';
import { MAPS, PLAY_MAPS } from '../js/maps.js';
import { makeTrack } from '../js/maketrack.js';
import { Car } from '../js/car.js';
import { Race } from '../js/race.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { buildObstacles } from '../js/obstacles.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';

const dt = 1 / 240, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), T = Object.fromEntries(PLAY_MAPS.map((m) => [m, makeTrack(MAPS[m])]));
// 1) 규칙: 달린 거리 + free m까지 · 뒤로도 같음 · 절반 넘게 건너뛴 것(뒤로 간 것처럼 보임)도 안 됨 · 지름길 구간 안은 다 됨
{
  const t = T.coast, L = t.length;
  assert.ok(strayOk(t, 100, 300, 300 + STRAY.free - 1 + 100) && !strayOk(t, 100, 100, 1000) && !strayOk(t, 1200, 40, 300) && !strayOk(t, 100, 50, 100 + L * 0.55) && strayOk(t, L - 20, 60, 30), '달린 만큼 + 조금');
  for (const m of ['desert', 'city']) { const [[a, b]] = cutSpans(T[m]); assert.ok(b - a > 300 && strayOk(T[m], a - 20, 250, b + 20) && strayOk(T[m], a + 100, 100, b), `${m} 정해 둔 지름길`); assert.ok(!strayOk(T[m], a - 20, 100, b + 500), `${m} 지름길보다 더 멀리는 안 됨`); }
}
// 2) 해안에서 썰매로 난간을 넘어 건너편 길까지: 가는 동안 순위용 자리는 그대로, R은 나간 자리로, 길에 들어서면 저절로 나간 자리로 (예전엔 2초 만에 900m를 건너뜀)
{
  const t = T.coast, G = buildTerrain(t, t.terrainOpts || undefined); t.rails = new Rails(t); t.groundAt = G.heightAt; t.ground = makeGround(t, G); t.obstacles = buildObstacles(t, G, {});
  const line = racingLine(t), plan = speedPlan(t, line), at = (s) => Math.round(s / t.seg) % t.count, j = at(1200);
  const go = (land) => {
    t.rails.reset(); const c = new Car(), i = at(120); c.kind = 'sled'; c.abs = true; c.autoReturn = false; c.meta = { id: 'p0' }; c.reset(t.x[i], t.y[i], Math.atan2(t.ty[i], t.tx[i]), t.z[i]); c.hint = i; c.trackS = t.s[i]; c.u = 40; c.gear = 4; c.boostReset(); c.boost.g = 1;
    const d = new Driver(c, t, line, plan, { seed: 1 }); d.setLevel('normal'); d.go = true; const race = new Race(t, [c], 2), r = race.racers[0]; r.cross = 1; let hold = 0, far = 0, s0 = 0;
    for (let n = 0; n < 12 / dt; n++) {
      if (c.trackS < 240 && !far) c.step(dt, d.control(0, [c]), t); else { far = 1; const e = wrap(Math.atan2(t.y[j] - c.y, t.x[j] - c.x) - c.heading); c.step(dt, { steer: Math.max(-1, Math.min(1, -2.2 * e)), gas: 1, brake: 0, boost: !land || n < 0 || Math.abs(c.trackD) < 40 || c.trackS < 600 }, t); }
      race.update(dt); if (c.way && c.way.off && c.way.bad) { hold = Math.max(hold, race.progress(r)); s0 = c.way.s; if (!land && Math.abs(c.trackD) < t.wallHalf + 5) { const p = race.progress(r); c.resetToTrack(t); race.update(dt); return { c, r, race, s0, hold, p }; } }
      if (c.strays) return { c, r, race, s0, hold, p: race.progress(r) };
    }
    return { c, r, race, s0, hold, p: null };
  };
  const a = go(false); assert.ok(a.p !== null && a.s0 > 200 && a.s0 < 330 && Math.abs(a.hold - a.s0) < 1 && Math.abs(a.c.trackS - a.s0) < 3 && Math.abs(a.race.progress(a.r) - a.s0) < 3, `R은 나간 자리로 ${JSON.stringify([a.s0, a.hold, a.c.trackS])}`);
  const b = go(true); assert.ok(b.c.strays === 1 && Math.abs(b.c.trackS - b.s0) < 3 && b.c.kmh < 5 && b.r.cross === 1, `길에 들어서면 나간 자리로 ${JSON.stringify([b.c.strays, b.s0, b.c.trackS])}`);
  // 레이스가 아니면(자유 주행) 복귀는 예전처럼 가까운 길로
  const c = new Car(); c.reset(t.x[j] + 14 * -t.ty[j], t.y[j] + 14 * t.tx[j], 0, t.z[j]); c.hint = j; c.trackS = t.s[j]; c.resetToTrack(t); assert.ok(Math.abs(c.trackS - t.s[j]) < 6, '자유 주행은 가까운 길로');
}
// 3) 모퉁이를 조금 깎아 도는 것 · 길 옆 풀밭을 나란히 달리는 것은 그대로
{
  const t = T.winter, c = { x: 0, y: 0, z: 0, hint: 0, trackS: 0, trackD: 0, teleported: 0, out: null }, put = (s, d) => { const i = Math.round(s / t.seg) % t.count; c.hint = i; c.x = t.x[i] - t.ty[i] * d; c.y = t.y[i] + t.tx[i] * d; c.z = t.z[i]; c.trackS = t.s[i]; c.trackD = d; };
  for (let s = 100; s < 400; s += 1) { put(s, 0); strayStep(c, t); } let r = 0; for (let s = 400; s < 700; s += 1) { put(s, 14); r = Math.max(r, strayStep(c, t)); } put(700, 0); assert.equal(strayStep(c, t), 1); assert.ok(r === 0 && !c.way.off && strayS(c) === c.trackS, '나란히 달린 뒤 그대로 들어섬');
  put(760, 14); strayStep(c, t); put(1500, 40); strayStep(c, t); assert.ok(c.way.bad && Math.abs(strayS(c) - 700) < 5, '먼 길 옆에서는 순위 자리가 그대로'); put(1500, 2); assert.equal(strayStep(c, t), 2);
  c.teleported++; put(700, 0); assert.equal(strayStep(c, t), 0); assert.ok(!c.way.off && !c.way.bad, '돌아온 뒤 새로 잼');
}
console.log('질러가기 ok');
