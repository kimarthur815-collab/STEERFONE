// (v0.124) AI 실력 맞춤: 판 사이 기억(fitNext) · 판 안 보정(뒤처지면 늦추고 앞서면 따라붙음) — node tests/aifit.test.mjs
import assert from 'node:assert/strict';
import { Car } from '../js/car.js';
import { Track } from '../js/track.js';
import { racingLine, speedPlan, Driver, AI, FIT, fitNext, loadFit } from '../js/ai.js';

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
  assert.ok(near(fitNext(0, 1, 4, 'easy'), FIT.win / 2) && near(fitNext(0, 4, 4, 'easy'), -FIT.lose), '쉬움은 이겨도 천천히 오름 (v0.251)');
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
  const o = { fit: true, spot: 2 }, even = run(0, o, 'easy'), behind = run(-100, o, 'easy'), old = run(-100, {}, 'easy'), ahead = run(100, o, 'easy'); // (spot 2: 가장 가까이 붙는 AI)
  console.log(`  쉬움 40초: 같이 ${even.toFixed(0)}m · 내가 뒤처짐 ${behind.toFixed(0)}m (맞춤 끔 ${old.toFixed(0)}m) · 내가 앞섬 ${ahead.toFixed(0)}m`);
  assert.ok(behind < even * 0.8, '쉬움: 뒤처지면 20% 넘게 늦춤');
  assert.ok(ahead > even * 1.04, '쉬움: 앞서면 따라붙음');
  // (v0.251) 셋이 저마다 나보다 조금씩 뒤에 있으려고 하고, 처음 하는 사람에게는 더 뒤에. 그래도 멀리 앞서면 똑같이 따라붙음
  const mid = run(0, { ...o, spot: 1 }, 'easy'), last = run(0, { ...o, spot: 0 }, 'easy'), first = run(0, { ...o, adapt: FIT.min }, 'easy'), far = run(160, { ...o, spot: 0 }, 'easy');
  console.log(`  쉬움 나란히 달릴 때 40초: 붙는 AI ${even.toFixed(0)}m · 가운데 ${mid.toFixed(0)}m · 맨 뒤 ${last.toFixed(0)}m · 처음 하는 사람에게 ${first.toFixed(0)}m`);
  assert.ok(mid < even * 0.98 && last < mid * 0.98 && first < even * 0.93 && far > even * 1.04);
  assert.equal(loadFit('easy'), FIT.min, '쉬움은 처음에 가장 느긋하게'); assert.equal(loadFit('hard'), 0);
}
// 4) (v0.207 사용자 "더 기다려주게") 보통: 80m 뒤처지면 20% 넘게 늦춤. 어려움은 예전 그대로 조금만
{
  const even = run(0, { fit: true }), behind = run(-80, { fit: true }), hard = run(0, { fit: true }, 'hard'), hardBehind = run(-80, { fit: true }, 'hard');
  console.log(`  보통 40초: 같이 ${even.toFixed(0)}m · 80m 뒤처짐 ${behind.toFixed(0)}m · 어려움 ${hard.toFixed(0)}m → ${hardBehind.toFixed(0)}m`);
  assert.ok(behind < even * 0.82, '보통: 뒤처지면 확실히 기다림');
  assert.ok(hardBehind > hard * 0.94, '어려움: 그대로');
}
// 5) (v0.207 사용자 "쉬움은 플레이어가 사고나서 못따라오면 ai도 사고나거나 해서 거리 많이 맞추게")
//    12초에 내가 부딪혀 5초 서 있다가 다시 달림 → 쉬움에서만 앞서던 AI가 멈추고, 내가 다가오면 다시 달려 가까이 있음
let sd = 7; Math.random = () => (sd = (sd * 16807) % 2147483647) / 2147483647; // (사고 나는 때·미끄러지는 길이가 판마다 달라서, 시험은 늘 같은 차례로)
const crash = (kind, level, fit = true) => {
  const me = new Car(), c = new Car(), K = [me, c]; c.kind = kind;
  K.forEach((o, k) => { o.meta = { id: k ? 'a0' : 'me' }; o.abs = o.autoReturn = true; o.reset(tr.x[4 * k], tr.y[4 * k], Math.atan2(tr.ty[4 * k], tr.tx[4 * k]), tr.z[4 * k]); o.hint = 4 * k; });
  const D = K.map((o, k) => new Driver(o, tr, line, plan, { seed: k })), P = [0, 0], last = [0, 0], h = 1 / 240, out = { stop: 0, far: 0, near: -1e9, back: 1e9, tp: 0 };
  D[0].setLevel('normal'); D[1].setLevel(level, { fit, spot: 2 });
  for (let t = 0; t < 40; t += h) {
    K.forEach((o, k) => { const crashed = !k && t > 12 && t < 17; if (crashed) o.u = o.v = o.r = 0; o.step(h, crashed ? { steer: 0, gas: 0, brake: 1, hold: true } : D[k].control(k ? P[0] - P[1] : 0, K), tr); D[k].watchdog(h, t);
      let ds = o.trackS - last[k]; ds -= Math.round(ds / tr.length) * tr.length; P[k] += ds; last[k] = o.trackS; });
    const g = P[1] - P[0]; if (t > 12) { if (Math.abs(c.u) < 1) out.stop += h; out.far = Math.max(out.far, g); } if (t > 30) { out.near = Math.max(out.near, g); out.back = Math.min(out.back, g); }
  }
  out.tp = c.teleported || 0; return out;
};
for (const kind of ['sport', 'horse', 'runner', 'bike', 'rc', 'sled', 'classic', 'bit']) {
  const r = crash(kind, 'easy');
  console.log(`  사고 (쉬움 · ${kind}): AI가 ${r.stop.toFixed(1)}초 멈춤 · 가장 벌어진 거리 ${r.far.toFixed(0)}m · 13초 뒤부터 나보다 ${r.back.toFixed(0)}~${r.near.toFixed(0)}m 앞`);
  assert.ok(r.stop > 0.5, `${kind}: 같이 사고가 남`); assert.ok(r.near < 60 && r.back > -130, `${kind}: 다시 가까이 ${r.back} ~ ${r.near}`); assert.equal(r.tp, 0, `${kind}: 순간이동 없이 스스로 돌아 나옴`);
}
for (const [level, fit] of [['normal', true], ['hard', true], ['easy', false]]) assert.equal(crash('sport', level, fit).stop, 0, `${level}${fit ? '' : ' (맞춤 끔)'}: 사고 안 남`);
assert.ok(AI.oops.far < 60);
console.log('aifit ok');
