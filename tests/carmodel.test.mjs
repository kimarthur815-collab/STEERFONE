// 차 모양(그물) 시험: 숫자가 다 정상인지, 등급별 삼각형 수, 좌우 대칭, 부품 번호, 차 크기가 물리 충돌 상자와 맞는지
import assert from 'node:assert/strict';
import { buildCarMesh, LEVELS } from '../js/carmodel/car.js';
import { PARTS, PART, mirrorPartId } from '../js/carmodel/partlist.js';
import { CAR_DIM } from '../js/carmodel/layout.js';
import { CAR } from '../js/car.js';

// 치수가 물리와 같은지
assert.equal(CAR_DIM.axleF, -CAR.a);
assert.equal(CAR_DIM.axleR, CAR.b);
assert.equal(CAR_DIM.wheelR, CAR.wheelRadius);
assert.equal(CAR_DIM.zRear - CAR_DIM.zFront, CAR.halfLength * 2);

// 부품: 거울 짝이 서로를 가리킴
for (let i = 0; i < PARTS.length; i++) assert.equal(mirrorPartId(mirrorPartId(i)), i);
assert.equal(PARTS[mirrorPartId(PART.door_r)].name, 'door_l');
assert.equal(PARTS[mirrorPartId(PART.wheel_fr)].name, 'wheel_fl');
assert.equal(PARTS[mirrorPartId(PART.hood)].name, 'hood');

const budget = { high: 200000, mid: 100000, low: 65000, far: 25000, fp: 80000 };
for (const level of Object.keys(LEVELS)) {
  const { groups, stats } = buildCarMesh({ level });
  assert.ok(stats.tris < budget[level], `${level}: 삼각형 ${stats.tris} > ${budget[level]}`);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity, sumX = 0, n = 0, mirrorW = 0;
  for (const [mat, g] of Object.entries(groups)) {
    for (const v of g.position) assert.ok(Number.isFinite(v), `${level} ${mat}: 숫자 아님`);
    for (let i = 0; i < g.count; i++) {
      const nl = Math.hypot(g.normal[i * 3], g.normal[i * 3 + 1], g.normal[i * 3 + 2]);
      assert.ok(Math.abs(nl - 1) < 1e-3, `${level} ${mat}: 법선 길이 ${nl}`);
      assert.ok(g.part[i] < PARTS.length, `${level} ${mat}: 부품 번호`);
    }
    for (const k of g.index) assert.ok(k < g.count, `${level} ${mat}: 삼각형 번호`);
    if (mat === 'interior') continue; // 실내는 운전석이 왼쪽 (비대칭)
    const symm = ['paint', 'carbon', 'glass', 'tire', 'rim'].includes(mat); // 급유구·와이퍼 등 한쪽에만 있는 것 빼고
    const mirrors = new Set([PART.mirror_r, PART.mirror_l]);
    const cockpit = new Set([PART.interior, PART.steer, PART.driver_head, PART.driver_arms]); // 운전석은 왼쪽 (비대칭)
    for (let i = 0; i < g.count; i++) {
      const x = g.position[i * 3], y = g.position[i * 3 + 1], z = g.position[i * 3 + 2];
      if (symm && !cockpit.has(g.part[i])) { sumX += x; n++; }
      if (mirrors.has(g.part[i])) { mirrorW = Math.max(mirrorW, Math.abs(x)); continue; } // 거울은 몸통 밖으로 나옴
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
  }
  // 좌우 대칭 (실내 빼고), 크기: 길이 4.5m 안팎(스플리터·날개 조금 더), 폭 ≤ 2m, 높이 1.19~1.3m (날개·안테나)
  assert.ok(Math.abs(sumX / n) < 1e-3, `${level}: 좌우 대칭 아님 ${sumX / n}`);
  assert.ok(minZ > -2.35 && maxZ < 2.32, `${level}: 길이 ${minZ}..${maxZ}`);
  assert.ok(maxX - minX < 2.0, `${level}: 폭 ${maxX - minX}`);
  assert.ok(mirrorW < 1.06, `${level}: 거울 끝 ${mirrorW}`);
  assert.ok(minY >= 0 - 1e-6 && maxY < 1.32, `${level}: 높이 ${minY}..${maxY}`);
  // 바퀴가 땅에 닿음 (타이어 아래 끝 = 0)
  const tire = groups.tire;
  let tmin = Infinity;
  for (let i = 0; i < tire.count; i++) tmin = Math.min(tmin, tire.position[i * 3 + 1]);
  assert.ok(Math.abs(tmin) < 0.004, `${level}: 타이어 바닥 ${tmin}`);
  // 운전자 (v0.019): 아주 먼 단계 말고는 헬멧이 있고, 지붕 안쪽(약 1.2m)에서 충분히 아래 · 왼쪽 운전석 · 실내 부품에 붙음
  const helmet = groups.helmet;
  if (LEVELS[level].detail >= 1) {
    assert.ok(helmet && helmet.count > 0, `${level}: 헬멧 없음`);
    let hy = -Infinity, hx0 = Infinity, hx1 = -Infinity;
    for (let i = 0; i < helmet.count; i++) {
      hy = Math.max(hy, helmet.position[i * 3 + 1]);
      hx0 = Math.min(hx0, helmet.position[i * 3]); hx1 = Math.max(hx1, helmet.position[i * 3]);
      assert.equal(helmet.part[i], PART.driver_head, `${level}: 헬멧 부품 번호 (1인칭에서 숨김)`);
    }
    assert.ok(hy < 1.12, `${level}: 헬멧 꼭대기 ${hy}`);
    assert.ok(hx0 > -0.62 && hx1 < -0.12, `${level}: 헬멧 가로 ${hx0}..${hx1}`);
  } else assert.ok(!helmet, `${level}: 아주 먼 단계엔 운전자 없음`);
  // 핸들 (v0.021): 핸들·장갑은 steer 부품 (기둥 축으로 돎), 1인칭 단계는 실내를 자세히
  if (LEVELS[level].detail >= 1) {
    let nSteer = 0;
    for (const g of Object.values(groups)) for (let i = 0; i < g.count; i++) if (g.part[i] === PART.steer) nSteer++;
    assert.ok(nSteer > (LEVELS[level].detail >= 2 ? 3000 : 600), `${level}: 핸들 정점 ${nSteer}`);
  }
  console.log(`carmodel ${level}: ${stats.tris} 삼각형, ${Object.keys(groups).length} 재질`);
}
// v0.022 운전석 후보 (핸들 A·B, 룸미러 A·B): 1인칭 단계로 만들어지고, 숫자 정상, 핸들 부품, 글씨 그림, 삼각형 한도
for (const [wheel, mirror] of [['a', 'a'], ['b', 'b'], ['a', 'b'], ['b', 'a']]) {
  for (const level of ['fp', 'high', 'mid']) {
    const { groups, stats } = buildCarMesh({ level, style: { wheel, mirror } });
    const lim = { fp: 92000, high: 200000, mid: 100000 }[level];
    assert.ok(stats.tris < lim, `후보 ${wheel}${mirror} ${level}: 삼각형 ${stats.tris} > ${lim}`);
    let nSteer = 0;
    for (const [mat, g] of Object.entries(groups)) {
      for (const v of g.position) assert.ok(Number.isFinite(v), `후보 ${wheel}${mirror} ${level} ${mat}: 숫자 아님`);
      for (let i = 0; i < g.count; i++) {
        const nl = Math.hypot(g.normal[i * 3], g.normal[i * 3 + 1], g.normal[i * 3 + 2]);
        assert.ok(Math.abs(nl - 1) < 1e-3, `후보 ${wheel}${mirror} ${level} ${mat}: 법선 길이 ${nl}`);
        if (g.part[i] === PART.steer) nSteer++;
      }
    }
    assert.ok(nSteer > (LEVELS[level].detail >= 2 ? 6000 : 1000), `후보 ${wheel}${mirror} ${level}: 핸들 정점 ${nSteer}`);
    if (LEVELS[level].detail >= 2) assert.ok(groups.decal && groups.decal.count >= 32, `후보 ${wheel}${mirror} ${level}: 핸들 글씨`);
    if (level === 'fp') console.log(`carmodel 후보 핸들 ${wheel} 룸미러 ${mirror} fp: ${stats.tris} 삼각형`);
  }
}
console.log('carmodel ok');
