// (v0.074) 해안 맵 점프대 — (v0.081 사용자 결정 '많이 크게') 다리 건너 곧은 길, 끝이 위로 휘어(15°) 높이 날고 틈 35m,
// 착지 손상은 거의 없게 (시속 200km도 4% 밑), 못 넘으면 3초 뒤 틈 앞 도로로 복귀, AI도 넘음 (직선 끝 커브 밖에 안 떨어지게 시속 150km 밑으로)
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Car, JUMP } from '../js/car.js';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround, KIND } from '../js/terrain.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';

const tr = new Track();
tr.rails = new Rails(tr);
const T = buildTerrain(tr);
tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const line = racingLine(tr), plan = speedPlan(tr, line);
const dt = 1 / 240;
const [g0, g1] = tr.gap;

// 틈 back m 앞 도로 가운데에 kmh로 세우고, 그 빠르기를 지키며(조향은 AI 방식) 달림 → 결과
function jumpAt(kmh, { back = 60, ai = false, level = 'normal', sec = 12 } = {}) {
  const c = new Car(); c.autoReturn = ai;
  const drv = new Driver(c, tr, line, plan, { level, seed: 3 });
  const i = Math.round((g0 - back) / tr.seg);
  c.reset(tr.x[i], tr.y[i], Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.u = kmh / 3.6; c.gear = 4;
  const r = { launch: null, fellT: null, landed: false, respawnT: null, respawnS: null, car: c };
  for (let k = 0; k < sec / dt; k++) {
    const t = k * dt, was = !!c.out;
    const inp = { ...drv.control(0, [c]) };
    if (!ai) { inp.gas = c.kmh < kmh ? 1 : 0; inp.brake = 0; inp.boost = false; }
    c.step(dt, inp, tr);
    for (const v of [c.x, c.y, c.z, c.u]) assert.ok(Number.isFinite(v), 'NaN');
    if (!was && c.out && !r.launch) r.launch = { s: c.trackS, kmh: c.kmh, jump: !!c.out.jump };
    if (c.out && c.out.fell && r.fellT === null) r.fellT = t;
    if (was && !c.out) {
      if (c.teleported) { r.respawnT = t; r.respawnS = c.trackS; } else r.landed = true;
      break;
    }
  }
  return r;
}

// 1) 코스: 틈 [s, s+35m], 앞 도로가 솟아(끝 13~16°) 건너편보다 4.5~7m 높음, 틈 속엔 도로가 없음 (맨땅이 한참 아래)
{
  assert.equal(g1 - g0, 35);
  assert.ok(tr.inGap(g0 + 1) && tr.inGap(g1 - 0.1) && !tr.inGap(g0 - 0.5) && !tr.inGap(g1 + 0.5));
  const [a, b] = tr.lip;
  assert.ok(!tr.inGap(tr.s[a]) && !tr.inGap(tr.s[b]) && tr.inGap(tr.s[a + 1]) && tr.inGap(tr.s[b - 1]));
  assert.ok(tr.z[a] - tr.z[b] > 4.5 && tr.z[a] - tr.z[b] < 7, `솟은 끝이 건너편보다 4.5~7m 높음 (${(tr.z[a] - tr.z[b]).toFixed(2)})`);
  const lipDeg = Math.atan(tr.gz[a]) * 57.3;
  assert.ok(lipDeg > 13 && lipDeg < 16.5, `끝 기울기 ${lipDeg.toFixed(1)}°`);
  const m = Math.round((g0 + 17.5) / tr.seg), g = {};
  const q = tr.ground.near(tr.x[m], tr.y[m], tr.z[m], m, {});
  const p = tr.ground.at(tr.x[m], tr.y[m], q, g, tr.z[m]);
  assert.notEqual(p.kind, KIND.road, '틈 가운데엔 도로가 없음');
  assert.ok(p.h < tr.z[m] - 5, `틈 밑 땅은 5m 넘게 아래 (${(tr.z[m] - p.h).toFixed(1)}m)`);
  assert.ok(tr.rails.gone.length > 0, '틈 위 가드레일은 없음');
}
// 2) 시속 60km: 못 넘고 떨어짐 → 3초 뒤 틈 150m 앞 도로 가운데로 멈춘 채 복귀 (떨어진 건 안 닳음)
{
  const r = jumpAt(60);
  assert.ok(r.launch && r.launch.jump && Math.abs(r.launch.s - g0) < 0.6, `끊긴 자리에서 뜸 (${r.launch && r.launch.s.toFixed(2)})`);
  assert.ok(r.fellT !== null, '떨어짐');
  assert.ok(r.respawnT !== null && Math.abs(r.respawnT - r.fellT - JUMP.fallT) < 0.05, `3초 뒤 복귀 (${r.respawnT && (r.respawnT - r.fellT).toFixed(2)}초)`);
  assert.ok(Math.abs(r.respawnS - (g0 - JUMP.back)) < 1.5, `틈 앞 ${JUMP.back}m (${r.respawnS && r.respawnS.toFixed(1)})`);
  assert.ok(r.car.speed < 0.1 && Math.abs(r.car.trackD) < 0.1, '도로 가운데에 멈춘 채');
  assert.ok(r.car.dmg.hp > 90, `건너편 끝에 박고 떨어져도 거의 안 닳음 (${r.car.dmg.hp.toFixed(0)})`);
}
// 3) 시속 90·130·200km: 넘어서 건너편 도로로 — 바로 보통 물리, 거의 안 닳음 (사용자 "착지 손상 많이 줄여")
for (const kmh of [90, 130, 200]) {
  const r = jumpAt(kmh);
  assert.ok(r.launch && r.launch.jump, `${kmh}: 점프`);
  assert.ok(r.landed && r.fellT === null && !r.car.teleported, `${kmh}: 건너편에 내려앉음`);
  assert.ok(r.car.trackS > g1 && r.car.trackS < g1 + 110 && Math.abs(r.car.trackD) < tr.roadHalf, `${kmh}: 착지 자리 ${r.car.trackS.toFixed(1)} · 옆 ${r.car.trackD.toFixed(1)}`);
  assert.ok(r.car.dmg.hp > 96, `${kmh}: 내구도 ${r.car.dmg.hp.toFixed(1)}`);
}
// 3-2) (v0.147) 높이 제한 + 묵직하게: 아무리 빨라도 솟은 끝에서 4m 밑, 시속 280km에 80~110m, 느린 점프는 예전 그대로(2m 안팎), 앞머리가 숙여짐
for (const [kmh, d0, d1] of [[90, 38, 50], [200, 70, 100], [280, 80, 110]]) {
  const c = new Car(); c.autoReturn = false; c.manual = true; const i = Math.round((g0 - 12) / tr.seg); c.reset(tr.x[i], tr.y[i], Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.u = kmh / 3.6; c.gear = 6; let top = 0, pit = 0, air = 0, d = 0;
  for (let k = 0; k < 5 / dt; k++) { c.step(dt, { steer: 0, gas: 0.6, brake: 0 }, tr); if (!c.out) { if (air > 0.3) break; continue; } if (c.tumble.air) { air += dt; top = Math.max(top, c.z - tr.z[tr.lip[0]]); pit = Math.min(pit, c.pitch * 57.3); d = c.trackS - g0; } else if (air > 0.3) break; }
  console.log(`시속 ${kmh}km: 높이 ${top.toFixed(1)}m · 거리 ${d.toFixed(0)}m · 숙임 ${pit.toFixed(0)}°`); assert.ok(top > 1.5 && top < 4 && d > d0 && d < d1 && pit < -3, `${kmh} ${top} ${d} ${pit}`);
}
// 4) 넘는 문턱: 시속 70km는 못 넘고 85km는 넘음 (곧은 길 + 위로 휜 끝이라 예전 110km보다 쉬움)
assert.ok(jumpAt(70).fellT !== null, '70km/h는 떨어짐');
assert.ok(jumpAt(85).landed, '85km/h는 넘음');
// 5) AI: 틈 150m 앞에서 멈춘 채 출발해도 (복귀 자리) 실력마다 넘음
for (const level of ['easy', 'normal', 'hard']) {
  const r = jumpAt(0, { back: JUMP.back, ai: true, level, sec: 14 });
  assert.ok(r.launch && r.launch.jump && r.launch.kmh > 115 && r.launch.kmh < 156, `AI ${level}: 시속 ${r.launch && r.launch.kmh.toFixed(0)}km로 점프`);
  assert.ok(r.landed, `AI ${level}: 건너편에 내려앉음`);
}
// 6) 건너편 위까지 날아간 뒤엔 'R'(복귀)이면 틈 앞이 아니라 그 자리 도로로 (건너편에서 구른 차가 다시 점프하지 않게)
{
  const c = new Car(); c.autoReturn = false;
  const i = Math.round((g0 - 30) / tr.seg);
  c.reset(tr.x[i], tr.y[i], Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.u = 150 / 3.6; c.gear = 4;
  for (let k = 0; k < 3 / dt && !(c.out && c.trackS > g1 + 1); k++) c.step(dt, { steer: 0, gas: 1, brake: 0 }, tr);
  assert.ok(c.out && c.out.jump && c.trackS > g1 + 1, '건너편 위');
  c.respawn(tr);
  assert.ok(c.trackS > g1 && c.trackS < g1 + 30 && c.speed < 0.1, `복귀 자리 ${c.trackS.toFixed(0)}`);
}
console.log('jump ok');
