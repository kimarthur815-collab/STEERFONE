// 차 손상 (v0.034): 정면 시속 150km 큰 사고 3번이면 리타이어, 부위별로 부품이 덜렁·떨어짐, R로 조금 수리,
// 부서질수록 느려짐, 윙·스플리터가 떨어지면 다운포스가 줄어듦, 리타이어하면 길가로 붙어 섬, 순위는 맨 뒤
import assert from 'node:assert/strict';
import { Damage, DMG, zoneOf, ZONES, RULES, OFF, LOOSE, OK, FX } from '../js/damage.js';
import { PART } from '../js/carmodel/partlist.js';
import { Car, collideCars } from '../js/car.js';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { Race } from '../js/race.js';
import { parkInput } from '../js/ai.js';

const kmh = (k) => k / 3.6;
const Z = (n) => ZONES.indexOf(n);
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

// 부위: 앞 가운데·앞 모서리·옆·뒤
assert.equal(zoneOf(2.25, 0, 1, 0), Z('F'));
assert.equal(zoneOf(2.25, 0.9, 1, 0), Z('FL'));
assert.equal(zoneOf(2.25, -0.9, 0.9, -0.3), Z('FR'));
assert.equal(zoneOf(0.2, 0.95, 0, 1), Z('SL'));
assert.equal(zoneOf(1.8, -0.95, 0.2, -0.98), Z('FR'));
assert.equal(zoneOf(-2.25, 0.1, -1, 0), Z('B'));
assert.equal(zoneOf(-1.9, -0.95, 0, -1), Z('BR'));

// 정면 시속 150km: 3번째에 리타이어 (2번까지는 버팀)
{
  const d = new Damage();
  const a1 = d.hit(kmh(150), 2.25, 0, 1, 0, rnd);
  assert.ok(Math.abs(a1 - 100 / 3) < 0.1, `한 번 ${a1}`);
  d.hit(kmh(150), 2.25, 0, 1, 0, rnd);
  assert.ok(!d.dead && d.hp > 0, `두 번 ${d.hp}`);
  d.hit(kmh(150), 2.25, 0, 1, 0, rnd);
  assert.ok(d.dead && d.hp === 0, '세 번째에 완전히 부서짐');
  assert.equal(d.hit(kmh(150), 2.25, 0, 1, 0, rnd), 0, '리타이어 뒤엔 그대로');
  // 리타이어시킨 큰 사고: 앞바퀴 하나가 빠짐
  assert.ok(d.parts[PART.wheel_fl] === OFF || d.parts[PART.wheel_fr] === OFF);
}
// 시속 100km 정면: 약 14% · 스플리터 떨어짐 · 범퍼·보닛 덜렁 · 전조등 떨어짐 · 찌그러짐 · 유리 금
{
  const d = new Damage();
  const a = d.hit(kmh(100), 2.25, 0, 1, 0, rnd);
  assert.ok(a > 12 && a < 16, `${a}`);
  assert.equal(d.parts[PART.splitter], OFF);
  assert.equal(d.parts[PART.bumperF], LOOSE);
  assert.equal(d.parts[PART.hood], LOOSE);
  assert.equal(d.parts[PART.head_l], OFF);
  assert.equal(d.parts[PART.wing], OK, '뒤는 멀쩡');
  assert.equal(d.dents.length, 1);
  assert.ok(d.dents[0].z < -2 && d.dents[0].dz > 0.9, '앞에서 뒤로(+z) 들어감');
  assert.equal(d.cracks.length, 1);
}
// 살짝 (시속 10km): 안 닳음. 시속 60km: 조금 (부품은 그대로)
{
  const d = new Damage();
  assert.equal(d.hit(kmh(10), 2.25, 0, 1, 0, rnd), 0);
  const a = d.hit(kmh(60), 2.25, 0, 1, 0, rnd);
  assert.ok(a > 2 && a < 6, `${a}`);
  assert.ok(RULES.every((r) => d.parts[r.id] === OK));
}
// 옆을 긁으면 조금씩 닳고, 오래 긁으면 미러가 떨어짐
{
  const d = new Damage();
  for (let i = 0; i < 240; i++) d.scrape(1 / 240, kmh(100), 0.3, 0.95, 0, 1);
  assert.ok(Math.abs(100 - d.hp - DMG.scrape) < 0.01, `1초 긁기 ${100 - d.hp}`);
  for (let i = 0; i < 240 * 14; i++) d.scrape(1 / 240, kmh(100), 0.3, 0.95, 0, 1);
  assert.equal(d.parts[PART.mirror_l], OFF);
  assert.equal(d.parts[PART.mirror_r], OK);
}
// 문이 떨어지면 문 유리도
{
  const d = new Damage();
  d.hit(kmh(150), 0, 0.95, 0, 1, rnd);
  assert.equal(d.parts[PART.door_l], OFF);
  assert.equal(d.parts[PART.win_l], OFF);
  assert.equal(d.parts[PART.door_r], OK);
}
// R 수리: 15%, 10초에 한 번. 덜렁거리던 건 다시 고정 (떨어진 건 그대로)
{
  const d = new Damage();
  d.hit(kmh(100), 2.25, 0, 1, 0, rnd); d.hit(kmh(70), -2.25, 0, -1, 0, rnd);
  const hp = d.hp, dent = d.dents[0].d;
  assert.ok(hp < 85);
  assert.equal(d.repair(100), 15);
  assert.ok(Math.abs(d.hp - Math.min(100, hp + 15)) < 1e-9);
  assert.ok(d.repair(105) < 0, '10초 안엔 못 고침');
  assert.equal(d.parts[PART.splitter], OFF, '떨어진 건 그대로');
  assert.equal(d.parts[PART.hood], OK, '덜렁거리던 보닛은 고정');
  assert.ok(d.dents[0].d < dent, '찌그러짐이 펴짐');
  assert.ok(d.repair(111) > 0);
  const dd = new Damage(); dd.hit(kmh(150), 2.25, 0, 1, 0, rnd); dd.hit(kmh(150), 2.25, 0, 1, 0, rnd); dd.hit(kmh(150), 2.25, 0, 1, 0, rnd);
  assert.equal(dd.repair(1000), 0, '리타이어하면 못 고침');
}
// 온라인: 보낸 것(net)을 그대로 받으면 같은 모습
{
  const d = new Damage(), e = new Damage();
  d.hit(kmh(120), 2.25, -0.6, 1, 0, rnd); d.hit(kmh(90), 0, -0.95, 0, -1, rnd);
  for (const ev of d.net) e.apply(ev);
  assert.deepEqual([...e.parts], [...d.parts]);
  assert.equal(e.dents.length, d.dents.length);
  assert.ok(Math.abs(e.dents[0].d - d.dents[0].d) < 0.001);
  assert.equal(e.cracks.length, d.cracks.length);
}

// 차 물리: 많이 부서지면 덜 나가고(가속·최고 속도), 윙이 떨어지면 다운포스가 줄어듦
{
  const run = (hp) => {
    const c = new Car(); c.dmg.hp = hp;
    let t200 = null;
    for (let i = 0; i < 240 * 60; i++) { c.step(1 / 240, { steer: 0, gas: 1, brake: 0 }); if (t200 === null && c.kmh >= 200) t200 = i / 240; }
    return { t200, top: c.kmh };
  };
  const a = run(100), b = run(34);
  assert.ok(b.t200 > a.t200 * 1.3, `0→200 ${a.t200.toFixed(2)} → ${b.t200.toFixed(2)}`);
  assert.ok(b.top < a.top - 25, `최고 속도 ${a.top.toFixed(0)} → ${b.top.toFixed(0)}`);
  const c = new Car();
  assert.equal(c.aero(), 1);
  c.dmg.parts[PART.wing] = OFF;
  assert.ok(c.aero() < 0.7, `${c.aero()}`);
  c.dmg.parts[PART.splitter] = OFF;
  assert.ok(c.aero() < 0.5);
}
// 리타이어: 엔진이 꺼져 가속이 안 먹음
{
  const c = new Car(); c.u = 30; c.dmg.hit(kmh(150), 2.25, 0, 1, 0, rnd); c.dmg.hit(kmh(150), 2.25, 0, 1, 0, rnd); c.dmg.hit(kmh(150), 2.25, 0, 1, 0, rnd);
  for (let i = 0; i < 240; i++) c.step(1 / 240, { steer: 0, gas: 1, brake: 0 });
  assert.ok(c.u < 30, `${c.u}`);
}

// 가드레일: 시속 125 정면 (찌그러지기만) → 닳음, 시속 170 (뚫고 떨어짐) → 박은 것 (v0.040: 떨어진다고 따로 닳지 않음, 땅에 부딪히며 구른 만큼만)
const tr = new Track();
tr.rails = new Rails(tr);
tr.groundAt = () => -5;
const crash = (k, deg, i = 300) => {
  tr.rails.reset();
  const c = new Car();
  c.reset(tr.x[i], tr.y[i], Math.atan2(tr.ty[i], tr.tx[i]) + (deg * Math.PI) / 180, tr.z[i]);
  c.hint = i; c.u = k / 3.6; c.gear = 5;
  for (let s = 0; s < 240 * 2; s++) c.step(1 / 240, { steer: 0, gas: 0, brake: 0 }, tr);
  return c;
};
{
  FX.sparks.length = 0;
  const c = crash(125, 90);
  assert.ok(c.dmg.hp < 85 && c.dmg.hp > 70, `125 정면 ${c.dmg.hp.toFixed(1)}`);
  assert.ok(FX.sparks.length > 0, '불꽃');
  // (v0.037) 불꽃 값이 제자리: 차 가까이, 세기 0~1, 튀는 쪽은 단위 벡터 (예전엔 값이 한 칸씩 밀려 안 보였음)
  for (const f of FX.sparks) {
    assert.ok(Math.hypot(f.x - tr.x[300], f.y - tr.y[300]) < 15 && Math.abs(f.z - tr.z[300]) < 2, `불꽃 자리 ${f.x},${f.y},${f.z}`);
    assert.ok(Math.hypot(f.vx, f.vy) < 60, `불꽃 빠르기 ${f.vx},${f.vy}`);
    assert.ok(f.k > 0 && f.k <= 1 && Math.abs(Math.hypot(f.sx, f.sy) - 1) < 1e-6, `불꽃 세기·방향 ${f.k} ${f.sx},${f.sy}`);
  }
  const d = crash(170, 90);
  assert.ok(d.dmg.hp < 85 && d.dmg.hp > 55, `170 뚫고 떨어짐 ${d.dmg.hp.toFixed(1)}`);
  const g = crash(200, 6); // 스침: 조금만
  assert.ok(g.dmg.hp > 95, `스침 ${g.dmg.hp.toFixed(1)}`);
}
// 차끼리: 둘 다 닳음 (온라인 남의 차는 안 셈)
{
  const a = new Car(), b = new Car();
  a.reset(0, 0, 0); b.reset(4.4, 0, Math.PI); a.u = kmh(80); b.u = kmh(80);
  collideCars(a, b);
  assert.ok(a.dmg.hp < 100 && b.dmg.hp < 100 && Math.abs(a.dmg.hp - b.dmg.hp) < 1e-6, `${a.dmg.hp} ${b.dmg.hp}`);
  const c = new Car(), e = new Car();
  c.reset(0, 0, 0); e.reset(4.4, 0, Math.PI); c.u = kmh(80); e.u = kmh(80); e.remote = true;
  collideCars(c, e);
  assert.ok(c.dmg.hp < 100 && e.dmg.hp === 100);
}
// (v0.110) 완전히 부서져도 레이스는 이어짐: 순위는 그대로 간 거리 순, 다 들어와야 끝. 새 차로 나오면 내구도 100%·모습 처음으로, 온라인·리플레이에도 '0'
{
  const cars = [new Car(), new Car(), new Car()];
  const race = new Race(tr, cars, 3);
  race.racers.forEach((r, k) => { r.cross = 1; r.car.trackS = 100 + k * 50; });
  cars[2].dmg.dead = true;
  race.update(1 / 240);
  const st = race.standings().map((r) => r.k);
  assert.deepEqual(st, [2, 1, 0]);
  assert.ok(!race.allDone());
  const d = new Damage(), far = new Damage(), ev = []; d.onEv = (e) => ev.push(e);
  for (let i = 0; i < 4; i++) d.hit(150 / 3.6, 2.2, 0, 1, 0, () => 0.5);
  assert.ok(d.dead); for (const e of d.net.splice(0)) far.apply(e);
  assert.ok(far.dead && far.parts.some((x) => x));
  d.revive(); assert.ok(!d.dead && d.hp === 100 && !d.parts.some((x) => x) && ev.at(-1)[0] === '0');
  d.hit(80 / 3.6, 2.2, 0, 1, 0, () => 0.5); for (const e of d.net.splice(0)) far.apply(e); far.setHp(d.hp);
  assert.ok(!far.dead && far.hp === d.hp && [...far.parts].join() === [...d.parts].join(), '온라인 남의 차도 새 차');
  // 막 나온 차(safeT)는 안 부딪히고 안 다침, 겹쳐 있으면 떨어질 때까지
  const a = new Car(), b = new Car(); a.reset(0, 0, 0); b.reset(3, 0, Math.PI); a.u = b.u = kmh(80); a.safeT = 0.01;
  assert.equal(collideCars(a, b), 0); assert.ok(a.safeT >= 0.1 && a.dmg.hp === 100 && b.dmg.hp === 100);
}
// 부서지면 길가로 붙어 섬 (다른 차가 지나갈 자리)
{
  const i = 400, c = new Car();
  c.reset(tr.x[i], tr.y[i], Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.u = kmh(120);
  c.dmg.dead = true;
  const inp = {};
  for (let s = 0; s < 240 * 12; s++) c.step(1 / 240, parkInput(c, tr, inp), tr);
  const q = tr.closest(c.x, c.y, c.hint, c.z);
  assert.ok(c.speed < 0.5, `섬 ${c.speed}`);
  assert.ok(Math.abs(q.d) > tr.roadHalf - 2, `길가 ${q.d.toFixed(2)}`);
}
console.log('damage ok');
// (v0.221) 한 번에 많이 닳으면 알림은 가장 낮은 것 하나만 · 로봇에게 밟혀도 바로 알림
{
  const d = new Damage(); d._wear(60, 0); assert.deepEqual(d.notes.filter((n) => n.hp), [{ hp: 50 }]);
  const e = new Damage(); e.stomp(); assert.equal(Math.round(e.hp), 50); assert.deepEqual(e.notes.filter((n) => n.hp), [{ hp: 75 }]);
  console.log('내구도 알림 하나씩 ok');
}
