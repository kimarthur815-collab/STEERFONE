// 힘없이 쓰러지는 몸 (레그돌)의 셈 (v0.095): 관절 = 점, 뼈 = 점 사이 길이 — 말(horse.js)과 사람(rider.js)이 같이 씀
// con: [a, b, 길이, 종류 0 = 그대로 · 1 = 이보다 안 짧게 · 2 = 이보다 안 길게, 세기]. x 지금 자리, o 지난 자리 (화면 좌표), rad 땅에 닿는 굵기, core 몸통 점 수
import * as THREE from 'three';
const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
export class Verlet {
  static walls = null; // (도시 v0.197) (x, z, 반지름, 담을 배열) → 둘레의 부딪히는 기둥들 (js/scene.js가 넣음): 튕겨 나간 몸이 건물 속으로 안 들어가게
  static over = null; // (v0.242) (x, z, 높이) → 머리 위에 있는 단단한 것 { fix(점, 굵기) } 또는 null: 날아간 몸이 터널 천장·들보를 뚫지 않게 (js/scene.js가 넣음)
  constructor() { this.pull = 26; this.drag = 9; this.far = 3; } // 물리 자리로 당기는 세기 · 같은 빠르기로 맞추는 세기 · 이보다(m) 멀면 바로 옮김
  // dt초: 무게·땅(말이 선 자리의 기운 면)·관절. c = 말의 물리 자리 (몸이 여기서 너무 멀어지지 않게 살살 당김)
  step(car, dt) {
    const h = 1 / 120, X = this.x, O = this.o, n = X.length;
    this.t += dt; this.acc = Math.min(0.1, this.acc + dt);
    _v.copy(car.position).sub(this.cp).divideScalar(dt); this.cp.copy(car.position); if (_v.lengthSq() < 6400) this.cv.lerp(_v, 0.5); // 말의 물리 빠르기 (끌려 멈추는 건 물리가 정함 — 몸도 같이)
    const CV = this.cv, W = Verlet.walls && Verlet.walls(car.position.x, car.position.z, this.far + 1, this._w || (this._w = []));
    const U = Verlet.over && Verlet.over(car.position.x, car.position.z, car.position.y);
    _m.compose(car.position, car.quaternion, _v.set(1, 1, 1)); _mi.copy(_m).invert();
    while (this.acc >= h) {
      this.acc -= h;
      _v2.set(0, 0, 0); let mx = 0, mz = 0; for (let i = 0; i < this.core; i++) { _v2.add(X[i]); mx += X[i].x - O[i].x; mz += X[i].z - O[i].z; } _v2.multiplyScalar(1 / this.core); mx /= this.core; mz /= this.core;
      const cx = car.position.x + CV.x * Math.min(0, -this.acc), cz = car.position.z + CV.z * Math.min(0, -this.acc); // (이번 작은 걸음의 물리 자리)
      const dx = cx - _v2.x, dz = cz - _v2.z, pull = this.pull * h * h, far = Math.hypot(dx, dz) > this.far, ax = (CV.x * h - mx) * this.drag * h, az = (CV.z * h - mz) * this.drag * h;
      for (let i = 0; i < n; i++) {
        const p = X[i], o = O[i], vx = (p.x - o.x) * 0.996, vy = (p.y - o.y) * 0.998, vz = (p.z - o.z) * 0.996;
        o.copy(p); p.x += vx + dx * pull + ax; p.y += vy - 9.81 * h * h; p.z += vz + dz * pull + az;
        if (far) { p.x += dx; p.z += dz; o.x += dx; o.z += dz; }
      }
      for (let it = 0; it < 7; it++) {
        for (const [a, b, L, kind, k] of this.con) {
          const A = X[a], B = X[b], ex = B.x - A.x, ey = B.y - A.y, ez = B.z - A.z, d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1e-6;
          if ((kind === 1 && d >= L) || (kind === 2 && d <= L)) continue;
          const f = ((d - L) / d) * 0.5 * k;
          A.x += ex * f; A.y += ey * f; A.z += ez * f; B.x -= ex * f; B.y -= ey * f; B.z -= ez * f;
        }
        for (let i = 0; i < n; i++) { // 땅
          _v.copy(X[i]).applyMatrix4(_mi);
          const pen = this.rad[i] - _v.y;
          if (pen <= 0) continue;
          _v.y += pen; X[i].copy(_v.applyMatrix4(_m));
          if (it === 6) { const o = O[i], fr = 0.035; o.x += (X[i].x - o.x) * fr; o.z += (X[i].z - o.z) * fr; o.y += (X[i].y - o.y) * 0.8; } // 끌리는 마찰
        }
        if (U && it > 4) for (let i = 0; i < n; i++) U.fix(X[i], this.rad[i]);
        if (W && it === 6) for (const w of W) for (let i = 0; i < n; i++) { const p = X[i], ex = p.x - w.x, ez = p.z + w.y, r = w.r + this.rad[i], d = ex * ex + ez * ez; if (d < r * r && p.y > w.z && p.y < w.z + w.h) { const f = r / (Math.sqrt(d) || 1e-6); p.x = w.x + ex * f; p.z = ez * f - w.y; } }
      }
    }
  }
}
