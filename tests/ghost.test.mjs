// 유령 테이프 시험: 적고 → 글자로 줄였다 되돌려도 같은 자리·같은 모습, 복귀로 튄 데는 섞지 않음, 기기에 저장하고 맵·탈것마다 따로 읽기
import assert from 'node:assert/strict';
import { LapTape, loadBest, saveBest, GHOST } from '../js/ghost.js';

const T = new LapTape(), R = 80, sp = 40; // 반지름 80m 원을 초속 40m로
const at = (t) => { const a = (sp * t) / R; return { x: R * Math.cos(a) + 500, y: R * Math.sin(a) - 300, z: 12 + Math.sin(t), heading: a + Math.PI / 2, pitch: 0.02, roll: -0.05, u: sp, v: 0.4, delta: 0.1, accLat: 9, accLong: 0.2, boost: t > 5 && t < 8, air: false }; };
for (let t = 0; t < 47; t += 1 / 60) T.add(t, at(t));
assert.ok(Math.abs(T.n - 47 * GHOST.hz) < 60, `적은 수 ${T.n}`);
const P = T.pack(), U = LapTape.unpack(P);
console.log('테이프', T.n, '번 ·', (P.d.length / 1024).toFixed(0) + 'KB');
assert.ok(P.d.length < 80 * 1024);
let worst = 0, ang = 0;
for (let t = 0.5; t < 46; t += 0.037) {
  const a = U.pose(t, {}), b = at(t);
  worst = Math.max(worst, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
  const d = a.heading - b.heading; ang = Math.max(ang, Math.abs(d - Math.round(d / (2 * Math.PI)) * 2 * Math.PI));
  assert.equal(a.boost, t > 5.05 && t < 7.95 ? true : t < 4.95 || t > 8.05 ? false : a.boost);
}
console.log('가장 큰 어긋남', (worst * 100).toFixed(1) + 'cm', (ang * 57.3).toFixed(2) + '°');
assert.ok(worst < 0.03 && ang < 0.01);
assert.equal(U.pose(60, {}), null); // 테이프가 끝나면 없음

const J = new LapTape(); J.add(0, { x: 0, y: 0, z: 0 }); J.add(0.1, { x: 0.5, y: 0, z: 0 }); J.add(0.2, { x: 90, y: 0, z: 0 }); J.add(0.3, { x: 90.5, y: 0, z: 0 });
assert.ok([0.5, 90].includes(J.pose(0.15, {}).x)); // 순간 이동 사이에 떠 있지 않음

const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
assert.equal(loadBest('coast', 'sport', 1234.5), null);
assert.ok(saveBest('coast', 'sport', 1234.5, 46.98, T));
const L = loadBest('coast', 'sport', 1234.5);
assert.ok(L && L.t === 46.98 && L.tape.n === T.n);
assert.equal(loadBest('coast', 'horse', 1234.5), null); // 탈것마다 따로
assert.equal(loadBest('circuit', 'sport', 1234.5), null); // 맵마다 따로
assert.equal(loadBest('coast', 'sport', 1300), null); // 코스가 바뀌면 옛 기록은 안 씀
store.set('steerfone.best.coast.sport', '{"v":1,"t":40,"len":1234.5,"n":9,"d":"xx"}');
assert.equal(loadBest('coast', 'sport', 1234.5), null); // 망가진 기록
console.log('ghost ok');
