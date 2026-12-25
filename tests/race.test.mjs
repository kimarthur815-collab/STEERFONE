// 레이스·AI·차끼리 충돌 테스트: node tests/race.test.mjs
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Car, collideCars } from '../js/car.js';
import { Track } from '../js/track.js';
import { Race, gridSpot } from '../js/race.js';
import { racingLine, speedPlan, Driver, AI } from '../js/ai.js';

const dt = 1 / 240;
const t = new Track();
const line = racingLine(t);
const plan = speedPlan(t, line);

// 1) 레이싱 라인은 도로 안, 실제로 코너 안쪽을 씀
assert.ok(line.every((o) => Math.abs(o) <= t.roadHalf - AI.margin + 1e-9));
assert.ok(Math.max(...line.map(Math.abs)) > 1.5, 'line uses the road width');
assert.ok(Math.min(...plan) > 8 && Math.max(...plan) < 76);

// 2) 출발 자리 4개: 출발선 뒤, 도로 안, 서로 안 겹침
const spots = [0, 1, 2, 3].map((k) => gridSpot(t, k));
for (const sp of spots) {
  const q = t.closest(sp.x, sp.y, -1, sp.z);
  assert.ok(Math.abs(q.d) < t.roadHalf && q.s > t.length - 40 && q.s < t.length - 10); // 출발선 13~28m 뒤
}
for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
  assert.ok(Math.hypot(spots[a].x - spots[b].x, spots[a].y - spots[b].y) > 4.6);
}

// 3) AI 혼자(보통) 2바퀴: 끝까지 돌고, 한 바퀴 50~80초, 복귀 거의 안 함
function soloRace(level, laps) {
  const car = new Car();
  const sp = gridSpot(t, 0);
  car.reset(sp.x, sp.y, sp.heading, sp.z);
  car.hint = sp.hint;
  const drv = new Driver(car, t, line, plan, { level });
  const race = new Race(t, [car], laps);
  car.step(dt, { steer: 0, gas: 0, brake: 0 }, t);
  let resets = 0, maxWall = 0;
  for (let i = 0; i < 400 / dt && race.racers[0].finish === null; i++) {
    car.step(dt, drv.control(0, [car]), t);
    maxWall = Math.max(maxWall, car.hit);
    if (drv.watchdog(dt)) resets++;
    race.update(dt);
  }
  return { finish: race.racers[0].finish, resets, maxWall };
}
const normal = soloRace('normal', 2);
assert.ok(normal.finish !== null, 'AI finishes');
const lap = normal.finish / 2;
assert.ok(lap > 50 && lap < 80, `lap ${lap}`);
assert.equal(normal.resets, 0);
const hard = soloRace('hard', 1), easy = soloRace('easy', 1);
assert.ok(hard.finish < easy.finish, `hard ${hard.finish} faster than easy ${easy.finish}`);
console.log(`AI lap: easy ${easy.finish.toFixed(1)}s, normal ${lap.toFixed(1)}s, hard ${hard.finish.toFixed(1)}s, normal max wall hit ${normal.maxWall.toFixed(1)}m/s`);

// 4) 바퀴 세기: 출발선을 거꾸로 넘었다 다시 넘는 걸로는 한 바퀴가 안 됨
{
  const car = new Car();
  const race = new Race(t, [car], 3);
  const r = race.racers[0];
  const L = t.length;
  const at = (s) => { car.trackS = s; race.update(0.1); };
  at(L - 5); at(2); // 출발선 처음 넘음 → 1바퀴째
  assert.equal(r.cross, 1);
  at(L - 3); at(3); // 뒤로 갔다 다시 넘음
  assert.equal(r.cross, 1, 'no lap without going around');
  for (let s = 5; s < L - 2; s += 5) at(s); at(L - 2); at(1); // 한 바퀴 제대로 (도로 위로 5m씩 — v0.073 지난 칸을 셈)
  assert.equal(r.cross, 2);
  assert.equal(race.lapOf(car), 2);
}
// 4-2) (v0.073 사용자 결정) 지름길: 코스 절반 넘게 건너뛰면 한 바퀴가 아니고, 그보다 작으면 인정
{
  const car = new Car();
  const race = new Race(t, [car], 5);
  const r = race.racers[0], L = t.length;
  const at = (s, d = 0) => { car.trackS = s; car.trackD = d; race.update(0.1); };
  const lap = (cut0, cut1) => { // cut0~cut1 비율은 맵 밖(도로에서 60m)으로 질러감
    for (let s = 5; s < L - 2; s += 5) at(s, s > L * cut0 && s < L * cut1 ? 60 : 0);
    at(L - 2); at(1);
  };
  at(L - 5); at(2);
  assert.equal(r.cross, 1);
  lap(0.3, 0.7); // 40% 건너뜀
  assert.equal(r.cross, 2, '40% 지름길은 인정');
  lap(0.2, 0.8); // 60% 건너뜀
  assert.equal(r.cross, 2, '60% 건너뛰면 인정 안 함');
  lap(0.9, 0.95); // 그다음 제대로 한 바퀴 (작은 지름길)
  assert.equal(r.cross, 3);
}
// 4-3) 출발하자마자 뒤로 가서 가드레일을 뚫고 결승선으로 다시 들어옴 → 한 바퀴가 아님 (사용자가 말한 길)
{
  const car = new Car();
  const race = new Race(t, [car], 3);
  const r = race.racers[0], L = t.length;
  const at = (s, d = 0) => { car.trackS = s; car.trackD = d; race.update(0.1); };
  at(L - 5); at(2); at(6);
  for (const [s, d] of [[L - 15, 30], [L - 40, 45], [L - 60, 30], [L - 50, 0]]) at(s, d); // 맵 밖으로 뒤로 돌아 결승선 뒤 도로로
  for (let s = L - 45; s < L - 2; s += 5) at(s); at(L - 2); at(1);
  assert.equal(r.cross, 1, '건너뛴 바퀴는 안 셈');
}

// 4-4) (v0.221) 출발선을 거꾸로 넘어가 있는 동안은 뒤 (예전엔 한 바퀴를 거의 다 돈 자리로 봐서 1등이 됐음)
{
  const a = new Car(), b = new Car(), race = new Race(t, [a, b], 3), [r, q] = race.racers, L = t.length;
  const at = (sa, sb) => { a.trackS = sa; b.trackS = sb; race.update(0.1); };
  at(L - 5, L - 8); at(6, 4); assert.equal(race.rankOf(a), 1);
  at(2, 12); at(L - 4, 20);
  assert.equal(r.cross, 1); assert.equal(Math.round(race.progress(r)), -4); assert.equal(race.rankOf(a), 2, '뒤로 넘어간 차가 뒤');
  at(3, 30); assert.equal(Math.round(race.progress(r)), 3); assert.equal(r.cross, 1); // 다시 앞으로 (한 바퀴로 안 셈)
  for (let s = 5; s < L - 2; s += 5) at(s, 30); at(L - 2, 30); at(1, 30);
  assert.equal(r.cross, 2); assert.equal(Math.round(race.progress(r)), Math.round(L + 1)); assert.equal(q.back, 0);
}

// 5) 순위: 더 많이 간 차가 앞
{
  const a = new Car(), b = new Car();
  const race = new Race(t, [a, b], 3);
  race.racers[0].cross = 1; a.trackS = 100;
  race.racers[1].cross = 1; b.trackS = 250;
  assert.equal(race.rankOf(b), 1);
  assert.equal(race.rankOf(a), 2);
}

// 6) 차끼리 충돌: 뒤에서 들이받으면 겹침이 풀리고 앞차는 빨라지고 뒷차는 느려짐
{
  const a = new Car(), b = new Car();
  a.reset(0, 0, 0, 10); b.reset(4.0, 0.3, 0, 10);
  a.u = 25; b.u = 15;
  const hit = collideCars(a, b);
  assert.ok(hit > 5, `impact ${hit}`);
  assert.ok(b.u > 15 && a.u < 25);
  assert.ok(b.x - a.x >= 4.4, 'separated');
  const c = new Car(), d = new Car();
  c.reset(0, 0, 0, 10); d.reset(2, 0, 0, 22); // 다리 위·아래
  assert.equal(collideCars(c, d), 0);
}

// 7) (v0.235 온라인) 남의 차가 출발선을 지날 때 바퀴 수와 자리가 0.1초쯤 어긋나 와도 순위가 안 뒤집힘
for (const first of ['바퀴 수', '자리']) {
  const a = new Car(), b = new Car(), race = new Race(t, [a, b], 3), L = t.length; b.remote = true; race.racers[0].cross = 1; a.trackS = L - 40; race.racers[1].cross = 1; b.trackS = L - 20; race.update(1 / 60);
  let lo = 1e9, hi = -1e9, bad = 0; for (let i = 0; i < 60; i++) { const s = L - 20 + i; if (first === '바퀴 수') { race.racers[1].cross = i >= 14 ? 2 : 1; b.trackS = s % L; } else { race.racers[1].cross = i >= 28 ? 2 : 1; b.trackS = s % L; } race.update(1 / 60); const p = race.progress(race.racers[1]); lo = Math.min(lo, p); hi = Math.max(hi, p); if (race.rankOf(b) !== 1) bad++; }
  assert.ok(lo > L - 25 && hi < L + 45 && bad === 0, `${first} 먼저: ${lo} ${hi} ${bad}`);
  race.racers[1].cross = 1; for (let i = 0; i < 90; i++) race.update(1 / 60); assert.ok(race.progress(race.racers[1]) < L * 0.1, '진짜로 뒤로 간 거면 1초 뒤에는 그대로 따름');
}

// (v0.238 온라인) 친구 기기에서 먼저 출발해 선을 넘은 차: 내 화면이 아직 출발 전이어도(update 전) 뒤로 한 바퀴 튀지 않음
{ const a = new Car(), b = new Car(), race = new Race(t, [a, b], 3), L = t.length, R = race.racers; b.remote = true; a.trackS = L - 5; b.trackS = L - 1; const p = [race.progress(R[1])]; b.trackS = 3; p.push(race.progress(R[1])); race.update(1 / 60); p.push(race.progress(R[1])); R[1].cross = 1; race.update(1 / 60); p.push(race.progress(R[1])); assert.deepEqual(p.map((x) => Math.round(x)), [-1, 3, 3, 3]); }

console.log('race ok');
