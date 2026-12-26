// '변신' 그림 (클래식 필살기, v0.245): 접힌 판 사이로 김과 불티가 새며 일어서고 → 두 발로 쿵 디디며 먼지가 둥글게 퍼지고 땅이 울림 → 등에서 불길을 뿜으며 달림 → 끝나면 김을 뿜으며 접혀 네 바퀴로 내려앉음
//   입자·불길은 js/env/wreck.js 것을, 튀는 먼지·돌·불꽃은 js/ult/throw.js 함수를 같이 씀 (새로 그리는 물건 없음). 켜지는 눈은 js/classic/game.js
import * as THREE from 'three';
import { JET } from './throw.js';

const V = THREE.Vector3, rand = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const MORPHFX = {
  plant: 0.7, drop: 0.16, // 변신이 이만큼 됐을 때 두 발로 쿵 (1.2초 × 0.7 = 0.84초: 소리 morph-on의 쿵과 같은 때) · 돌아오며 바퀴가 땅에 닿는 때
  spark: 80, steam: 60, // 접히고 펴지는 동안 1초에
  back: { part: 5, at: [-0.3, -0.34, 0.3], dir: [-0.5, -0.87], len: 1.7, w: 0.18 }, // 등 아래쪽 틈의 불길: 붙은 부품 (kit.robot.parts 번호) · 그 부품 가운데에서 [앞, 위, 옆] m · 나가는 쪽 [앞, 위] · 길이 · 굵기 (작은 심은 그 절반)
};
const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _e = new V();
const STEAM = [0.86, 0.88, 0.91];

export class MorphView {
  constructor(tier, T) { this.T = T; this.q = tier === 'min' || tier === 'low' ? 0.5 : 1; this.cars = new Map(); this.kick = 0; }
  clear() { this.cars.clear(); this.kick = 0; }

  update(list, dt, W) {
    this.kick *= Math.exp(-dt * 4.2); if (!(dt > 0)) return;
    list.forEach(([g, v], i) => {
      if (!g || !g.classic || !v || v.gone || v.dance != null) { this.cars.delete(i); return; } // (시상대의 로봇은 처음부터 로봇)
      const k = g.k; let E = this.cars.get(i); if (!E || E.g !== g) { if (!(k > 0)) return; this.cars.set(i, (E = { g, k: k > 0.3 ? k : 0, s: 0, m: 0, j: 0, b: 0, skid: 0 })); }
      const was = E.k, up = k > was; E.k = k; if (Math.hypot(v.x - W.view.x, v.y + W.view.z) > 170) { E.j = 0; return; }
      g.updateWorldMatrix(true, false); g.rig.updateWorldMatrix(false, false); const vel = this.T._vel(v, _d), gy = W.ground(v.x, -v.y, v.z), D = Math.hypot(v.x - W.view.x, v.y + W.view.z);
      if (k > 0 && k < 1) {
        if (was === 0) this._hiss(g, vel, W, 54);
        if (k !== was) this._fold(E, g, vel, k, dt, W, up);
        if (up && was < MORPHFX.plant && k >= MORPHFX.plant) { this._plant(g, v, vel, gy, W); E.skid = 0.28; this.kick = Math.max(this.kick, clamp(1.1 - D / 50, 0, 1)); }
        if (!up && was > 0.82 && k <= 0.82) this._hiss(g, vel, W, 36, 2.6);
        if (!up && was > MORPHFX.drop && k <= MORPHFX.drop) { this._drop(g, vel, gy, W); this.kick = Math.max(this.kick, clamp(0.6 - D / 60, 0, 1)); }
      }
      if (E.skid > 0) { E.skid -= dt; if (W.skids) for (let f = 0; f < 2; f++) { g.footAt(f, _a); const h = v.heading; for (const o of [-0.17, 0.17]) W.skids.add(`mo${E.id ?? (E.id = ++ID)}${f}${o > 0 ? 'b' : 'a'}`, _a.x + o * Math.sin(h), gy, _a.z + o * Math.cos(h), 1, vel.length() * dt * 2 + 0.5); } }
      // 등의 불길: 다 일어서면 확 길게 뿜었다가 제 길이로
      const on = v.robot && k > 0.84 && vel.length() > 12 && !(v.th > 0 && v.th < 3); if (on && E.j < 0.05) E.b = 1; E.b = Math.max(0, E.b - dt / 0.4); E.j = clamp(E.j + (on ? dt / 0.1 : -dt / 0.14), 0, 1); if (E.j > 0.01 && k > 0.6) this._jet(E, g, W);
    });
  }
  // 판 사이로 새는 김 (양옆 · 아래로)
  _hiss(g, vel, W, n, y = 0.45) {
    const fx = W.fx.main.smoke; n = Math.round(n * this.q); for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, q = rand(0.92, 1.04), sp = rand(3, 9), z = rand(-1.6, 1.6); _a.set(s * rand(0.75, 0.95), y + rand(-0.2, 0.25), z).applyMatrix4(g.matrixWorld); _b.set(s, 0, 0.25 * z).transformDirection(g.matrixWorld).multiplyScalar(sp); fx.emit(_a.x, _a.y, _a.z, vel.x * 0.92 + _b.x, rand(-0.5, 0.9), vel.z * 0.92 + _b.z, rand(0.18, 0.42), 0.16, rand(0.5, 0.95), STEAM[0] * q, STEAM[1] * q, STEAM[2] * q, 0.11, -0.01); }
  }
  // 접히고 펴지는 동안: 지금 움직이는 부품에서 불티, 몸통 둘레에서 김
  _fold(E, g, vel, k, dt, W, up) {
    const P = g.kit.robot.parts, B = g.robotBones, R = g.rig.matrixWorld; E.s += dt * MORPHFX.spark * this.q * (up ? 1 : 0.5);
    while (E.s >= 1) { E.s -= 1; for (let t = 0; t < 7; t++) { const j = Math.floor(Math.random() * P.length), a = k - P[j].win; if (a < 0.02 || a > 0.3 || !B[j].visible) continue; _a.copy(B[j].position).applyMatrix4(R); this.T._sparks(W, _a.x, _a.y, _a.z, vel, 2 / this.T.q, 3.2, [-0.6, 3], [0.7, 0.98], [0.14, 0.4]); break; } }
    E.m += dt * MORPHFX.steam * this.q; const fx = W.fx.main.smoke; while (E.m >= 1) { E.m -= 1; const q = rand(0.92, 1.04), s = Math.random() < 0.5 ? -1 : 1; _a.set(s * rand(0.3, 0.8), rand(0.4, 0.6 + 2.6 * k), rand(-0.8, 0.8)).applyMatrix4(g.matrixWorld); fx.emit(_a.x, _a.y, _a.z, vel.x * 0.9 + rand(-1.8, 1.8), rand(-0.3, 1.2), vel.z * 0.9 + rand(-1.8, 1.8), rand(0.2, 0.42), 0.2, rand(0.6, 1.1), STEAM[0] * q, STEAM[1] * q, STEAM[2] * q, 0.07, -0.01); }
  }
  // 두 발로 쿵
  _plant(g, v, vel, gy, W) {
    const T = this.T; T._burst(W, v.x, gy, -v.y, vel, 40, 10, 2.0, 0.17, 0.78); for (let i = 0; i < 2; i++) { g.footAt(i, _e); T._burst(W, _e.x, gy, _e.z, vel, 20, 5, 1.5, 0.17, 0.75); T._chips(W, _e.x, gy, _e.z, vel, 24, 6, [0.09, 0.09, 0.095], 0.85, [2.5, 8.5]); T._sparks(W, _e.x, gy, _e.z, vel, 44, 7, [1.5, 6.5], [0.6, 1.02]); }
  }
  // 차로 돌아와 네 바퀴가 땅에 닿음
  _drop(g, vel, gy, W) {
    const fx = W.fx.main.smoke; for (const x of [-0.82, 0.82]) for (const z of [-1.35, 1.4]) { _a.set(x, 0, z).applyMatrix4(g.matrixWorld); for (let n = Math.round(7 * this.q); n > 0; n--) { const q = rand(0.72, 0.84); fx.emit(_a.x, gy + 0.15, _a.z, vel.x * 0.55 + rand(-1.8, 1.8), rand(0.3, 1.3), vel.z * 0.55 + rand(-1.8, 1.8), rand(0.35, 0.7), 0.2, rand(0.7, 1.2), q, q, q * 0.98, 0.2, -0.01); } }
    this.T._sparks(W, _a.x, gy, _a.z, vel, 14, 3.5, [0.6, 3], [0.6, 1]);
  }
  _jet(E, g, W) {
    const J = MORPHFX.back, B = g.robotBones[J.part], R = g.rig.matrixWorld, k = E.j * E.j * (3 - 2 * E.j), len = J.len * (0.35 + 0.65 * k) * (1 + 0.7 * E.b * E.b);
    for (const s of [-1, 1]) {
      const l = len * rand(0.88, 1.12); _a.set(J.at[0], J.at[1], J.at[2] * s); _b.set(J.at[0] + J.dir[0] * l, J.at[1] + J.dir[1] * l, J.at[2] * s * 1.12); _c.lerpVectors(_a, _b, 0.45); for (const p of [_a, _b, _c]) p.applyQuaternion(B.quaternion).add(B.position).applyMatrix4(R);
      W.jets.add(_a, _b, J.w, 0.9 * k, 0.3 + s * 0.17, 0, JET.outer.c0, JET.outer.c1); W.jets.add(_a, _c, J.w * 0.48, k, 0.6 + s * 0.17, 1, JET.core.c0, JET.core.c1);
    }
  }
}
let ID = 0;
