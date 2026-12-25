// '던지기' 그림 (클래식 필살기): 뛰어오르는 먼지·분사 → 내려앉으며 땅이 튀고 두 발로 버티며 미끄러지는 불꽃 → 들린 차에서 떨어지는 부스러기·바람 줄 → 떨어지며 튀는 불꽃과 먼지
//   입자·바람 줄·바퀴 자국은 js/env/wreck.js 것을 같이 씀. 새로 그리는 건 노리는 차 위의 작은 세모뿐
import * as THREE from 'three';

const V = THREE.Vector3, rand = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2;
const ROAD = [0.62, 0.6, 0.57], SNOW = [0.84, 0.89, 0.97], RED = [0.74, 0.5, 0.31];
export const JET = { outer: { len: 2.6, w: 0.2, c0: [1.7, 2.5, 7.0], c1: [3.6, 0.8, 3.4] }, core: { len: 1.1, w: 0.09, c0: [4.8, 5.8, 9.0], c1: [2.1, 2.8, 7.5] } }; // (부스트 불길과 같은 색 — js/env/wreck.js)
const BACK = 6; // 불꽃이 뒤로 처질 수 있는 m
const _a = new V(), _b = new V(), _c = new V(), _d = new V();

const MV = /* glsl */ `
attribute vec4 iP; // 자리, 진하기
uniform float uS; varying vec2 vQ; varying float vA;
void main() { vec4 c = projectionMatrix * viewMatrix * vec4(iP.xyz, 1.0); float asp = projectionMatrix[0][0] / projectionMatrix[1][1]; c.xy += position.xy * vec2(asp, 1.0) * uS * c.w; vQ = position.xy; vA = iP.w; gl_Position = c; }`;
const MF = /* glsl */ `
uniform vec3 uC; varying vec2 vQ; varying float vA;
void main() { // 아래를 가리키는 세모 + 얇은 검은 테두리
  float d = max(vQ.y - 0.5, (abs(vQ.x) * 0.92 - vQ.y * 0.55 - 0.32) / 1.05), w = fwidth(d), a = 1.0 - smoothstep(-w, w, d - 0.16), f = 1.0 - smoothstep(-w, w, d);
  if (a * vA < 0.01) discard; gl_FragColor = vec4(mix(vec3(0.004), uC, f), a * vA * mix(0.6, 1.0, f)); }`;

export class ThrowView {
  constructor(scene, tier = 'high') {
    this.q = tier === 'min' || tier === 'low' ? 0.5 : 1; this.cars = new Map(); this.t = 0; this.warm = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.ip = new THREE.InstancedBufferAttribute(new Float32Array(8), 4); this.ip.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', this.ip); g.instanceCount = 0;
    this.U = { uS: { value: 0.025 }, uC: { value: new V(1, 0.55, 0) } };
    this.mark = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: MV, fragmentShader: MF, uniforms: this.U, transparent: true, depthWrite: false, depthTest: false })); this.mark.name = 'throw-mark'; this.mark.frustumCulled = false; this.mark.renderOrder = 6; this.mark.visible = false; scene.add(this.mark);
  }
  get meshes() { return [this.mark]; }
  clear() { this.cars.clear(); this.mark.visible = false; }

  update(list, dt, W, expo = 0.387) {
    this.t += dt; let n = 0; const T = W.track;
    const h0 = T.dust && list.find(([g, v]) => g && v && (v.th || v.hd)); this.dust = h0 ? T.dust(h0[1].x, h0[1].y) : T.winter ? SNOW : T.desert ? RED : ROAD; this.U.uC.value.set(1, 0.55, 0.0).multiplyScalar(0.72 / Math.max(0.05, expo));
    list.forEach(([g, v], k) => {
      if (!g || !v || v.gone) { this.cars.delete(k); return; }
      // 노리는 차 위의 세모 (게이지가 다 차고 던질 차가 있을 때)
      let E = this.cars.get(k); const th = g.classic ? v.th || 0 : 0, hd = v.hd || 0, aim = v.aim ? list[v.aim - 1] : null; // (th: 오토바이는 '날리기'가 씀 — js/ult/eject.js)
      if (!E) { if (!th && !hd && !aim) return; this.cars.set(k, (E = { th: 0, hd: 0, ak: 0, em: 0, sm: 0, ch: 0, R: [], x: v.x, y: v.y })); }
      E.ak = clamp(E.ak + (aim && aim[0] && aim[1] && aim[0].visible ? dt / 0.12 : -dt / 0.12), 0, 1);
      if (aim && aim[1]) { const o = aim[1]; E.ax = o.x; E.ay = o.z + TOP(aim[0]) + 0.75; E.az = -o.y; }
      if (E.ak > 0 && n < 2) this.ip.array.set([E.ax, E.ay + 0.05 * Math.sin(this.t * 5), E.az, E.ak], n++ * 4);
      const far = Math.hypot(v.x - W.view.x, v.y + W.view.z) > 220;
      if (dt > 0 && !far) { if (th > 0 || E.th > 0) this._robot(E, g, v, th, dt, W); if (hd || E.hd) this._carried(E, g, v, hd, dt, W); }
      E.th = th; E.hd = hd;
    });
    this.mark.geometry.instanceCount = n; this.mark.visible = n > 0; if (n) this.ip.needsUpdate = true;
    if (this.warm > 0) { this.warm--; this.mark.visible = true; this.mark.geometry.instanceCount = Math.max(1, n); if (!n) { this.ip.array.fill(0); this.ip.needsUpdate = true; } }
  }
  _vel(v, out) { const c = Math.cos(v.heading), s = Math.sin(v.heading); return out.set((v.u || 0) * c - (v.v || 0) * s, 0, -((v.u || 0) * s + (v.v || 0) * c)); }
  // 바닥에서 둥글게 퍼지는 먼지 + 튀는 돌
  _burst(W, x, y, z, vel, n, sp, size, a, keep = 0.45) {
    const fx = W.fx.main, D = this.dust; n = Math.round(n * this.q);
    for (let i = 0; i < n; i++) { const t = (i / n) * TAU + rand(-0.25, 0.25), s = rand(0.3, 1) * sp, c = Math.cos(t), q = Math.sin(t), j = rand(0.8, 1.02), f = keep * rand(0.55, 1.3), L = rand(0.5, 1.1), e = size * rand(0.6, 1.15); fx.smoke.emit(x + c * 0.4, y + e * 0.16 + 0.1, z + q * 0.4, vel.x * f + c * s, (e * 0.36) / L + rand(0, 0.8), vel.z * f + q * s, L, e * 0.3, e, D[0] * j, D[1] * j, D[2] * j, a * rand(0.5, 1), -0.01); }
  }
  _chips(W, x, y, z, vel, n, sp, col, keep = 0.6, up = [2, 6]) {
    const fx = W.fx.main.chip; n = Math.round(n * this.q);
    for (let i = 0; i < n; i++) { const t = Math.random() * TAU, s = rand(0.3, 1) * sp, z0 = rand(0.02, 0.065), k = rand(0.6, 1.1); fx.emit(x + rand(-0.4, 0.4), y + 0.1, z + rand(-0.4, 0.4), vel.x * keep + Math.cos(t) * s, rand(up[0], up[1]), vel.z * keep + Math.sin(t) * s, rand(0.7, 1.4), z0, z0, col[0] * k, col[1] * k, col[2] * k, 1, 1, W.ground(x, z, y) + 0.01); }
  }
  _sparks(W, x, y, z, vel, n, sp, up, keep = [0.35, 0.85], life = [0.25, 0.7]) {
    const fx = W.fx.main.spark; n = Math.round(n * this.q);
    const V0 = vel.length(); // (뒤따르는 카메라까지 날아가 네모로 보이지 않게 — 뒤처지는 거리를 재서 그 전에 꺼짐)
    for (let i = 0; i < n; i++) { const t = Math.random() * TAU, s = rand(0.2, 1) * sp, k = rand(keep[0], keep[1]), h = Math.random(), L = Math.min(rand(life[0], life[1]), BACK / Math.max(1, V0 * (1 - k) + s * 0.6)); fx.emit(x + rand(-0.15, 0.15), y + 0.04, z + rand(-0.15, 0.15), vel.x * k + Math.cos(t) * s, rand(up[0], up[1]), vel.z * k + Math.sin(t) * s, L, rand(0.014, 0.027), 0.005, 14 + 10 * h, 5 + 6 * h, 1 + 2.4 * h, 1, 1, y - 0.03); }
  }
  // 로봇: 뛰어오름 → 내려앉음 → 버티며 미끄러짐 → 놓음
  _robot(E, g, v, th, dt, W) {
    const vel = this._vel(v, _d), sp = vel.length(), was = E.th, fx = W.fx.main, D = this.dust, gy = W.ground(v.x, -v.y, v.z);
    if (th > 0 && was === 0) { this._burst(W, v.x, gy, -v.y, vel, 34, 5.5, 1.9, 0.2, 0.35); this._chips(W, v.x, gy, -v.y, vel, 14, 5, [0.1, 0.1, 0.1], 0.5); this._sparks(W, v.x, gy, -v.y, vel, 16, 5, [1, 4]); }
    if (th > 0 && th < 1) { // 발밑 분사 + 연기
      const dir = _c.set(E.px !== undefined ? v.x - E.px : vel.x, 0, E.pz !== undefined ? -v.y - E.pz : vel.z); const L = dir.length() || 1; dir.multiplyScalar(-1 / L); dir.y = -0.35; dir.normalize(); const k = Math.min(1, th / 0.15) * (1 - clamp((th - 0.72) / 0.2, 0, 1));
      for (let i = 0; i < 2; i++) { this._foot(g, v, i, _a); if (!(k > 0)) break; for (const [core, P] of [[0, JET.outer], [1, JET.core]]) W.jets.add(_a, _b.copy(_a).addScaledVector(dir, P.len * (0.8 + 0.4 * Math.random())), P.w, k, 0.2 + i * 0.37, core, P.c0, P.c1); }
      E.sm += dt * 70 * this.q; while (E.sm >= 1) { E.sm -= 1; const i = Math.random() < 0.5 ? 0 : 1, j = Math.random(); this._foot(g, v, i, _a); fx.smoke.emit(_a.x + dir.x * j * 2, _a.y + dir.y * j * 2, _a.z + dir.z * j * 2, vel.x * 0.4 + dir.x * 4, rand(-0.8, 0.3), vel.z * 0.4 + dir.z * 4, rand(0.45, 0.9), 0.25, rand(0.9, 1.5), 0.78, 0.78, 0.8, 0.22, -0.01); }
    }
    if (th >= 1 && was < 1 && was > 0) for (let i = 0; i < 2; i++) { this._foot(g, v, i, _a); this._burst(W, _a.x, gy, _a.z, vel, 34, 7, 1.7, 0.15, 0.5); this._chips(W, _a.x, gy, _a.z, vel, 26, 6, [0.09, 0.09, 0.095], 0.8, [2.5, 8]); this._sparks(W, _a.x, gy, _a.z, vel, 60, 8, [1.5, 7]); }
    if (th >= 1 && th < 3.35 && sp > 3) { // 두 발로 버티며 미끄러짐: 불꽃·먼지·긁힌 자국
      const k = clamp(sp / 30, 0.25, 1) * (th < 2 ? 1 : 0.8);
      for (let i = 0; i < 2; i++) {
        this._foot(g, v, i, _a); _a.y = gy; if (W.skids) for (const o of [-0.16, 0.16]) { const h = v.heading; W.skids.add(`th${E.id ?? (E.id = ++ID)}${i}${o > 0 ? 'b' : 'a'}`, _a.x + o * Math.sin(h), _a.y, _a.z + o * Math.cos(h), 1, sp * dt * 2 + 0.5); }
        const f = E['f' + i] = (E['f' + i] || 0) + dt * 260 * k * this.q; let c = Math.floor(f); E['f' + i] = f - c;
        while (c-- > 0) { const j = Math.random() * dt, h = Math.random(), s = rand(0.3, 0.92), L = Math.min(rand(0.25, 0.7), BACK / Math.max(1, sp * (1 - s) + 1.5)); fx.spark.emit(_a.x - vel.x * j + rand(-0.2, 0.2), _a.y + 0.05, _a.z - vel.z * j + rand(-0.2, 0.2), vel.x * s + rand(-2.4, 2.4), rand(0.8, 5.5), vel.z * s + rand(-2.4, 2.4), L, rand(0.013, 0.025), 0.005, 14 + 10 * h, 5 + 6 * h, 1 + 2.4 * h, 1, 1, _a.y - 0.03); }
        const m = E['m' + i] = (E['m' + i] || 0) + dt * 85 * k * this.q; c = Math.floor(m); E['m' + i] = m - c;
        while (c-- > 0) { const j = Math.random() * dt, q = rand(0.8, 1.02), e = rand(0.6, 1.5), L = rand(0.4, 0.95), f = rand(0.1, 0.5); fx.smoke.emit(_a.x - vel.x * j, _a.y + 0.22, _a.z - vel.z * j, vel.x * f + rand(-1.4, 1.4), (e * 0.4) / L + rand(0, 0.9), vel.z * f + rand(-1.4, 1.4), L, 0.25, e, D[0] * q, D[1] * q, D[2] * q, 0.12, -0.01); }
      }
    }
    if (th >= 3 && was < 3 && was > 1) this._burst(W, v.x, gy, -v.y, vel, 24, 6, 1.7, 0.16, 0.6);
    E.px = v.x; E.pz = -v.y;
  }
  // 로봇 발 (화면 좌표). 아직 차 모양이면 뒤 귀퉁이
  _foot(g, v, i, out) { if (g.k > 0.5 && g.footAt) return g.footAt(i, out); g.updateWorldMatrix(true, false); return out.set(i ? 0.7 : -0.7, 0.3, 1.9).applyMatrix4(g.matrixWorld); }
  // 들려 날아가는 탈것
  _carried(E, g, v, hd, dt, W) {
    const fx = W.fx.main, was = E.hd, D = this.dust, col = (g.userData.look && g.userData.look.color) || [0.5, 0.5, 0.5], vel = this._vel(v, _d); g.updateWorldMatrix(true, false);
    const small = g.rc || g.runner, w = small ? 0.3 : g.horse || g.sled || g.bike ? 0.35 : 0.85, L = small ? 0.4 : g.horse || g.bike ? 1 : g.sled ? 1.2 : 2.1;
    // 실제로 움직인 빠르기 (화면 좌표)
    _b.set(v.x, v.z, -v.y); const mv = E.q ? _c.copy(_b).sub(E.q).divideScalar(Math.max(1e-3, dt)) : _c.set(0, 0, 0); (E.q || (E.q = new V())).copy(_b); if (mv.length() > 200) mv.set(0, 0, 0);
    if (hd === 1 && was !== 1) { _a.set(0, 0.5, L).applyMatrix4(g.matrixWorld); this._sparks(W, _a.x, _a.y, _a.z, vel, 26, 4, [0.5, 4]); this._chips(W, _a.x, _a.y, _a.z, vel, 14, 3.5, col, 0.95, [1, 4]); this._chips(W, _a.x, _a.y, _a.z, vel, 8, 3.5, [0.5, 0.03, 0.02], 0.95, [1, 4]); E.R.length = 0; }
    if (hd) { // 앞 귀퉁이에서 흐르는 바람 줄 + 떨어지는 흙·부스러기
      const R = E.R; R.unshift([-w, w].map((x) => new V(x, small ? 0.2 : 0.55, -L).applyMatrix4(g.matrixWorld))); while (R.length > 16) R.pop(); const k0 = clamp((mv.length() - 6) / 14, 0, 1);
      for (let i = 1; i < R.length; i++) for (let s = 0; s < 2; s++) { const a = R[i - 1][s], b = R[i][s], l = a.distanceTo(b); if (l > 6 || l < 0.02) continue; const f = (x) => 0.42 * k0 * (1 - x / 16) ** 1.6; W.winds.add(a, b, _a.set(0, 0.03, 0), f(i - 1), 1, f(i), 1); }
      E.ch += dt * (hd === 1 ? 34 : 26) * this.q; while (E.ch >= 1) { E.ch -= 1; const q = Math.random(), z0 = rand(0.02, 0.055), c = q < 0.4 ? col : q < 0.75 ? [0.06, 0.055, 0.05] : [0.4, 0.45, 0.5]; _a.set(rand(-w, w), rand(0.1, 0.8), rand(-L, L)).applyMatrix4(g.matrixWorld); fx.chip.emit(_a.x, _a.y, _a.z, mv.x * 0.55 + rand(-1.6, 1.6), mv.y * 0.5 + rand(-1, 1.5), mv.z * 0.55 + rand(-1.6, 1.6), rand(0.7, 1.4), z0, z0, c[0], c[1], c[2], 1, 1, W.ground(_a.x, _a.z, v.z - 3) + 0.01); }
      if (!small && hd === 1) { E.sm += dt * 60 * this.q; while (E.sm >= 1) { E.sm -= 1; _a.set(rand(-w, w), 0.3, rand(-L, L) * 0.7).applyMatrix4(g.matrixWorld); const q = rand(0.85, 1.05); fx.smoke.emit(_a.x, _a.y, _a.z, mv.x * 0.35 + rand(-0.6, 0.6), mv.y * 0.3 + rand(-0.4, 0.6), mv.z * 0.35 + rand(-0.6, 0.6), rand(0.4, 0.8), 0.2, rand(0.5, 1.0), D[0] * q, D[1] * q, D[2] * q, 0.09, 0.05); } }
    }
    if (!hd && was === 2) { // 쿵
      const gy = W.ground(v.x, -v.y, v.z), k = small ? 0.5 : 1; this._burst(W, v.x, gy, -v.y, vel, 60 * k, 7.5, 2.4 * k, 0.26, 0.6); if (!g.horse && !g.runner && !g.sled) for (const s of [-1, 1]) { _a.set(s * w, 0, L * 0.8).applyMatrix4(g.matrixWorld); this._sparks(W, _a.x, gy, _a.z, vel, 60 * k, 6, [1, 6], [0.5, 1.1], [0.35, 0.95]); }
      this._chips(W, v.x, gy, -v.y, vel, 22 * k, 5.5, [0.09, 0.09, 0.095], 0.8); this._chips(W, v.x, gy, -v.y, vel, 12 * k, 5, col, 0.9); E.land = 0.55; E.R.length = 0; E.q = null;
    }
    if (E.land > 0) { E.land -= dt; E.em += dt * 60 * this.q; while (E.em >= 1) { E.em -= 1; const s = Math.random() < 0.5 ? -1 : 1, z = Math.random() < 0.5 ? L * 0.62 : -L * 0.55, q = rand(0.9, 1.05); _a.set(s * w * 0.95, 0.1, z).applyMatrix4(g.matrixWorld); fx.smoke.emit(_a.x, _a.y, _a.z, vel.x * 0.3 + rand(-1, 1), rand(0.4, 1.4), vel.z * 0.3 + rand(-1, 1), rand(0.6, 1.2), 0.35, rand(1.3, 2.2), 0.8 * q, 0.79 * q, 0.77 * q, 0.3 * clamp(E.land / 0.4, 0, 1), -0.015); } }
  }
}
const TOP = (g) => (g.horse || g.sled ? 2.3 : g.runner ? 1.9 : g.bike ? 1.6 : g.rc ? 0.4 : 1.25); // 탈것 꼭대기 m
let ID = 0;
