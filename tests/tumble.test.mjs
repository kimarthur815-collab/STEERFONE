// 맵 밖으로 떨어진 차 강체 (v0.038): 자세 풀기, 떨어져 바퀴로 섬, 뒤집혀 떨어지면 지붕으로 섬, 비탈에서 구르다 멈춤, 바다에 뜸, 땅에 안 박힘
import assert from 'node:assert/strict';
import { Tumble, TUMBLE } from '../js/tumble.js';
import { Car } from '../js/car.js';

const close = (a, b, e, m) => assert.ok(Math.abs(a - b) < e, `${m}: ${a} vs ${b}`);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const run = (tb, sec, track, car) => { for (let i = 0; i < sec * 240; i++) { tb.step(1 / 240, track, 1350); if (car) tb.pose(car); } };

// 1) 자세 그대로 풀림 (그림 YXZ 순서)
{
  const c = new Car(); c.reset(10, -4, 1.0, 3); c.pitch = 0.07;
  const tb = new Tumble(c, [0, 0, 0]);
  const d = new Car(); tb.pose(d);
  close(d.x, 10, 1e-9, 'x'); close(d.y, -4, 1e-9, 'y'); close(d.z, 3, 1e-9, 'z');
  close(wrap(d.heading - 1.0), 0, 1e-9, 'heading'); close(d.pitch, 0.07, 1e-9, 'pitch'); close(d.roll, 0, 1e-9, 'roll');
}
// 2) 평평한 땅 5m 위에서 떨어짐 → 바퀴로 서서 멈춤 (몸통이 땅에 안 박힘)
const flat = { groundAt: () => 0 };
{
  const c = new Car(); c.reset(0, 0, 0.3, 5);
  const tb = new Tumble(c, [0, 0, 0]);
  run(tb, 4, flat, c);
  close(c.z, 0, 0.06, '바퀴로 섬 높이'); close(c.pitch, 0, 0.03, '앞뒤 수평'); close(c.roll, 0, 0.03, '좌우 수평');
  assert.ok(tb.settled, '멈춤');
}
// 3) 뒤집혀서 떨어짐 → 지붕으로 섬 (0·180°로 끌어당기지 않아도)
{
  const c = new Car(); c.reset(0, 0, 0, 4); c.roll = Math.PI * 0.97;
  const tb = new Tumble(c, [0, 0, 0]);
  run(tb, 5, flat, c);
  assert.ok(Math.abs(wrap(c.roll)) > 2.6, `지붕 ${c.roll}`);
  assert.ok(tb.p[2] > 0.5 && tb.p[2] < 1.2, `무게중심 높이 ${tb.p[2]}`);
}
// 4) 비탈(25°)을 시속 120km로 비스듬히 내려감: 숫자 깨짐·땅 박힘 없이 느려짐
{
  const slope = Math.tan((25 * Math.PI) / 180), hill = { groundAt: (x, y) => -slope * y };
  const c = new Car(); c.reset(0, 0, 0.35, 1);
  const tb = new Tumble(c, [33 * Math.cos(0.35), 33 * Math.sin(0.35) - 4, 1], [-1.2, 0, 0]);
  for (let i = 0; i < 6 * 240; i++) {
    tb.step(1 / 240, hill, 1350); tb.pose(c);
    for (const v of [...tb.p, ...tb.v, ...tb.w]) assert.ok(Number.isFinite(v), '숫자');
    assert.ok(tb.p[2] - hill.groundAt(tb.p[0], tb.p[1]) > -0.15, `땅 속 ${i}`);
  }
  assert.ok(Math.hypot(...tb.v) < 33, '느려짐');
}
// 4b) 평평한 흙에서 옆으로 미끄러짐: 시속 54km면 바퀴가 걸려 넘어가 구르고, 시속 14km면 안 넘어감
for (const [vs, roll] of [[15, true], [4, false]]) {
  const c = new Car(); c.reset(0, 0, 0, 0.02);
  const tb = new Tumble(c, [0, vs, 0]); // 차는 동쪽을 보고 북쪽(왼쪽)으로 미끄러짐
  let maxRoll = 0, flips = 0, up = true;
  for (let i = 0; i < 5 * 240; i++) {
    tb.step(1 / 240, flat, 1350); tb.pose(c);
    maxRoll = Math.max(maxRoll, Math.abs(wrap(c.roll)));
    const nowUp = Math.cos(c.roll) * Math.cos(c.pitch) > 0; if (nowUp !== up) { flips++; up = nowUp; }
    assert.ok(tb.p[2] > 0.25, `땅 속 ${tb.p[2]}`);
  }
  if (roll) assert.ok(maxRoll > Math.PI / 2, `넘어감 ${maxRoll.toFixed(2)}`); else assert.ok(maxRoll < 0.6, `안 넘어감 ${maxRoll.toFixed(2)}`);
  console.log(`옆 미끄러짐 ${vs}m/s: 가장 기운 ${(maxRoll * 57.3).toFixed(0)}°, 뒤집힘 ${flips}번, 끝 속도 ${Math.hypot(...tb.v).toFixed(1)}`);
}
// 5) 바다 (땅 −6m): 물에 떨어져 뜸 (물 위 0 근처)
{
  const sea = { groundAt: () => -6 };
  const c = new Car(); c.reset(0, 0, 0, 3);
  const tb = new Tumble(c, [10, 0, 0]);
  run(tb, 6, sea, c);
  assert.ok(tb.p[2] > -1.0 && tb.p[2] < 0.6, `뜸 ${tb.p[2]}`);
  assert.ok(Math.hypot(...tb.v) < 1, '물에서 멈춤');
}
console.log('tumble ok', TUMBLE.cg);
