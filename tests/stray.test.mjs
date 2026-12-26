// 질러가기 (v0.238 사용자가 고른 1번 "코스를 절반 가까이 건너뛸 수 있어요"): 크게 질러간 길은 인정 안 하고 뒤로, 모퉁이와 정해 둔 지름길은 그대로
//   (v0.249 사용자 "지름길 판정 좀 너무 빡빡해 … 더 자유롭게") 250m까지 인정 · 되돌려도 나간 자리 + 달린 만큼 · 밖에서는 가드레일이 쉽게 넘어감 · 건너뛴 칸도 바퀴로 셈
import assert from 'node:assert/strict';
import { STRAY, strayOk, strayStep, strayS, cutSpans, strayReset } from '../js/stray.js';
import { MAPS, PLAY_MAPS } from '../js/maps.js';
import { makeTrack } from '../js/maketrack.js';
import { Car } from '../js/car.js';
import { Race, coverBins } from '../js/race.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { buildObstacles } from '../js/obstacles.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';

const dt = 1 / 240, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), T = Object.fromEntries(PLAY_MAPS.map((m) => [m, makeTrack(MAPS[m])]));
// 1) 규칙: 달린 거리 + free m까지 · 뒤로도 같음 · 절반 넘게 건너뛴 것(뒤로 간 것처럼 보임)도 안 됨 · 지름길 구간 안은 다 됨
{
  const t = T.coast, L = t.length;
  assert.ok(strayOk(t, 100, 300, 300 + STRAY.free - 1 + 100) && !strayOk(t, 100, 100, 1000) && !strayOk(t, 1200, 40, 300) && !strayOk(t, 100, 50, 100 + L * 0.55) && strayOk(t, L - 20, 60, 30), '달린 만큼 + 조금');
  for (const m of ['desert', 'city']) { const [[a, b]] = cutSpans(T[m]); assert.ok(b - a > 300 && strayOk(T[m], a - 20, 250, b + 20) && strayOk(T[m], a + 100, 100, b), `${m} 정해 둔 지름길`); assert.ok(!strayOk(T[m], a - 20, 100, b + 500), `${m} 지름길보다 더 멀리는 안 됨`); }
}
// 2) 해안에서 썰매로 난간을 넘어 건너편 길까지: 가는 동안 순위용 자리는 달린 만큼만, R도 길에 들어서도 그 자리로 (예전엔 2초 만에 900m를 건너뜀)
{
  const t = T.coast, G = buildTerrain(t, t.terrainOpts || undefined); t.rails = new Rails(t); t.groundAt = G.heightAt; t.ground = makeGround(t, G); t.obstacles = buildObstacles(t, G, {});
  const line = racingLine(t), plan = speedPlan(t, line), at = (s) => Math.round(s / t.seg) % t.count, j = at(1200);
  const go = (land) => {
    t.rails.reset(); const c = new Car(), i = at(120); c.kind = 'sled'; c.abs = true; c.autoReturn = false; c.meta = { id: 'p0' }; c.reset(t.x[i], t.y[i], Math.atan2(t.ty[i], t.tx[i]), t.z[i]); c.hint = i; c.trackS = t.s[i]; c.u = 40; c.gear = 4; c.boostReset(); c.boost.g = 1;
    const d = new Driver(c, t, line, plan, { seed: 1 }); d.setLevel('normal'); d.go = true; const race = new Race(t, [c], 2), r = race.racers[0]; r.cross = 1; let hold = 0, far = 0, s0 = 0, back = 0;
    for (let n = 0; n < 12 / dt; n++) {
      if (c.trackS < 240 && !far) c.step(dt, d.control(0, [c]), t); else { far = 1; const e = wrap(Math.atan2(t.y[j] - c.y, t.x[j] - c.x) - c.heading); c.step(dt, { steer: Math.max(-1, Math.min(1, -2.2 * e)), gas: 1, brake: 0, boost: !land || n < 0 || Math.abs(c.trackD) < 40 || c.trackS < 600 }, t); }
      race.update(dt); if (c.way && c.way.off && c.way.bad) { hold = Math.max(hold, race.progress(r)); s0 = c.way.s; back = c.way.at; if (!land && Math.abs(c.trackD) < t.wallHalf + 5) { const p = race.progress(r); c.resetToTrack(t); race.update(dt); return { c, r, race, s0, at: back, hold, p }; } }
      if (c.strays) return { c, r, race, s0, at: back, hold, p: race.progress(r) };
    }
    return { c, r, race, s0, at: back, hold, p: null };
  };
  const a = go(false); assert.ok(a.p !== null && a.s0 > 200 && a.s0 < 330 && a.at > a.s0 && a.at < 700 && Math.abs(a.hold - a.at) < 1 && Math.abs(a.c.trackS - a.at) < 3 && Math.abs(a.race.progress(a.r) - a.at) < 3, `R은 나간 자리 + 달린 만큼 ${JSON.stringify([a.s0, a.at, a.hold, a.c.trackS])}`);
  const b = go(true); assert.ok(b.c.strays === 1 && Math.abs(b.c.trackS - b.at) < 3 && b.at < 800 && b.c.kmh < 5 && b.r.cross === 1, `길에 들어서면 뒤로 ${JSON.stringify([b.c.strays, b.s0, b.at, b.c.trackS])}`);
  // 레이스가 아니면(자유 주행) 복귀는 예전처럼 가까운 길로
  const c = new Car(); c.reset(t.x[j] + 14 * -t.ty[j], t.y[j] + 14 * t.tx[j], 0, t.z[j]); c.hint = j; c.trackS = t.s[j]; c.resetToTrack(t); assert.ok(Math.abs(c.trackS - t.s[j]) < 6, '자유 주행은 가까운 길로');
}
// 3) 모퉁이를 조금 깎아 도는 것 · 길 옆 풀밭을 나란히 달리는 것은 그대로
{
  const t = T.winter, c = { x: 0, y: 0, z: 0, hint: 0, trackS: 0, trackD: 0, teleported: 0, out: null }, put = (s, d) => { const i = Math.round(s / t.seg) % t.count; c.hint = i; c.x = t.x[i] - t.ty[i] * d; c.y = t.y[i] + t.tx[i] * d; c.z = t.z[i]; c.trackS = t.s[i]; c.trackD = d; };
  for (let s = 100; s < 400; s += 1) { put(s, 0); strayStep(c, t); } let r = 0; for (let s = 400; s < 700; s += 1) { put(s, 14); r = Math.max(r, strayStep(c, t)); } put(700, 0); assert.equal(strayStep(c, t), 1); assert.ok(r === 0 && !c.way.off && strayS(c) === c.trackS, '나란히 달린 뒤 그대로 들어섬');
  put(760, 14); strayStep(c, t); put(1500, 40); strayStep(c, t); assert.ok(c.way.bad && Math.abs(strayS(c) - 700) < 12, '먼 길 옆에서는 순위 자리가 달린 만큼만'); put(1500, 2); assert.equal(strayStep(c, t), 2);
  c.teleported++; put(700, 0); assert.equal(strayStep(c, t), 0); assert.ok(!c.way.off && !c.way.bad, '돌아온 뒤 새로 잼');
}
// 4) (v0.249) 250m쯤 아끼는 질러가기는 그대로 인정 · R로 놓일 때는 달린 만큼 + 60m까지만
{
  const t = T.coast, c = { x: 0, y: 0, z: 0, hint: 0, trackS: 0, trackD: 0, teleported: 0, out: null }, at = (s, d) => { const i = Math.round(s / t.seg) % t.count; return [t.x[i] - t.ty[i] * d, t.y[i] + t.tx[i] * d, i]; };
  const put = (x, y, s, d) => { c.x = x; c.y = y; c.hint = Math.round(s / t.seg) % t.count; c.z = t.z[c.hint]; c.trackS = s; c.trackD = d; return strayStep(c, t); };
  put(...at(640, 0).slice(0, 2), 640, 0); const [ax, ay] = at(640, 14), [bx, by] = at(1100, 14), D = Math.hypot(bx - ax, by - ay), n = Math.ceil(D / 3); let got = 0;
  for (let k = 0; k <= n; k++) { got = put(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, 640 + (460 * k) / n, k === n ? 0 : 30); if (k === n - 1) assert.ok(460 - D > 100 && 460 - D < STRAY.free && c.way.off && !c.way.bad && Math.abs(strayReset(t, c.way, 1097) - (640 + c.way.d + STRAY.reset)) < 0.01, `R은 달린 만큼 + ${STRAY.reset}m`); }
  assert.ok(got === 1 && Math.abs(c.way.from - 640) < 1 && Math.abs(c.way.to - 1100) < 1, `${(460 - D).toFixed(0)}m 아낀 것도 그대로 인정`); assert.equal(strayReset(t, c.way, 1100), null, '길 위에서는 가까운 길');
}
// 5) (v0.249) 건너뛴 칸도 지난 칸으로 (한 바퀴에 세 번 크게 질러가도 바퀴가 세어짐) · 길에서 먼 데로 출발선을 지나도 한 바퀴
{
  const t = T.winter, L = t.length, g = { i: 0 }, c = { x: 0, y: 0, z: 0, hint: 0, trackS: 0, trackD: 0, teleported: 0, out: null, meta: { id: 'p0' }, dmg: { dead: false } }, race = new Race(t, [c], 2), r = race.racers[0];
  const go = (s, d) => { s = ((s % L) + L) % L; const i = Math.round(s / t.seg) % t.count; c.hint = i; c.x = t.x[i] - t.ty[i] * d; c.y = t.y[i] + t.tx[i] * d; c.z = t.z[i]; c.trackS = s; c.trackD = d; race.update(1 / 240); };
  const jump = (a, b) => { for (let k = 1; k < 60; k++) { const u = k / 60, i = Math.round((((a % L) + L) % L) / t.seg) % t.count, j = Math.round((((b % L) + L) % L) / t.seg) % t.count; c.x = t.x[i] + (t.x[j] - t.x[i]) * u; c.y = t.y[i] + (t.y[j] - t.y[i]) * u; const s = (((a + (b - a) * u) % L) + L) % L; c.trackS = s; c.hint = Math.round(s / t.seg) % t.count; c.trackD = 60; c.z = t.z[c.hint]; race.update(1 / 240); } go(b, 0); };
  c.trackS = L - 13; r.lastS = c.trackS; for (let s = L - 13; s < L + 100; s++) go(s, 0); assert.equal(r.cross, 1);
  const big = []; for (let a = 0; a < L - 300; a += 10) { const k = 420, i = Math.round(a / t.seg) % t.count, j = Math.round((a + k) / t.seg) % t.count, sv = k - Math.hypot(t.x[j] - t.x[i], t.y[j] - t.y[i]); if (sv > 60 && sv < STRAY.free - 10) big.push(a); }
  let s = 100, cuts = 0; while (s < L - 460) { const a = big.find((q) => q >= s); if (a === undefined) break; for (; s < a; s++) go(s, 0); if (a + 420 > L - 30) break; jump(a, a + 420); assert.ok(!c.way.off && !c.way.bad, `${a}m에서 인정`); cuts++; s = a + 430; }
  assert.ok(cuts >= 3 && r.cov * 10 > (s - 60), `질러간 칸도 채움 (${cuts}번, ${r.cov}칸)`);
  for (; s < L - 150; s++) go(s, 0); const p0 = race.progress(r); jump(L - 150, L + 90); assert.ok(r.cross === 2 && r.finish === null && r.cov >= 8 && race.progress(r) > p0, `길에서 먼 데로 출발선을 지남 ${JSON.stringify([r.cross, r.cov])}`); for (let q = L + 91; q < L + 130; q++) go(q, 0); assert.equal(r.cross, 2);
  assert.equal(coverBins(new Uint8Array(10), 100, 25, 58), 4);
}
// 6) (v0.249) 밖에서 길로: 어느 탈것이든 천천히 받아도, 붙어 있다가 밀어도 가드레일이 넘어가고 들어옴 (안에서 밖으로는 예전처럼 150km)
{
  const t = T.desert, G = buildTerrain(t, t.terrainOpts || undefined); t.groundAt = G.heightAt; t.ground = makeGround(t, G); t.obstacles = buildObstacles(t, G, {}); const i = Math.round(120 / t.seg);
  for (const kind of ['sport', 'classic', 'horse', 'runner', 'sled', 'rc', 'bike', 'bit']) for (const [v, a] of [[0, 90], [9, 55], [28, 25]]) {
    t.rails = new Rails(t); const c = new Car(), d = t.wallHalf + (v ? 10 : 3.2), x = t.x[i] - t.ty[i] * d, y = t.y[i] + t.tx[i] * d; c.kind = kind; c.autoReturn = false; c.reset(x, y, Math.atan2(t.ty[i], t.tx[i]) - (a * Math.PI) / 180, G.heightAt(x, y)); c.hint = i; c.boostReset(0); c.u = v; c.gear = v > 20 ? 3 : 1; let n = 0; const hp = c.dmg.hp;
    for (; n < 6 / dt; n++) { c.step(dt, { steer: 0, gas: 1, brake: 0 }, t); if (!c.out && Math.abs(c.trackD) < t.wallHalf - 0.5) break; }
    assert.ok(n < 6 / dt && t.rails.used && hp - c.dmg.hp < 4, `${kind} 시속 ${Math.round(v * 3.6)}km ${a}°: 들어옴 (${(n * dt).toFixed(1)}초, 닳음 ${(hp - c.dmg.hp).toFixed(1)})`);
  }
}
console.log('질러가기 ok');
