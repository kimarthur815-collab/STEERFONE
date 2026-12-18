// 차 모양(그물) 시험: 숫자가 다 정상인지, 등급별 삼각형 수, 좌우 대칭, 부품 번호, 차 크기가 물리 충돌 상자와 맞는지
import assert from 'node:assert/strict';
import { buildCarMesh, LEVELS } from '../js/carmodel/car.js';
import { PARTS, PART, mirrorPartId } from '../js/carmodel/partlist.js';
import { CAR_DIM, NAV_SCREEN, COCKPIT, WHEEL } from '../js/carmodel/layout.js';
import { DASH_PROF } from '../js/carmodel/cabin.js';
import { CAR } from '../js/car.js';

// 내비 화면 (v0.037 크게): 테 앞면이 대시보드에 안 묻히고 (1cm 넘게 떨어짐), 밑은 스위치 줄 위, 운전석 눈에서 핸들 테에 안 가림
{
  const N = NAV_SCREEN, norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const n = norm(N.n), u = norm(cross([0, 1, 0], n)), v = cross(n, u);
  const top = (z) => { // 대시보드 윗면 높이 (단면 z 범위 밖이면 없음)
    for (let k = 1; k < DASH_PROF.length; k++) { const [z0, y0] = DASH_PROF[k - 1], [z1, y1] = DASH_PROF[k]; if (z >= z0 && z <= z1) return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0); }
    return -Infinity;
  };
  const at = (a, b) => [0, 1, 2].map((k) => N.c[k] + u[k] * a * N.frame[0] / 2 + v[k] * b * N.frame[1] / 2);
  for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) {
    const p = at(i / 10 - 1, j / 10 - 1);
    assert.ok(p[1] - top(p[2]) > 0.01, `내비 화면이 대시보드에 묻힘 ${p.map((x) => x.toFixed(3))}`);
    assert.ok(p[1] > 0.665, `내비 화면이 스위치 줄을 가림 ${p[1].toFixed(3)}`);
  }
  const eye = COCKPIT.eye, w = COCKPIT.wheel;
  for (const b of [-1, 0, 1]) { // 왼쪽 끝 (아래·가운데·위)으로 가는 눈길이 핸들 면에서 테 바깥을 지남
    const p = at(-1, b), t = (eye[2] - w[2]) / (eye[2] - p[2]);
    const x = eye[0] + t * (p[0] - eye[0]), y = eye[1] + t * (p[1] - eye[1]);
    assert.ok(Math.hypot(x - w[0], y - w[1]) > WHEEL.rimR + WHEEL.gripR, `핸들 테가 내비를 가림 ${b}`);
  }
  assert.ok(N.size[0] >= 0.148 * 1.5, '내비 화면 크기');
}

// 부품 떨어진 자리 속 (v0.038): 엔진룸·트렁크 속은 부품이 다 붙어 있으면 몸통 안 (겉으로 안 삐져나옴)
{
  const { MeshBuilder } = await import('../js/carmodel/mesh.js');
  const { BodySurface } = await import('../js/carmodel/surface.js');
  const { internalsCenter, internalsFill } = await import('../js/carmodel/internals.js');
  const { noseZ, tailZ } = await import('../js/carmodel/layout.js');
  const S = new BodySurface(), mb = new MeshBuilder();
  internalsCenter(mb, S, 'high');
  internalsFill(mb, 'high', true); internalsFill(mb, 'high', false); // (v0.130 채운 속도)
  const secs = new Map();
  const section = (z) => { // 오른쪽 절반 단면 (위 가운데 → 아래 가운데)
    const k = Math.round(z * 100) / 100;
    if (!secs.has(k)) { const P = []; for (let t = 0; t <= 11.0001; t += 0.05) { const p = S.sec(k, t, [0, 0]); P.push([p[0], p[1]]); } secs.set(k, P); }
    return secs.get(k);
  };
  const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  let bad = 0, worst = '';
  for (const g of mb.groups.values()) {
    for (let i = 0; i < g.pos.length; i += 3) {
      const x = Math.abs(g.pos[i]), y = g.pos[i + 1], z = g.pos[i + 2];
      let ok;
      if (z < S.z1 + 0.01) ok = z > noseZ(x, y) + 0.01;
      else if (z > S.z2 - 0.01) ok = z < tailZ(x, y) - 0.01;
      else ok = inside(section(z), x + 0.008, y) && inside(section(z), x, y + 0.008); // 겉면에서 8mm 넘게 안쪽
      if (!ok) { bad++; worst = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`; if (process.env.SHOWBAD) console.log("bad", worst); }
    }
  }
  assert.equal(bad, 0, `엔진룸·트렁크 속이 몸통 밖으로 (${bad}점, 예: ${worst})`);
}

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

const budget = { high: 200000, mid: 100000, low: 65000, far: 25000, fp: 90000 };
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
    assert.ok(nSteer > (LEVELS[level].detail >= 2 ? 6000 : 1000), `${level}: 핸들 정점 ${nSteer}`);
    // v0.023 둥근 테 핸들: 스웨이드 테 + 글씨 (자세한 단계)
    assert.ok(groups.suede && groups.suede.count > 500, `${level}: 핸들 테`);
    if (LEVELS[level].detail >= 2) assert.ok(groups.decal && groups.decal.count >= 32, `${level}: 핸들 글씨`);
  }
  console.log(`carmodel ${level}: ${stats.tris} 삼각형, ${Object.keys(groups).length} 재질`);
}
console.log('carmodel ok');
