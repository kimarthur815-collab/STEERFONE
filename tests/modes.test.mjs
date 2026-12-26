// 레이스 방식 (v0.141): 서바이벌 탈락 순서 · 그랑프리 점수
import assert from 'node:assert/strict';
import { gpMaps, gpToggle, gpList, survivalOut, gpScores, survScores, GP_PTS, GP_LAPS } from '../js/modes.js';
import { Race } from '../js/race.js';
import { Track } from '../js/track.js';
import { revealPlan } from '../js/score.js';

assert.deepEqual(gpMaps(['coast', 'circuit', 'desert'], 'desert'), ['desert', 'coast', 'circuit']);
assert.deepEqual(gpMaps(['coast', 'circuit', 'desert', 'winter'], 'desert', 3), ['desert', 'winter', 'coast']); // (v0.143 맵 수 고르기)
{ // 네 대: n−1대가 바퀴를 끝낸 순간 남은 한 대만, 한 바퀴에 한 대
  const tr = new Track(), cars = [0, 1, 2, 3].map(() => ({ trackS: 0, trackD: 0 })), R = new Race(tr, cars, 3); R.rule = 'surv';
  const q = R.racers; q.forEach((r) => { r.cross = 1; });
  assert.equal(survivalOut(q, 1), null); q[0].cross = 2; q[1].cross = 2; assert.equal(survivalOut(q, 1), null); q[3].cross = 2; assert.equal(survivalOut(q, 1), q[2]);
  q[2].out = 50; assert.ok(q[2].done); assert.equal(survivalOut(q, 2), null); q[3].cross = 3; q[1].cross = 3; assert.equal(survivalOut(q, 2), q[0]); q[0].out = 90;
  q[1].cross = 4; assert.equal(survivalOut(q, 3), q[3]); q[3].out = 130; assert.equal(survivalOut(q, 4), null); q[1].finish = 130;
  assert.deepEqual(R.standings().map((r) => r.k), [1, 3, 0, 2]); assert.ok(R.allDone());
}
const base = { cats: [], n: 3, rows: [['a', 2], ['b', 1], ['c', 3]].map(([id, order]) => ({ id, order, pts: { pos: 700 }, val: {}, total: 1000, title: { name: 'x' }, fin: '완주' })) };
{ // 등수 점수가 쌓이고, 같으면 이번 등수가 앞선 쪽
  const s = gpScores(base, { a: 10, b: 8, c: 5 }); assert.deepEqual(s.rows.map((r) => [r.id, r.pts.pos, r.total, r.rank]), [['a', 8, 18, 2], ['b', 10, 18, 1], ['c', 6, 11, 3]]); assert.equal(s.winner, 'b');
  const p = revealPlan(s); assert.equal(p.length, 1); assert.deepEqual(p[0].after, { a: 18, b: 18, c: 11 }); assert.equal(s.rows[0].title.name, 'x');
}
{ // (v0.157) 맵마다 한 바퀴 · 1등 10 · 2등 8 · 3등 6 · 4등 4 · 마지막 맵에서 같은 합계면 마지막 맵 등수가 높은 쪽
  assert.equal(GP_LAPS, 1); assert.deepEqual(GP_PTS.slice(0, 4), [10, 8, 6, 4]);
  const s = gpScores(base, { a: 10, b: 8, c: 12 }); // a 2위 +8 = 18, b 1위 +10 = 18, c 3위 +6 = 18 → 셋 다 18, 이번 등수대로
  assert.deepEqual(s.rows.map((r) => [r.id, r.pts.pos, r.total, r.rank]), [['a', 8, 18, 2], ['b', 10, 18, 1], ['c', 6, 18, 3]]); assert.equal(s.winner, 'b');
  assert.match(s.cats[0].desc, /^1등 10점 · 2등 8점 · 3등 6점$/);
  const t = gpScores(base, { a: 0, b: 0, c: 20 }); assert.equal(t.winner, 'c'); assert.deepEqual(t.rows.map((r) => r.total), [8, 10, 26]); // 합계가 높으면 마지막 맵 등수와 상관없이 우승
}
{ const s = survScores(base, { a: 120, b: 120, c: 60 }, { a: 1, b: 2, c: 0 }); assert.equal(s.winner, 'b'); assert.deepEqual(s.rows.map((r) => r.rank), [2, 1, 3]); assert.match(s.rows[2].val.pos, /1바퀴째 탈락/); }
// (v0.249) 그랑프리 맵 고르기: 누른 차례 = 달리는 차례, 다시 누르면 빠짐, 다 찼으면 마지막 것과 바뀜 · 다 안 골랐거나 첫 맵이 다르면 예전처럼 지금 맵부터
{
  const ids = ['a', 'b', 'c', 'd', 'e']; let s = []; for (const id of ['d', 'a', 'c']) s = gpToggle(s, id, 3); assert.deepEqual(s, ['d', 'a', 'c']);
  assert.deepEqual(gpToggle(s, 'b', 3), ['d', 'a', 'b']); assert.deepEqual(gpToggle(s, 'a', 3), ['d', 'c']); assert.deepEqual(gpToggle(['d'], 'a', 2), ['d', 'a']);
  assert.deepEqual(gpList(ids, 'd', 3, s), s); for (const [now, n, sel] of [['a', 3, s], ['d', 2, s], ['d', 3, ['d', 'a']], ['d', 3, ['d', 'd', 'a']], ['d', 3, ['d', 'x', 'a']], ['d', 3, null]]) assert.deepEqual(gpList(ids, now, n, sel), gpMaps(ids, now, n), JSON.stringify([now, n, sel]));
}
console.log('modes ok');
