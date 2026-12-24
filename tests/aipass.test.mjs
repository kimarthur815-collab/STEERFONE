// (v0.206 탈것 승률 고르게) AI 스포츠카·말·썰매는 앞이 막히면 곧은 길에서 제침 (예전엔 끝까지 뒤만 따라감) · 사람 차는 예전처럼 뒤에서 따라감 — node tests/aipass.test.mjs
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Car, collideCars, draftAll } from '../js/car.js';
import { MAPS } from '../js/maps.js';
import { makeTrack } from '../js/maketrack.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';

const tr = makeTrack(MAPS.city), T = buildTerrain(tr, tr.terrainOpts), dt = 1 / 240, wrap = (a) => a - Math.round(a / tr.length) * tr.length;
tr.rails = new Rails(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const line = racingLine(tr), plan = speedPlan(tr, line);
// 같은 빠르기로 14m 뒤에서 출발 → 앞차보다 8m 앞에 설 때까지 걸린 초 (sec초 안에 못 하면 0)
function chase(kind, id, s0, sec) {
  tr.rails.reset();
  const mk = (k, s, name) => { const i = Math.round(s / tr.seg) % tr.count, c = new Car(); c.kind = k; c.abs = c.autoReturn = true; c.meta = { id: name }; c.reset(tr.x[i] - tr.ty[i] * line[i], tr.y[i] + tr.tx[i] * line[i], Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.step(0, { steer: 0, gas: 0, brake: 0 }, tr); c.u = plan[i] * 0.88; c.gear = 4; c.tow = null; c.boostReset(0.7); return c; };
  const a = mk(kind, s0, 'a0'), b = mk('classic', s0 + 14, id), A = new Driver(a, tr, line, plan, { seed: 2 }), B = new Driver(b, tr, line, plan, { seed: 2 });
  for (let t = 0; t < sec; t += dt) {
    const x = { ...A.control(0, [a, b]) }, y = { ...B.control(0, [a, b]) };
    a.step(dt, x, tr); b.step(dt, y, tr); draftAll([a, b]); collideCars(a, b);
    if (wrap(a.trackS - b.trackS) > 8) return t;
  }
  return 0;
}
for (const kind of ['sport', 'horse', 'sled']) {
  const t = [0.02, 0.15, 0.54].map((f) => chase(kind, 'a1', tr.length * f, 45)), me = chase(kind, 'me', tr.length * 0.15, 30);
  console.log(`${kind}: AI를 제치는 데 ${t.map((x) => x.toFixed(0)).join(' · ')}초 · 사람 ${me ? me.toFixed(0) + '초' : '안 제침'}`);
  assert.ok(t.every((x) => x > 0), `${kind} AI를 제침`); assert.equal(me, 0, `${kind} 사람은 예전처럼`);
}
// (v0.221) 온라인에서 나간 사람의 차(안 보임, 마지막 코스 자리만 남음)는 피하지도 그 뒤에 서지도 않음
{
  const run = (gone) => {
    tr.rails.reset(); const i = Math.round((tr.length * 0.15) / tr.seg), a = new Car(); a.kind = 'classic'; a.abs = a.autoReturn = true; a.meta = { id: 'a0' }; a.reset(tr.x[i] - tr.ty[i] * line[i], tr.y[i] + tr.tx[i] * line[i], Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); a.hint = i; a.step(0, { steer: 0, gas: 0, brake: 0 }, tr); a.u = plan[i] * 0.88; a.gear = 4; a.boostReset(0);
    const g = new Car(), D = new Driver(a, tr, line, plan, { seed: 2 }); g.meta = { id: 'p1' }; g.z = a.z; g.trackS = tr.s[i] + 40; g.trackD = line[(i + Math.round(40 / tr.seg)) % tr.count]; g.gone = gone; g.x = g.y = 1e5; g.u = 0;
    let side = 0; for (let t = 0; t < 4; t += dt) { a.step(dt, D.control(0, [a, g]), tr); side = Math.max(side, Math.abs(D.side)); } return side;
  };
  const was = run(false), now = run(true); console.log(`나간 차: 비킨 거리 ${now.toFixed(1)}m (서 있는 차라면 ${was.toFixed(1)}m)`); assert.ok(was > 1 && now < 0.01);
}
console.log('AI 제치기 테스트 통과');
