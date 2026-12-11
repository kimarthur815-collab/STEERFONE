// 리플레이 (v0.057): 기록·섞기·항목마다 장면 고르기
import assert from 'node:assert/strict';
import { Recorder, replayFor, REPLAY } from '../js/replay.js';

const r = new Recorder(); r.reset(2);
for (let i = 0; i <= 300; i++) { const t = -2 + i / 30; r.sample(t, [{ x: t * 10, y: 0, z: 0, heading: 3.1 + t * 0.01, u: 10, boost: t > 1 }, { x: 5, y: t, heading: -3.1 }]); }
r.sample(8.01, [{ x: 0 }, { x: 0 }]); // 1/30초가 안 지나면 안 적음
assert.equal(r.n, 301); assert.equal(r.from, -2); assert.ok(Math.abs(r.to - 8) < 1e-9);
const v = r.pose(0, 0.517, {});
assert.ok(Math.abs(v.x - 5.17) < 0.01, `섞기 ${v.x}`);
assert.equal(r.pose(0, 0.5, {}).boost, false); assert.equal(r.pose(0, 1.5, {}).boost, true);
const h = r.pose(0, 4.2, {}).heading; // 3.1 + 0.042 → π를 넘어 −π 쪽으로 감겨도 한 바퀴 돌지 않음
assert.ok(Math.abs(Math.sin(h) - Math.sin(3.142)) < 0.01, `각 ${h}`);
assert.equal(r.pose(1, 99, {}).y, 8); // 끝 밖이면 끝
// 항목마다 장면
const row = (id, order, pts, ev) => ({ id, name: id, order, pts, ev });
const res = { rows: [row('a', 1, { start: 150, top: 40, drift: 0, pos: 1000 }, { top: 3.2, fin: 7 }), row('b', 2, { start: 100, top: 60, drift: 90, pos: 700 }, { top: 5.5, d0: 2, d1: 4.5 })] };
const s = replayFor({ key: 'start' }, res, r);
assert.equal(s.id, 'a'); assert.ok(s.a < 0 && s.b > 0 && Math.abs(s.b - s.a - REPLAY.real * REPLAY.cats.start.speed) < 1e-9);
assert.equal(replayFor({ key: 'top' }, res, r).id, 'b');
const d = replayFor({ key: 'drift' }, res, r);
assert.ok(d.id === 'b' && d.a <= 2 && d.b >= 4.5, JSON.stringify(d));
assert.equal(replayFor({ key: 'pos' }, res, r).id, 'a');
assert.equal(replayFor({ key: 'jump' }, res, r), null); // 아무도 점프 안 함
assert.equal(replayFor({ key: 'nope' }, res, r), null);
console.log('replay ok', r.n, '기록');

// (v0.058) 부서짐: 적어 둔 일을 그 시각까지 다시 하면 그때 모습 (부품·찌그러짐·금·리타이어)
import { Damage } from '../js/damage.js';
{
  const live = new Damage(), rec = new Recorder(); rec.reset(1);
  let now = 0;
  live.onEv = (e) => rec.dmg(0, now, e);
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const snap = [];
  for (let i = 0; i < 12; i++) { now = i; live.hit(14 + i, 2.1, (i % 3) - 1, -1, 0, rnd); snap.push({ t: now, parts: [...live.parts], dents: live.dents.length, cracks: live.cracks.length, dead: live.dead }); }
  const at = (t) => { const d = new Damage(); for (const [tt, e] of rec.evs[0]) if (tt <= t) d.apply(e); return d; };
  for (const s of [snap[2], snap[6], snap[11]]) {
    const d = at(s.t);
    assert.deepEqual([...d.parts], s.parts, `부품 ${s.t}초`);
    assert.equal(d.dents.length, s.dents, `찌그러짐 ${s.t}초`); assert.equal(d.cracks.length, s.cracks, `금 ${s.t}초`); assert.equal(d.dead, s.dead);
  }
  assert.ok(rec.evs[0].length > 3 && snap[11].parts.some((p, i) => p !== snap[2].parts[i]), '부서짐이 시간에 따라 바뀜');
  console.log('replay damage ok', rec.evs[0].length, '일');
}
