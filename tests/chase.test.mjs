// 따라잡기 (v0.245, js/chase.js): 1등과 벌어진 만큼만 · 부드럽게 · 최고 속도와 가속과 접지가 오르고 능력 게이지가 빨리 참 · 1등은 그대로
import assert from 'node:assert';
import { CHASE, chaseAll } from '../js/chase.js';
import { Car, BOOST } from '../js/car.js';
import { MAPS, PLAY_MAPS } from '../js/maps.js';
import { makeTrack } from '../js/maketrack.js';
import { Driver, racingLine, speedPlan } from '../js/ai.js';

const DT = 1 / 240;
{ // 1등은 0, 조금 뒤는 0, 멀수록 1까지. 나간 사람은 안 셈. 한 번에 안 튐
  const at = [1000, 1000 - CHASE.from * 0.5, 1000 - (CHASE.from + CHASE.full) / 2, 200, 5000], c = at.map(() => { const k = new Car(); return k; }); c[4].gone = true; const p = (x) => at[c.indexOf(x)];
  chaseAll(c, p, DT); assert.ok(c[3].chase > 0 && c[3].chase < 0.01, '천천히'); for (let i = 0; i < 12 / DT; i++) chaseAll(c, p, DT); assert.deepEqual(c.slice(0, 2).map((x) => x.chase), [0, 0]); assert.ok(Math.abs(c[2].chase - 0.5) < 0.01 && c[3].chase > 0.99 && c[4].chase === 0);
  at[3] = 1001; for (let i = 0; i < 12 / DT; i++) chaseAll(c, p, DT); assert.ok(c[3].chase < 0.01, '앞지르면 없어짐'); c[3].chase = 1; c[3].boostReset(); assert.equal(c[3].chase, 0, '새 판');
}
{ // 곧게 끝까지 밟기: 최고 속도 +6~12%, 가속도 빨라짐 · 게이지는 두 배로 참
  const go = (k, kind) => { const c = new Car(); c.kind = kind; c.boostReset(0); let t200 = 0; for (let i = 0; i < 60 / DT; i++) { c.chase = k; c.step(DT, { steer: 0, gas: 1, brake: 0 }); if (!t200 && c.kmh >= 180) t200 = i * DT; if (i === 2400) c._g10 = c.boost.g; } return [c.kmh, t200, c._g10]; };
  for (const kind of ['sport', 'classic', 'horse', 'bike', 'rc']) { const a = go(0, kind), b = go(1, kind); console.log(kind, `최고 ${a[0].toFixed(0)} → ${b[0].toFixed(0)}km/h · 180까지 ${a[1].toFixed(1)} → ${b[1].toFixed(1)}초 · 10초에 게이지 ${(a[2] * 100).toFixed(0)} → ${(b[2] * 100).toFixed(0)}%`); assert.ok(b[0] > a[0] * 1.05 && b[0] < a[0] * 1.13, `${kind} 최고 속도`); assert.ok(b[1] < a[1] * 0.92, `${kind} 가속`); assert.ok(Math.abs(b[2] / a[2] - 2) < 0.05, `${kind} 게이지`); }
}
{ // 맵에서: 가장 뒤처졌을 때 1초에 1~3m씩 따라잡음
  const t = makeTrack(MAPS[PLAY_MAPS[0]]), line = racingLine(t), plan = speedPlan(t, line), far = [0, 1].map((k) => { const c = new Car(); c.kind = 'sport'; c.meta = { id: 'a0' }; c.abs = c.autoReturn = true; c.reset(t.x[40], t.y[40], Math.atan2(t.ty[40], t.tx[40]), t.z[40]); c.hint = 40; c.boostReset(0.4); const d = new Driver(c, t, line, plan, { seed: 1 }); d.setLevel('hard'); d.factor = 0.95 * (1 + 0.5 * CHASE.grip * k); d.personal = 1; let s = 0; for (let n = 0; n < 40 / DT; n++) { c.chase = k; c.step(DT, d.control(0, [c]), t); s += c.vAlong * DT; } assert.ok(!c.out && !c.dmg.dead); return s; });
  const v = (far[1] - far[0]) / 40; console.log(`맵에서 1초에 ${v.toFixed(2)}m`); assert.ok(v > 1 && v < 3.5);
}
console.log('chase ok');
