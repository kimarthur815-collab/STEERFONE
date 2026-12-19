// 그래픽 등급 테스트 (성능 피드백): node tests/quality.test.mjs
import assert from 'node:assert/strict';
import { gpuCap, phoneGood, lowerTier, tierBelow, autoTier, pickQuality, probeGL, DynRes } from '../js/env/quality.js';

// 그래픽 칩 이름 → 등급 상한
const cases = [
  ['ANGLE (Intel, Intel(R) HD Graphics 4600 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'], // (v0.162 오래된 HD는 낮음)
  ['ANGLE (Intel, Intel(R) HD Graphics 4600 (0x00000412) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
  ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'mid'],
  ['Intel(R) HD Graphics 400', 'low'], // 파이어폭스식 짧은 이름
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

// (v0.161) 좋은 폰인가: 칩 이름 → 자동 '중간'
const IOS = (v) => `Mozilla/5.0 (iPhone; CPU iPhone OS ${v}_1 like Mac OS X) AppleWebKit/605.1.15`;
for (const [name, want, ua] of [
  ['Apple GPU', true, IOS(18)], ['Apple GPU', true, IOS(17)], ['Apple GPU', false, IOS(16)], ['Apple GPU', false, ''],
  ['ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)', true], ['Adreno (TM) 830', true], ['Adreno (TM) 650', true], ['Adreno (TM) 660, or similar', true], ['Adreno (TM) 725', true],
  ['ANGLE (Qualcomm, Adreno (TM) 619, OpenGL ES 3.2)', false], ['Adreno (TM) 610', false], ['Adreno (TM) 710', false], ['Adreno (TM) 810', false], ['Adreno (TM) 540', false],
  ['ANGLE (ARM, Mali-G78 MP14, OpenGL ES 3.2)', true], ['Mali-G77 MC9', true], ['Mali-G715', true], ['Mali-G710', true], ['Immortalis-G720 MC12', true], ['Mali-G615 MC6', true], ['Mali-G925-Immortalis MC12', true],
  ['ANGLE (ARM, Mali-G57 MC2, OpenGL ES 3.2)', false], ['Mali-G68 MC4', false], ['Mali-G72', false], ['Mali-G52 MC2', false], ['Mali-G610 MC4', false], ['Mali-G615 MC2', false], ['Mali-G510', false], ['Mali-T880', false],
  ['ANGLE (Samsung Electronics Co., Ltd., ANGLE (Samsung Xclipse 940) on Vulkan 1.3.279, OpenGL ES 3.2)', true], ['ANGLE (Samsung Electronics Co., Ltd., ANGLE (Samsung Xclipse 530) on Vulkan 1.3.279)', false],
  ['PowerVR Rogue GE8320', false], ['PowerVR D-Series DXT-48-1536 MC1', true], ['', false], [undefined, false], ['WebKit WebGL', false],
]) assert.equal(phoneGood(name, ua || ''), want, `좋은 폰? ${name} ${ua || ''} → ${want}`);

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
// (v0.161) 자동으로 '중간'이 된 폰: 해상도를 3단계 넘게 낮춘 채 10초면 한 번 알림 (다음엔 '낮음'부터) · 잘 돌면 안 알림
{
  let n = 0; const Q = { ...q, slowMs: 21, fastMs: 17.6, capAt: 3, minScale: 0.5 }, d = new DynRes(Q, () => {}); d.onFloor = () => n++;
  run((s) => 9 + 24 * s * s, 60, d); assert.ok(d.scale < 0.8, `해상도 ${d.scale}`); assert.equal(n, d.i >= 3 ? 1 : 0); const slow = d.i;
  n = 0; const e = new DynRes(Q, () => {}); e.onFloor = () => n++; run((s) => 12 + 30 * s * s, 60, e); assert.ok(e.i >= 3 && e.i >= slow); assert.equal(n, 1, '많이 낮춘 채로 10초 → 한 번');
  n = 0; const f = new DynRes(Q, () => {}); f.onFloor = () => n++; run(16.7, 60, f); assert.equal(f.scale, 1); assert.equal(n, 0);
}
console.log('quality ok');
