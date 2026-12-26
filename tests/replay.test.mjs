// 리플레이 (v0.057): 기록·섞기·항목마다 장면 고르기
import assert from 'node:assert/strict';
import { Recorder, replayFor, clearCam, showPlan, REPLAY, SHOW } from '../js/replay.js';
import { CATS, revealPlan } from '../js/score.js';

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
{ // (v0.235) 코스 칸 번호는 안 섞음: 소수가 되거나(그림이 그 칸을 못 찾음) 출발선에서 코스 한가운데 값이 되지 않게
  const q = new Recorder(); q.reset(1); for (let i = 0; i < 60; i++) q.sample(i / 30, [{ x: i, y: 0, z: 0, hint: (2470 + i) % 2492, th: 1 + i / 30, d: 1 }]); let n = 0; for (let t = 0; t < 1.9; t += 0.007) { const v = q.pose(0, t, {}); assert.ok(Number.isInteger(v.hint) && (v.hint >= 2470 || v.hint < 60), `칸 ${v.hint}`); n++; } assert.ok(n > 200);
}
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

// (v0.215) 리플레이 카메라: 난간이 차를 가리면 반대쪽에서, 차가 난간 밖이면 위에서 넘겨다봄. 안 가리면 그대로
{
  const track = { wallHalf: 8.25, obstacles: null, railGone: () => false, closest: (x, y) => ({ d: y, s: x, z: 0 }) }, R = { a: 10, b: 13, speed: 1, cam: { from: 1.2, turn: 0.14, r: 7, h: 1.4 } };
  const cam = (y, tr = track) => clearCam(R, (t) => ({ x: t * 30, y, z: 0, heading: 0, hint: 0, d: y }), tr); // 곧은 길을 달림 (y + 왼쪽)
  assert.deepEqual(cam(0), R.cam, '길 가운데면 그대로');
  assert.deepEqual(cam(6.5), R.cam, '카메라가 길 안쪽(오른쪽)이면 그대로');
  { const c = cam(-6.5); assert.ok(c.from === -1.2 && c.turn === -0.14 && c.h === 1.4, '오른쪽 난간 옆이면 왼쪽에서'); }
  { const c = cam(9.6); assert.ok(c.from < 0 || c.h > 2, '난간 바로 밖이면 난간이 사이에 안 끼게'); }
  assert.deepEqual(cam(-6.5, { ...track, obstacles: null, railGone: () => true }).h, 1.4);
}

// (v0.176) 짧게: 볼만한 세 장면과 결승선만 제대로, 나머지 장면은 짧게, 볼 게 없는 항목은 점수만 한 번에 — 합계는 그대로
{
  const rec = new Recorder(); rec.reset(3); for (let i = 0; i <= 2400; i++) { const t = -2 + i / 30; rec.sample(t, [0, 1, 2].map((k) => ({ x: t * 20, y: k * 3, z: 0, heading: 0, u: 20 }))); }
  const P = (o) => Object.fromEntries(CATS.map((c) => [c.key, o[c.key] || 0])), R = (id, order, pts, ev) => ({ id, name: id, order, pts: P(pts), val: {}, ev });
  const rows = [R('a', 1, { start: 150, top: 300, lap: 200, drift: 380, jump: 40, cut: 60, clean: 120, dealt: 300, kills: 250, taken: -60, pos: 1000 }, { top: 30, bestAt: 40, d0: 20, d1: 24, jT: 50, jAir: 1, c0: 10, c1: 12, fin: 70, big: 35 }),
    R('b', 2, { start: 100, top: 320, lap: 130, drift: 20, jump: 260, clean: 90, taken: -200, broken: -150, pos: 700 }, { top: 33, bestAt: 45, d0: 5, d1: 6, jT: 60, jAir: 2, fin: 72, big: 44.9, deaths: [{ t: 45, by: 'a' }], hits: [{ by: 'a', t: 44.9, d: 40 }] }),
    R('c', 3, { start: 60, jumpst: -150, clean: 30, pos: 450 }, { jumpAt: -0.5, fin: 75 })];
  const full = revealPlan({ cats: CATS, rows }), res = { cats: CATS, rows }, plan = showPlan(full, res, rec), by = (s) => plan.filter((c) => c.show === s).map((c) => c.key);
  // (v0.249) 필살기를 켠 뒤 초(ut): 적지 않아도 표시가 켜진 때부터 셈 (켜는 몸짓이 리플레이에도 나오게) · 두 번 써도 따로
{
  const R = new Recorder(); R.reset(2); const v = (ult) => ({ x: 0, y: 0, z: 0, ult, dmg: { hp: 100 } }); for (let k = 0; k <= 200; k++) { const t = k * 0.1; R.sample(t, [v((t > 2.95 && t < 7.05) || (t > 9.95 && t < 13.05)), v(false)]); }
  const o = {}, at = (t, k = 0) => R.pose(k, t, o).ut; assert.equal(at(1), 0); assert.ok(Math.abs(at(3.5) - 0.5) < 0.06 && Math.abs(at(6.9) - 3.9) < 0.06, `${at(3.5)} ${at(6.9)}`); assert.equal(at(8), 0); assert.ok(Math.abs(at(10.4) - 0.4) < 0.06); assert.ok(Math.abs(at(3.2) - 0.2) < 0.06, '되감아도'); assert.equal(at(3.5, 1), 0);
}
console.log('보여 줄 차례', plan.map((c) => `${c.key}:${c.show}`).join(' '), '| 나머지:', plan.find((c) => c.key === 'rest').desc);
  assert.equal(plan[plan.length - 1].key, 'pos'); assert.equal(by('full').length, SHOW.best + 1); assert.ok(by('full').includes('kills') && by('full').includes('jump') && by('full').includes('drift'));
  for (const k of SHOW.dull) assert.ok(!plan.some((c) => c.key === k), `${k}는 점수만`);
  assert.ok(!plan.some((c) => c.key === 'broken') || !plan.some((c) => c.key === 'kills'), '같은 순간은 한 번만');
  assert.deepEqual(plan[plan.length - 1].after, full[full.length - 1].after, '합계는 그대로');
  const q = plan.find((c) => c.show === 'quick'), sc = replayFor(q, res, rec, true); assert.ok(Math.abs((sc.b - sc.a) / sc.speed - SHOW.quick) < 0.01, '짧은 장면');
  const one = [full[full.length - 1]]; assert.deepEqual(showPlan(one, res, rec).map((c) => c.show), ['full'], '그랑프리·서바이벌: 순위 하나');
}
