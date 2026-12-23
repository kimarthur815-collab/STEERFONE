// (v0.142) 루돌프 썰매: 하늘 날기(v0.152 꾹 눌러서 · 높이·시간·게이지·차 위로 지나감·가드레일·나무 위로·끊긴 자리 건너기) · 온라인 · AI — node tests/sled.test.mjs
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Car, SLED, collideCars } from '../js/car.js';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { packCar, applyCar, proxyStep } from '../js/online.js';
import { TOW, towView } from '../js/sled/tow.js';

const dt = 1 / 240, GO = { steer: 0, gas: 1, brake: 0 }, tr = new Track(), T = buildTerrain(tr);
tr.rails = new Rails(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const line = racingLine(tr), plan = speedPlan(tr, line), mk = (k) => { const c = new Car(); c.kind = k; return c; };
const put = (c, s, kmh, d = 0) => { const i = ((Math.round(s / tr.seg) % tr.count) + tr.count) % tr.count; c.reset(tr.x[i] - tr.ty[i] * d, tr.y[i] + tr.tx[i] * d, Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.trackS = tr.s[i]; c.u = kmh / 3.6; c.gear = 4; };
{ // 1) 앞차 위로 날아 지나감 — 안 부딪히고, (v0.152) 꾹 누른 만큼 날고 그만큼 게이지가 닳고, 떼면 정해진 시간 뒤 길에 내려앉음
  const c = mk('sled'), o = mk('sport'), dr = new Driver(c, tr, line, plan, { level: 'easy' }), S0 = 700; put(c, S0, 110); put(o, S0 + 24, 60); c.boost.g = 0.8; let top = 0, hit = 0, air = 0, u = 0, g1 = 0; const H = 2.3;
  for (let t = 0; t < 6; t += dt) { const i = dr.control(0, []); c.step(dt, { ...i, boost: t < H }, tr); if (t < H) g1 = c.boost.g; o.step(dt, { steer: 0, gas: 0.2, brake: 0 }, tr); hit = Math.max(hit, collideCars(c, o)); top = Math.max(top, c.z - tr.z[c.hint]); if (c.sky > 0) air += dt; if (t < 3) u = c.trackS - o.trackS; }
  assert.equal(hit, 0); assert.ok(top > SLED.h - 0.1 && top < SLED.h + 0.3, `높이 ${top}`); assert.ok(Math.abs(air - (H + SLED.cruise + SLED.down)) < 0.05, `시간 ${air}`); assert.ok(Math.abs(g1 - (0.8 - SLED.start - SLED.drain * (H - SLED.up))) < 0.02, `게이지 ${g1}`); assert.ok(u > 3, '앞지름'); assert.ok(Math.abs(c.z - tr.z[c.hint]) < 0.4 && !c.out); assert.equal(c.soars, 1);
  const q = mk('sled'); put(q, 700, 100); q.boost.g = 1; let qa = 0; for (let t = 0; t < 4; t += dt) { q.step(dt, { ...GO, boost: t < 0.05 }, tr); if (q.sky > 0) qa += dt; } // 살짝 누르면 가장 짧게
  q.boost.g = 1; q.boost.reqWas = false; let qb = 0; for (let t = 0; t < 9; t += dt) { q.step(dt, { ...GO, boost: true }, tr); if (q.sky > 0) qb += dt; } // 꾹 누르고 있으면 게이지를 다 쓰고 내려옴 (다시 안 뜸)
  assert.ok(Math.abs(qa - SLED.dur) < 0.05 && Math.abs(qb - (SLED.up + (1 - SLED.start) / SLED.drain + SLED.cruise + SLED.down)) < 0.1 && q.soars === 2, `${qa} ${qb} ${q.soars}`);
  console.log(`날기: 높이 ${top.toFixed(1)}m · ${H}초 누르면 ${air.toFixed(1)}초 · 앞차보다 ${u.toFixed(0)}m 앞 · 살짝 ${qa.toFixed(1)}초 · 가득 찬 게이지로 ${qb.toFixed(1)}초`);
}
{ // 2) (v0.144) 나는 동안 가드레일을 넘어 코스 밖으로 — 안 닳고, 가드레일 멀쩡하고, 내려앉으면 맵 밖 운전. 거기서 다시 날아올라 돌아올 수도 있음
  tr.rails.reset(); const nb = () => [...tr.rails.broken[0], ...tr.rails.broken[1]].filter(Boolean).length, b0 = nb(), c = mk('sled'); c.autoReturn = false; put(c, 700, 100); c.boost.g = 1; c.step(dt, { ...GO, boost: true }, tr); for (let t = 0; t < 0.8; t += dt) c.step(dt, { ...GO, boost: true }, tr); const hp = c.dmg.hp; let far = 0, low = 1e9, t = 0;
  for (; t < 8 && !c.out; t += dt) { c.step(dt, { steer: t < 0.7 ? 0.6 : 0, gas: 1, brake: 0, boost: t < 2.4 }, tr); far = Math.max(far, Math.abs(c.trackD)); if (c.sky > 0.95) low = Math.min(low, c.z - T.heightAt(c.x, c.y)); }
  for (let k = 0; k < 2; k += dt) c.step(dt, { steer: 0, gas: 0.3, brake: 0 }, tr); assert.ok(far > tr.wallHalf + 8 && low > 2.5, `밖 ${far} 높이 ${low}`); assert.equal(c.dmg.hp, hp); assert.equal(nb(), b0); assert.ok(c.out && c.out.upright);
  console.log(`가드레일 넘기: 코스에서 ${far.toFixed(0)}m 밖 · 땅에서 가장 낮을 때 ${low.toFixed(1)}m`);
  c.boost.g = 1; c.boost.reqWas = false; c.step(dt, { ...GO, boost: true }, tr); for (let k = 0; k < 1.5; k += dt) c.step(dt, { ...GO, boost: true }, tr); assert.ok(c.sky > 0.9 && !c.out && c.z - T.heightAt(c.x, c.y) > 2.5, '맵 밖에서 날아오름');
}
{ // 2-2) (v0.144) 겨울 산장: 나무·집 위로 넘어감 (안 닿고, 안 막힌 자리에 내려앉음) · AI는 코스 안에서만
  const { winterDef, winterProps } = await import('../js/winter.js'), { Obstacles } = await import('../js/obstacles.js'), w = new Track(winterDef()), TW = buildTerrain(w, w.terrainOpts), ob = (w.obstacles = new Obstacles()), P = winterProps(w, TW.roadDist, TW.heightAt);
  w.groundAt = TW.heightAt; w.ground = makeGround(w, TW); w.rails = new Rails(w); for (const p of P.solids) ob.add(p.x, p.y, p.r, TW.heightAt(p.x, p.y) - 0.5, p.h + 0.5);
  let n = 0, over = 0, touch = 0, bad = 0, vz = 0, az = 0, hurt = 0, dur = 0, top = 0;
  for (let s = 0; s < w.length; s += 45) for (const st of [-0.5, 0.5]) {
    const c = mk('sled'), i = Math.round(s / w.seg) % w.count; c.autoReturn = false; c.reset(w.x[i], w.y[i], Math.atan2(w.ty[i], w.tx[i]), w.z[i]); c.hint = i; c.u = 28; c.gear = 4; c.boost.g = 1; c.step(dt, { ...GO, boost: true }, w); let t = 0, z = c.z, pv = 0, h = new Set(); const hp = c.dmg.hp;
    for (; t < 9 && c.skyT > 0; t += dt) { c.step(dt, { steer: t > 0.6 && t < 1.2 ? st : 0, gas: 0.6, brake: 0, boost: t < 2.4 }, w); const v = (c.z - z) / dt; z = c.z; if (t > 0.1 && c.skyT > 0) { vz = Math.max(vz, Math.abs(v)); } pv = v;
      for (const o of ob.near(c.x, c.y, 1)) { h.add(o); if (c.z < o.z + o.h - 0.3) touch++; } top = Math.max(top, c.z - TW.heightAt(c.x, c.y)); }
    n++; over += h.size; dur = Math.max(dur, t); if (ob.near(c.x, c.y, 1).length) bad++; for (let k = 0; k < 2; k += dt) c.step(dt, { steer: 0, gas: 0, brake: 0.5 }, w); if (c.dmg.hp < hp - 1e-9) hurt++;
  }
  console.log(`겨울 산장 ${n}번 날기: 넘은 것 ${over} · 스친 스텝 ${touch} · 막힌 자리에 내림 ${bad} · 닳음 ${hurt} · 가장 빨리 오르내림 ${vz.toFixed(0)}m/s · 길게 ${dur.toFixed(1)}초 · 높이 ${top.toFixed(0)}m`);
  assert.ok(over > 20 && touch < over * 3 && bad <= 2);
  const a = mk('sled'); a.autoReturn = true; a.reset(w.x[300], w.y[300], Math.atan2(w.ty[300], w.tx[300]), w.z[300]); a.hint = 300; a.u = 28; a.gear = 4; a.boost.g = 1; a.step(dt, { ...GO, boost: true }, w); for (let t = 0; t < 3; t += dt) { a.step(dt, { steer: 0.5, gas: 1, brake: 0, boost: true }, w); assert.ok(!a.out && Math.abs(a.trackD) < w.wallAt(a.hint) + 0.6); }
}
{ // 3) 점프대 끊긴 자리도 날아서 건넘 (느려도)
  const c = mk('sled'), dr = new Driver(c, tr, line, plan, { level: 'easy' }); put(c, tr.gap[0] - 30, 60); c.boost.g = 1; let fell = false;
  for (let t = 0; t < 6; t += dt) { const i = dr.control(0, []); c.step(dt, { steer: i.steer, gas: c.u < 17 ? 1 : 0, brake: 0, boost: t < 1.5 }, tr); if (c.out) fell = true; } assert.ok(!fell && c.trackS > tr.gap[1], `${fell} ${c.trackS}`);
}
{ // 4) 게이지가 모자라면 안 날고, 다른 탈것은 그대로 · 온라인
  const c = mk('sled'); put(c, 700, 90); c.boost.g = 0.1; c.step(dt, { ...GO, boost: true }, tr); assert.equal(c.sky, 0);
  c.boost.reqWas = false; c.boost.g = 1; c.step(dt, { ...GO, boost: true }, tr); for (let t = 0; t < 1.5; t += dt) c.step(dt, { ...GO, boost: true }, tr); const n = mk('sled'); n.remote = true; applyCar(n, JSON.parse(JSON.stringify(packCar(c, null)))); for (let t = 0; t < 1; t += dt) proxyStep(n, dt, tr); assert.ok(n.sky > 0.9);
}
{ // 5) AI: 혼자 한 바퀴 + 앞이 막히면 날아감
  const c = mk('sled'), dr = new Driver(c, tr, line, plan); put(c, tr.length - 20, 0); let t = 0, ok = false, dn = 0; for (; t < 130; t += dt) { c.step(dt, dr.control(0, []), tr); dr.watchdog(dt, t); if (c.out) dn += dt; if (t > 20 && c.trackS < 30) { ok = true; break; } } assert.ok(ok && dn < 6, `${t} ${dn}`); console.log(`AI 한 바퀴 ${t.toFixed(1)}초`);
  const d = mk('sled'), o = mk('sport'), d2 = new Driver(d, tr, line, plan); put(d, 600, 100); put(o, 622, 50, line[Math.round(622 / tr.seg)]); d.boost.g = 0.9; for (let k = 0; k < 4; k += dt) { const q = [d, o]; d.step(dt, d2.control(0, q), tr); o.step(dt, { steer: 0, gas: 0.1, brake: 0 }, tr); collideCars(d, o); } assert.ok(d.soars >= 1, 'AI가 날아감');
}
{ // 6) (v0.149) 헐렁한 줄: 썰매는 루돌프 뒤에 줄로 매여 따로 — 늘어지면 힘 없음, 당기면 루돌프도 끌림(더 늦게 붙음), 꺾으면 썰매가 흔들리다 잦아듦, 온라인 남의 썰매도 줄 자리
  const hd = (c) => Math.hypot(c.tow.hx - (c.tow.x + Math.cos(c.tow.h) * TOW.hook), c.tow.hy - (c.tow.y + Math.sin(c.tow.h) * TOW.hook));
  const c = mk('sled'); put(c, 700, 0); c.step(dt, { steer: 0, gas: 0, brake: 1 }, tr); assert.ok(c.tow && c.tow.ten === 0 && hd(c) < TOW.len, '처음엔 늘어짐');
  let maxT = 0; for (let t = 0; t < 3; t += dt) { c.step(dt, GO, tr); maxT = Math.max(maxT, c.tow.ten); if (t > 0.5) assert.ok(hd(c) < TOW.len + TOW.max / TOW.k + 0.05, `줄이 너무 늘어남 ${hd(c)}`); }
  const s0 = mk('sled'); s0.step = (a, b, d) => s0._step(a, b, d); put(s0, 700, 0); for (let t = 0; t < 3; t += dt) s0.step(dt, GO, tr); // 줄 없는 같은 몸
  const u3 = c.u; assert.ok(maxT > 500 && u3 < s0.u - 0.05, `끌림 ${maxT} ${u3} ${s0.u}`);
  const v = {}; towView(c, v); assert.ok(v.tdx < -(TOW.deer + TOW.hook) && Math.abs(v.tdy) < 0.5, `자리 ${v.tdx} ${v.tdy}`);
  put(c, 1150, 70); c.tow = null; for (let t = 0; t < 1; t += dt) c.step(dt, { steer: 0, gas: 0.5, brake: 0 }, tr); let sw = 0, late = 0; // (곧은 길, 점프대 앞)
  for (let t = 0; t < 1.3; t += dt) { c.step(dt, { steer: t < 0.4 ? 0.4 : 0, gas: 0.5, brake: 0 }, tr); const a = Math.abs(Math.atan2(Math.sin(c.tow.h - c.heading), Math.cos(c.tow.h - c.heading))); sw = Math.max(sw, a); if (t > 1) late = Math.max(late, a); } // (v0.206 가드레일에 닿기 전까지만 — 예전엔 1.4초에 닿아 다시 흔들린 것까지 쟀음)
  assert.ok(sw > 0.05 && late < sw * 0.5, `흔들림 ${sw} → ${late}`);
  const n = mk('sled'); n.remote = true; applyCar(n, JSON.parse(JSON.stringify(packCar(c, null)))); for (let t = 0; t < 1; t += dt) proxyStep(n, dt, tr); assert.ok(n.tow && hd(n) < TOW.len + 0.5, '온라인 줄');
  console.log(`줄: 출발 때 가장 센 장력 ${(maxT / 1000).toFixed(1)}kN · 3초 뒤 ${(u3 * 3.6).toFixed(1)}km/h (줄 없으면 ${(s0.u * 3.6).toFixed(1)}) · 꺾을 때 썰매 각 ${(sw * 57.3).toFixed(0)}° → ${(late * 57.3).toFixed(0)}°`);
}
console.log('썰매 테스트 통과');
