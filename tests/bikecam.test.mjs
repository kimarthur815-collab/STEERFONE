// (v0.175) 오토바이 화면: 좌우로 번갈아 꺾어도 멀미 나게 돌지 않아야 함 (js/bike/tilt.js)
import assert from 'node:assert/strict';
import { bikeTilt, TILT } from '../js/bike/tilt.js';
const D = 180 / Math.PI;
// 0.55초마다 반대로 끝까지(0.82rad) 누움 — 화면 주사율 hz로
function slalom(hz, camK) { const S = {}; let top = 0, fast = 0, was = 0; for (let i = 0; i < hz * 8; i++) { const a = bikeTilt(S, (Math.floor(i / hz / 0.55) % 2 ? -1 : 1) * 0.82, 1 / hz, camK) * D; top = Math.max(top, Math.abs(a)); fast = Math.max(fast, Math.abs(a - was) * hz); was = a; } return [top, fast]; }
for (const hz of [30, 60, 120]) { const [top, fast] = slalom(hz, 1); assert.ok(top < 14 && fast < 65, `${hz}Hz: ${top.toFixed(1)}°, 1초에 ${fast.toFixed(0)}°`); }
assert.ok(slalom(60, 0.7)[1] < slalom(60, 1)[1] * 0.6, '카메라 느리게면 훨씬 차분하게'); assert.ok(slalom(60, 1.4)[0] > slalom(60, 1)[0] * 1.4, '빠르게면 더 기욺');
{ const S = {}; for (let i = 0; i < 180; i++) bikeTilt(S, 0.6, 1 / 60); assert.ok(Math.abs(S._ln - 0.6 * TILT.tilt) < 0.003, '길게 돌면 그 각에 멎음'); let up = 0; for (let i = 0; i < 180; i++) up = Math.min(up, bikeTilt(S, 0, 1 / 60)); assert.ok(up > -0.004 && Math.abs(S._ln) < 0.003, '바로 설 때 반대로 넘어가지 않음'); }
console.log('bikecam ok');
