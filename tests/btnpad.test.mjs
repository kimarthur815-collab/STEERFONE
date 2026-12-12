// (v0.066) 버튼 운전: ◀ ▶ 누르는 동안 서서히 꺾이고, 떼면 가운데로 · 핸들 폰 신호에 버튼이 실림
import assert from 'node:assert/strict';
import { btnRamp, BTN_STEER } from '../js/btnpad.js';
import { packState, unpackState } from '../js/net.js';

const dt = 1 / 60;
let st = 0, t = 0;
while (st < 1 && t < 2) { st = btnRamp(st, false, true, dt); t += dt; }
assert.ok(Math.abs(t - 1 / BTN_STEER.in) < 0.05, `끝까지 꺾이는 시간 ${t}`);
st = btnRamp(st, false, false, 0.1); assert.ok(Math.abs(st - (1 - BTN_STEER.out * 0.1)) < 1e-9, '떼면 가운데로');
st = 0.6; st = btnRamp(st, true, false, 0.1); assert.ok(Math.abs(st - (0.6 - BTN_STEER.out * 0.1)) < 1e-9, '반대쪽은 돌아오는 빠르기로');
assert.equal(btnRamp(0.5, true, true, 0.05), 0.5 - BTN_STEER.out * 0.05, '둘 다 누르면 가운데로');
const s = unpackState(packState(3, { angle: 0, gas: true, brake: false, zeroed: true, flat: false, btn: true, left: true, right: false, boost: true, side: false }));
assert.ok(s.btn && s.left && !s.right && s.boost && !s.side && s.gas && s.zeroed, `신호 ${JSON.stringify(s)}`);
const o = unpackState(packState(4, { angle: 12.3, gas: false, brake: true, zeroed: true, flat: false }));
assert.ok(!o.btn && !o.left && o.brake && o.angle === 12.3, '예전 폰 신호 그대로');
console.log('btnpad ok');
