// 8비트 (v0.163) 떨어져 나온 네모들 (한 장면에 하나, InstancedMesh 한 개): 부딪히면 물리로 튀고 구르다 → 차로 돌아와 제자리에 착 붙음. 연기·불꽃·빛 꼬리도 같은 네모
//   몸통 그물에서 빠진 네모는 여기서 그리고, 돌아와 붙으면 몸통 그물이 다시 그림 (붙는 동안 빈틈이 없게 다음에 다시 쌓을 때까지 SNAP으로 그 자리에)
import * as THREE from 'three';
import { S } from './shape.js';
import { bitMaterial, unitCube } from './mesh.js';

export const LOOSE = 1, BACK = 2, SNAP = 3, PUFF = 4, SPARK = 5, DASH = 6;
export const CUBE = { max: 1300, g: 14, bounce: 0.4, slip: 0.66, rub: 8.5, fps: 1 / 15, grid: S / 2 }; // g 중력 · bounce 튐 · slip 땅에 닿을 때 남는 빠르기 · rub 미끄러지다 서는 힘 m/s² · fps 연기·불꽃은 1초에 15장으로 한 칸씩
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _t = new THREE.Vector3(), _s = new THREE.Vector3();
const F = ['px', 'py', 'pz', 'vx', 'vy', 'vz', 'qx', 'qy', 'qz', 'qw', 'wx', 'wy', 'wz', 'age', 'life', 'size', 's1', 'r', 'g', 'b', 'glow', 'ax', 'ay', 'az', 'aw', 'gy', 'gt', 'nx', 'nz', 'wd', 'wait', 'arc', 'rest', 'side'];

export class BitCubes {
  // probe(x, y, z, out): 그 자리 바닥 높이 out.h · 가드레일까지 남은 거리 out.wd와 그쪽 방향 out.nx·nz (없으면 1e9)
  constructor(scene, probe) {
    const N = CUBE.max, g = unitCube(); this.n = 0; this.probe = probe; this.out = {};
    for (const k of F) this[k] = new Float32Array(N);
    this.mode = new Uint8Array(N); this.look = new Array(N).fill(null); this.cell = new Int32Array(N);
    this.glA = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); this.glA.setUsage(THREE.DynamicDrawUsage); g.setAttribute('glowI', this.glA);
    this.mat = bitMaterial({ inst: true }); const m = (this.mesh = new THREE.InstancedMesh(g, this.mat, N)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; scene.add(m); this.warm = 6; // (처음 몇 장은 크기 0으로 그려 셰이더를 미리)
  }
  add(mode, x, y, z, vx, vy, vz, size, col, life, o = {}) {
    let i = this.n; if (i >= CUBE.max) { i = this._steal(mode); if (i < 0) return -1; this._free(i); } else this.n++;
    this.mode[i] = mode; this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.size[i] = size; this.s1[i] = o.s1 ?? size; this.r[i] = col[0]; this.g[i] = col[1]; this.b[i] = col[2];
    this.life[i] = life; this.age[i] = 0; this.glow[i] = o.glow || 0; this.look[i] = o.look || null; this.cell[i] = o.cell ?? -1; this.wait[i] = o.wait || 0; this.arc[i] = o.arc || 0; this.rest[i] = 0; this.side[i] = o.side || 0;
    const q = o.q; this.qx[i] = q ? q.x : 0; this.qy[i] = q ? q.y : 0; this.qz[i] = q ? q.z : 0; this.qw[i] = q ? q.w : 1; const w = o.spin || 0; this.wx[i] = w * (Math.random() * 2 - 1); this.wy[i] = w * (Math.random() * 2 - 1); this.wz[i] = w * (Math.random() * 2 - 1);
    this.gy[i] = o.gy ?? -1e9; this.gt[i] = Math.random() * 0.1; this.wd[i] = 1e9; if (mode === BACK || mode === DASH) this._from(i); return i;
  }
  // 꽉 찼으면 연기·불꽃 → 길에 남은 조각 순서로 하나를 빼 씀 (연기는 남의 것을 안 뺌)
  _steal(mode) {
    if (mode === PUFF || mode === SPARK) return -1;
    for (let t = 0; t < 60; t++) { const i = (this._sc = ((this._sc || 0) + 1) % CUBE.max); if (this.mode[i] === PUFF || this.mode[i] === SPARK || (t > 30 && this.mode[i] === LOOSE && this.life[i] < 1e6)) return i; }
    return -1;
  }
  _from(i) { this.ax[i] = this.px[i]; this.ay[i] = this.py[i]; this.az[i] = this.pz[i]; this.age[i] = 0; } // 날아가기 시작한 자리
  _free(i) { const L = this.look[i], c = this.cell[i]; if (L && c >= 0 && this.mode[i] !== DASH) { L.fly[c] = 0; if (!L.on[c] && !L.lost[c]) L._fix = true; } } // (돌아올 네모가 없어지면 그 칸은 다른 네모로 메움)
  _kill(i) { this._free(i); const l = --this.n; if (i === l) { this.look[l] = null; return; } for (const k of F) this[k][i] = this[k][l]; this.mode[i] = this.mode[l]; this.look[i] = this.look[l]; this.cell[i] = this.cell[l]; this.look[l] = null; }
  clear() { this.n = 0; this.look.fill(null); this.mesh.count = 0; this.mesh.visible = this.warm > 0; }
  drop(look) { for (let i = this.n - 1; i >= 0; i--) if (this.look[i] === look) this._kill(i); } // 이 차의 네모를 모두 치움
  // 이 차의 칸 → 네모 번호 (길에 남은 조각을 다시 부를 때)
  of(look) { const M = new Map(); for (let i = 0; i < this.n; i++) if (this.look[i] === look && this.cell[i] >= 0) M.set(this.cell[i], i); return M; }
  call(i, wait, life, arc) { this.mode[i] = BACK; this.wait[i] = wait; this.life[i] = life; this.arc[i] = arc; this._from(i); }

  update(dt) {
    if (this.warm > 0) { this.warm--; if (!this.n) { _m.makeScale(0, 0, 0); this.mesh.setMatrixAt(0, _m); this.mesh.instanceMatrix.needsUpdate = true; this.mesh.count = 1; this.mesh.visible = true; return; } }
    const C = CUBE; this.tk = (this.tk || 0) + dt; const tick = this.tk >= C.fps; if (tick) this.tk %= C.fps;
    for (let i = this.n - 1; i >= 0; i--) {
      const md = this.mode[i]; let a = (this.age[i] += dt);
      if (md === LOOSE) {
        if (a >= this.life[i]) { const L = this.look[i]; if (this.wait[i] >= 0 && L) { if (L.alive(this.cell[i])) { this.call(i, 0, this.wait[i] || 0.3, this.arc[i]); continue; } this.wait[i] = -1; this.life[i] = a + 2.5; } else { this._kill(i); continue; } } // (돌아가려는데 그 사이 못 쓰게 된 칸이면 길에 남음)
        this._fall(i, dt);
      } else if (md === BACK || md === DASH) {
        if (a < this.wait[i]) { if (md === BACK) this._fall(i, dt); continue; }
        if (md === BACK && this.wait[i] > 0) { this.wait[i] = 0; this._from(i); a = 0; }
        const L = this.look[i]; if (!L || !L.home(this.cell[i], _t, _q)) { this._kill(i); continue; }
        const t = Math.min(1, (a - this.wait[i]) / this.life[i]), e = md === DASH ? t * t * (3 - 2 * t) : t * t * (0.35 + 0.65 * t), k = 1 - e, bow = 4 * t * (1 - t);
        this.px[i] = this.ax[i] * k + _t.x * e; this.py[i] = this.ay[i] * k + _t.y * e + this.arc[i] * bow; this.pz[i] = this.az[i] * k + _t.z * e;
        if (md === DASH) { const g = S * 1.5, j = this.side[i] * bow; this.px[i] += Math.round((L.rx * j) / g) * g; this.pz[i] += Math.round((L.rz * j) / g) * g; }
        this._nlerp(i, _q, md === DASH ? 1 : Math.min(1, t * 1.3));
        if (t >= 1) { this.mode[i] = SNAP; this.age[i] = 0; this.glow[i] = md === DASH ? 0 : 1.2; L.landed(this.cell[i]); }
      } else if (md === SNAP) {
        const L = this.look[i]; if (!L || L.drawn(this.cell[i]) || !L.home(this.cell[i], _t, _q)) { this._kill(i); continue; }
        this.px[i] = _t.x; this.py[i] = _t.y; this.pz[i] = _t.z; this.qx[i] = _q.x; this.qy[i] = _q.y; this.qz[i] = _q.z; this.qw[i] = _q.w; this.glow[i] *= Math.exp(-dt * 18);
      } else { // 연기·불꽃: 진짜로는 부드럽게 움직이되 그림은 칸에 맞춰 (아래 그릴 때)
        if (a >= this.life[i]) { this._kill(i); continue; }
        if (md === SPARK) { this.vy[i] -= C.g * this.side[i] * dt; const gy = this.gy[i]; if (this.py[i] < gy + 0.05 && this.vy[i] < 0) { this.vy[i] *= -0.4; this.vx[i] *= 0.6; this.vz[i] *= 0.6; } } else { const d = Math.exp(-dt * 1.6); this.vx[i] *= d; this.vz[i] *= d; }
        this.px[i] += this.vx[i] * dt; this.py[i] += this.vy[i] * dt; this.pz[i] += this.vz[i] * dt;
      }
    }
    this._write();
  }
  // 튀고 구르다 멈춤
  _fall(i, dt) {
    if (this.rest[i]) return; const C = CUBE, h = S * 0.5;
    if ((this.gt[i] -= dt) <= 0) { this.gt[i] = 0.12 + Math.random() * 0.08; const o = this.out; this.probe(this.px[i], this.py[i], this.pz[i], o); this.gy[i] = o.h; this.wd[i] = o.wd; this.nx[i] = o.nx || 0; this.nz[i] = o.nz || 0; }
    this.vy[i] -= C.g * dt; this.px[i] += this.vx[i] * dt; this.py[i] += this.vy[i] * dt; this.pz[i] += this.vz[i] * dt;
    if (this.wd[i] < 1e8) { const vn = this.vx[i] * this.nx[i] + this.vz[i] * this.nz[i]; this.wd[i] -= vn * dt; if (this.wd[i] < h) { const ov = h - this.wd[i]; this.px[i] -= this.nx[i] * ov; this.pz[i] -= this.nz[i] * ov; this.wd[i] = h; if (vn > 0) { this.vx[i] -= this.nx[i] * vn * 1.35; this.vz[i] -= this.nz[i] * vn * 1.35; } } } // 가드레일
    const lo = this.gy[i] + h; let on = false;
    if (this.py[i] < lo) { this.py[i] = lo; on = true; if (this.vy[i] < -1.1) { this.vy[i] *= -C.bounce * (0.7 + 0.6 * Math.random()); const k = C.slip; this.vx[i] *= k; this.vz[i] *= k; const s = 5; this.wx[i] = this.wx[i] * 0.5 + (Math.random() - 0.5) * s; this.wy[i] *= 0.6; this.wz[i] = this.wz[i] * 0.5 + (Math.random() - 0.5) * s; } else this.vy[i] = 0; }
    const sp = Math.hypot(this.vx[i], this.vz[i]);
    if (on) { const k = Math.max(0, 1 - (C.rub * dt) / Math.max(sp, 1e-3)); this.vx[i] *= k; this.vz[i] *= k; if (!this.vy[i]) { this._flat(i, dt * 14); if (sp < 0.15) this.rest[i] = 1; return; } }
    const X = this.wx[i] * dt * 0.5, Y = this.wy[i] * dt * 0.5, Z = this.wz[i] * dt * 0.5, x = this.qx[i], y = this.qy[i], z = this.qz[i], w = this.qw[i];
    let a = x + X * w + Y * z - Z * y, b = y + Y * w + Z * x - X * z, c = z + Z * w + X * y - Y * x, d = w - X * x - Y * y - Z * z; const l = 1 / Math.hypot(a, b, c, d); this.qx[i] = a * l; this.qy[i] = b * l; this.qz[i] = c * l; this.qw[i] = d * l;
  }
  // 땅에 닿은 네모는 한 면이 바닥에 닿게 누움: 위쪽에 가장 가까운 축을 위로
  _flat(i, k) {
    _q.set(this.qx[i], this.qy[i], this.qz[i], this.qw[i]); const e = _m.makeRotationFromQuaternion(_q).elements; let b = 0, v = 0; for (let a = 0; a < 3; a++) { const y = e[a * 4 + 1]; if (Math.abs(y) > Math.abs(v)) { v = y; b = a; } }
    _t.set(e[b * 4], e[b * 4 + 1], e[b * 4 + 2]).multiplyScalar(Math.sign(v) || 1); _s.set(0, 1, 0); const q2 = this._qf || (this._qf = new THREE.Quaternion()); q2.setFromUnitVectors(_t, _s); q2.multiply(_q); this._nlerp(i, q2, Math.min(1, k));
  }
  _nlerp(i, q, t) { const s = this.qx[i] * q.x + this.qy[i] * q.y + this.qz[i] * q.z + this.qw[i] * q.w < 0 ? -t : t, u = 1 - t, a = this.qx[i] * u + q.x * s, b = this.qy[i] * u + q.y * s, c = this.qz[i] * u + q.z * s, d = this.qw[i] * u + q.w * s, l = 1 / Math.max(1e-6, Math.hypot(a, b, c, d)); this.qx[i] = a * l; this.qy[i] = b * l; this.qz[i] = c * l; this.qw[i] = d * l; }

  _write() {
    const n = this.n, M = this.mesh, e = M.instanceMatrix.array, c = M.instanceColor.array, gl = this.glA.array, C = CUBE;
    for (let i = 0; i < n; i++) {
      const o = i * 16, md = this.mode[i]; let s = this.size[i], x = this.px[i], y = this.py[i], z = this.pz[i], gw = this.glow[i], lum = 1;
      if (md === PUFF || md === SPARK) { // 크기는 네 단계로 뚝뚝, 자리는 반 칸 눈금에
        const t = Math.floor((this.age[i] / this.life[i]) * 5) / 5, u = md === PUFF ? Math.min(1, t * 2.5) : t; s = s + (this.s1[i] - s) * u; if (md === PUFF && t > 0.5) s *= 1 - (t - 0.5) * 1.5; const G = C.grid; x = Math.round(x / G) * G; y = Math.round(y / G) * G; z = Math.round(z / G) * G; if (md === SPARK) gw *= 1 - t; if (md === PUFF) lum = 1 - 0.28 * Math.floor(t * 3) / 2;
      } else if (md === LOOSE && this.life[i] - this.age[i] < 0.5 && !(this.wait[i] >= 0)) s *= ((this.age[i] * 10) | 0) & 1 ? 0 : 1; // 안 돌아올 조각은 깜빡이다 사라짐
      const X = this.qx[i], Y = this.qy[i], Z = this.qz[i], W = this.qw[i], flat = md === PUFF || md === SPARK;
      if (flat) { e[o] = s; e[o + 1] = 0; e[o + 2] = 0; e[o + 4] = 0; e[o + 5] = s; e[o + 6] = 0; e[o + 8] = 0; e[o + 9] = 0; e[o + 10] = s; } else {
        e[o] = (1 - 2 * (Y * Y + Z * Z)) * s; e[o + 1] = 2 * (X * Y + W * Z) * s; e[o + 2] = 2 * (X * Z - W * Y) * s; e[o + 4] = 2 * (X * Y - W * Z) * s; e[o + 5] = (1 - 2 * (X * X + Z * Z)) * s; e[o + 6] = 2 * (Y * Z + W * X) * s; e[o + 8] = 2 * (X * Z + W * Y) * s; e[o + 9] = 2 * (Y * Z - W * X) * s; e[o + 10] = (1 - 2 * (X * X + Y * Y)) * s;
      }
      e[o + 3] = e[o + 7] = e[o + 11] = 0; e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1; const q = i * 3;
      if (md === DASH && this.age[i] > this.wait[i]) { const h = (((this.age[i] * 30) | 0) + i) % 4; c[q] = h === 1 ? 0.05 : h === 2 ? 1 : h === 3 ? 1 : this.r[i]; c[q + 1] = h === 1 ? 0.8 : h === 2 ? 0.05 : h === 3 ? 1 : this.g[i]; c[q + 2] = h === 1 ? 1 : h === 2 ? 0.6 : h === 3 ? 1 : this.b[i]; gw = h ? 0.9 : 0; } // (글리치: 빨강·파랑이 어긋난 화면처럼 깜빡임)
      else { c[q] = this.r[i] * lum; c[q + 1] = this.g[i] * lum; c[q + 2] = this.b[i] * lum; }
      gl[i] = gw;
    }
    M.count = n; M.visible = n > 0; if (!n) return;
    for (const [a, k] of [[M.instanceMatrix, 16], [M.instanceColor, 3], [this.glA, 1]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; }
  }
}
