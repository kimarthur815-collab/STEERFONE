// (v0.249 사용자 "도트맵 픽셀 좀 잘 흩어지게") 네모 세상에서 부서진 네모: 넓게 벌어지고, 누워서 몇 초 남고, 차에 채이고, 다 사라짐 — node tests/bits.test.mjs
import './_seed.mjs';
import { register } from 'node:module';
import assert from 'node:assert/strict';
register(`data:text/javascript,${encodeURIComponent(`const T = new URL('../vendor/three.module.min.js', ${JSON.stringify(import.meta.url)}).href; export async function resolve(s, c, n) { return s === 'three' ? { url: T, shortCircuit: true } : n(s, c); }`)}`);
const { BlockBits } = await import('../js/env/blockbits.js'), { MODELS } = await import('../js/block/models.js');
const dt = 1 / 60, sd = (A) => { const m = A.reduce((a, b) => a + b, 0) / A.length; return Math.sqrt(A.reduce((a, b) => a + (b - m) ** 2, 0) / A.length); };
const M = MODELS.vend0(), v = M.v || M.vox || M, V = 27; assert.ok(v.v && v.nx, '모양');
const B = new BlockBits(() => 0, 1.6); B.burst(v, 0.125, [v.nx / 2, 0, v.nz / 2], [0, 0, 0], 0, [V, 2, 0], 44, 1); const n = B.L.length; assert.equal(n, Math.round(44 * 1.6));
for (let t = 0; t < 1.5; t += dt) { B.update(dt); for (const e of B.L) assert.ok([e.x, e.y, e.z, e.vx, e.vy, e.vz, e.q.x, e.q.w].every(Number.isFinite) && e.y >= e.s * 0.5 - 1e-6, '땅속으로 안 들어감'); }
const X = B.L.map((e) => e.x), Z = B.L.map((e) => e.z); assert.ok(B.L.length > n * 0.95 && sd(Z) > 3 && sd(X) > 5 && Math.min(...X) < 6 && Math.max(...X) > 18, `넓게 흩어짐 (옆 ±${sd(Z).toFixed(1)}m, 앞뒤 ±${sd(X).toFixed(1)}m)`);
for (let t = 0; t < 0.7; t += dt) B.update(dt);
const low = B.L.filter((e) => Math.abs(e.y - e.s * 0.5) < 1e-6 && Math.hypot(e.vx, e.vz) < 1), flat = low.filter((e) => { const q = e.q, r = [2 * (q.x * q.y + q.w * q.z), 1 - 2 * (q.x * q.x + q.z * q.z), 2 * (q.y * q.z - q.w * q.x)]; return Math.max(...r.map(Math.abs)) > 0.99; }); assert.ok(low.length > n * 0.4 && flat.length > low.length * 0.95, `멈춘 네모는 한 면으로 누움 (${flat.length}/${low.length})`);
// 차가 지나가면 채임 (화면 z = −y)
const e = low.find((q) => q.life - q.t > 0.5), car = { x: e.x - 1, y: -e.z, z: 0, heading: 0, u: 30, v: 0, p: { halfLength: 2.2, halfWidth: 1 } }, x0 = e.x; B.update(dt, [car]); assert.ok(e.vx > 8 && e.vy > 1, `채임 ${e.vx.toFixed(1)}`); for (let k = 0; k < 20; k++) B.update(dt, [{ ...car, x: 1e5 }]); assert.ok(e.x > x0 + 2);
for (let t = 0; t < 6; t += dt) B.update(dt, []); assert.ok(B.L.length === 0 && !B.mesh.visible, '다 사라짐');
console.log(`bits ok (${n}개, 옆 ±${sd(Z).toFixed(1)}m)`);
