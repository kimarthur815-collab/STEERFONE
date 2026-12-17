// 가드레일 (v0.031): 박을 때 차 속도로 — 시속 100km 밑은 그냥 튕김, 100~150 찌그러짐, 150 넘으면 뚫고 맵 밖 → 3초 뒤 도로로 복귀. 10° 밑으로 스치면 그대로
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { Car, collideCars } from '../js/car.js';
import { Rails } from '../js/rails.js';

const tr = new Track();
tr.rails = new Rails(tr);
tr.groundAt = () => -5; // 낭떠러지
const crash = (kmh, deg, i = 300) => {
  tr.rails.reset();
  const c = new Car();
  c.reset(tr.x[i], tr.y[i], Math.atan2(tr.ty[i], tr.tx[i]) + (deg * Math.PI) / 180, tr.z[i]);
  c.hint = i; c.u = kmh / 3.6; c.gear = 5;
  const log = { out: null, back: null };
  for (let k = 0; k < 240 * 7; k++) {
    c.step(1 / 240, { steer: 0, gas: 0, brake: 0 }, tr);
    if (c.out && log.out === null) log.out = k / 240;
    if (log.out !== null && !c.out && log.back === null) log.back = k / 240;
  }
  const ev = tr.rails.events.filter((e) => e.t !== 'reset').map((e) => e.t);
  return { c, ev, ...log };
};

// 시속 90 정면: 아무 일 없음
{ const r = crash(90, 90); assert.deepEqual(r.ev, []); assert.equal(r.out, null); }
// 시속 125 정면: 찌그러지기만 (안 뚫림, 길에 남음)
{ const r = crash(125, 90); assert.ok(r.ev.includes('dent') && !r.ev.includes('break'), r.ev.join()); assert.equal(r.out, null); assert.ok(Math.abs(tr.closest(r.c.x, r.c.y).d) < tr.wallHalf); }
// 시속 170 정면: 뚫고 맵 밖 → 3초 뒤 도로 가운데, 멈춘 채
{
  const r = crash(170, 90);
  assert.ok(r.ev.includes('break'));
  assert.ok(r.out !== null && r.out < 0.5, `out ${r.out}`);
  assert.ok(r.back - r.out > 2.95 && r.back - r.out < 6.05, `back ${r.back}`); // (v0.038: 3초 넘고 구르기가 끝나면, 늦어도 6초)
  assert.ok(Math.abs(tr.closest(r.c.x, r.c.y).d) < 0.5 && r.c.speed < 1 && r.c.roll === 0);
}
// 비스듬히도 차 속도로: 시속 200·15°도 뚫고 나감, 시속 130·20°는 찌그러지기만
{ assert.ok(crash(200, 15).out !== null); const r = crash(130, 20); assert.ok(r.out === null && r.ev.includes('dent'), r.ev.join()); }
// 10° 밑으로 스치면 그대로 (벽 3m 옆에서 5°로 시속 250)
{
  tr.rails.reset();
  const i = 300, c = new Car();
  c.reset(tr.x[i] - tr.ty[i] * 3, tr.y[i] + tr.tx[i] * 3, Math.atan2(tr.ty[i], tr.tx[i]) + (5 * Math.PI) / 180, tr.z[i]); c.hint = i; c.u = 250 / 3.6; c.gear = 5;
  for (let k = 0; k < 240 * 2; k++) c.step(1 / 240, { steer: 0, gas: 1, brake: 0 }, tr);
  assert.deepEqual(tr.rails.events.filter((e) => e.t !== 'reset'), []);
}
// 뚫린 자리는 안 막음 (천천히 지나가도 밖으로)
{
  tr.rails.reset();
  const i = 300, k = tr.rails.panelAt(tr.s[i]);
  for (const j of [k - 1, k, k + 1]) tr.rails.breakPanel(0, j);
  const c = new Car();
  c.reset(tr.x[i], tr.y[i], Math.atan2(tr.ty[i], tr.tx[i]) + Math.PI / 2, tr.z[i]); c.hint = i; c.u = 8;
  let out = false;
  for (let n = 0; n < 240 * 3 && !out; n++) { c.step(1 / 240, { steer: 0, gas: 0.3, brake: 0 }, tr); out = !!c.out; }
  assert.ok(out, '뚫린 자리로 나감');
}
// 맵 밖 차는 다른 차와 안 부딪힘
{ const a = new Car(), b = new Car(); a.reset(0, 0, 0); b.reset(1, 0, 0); a.out = { t: 0 }; assert.equal(collideCars(a, b), 0); }
// 새 판이면 다시 멀쩡
{ tr.rails.reset(); const gone = tr.rails.gone.reduce((x, y) => x + y, 0); assert.equal(tr.rails.broken[0].reduce((x, y) => x + y, 0), gone); assert.equal(tr.rails.offsetAt(0, 100), 0); } // (v0.074 점프대 틈에 걸친 판만 늘 없음)
// (v0.074) 점프대 틈: 걸친 판은 처음부터·새 판에도 없음 (v0.082: 4m 판이 35m 틈에 9~10장)
{ const g = tr.rails.gone.reduce((x, y) => x + y, 0); assert.ok(g >= 9 && g <= 11, `틈 판 ${g}`); assert.ok(tr.rails.gone[tr.rails.panelAt(tr.gap[0] + 7)] === 1 && !tr.rails.gone[tr.rails.panelAt(tr.gap[0] - 20)]); }
console.log('rails ok');
