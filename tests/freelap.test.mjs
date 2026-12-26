// (v0.182) 자유 주행: 결승선을 지나 한 바퀴가 되면 출발선에 멈춘 채로 다시 놓이는지 — node tests/freelap.test.mjs
//   js/main.js의 바퀴 재기 부분(lapClock ~ lapTick)을 그대로 떼어 와 브라우저 없이 돌림
import './_seed.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Car } from '../js/car.js';
import { Track } from '../js/track.js';
import { LAP, coverBins } from '../js/race.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { strayStep, cutAhead, cutOver } from '../js/stray.js';

const src = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const a = src.indexOf('const lapClock = {'), b = src.indexOf('function lapTick(dt)');
const e = src.indexOf('\n}\n', b);
assert.ok(a > 0 && b > a && e > b, 'main.js에서 바퀴 재기 부분을 찾음');
const code = src.slice(a, e + 3);

const dt = 1 / 240, t = new Track(), line = racingLine(t), plan = speedPlan(t, line);
const player = new Car();
const env = { player, track: t, LAP, screen: 'free', TUT: { on: false }, race: null, laps: [], fades: 0, tips: [], strayStep, cutAhead, cutOver, coverBins };
const make = new Function('env', `
  let { player, track, LAP, screen, TUT, race, strayStep, cutAhead, cutOver, coverBins } = env, fadeV = 0, MAP = { id: 'test' };
  const sfx = { play() {} }, MIX = {}, world = { setGhost() {} }, showTip = (t) => env.tips.push(t), fmt2 = (x) => x, ko = (s) => s, paused = false;
  class LapTape { constructor() { this.n = 0; } reset() { this.n = 0; } add() { this.n++; } }
  const loadBest = () => null, saveBest = () => {}, isSplit = () => false, ultStop = () => { env.ults = (env.ults || 0) + 1; }; // (v0.235 쓰던 필살기도 바퀴와 함께 끝)
  function placeAtStart() { const s = track.start(); player.reset(s.x, s.y, s.heading, s.z); player.hint = 0; }
  ${code}
  const ghostLap0 = ghostLap; ghostLap = (t, was) => { if (t) env.laps.push(t); ghostLap0(t, was); };
  return { lapReset, lapTick, lapClock, fade: () => fadeV, setScreen: (s) => { screen = s; } };
`);
const L = make(env);

// 자유 주행 시작과 같게: 출발선 위에 세우고 시계는 바로
{ const s = t.start(); player.reset(s.x, s.y, s.heading, s.z); player.hint = 0; } // (main.js처럼 스텝 없이 바로)
L.lapReset(true);
const drv = new Driver(player, t, line, plan, { level: 'normal' });
let restarts = 0, prevTp = player.teleported || 0, atRestart = [];
for (let i = 0; i < 400 / dt && env.laps.length < 2; i++) {
  player.step(dt, drv.control(0, [player]), t);
  const n = env.laps.length;
  L.lapTick(dt);
  if (env.laps.length > n) { // 방금 한 바퀴: 출발선에 멈춰 있어야 함
    restarts++;
    atRestart.push({ kmh: player.kmh, s: player.trackS, d: Math.hypot(player.x - t.x[0], player.y - t.y[0]), fade: L.fade(), t: L.lapClock.t, tp: (player.teleported || 0) - prevTp });
    prevTp = player.teleported || 0;
  }
}
assert.equal(env.laps.length, 2, '두 바퀴를 셈'); assert.ok(env.ults >= 2, '바퀴마다 쓰던 필살기를 끝냄');
for (const r of atRestart) {
  assert.ok(Math.abs(r.kmh) < 0.01, `출발선에서 멈춤 (${r.kmh})`);
  assert.ok(r.d < 0.01, '출발선 자리');
  assert.ok(r.fade === 1 && r.t === 0 && r.tp === 1, '화면이 잠깐 어두워지고 시계는 0부터, 복귀처럼 옮긴 것으로 침');
}
const [l1, l2] = env.laps;
assert.ok(Math.abs(l2 - l1) < 1.5, `두 바퀴 모두 선 채로 출발해 시간이 비슷함 (${l1.toFixed(2)} / ${l2.toFixed(2)})`);

// 뒤로 물러났다가 달려 들어와 선을 넘어도 출발선에 다시 놓음 (달리던 속도로 시작 못 하게)
{ const s = t.start(); player.reset(s.x, s.y, s.heading, s.z); player.hint = 0; }
L.lapReset(true);
const tp0 = player.teleported || 0; let back = 0, put = -1;
for (let i = 0; i < 12 / dt; i++) {
  player.step(dt, i < 4 / dt ? { steer: 0, gas: 0, brake: 1 } : { steer: 0, gas: 1, brake: 0 }, t);
  back = Math.max(back, player.trackS > t.length / 2 ? t.length - player.trackS : 0);
  L.lapTick(dt);
  if (put < 0 && (player.teleported || 0) > tp0) put = player.kmh;
}
assert.ok(back > 3, `뒤로 물러남 (${back.toFixed(1)}m)`);
assert.ok(put === 0, '다시 넘는 순간 출발선에 멈춤');

// (v0.238) 길 밖으로 크게 질러간 바퀴는 기록에 안 들어감 (자유 주행은 나간 자리로 안 옮김) · 그다음 바퀴는 다시 들어감
{ const s = t.start(); player.reset(s.x, s.y, s.heading, s.z); player.hint = 0; }
L.lapReset(true); env.laps.length = 0; env.tips.length = 0;
let cut = null;
for (let i = 0; i < 400 / dt && env.laps.length < 1; i++) {
  if (!cut && player.trackS > 300 && player.trackS < 400) { // 굽이 안쪽으로 곧게: 두 자리 사이가 길로 가는 것보다 100m 넘게 짧은 곳
    const j = t.closest(player.x, player.y, player.hint, player.z).i; let best = null;
    for (let k = 40; k < t.count * 0.45; k++) { const m = (j + k) % t.count, d = Math.hypot(t.x[m] - player.x, t.y[m] - player.y), save = k * t.seg - d; if (save > 100 && (!best || save > best.save)) best = { m, d, save }; }
    cut = best; const x0 = player.x, y0 = player.y, n = Math.ceil(best.d / 0.4);
    for (let q = 1; q <= n; q++) { player.x = x0 + ((t.x[best.m] - x0) * q) / n; player.y = y0 + ((t.y[best.m] - y0) * q) / n; const c = t.closest(player.x, player.y, q > n - 40 ? best.m : player.hint, player.z); player.hint = c.i; player.trackS = c.s; player.trackD = c.d; player.z = t.z ? t.z[c.i] : 0; L.lapTick(dt); }
    player.heading = Math.atan2(t.ty[best.m], t.tx[best.m]);
  }
  player.step(dt, drv.control(0, [player]), t); L.lapTick(dt);
  if (cut && env.tips.includes('크게 질러간 바퀴는 기록에 안 들어가요')) break;
}
assert.ok(cut && cut.save > 100, '질러갈 곳을 찾음'); assert.equal(env.laps.length, 0, `질러간 바퀴는 안 셈 (${Math.round(cut.save)}m 건너뜀)`); assert.ok(env.tips.includes('크게 질러간 바퀴는 기록에 안 들어가요'), '까닭을 알려 줌');
for (let i = 0; i < 400 / dt && env.laps.length < 1; i++) { player.step(dt, drv.control(0, [player]), t); L.lapTick(dt); }
assert.equal(env.laps.length, 1, '그다음 바퀴는 셈');

// 레이스 화면에서는 그대로 이어 달림 (옮기지 않음)
L.setScreen('race');
{ const s = t.start(); player.reset(s.x, s.y, s.heading, s.z); player.hint = 0; player.step(dt, { steer: 0, gas: 0, brake: 0 }, t); }
L.lapReset(true); env.laps.length = 0;
for (let i = 0; i < 200 / dt && env.laps.length < 1; i++) { player.step(dt, drv.control(0, [player]), t); L.lapTick(dt); }
assert.equal(env.laps.length, 1);
assert.ok(player.kmh > 30, '레이스는 달리던 그대로');
console.log(`freelap ok: ${l1.toFixed(2)}s / ${l2.toFixed(2)}s`);
