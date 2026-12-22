// 탈것 고르기 (v0.098): 육각형에 쓰는 숫자(js/vehicles.js real)가 실제 물리와 맞는지 다시 재 봄 + 점수·글이 빠짐없는지
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Car } from '../js/car.js';
import { KIND } from '../js/terrain.js';
import { AXES, VEHICLES, scores, axisNote } from '../js/vehicles.js';
import { KINDS } from '../js/online.js';

const dt = 1 / 240, ids = Object.keys(VEHICLES);
assert.deepEqual([...ids].sort(), [...KINDS].sort(), '탈것 목록이 게임과 같음');
const mk = (k) => { const c = new Car(); c.kind = k; c.abs = false; c.autoReturn = false; c.reset(0, 0, 0, 0); return c; };
const sand = { wallHalf: 6, groundAt: () => 0, ground: { near: (x, y) => ({ d: 100, px: x, py: y, nx: 0, ny: 1, tx: 1, ty: 0, z: 0, gz: 0, s: 0, i: 0 }), at: (x, y, q, out) => { out.h = 0; out.kind = KIND.sand; out.d = Infinity; out.rz = 0; return out; } } };
const base = (() => { const c = mk('sport'); c.dmg.hit(150 / 3.6, 2.2, 0, 1, 0, () => 0.5); return 100 - c.dmg.hp; })();
for (const id of ids) {
  const R = VEHICLES[id].real, line = [];
  const a = mk(id); for (let t = 0; t < 70; t += dt) { a.high = 0; a.step(dt, { steer: 0, gas: 1, brake: 0 }); } /* (마라토너: 러너스 하이 없이) */ line.push(`최고 ${a.kmh.toFixed(0)}km/h`); assert.ok(Math.abs(a.kmh - R.speed) < 1.5, `${id} 최고 속력 ${a.kmh.toFixed(1)} ≠ ${R.speed}`);
  const b = mk(id); b.u = 200 / 3.6; b.gear = 5; for (let t = 0; t < 20 && b.u > 0.1; t += dt) b.step(dt, { steer: 0, gas: 0, brake: 1 }); line.push(`200→0 ${b.x.toFixed(0)}m`); assert.ok(Math.abs(b.x - R.brake) < 1.5, `${id} 제동 ${b.x.toFixed(1)} ≠ ${R.brake}`);
  const s = mk(id); s.goOut(0, sand, false); for (let t = 0; t < 8; t += dt) s.step(dt, { steer: 0, gas: 1, brake: 0 }, sand); line.push(`모래 8초 ${s.kmh.toFixed(0)}km/h`); assert.ok(Math.abs(s.kmh - R.sand) < 2.5, `${id} 모래 ${s.kmh.toFixed(1)} ≠ ${R.sand}`);
  const h = mk(id); h.dmg.hit(150 / 3.6, 2.2, 0, 1, 0, () => 0.5); const tough = (base / (100 - h.dmg.hp)) * 100; line.push(`내구성 ${tough.toFixed(0)}`); assert.ok(Math.abs(tough - R.tough) < 2, `${id} 내구성 ${tough.toFixed(1)} ≠ ${R.tough}`);
  const p = scores(id); for (const { key, name } of AXES) { assert.ok(Number.isInteger(p[key]) && p[key] >= 1 && p[key] <= 10, `${id} ${name}`); assert.ok(axisNote(id, key).length > 4); }
  assert.ok(VEHICLES[id].line && VEHICLES[id].skill.text && (id === 'classic' ? VEHICLES[id].base === null : !!VEHICLES[id].base.name)); for (let i = 0; i < 6; i++) assert.ok(existsSync(new URL(`../img/vehicles/${id}-${i}.webp`, import.meta.url)), `${id}-${i} 그림`);
  console.log(`${VEHICLES[id].name}: ${line.join(' · ')} → ${AXES.map((x) => `${x.name} ${p[x.key]}`).join(' · ')}`);
}
// (v0.206) 스포츠카 부스트: 곧은 길에서 가득 찬 게이지 한 통으로 버는 거리 (예전 약 31m)
{ const far = (use) => { const c = mk('sport'); c.u = 130 / 3.6; c.gear = 3; c.boost.g = 1; for (let t = 0; t < 9; t += dt) c.step(dt, { steer: 0, gas: 1, brake: 0, boost: use && c.boost.g > 0.01 }); return c.x; }, d = far(true) - far(false); console.log(`스포츠카 부스트 한 통 +${d.toFixed(0)}m`); assert.ok(d > 50 && d < 75); }
// 말의 값이 스포츠카로 되돌아올 때 남지 않음
{ const c = new Car(); c.kind = 'horse'; c.kind = 'classic'; assert.equal(c.dmg.tough, 1.3); c.kind = 'sport'; assert.equal(c.dmg.tough, 1); assert.equal(c.p.drag, new Car().p.drag); assert.equal(c.p.offRoll, undefined); }
console.log('탈것 고르기 테스트 통과');
