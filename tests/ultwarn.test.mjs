// 뒤에서 오는 남의 필살기 알리기 (js/ult/warn.js, v0.251)
import test from 'node:test';
import assert from 'node:assert/strict';
import { UltWarn, WARN } from '../js/ult/warn.js';
import { ultNew } from '../js/ult/ult.js';

const T = { length: 3000 }, car = (s, over = {}) => ({ trackS: s, dmg: { dead: false }, ult: ultNew(), ...over });
const use = (c, k, t = 5) => { c.ult.k = k; c.ult.t = t; c.ult.n++; };

test('뒤차가 쓰면 한 번 알리고, 보일 만큼 보이면 사라짐', () => {
  const W = new UltWarn(), me = car(500), a = car(440); assert.equal(W.tick(me, [me, a], T, 0.016), '');
  use(a, 'horse'); assert.equal(W.tick(me, [me, a], T, 0.016), 'horse'); assert.equal(W.n, 1);
  let t = 0; while (W.tick(me, [me, a], T, 0.05)) t += 0.05; assert.ok(Math.abs(t - WARN.show) < 0.15, `${t}초`);
  for (let i = 0; i < 40; i++) assert.equal(W.tick(me, [me, a], T, 0.05), ''); assert.equal(W.n, 1);
  use(a, 'horse'); assert.equal(W.tick(me, [me, a], T, 0.016), 'horse', '다시 쓰면 다시 알림');
});
test('앞차가 쓴 것 · 뒤만 태우는 불길 · 너무 먼 것은 안 알림', () => {
  const W = new UltWarn(), me = car(500), f = car(540), s = car(480), far = car(200); use(f, 'bit'); use(s, 'sport'); use(far, 'horse');
  assert.equal(W.tick(me, [me, f, s, far], T, 0.016), ''); far.trackS = 380; assert.equal(W.tick(me, [me, f, s, far], T, 0.016), 'horse', '가까워지면 그때');
});
test('말 떼는 주인보다 뒤에서 나와서, 주인 조금 뒤에 있어도 알림', () => { const W = new UltWarn(), me = car(500), a = car(512); use(a, 'horse'); assert.equal(W.tick(me, [me, a], T, 0.016), 'horse'); });
test('출발선을 사이에 두고도 뒤차로 봄', () => { const W = new UltWarn(), me = car(20), a = car(2960); use(a, 'rc'); assert.equal(W.tick(me, [me, a], T, 0.016), 'rc'); });
test('오토바이는 나나 내 곁을 노릴 때만', () => {
  const W = new UltWarn(), me = car(500), b = car(560), a = car(430); use(a, 'bike'); a.bomb = { o: b, t: 0.1 }; assert.equal(W.tick(me, [me, a, b], T, 0.016), '');
  b.trackS = 512; assert.equal(W.tick(me, [me, a, b], T, 0.016), 'bike');
});
test('내 필살기로 안 다치는 동안에는 미뤘다가, 끝났을 때 아직이면 알림', () => {
  const W = new UltWarn(), me = car(500, { raid: {} }), a = car(440); use(a, 'horse'); assert.equal(W.tick(me, [me, a], T, 0.016), ''); me.raid = null; assert.equal(W.tick(me, [me, a], T, 0.016), 'horse');
});
test('둘이 한꺼번에 쓰면 가까운 것부터 하나씩', () => {
  const W = new UltWarn(), me = car(500), a = car(400), b = car(470); use(a, 'rc', 12); use(b, 'runner'); assert.equal(W.tick(me, [me, a, b], T, 0.016), 'runner');
  for (let i = 0; i < 40; i++) W.tick(me, [me, a, b], T, 0.05); assert.equal(W.n, 2); assert.equal(W.kind, 'rc');
});
test('새 판이면 처음부터 셈', () => { const W = new UltWarn(), me = car(500), a = car(440); use(a, 'horse'); W.tick(me, [me, a], T, 0.016); W.t = 0; a.ult = ultNew(); use(a, 'horse'); assert.equal(W.tick(me, [me, a], T, 0.016), 'horse'); });
