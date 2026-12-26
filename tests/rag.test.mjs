// (v0.249 사용자 "RC카 궁 맞으면 위로 확 올라가는 버그") 폭발에 튕겨 공중에서 도는 탈것: 튕겨 나간 사람의 바닥이 탈것 자세를 따라 돌며 사람을 하늘로 쳐올리지 않나
import assert from 'node:assert/strict';
import { register } from 'node:module';
const THREE_AT = new URL('../vendor/three.module.min.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: '${THREE_AT}', shortCircuit: true } : n(s, c); }`));
const THREE = await import('three'), { Verlet } = await import('../js/horse/verlet.js'), V = THREE.Vector3;

// 사람 비슷한 몸: 몸통 네 점 + 머리 + 손발
class Body extends Verlet {
  constructor() { super(); this.pull = 0.8; this.drag = 1.1; this.far = 11; const P = [[-0.12, 0.9, 0], [0.12, 0.9, 0], [-0.2, 1.4, 0], [0.2, 1.4, 0], [0, 1.7, 0], [-0.5, 1.1, 0], [0.5, 1.1, 0], [-0.15, 0.1, 0], [0.15, 0.1, 0]]; this.rest = P.map((p) => new V(...p)); this.rad = P.map(() => 0.09); this.core = 4; this.con = []; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) this.con.push([i, j, this.rest[i].distanceTo(this.rest[j]), i < 5 && j < 5 ? 0 : 2, 1]); }
  start(car, v) { this.x = this.rest.map((p) => p.clone().applyQuaternion(car.quaternion).add(car.position)); this.o = this.x.map((p) => p.clone().addScaledVector(v, -1 / 120)); this.acc = 0; this.t = 0; this.cp = car.position.clone(); this.cv = v.clone(); }
}
const FPS = [30, 60, 144];
const fly = (fps, { spin = 2, up = 8.8, g = 13, u = 34, roll = 0, floor = true, hill = 0 }) => { // js/ult/bike.js fling과 같은 포물선
  Verlet.floor = floor ? (x) => hill * x : null; const car = new THREE.Object3D(), T = (2 * up) / g, b = new Body(), dt = 1 / fps; b.start(car, new V(u, 0, 0)); if (b.lift) b.lift(up * 0.85); let hi = 0, lo = 9, far = 0;
  for (let t = dt; t < T + 2; t += dt) { const k = Math.min(1, t / T); car.position.set(u * Math.min(t, T) + Math.max(0, t - T) * 12, up * Math.min(t, T) - 0.5 * g * Math.min(t, T) ** 2, 0); car.position.y += hill * car.position.x; car.rotation.set(roll ? k * spin * 2 * Math.PI : 0, 0, roll ? 0 : k * spin * 2 * Math.PI); b.step(car, dt); for (const p of b.x) { hi = Math.max(hi, p.y - hill * p.x); lo = Math.min(lo, p.y - hill * p.x); far = Math.max(far, Math.abs(p.x - car.position.x)); } }
  return { hi, lo, far };
};
for (const fps of FPS) for (const o of [{}, { roll: 1 }, { spin: 1, up: 4.9 }, { hill: 0.06 }, { hill: -0.08 }, { floor: false }, { floor: false, roll: 1 }]) {
  const r = fly(fps, o); assert.ok(r.hi < (o.floor === false ? 12 : 7), `${fps}장 ${JSON.stringify(o)}: ${r.hi.toFixed(1)}m까지 솟음 (예전엔 수백~수천 m)`); if (o.floor !== false) assert.ok(r.lo > -0.35, `${fps}장 ${JSON.stringify(o)}: 땅속 ${r.lo.toFixed(2)}m`); assert.ok(r.far < 16, `${r.far}`);
}
{ // 땅에서 쓰러진 탈것(돌지 않음)은 예전 그대로 탈것이 선 면이 바닥 — 무대처럼 진짜 땅이 다른 데 있어도 안 꺼짐
  Verlet.floor = () => -30; const car = new THREE.Object3D(), b = new Body(); car.position.set(0, 2, 0); b.start(car, new V(6, 0, 0)); b.start(car, new V(6, 0, 0)); let lo = 9; for (let i = 0; i < 180; i++) { car.position.x += 0.05; b.step(car, 1 / 60); for (const p of b.x) lo = Math.min(lo, p.y); } assert.ok(lo > 1.9, `무대 밑으로 ${lo}`);
}
Verlet.floor = null;
console.log('rag ok');
