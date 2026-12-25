// 머리 위 것에 부딪힘 (v0.242 사용자 요청 "신호등이나 터널 천장같은 거 말 점프나 썰매 같은 거 할 때 부딫히면 좋겠어 통과 안하고"): js/over.js · js/tumble.js _over · js/car.js _ceil
import assert from 'node:assert/strict';
import { MAPS } from '../js/maps.js';
import { makeTrack } from '../js/maketrack.js';
import { makeGround } from '../js/terrain.js';
import { makeCircuitGround } from '../js/circuit.js';
import { buildObstacles } from '../js/obstacles.js';
import { buildOver, GATE, OVER, TOPS } from '../js/over.js';
import { Car, SLED } from '../js/car.js';
import { CITY } from '../js/city.js';
import { fling } from '../js/ult/bike.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';

const dt = 1 / 240, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function world(id) {
  const t = makeTrack(MAPS[id]), T = { heightAt: (x, y) => (t.city ? CITY.street - 0.3 : t.closest(x, y, -1, null, {}).z - 0.3) };
  t.groundAt = T.heightAt; t.ground = t.edge ? makeCircuitGround(t, T) : makeGround(t, T); t.over = buildOver(t, t.edge ? [t.edge.bar[0][0] + 1.4, t.edge.bar[1][0] + 1.4] : null); t.obstacles = buildObstacles(t, T, {}); return t;
}
function put(t, kind, s, d, v, human = true) { const c = new Car(), L = t.length, i = Math.round((((s % L) + L) % L) / t.seg) % t.count; c.kind = kind; c.autoReturn = !human; c.reset(t.x[i] - t.ty[i] * d, t.y[i] + t.tx[i] * d, Math.atan2(t.ty[i], t.tx[i]), t.z[i]); c.hint = i; c.trackS = t.s[i]; c.trackD = c.keep = d; c.u = v; c.gear = 4; c.boost.g = 1; return c; }
const hold = (c, t) => { const i = (Math.max(0, c.hint) + 9 + Math.round(c.kmh / 11)) % t.count, x = t.x[i] - t.ty[i] * c.keep, y = t.y[i] + t.tx[i] * c.keep; return Math.max(-1, Math.min(1, -2.6 * wrap(Math.atan2(y - c.y, x - c.x) - c.heading))); };
const rel = (t, c) => (c.trackS > t.length / 2 ? c.trackS - t.length : c.trackS);
// 한 번 달려 보기 → { hits: [무엇, 세기, 그때 자리], max 가장 높이, end }
function run(t, c, secs, { boost = null, hop = -1, each = null } = {}) {
  const R = { hits: [], max: 0 }; let n = c.overs || 0;
  for (let i = 0; i < secs * 240; i++) {
    t.over.tick(dt); if (i === hop) c.hopReq = true; const T = i * dt;
    c.step(dt, { steer: hold(c, t), gas: 1, brake: 0, boost: !!boost && T > boost[0] && T < boost[1] }, t); R.max = Math.max(R.max, c.z - t.z[c.hint]);
    if ((c.overs || 0) > n) { n = c.overs; R.hits.push([c.overAt.o.id, c.overAt.dv, rel(t, c), c.u]); }
    for (const k of ['x', 'y', 'z', 'u', 'v', 'heading']) assert.ok(Number.isFinite(c[k]), `숫자 ${k}`); if (each) each(c, i);
  }
  R.end = rel(t, c); return R;
}
const coast = world('coast'), city = world('city');

// 1) 맵마다 있는 것: 신호판 둘과 들보 (네모 세상은 숙이고 지나가는 문), 터널, 육교
for (const id of Object.keys(MAPS)) {
  const O = id === 'coast' ? coast.over : id === 'city' ? city.over : world(id).over, ids = O.L.map((o) => o.id);
  if (id === 'block') { assert.ok(!ids.includes('lamp0') && O.L.filter((o) => o.id === 'stage').length === 5, '네모 세상 문'); continue; }
  for (const k of ['lamp0', 'lamp1', 'beam']) assert.ok(ids.includes(k), `${id} ${k}`);
  assert.equal(ids.includes('tunnel'), id === 'city', `${id} 터널`); assert.equal(ids.includes('bridge'), id === 'circuit', `${id} 육교`);
}
{ const [a, b] = GATE.units, l = coast.over.L.find((o) => o.id === 'lamp0'); assert.ok(Math.abs(l.hz - (GATE.chord[0] - GATE.hang - GATE.unitH)) < 1e-9 && a > b, '신호판 높이는 그림과 같은 값에서'); }
// 터널 천장: 가운데가 가장 높고 벽 쪽으로 낮아짐
{ const o = city.over.L.find((v) => v.id === 'tunnel'), z = city.z[Math.round(2040 / city.seg)]; let was = 1e9; for (let d = 0; d < 9; d += 1.5) { const h = city.over.top(o, d, z); assert.ok(h <= was + 1e-9 && h > z + 1.5, `천장 ${d}`); was = h; } assert.ok(city.over.top(o, 0, z) < CITY.roof && city.over.top(o, 0, z) > CITY.roof - 0.4, '꼭대기'); }

// 2) 땅에서 달리는 탈것은 어디로 지나가도 안 닿음
for (const kind of ['sport', 'classic', 'horse', 'runner', 'rc', 'sled', 'bike', 'bit']) for (const d of [-6, -1.8, 0.4, 2.6, 6]) { const c = put(coast, kind, -20, d, 40), R = run(coast, c, 1); assert.equal(R.hits.length, 0, `${kind} ${d} 땅에서 닿음`); assert.ok(R.end > 5, '지나감'); }

// 3) 말 점프: 신호판에 부딪혀 넘어지고 느려짐, 신호판은 앞으로 밀려남. 옆으로 비키면 안 닿음
{
  const c = put(coast, 'horse', -27, 2.6, 36), lamp = coast.over.L.find((o) => o.id === 'lamp0'), n0 = lamp.n || 0, R = run(coast, c, 1.2, { hop: 2 });
  assert.equal(R.hits.length, 1, `신호판에 한 번 ${R.hits}`); assert.equal(R.hits[0][0], 'lamp0'); assert.ok(R.hits[0][1] > 8 && R.hits[0][2] > -3 && R.hits[0][2] < 1, `세기와 자리 ${R.hits}`); assert.ok(R.hits[0][3] < 31, '느려짐'); assert.ok(c.downT > 0 && c.falls === 1, '넘어짐'); assert.ok(lamp.n === n0 + 1 && lamp.w > 3, '신호판이 진행 방향으로 밀림');
  for (const d of [6, -6]) assert.equal(run(coast, put(coast, 'horse', -27, d, 36), 1.2, { hop: 2 }).hits.length, 0, `비켜 지나감 ${d}`);
  coast.over.tick(5); const u = run(coast, put(coast, 'horse', -12, 2.6, 36), 1, { hop: 2 }); assert.ok(u.hits.length >= 1 && u.hits[0][1] < 8, `밑에서 받으면 살짝 ${u.hits}`);
}
// 4) 나는 썰매: 신호판엔 박고 떨어지고, 들보 밑은 숙이고 지나가고 (안 부딪힘), 뒤따르는 줄 끝 썰매도 다시 길로
for (const d of [0.4, 2.6, -1.8]) { coast.over.tick(5); const c = put(coast, 'sled', -60, d, 40), R = run(coast, c, 5, { boost: [0.02, 1.8] }); assert.ok(R.hits.length && R.hits[0][0].startsWith('lamp') && R.hits[0][1] > 8, `썰매가 신호판에 ${d} ${R.hits}`); assert.ok(R.end > 40 && !c.out, `다시 길로 ${R.end}`); }
{ coast.over.tick(5); let hi = 0, dip = 9; const c = put(coast, 'sled', -60, 5.6, 40); c.keep = 5.9; const R = run(coast, c, 3, { boost: [0.02, 2], each: (e) => { const s = rel(coast, e); if (Math.abs(s) < 0.3) { hi = Math.max(hi, e.z - coast.z[0]); dip = Math.min(dip, e.z - coast.z[0]); } } }); assert.ok(!R.hits.some((h) => h[0] === 'beam'), `들보엔 안 부딪힘 ${R.hits}`); assert.ok(hi + 2.5 <= GATE.chord[0] + 0.02 && dip > 2.5, `들보 밑으로 숙임 ${hi}`); }
// 5) 도시 터널: 가운데로 날아 들어가면 쿵 하고 눌리며 지나가고, 옆으로 들어가면 정면으로 박음. 굴 속에선 늘 천장 밑
{
  const o = city.over.L.find((v) => v.id === 'tunnel'), under = (c) => { if (!(c.skyT > 0) || c.trackS < o.s0 + 2 || c.trackS > o.s1 - 1) return; const zr = city.z[c.hint]; assert.ok(c.z + 1.4 < city.over.top(o, c.trackD, zr) + 0.12, `천장을 뚫음 s${c.trackS.toFixed(0)} d${c.trackD.toFixed(1)}`); };
  const mid = put(city, 'sled', 1865, 0.5, 44), A = run(city, mid, 5, { boost: [0.02, 1.8], each: under }); assert.ok(A.hits.length && A.hits[0][0] === 'tunnel' && A.hits[0][1] < 10 && A.hits[0][3] > 30, `가운데는 쿵 ${A.hits}`); assert.ok(mid.trackS > 2030, '계속 감');
  const side = put(city, 'sled', 1865, 7, 44), B = run(city, side, 5, { boost: [0.02, 1.8], each: under }); assert.ok(B.hits.length && B.hits[0][1] > 25 && B.hits[0][3] < 5, `옆은 정면으로 ${B.hits}`); assert.ok(side.trackS > 1912 && !side.out, '떨어져서 다시 달려 들어감');
  for (const d of [0, 6]) run(city, put(city, 'sled', 2000, d, 44), 5, { boost: [0.02, 3], each: under }); for (const d of [0, 5]) run(city, put(city, 'sled', 2110, d, 44), 4, { boost: [0.02, 2.4], each: under });
  const h = put(city, 'horse', 1880, 0, 40), C = run(city, h, 6, { hop: 2 }); assert.ok(C.hits.length && C.hits[0][0] === 'tunnel' && h.falls === 1, `말이 입구에 부딪힘 ${C.hits}`); assert.ok(h.trackS > 1920 && !h.out, '일어나 들어감');
}
// 6) 폭발에 튕겨 난 차가 들보·신호판에 부딪히면 거기서 떨어짐 (뚫고 지나가지 않음)
{
  let hit = 0; for (const d of [2.6, -1.8, 0.4]) for (const s of [-8, -12, -16, -20]) { coast.over.tick(5); const e = put(coast, 'sport', s, d, 30, false); fling(e, coast, put(coast, 'bike', s - 20, d, 40), { k: 1, sd: 1, fw: 1, side: false }); const R = run(coast, e, 6); if (R.hits.length) hit++; assert.ok(!e.thrown && Math.abs(e.z - coast.z[Math.max(0, e.hint)]) < 3, '내려앉음'); } assert.ok(hit >= 2, `튕겨 난 차가 부딪힘 ${hit}`);
}
// 7) AI: 앞에 낮은 것이 있으면 안 뛰고 안 낢
{
  const line = racingLine(coast), plan = speedPlan(coast, line), c = put(coast, 'horse', -30, 2.6, 36, false), D = new Driver(c, coast, line, plan, { seed: 1 }); assert.ok(D._low(40, 5.4), '신호판이 앞에'); D.lowT = 0; c.trackD = 6; assert.ok(!D._low(40, 5.4), '비켜 있으면 괜찮음'); assert.ok(D._low(40, SLED.h + 2.2), '썰매는 들보도'); D.lowT = 0; c.trackS = 300; assert.ok(!D._low(100, 6), '아무것도 없음');
}
// 8) 신호판은 맞은 뒤 잠깐 비켜 있음 · 보이는 자리만 아는 탈것(온라인·리플레이)도 흔듦
{
  const O = coast.over, o = O.L.find((v) => v.id === 'lamp1'); O.tick(5); const v = { x: o.x - o.ty * -1.8 * -1, y: o.y, z: coast.z[0] + 2.2, heading: Math.atan2(o.ty, o.tx), u: 38, v: 0 }; v.x = o.x + o.ty * 1.8; v.y = o.y - o.tx * 1.8; const n = o.n || 0; assert.equal(O.peek(v, 'horse'), o, '건드림'); assert.ok(o.n === n + 1 && o.w > 3 && o.w <= OVER.swing, '앞으로'); assert.equal(O.peek(v, 'horse'), null, '비켜 있는 동안은 또 안 침'); O.tick(OVER.away + 0.01); v.z = coast.z[0]; assert.equal(O.peek(v, 'horse'), null, '땅에서 달리면 안 닿음'); assert.ok(Object.keys(TOPS).length >= 5);
}
console.log('over ok');
