// v0.240 게임패드 읽기: 놀이 · 트리거 · 화면이 바뀔 때 · 메뉴 되풀이 · 자리 · 이름 — node tests/pad.test.mjs
import assert from 'node:assert/strict';
import { Pads, PAD, PB, padLabels, stick, trigger, isDown, pressed, rumble } from '../js/pad.js';
const mk = (index = 0, id = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)') => ({ index, id, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
const set = (g, k, v = 1) => { g.buttons[PB[k]] = { pressed: v > 0.5, value: v }; };
const near = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

// 스틱·트리거: 가운데가 조금 틀어져도 0, 끝까지 안 가도 끝
assert.equal(stick(0.1), 0); assert.equal(stick(-0.12), 0); near(stick(0.97), 1, 1e-9); near(stick(-0.545), -0.5); assert.equal(stick(NaN), 0); assert.equal(stick(undefined), 0); assert.equal(trigger(0.05), 0); assert.equal(trigger(0.96), 1); near(trigger(0.5), 0.494);

{ // 핸들은 0.2초 안에 따라오고, 놓으면 더 빨리 돌아옴. 십자키는 키보드처럼 서서히
  const P = new Pads(), g = mk(); let t = 0; const step = (n) => { let s; for (let i = 0; i < n; i++) { t += 1000 / 60; [s] = P.read([null, g], t, 1 / 60); } return s; };
  g.axes[0] = 1; assert.ok(step(4).steer < 0.5); near(step(9).steer, 1, 1e-9); g.axes[0] = 0; assert.equal(step(8).steer, 0); g.axes[0] = -0.545; near(step(20).steer, -0.5); g.axes[0] = 0.04; assert.equal(step(20).steer, 0);
  set(g, 'right'); near(step(12).steer, 0.5); set(g, 'right', 0); step(20);
  // 가속: 눌렀다·뗐다가 한 번씩. 트리거를 반쯤에서 흔들어도 두 번 누른 것으로 안 침
  const edges = []; const run = (v, n = 1) => { set(g, 'rt', v); for (let i = 0; i < n; i++) { const s = step(1); if (s.edge) edges.push(s.edge); } }; run(1, 3); run(0.45, 3); run(0.7, 3); run(0.4, 3); run(1, 3); run(0, 3); assert.deepEqual(edges, [1, -1]);
}
{ // 단추: 누른 장에만 pressed · 화면이 바뀌면(settle) 누르고 있던 것은 뗄 때까지 없음 · 트리거는 그대로
  const P = new Pads(), g = mk(); let t = 0, s; const step = () => { t += 16; [s] = P.read([g], t, 0.016); }; step(); set(g, 'a'); set(g, 'rt'); step(); assert.ok(pressed(s, 'a') && isDown(s, 'a')); step(); assert.ok(!pressed(s, 'a') && isDown(s, 'a'));
  P.settle(); assert.ok(!isDown(s, 'a')); step(); assert.ok(!isDown(s, 'a') && !pressed(s, 'a') && s.gas === 1, '계속 누르고 있어도'); set(g, 'a', 0); step(); set(g, 'a'); step(); assert.ok(pressed(s, 'a'), '뗐다 누르면');
  // 메뉴: 바로 한 번, 0.4초 뒤부터 되풀이. 화면이 바뀔 때 기울이고 있던 스틱은 가운데로 왔다가부터
  const N = () => P.nav(s, t); assert.equal(N(), null); g.axes[1] = 0.9; step(); assert.deepEqual(N(), ['down', false]); let n = 0; for (let i = 0; i < 60; i++) { step(); const d = N(); if (d) { assert.deepEqual(d, ['down', true]); n++; } } assert.ok(n >= 4 && n <= 6, `1초쯤에 ${n}번`);
  P.settle(); for (let i = 0; i < 80; i++) { step(); assert.equal(N(), null); } g.axes[1] = 0.45; step(); assert.equal(N(), null, '조금 덜 기울여도 아직 그쪽'); g.axes[1] = 0; step(); assert.equal(N(), null); set(g, 'left'); step(); assert.deepEqual(N(), ['left', false]);
}
{ // 자리: 혼자면 마지막에 쓴 패드, 2인용이면 꽂힌 차례, 1P가 폰이면 첫 패드가 2P. 가운데가 틀어진 채 놓아둔 패드는 '쓴 것'이 아님
  const P = new Pads(), a = mk(0), b = mk(2, 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'); a.axes[0] = 0.2; P.read([a, null, b], 100, 0.016); assert.equal(P.list.length, 2); set(b, 'a'); P.read([a, null, b], 200, 0.016); set(b, 'a', 0); P.read([a, null, b], 300, 0.016);
  assert.equal(P.seats(false, false)[0].index, 2); assert.equal(P.seats(false, false)[1], null); assert.deepEqual(P.seats(true, false).map((s) => s && s.index), [0, 2]); assert.deepEqual(P.seats(true, true).map((s) => s && s.index), [null, 0]); set(a, 'x'); P.read([a, null, b], 400, 0.016); assert.equal(P.seats(false)[0].index, 0);
  P.read([null, null, b], 500, 0.016); assert.deepEqual(P.seats(true, false).map((s) => s && s.index), [2, null]); P.read([], 600, 0.016); assert.deepEqual(P.seats(true, false), [null, null]); assert.equal(P.P.size, 0);
  assert.equal(P.read([{ index: 0, id: '마우스', connected: true, axes: [], buttons: [] }, { index: 1, id: 'x', connected: false, axes: [0, 0], buttons: Array(17).fill({ value: 1 }) }], 700, 0.016).length, 0, '패드가 아닌 것');
}
// 이름: 엑스박스 · 플레이스테이션 · 스위치
assert.equal(padLabels('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)').rt, 'RT'); assert.equal(padLabels('054c-0ce6-Wireless Controller').a, '✕'); assert.equal(padLabels('Wireless Controller Extended Gamepad').rt, 'R2'); assert.equal(padLabels('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)').a, 'B'); assert.equal(padLabels(undefined).kind, 'xbox');
{ // 떨림: 약한 떨림이 센 떨림을 안 끊음, 떨림이 없는 패드도 괜찮음
  const got = [], s = { rumT: 0, gp: { vibrationActuator: { playEffect: (k, o) => { got.push(o); return Promise.reject(new Error('x')); } } } }; rumble(s, [120, 60, 260], 1000); rumble(s, 12, 1100); rumble(s, 12, 1600); rumble(s, 200, 1610); rumble({ gp: {} }, 50, 0); rumble(null, 50, 0);
  assert.equal(got.length, 3); assert.ok(got[0].strongMagnitude > 0.9 && got[0].duration === 440); assert.ok(got[1].strongMagnitude === 0 && got[1].duration === 45); assert.ok(PAD.press > PAD.lift);
}
console.log('pad ok');
