// (v0.116) 사막 협곡 맵: 코스 모양 · 땅 맞춤 · 지름길 가드레일 구멍 · 점프 · AI 한 바퀴 — node tests/desert.test.mjs
import assert from 'node:assert/strict';
import { Car } from '../js/car.js';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround, KIND } from '../js/terrain.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { DESERT, desertDef, desertBase, desertProps, washDist, PROP_SIZE } from '../js/desert.js';
import { MAPS } from '../js/maps.js';

const def = desertDef();
const tr = new Track(def);
tr.rails = new Rails(tr);
const T = buildTerrain(tr, tr.terrainOpts);
tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);

// 1) 맵 목록에 있고, 코스 길이·굽이·오르막
{
  assert.equal(MAPS.desert.def, desertDef);
  assert.ok(tr.desert && !tr.open && !tr.edge, '가드레일 있는 길 (서킷 아님)');
  assert.ok(tr.length > 2600 && tr.length < 3000, `길이 ${tr.length.toFixed(0)}m`);
  let zMin = Infinity, zMax = -Infinity;
  for (let i = 0; i < tr.count; i++) { zMin = Math.min(zMin, tr.z[i]); zMax = Math.max(zMax, tr.z[i]); }
  assert.ok(zMax - zMin > 40, `협곡 바닥 → 절벽 위 ${(zMax - zMin).toFixed(0)}m`);
  // 가장 급한 굽이 반지름 (앞뒤 6m 접선)
  let minR = Infinity;
  for (let i = 0; i < tr.count; i++) {
    const a = (i - 6 + tr.count) % tr.count, b = (i + 6) % tr.count;
    const da = Math.abs(Math.atan2(tr.tx[a] * tr.ty[b] - tr.ty[a] * tr.tx[b], tr.tx[a] * tr.tx[b] + tr.ty[a] * tr.ty[b]));
    if (da > 1e-6) minR = Math.min(minR, (12 * tr.seg) / da);
  }
  assert.ok(minR > 25, `가장 급한 굽이 반지름 ${minR.toFixed(1)}m`);
  // 오르막·내리막 (점프대 둘레 빼고) 15% 밑
  let grade = 0;
  for (let i = 0; i < tr.count; i++) {
    const d = Math.abs(tr.s[i] - tr.jump.s);
    if (d < 70 || tr.bridge[i]) continue;
    grade = Math.max(grade, Math.abs(tr.gz[i]));
  }
  assert.ok(grade < 0.15, `가장 급한 비탈 ${(grade * 100).toFixed(1)}%`);
}
// 2) 도로가 땅에 묻히지 않음, 땅은 도로를 따라 (다리 아닌 곳)
{
  let worst = -Infinity;
  for (let i = 0; i < tr.count; i++) if (!tr.bridge[i]) worst = Math.max(worst, T.heightAt(tr.x[i], tr.y[i]) - tr.z[i]);
  assert.ok(worst < 0.05, `도로가 ${worst.toFixed(2)}m 묻힘`);
}
// 3) 협곡: 바닥은 낮고 벽 위는 높고, 그 뒤로 2단 절벽 (멀리서 보이는 깊이)
{
  assert.ok(Math.abs(desertBase(-150, 0) - DESERT.floor) < 2, '협곡 바닥');
  assert.ok(desertBase(-150, 260) > DESERT.rim - 4, '북쪽 절벽 위');
  assert.ok(desertBase(-150, 450) > DESERT.rim + 50, '북쪽 2단 절벽');
  assert.ok(desertBase(-150, -330) > DESERT.rim + 50, '남쪽 2단 절벽');
}
// 4) 지름길: 마른 강바닥 두 끝에서 왼쪽 가드레일만 끊김, 강바닥은 흙(모래보다 덜 느림)
{
  assert.equal(tr.railGaps.length, 2);
  for (const g of tr.railGaps) {
    assert.equal(g.side, 0);
    const k = Math.floor(((g.s0 + g.s1) / 2) / tr.rails.len);
    assert.ok(tr.rails.isGone(0, k) && !tr.rails.isGone(1, k), '왼쪽만 구멍');
  }
  const [ax, ay] = DESERT.wash.a, [bx, by] = DESERT.wash.b, mx = (ax + bx) / 2, my = (ay + by) / 2;
  assert.ok(washDist(mx, my) < 1);
  assert.equal(def.terrain.kindOf(mx, my, T.heightAt(mx, my)), KIND.grass, '강바닥 = 흙');
  assert.equal(def.terrain.kindOf(-150, 40, DESERT.floor), KIND.sand, '협곡 바닥 = 모래');
  // 강바닥 지름길이 도로보다 짧음
  const sa = tr.railGaps[0].s0, sb = tr.railGaps[1].s1;
  assert.ok(Math.hypot(bx - ax, by - ay) < (sb - sa) * 0.8, '지름길이 짧음');
}
// 5) 점프: 절벽 위 곧은 길 끝, 틈 밑은 옆 협곡 (한참 아래 맨땅)
{
  const [g0, g1] = tr.gap;
  assert.ok(g1 - g0 > 30, `틈 ${(g1 - g0).toFixed(0)}m`);
  const m = Math.round((g0 + (g1 - g0) / 2) / tr.seg), g = {};
  const q = tr.ground.near(tr.x[m], tr.y[m], tr.z[m], m, {});
  const p = tr.ground.at(tr.x[m], tr.y[m], q, g, tr.z[m]);
  assert.notEqual(p.kind, KIND.road, '틈엔 도로 없음');
  assert.ok(p.h < tr.z[m] - 20, `틈 밑 ${(tr.z[m] - p.h).toFixed(0)}m 아래`);
}
// 6) 소품: 길·강바닥을 막지 않음, 크기 표가 다 있음
{
  const list = desertProps(tr, (x, y) => T.roadDist(x, y), (x, y) => T.heightAt(x, y));
  assert.ok(list.length > 200);
  for (const p of list) {
    const S = PROP_SIZE[p.kind];
    assert.ok(S, p.kind);
    if (S.solid) assert.ok(T.roadDist(p.x, p.y) > tr.wallHalf + S.r * S.h * p.s * 0.5, `${p.kind}가 길에 너무 가까움`);
    assert.ok(washDist(p.x, p.y) > DESERT.wash.half, `${p.kind}가 강바닥 위`);
  }
}
// 7) AI가 한 바퀴를 돎 (점프 넘고, 맵 밖으로 안 나가고)
{
  const line = racingLine(tr), plan = speedPlan(tr, line), dt = 1 / 120;
  for (const level of ['easy', 'hard']) {
    const c = new Car(); c.autoReturn = true;
    const drv = new Driver(c, tr, line, plan, { level, seed: 5 });
    c.reset(tr.x[0], tr.y[0], Math.atan2(tr.ty[0], tr.tx[0]), tr.z[0]); c.hint = 0;
    let dist = 0, lastS = 0, fell = 0, t = 0;
    for (; t < 260 && dist < tr.length + 20; t += dt) {
      const was = c.out && c.out.fell;
      c.step(dt, drv.control(t, [c]), tr);
      if (c.out && c.out.fell && !was) fell++;
      let ds = c.trackS - lastS; if (ds < -tr.length / 2) ds += tr.length; if (ds > tr.length / 2) ds -= tr.length;
      dist += ds; lastS = c.trackS;
    }
    assert.ok(dist >= tr.length, `${level}: 한 바퀴 (${dist.toFixed(0)}m, ${t.toFixed(0)}초)`);
    assert.equal(fell, 0, `${level}: 점프 틈에 안 떨어짐`);
    console.log(`  AI ${level}: 한 바퀴 ${t.toFixed(1)}초`);
  }
}

console.log('desert ok');
