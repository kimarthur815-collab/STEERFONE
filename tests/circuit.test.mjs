// 연습 서킷 (v0.044 "F1 느낌에 레이스장 맵" → v0.160 사용자 요청 "서킷은 튜토리얼용으로 다시 만들고"): 모양·둘레(연석·탈출로·자갈·벽)·물리 (AI 한 바퀴, 자갈밭, 벽, 돌아오기, 연석)·튜토리얼 자리
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { Car } from '../js/car.js';
import { circuitDef, circuitLayout, buildCircuitTerrain, makeCircuitGround, edgeKind } from '../js/circuit.js';
import { KIND } from '../js/terrain.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { Race, gridSpot } from '../js/race.js';

const def = circuitDef(), tr = new Track(def);
tr.edge = circuitLayout(tr, def);
const T = buildCircuitTerrain(tr, tr.edge);
tr.groundAt = T.heightAt; tr.ground = makeCircuitGround(tr, T);
const N = tr.count, R = tr.roadHalf, E = tr.edge, dt = 1 / 240;
const idx = (s) => ((Math.round(s / tr.seg) % N) + N) % N;

// 1) 모양: 짧게 (1.3~1.6km) 닫힌 고리, 다리 없음, 넓고 쉽게 (반폭 8m, 가장 급한 코너 반지름 38m 넘게), 기울기 6% 밑, 구간끼리 도로 폭 + 10m 넘게 떨어짐
{
  assert.ok(tr.length > 1300 && tr.length < 1600 && R === 8, `길이 ${tr.length.toFixed(0)}`);
  assert.ok(Math.hypot(def.points[0][0] - def.points[def.points.length - 1][0], def.points[0][1] - def.points[def.points.length - 1][1]) < 12, '닫힘');
  assert.equal(tr.bridge.reduce((a, b) => a + b, 0), 0, '다리 없음');
  let minR = 1e9, maxG = 0, minSep = 1e9;
  for (let i = 0; i < N; i++) {
    const a = (i - 4 + N) % N, b = (i + 4) % N, k = Math.abs(tr.tx[a] * tr.ty[b] - tr.ty[a] * tr.tx[b]) / (8 * tr.seg);
    minR = Math.min(minR, 1 / Math.max(k, 1e-9)); maxG = Math.max(maxG, Math.abs(tr.gz[i]));
  }
  for (let i = 0; i < N; i += 3) for (let j = 0; j < N; j += 3) {
    let ds = Math.abs(tr.s[i] - tr.s[j]); ds = Math.min(ds, tr.length - ds);
    if (ds > 120) minSep = Math.min(minSep, Math.hypot(tr.x[i] - tr.x[j], tr.y[i] - tr.y[j]));
  }
  assert.ok(minR > 38, `가장 급한 코너 ${minR.toFixed(1)}m`);
  assert.ok(maxG < 0.06, `기울기 ${maxG.toFixed(3)}`);
  assert.ok(minSep > 2 * R + 10, `구간 사이 ${minSep.toFixed(1)}m`);
}
// 2) 벽: 도로(가운데 선)에서 R + 4.5m 안엔 벽이 없고, 어디서 옆으로 나가도 80m 안에 벽이 막음 (서킷 밖으로 못 빠져나감)
{
  for (const L of E.lines) for (const p of L.pts) {
    let md = 1e9;
    for (let j = 0; j < N; j += 2) md = Math.min(md, Math.hypot(p.x - tr.x[j], p.y - tr.y[j]));
    assert.ok(md > R + 4.5, `벽이 도로에 가까움 ${md.toFixed(1)} (표본 ${p.i})`);
  }
  const W = E.walls, out = [];
  let open = 0;
  for (let i = 0; i < N; i += 5) for (const sg of [1, -1]) {
    let hit = false;
    for (let t = R; t < 80 && !hit; t += 1) {
      const x = tr.x[i] - tr.ty[i] * t * sg, y = tr.y[i] + tr.tx[i] * t * sg;
      for (const w of W.near(x, y, 2, out)) {
        const px = x - w.ax, py = y - w.ay, a = px * w.tx + py * w.ty;
        if (a >= -0.5 && a <= w.len + 0.5 && Math.abs(px * w.nx + py * w.ny) < 1.6) { hit = true; break; } // (등을 맞댄 두 벽 사이 2.4m 틈은 차가 못 지나감)
      }
    }
    if (!hit) open++;
  }
  assert.equal(open, 0, `벽 없이 뚫린 방향 ${open}`);
}
// 3) 땅 종류: 드리프트 커브(5번) 바깥은 아스팔트 → 자갈 → (벽), 안쪽 꼭짓점 연석, 직선 옆은 풀. 벽 안쪽 땅은 도로 높이 그대로 (평평)
{
  const t1 = E.corners.find((c) => c.item === 5), i = idx((t1.s0 + t1.s1) / 2), out = t1.deg > 0 ? -1 : 1;
  assert.equal(edgeKind(E, R, i, out * (R + 3)), KIND.road, '바깥 아스팔트');
  assert.equal(edgeKind(E, R, i, out * (R + E.asph[out > 0 ? 0 : 1][i] + 5)), KIND.gravel, '바깥 자갈');
  assert.ok(E.kerb[t1.deg > 0 ? 0 : 1][i] > 1, '안쪽 연석');
  const j = idx(def.tut.boost.s + 150);
  assert.equal(edgeKind(E, R, j, R + 3), KIND.grass, '뒷직선 옆 풀');
  for (const s of [60, 380, 800, 1250]) {
    const k = idx(s), d = E.bar[1][k] - 2, x = tr.x[k] + tr.ty[k] * d, y = tr.y[k] - tr.tx[k] * d;
    assert.ok(Math.abs(T.heightAt(x, y) - tr.z[k]) < 0.6, `벽 안쪽 평평 s${s}`);
  }
}
const place = (s, d, yaw, kmh) => {
  const i = idx(s), c = new Car(); c.autoReturn = false; c.abs = false;
  c.reset(tr.x[i] - tr.ty[i] * d, tr.y[i] + tr.tx[i] * d, Math.atan2(tr.ty[i], tr.tx[i]) + yaw, tr.z[i]); c.hint = i; c.u = kmh / 3.6; c.gear = 4;
  return c;
};
const drive = (c, secs, inp, each = null) => {
  for (let t = 0; t < secs; t += dt) { const I = typeof inp === 'function' ? inp(c, t) : inp; c.step(dt, I, tr); if (c.out) c.fly(dt, tr, I); if (each) each(c, t); }
};
// 4) AI 한 바퀴 (보통): 길 밖으로 안 나가고 30~60초
{
  const line = racingLine(tr), plan = speedPlan(tr, line);
  const c = new Car(), g = gridSpot(tr, 0);
  c.reset(g.x, g.y, g.heading, g.z); c.hint = g.hint; c.abs = true;
  const d = new Driver(c, tr, line, plan, { seed: 1 });
  const race = new Race(tr, [c], 1);
  let t = 0, out = 0;
  while (t < 180 && race.racer(c).finish === null) { if (c.out) { c.fly(dt, tr, null); out += dt; } else c.step(dt, d.control(0, []), tr); race.update(dt); t += dt; }
  assert.ok(race.racer(c).finish !== null, 'AI 완주');
  assert.ok(t > 30 && t < 60, `AI 한 바퀴 ${t.toFixed(1)}초`);
  assert.equal(out, 0, '길 밖 안 나감');
}
// 5) 자갈밭: 드리프트 커브에서 브레이크 없이 시속 100km로 곧장 → 자갈에서 크게 느려짐 (2초 안에 시속 40km 밑), 벽은 안 넘음
{
  const t1 = E.corners.find((c) => c.item === 5), c = place(t1.s0 - 25, 1, 0, 100);
  let inGravel = null, maxOver = -1e9;
  drive(c, 6, { steer: 0, gas: 0, brake: 0 }, (car, t) => {
    if (car.out && car.out.kind === KIND.gravel && inGravel === null) inGravel = t;
    const side = car.trackD >= 0 ? 0 : 1; maxOver = Math.max(maxOver, Math.abs(car.trackD) - E.bar[side][car.hint]);
    if (inGravel !== null && t > inGravel + 2 && t < inGravel + 2 + dt) assert.ok(car.kmh < 40, `자갈 2초 뒤 ${car.kmh.toFixed(0)}km/h`);
  });
  assert.ok(inGravel !== null, '자갈에 들어감');
  assert.ok(maxOver < 0.5, `벽 넘음 ${maxOver.toFixed(2)}`);
}
// 6) 벽: 부스트 직선에서 시속 120km로 30° 비스듬히 박아도 벽을 못 넘고, 손상은 조금
{
  const c = place(def.tut.boost.s + 60, 0, -0.52, 120), hp0 = c.dmg.hp;
  let maxOver = -1e9;
  drive(c, 4, { steer: 0, gas: 0, brake: 0 }, (car) => { const side = car.trackD >= 0 ? 0 : 1; maxOver = Math.max(maxOver, Math.abs(car.trackD) - E.bar[side][car.hint]); });
  assert.ok(maxOver < 0.3, `벽 넘음 ${maxOver.toFixed(2)}`);
  assert.ok(c.dmg.hp < hp0 && c.dmg.hp > hp0 - 30, `손상 ${(hp0 - c.dmg.hp).toFixed(1)}%`);
}
// 7) 탈출로에서 다시 도로로 달려 들어오면 보통 물리로 (R 없이)
{
  const t1 = E.corners.find((c) => c.item === 5), c = place(t1.s0 - 20, 1.5, 0, 90);
  let wentOut = false, back = false;
  drive(c, 12, (car, t) => (t < 1.2 ? { steer: 0, gas: 0, brake: 1 } : { steer: car.trackD > 0 ? 0.6 : -0.6, gas: 0.5, brake: 0, hold: true }), (car) => { if (car.out) wentOut = true; else if (wentOut) back = true; });
  assert.ok(wentOut && back, '탈출로로 나갔다 도로로 돌아옴');
}
// 8) 연석: 바깥 바퀴가 연석에 걸치면 kerb (진동·화면 떨림), 도로 접지 그대로
{
  let i = 0; while (!(E.kerb[0][i] > 0)) i++;
  const c = place(tr.s[i + 3], R + 0.4, 0, 70);
  c.step(dt, { steer: 0, gas: 0, brake: 0 }, tr);
  assert.equal(c.kerb, 1); assert.equal(c.surface, 0);
  const m = place(tr.s[i + 3], 0, 0, 70); m.step(dt, { steer: 0, gas: 0, brake: 0 }, tr);
  assert.equal(m.kerb, 0);
}
// 9) 튜토리얼 자리 (v0.160): 달리기·드리프트·부스트는 곧은 도로 가운데, 복귀는 길 밖에서 벽을 보고 — 벽 안쪽, R로 도로에 돌아옴
{
  for (const [k, A] of Object.entries(def.tut)) {
    const i = idx(A.s * tr.length / def.specLength), j = (i + Math.round((k === 'boost' ? 300 : 45) / tr.seg)) % N, bend = Math.abs(tr.tx[i] * tr.ty[j] - tr.ty[i] * tr.tx[j]);
    if (k !== 'back') { assert.ok(Math.abs(A.d) < R - 2 && bend < 0.02, `${k} 곧은 도로 ${bend.toFixed(3)}`); continue; }
    const c = place(A.s, A.d, A.yaw, 0), side = A.d >= 0 ? 0 : 1, toWall = E.bar[side][i] - Math.abs(A.d), x = c.x, y = c.y;
    assert.ok(Math.abs(A.d) > R + 4 && toWall > 2.5 && toWall < 8, `벽까지 ${toWall.toFixed(1)}m`);
    drive(c, 2.5, { steer: 0, gas: 1, brake: 0 });
    assert.ok(c.out && Math.hypot(c.x - x, c.y - y) < 8 && Math.abs(c.trackD) > R, '가속해도 벽에 막혀 길로 못 나옴');
    c.resetToTrack(tr); assert.ok(!c.out && Math.abs(c.trackD) < 0.1 && c.kmh < 1, '복귀하면 도로 가운데');
  }
}
// 10) 드리프트 배우기: 가속을 누른 채 커브 20m 앞 ~ 16m 뒤 어디서 꺾으며 드리프트를 눌러도 해냄 (모든 탈것, main.js TUTV: 12°로 0.1초)
for (const kind of ['sport', 'classic', 'horse', 'runner', 'sled', 'rc', 'bike', 'bit']) for (const at of [-20, 0, 16]) {
  const c5 = E.corners.find((k) => k.item === 5), A = def.tut.drift, c = new Car(); c.kind = kind; c.abs = false;
  const i = idx(A.s * tr.length / def.specLength); c.reset(tr.x[i], tr.y[i], Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.trackS = tr.s[i]; c.u = A.v / 3.6; c.gear = 3;
  let acc = 0;
  for (let t = 0; t < 8 && acc < 0.1 && !c.out; t += dt) {
    const on = c.trackS - c5.s0 > at, q = (c.hint + Math.round((6 + c.speed * 0.5) / tr.seg)) % N, e = Math.atan2(tr.y[q] - c.y, tr.x[q] - c.x) - c.heading;
    c.step(dt, on ? { steer: -1, gas: 1, brake: 1 } : { steer: Math.max(-1, Math.min(1, -2.2 * Math.atan2(Math.sin(e), Math.cos(e)))), gas: 1, brake: 0 }, tr);
    if (c.kmh > 20 && Math.abs(Math.atan2(c.v || 0, Math.abs(c.u || 0))) * 57.3 > 12) acc += dt;
  }
  assert.ok(acc >= 0.1, `${kind} 드리프트 ${at}m`);
}
console.log('circuit ok', tr.length.toFixed(0), 'm');
