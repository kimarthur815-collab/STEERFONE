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
// 6) (v0.046 사용자 결정 '크게') 구르기 손상: 옆으로 미끄러지다 구르면 시속 100km 약 35%·150km 약 70% (여섯 각도 중간값),
//    지붕으로 떨어지면 리어 윙·거울이 떨어지고 지붕이 찌그러짐, 바퀴로만 미끄러지면(시속 40km) 안 닳음
{
  const { PART } = await import('../js/carmodel/partlist.js');
  let seed = 7; Math.random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); // 부품·금 자리 (매번 같게)
  const ground = { wallHalf: 6, groundAt: () => 0, ground: { near: (x, y) => ({ d: 100, px: x, py: y, nx: 0, ny: 1, tx: 1, ty: 0, z: -50, gz: 0, s: 0, i: 0 }), at: (x, y, q, out) => { out.h = 0; out.kind = 1; out.d = Infinity; out.rz = 0; return out; } } };
  const roll = (kmh, ang) => {
    const c = new Car(); c.autoReturn = false; c.reset(0, 0, 0, 0); c.u = kmh / 3.6;
    c.goOut(0, ground, false);
    c.tumble.exitAge = undefined; c.tumble.landT = 0; // (v0.050: 맵 밖으로 미끄러져 나간 직후의 '덜 구르게'는 빼고 — 구르면 얼마나 닳나만)
    const v = kmh / 3.6, a = (ang * Math.PI) / 180;
    c.tumble.v = [v * Math.cos(a), v * Math.sin(a), 0]; c.tumble.w = [0, 0, (ang - 90) * 0.02];
    for (let t = 0; t < 10; t += 1 / 240) { c.fly(1 / 240, ground, { steer: 0, gas: 0, brake: 0 }); if (c.tumble.settled && t > 1) break; }
    return c;
  };
  const med = (kmh) => { const cs = [50, 65, 80, 95, 110, 125].map((a) => roll(kmh, a)), d = cs.map((c) => 100 - c.dmg.hp).sort((a, b) => a - b); return { d: (d[2] + d[3]) / 2, cs }; };
  const m40 = med(40), m100 = med(100), m150 = med(150);
  assert.ok(m40.d < 1, `바퀴로만 미끄러짐 ${m40.d}`);
  assert.ok(m100.d > 25 && m100.d < 45, `시속 100km 구르기 ${m100.d.toFixed(1)}%`);
  assert.ok(m150.d > 58 && m150.d < 85, `시속 150km 구르기 ${m150.d.toFixed(1)}%`);
  const rf = m100.cs.find((c) => c.out.roof);
  assert.ok(rf, '지붕으로 떨어진 판이 있음');
  for (const n of ['wing', 'mirror_l', 'mirror_r']) assert.equal(rf.dmg.parts[PART[n]], 2, `지붕 → ${n} 떨어짐`);
  assert.ok(rf.dmg.dents.some((d) => d.y > 1 && d.dy < -0.9), '지붕 찌그러짐');
  console.log(`구르기 손상: 40km ${m40.d.toFixed(1)}% · 100km ${m100.d.toFixed(1)}% · 150km ${m150.d.toFixed(1)}%`);
}
// 7) (v0.050 사용자 결정 '떨어져도 덜 구르게') 빠르게 옆으로 미끄러지며 맵 밖으로 나간 직후엔 덜 구름 — 같은 미끄러짐에서 구른 수가 크게 줆
{
  const ground = { wallHalf: 6, groundAt: () => 0, ground: { near: (x, y) => ({ d: 100, px: x, py: y, nx: 0, ny: 1, tx: 1, ty: 0, z: -50, gz: 0, s: 0, i: 0 }), at: (x, y, q, out) => { out.h = 0; out.kind = 1; out.d = Infinity; out.rz = 0; return out; } } };
  const rolls = (grace) => {
    let n = 0;
    for (const kmh of [100, 150]) for (const ang of [50, 65, 80, 95, 110, 125]) {
      const c = new Car(); c.autoReturn = false; c.reset(0, 0, 0, 0);
      const v = kmh / 3.6, a = (ang * Math.PI) / 180;
      c.u = v * Math.cos(a); c.v = v * Math.sin(a); // 차가 옆으로 미끄러지는 채로 나감
      c.goOut(0, ground, false);
      if (!grace) { c.tumble.exitAge = undefined; c.tumble.landT = 0; }
      c.tumble.v = [v * Math.cos(a), v * Math.sin(a), 0];
      let up = 1;
      for (let t = 0; t < 8; t += 1 / 240) { c.fly(1 / 240, ground, { steer: 0, gas: 0, brake: 0 }); up = Math.min(up, c.tumble.upDot ?? 1); if (c.tumble.settled && t > 1) break; }
      if (up < 0.2) n++;
    }
    return n;
  };
  const before = rolls(false), after = rolls(true);
  assert.ok(after <= before / 3, `미끄러져 나간 뒤 구른 수 ${before} → ${after}`);
  console.log(`미끄러져 나간 뒤 구름: ${before}번 → ${after}번 (12번 중)`);
}
console.log('tumble ok', TUMBLE.cg);
