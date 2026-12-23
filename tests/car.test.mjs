// 자동차 물리 테스트 (값은 임시라 범위로만 확인): node tests/car.test.mjs
import assert from 'node:assert/strict';
import { Car, phoneToSteer, steerFeel, draftAll } from '../js/car.js';
import { Track } from '../js/track.js';

const dt = 1 / 240;
const fwd = (car, kmh) => { while (car.kmh < kmh) car.step(dt, { steer: 0, gas: 1, brake: 0 }); };
const run = (car, secs, inp, track) => { for (let i = 0; i < secs / dt; i++) car.step(dt, typeof inp === 'function' ? inp(car) : inp, track); };
const slip = (car) => Math.abs(Math.atan2(car.v, Math.max(Math.abs(car.u), 0.1))) * 180 / Math.PI;

// 1) 가속: 0→100km/h 3~7초, 자동 변속으로 단이 올라감, 최고 속도 200~300km/h
{
  const c = new Car();
  let t = 0;
  while (c.kmh < 100 && t < 20) { c.step(dt, { steer: 0, gas: 1, brake: 0 }); t += dt; }
  assert.ok(t > 3 && t < 7, `0-100 ${t}`);
  assert.ok(+c.gearLabel >= 2, 'auto upshift');
  run(c, 60, { steer: 0, gas: 1, brake: 0 });
  assert.ok(c.kmh > 200 && c.kmh < 300, `top ${c.kmh}`);
}

// 2) 제동: 100km/h에서 50m 안에 멈춤
{
  const c = new Car();
  fwd(c, 100);
  const x0 = c.x;
  let t = 0;
  while (c.speed > 0 && t < 5) { c.step(dt, { steer: 0, gas: 0, brake: 1 }); t += dt; }
  assert.equal(c.speed, 0);
  assert.ok(c.x - x0 < 50, `brake dist ${c.x - x0}`);
}

// 3) 자동 후진: 멈춘 채 브레이크를 계속 밟으면 R, 가속을 밟으면 다시 1단
{
  const c = new Car();
  run(c, 1, { steer: 0, gas: 0, brake: 1 });
  assert.equal(c.gearLabel, 'R');
  run(c, 2, { steer: 0, gas: 0, brake: 1 });
  assert.ok(c.u < -3, 'reverse moves backward');
  run(c, 4, { steer: 0, gas: 1, brake: 0 });
  assert.equal(c.gearLabel, '1');
  assert.ok(c.u > 3, 'forward again');
}

// 3-1) 수동: 저절로 안 바뀜(레드라인에서 회전 제한), 올림·내림, 레드라인 넘는 내림은 무시, 1단↔R은 거의 멈췄을 때만, R은 가속 = 뒤로
{
  const c = new Car();
  c.manual = true;
  run(c, 6, { steer: 0, gas: 1, brake: 0 });
  assert.equal(c.gearLabel, '1');
  const v1 = c.kmh;
  run(c, 2, { steer: 0, gas: 1, brake: 0 });
  assert.ok(c.kmh < v1 + 1 && c.rpm <= c.p.redline + 100, `limiter ${v1} → ${c.kmh}`);
  assert.equal(c.shift(-1), false); // 달리는 중 1단 → R 안 됨
  assert.ok(c.shift(1) && c.shift(1) && c.gearLabel === '3');
  run(c, 6, { steer: 0, gas: 1, brake: 0 });
  assert.equal(c.gearLabel, '3');
  assert.equal(c.shift(-1), false, `3 → 2 at ${c.kmh}km/h would over-rev`);
  while (c.kmh > 95) c.step(dt, { steer: 0, gas: 0, brake: 1 });
  assert.equal(c.shift(-1), true); // 95km/h: 3 → 2 (레드라인 안 넘음)
  assert.equal(c.shift(-1), false, `2 → 1 at ${c.kmh}km/h would over-rev`);
  run(c, 8, { steer: 0, gas: 0, brake: 1 });
  assert.equal(c.speed, 0);
  assert.equal(c.gearLabel, '2'); // 브레이크로 멈춰도 저절로 R 안 됨
  assert.ok(c.shift(-1) && c.shift(-1) && c.gearLabel === 'R');
  run(c, 2, { steer: 0, gas: 1, brake: 0 });
  assert.ok(c.u < -3, 'manual R: gas moves backward');
  run(c, 3, { steer: 0, gas: 0, brake: 1 });
  assert.ok(c.shift(1) && c.gearLabel === '1');
  run(c, 2, { steer: 0, gas: 1, brake: 0 });
  assert.ok(c.u > 3, 'forward again');
}

// 4) 빠를 때도 폰을 끝까지 돌릴수록 더 돎 (헛도는 구간 없음), 빠를수록 접지가 세짐
{
  const radius = (kmh, deg) => {
    const c = new Car();
    fwd(c, kmh);
    run(c, 5, (car) => ({ steer: phoneToSteer(deg), gas: car.kmh < kmh ? 1 : 0, brake: 0 }));
    return c.speed / Math.abs(c.r);
  };
  for (const kmh of [100, 150, 200]) {
    const r40 = radius(kmh, 40), r60 = radius(kmh, 60), r90 = radius(kmh, 90);
    assert.ok(r60 < r40 * 0.95, `${kmh}: 40°→60° ${r40} ${r60}`);
    assert.ok(r90 < r60 * 0.99, `${kmh}: 60°→90° ${r60} ${r90}`);
  }
  assert.ok(radius(200, 90) < 190, 'downforce helps at 200km/h');
}

// 5) 오른쪽으로 꺾으면 오른쪽(시계 방향)으로 돎, 어떤 속도·조향에서도 안 돌아감(스핀 없음)
for (const kmh of [30, 60, 100, 150]) {
  for (const s of [0.3, 1]) {
    const c = new Car();
    fwd(c, kmh);
    let maxSlip = 0;
    run(c, 5, (car) => { maxSlip = Math.max(maxSlip, slip(car)); return { steer: s, gas: car.kmh < kmh ? 1 : 0, brake: 0 }; });
    assert.ok(c.r < 0, `right turn at ${kmh}`);
    assert.ok(maxSlip < 20, `slip ${maxSlip} at ${kmh}/${s}`);
  }
}

// 6) 지그재그·코너 브레이크·저속 풀가속 코너에서도 안 돎
{
  const c = new Car();
  fwd(c, 100);
  let maxSlip = 0, t = 0;
  run(c, 8, (car) => { t += dt; maxSlip = Math.max(maxSlip, slip(car)); return { steer: Math.sin(t * 4.4) > 0 ? 0.8 : -0.8, gas: car.kmh < 100 ? 1 : 0, brake: 0 }; });
  assert.ok(maxSlip < 20, `slalom slip ${maxSlip}`);
  const d = new Car();
  fwd(d, 20);
  maxSlip = 0;
  run(d, 4, (car) => { maxSlip = Math.max(maxSlip, slip(car)); return { steer: 1, gas: 1, brake: 0 }; });
  assert.ok(maxSlip < 25, `power corner slip ${maxSlip}`);
}

// 7) 멈춘 채 핸들만 돌리면 안 움직임
{
  const c = new Car();
  run(c, 2, { steer: 1, gas: 0, brake: 0 });
  assert.equal(c.heading, 0);
  assert.equal(c.x, 0);
}

// 8) 벽: 100km/h로 비스듬히 들이받아도 벽 밖으로 안 나감, 숫자 안 깨짐
{
  const tr = new Track();
  const i = 200;
  const c = new Car();
  c.reset(tr.x[i], tr.y[i], Math.atan2(tr.ty[i], tr.tx[i]) + 0.5, tr.z[i]);
  c.u = 100 / 3.6;
  let maxD = 0;
  run(c, 4, (car) => { maxD = Math.max(maxD, Math.abs(car.trackD)); return { steer: 0, gas: 1, brake: 0 }; }, tr);
  assert.ok(Number.isFinite(c.x) && Number.isFinite(c.heading));
  assert.ok(maxD < tr.wallHalf, `inside walls ${maxD}`);
}

// 9) 비탈: 가장 가파른 곳에서 아무것도 안 밟으면 내리막 쪽으로 굴러가고, 브레이크를 밟으면 멈춰 있음
//    (0.35초 넘게 밟으면 자동 후진이 되니 그 전까지만)
{
  const tr = new Track();
  let i = 0;
  for (let k = 0; k < tr.count; k++) if (!tr.inGap(tr.s[k]) && Math.abs(tr.gz[k]) > Math.abs(tr.gz[i])) i = k; // (v0.074 점프대 틈 속은 도로가 아님)
  assert.ok(Math.abs(tr.gz[i]) > 0.05, 'course has a real slope');
  const place = (c) => c.reset(tr.x[i], tr.y[i], Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]);
  const c = new Car();
  place(c);
  run(c, 0.3, { steer: 0, gas: 0, brake: 1 }, tr);
  assert.ok(Math.abs(c.u) < 0.05, `holds on hill ${c.u}`);
  const d = new Car();
  place(d);
  d.hint = i;
  run(d, 3, { steer: 0, gas: 0, brake: 0 }, tr);
  assert.ok(Math.sign(d.u) === -Math.sign(tr.gz[i]) && Math.abs(d.u) > 0.5, `rolls downhill ${d.u}`);
  assert.ok(Math.abs(d.z - tr.z[d.hint]) < 0.5, 'follows road height');
}

// 10) 폰 각도 → 조향
assert.equal(phoneToSteer(0), 0);
assert.equal(phoneToSteer(1), 0); // 가운데 흔들림 무시
assert.equal(phoneToSteer(90), 1);
assert.equal(phoneToSteer(-200), -1);
// 손맛 (v0.025): 끝은 그대로, 가운데는 덜 민감, 좌우 대칭, 고속에선 끝까지 덜 꺾임
assert.equal(steerFeel(1, 0), 1);
assert.equal(steerFeel(0, 0), 0);
assert.ok(steerFeel(0.2, 0) < 0.2 * 0.7);
assert.equal(steerFeel(-0.5, 50), -steerFeel(0.5, 50));
assert.ok(Math.abs(steerFeel(1, 240) - 0.7) < 1e-9 && steerFeel(1, 165) < 1 && steerFeel(1, 165) > 0.7);
assert.ok(phoneToSteer(45) > 0.45 && phoneToSteer(45) < 0.5);

console.log('car ok');

// v0.110 브레이크 (사용자 결정 '안 미끄러지게'): 꽉 밟아도 핸들이 그대로 먹고, 세게 밟을수록 빨리 섬
{
  const stop = (b) => { const c = new Car(); c.abs = false; c.reset(0, 0, 0); c.u = 120 / 3.6; c.gear = 4; let t = 0; for (; t < 12 && c.speed > 0.5; t += 1 / 240) c.step(1 / 240, { steer: 0, gas: 0, brake: b }); return c.x; };
  const full = stop(1), half = stop(0.6);
  assert.ok(full < half && full < 42, `꽉 ${full} 덜 ${half}`);
  const turn = (b) => { const c = new Car(); c.abs = false; c.reset(0, 0, 0); c.u = 80 / 3.6; c.gear = 3; for (let i = 0; i < 240; i++) c.step(1 / 240, { steer: 1, gas: 0, brake: b }); return Math.abs(c.heading); };
  assert.ok(turn(1) > turn(0.5) * 0.85, `꽉 밟고 꺾음 ${turn(1)} · 반만 ${turn(0.5)}`);
}
// 슬립스트림: 바로 뒤 차만 세짐, 옆으로 비키면 0
{
  const lead = new Car(), tail = new Car(), side = new Car();
  lead.reset(6, 0, 0); tail.reset(0, 0, 0); side.reset(0, 5, 0);
  for (const c of [lead, tail, side]) c.u = 40;
  for (let i = 0; i < 200; i++) draftAll([lead, tail, side]);
  assert.ok(tail.draft > 0.5 && lead.draft < 0.01 && side.draft < 0.01, `slipstream ${tail.draft} ${lead.draft} ${side.draft}`);
}
// v0.039 드리프트 (가속+브레이크 같이): 꽁무니가 빠졌다가 놓으면 똑바로, 안 누르면 거의 안 미끄러짐, 서 있으면 안 움직임
{
  const drive = (hb) => {
    const c = new Car(); c.reset(0, 0, 0, 0); c.u = 25; c.gear = 3;
    let maxB = 0, endB = 0, pulled = 0;
    for (let i = 0; i < 3.5 * 240; i++) {
      const t = i / 240;
      const inp = t < 0.3 ? { steer: -0.6, gas: 1, brake: 0 } : t < 0.75 ? { steer: -0.7, gas: 1, brake: hb ? 1 : 0 } : t < 2.6 ? { steer: 0.35, gas: 1, brake: 0 } : { steer: 0, gas: 1, brake: 0 };
      c.step(1 / 240, inp, null);
      if (c.hb) pulled = c.hbPulled;
      const b = slip(c);
      maxB = Math.max(maxB, b); endB = b;
    }
    return { maxB, endB, pulled, kmh: c.kmh };
  };
  const h = drive(true), n = drive(false);
  assert.ok(h.maxB > 20 && h.maxB < 40, `드리프트 최대 각 ${h.maxB}`);
  assert.ok(h.endB < 8, `놓으면 똑바로 ${h.endB}`);
  assert.ok(n.maxB < 10, `안 누르면 ${n.maxB}`);
  assert.equal(h.pulled, 1);
  const s = new Car(); s.reset(0, 0, 0, 0);
  for (let i = 0; i < 240; i++) s.step(1 / 240, { steer: 0, gas: 1, brake: 1 }, null);
  assert.ok(Math.abs(s.u) < 0.05 && s.rpm > s.p.shiftUpRpm * 0.8, `서서 둘 다 ${s.u} ${s.rpm}`);
}
// v0.209 사용자 "누르는 동안 버텨 주기" · "거의 안 느려짐": 얼마나 오래 눌러도 30°쯤에서 버티고(스핀 없음), 탈것마다 같고, 시속 130km에서 1초에 10km 남짓만 느려짐
{
  const { VEHICLES } = await import('../js/vehicles.js');
  for (const kind of Object.keys(VEHICLES)) for (const kmh of [60, 130, 200]) for (const side of [1, -1]) {
    const c = new Car(); c.kind = kind; c.reset(0, 0, 0, 0); c.u = kmh / 3.6; c.gear = 4;
    let lo = 99, hi = 0, v1 = 0;
    for (let i = 0; i < 6 * 240; i++) { c.step(1 / 240, { steer: side, gas: 1, brake: 1 }, null); const b = slip(c); hi = Math.max(hi, b); if (i > 0.7 * 240) lo = Math.min(lo, b); if (i === 240) v1 = Math.hypot(c.u, c.v) * 3.6; assert.ok(c.u > 0, `${kind} 뒤로 돎`); }
    assert.ok(lo > 24 && hi < (kind === 'sled' ? 42 : 36), `${kind} ${kmh}km/h 6초 내내 ${lo.toFixed(0)}~${hi.toFixed(0)}°`);
    assert.ok(Math.sign(c.heading) === -side, '꺾은 쪽으로 돎');
    if (kmh === 130) assert.ok(v1 > (kind === 'sled' ? 112 : 117) && v1 < 126, `${kind} 1초 뒤 시속 ${v1.toFixed(0)}km`);
  }
  // 핸들만큼: 반만 꺾으면 덜 빠지고, 가운데로 풀면 천천히 줄고, 반대로 꺾으면 반대쪽으로 넘어감. 안 꺾고 누르기만 하면 똑바로
  const at = (f, sec) => { const c = new Car(); c.reset(0, 0, 0, 0); c.u = 30; c.gear = 4; for (let i = 0; i < sec * 240; i++) c.step(1 / 240, { steer: f(i / 240), gas: 1, brake: 1 }, null); return Math.atan2(c.v, c.u) * 57.3; };
  const full = at(() => 1, 1.5), half = at(() => 0.4, 1.5), free = at((t) => (t < 1.5 ? 1 : 0), 1.7), gone = at((t) => (t < 1.5 ? 1 : 0), 4), flip = at((t) => (t < 1.5 ? 1 : -1), 2.5), none = at(() => 0, 1.5);
  assert.ok(half > 15 && half < full - 6, `반만 꺾음 ${half.toFixed(0)}° < ${full.toFixed(0)}°`); assert.ok(free > 15 && gone < 3, `풀면 ${free.toFixed(0)}° → ${gone.toFixed(1)}°`);
  assert.ok(flip < -28, `반대로 ${flip.toFixed(0)}°`); assert.ok(Math.abs(none) < 0.5, `안 꺾으면 ${none}`);
}
// v0.040 사용자 결정 "돌린 방향 유지" · v0.069 "현실처럼 조금만 원래 방향으로": 놓으면 역핸들을 꺾고 있어도 돌린 방향을 거의 지키고(각의 10%쯤만 되돌아옴), 가는 쪽이 차가 보는 쪽을 따라감
{
  for (const cs of [0, 1]) for (const [kmh, hbT] of [[60, 0.4], [60, 1.2], [100, 0.7], [150, 2]]) {
    const c = new Car(); c.reset(0, 0, 0, 0); c.u = kmh / 3.6; c.gear = 3;
    let rel = 0, b0 = 0, peak = -1e9;
    const N = Math.round((hbT + 0.5) * 240);
    for (let i = 0; i < N; i++) { const on = i < hbT * 240; if (!on && !rel) { rel = c.heading; b0 = slip(c); } c.step(1 / 240, { steer: on ? -1 : cs, gas: 1, brake: on ? 1 : 0 }, null); peak = Math.max(peak, c.heading); }
    const back = (peak - c.heading) * 57.3;
    assert.ok(back < 0.16 * b0 + 1, `${kmh}km/h ${hbT}초 핸들 ${cs}: ${b0.toFixed(0)}°에서 ${back.toFixed(1)}° 되돌아옴`); assert.ok(c.heading > rel - 0.1, '돌린 방향 그대로'); assert.ok(slip(c) < 5, `가는 쪽이 따라감 ${slip(c).toFixed(1)}°`);
  }
}
// v0.209 길에서: 커브 앞에서 일찍·늦게 눌러도 벽에 안 박음 (핸들을 풀면서 놓으면 앞길 쪽으로 섬)
{
  const N = 720, R = 40, t = { open: false, wallHalf: 6, roadHalf: 4.5, seg: 1, count: N, length: N, x: [], y: [], tx: [], ty: [], wallAt: () => 6, surface: () => 0, gripAt: () => 1 }; // 곧은 길 300m → 반지름 40m로 90° 왼쪽 → 곧은 길
  let x = 0, y = 0, h = 0; for (let i = 0; i < N; i++) { t.x.push(x); t.y.push(y); t.tx.push(Math.cos(h)); t.ty.push(Math.sin(h)); x += Math.cos(h); y += Math.sin(h); if (i >= 300 && i < 300 + Math.round(R * Math.PI / 2)) h += 1 / R; }
  t.closest = (px, py, hint, z, q = {}) => { let b = 1e9, k = 0; for (let i = Math.max(0, hint - 12); i < Math.min(N, hint + 12); i++) { const d = (t.x[i] - px) ** 2 + (t.y[i] - py) ** 2; if (d < b) { b = d; k = i; } } return Object.assign(q, { i: k, s: k, tx: t.tx[k], ty: t.ty[k], nx: -t.ty[k], ny: t.tx[k], cx: t.x[k], cy: t.y[k], z: 0, gz: 0, d: -(px - t.x[k]) * t.ty[k] + (py - t.y[k]) * t.tx[k] }); };
  for (const kmh of [70, 85, 100]) for (const early of [-6, 0, 8]) for (const late of [-0.15, 0, 0.2]) {
    const c = new Car(); c.reset(t.x[260], t.y[260], 0, 0); c.hint = 260; c.collide = () => {}; c.u = kmh / 3.6; c.gear = 3; let mx = 0, on = false, off = 0;
    for (let i = 0; i < 6 * 240 && c.hint < 420; i++) {
      const V = Math.hypot(c.u, c.v), j = Math.min(N - 1, Math.round(c.hint + 9 + 0.5 * V)), e = Math.atan2(t.y[j] - c.y, t.x[j] - c.x) - c.heading - 0.6 * Math.atan2(c.v, c.u), st = Math.max(-1, Math.min(1, -2.6 * e));
      if (c.hint > 296 - early && !off) on = true; if (on && c.hint > 300 + 63 - V * 0.45 + late * V) { on = false; off = 1; }
      c.step(1 / 240, { steer: st, gas: 1, brake: on ? 1 : 0 }, t); mx = Math.max(mx, Math.abs(c.trackD));
    }
    assert.ok(mx < 3.4, `${kmh}km/h ${early}m 일찍 ${late}초 늦게: 가운데에서 ${mx.toFixed(1)}m`);
  }
  // 핸들을 끝까지 꺾은 채 누르고만 있어도(키보드 초보) 안쪽 벽에 안 박고 따라감
  for (const [kmh, from] of [[60, 298], [60, 304], [80, 298], [80, 304], [100, 298]]) {
    const c = new Car(); c.reset(t.x[270], t.y[270], 0, 0); c.hint = 270; c.collide = () => {}; c.u = kmh / 3.6; c.gear = 3; let mx = 0;
    for (let i = 0; i < 6 * 240 && c.hint < 358; i++) { const on = c.hint > from; c.step(1 / 240, { steer: on ? -1 : 0, gas: 1, brake: on ? 1 : 0 }, t); mx = Math.max(mx, Math.abs(c.trackD)); }
    assert.ok(mx < 4.2, `${kmh}km/h ${from}m부터 꾹: ${mx.toFixed(1)}m`);
  }
}
// v0.043 사용자 요청 "급 브레이크해도 사이드 브레이크처럼 자국남게": 꽉 밟으면 자국 세기가 생기고, 살살 밟거나 사이드·느릴 땐 안 생김
{
  const brk = (abs, b, kmh = 100) => {
    const c = new Car(); c.reset(0, 0, 0, 0); c.abs = abs; c.u = kmh / 3.6; c.gear = 3;
    let mx = 0;
    for (let i = 0; i < 120; i++) { c.step(1 / 240, { steer: 0, gas: 0, brake: b }, null); mx = Math.max(mx, c.brkSkid); }
    return mx;
  };
  assert.ok(brk(true, 1) > 0.5, `ABS 꽉 ${brk(true, 1)}`);
  assert.ok(brk(false, 1) > 0.8, `사람 차 꽉 ${brk(false, 1)}`);
  assert.equal(brk(true, 0.4), 0, '살살 밟으면 자국 없음');
  assert.equal(brk(true, 1, 15), 0, '느리면 자국 없음');
  const h = new Car(); h.reset(0, 0, 0, 0); h.u = 80 / 3.6; h.gear = 3;
  for (let i = 0; i < 60; i++) h.step(1 / 240, { steer: 0, gas: 1, brake: 1 }, null);
  assert.equal(h.brkSkid, 0, '사이드는 따로 (뒷바퀴 자국)');
}
console.log('car brake·draft·drift·brake marks ok');

// (v0.048) 부스트: 가속 두 번 누름 알아보기 · 힘 1.5배 · 최고 속도 +25km/h 안팎 · 게이지 (가득 3.5초 · 새로 켜려면 6% · 드리프트·슬립스트림으로 참)
{
  const { boostTap, tapState, BOOST } = await import('../js/car.js');
  const seq = (ev) => { const s = tapState(); let last = false; for (const [d, t] of ev) last = boostTap(s, d, t); return last; };
  assert.equal(seq([[true, 0], [false, 0.12], [true, 0.3]]), true, '짧게 두 번 → 부스트');
  assert.equal(seq([[true, 0], [false, 0.5], [true, 0.6]]), false, '첫 번째를 길게 누르면 아님');
  assert.equal(seq([[true, 0], [false, 0.1], [true, 0.5]]), false, '뗀 뒤 늦게 누르면 아님');
  assert.equal(seq([[true, 0], [false, 0.1], [true, 0.2], [false, 0.9]]), false, '떼면 끝');
  // (v0.050) 화면 페달 떨림: flick초 안에 다시 붙으면 계속 누른 걸로 — 꾹 누르다 떨려도 안 켜지고, 켜진 부스트는 안 끊김. 키보드(flick 0)는 빠른 두 번도 됨
  assert.equal(seq([[true, 0], [false, 1.0], [true, 1.03]]), false, '꾹 누르다 떨림 → 부스트 아님');
  assert.equal(seq([[true, 0], [false, 0.1], [true, 0.13], [false, 0.2], [true, 0.6]]), false, '떨림은 두 번 누름이 아님');
  assert.equal(seq([[true, 0], [false, 0.1], [true, 0.25], [false, 1.0], [true, 1.03]]), true, '부스트 중 떨림 → 그대로');
  { const s = tapState(); boostTap(s, true, 0, 0); boostTap(s, false, 0.08, 0); assert.equal(boostTap(s, true, 0.12, 0), true, '키보드: 빠르게 두 번'); }
  const flat = { open: true, closest: (x, y, h, z, q) => { q = q || {}; q.i = 0; q.d = 0; q.s = x; q.z = 0; q.gz = 0; q.tx = 1; q.ty = 0; q.nx = 0; q.ny = 1; return q; }, surface: () => 0, wallHalf: 99, roadHalf: 6 };
  const top = (boost) => { const c = new Car(); c.reset(0, 0, 0, 0); c.abs = false; for (let t = 0; t < 80; t += 1 / 240) { if (boost) c.boost.g = 1; c.step(1 / 240, { steer: 0, gas: 1, brake: 0, boost }, flat); } return c.kmh; };
  const t0 = top(false), t1 = top(true);
  assert.ok(t1 - t0 > 18 && t1 - t0 < 35, `부스트 최고 속도 +${(t1 - t0).toFixed(1)}km/h`);
  const c = new Car(); c.reset(0, 0, 0, 0); c.u = 30; c.boost.g = 1;
  let on = 0;
  for (let t = 0; t < 6; t += 1 / 240) { c.step(1 / 240, { steer: 0, gas: 1, brake: 0, boost: true }, flat); if (c.boost.on) on += 1 / 240; }
  assert.ok(Math.abs(on - BOOST.dur) < 0.4, `가득 찬 게이지 ${on.toFixed(2)}초`);
  // (v0.050 사용자 요청) 다 써서 끊기면 누른 채로는 다시 안 켜짐: 게이지가 차도 그대로 → 떼고 다시 두 번 눌러야
  const st = (boost, brake = 0, hold = false) => c.step(1 / 240, { steer: 0, gas: 1, brake, boost, hold }, flat);
  c.boost.g = 0.5; for (let i = 0; i < 240; i++) st(true);
  assert.ok(!c.boost.on, '끊긴 뒤 누른 채로 게이지가 차도 안 켜짐');
  st(false); st(true);
  assert.ok(c.boost.on, '떼고 다시 두 번 누르면 켜짐');
  st(true, 1); st(true);
  assert.ok(!c.boost.on, '브레이크로 끊겨도 누른 채로는 안 켜짐');
  st(false); c.boost.g = BOOST.min * 0.5; st(true);
  assert.ok(!c.boost.on, '조금 남으면 새로 못 켬');
  c.boost.g = 0.5; st(true);
  assert.ok(!c.boost.on, '두 번 누른 순간 못 켰으면 차도 안 켜짐');
  st(false); st(true, 1);
  assert.ok(!c.boost.on, '브레이크(사이드)면 안 켬');
  st(false); st(true, 0, true); st(true);
  assert.ok(!c.boost.on, '출발 전(멈춤)에 두 번 누른 건 출발해도 안 켜짐');
  // 드리프트로 참: 옆으로 30° 초속 25m 1초 → (30−8)×25×0.05×0.0025 ≈ +7% (+ 시간 1.5%)
  const d = new Car(); d.reset(0, 0, 0, 0); d.boost.g = 0;
  const a = (30 * Math.PI) / 180;
  for (let t = 0; t < 1; t += 1 / 240) { d.u = 25 * Math.cos(a); d.v = 25 * Math.sin(a); d.r = 0; d._boost(1 / 240, false, false, 25); }
  assert.ok(d.boost.g > 0.07 && d.boost.g < 0.11, `드리프트로 ${d.boost.g.toFixed(3)}`);
  console.log(`boost ok: 최고 속도 ${t0.toFixed(0)} → ${t1.toFixed(0)}km/h, 가득 ${on.toFixed(1)}초`);
}
