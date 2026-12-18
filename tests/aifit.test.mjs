// (v0.124) AI 실력 맞춤: 판 사이 기억(fitNext) · 판 안 보정(뒤처지면 늦추고 앞서면 따라붙음) — node tests/aifit.test.mjs
import assert from 'node:assert/strict';
import { Car } from '../js/car.js';
import { Track } from '../js/track.js';
import { racingLine, speedPlan, Driver, FIT, fitNext, loadFit } from '../js/ai.js';

// 1) 판 사이: 1등이면 오르고, 꼴찌면 더 많이 내려가고, 가운데는 조금, 끝은 막힘
{
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  assert.ok(near(fitNext(0, 1, 4), FIT.win));
  assert.ok(near(fitNext(0, 4, 4), -FIT.lose));
  assert.ok(fitNext(0, 2, 4) > 0 && fitNext(0, 2, 4) < FIT.win);
  assert.ok(fitNext(0, 3, 4) < 0 && fitNext(0, 3, 4) > -FIT.lose);
  assert.equal(fitNext(0.025, 1, 4), FIT.max);
  assert.equal(fitNext(-0.055, 4, 4), FIT.min);
  assert.equal(fitNext(0.01, 1, 1), 0.01, '혼자 달리면 그대로');
  let v = 0; for (let k = 0; k < 20; k++) v = fitNext(v, 1, 4);
  assert.equal(v, FIT.max, '계속 이겨도 +3%까지만');
  assert.equal(loadFit('normal'), 0, '저장이 없으면 0 (노드엔 localStorage 없음)');
}

// 2) 판 안: 같은 AI를 40초 달려 본 거리
const tr = new Track();
const line = racingLine(tr), plan = speedPlan(tr, line), dt = 1 / 120;
const run = (gap, opt, level = 'normal') => {
  const c = new Car(); c.autoReturn = true;
  const d = new Driver(c, tr, line, plan, { level, seed: 2 });
  d.setLevel(level, opt);
  c.reset(tr.x[0], tr.y[0], Math.atan2(tr.ty[0], tr.tx[0]), tr.z[0]); c.hint = 0;
  let dist = 0, lastS = c.trackS;
  for (let t = 0; t < 40; t += dt) {
    c.step(dt, d.control(gap, [c]), tr);
    let ds = c.trackS - lastS; if (ds < -tr.length / 2) ds += tr.length; if (ds > tr.length / 2) ds -= tr.length;
    dist += ds; lastS = c.trackS;
  }
  return dist;
};
{
  const even = run(0, { fit: true }), behindFit = run(-300, { fit: true }), behindOld = run(-300, {}), ahead = run(300, { fit: true });
  const slow = run(0, { fit: true, adapt: FIT.min }), fast = run(0, { fit: true, adapt: FIT.max });
  console.log(`  40초: 같이 ${even.toFixed(0)}m · 내가 뒤처짐 ${behindFit.toFixed(0)}m (예전 ${behindOld.toFixed(0)}m) · 내가 앞섬 ${ahead.toFixed(0)}m · 맞춤 −6% ${slow.toFixed(0)}m · +3% ${fast.toFixed(0)}m`);
  assert.ok(behindFit < behindOld && behindOld < even, '내가 뒤처지면 AI가 예전보다 더 늦춤');
  assert.ok(ahead > even, '내가 앞서면 AI가 따라붙음');
  assert.ok(slow < even && fast > even, '판 사이 맞춤이 속도에 반영');
}
// 3) 쉬움 + 맞춤: 내가 뒤처지면 확 늦춰 기다리고, 앞서면 따라붙음 (보통보다 훨씬 셈)
{
  const even = run(0, { fit: true }, 'easy'), behind = run(-100, { fit: true }, 'easy'), old = run(-100, {}, 'easy'), ahead = run(100, { fit: true }, 'easy');
  console.log(`  쉬움 40초: 같이 ${even.toFixed(0)}m · 내가 뒤처짐 ${behind.toFixed(0)}m (맞춤 끔 ${old.toFixed(0)}m) · 내가 앞섬 ${ahead.toFixed(0)}m`);
  assert.ok(behind < even * 0.8, '쉬움: 뒤처지면 20% 넘게 늦춤');
  assert.ok(ahead > even * 1.04, '쉬움: 앞서면 따라붙음');
}
console.log('aifit ok');
