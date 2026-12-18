// 그래픽 등급 테스트 (성능 피드백): node tests/quality.test.mjs
import assert from 'node:assert/strict';
import { gpuCap, lowerTier, tierBelow, autoTier, pickQuality, probeGL, DynRes } from '../js/env/quality.js';

// 그래픽 칩 이름 → 등급 상한
const cases = [
  ['ANGLE (Intel, Intel(R) HD Graphics 4600 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'mid'],
  ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'mid'],
  ['Intel(R) HD Graphics 400', 'mid'], // 파이어폭스식 짧은 이름
  ['ANGLE (Intel Inc., Intel(R) UHD Graphics 630, OpenGL 4.1)', 'mid'],
  ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', null],
  ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', null],
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)', null],
  ['ANGLE (AMD, AMD Radeon HD 7870 Direct3D11 vs_5_0 ps_5_0, D3D11)', null], // 'HD'라도 인텔이 아니면 그대로
  ['ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', null],
  ['Apple GPU', null],
  ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', null],
  ['Mali-G72', 'mid'],
  ['ANGLE (ARM, Mali-G57 MC2, OpenGL ES 3.2)', 'mid'],
  ['ANGLE (Qualcomm, Adreno (TM) X1-85, D3D11)', null],
  ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'low'],
  ['llvmpipe (LLVM 15.0.7, 256 bits)', 'low'],
  ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
  ['V3D 4.2 / VideoCore VI', 'low'],
  ['WebKit WebGL', null],
  ['', null],
  [undefined, null],
];
for (const [name, want] of cases) assert.equal(gpuCap(name), want, `${name} → ${want}`);

// 등급 비교
assert.equal(lowerTier('high', 'mid'), 'mid');
assert.equal(lowerTier('mid', 'high'), 'mid');
assert.equal(lowerTier('low', 'mid'), 'low');
assert.equal(lowerTier('high', null), 'high');
assert.equal(lowerTier('high', 'nonsense'), 'high');
assert.equal(tierBelow('high'), 'mid');
assert.equal(tierBelow('mid'), 'low');
assert.equal(tierBelow('low'), 'low');

// 브라우저 밖(테스트)에선 그래픽을 살펴보지 않고, 등급은 예전처럼 PC = 높음
assert.equal(probeGL(), null);
assert.equal(autoTier(), 'high');
assert.equal(pickQuality().name, 'high');

// 해상도 자동 조절: 가장 낮은 해상도에서 많이 느린 게 10초 넘게 이어져야 한 번 부름
// (v0.124에 합치며) 해상도 조절이 '내려도 안 빨라지면 되돌림'(v0.105)이 되어서, 느린 기기는 화면 크기에 따라 시간이 줄어드는 모양으로 흉내 냄
function run(ms, secs, dyn) { for (let t = 0; t < secs * 1000;) { const m = typeof ms === 'function' ? ms(dyn.scale) : ms; dyn.frame(m); t += m; } }
const SLOW = (s) => 40 + 20 * s * s; // 제 해상도 60ms(약 17fps), 가장 낮은 해상도에서도 46ms
const q = pickQuality();
{
  let n = 0; const scales = [];
  const d = new DynRes(q, (s) => scales.push(s));
  d.onFloor = () => n++;
  run(SLOW, 60, d); // 많이 느린 기기로 1분
  assert.equal(d.scale, d.steps[d.steps.length - 1], '해상도는 끝까지 내려감');
  assert.equal(n, 1, '한 번만 부름');
  assert.equal(d.onFloor, null);
}
{
  let n = 0;
  const d = new DynRes(q, () => {});
  d.onFloor = () => n++;
  run(1000 / 30, 120, d); // 배터리 절약으로 30fps에 묶인 노트북: 해상도는 내려가도 등급은 그대로
  assert.equal(n, 0, '30fps 묶임은 등급을 안 낮춤');
}
{
  let n = 0;
  const d = new DynRes(q, () => {});
  d.onFloor = () => n++;
  run(16.7, 120, d); // 60fps: 아무 일 없음
  assert.equal(d.scale, 1);
  assert.equal(n, 0);
}
{
  let n = 0;
  const d = new DynRes(q, () => {});
  d.onFloor = () => n++;
  run(SLOW, 18, d); // 처음 18초 느려서 해상도는 끝까지 내려가고
  assert.equal(d.scale, d.steps[d.steps.length - 1]);
  for (let k = 0; k < 8; k++) { run(SLOW, 6, d); run(16.7, 4, d); } // 그 뒤로 6초 느림·4초 괜찮음을 되풀이: 연속 10초가 안 되니 안 부름
  assert.equal(n, 0, '잠깐씩 느린 건 안 셈');
}
{
  let n = 0;
  const d = new DynRes(q, () => {});
  d.onFloor = () => n++;
  d.frozen = true; // ?fixres (시험용 고정)
  run(50, 60, d);
  assert.equal(n, 0);
}
console.log('quality ok');
