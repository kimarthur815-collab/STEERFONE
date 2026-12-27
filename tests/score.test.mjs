// 점수 합산 (v0.047): 항목 점수·합계·우승, 차 기록(최고 속도·드리프트·깨끗한 주행·부순 정도·리타이어시킴·점프), 발표 순서, 바퀴 기록
import assert from 'node:assert/strict';
import { SCORE, CarStats, scoreRace, revealPlan, CATS } from '../js/score.js';
import { Race } from '../js/race.js';
import { Track } from '../js/track.js';

const dt = 1 / 240;
// 1) 차 기록: 가짜 차로 차례대로
{
  const car = { u: 0, v: 0, x: 0, y: 0, hit: 0, touched: false, teleported: 0, out: null, dmg: { hp: 100, dead: false } };
  const st = new CarStats();
  let t = 0;
  const run = (sec, f) => { for (let i = 0; i < sec / dt; i++) { if (f) f(i * dt); car.x += Math.hypot(car.u, car.v) * dt; st.update(dt, car, t); t += dt; } };
  // 곧게 시속 180km 2초 → 최고 속도·깨끗한 거리 100m
  car.u = 50; run(2);
  assert.ok(Math.abs(st.top - 180) < 0.01, `최고 속도 ${st.top}`);
  assert.ok(Math.abs(st.run - 100) < 0.5, `깨끗한 거리 ${st.run}`);
  // 벽에 닿음 → 깨끗한 주행 끊김 (가장 긴 것 100m 남음)
  car.touched = true; run(dt); car.touched = false;
  assert.ok(st.run < 1 && Math.abs(st.clean - 100) < 0.5, '벽에 닿으면 끊김');
  // 드리프트 (v0.060 평가 · v0.235 단계 다시: 28·60점 + 돈 굽이 — 여기 가짜 차는 길이 없어서 점수·깊이만): 커브 한 번 35° · 초속 20m 0.5초 → (35−8)×20×0.5×0.05 = 13.5 → GOOD ×1
  const tilt = (deg, sp) => { const b = (deg * Math.PI) / 180; car.u = sp * Math.cos(b); car.v = sp * Math.sin(b); };
  const wobble = (mid, amp, sp, secs) => { let w = 0; for (let i = 0; i < secs / dt; i++) { tilt(mid + amp * Math.sign(Math.sin((w += dt) * 5)), sp); run(dt); } };
  wobble(25, 10, 20, 0.5); car.u = 20; car.v = 0; run(0.5);
  assert.ok(st.rated && st.rated.rate === 'GOOD' && st.rated.raw > 6 && st.rated.raw < 15 && st.rated.pts === st.rated.raw, `작은 드리프트 ${JSON.stringify(st.rated)}`);
  // 작은 미끄러짐은 평가 안 띄움 (점수는 그대로 셈): 15° · 초속 12m 1초 → 4.2
  { const n0 = st.rated.n; tilt(15, 12); run(1); car.u = 12; car.v = 0; run(0.5); assert.equal(st.rated.n, n0, '작은 건 안 띄움'); }
  // 1.2초쯤 흔들흔들 (30°±10° · 초속 25m) → 약 33 → GREAT, 고르게 1.2초여도 PERFECT는 아님 (예전엔 고르면 한 단계 위여서 PERFECT였음)
  { const n0 = st.rated.n; tilt(30, 25); run(1.2); car.u = 25; car.v = 0; run(0.5); assert.ok(st.rated.n === n0 + 1 && st.rated.rate === 'GREAT' && st.rated.raw < 40, `고른 1.2초 ${JSON.stringify(st.rated)}`); }
  { const n0 = st.rated.n; wobble(30, 10, 25, 1.2); car.u = 25; car.v = 0; run(0.5); assert.ok(st.rated.n === n0 + 1 && st.rated.rate === 'GREAT', `1초 ${JSON.stringify(st.rated)}`); }
  // 30° · 초속 25m 3초 → (30−8)×25×3×0.05 = 82.5 → PERFECT ×2
  tilt(30, 25); run(3); car.u = 25; car.v = 0; run(0.5); // 똑바로 → 끝
  assert.ok(Math.abs(st.drift.raw - 82.5) < 1 && st.drift.rate === 'PERFECT' && Math.abs(st.drift.pts - 165) < 2, `드리프트 ${JSON.stringify(st.drift)}`);
  assert.ok(Math.abs(st.drift.sec - 3) < 0.02 && Math.round(st.drift.deg) === 30, '드리프트 시간·각');
  // (v0.210 사용자 결정 '세게 박거나 뒤집혔을 때만 BAD, 살짝 스치면 한 단계만') 벽에 초속 6m · 한 번에 내구도 2% · 구름 → BAD = 0점 (가장 멋진 건 그대로)
  for (const [name, on, off] of [['세게 박음', () => { car.touched = true; car.hit = 6; }, () => { car.hit = 0; }], ['크게 닳음', () => { car.touched = true; car.dmg.hp -= 2; }, () => { car.dmg.hp += 2; st.taken -= 2; }], ['구름', () => { car.out = { upright: false }; }, () => { car.out = null; }]]) {
    const n0 = st.rated.n; tilt(30, 25); run(5); on(); run(dt); car.touched = false; off(); car.u = 25; car.v = 0; run(0.5);
    assert.ok(Math.abs(st.drift.pts - 165) < 2 && st.rated.n === n0 + 1 && st.rated.rate === 'BAD' && st.rated.pts === 0, `${name}은 BAD ${JSON.stringify(st.rated)}`);
  }
  // 살짝 스침 · 스핀(차가 뒤로 미끄러짐): BAD가 아니라 한 단계 아래 (PERFECT → GREAT)
  { const n0 = st.rated.n; tilt(30, 25); run(1.5); car.touched = true; car.hit = 2; run(dt); car.touched = false; car.hit = 0; run(1.4); car.u = 25; car.v = 0; run(0.5);
    assert.ok(st.rated.n === n0 + 1 && st.rated.rate === 'GREAT' && st.rated.raw > 50, `스침 ${JSON.stringify(st.rated)}`); }
  { const n0 = st.rated.n; tilt(30, 25); run(2.6); car.u = -5; car.v = 20; run(dt); car.u = 25; car.v = 0; run(0.5);
    assert.ok(st.rated.n === n0 + 1 && st.rated.rate === 'GREAT', `스핀 ${JSON.stringify(st.rated)}`); }
  // 흔들흔들 큰 드리프트 (15°↔45°): 점수는 PERFECT 단계인데 고르지 않아 GREAT ×1.5
  { const n0 = st.rated.n; wobble(30, 15, 30, 8); car.u = 30; car.v = 0; run(0.5);
    assert.ok(st.rated.n === n0 + 1 && st.rated.rate === 'GREAT' && st.rated.raw >= 160 && Math.abs(st.rated.pts - st.rated.raw * 1.5) < 1e-6, `흔들린 드리프트 ${JSON.stringify(st.rated)}`); }
  assert.equal(st.drift.rate, 'GREAT'); // 가장 멋진 드리프트 = 곱한 점수로 (264×1.5 > 165)
  // 부딪힌 차: 'a1'과 닿은 뒤 2초 안에 닳은 20%는 a1 몫, 4초 뒤 닳은 10%는 아무 몫도 아님
  st.contact('a1', t); run(1); car.dmg.hp = 80; run(dt);
  run(3); car.dmg.hp = 70; run(dt);
  assert.ok(Math.abs(st.recv.a1 - 20) < 1e-9 && Math.abs(st.taken - 30) < 1e-9, `부순 몫 ${JSON.stringify(st.recv)} 깎인 ${st.taken}`);
  // 점프: 맵 밖에서 0.5초 뜸 → 초속 20m면 10m
  car.out = { upright: false }; car.tumble = { air: true }; car.u = 20; car.v = 0; run(0.5);
  car.tumble.air = false; run(dt); car.out = null; car.tumble = null;
  assert.ok(Math.abs(st.jump - 10) < 0.3, `점프 ${st.jump}`);
  // (v0.110) p2와 닿고 1초 뒤 내구도 0 → p2가 완전히 부순 것. 부서져 있는 동안은 안 셈 → 새 차로 이어서 셈, 혼자 또 부서지면 by 없음
  st.contact('p2', t); run(1); car.dmg.hp = 0; car.dmg.dead = true; run(dt);
  assert.ok(st.deaths.length === 1 && st.deaths[0].by === 'p2' && !st.done);
  const top0 = st.top; car.u = 90; run(0.2);
  assert.equal(st.top, top0, '부서져 있는 동안은 안 셈');
  car.dmg.hp = 100; car.dmg.dead = false; car.teleported++; run(0.2);
  assert.ok(st.top > top0 && Math.abs(st.taken - 100) < 1e-9, '새 차로 이어서 셈');
  run(6); car.dmg.hp = 0; car.dmg.dead = true; run(0.5);
  assert.ok(st.deaths.length === 2 && st.deaths[1].by === null && st.recv.p2 === 70);
  st.finish(); car.dmg.dead = false; car.u = 120; run(0.2); assert.ok(st.top < 120 * 3.6 - 1, '들어온 뒤엔 안 셈');
  const pk = st.pack();
  assert.equal(pk.deaths[0].by, 'p2'); assert.ok(pk.recv.a1 === 20 && pk.recv.p2 === 70, `pack ${JSON.stringify(pk.recv)}`);
}
// 2) 점수: 1등(깨끗·빠름) vs 2등(드리프트·부수기·완전히 부숨) — 2등이 부수고 다녀서 이길 수 있음
{
  const mk = (id, order, o = {}) => ({ id, name: id, num: 1, color: '#fff', order, finished: !o.late, best: o.best ?? null,
    stats: { top: o.top ?? 250, drift: o.drift ?? { pts: 0, sec: 0, deg: 0 }, jump: o.jump ?? 0, clean: o.clean ?? 0, taken: o.taken ?? 0, recv: o.recv ?? {}, deaths: o.deaths ?? [] } });
  const L = 5700;
  const res = scoreRace([
    mk('me', 1, { top: 262, best: 50.1, clean: L, taken: 5 }),
    mk('a0', 2, { top: 255, best: 50.4, drift: { pts: 260, sec: 3.1, deg: 36 }, clean: 1900, taken: 30, jump: 22 }),
    mk('a1', 3, { top: 240, best: 51, clean: 3000, taken: 40, recv: { a0: 35 } }),
    mk('a2', 4, { top: 230, late: true, taken: 100, recv: { a0: 60 }, deaths: [{ t: 30, by: 'a0' }, { t: 60, by: null }] }),
  ], L);
  const R = Object.fromEntries(res.rows.map((r) => [r.id, r]));
  assert.equal(R.me.pts.pos, 650); assert.equal(R.a1.pts.pos, 225); assert.equal(R.a2.pts.pos, 0); assert.equal(R.a2.val.pos, '못 들어옴'); // (v0.238 못 들어온 차는 순위 점수 없음)
  assert.equal(R.me.pts.top, Math.round((262 - 100) * 2));
  assert.equal(R.me.pts.lap, 200); assert.equal(R.a0.pts.lap, 130); assert.equal(R.a2.pts.lap, 0);
  assert.equal(R.me.pts.clean, 300);
  assert.equal(R.a0.pts.dealt, Math.round(95 * 3)); assert.equal(R.a0.pts.kills, 250);
  assert.equal(R.a2.pts.broken, -300); assert.equal(R.a2.fin, '못 들어옴'); assert.equal(R.me.fin, '완주'); assert.equal(R.a2.pts.taken, -300);
  assert.equal(R.a0.pts.jump, 88); assert.equal(R.a0.pts.drift, 260);
  for (const r of res.rows) assert.equal(r.total, CATS.reduce((s, c) => s + r.pts[c.key], 0), '합계');
  assert.equal(res.winner, 'a0', `우승 ${res.winner} (${res.rows.map((r) => `${r.id} ${r.total}`).join(', ')})`);
  assert.equal(R.a0.rank, 1); assert.equal(R.me.rank, 2);
  // 순위는 합계의 3분의 1쯤 (v0.207 반으로 줄임): 깨끗하게 1등 한 차의 합계에서 순위가 30~45%, 그래도 가장 큰 항목
  for (const c of CATS) assert.ok(c.key === 'pos' || R.me.pts[c.key] < R.me.pts.pos, c.key);
  assert.ok(R.me.pts.pos / R.me.total > 0.3 && R.me.pts.pos / R.me.total < 0.5, `순위 비중 ${(R.me.pts.pos / R.me.total).toFixed(2)}`);
  // 발표: 점수가 다 0인 항목은 건너뜀 (순위는 늘 마지막), 마지막 합계 = 합계
  const plan = revealPlan(res);
  assert.equal(plan[plan.length - 1].key, 'pos');
  for (const r of res.rows) assert.equal(plan[plan.length - 1].after[r.id], r.total);
  // (v0.238) 결승선을 못 넘은 차는 합계가 더 높아도 우승 못 함 (예전엔 크게 앞서 혼자 들어오면 못 들어온 AI가 우승하기도 했음)
  { const q = scoreRace([mk('x', 1, { top: 150, best: 60 }), mk('y', 2, { late: true, top: 280, drift: { pts: 400, sec: 4, deg: 40 }, jump: 80 }), mk('z', 3, { late: true })], L), Q = Object.fromEntries(q.rows.map((r) => [r.id, r]));
    assert.ok(Q.y.total > Q.x.total && q.winner === 'x' && Q.x.rank === 1 && Q.y.rank === 2 && Q.z.rank === 3, `우승 ${q.winner} ${Q.x.total} ${Q.y.total}`); }
  // 같은 합계면 순위가 앞선 차가 이김
  const tie = scoreRace([mk('x', 2, { top: 100 }), mk('y', 1, { top: 100 })], L);
  const tx = tie.rows.find((r) => r.id === 'x'), ty = tie.rows.find((r) => r.id === 'y');
  tx.total = ty.total; // (억지로 같게 → 다시 매김은 scoreRace 안이라 여기선 순서만 확인)
  assert.equal(tie.winner, 'y');
  const p2 = revealPlan(scoreRace([mk('x', 1, { top: 90 }), mk('y', 2, { top: 90 })], L));
  assert.deepEqual(p2.map((c) => c.key), ['pos'], '모두 0점인 항목은 건너뜀');
}
// 3) 레이스: 바퀴 기록·다 끝났나
{
  const tr = new Track();
  const cars = [0, 1].map(() => ({ trackS: tr.length - 5, trackD: 0, teleported: 0, dmg: { dead: false } }));
  const race = new Race(tr, cars, 2);
  const L = tr.length;
  // 차 0: 출발선 지남 → 40초에 한 바퀴 → 35초에 또 한 바퀴(완주)
  const go = (c, s) => { c.trackS = ((s % L) + L) % L; };
  const steps = (sec) => { for (let i = 0; i < sec / 0.05; i++) race.update(0.05); };
  // (v0.073 바퀴는 도로 위로 지난 칸을 셈) 코스를 따라 고르게 달림: a → b를 sec초 동안
  const drive = (c, a, b, sec) => { const n = Math.round(sec / 0.05); for (let i = 1; i <= n; i++) { go(c, a + ((b - a) * i) / n); race.update(0.05); } };
  go(cars[0], 2); go(cars[1], 2); steps(0.05); // 둘 다 출발선 지남 (cross 1)
  drive(cars[0], 2, L - 10, 40 - 0.05);
  go(cars[0], 3); steps(0.05); // 한 바퀴
  const r0 = race.racers[0];
  assert.equal(r0.cross, 2); assert.ok(Math.abs(r0.best - 40) < 0.2, `첫 바퀴 ${r0.best}`);
  drive(cars[0], 3, L - 10, 35 - 0.05);
  go(cars[0], 3); steps(0.05);
  assert.ok(r0.finish !== null && Math.abs(r0.best - 35) < 0.2, `가장 빠른 바퀴 ${r0.best}`);
  assert.ok(!race.allDone(), '차 1은 아직');
  cars[1].dmg.dead = true; steps(0.05);
  assert.ok(!race.allDone(), '부서져 있어도 아직 (5초 뒤 새 차로 이어 달림)');
}
// 4) 빠른 출발 (v0.051 사용자 결정 '반응 순서대로'): 반응이 빠른 차례대로 150·100·60·30, 부정 출발은 그 항목 0 + '부정 출발' −150, 기록 없으면 0
{
  const mk = (id, order, react, jumped = false) => ({ id, name: id, num: 1, color: '#fff', order, finished: true, best: null,
    stats: { top: 0, drift: { pts: 0, sec: 0, deg: 0 }, jump: 0, clean: 0, taken: 0, recv: {}, react, jumped } });
  const res = scoreRace([mk('a', 1, 0.31), mk('b', 2, 0.18), mk('c', 3, null), mk('d', 4, 0.05, true)], 5700);
  const R = Object.fromEntries(res.rows.map((r) => [r.id, r]));
  assert.equal(R.b.pts.start, 150); assert.equal(R.a.pts.start, 100); assert.equal(R.c.pts.start, 0); assert.equal(R.d.pts.start, 0);
  assert.equal(R.d.pts.jumpst, -150); assert.equal(R.a.pts.jumpst, 0);
  assert.equal(R.b.val.start, '0.180초'); assert.equal(R.d.val.start, '부정 출발'); assert.equal(R.c.val.start, '기록 없음');
  for (const r of res.rows) assert.equal(r.total, CATS.reduce((sum, c) => sum + r.pts[c.key], 0), '합계');
  const plan = revealPlan(res).map((c) => c.key);
  assert.ok(plan[0] === 'start' && plan.includes('jumpst') && plan[plan.length - 1] === 'pos', `발표 ${plan}`);
  const st = new CarStats(); st.react = 0.2346; st.jumped = true;
  const pk = st.pack();
  assert.ok(pk.react === 0.235 && pk.jumped === true, `pack ${JSON.stringify(pk)}`);
  st.reset(); assert.ok(st.react === null && st.jumped === false, '새 판');
}
console.log('score ok', SCORE.pos.join('/'));

// 4) (v0.073 사용자 결정) 지름길: 도로 밖으로 질러가 코스 앞쪽에서 들어오면 건너뛴 거리 − 간 거리만큼 (1m에 2점, 최대 300), 복귀·거꾸로·작은 건 없음
{
  const tr = { length: 2000, wallHalf: 6 };
  const mk = () => ({ trackS: 100, trackD: 0, u: 20, v: 0, teleported: 0, dmg: { hp: 100, dead: false }, out: null });
  const run = (car, st, s0, s1, offDist, tp = false) => {
    let t = 0; const step = (dt) => { st.update(dt, car, (t += dt), tr); };
    car.trackS = s0; car.trackD = 0; step(0.05);
    car.trackD = 40; const n = Math.round(offDist / (20 * 0.05)); // 초속 20m로 offDist m를 맵 밖에서
    for (let i = 0; i < n; i++) { if (tp && i === 2) car.teleported++; step(0.05); }
    car.trackS = s1; car.trackD = 0; step(0.05);
  };
  const a = new CarStats(), ca = mk(); run(ca, a, 500, 800, 120); // 300m 건너뛰며 120m 감 → 약 180m 줄임
  assert.ok(Math.abs(a.cut - 180) < 3, `지름길 ${a.cut}`);
  const b = new CarStats(), cb = mk(); run(cb, b, 500, 520, 60); // 20m 건너뛰며 60m 감 → 없음
  assert.equal(b.cut, 0);
  const c = new CarStats(), cc = mk(); run(cc, c, 500, 300, 40); // 뒤쪽으로 들어옴 → 없음
  assert.equal(c.cut, 0);
  const d = new CarStats(), cd = mk(); run(cd, d, 500, 800, 120, true); // 복귀(R) 중엔 없음
  assert.equal(d.cut, 0);
  const res = scoreRace([{ id: 'x', name: 'x', order: 1, finished: true, best: 60, stats: { ...a.pack(), cut: 400 } }], 6000);
  assert.equal(res.rows[0].pts.cut, 300, '최대 300점');
  console.log('cut ok', Math.round(a.cut), 'm');
}

// 5) (v0.112 사용자 요청 "1위나 2위나 밑에 최고의 점프 그런 거") 별명: 한 대에 하나씩, 서로 다르게, 정말 가장 잘한 것만 — 없으면 둘째로 잘한 것, 그것도 없으면 '끝까지 …'. 점수엔 안 들어감
{
  const mk = (id, order, o = {}) => ({ id, name: id, num: 1, color: '#fff', order, finished: order < 4, best: o.best ?? null, finT: null,
    stats: { top: 150, drift: { pts: 0, sec: 0, deg: 0 }, jump: 0, cut: 0, clean: 0, taken: 70, recv: {}, deaths: [], react: null, jumped: false, ...o } });
  const T = (list) => Object.fromEntries(scoreRace(list, 5700).rows.map((r) => [r.id, r.title]));
  let t = T([mk('a', 1, { jump: 43, top: 312, react: 0.2 }), mk('b', 2, { drift: { pts: 90, sec: 3.2, deg: 48 }, jump: 20 }), mk('c', 3, { deaths: [{ t: 9, by: 'b' }], taken: 180 }), mk('d', 4, { react: 0.3 })]);
  assert.equal(t.a.name, '최고의 점프'); assert.equal(t.a.val, '43m');
  assert.equal(t.b.name, '최고의 파괴력'); // c를 완전히 부숨
  assert.equal(t.c.name, '최고의 오뚝이');
  assert.equal(t.d.name, '출발 2위'); assert.equal(t.d.val, '0.300초'); // 가장 잘한 건 없고 둘째로 빠른 출발
  for (const n of [1, 2, 3, 4]) { // 아무 기록으로나: 빠짐없이, '…2위'·'끝까지'가 아닌 별명은 서로 다름
    for (let i = 0; i < 200; i++) {
      const R = (x) => Math.random() * x, list = Array.from({ length: n }, (_, k) => mk(`p${k}`, k + 1, { jump: R(60), top: R(330), cut: R(60), clean: R(3000), taken: R(200), react: Math.random() < 0.3 ? null : R(1), jumped: Math.random() < 0.2,
        best: Math.random() < 0.3 ? null : 40 + R(30), drift: { pts: R(200), sec: R(6), deg: R(60) }, deaths: Math.random() < 0.3 ? [{ t: 5, by: `p${(k + 1) % n}` }] : [], recv: { [`p${(k + 1) % n}`]: R(90) } }));
      if (Math.random() < 0.2) list[0].stats = null; // (기록을 못 받은 차)
      const v = Object.values(T(list)), real = v.map((x) => x.name).filter((x) => !x.startsWith('끝까지'));
      assert.ok(v.length === n && v.every((x) => x && x.name && !/NaN|undefined|null|Infinity/.test(x.name + x.val)), JSON.stringify(v));
      assert.equal(new Set(real).size, real.length, `별명이 겹침 ${real}`);
    }
  }
  console.log('titles ok');
}
// (v0.221) 시간 글: 반올림해서 60초가 되면 1분으로
{
  const { clock } = await import('../js/ko.js');
  assert.equal(clock(119.97), '2:00.0'); assert.equal(clock(59.996, 2), '1:00.00'); assert.equal(clock(83.456, 2), '1:23.46'); assert.equal(clock(5.04), '0:05.0');
  console.log('시간 글 ok');
}
// (v0.251) 최고 속도는 필살기를 쓰는 동안 안 셈 · 부수지 않고 방해한 것도 '방해한 정도'에
{
  const st = new CarStats(), car = { u: 50, v: 0, x: 0, y: 0, teleported: 0, dmg: { hp: 100, dead: false }, ult: { t: 0, n: 0 } }; let t = 0; const run = (n) => { for (let i = 0; i < n; i++) st.update(1 / 60, car, (t += 1 / 60)); };
  run(5); car.u = 110; car.ult.t = 3; run(5); assert.ok(Math.abs(st.top - 180) < 1e-9, `필살기 동안 ${st.top}`); car.ult.t = 0; car.volt = {}; run(5); assert.ok(Math.abs(st.top - 180) < 1e-9); car.volt = null; car.u = 55; run(5); assert.ok(Math.abs(st.top - 198) < 1e-9);
  car.arm = { ph: 1 }; car.u = 70; run(30); car.arm.ph = 2; run(60); assert.ok(Math.abs(st.top - 198) < 1e-9, '로봇 팔에 끌려간 빠르기'); car.arm = null; car.u = 56; run(120); assert.ok(Math.abs(st.top - 201.6) < 1e-9);
  st.bother('r'); st.bother('r'); st.bother('s'); st.bother(null); assert.deepEqual(st.pack().pest, { r: 2, s: 1 }); st.finish(); st.bother('r'); assert.equal(st.pest.r, 2, '들어온 뒤엔 안 셈');
  const mk = (id, order, stats) => ({ id, name: id, num: 1, color: '#fff', order, finished: true, best: null, stats: { top: 0, drift: { pts: 0, sec: 0, deg: 0 }, jump: 0, cut: 0, clean: 0, taken: 0, recv: {}, deaths: [], react: null, jumped: false, ...stats } });
  const res = scoreRace([mk('r', 1, {}), mk('s', 2, {}), mk('v', 3, { pest: { r: 2, s: 1 }, recv: { s: 10 } })], 5000), R = Object.fromEntries(res.rows.map((r) => [r.id, r]));
  assert.equal(R.r.pts.dealt, 2 * SCORE.pest); assert.equal(R.r.val.dealt, '2번 방해'); assert.equal(R.s.pts.dealt, 30 + SCORE.pest); assert.equal(R.s.val.dealt, '10%, 1번 방해'); assert.equal(R.v.val.dealt, '0%');
  console.log('방해 ok');
}
