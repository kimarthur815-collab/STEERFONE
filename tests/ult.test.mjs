// 필살기 (js/ult): 게이지 채우기(잘 달린 만큼 + 뒤처질수록) · 켜기 · 스포츠카 불길(바퀴 자국 두 줄에 닿은 차만 타고 느려짐)
import assert from 'node:assert/strict';
import { Car } from '../js/car.js';
import { CarStats } from '../js/score.js';
import { ULT, FILL, ultReset, ultAll, ultFill, ultOn, ultHas } from '../js/ult/ult.js';
import { FIRE } from '../js/ult/sport.js';

const DT = 1 / 240, flat = null;
const mk = (id, kind, x, y = 0, u = 40) => { const c = new Car(); c.kind = kind; c.reset(x, y, 0); c.u = u; c.meta = { id }; c.stats = new CarStats(); ultReset(c); return c; };
const ctx = (o = {}) => ({ on: true, now: 0, t: 10, ev: [], rank: () => 0, prog: null, ok: () => true, ai: () => false, ...o });
const roll = (cars, X, sec, f = null) => { for (let i = 0; i < sec / DT; i++) { X.now += DT; X.t += DT; for (const c of cars) { c.x += c.u * DT; } if (f) f(i); ultAll(cars, flat, DT, X); } };

{ // 저절로 차는 빠르기: 1등 < 꼴찌, 출발 전(on: false)엔 안 참
  const a = mk('a', 'sport', 0), b = mk('b', 'sport', 500), X = ctx({ rank: (c) => (c === a ? 0 : 1) });
  roll([a, b], X, 10);
  assert.ok(Math.abs(a.ult.g - (10 * FILL.time[0]) / ULT.sport.cost) < 0.005, `1등 ${a.ult.g}`);
  assert.ok(Math.abs(b.ult.g - (10 * FILL.time[1]) / ULT.sport.cost) < 0.005, `꼴찌 ${b.ult.g}`);
  const c = mk('c', 'sport', 0); roll([c], ctx({ on: false }), 5); assert.equal(c.ult.g, 0);
}
{ // 추월: 뒤에 있다가 앞으로 나가면 한 번, 같은 차는 20초 안엔 다시 안 침
  const a = mk('a', 'sport', 0, 0, 40), b = mk('b', 'sport', 10, 5, 38), X = ctx({ prog: (c) => c.x });
  roll([a, b], X, 8);
  assert.equal(a.ult.add && a.ult.add.why, '추월'); assert.equal(a.ult.adds, 1);
  a.x = b.x - 5; roll([a, b], X, 0.3); a.x = b.x + 5; roll([a, b], X, 0.3); assert.equal(a.ult.adds, 1, '금방 다시 앞지른 건 안 침');
}
{ // 드리프트 평가 · 부수기
  const a = mk('a', 'sport', 0), b = mk('b', 'classic', 300), X = ctx();
  roll([a, b], X, 0.2); a.stats.rated = { n: 1, rate: 'PERFECT', pts: 1, raw: 1 }; const g = a.ult.g; roll([a, b], X, 0.2);
  assert.ok(a.ult.g - g > (FILL.drift.PERFECT / ULT.sport.cost) * 0.99); assert.equal(a.ult.add.why, '드리프트');
  b.stats.contact('a', X.t); b.dmg.hp -= 20; const g2 = a.ult.g; roll([a, b], X, 0.2); assert.ok(a.ult.g - g2 > ((20 * FILL.dealt) / ULT.sport.cost) * 0.99, '깎은 만큼');
}
{ // 켜기: 다 차야 켜짐, dur초 뒤 꺼짐, 켜져 있는 동안은 안 참 · 부서지면 바로 끝
  const a = mk('a', 'sport', 0), X = ctx();
  a.ult.req = true; roll([a], X, 0.1); assert.ok(!ultOn(a), '덜 찼으면 안 켜짐');
  ultFill(a, 1000); assert.equal(a.ult.g, 1); a.ult.req = true; roll([a], X, 0.02); assert.ok(ultOn(a)); assert.equal(a.ult.g, 0); assert.equal(X.ev.length, 1);
  assert.equal(a._bst, FIRE.force); roll([a], X, 3); assert.equal(a.ult.g, 0); roll([a], X, FIRE.dur - 2.9); assert.ok(!ultOn(a)); assert.equal(a._bst, 1);
  ultFill(a, 1000); a.ult.req = true; roll([a], X, 0.02); a.dmg.blast(); roll([a], X, 0.02); assert.ok(!ultOn(a), '부서지면 끝'); assert.equal(a.ultF, 1);
}
{ // 자리를 뺏거나 뺏긴 동안은 못 씀
  const a = mk('a', 'sport', 0); a.swap = { thief: true }; assert.ok(!ultHas(a)); ultFill(a, 1000); assert.equal(a.ult.g, 0);
}
// 불길: 앞차가 낸 자국을 따라 달리는 차
const burn = (kind, y, o = {}) => {
  const a = mk('a', 'sport', 0), b = mk('b', kind, -20, y), X = ctx({ rank: () => 0 }); ultFill(a, 1000); a.ult.req = true; if (o.prep) o.prep(a, b);
  let hot = 0; roll([a, b], X, 3, () => { if (b.burnT > 0) hot += DT; if (o.each) o.each(a, b); }); return { hp: b.dmg.hp, hot, own: a.burnT, a, b };
};
{
  const r = burn('classic', 0); assert.ok(r.hot > 2, `탄 시간 ${r.hot}`); assert.ok(r.hp < 100 - (FIRE.hp * 1.8) / 1.3 && r.hp > 60, `내구도 ${r.hp}`); assert.equal(r.own, 0, '제 불엔 안 탐'); assert.equal(r.b.stats.by, 'a', '누가 태웠는지');
  assert.equal(burn('classic', 2.6).hp, 100, '옆으로 비켜 가면 안 탐'); assert.ok(burn('classic', 1.6).hp < 100, '한쪽 바퀴 자국만 밟아도 탐');
  assert.equal(burn('bike', 0).hp, 100, '오토바이는 두 줄 사이로 지나감'); assert.ok(burn('bike', 0.8).hp < 100, '줄 위로 가면 탐');
  assert.equal(burn('horse', 0, { each: (a, b) => { b.z = 1.8; } }).hp, 100, '위로 뛰면 안 닿음');
  assert.equal(burn('classic', 0, { each: (a, b) => { b.dmg.god = true; } }).hp, 100, '무적이면 안 탐');
  const s = burn('sport', 0, { prep: (a, b) => { ultFill(b, 1000); b.ult.req = true; } }); assert.equal(s.hp, 100, '불길을 쓰는 스포츠카끼리는 안 탐');
}
{ // 다 탄 자국은 안 뜨거움
  const a = mk('a', 'sport', 0), b = mk('b', 'classic', -4000), X = ctx(); ultFill(a, 1000); a.ult.req = true; roll([a, b], X, 1); a.u = 0; a.x = 9000; a.ult.t = 0; roll([a, b], X, FIRE.life + 0.1); b.x = 20; b.u = 0; roll([a, b], X, 0.3); assert.equal(b.dmg.hp, 100);
}
{ // 타는 동안 느려짐: 같은 힘으로 달려도 안 타는 차보다 뒤처짐 (평지 시험 코스)
  const { Track } = await import('../js/track.js'); const T = new Track(), run = (hot) => { const c = new Car(); c.kind = 'sport'; c.abs = false; const g = 200; c.reset(T.x[g], T.y[g], Math.atan2(T.ty[g], T.tx[g]), T.z[g]); c.hint = g; c.u = 50; for (let i = 0; i < 240; i++) { if (hot) c.burnK = 1; c.step(DT, { steer: 0, gas: 1, brake: 0 }, T); } return c.u; };
  const cold = run(false), hot = run(true); assert.ok(cold - hot > 3 && hot > FIRE.floor, `${cold.toFixed(1)} → ${hot.toFixed(1)}`);
}
console.log('ult ok');
