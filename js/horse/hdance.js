// 말 춤 (v0.132 사용자 요청 "말 이기면 춤추게 사람처럼"): 시상대에서 1등 한 말이 뒷발로 벌떡 서서 앞발을 팔처럼 쓰며 춤춤
//   네 동작 × 8박 (로봇 춤과 같은 빠르기 BPM), 끝나면 처음부터: 0 옆걸음 손뼉 · 1 두 팔 번쩍 흔들기 · 2 디스코 찌르기 · 3 발차기
// 말 좌표: 오른쪽 +x, 위 +y, 뒤 +z. 뼈마다 세상(말 기준) 돌림을 정한 뒤 부모 기준으로 바꿈
import * as THREE from 'three';
import { BPM } from '../classic/dance.js';

const PI = Math.PI, BEAT = 60 / BPM, Q = THREE.Quaternion, V = THREE.Vector3;
const AX = new V(1, 0, 0), AY = new V(0, 1, 0), AZ = new V(0, 0, 1);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;
export const HDANCE = { up: [0.5, 1.5], hip: 1.36 }; // 일어서는 때 (초) · 서 있을 때 엉덩이 관절 높이 (m)

export class HorseDance {
  constructor(car) {
    this.car = car; this.K = car.kit; this.M = car.motion;
    this.q = this.K.names.map(() => new Q()); this.i = Object.fromEntries(this.K.names.map((n, i) => [n, i]));
    this.r = (n) => new V(...this.K.rest[n]);
    this._a = new Q(); this._b = new Q(); this.pel = new V(); this.off = car.off; this.l = new Q();
  }
  _rot(yaw, roll, pitch, out) { return out.setFromAxisAngle(AY, yaw).multiply(this._a.setFromAxisAngle(AZ, roll)).multiply(this._a.setFromAxisAngle(AX, pitch)); }
  // 팔 (앞다리) 쪽: up 0 = 늘어뜨림 · PI/2 수평 · PI 머리 위, fwd: 앞으로 (0 = 옆, PI/2 = 정면)
  _dir(s, up, fwd, yaw) { return new V(s * Math.sin(up) * Math.cos(fwd), -Math.cos(up), -Math.sin(up) * Math.sin(fwd)).applyAxisAngle(AY, yaw); }
  _aim(n, to, base, dir) { const d0 = this.r(to).sub(this.r(n)).normalize().applyQuaternion(base); return this.q[this.i[n]].setFromUnitVectors(d0, dir).multiply(base); }
  _arm(s, A, B, chest, yaw) { // A: 위팔 [up, fwd], B: 아래팔 [up, fwd] (앞무릎이 팔꿈치)
    const L = s < 0 ? 'fl' : 'fr', u = this._dir(s, A[0], A[1], yaw), w = this._dir(s, B[0], B[1], yaw);
    this._aim(L + 0, L + 1, chest, u); this._aim(L + 1, L + 2, chest, u); this._aim(L + 2, L + 3, chest, w);
    const h = u.clone().multiplyScalar(0.25).add(w).normalize(); this._aim(L + 3, L + 4, chest, h); this.q[this.i[L + 4]].copy(this.q[this.i[L + 3]]);
  }

  // t: 춤추기 시작한 뒤 (초), k: 선 정도 0~1 → car의 뼈에 (지금 자세와 섞어서) 넣음
  pose(t, k) {
    const b = Math.max(0, t) / BEAT, n = Math.floor(b), u = b - n, mv = Math.floor(b / 8) % 4, go = ss(0, 0.45, u), alt = n % 2 ? 1 : -1;
    const sw = mix(-alt, alt, go), bob = 0.5 - 0.5 * Math.cos(2 * PI * u); // sw: 박마다 왼쪽(−)·오른쪽(+)
    let x = 0.1 * sw, dip = 0.05 + 0.09 * bob, yaw = 0, roll = -0.07 * sw, tilt = 0.1 * sw, look = 0, nod = 0.1 * bob, lean = 0, hop = 0;
    const feet = { '-1': [-0.25, 0, 0], 1: [0.25, 0, 0] }; let R, L; // 발 [옆, 들기, 앞뒤] · 오른팔·왼팔 [위팔, 아래팔]
    if (mv === 0) { // 옆걸음 + 손뼉: 한 박 벌리고 한 박 모으며 짝
      const b4 = b % 4, side = b4 < 2 ? 1 : -1, w = b4 % 2, op = ss(0, 0.5, w) * (1 - ss(1, 1.5, w)), c = 1 - Math.abs(w - 1.25) / 0.45, cl = ss(0, 1, c); // cl: 손뼉
      x = side * 0.2 * op; feet[side][0] += side * 0.26 * op; feet[side][1] = 0.14 * Math.sin(PI * ss(0, 0.5, w)); feet[side][1] += 0.1 * Math.sin(PI * ss(1, 1.5, w)); tilt = 0.14 * side * op; roll = -0.06 * side * op; look = -0.3 * side * op;
      const A = [mix(1.15, 1.35, cl), mix(0.35, 1.33, cl)], B = [mix(2.0, 1.75, cl), mix(0.75, 1.78, cl)]; R = [A, B]; L = [A, B];
    } else if (mv === 1) { // 두 팔 번쩍 좌우로 흔들기, 엉덩이 씰룩
      x = 0.17 * sw; tilt = -0.16 * sw; roll = 0.1 * sw; look = 0.25 * sw; nod = -0.12 + 0.1 * bob; dip = 0.03 + 0.07 * bob;
      R = [[2.55 - 0.3 * sw, 0.35], [2.95 - 0.45 * sw, 0.3]]; L = [[2.55 + 0.3 * sw, 0.35], [2.95 + 0.45 * sw, 0.3]];
    } else if (mv === 2) { // 디스코: 한 팔은 하늘 비스듬히, 한 팔은 허리 (네 박마다 팔을 바꿈)
      const s = Math.floor(b / 4) % 2 ? -1 : 1, up = 0.5 - 0.5 * sw; // up: 1 = 찌르기, 0 = 반대 골반으로
      const P = [[mix(0.75, 2.35, up), mix(1.5, 0.25, up)], [mix(1.0, 2.4, up), mix(2.3, 0.2, up)]], H = [[0.75, -0.25], [1.0, 2.6]];
      if (s > 0) { R = P; L = H; } else { L = P; R = H; }
      x = s * mix(-0.12, 0.12, up); yaw = s * mix(0.3, -0.22, up); tilt = -s * mix(-0.08, 0.14, up); look = -s * mix(-0.25, 0.4, up); nod = mix(0.2, -0.2, up); feet[s][2] = -0.06; feet[-s][1] = 0.05 * up;
    } else { // 발차기: 박마다 번갈아 앞으로 차고 팔은 반대로 저음, 통통 뜀
      const s = alt, kick = Math.sin(PI * ss(0, 0.95, u)); hop = 0.07 * kick; x = -s * 0.09 * kick; lean = -0.12 * kick; tilt = 0; roll = 0; dip = 0.04 + 0.06 * (1 - kick);
      feet[s] = [s * (0.25 + 0.38 * kick), 0.62 * kick, -0.6 * kick]; feet[-s][1] = hop; yaw = 0.16 * s * kick; nod = 0.06;
      const f = [[mix(0.6, 1.5, kick), mix(0.9, 1.45, kick)], [mix(1.6, 2.1, kick), mix(1.3, 1.5, kick)]], bk = [[mix(0.6, 0.7, kick), mix(0.9, -0.9, kick)], [mix(1.6, 1.1, kick), mix(1.3, 0.2, kick)]];
      if (s > 0) { L = f; R = bk; } else { R = f; L = bk; }
    }
    const I = this.i, q = this.q, set = (m, y, r, p) => this._rot(y, r, p, q[I[m]]);
    // 몸통: 골반은 조금 덜 세우고 가슴까지 점점 곧게 (사람 등처럼)
    set('pelvis', yaw * 0.3, roll, 1.2 + lean); set('spine1', yaw * 0.6, roll * 0.4 + tilt * 0.3, 1.38 + lean); set('spine2', yaw * 0.85, tilt * 0.7, 1.5 + lean); set('chest', yaw, tilt, 1.52 + lean);
    set('neck1', yaw + look * 0.4, tilt * 0.6, 0.86 + lean * 0.5 - nod * 0.5); set('neck2', yaw + look * 0.75, tilt * 0.3, 0.68 - nod); set('head', yaw + look, -tilt * 0.4, 0.1 - nod * 1.2);
    const ch = q[I.chest]; this._arm(1, R[0], R[1], ch, yaw); this._arm(-1, L[0], L[1], ch, yaw);
    // 골반 자리 → 다리: 발굽이 바닥의 정한 자리에 닿게 (옆으로는 다리 전체를 기울이고, 앞뒤로는 무릎·발목을 굽힘)
    const J = this.r('hl0').add(this.r('hr0')).multiplyScalar(0.5).sub(this.r('pelvis')).applyQuaternion(q[I.pelvis]);
    this.pel.set(x - J.x, HDANCE.hip - dip + hop - J.y, 0.02 - J.z);
    for (const s of [-1, 1]) {
      const l = s < 0 ? 'hl' : 'hr', g = this.M.leg[l], h = this.r(l + 0).sub(this.r('pelvis')).applyQuaternion(q[I.pelvis]).add(this.pel), f = feet[s], ank = this.K.rest[l + 3][1];
      const dx = f[0] - h.x, dy = ank + f[1] - h.y, phi = Math.atan2(dx, -dy), S = this.M._solve(g, [0, h.z], [-Math.hypot(dx, dy), 0.06 + f[2]]);
      for (let j = 0; j < 3; j++) this._rot(0, phi, S[j], q[I[l + j]]);
      const tip = f[1] > 0.02 ? Math.min(1, f[1] * 4) : 0; this._rot(0, 0, S[2] * 0.6 * tip + 0.1 * tip, q[I[l + 3]]); this._rot(0, 0, S[2] * 0.6 * tip, q[I[l + 4]]);
    }
    for (let j = 0; j < 5; j++) set('tail' + j, 0, -0.35 * Math.sin(PI * b - j * 0.6) * (0.3 + 0.18 * j), [0.75, 0.35, 0.15, 0.05, 0][j]);
    // 지금 자세와 섞어 뼈에
    this.car.bones.forEach((B, i) => {
      const p = this.K.parent[i], w = p >= 0 ? this.l.copy(q[p]).invert().multiply(q[i]) : this.l.copy(q[i]);
      B.quaternion.slerp(w, k); if (p >= 0) B.position.lerp(this.off[i], k); else B.position.lerp(this.pel, k);
    });
    this.car.body.rotation.z *= 1 - k;
  }
}
