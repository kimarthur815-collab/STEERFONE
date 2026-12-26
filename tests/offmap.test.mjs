// 맵 밖 운전 (v0.040 사용자 요청: 복귀는 R로만, 부딪히지만 않으면 괜찮게, 지름길 레이스에서도 인정, 얕은 바다는 달림·깊으면 뜸)
import assert from 'node:assert/strict';
import { Car } from '../js/car.js';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { Race } from '../js/race.js';
import { buildTerrain, makeGround, KIND } from '../js/terrain.js';
import { buildObstacles } from '../js/obstacles.js';

const tr = new Track();
tr.rails = new Rails(tr);
const T = buildTerrain(tr);
tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T); tr.obstacles = buildObstacles(tr, T, {});
const dt = 1 / 240;
const run = (c, sec, inp) => { for (let i = 0; i < sec / dt; i++) { c.step(dt, typeof inp === 'function' ? inp(c, i * dt) : inp, tr); for (const v of [c.x, c.y, c.z, c.u]) assert.ok(Number.isFinite(v), 'NaN'); } };
const gap = (i, side, n = 14) => { for (let k = -n; k <= n; k++) tr.rails.breakPanel(side, tr.rails.panelAt(tr.s[(i + k + tr.count) % tr.count]), {}); };
// 코스 표본 i에서 옆(+왼쪽)으로 d m, 코스 방향에서 yaw만큼 돌린 쪽을 보고 맵 밖에 세움
const offAt = (i, d, yaw, kmh = 0, auto = false) => {
  const c = new Car(); c.autoReturn = auto;
  const nx = -tr.ty[i], ny = tr.tx[i], x = tr.x[i] + nx * d, y = tr.y[i] + ny * d, h = Math.atan2(tr.ty[i], tr.tx[i]) + yaw;
  c.reset(x, y, h, T.heightAt(x, y)); c.hint = i; c.goOut(tr.s[i], tr, false);
  c.tumble.v = [Math.cos(h) * kmh / 3.6, Math.sin(h) * kmh / 3.6, 0];
  return c;
};

// 1) 땅 종류: 도로·갓길 비탈·풀·모래·바닷속
{
  const g = {}, i = 60, q = tr.ground.near(tr.x[i], tr.y[i], tr.z[i], i, {});
  const at = (d) => { const nx = -tr.ty[i], ny = tr.tx[i]; return tr.ground.at(tr.x[i] + nx * d, tr.y[i] + ny * d, q, g, tr.z[i]); };
  assert.equal(at(0).kind, KIND.road); assert.ok(Math.abs(at(0).h - tr.z[i] - 0.03) < 0.01, '도로 높이');
  const W = tr.wallHalf; assert.equal(at(-W - 0.2).kind, KIND.road, '갓길');
  const v1 = at(-W - 1).h, v2 = at(-W - 2).h; assert.ok(v1 < tr.z[i] + 0.02 && v2 < v1, '갓길 끝 비탈은 땅 쪽으로 내려감');
  assert.equal(tr.ground.at(tr.x[i] - tr.ty[i] * 0 + 0, tr.y[i] - 30, null, g).kind, KIND.sand, '출발선 남쪽 30m는 모래');
  assert.equal(tr.ground.at(tr.x[i], tr.y[i] - 70, null, g).kind, KIND.sea, '더 남쪽은 바다');
}
// 2) 풀밭에서 운전: 가속·조향이 먹고 바로 섬, 사람 차는 저절로 복귀 안 함 (AI는 함)
{
  tr.rails.reset();
  const c = offAt(1400, 20, 0, 10); // 코스 왼쪽 20m 밖 평평한 풀밭, 코스 방향을 봄
  run(c, 3, { steer: 0, gas: 1, brake: 0 });
  assert.ok(c.out && c.kmh > 40, `풀밭 가속 ${c.kmh.toFixed(0)}`);
  const h0 = c.heading;
  run(c, 1, { steer: -1, gas: 0.5, brake: 0 });
  assert.ok(Math.abs(c.heading - h0) > 0.3, `조향 ${(c.heading - h0).toFixed(2)}`); // (v0.043: 풀 접지 한계로 도는 만큼 — 예전엔 뒤가 빠지며 더 돌았음)
  assert.ok(Math.abs(Math.atan2(c.v, Math.abs(c.u))) < 0.15, `끝까지 돌려도 뒤가 안 빠짐 ${(Math.atan2(c.v, Math.abs(c.u)) * 57.3).toFixed(0)}°`);
  run(c, 6, { steer: 0, gas: 0, brake: 1, hold: true }); // (hold: 멈춘 뒤 후진으로 안 바뀜)
  assert.ok(c.out && c.out.upright && c.kmh < 3, `세움 ${c.kmh.toFixed(1)}`);
  const a = offAt(1400, 20, 0, 10, true);
  run(a, 8, { steer: 0, gas: 0, brake: 0 });
  assert.ok(!a.out, 'AI는 저절로 복귀');
}
// 2-1) 드리프트 (v0.209): 맵 밖에서도 누르는 동안 30°쯤에서 버티고 안 돌아감, 놓으면 바로 섬 (예전: 2초면 90° 넘게 돌고 시속 120km에선 뒤집힘)
for (const kmh of [60, 100, 130]) for (const st of [1, -1]) {
  tr.rails.reset();
  const c = offAt(1400, 26, st > 0 ? 0.6 : 0, kmh); let lo = 99, hi = 0; // (도로 쪽으로 꺾을 땐 바깥을 보고 시작 — 가드레일에 안 닿게)
  run(c, 0.2, { steer: 0, gas: 1, brake: 0 });
  for (let i = 0; i < 1.4 / dt; i++) { c.step(dt, { steer: st, gas: 1, brake: 1 }, tr); if (!c.out) break; const b = st * Math.atan2(c.v, c.u) * 57.3; if (i > 0.6 / dt) { lo = Math.min(lo, b); hi = Math.max(hi, b); } }
  assert.ok(lo > 22 && hi < 38, `맵 밖 ${kmh}km/h 각 ${lo.toFixed(0)}~${hi.toFixed(0)}°`);
  run(c, 0.7, { steer: 0, gas: 1, brake: 0 });
  assert.ok(Math.abs(Math.atan2(c.v, c.u)) * 57.3 < 4 && (!c.out || c.out.upright), '놓으면 바로 섬');
}
// 3) 바다: 얕은 곳은 느려지며 달리고, 깊어지면 떠서 멈춤 (R로만 복귀)
{
  tr.rails.reset(); gap(60, 1);
  const c = new Car(); c.autoReturn = false;
  const i = 60, h = Math.atan2(tr.ty[i], tr.tx[i]) - Math.PI / 2;
  c.reset(tr.x[i], tr.y[i], h, tr.z[i]); c.hint = i; c.u = 14; c.gear = 2;
  let maxKmh = 0, wetKmh = null;
  run(c, 14, (car) => {
    maxKmh = Math.max(maxKmh, car.kmh);
    if (wetKmh === null && car.out && car.out.kind === KIND.sea) wetKmh = car.kmh;
    return { steer: 0, gas: 1, brake: 0 };
  });
  assert.ok(wetKmh !== null && wetKmh > 30, `바다에 들어감 ${wetKmh}`);
  assert.ok(c.out && c.out.floating && c.kmh < 8, `떠서 멈춤 ${c.kmh.toFixed(1)} ${c.out && c.out.floating}`);
  assert.ok(c.out.stuckT > 0.5, '못 움직임 → R 알림');
  c.resetToTrack(tr);
  assert.ok(!c.out && Math.abs(c.trackD) < 0.01, 'R로 복귀');
}
// 4) 나무 (원기둥): 시속 55km 정면 → 멈추고 닳음 (줄기가 몸통 점 사이로 빠지지 않음)
{
  tr.rails.reset();
  const i = 1400, nx = -tr.ty[i], ny = tr.tx[i];
  const tx = tr.x[i] + nx * 20 + tr.tx[i] * 22, ty = tr.y[i] + ny * 20 + tr.ty[i] * 22;
  const tree = tr.obstacles.add(tx, ty, 0.3, T.heightAt(tx, ty) - 0.5, 12);
  const c = offAt(i, 20, 0, 55);
  run(c, 2.5, { steer: 0, gas: 0.2, brake: 0 });
  const d = Math.hypot(c.x - tx, c.y - ty);
  assert.ok(c.kmh < 12 && d > 2.2 && d < 3.6, `나무 앞에서 멈춤 ${c.kmh.toFixed(0)} ${d.toFixed(2)}`);
  assert.ok(c.dmg.hp < 99 && c.dmg.hp > 90, `닳음 ${c.dmg.hp.toFixed(1)}`);
  tr.obstacles.list.pop(); for (const a of tr.obstacles.grid.values()) { const k = a.indexOf(tree); if (k >= 0) a.splice(k, 1); }
}
// 5) 밖에서 가드레일: 살살(시속 14) 닿으면 막히고, 40이면 뒤에서 넘어뜨리고 (v0.249 — 예전엔 150부터), 165도 뚫고 들어와 도로(보통 물리)로. 뚫린 자리로 들어오면 그대로 도로로
{
  const i = 1740;
  tr.rails.reset();
  const a = offAt(i, 11, -Math.PI / 2, 14);
  run(a, 1.5, { steer: 0, gas: 0, brake: 0 });
  assert.ok(a.out && a.trackD > 6.5 && !tr.rails.used, `막힘 ${a.trackD.toFixed(2)}`);
  tr.rails.reset(); const a2 = offAt(i, 12, -Math.PI / 2, 40), hp = a2.dmg.hp; run(a2, 2, { steer: 0, gas: 0.4, brake: 0 });
  assert.ok(!a2.out && a2.landed === 1 && tr.rails.used && hp - a2.dmg.hp < 3, `천천히 받아도 넘어뜨리고 들어옴 ${a2.trackD.toFixed(2)} ${a2.dmg.hp}`);
  tr.rails.reset();
  const b = offAt(i, 12, -Math.PI / 2, 165);
  run(b, 2, { steer: 0, gas: 0, brake: 0 });
  assert.ok(!b.out && tr.rails.broken[0].some(Boolean), `뚫고 들어옴 ${b.trackD.toFixed(2)}`);
  tr.rails.reset(); gap(i, 0);
  const c = offAt(i, 14, -Math.PI / 2, 40);
  run(c, 2, { steer: 0, gas: 0.3, brake: 0 });
  assert.ok(!c.out && c.landed === 1, '뚫린 자리로 들어와 도로로');
}
// 6) 바퀴 세기: 맵 밖 지름길로 돌아와 결승선을 앞으로 넘으면 셈, R(복귀)로 옮겨진 건 선을 넘은 게 아님, 왔다 갔다·멀리서 넘음은 안 셈
{
  const L = tr.length, c = new Car(), race = new Race(tr, [c], 3), r = race.racers[0];
  const at = (s, d = 0) => { // 코스 위치 s, 옆 d에 차를 둠 (맵 밖이면 그 자리 가장 가까운 도로)
    const i = Math.round(((((s % L) + L) % L) / tr.seg)) % tr.count, nx = -tr.ty[i], ny = tr.tx[i];
    c.x = tr.x[i] + nx * d; c.y = tr.y[i] + ny * d; c.z = tr.z[i]; c.hint = i; c.trackS = tr.s[i]; c.trackD = d;
    race.update(dt);
  };
  at(L - 30); at(L - 2); at(1); // 출발: 선을 처음 넘음 → 1바퀴째
  assert.equal(r.cross, 1);
  for (let s = 2; s < L * 0.55; s += 0.5) at(s); // 코스 앞쪽 절반 남짓
  at(L * 0.62, 60); // 맵 밖 지름길 (코스 가운데 근처를 지남) — (v0.073) 건너뛴 게 절반 밑이라 인정
  for (let s = L * 0.7; s < L * 0.9; s += 0.5) at(s);
  for (let s = L * 0.9; s < L - 2; s += 0.5) at(s, 18);
  c.resetToTrack(tr); race.update(dt); // 결승선 바로 앞에서 R (예전엔 이때 코스 위치가 0이 되어 한 바퀴로 셈)
  assert.equal(r.cross, 1, 'R은 선을 넘은 게 아님');
  at(L - 1); at(1, 4); // 선을 앞으로
  assert.equal(r.cross, 2, '지름길 뒤 선을 앞으로 넘으면 셈');
  at(L - 1); at(2); at(L - 1); at(2); // 왔다 갔다
  assert.equal(r.cross, 2, '왔다 갔다는 안 셈');
  for (let s = 3; s < L * 0.7; s += 0.5) at(s);
  at(L - 1, 80); at(3, 80); // 결승선 둘레(가드레일 + 20m) 밖에서 넘음 → 안 셈
  assert.equal(r.cross, 2, '멀리서 넘은 건 안 셈');
}
// 7) (v0.041) 맵 밖 자동 변속: 평평한 모래에서 바퀴가 헛돌아 엔진이 끝까지 돌면 2단으로 (예전엔 시속 71km까지 1단에 머묾), 1↔2단 왔다 갔다 없음
{
  const sand = { wallHalf: 6, groundAt: () => 0, ground: {
    near: (x, y) => ({ d: 100, px: x, py: y, nx: 0, ny: 1, tx: 1, ty: 0, z: -50, gz: 0, s: 0, i: 0 }),
    at: (x, y, q, out) => { out.h = 0; out.kind = KIND.sand; out.d = Infinity; out.rz = 0; return out; },
  } };
  const c = new Car(); c.autoReturn = false; c.reset(0, 0, 0, 0); c.goOut(0, sand, false);
  let up = null, flips = 0, last = c.gear;
  for (let k = 0; k < 240 * 8; k++) {
    c.fly(dt, sand, { steer: 0, gas: 1, brake: 0 });
    if (c.gear !== last) { flips++; last = c.gear; }
    if (up === null && c.gear >= 2) up = c.kmh;
  }
  assert.ok(up !== null && up < 60, `모래에서 2단 ${up && up.toFixed(0)}km`);
  assert.ok(flips <= 2, `왔다 갔다 없음 ${flips}`);
}
// v0.043 사용자 질문 "모래밭이나 맵 밖에서 약간 커브 불편": 살짝 돌리면 풀·모래도 도로와 거의 같게 돌고,
// 끝까지 돌리면 접지 한계만큼만 (도로보다 덜) 돌되 뒤가 빠져 돌지 않음
{
  const flat = (kind) => ({ wallHalf: 6, groundAt: () => 0, ground: {
    near: (x, y) => ({ d: 100, px: x, py: y, nx: 0, ny: 1, tx: 1, ty: 0, z: -50, gz: 0, s: 0, i: 0 }),
    at: (x, y, q, out) => { out.h = 0; out.kind = kind; out.d = Infinity; out.rz = 0; return out; } } });
  const yaw = (kind, steer) => {
    const c = new Car(); c.autoReturn = false; c.reset(0, 0, 0, 0); c.u = 50 / 3.6; c.gear = 2;
    const g = kind === null ? null : flat(kind);
    if (g) { c.goOut(0, g, false); c.tumble.v = [50 / 3.6, 0, 0]; }
    let r = 0, b = 0;
    for (let i = 0; i < 1.5 * 240; i++) {
      const inp = { steer, gas: 0.3, brake: 0 };
      if (g) c.fly(1 / 240, g, inp); else c.step(1 / 240, inp, null);
      if (i > 240) { r = Math.max(r, Math.abs(c.r)); b = Math.max(b, Math.abs(Math.atan2(c.v, Math.abs(c.u)))); }
    }
    return { r: r * 57.3, b: b * 57.3 };
  };
  const road = yaw(null, -0.3), grass = yaw(KIND.grass, -0.3), sand = yaw(KIND.sand, -0.3);
  assert.ok(grass.r > road.r * 0.85 && sand.r > road.r * 0.85, `살짝: 도로 ${road.r.toFixed(0)}°/s 풀 ${grass.r.toFixed(0)} 모래 ${sand.r.toFixed(0)}`);
  const fr = yaw(null, -1), fg = yaw(KIND.grass, -1), fs = yaw(KIND.sand, -1);
  assert.ok(fg.r < fr.r && fs.r < fg.r && fs.r > 12, `끝까지: 도로 ${fr.r.toFixed(0)} 풀 ${fg.r.toFixed(0)} 모래 ${fs.r.toFixed(0)}`);
  assert.ok(fg.b < 8 && fs.b < 8, `안 돎 ${fg.b.toFixed(1)}° ${fs.b.toFixed(1)}°`);
}
// (v0.205) 같은 차로 맵을 바꿔도 (v0.202부터 페이지를 다시 안 불러옴) 맵 밖에서 박은 가드레일은 지금 맵 것이 찌그러지고 뚫림 — 예전엔 처음 맵 것이 부서지고 지금 맵 것은 멀쩡해 보였음
{
  tr.rails.reset();
  const t2 = new Track(); t2.rails = new Rails(t2); t2.groundAt = T.heightAt; t2.ground = makeGround(t2, T); t2.obstacles = buildObstacles(t2, T, {});
  const bent = (t) => t.rails.dent.concat(t.rails.broken).reduce((n, a) => n + a.reduce((m, v) => m + (v > 0), 0), 0), b0 = [bent(tr), bent(t2)];
  const c = offAt(1400, 20, -Math.PI / 2, 20); for (let i = 0; i < 0.2 / dt; i++) c.step(dt, { steer: 0, gas: 0, brake: 0 }, tr); // 첫 맵에서 맵 밖을 달려 봄
  assert.equal(bent(tr), b0[0], '아직 가드레일에 안 닿음');
  const d = offAt(1400, 9, -Math.PI / 2, 170); c.reset(d.x, d.y, d.heading, d.z); c.hint = 1400; c.goOut(t2.s[1400], t2, false); c.tumble.v = [...d.tumble.v];
  for (let i = 0; i < 1 / dt; i++) c.step(dt, { steer: 0, gas: 1, brake: 0 }, t2);
  assert.equal(bent(tr), b0[0], '앞 맵 가드레일은 그대로');
  assert.ok(bent(t2) > b0[1], '지금 맵 가드레일이 찌그러짐');
}
console.log('offmap ok');
