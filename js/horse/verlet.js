// 힘없이 쓰러지는 몸 (레그돌)의 셈 (v0.095): 관절 = 점, 뼈 = 점 사이 길이 — 말(horse.js)과 사람(rider.js)이 같이 씀
// con: [a, b, 길이, 종류 0 = 그대로 · 1 = 이보다 안 짧게 · 2 = 이보다 안 길게, 세기]. x 지금 자리, o 지난 자리 (화면 좌표), rad 땅에 닿는 굵기, core 몸통 점 수
import * as THREE from 'three';
const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _n = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _uq = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const LIFT = 0.05; // 땅에 닿아 밀려 올라올 때 가장 빠르게 (한 걸음 1/120초에 m = 초속 6m): 바닥이 어떻게 되든 몸이 하늘로 튀지 않게
const DEEP = 0.12; // 이보다 깊이(m) 묻힌 건 부딪힌 게 아니라 바닥이 옮겨 온 것
export class Verlet {
  static walls = null; // (도시 v0.197) (x, z, 반지름, 담을 배열) → 둘레의 부딪히는 기둥들 (js/scene.js가 넣음): 튕겨 나간 몸이 건물 속으로 안 들어가게
  static over = null; // (v0.242) (x, z, 높이) → 머리 위에 있는 단단한 것 { fix(점, 굵기) } 또는 null: 날아간 몸이 터널 천장·들보를 뚫지 않게 (js/scene.js가 넣음)
  static floor = null; // (v0.249) (x, z, 높이) → 그 자리 땅 높이 (js/scene.js가 넣음). 탈것이 떠서 돌고 있는 동안의 바닥
  constructor() { this.pull = 26; this.drag = 9; this.far = 3; } // 물리 자리로 당기는 세기 · 같은 빠르기로 맞추는 세기 · 이보다(m) 멀면 바로 옮김
  // dt초: 무게·땅(말이 선 자리의 기운 면)·관절. c = 말의 물리 자리 (몸이 여기서 너무 멀어지지 않게 살살 당김)
  step(car, dt) {
    const h = 1 / 120, X = this.x, O = this.o, n = X.length;
    this.t += dt; this.acc = Math.min(0.1, this.acc + dt);
    _v.copy(car.position).sub(this.cp).divideScalar(dt); this.cp.copy(car.position); const vy = _v.y; if (_v.lengthSq() < 6400) this.cv.lerp(_v, 0.5); // 말의 물리 빠르기 (끌려 멈추는 건 물리가 정함 — 몸도 같이)
    const CV = this.cv, W = Verlet.walls && Verlet.walls(car.position.x, car.position.z, this.far + 1, this._w || (this._w = []));
    const U = Verlet.over && Verlet.over(car.position.x, car.position.z, car.position.y);
    _m.compose(car.position, car.quaternion, _one); this._ground(car, dt, vy); _mi.copy(_m).invert();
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
      const M = _m.elements; for (let i = 0; i < n; i++) { const d = this.rad[i] - DEEP - _v.copy(X[i]).applyMatrix4(_mi).y; if (d > 0) { _n.set(M[4], M[5], M[6]).multiplyScalar(d); X[i].add(_n); O[i].add(_n); } } // (바닥이 한 번에 크게 올라왔으면 빠르기를 주지 않고 자리만 옮김)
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
          if (it === 6) { const o = O[i], fr = 0.035; o.x += (X[i].x - o.x) * fr; o.z += (X[i].z - o.z) * fr; o.y += (X[i].y - o.y) * 0.8; if (X[i].y - o.y > LIFT) o.y = X[i].y - LIFT; } // 끌리는 마찰
        }
        if (U && it > 4) for (let i = 0; i < n; i++) U.fix(X[i], this.rad[i]);
        if (W && it === 6) for (const w of W) for (let i = 0; i < n; i++) { const p = X[i], ex = p.x - w.x, ez = p.z + w.y, r = w.r + this.rad[i], d = ex * ex + ez * ez; if (d < r * r && p.y > w.z && p.y < w.z + w.h) { const f = r / (Math.sqrt(d) || 1e-6); p.x = w.x + ex * f; p.z = ez * f - w.y; } }
      }
    }
  }
  lift(v) { if (v > 0) for (const p of this.o) p.y -= v / 120; } // 처음부터 위로 v m/s 더 (폭발에 튕긴 탈것과 같이 떠오르게)
  // (v0.249 사용자 "RC카 궁 맞으면 위로 확 올라가는 버그") 바닥은 탈것이 선 기운 면(_m)인데, 폭발에 튕기거나 던져진 탈것은 공중에서 빙글빙글 돎
  //   → 그 면이 같이 돌며 튕겨 나간 사람을 하늘로(카메라까지 수천 m) 쳐올렸음. 한 번이라도 뜨거나 크게 기울면 다시 설 때까지 진짜 땅을 바닥으로 씀
  _ground(car, dt, vy) {
    const F = Verlet.floor, p = car.position, tilt = _m.elements[5] < 0.8; if (this.t <= dt * 1.5) { this.gy = undefined; this.fly = false; }
    if (!F) { if (tilt) _m.makeTranslation(p.x, p.y, p.z); return; }
    const g = F(p.x, p.z, this.gy === undefined ? p.y : this.gy + 0.6); this.gy = g; if (tilt || (Math.abs(vy) > 2 && p.y - g > 0.08)) this.fly = true; if (!this.fly) return;
    let x = 0, z = 0; for (let i = 0; i < this.core; i++) { x += this.x[i].x / this.core; z += this.x[i].z / this.core; }
    const y = F(x, z, g + 0.6), sx = F(x + 0.8, z, y + 0.6) - y, sz = F(x, z + 0.8, y + 0.6) - y; // (몸 밑의 땅과 기울기. 끝에서 뚝 떨어지는 자리면 평평하게)
    _n.set(Math.abs(sx) < 0.8 ? -sx / 0.8 : 0, 1, Math.abs(sz) < 0.8 ? -sz / 0.8 : 0).normalize(); _m.compose(_v.set(x, y, z), _uq.setFromUnitVectors(UP, _n), _one);
  }
}
