// 던지는 로봇의 자세 (클래식 필살기): 두 손을 js/ult/classic.js가 정한 길에, 두 발을 땅에 맞춘 뒤 팔꿈치·무릎을 풂 (IK).
//   뛰어올라 웅크림 → 앞발부터 내려앉으며 팔을 뻗음 → 깊이 앉아 꽁무니를 움켜쥠 → 다리·허리를 펴며 머리 위로 넘김 → 몸을 젖혀 뒤로 내던짐 → 달리기로
// 뼈 좌표(리깅): +x 로봇의 왼쪽, +y 위, +z 앞, 키 = 1. Dance(js/classic/dance.js)의 뼈 묶음을 같이 씀
import * as THREE from 'three';
import { THROW, RELEASE, AFTER, heldAt, gripOf } from './classic.js';

const V = THREE.Vector3, Q = THREE.Quaternion, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
const LEAP = 0.5; // 뛰어드는 동안을 이 초로 침
// 시각(내려앉은 때 = 0초)마다 [엉덩이 높이, 앞으로, 숙임 rad, 허리 숙임 rad, 고개, 왼발 x y z 기욺, 오른발 x y z 기욺]
const KEY = [
  [-0.5, 0.6, 0, 0.3, 0.3, -0.2, 0.15, 0.12, 0.1, 0, -0.15, 0.1, -0.16, 0.35],
  [-0.27, 0.63, 0.0, 0.42, 0.4, -0.35, 0.13, 0.36, 0.13, 0.35, -0.14, 0.24, -0.33, 1.0],
  [-0.07, 0.57, -0.02, 0.48, 0.6, -0.5, 0.17, 0.17, 0.23, -0.2, -0.17, 0.15, -0.1, 0.2],
  [0, 0.47, -0.04, 0.56, 0.76, -0.6, 0.18, 0.103, 0.17, 0, -0.18, 0.103, -0.13, 0.05],
  [0.11, 0.355, -0.05, 0.62, 0.82, -0.7, 0.18, 0.103, 0.17, 0, -0.18, 0.103, -0.13, 0.1],
  [0.24, 0.365, -0.055, 0.6, 0.78, -0.65, 0.18, 0.103, 0.17, 0, -0.18, 0.103, -0.13, 0.12],
  [0.44, 0.45, -0.05, 0.36, 0.44, -0.4, 0.18, 0.103, 0.17, 0, -0.18, 0.105, -0.14, 0.14],
  [0.64, 0.565, -0.01, 0.02, -0.04, -0.25, 0.18, 0.103, 0.17, 0, -0.18, 0.108, -0.15, 0.18],
  [0.8, 0.61, 0.035, -0.18, -0.38, -0.2, 0.18, 0.103, 0.17, 0, -0.18, 0.125, -0.17, 0.34],
  [0.95, 0.6, 0.03, -0.22, -0.46, -0.1, 0.18, 0.103, 0.17, 0, -0.18, 0.125, -0.17, 0.36],
  [1.2, 0.6, 0.0, 0.02, 0.0, 0, 0.16, 0.103, 0.12, 0, -0.16, 0.11, -0.12, 0.2],
  [1.55, 0.61, 0, 0.12, 0.1, 0, 0.14, 0.103, 0.06, 0, -0.14, 0.103, -0.06, 0],
];
const NK = KEY[0].length - 1;
// 열쇠 자세 사이를 매끄럽게 (시각이 고르지 않은 캣멀-롬)
function keyAt(t, out) {
  let i = 0; while (i < KEY.length - 2 && t > KEY[i + 1][0]) i++;
  const a = KEY[i], b = KEY[i + 1], p = KEY[Math.max(0, i - 1)], n = KEY[Math.min(KEY.length - 1, i + 2)], h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), u2 = u * u, u3 = u2 * u;
  for (let j = 1; j <= NK; j++) { const ma = i > 0 ? ((b[j] - p[j]) / (b[0] - p[0])) * h : (b[j] - a[j]), mb = i < KEY.length - 2 ? ((n[j] - a[j]) / (n[0] - a[0])) * h : b[j] - a[j]; out[j - 1] = (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * mb; }
  return out;
}
// 그림 단계(0~4) → 내려앉은 뒤 초
export const poseTime = (ph) => (ph < 1 ? (ph - 1) * LEAP : ph < 2 ? (ph - 1) * THROW.grip : ph < 3 ? THROW.grip + (ph - 2) * THROW.swing : RELEASE + (ph - 3) * AFTER);
// 달리기 자세와 섞는 정도
export const poseMix = (ph) => (!(ph > 0) ? 0 : ph < 1 ? sm(ph / 0.3) : ph < 3.4 ? 1 : 1 - sm((ph - 3.4) / 0.6));

export class ThrowPose {
  // D: Dance (뼈 묶음·쉰 자세), rest: 움직인 적 없는 뼈 묶음, A: 리깅 좌표 → 게임 로봇 좌표(앞 +x · 위 +y · 오른쪽 +z, m), back: 로봇 가운데가 차 가운데에서 뒤로 m
  constructor(D, rest, root, A, back) {
    this.D = D; this.Ai = A.clone().invert(); this.back = back; const at = (n) => rest.getObjectByName('mixamorig' + n).getWorldPosition(new V());
    this.limb = {}; const X = new V(1, 0, 0);
    for (const S of ['Left', 'Right']) {
      const palm = at(S + 'Hand').lerp(at(S + 'HandMiddle1'), 1.6); // 손바닥 가운데 (마디 조금 밖)
      this.limb[S + 'Arm'] = this._rest([S + 'Arm', S + 'ForeArm', S + 'Hand'], at(S + 'Arm'), at(S + 'ForeArm'), palm, null, rest, root);
      this.limb[S + 'UpLeg'] = this._rest([S + 'UpLeg', S + 'Leg', S + 'Foot'], at(S + 'UpLeg'), at(S + 'Leg'), at(S + 'Foot'), X, rest, root);
    }
    this.K = new Float64Array(NK); this.H = { g: null, d0: 0 }; this.P = {}; this._v = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new V()); this._q = [0, 1, 2, 3].map(() => new Q()); this._m = new THREE.Matrix4(); this.hand = [new V(), new V()];
  }
  _rest(names, a, b, c, hinge, rest, root) {
    const u = b.clone().sub(a), f = c.clone().sub(b), la = u.length(), lb = f.length(); u.divideScalar(la); f.divideScalar(lb); const h = hinge ? hinge.clone() : new V().crossVectors(u, f).normalize();
    const par = root.getObjectByName('mixamorig' + names[0]).parent, P0 = rest.getObjectByName('mixamorig' + names[0]).parent.getWorldQuaternion(new Q()).invert();
    return { names, la, lb, Bu: this._basis(u, h, new Q()).invert(), Bf: this._basis(f, h, new Q()).invert(), par, P0, o: root.getObjectByName('mixamorig' + names[0]) };
  }
  _basis(u, h, out) { const m = (this._mb || (this._mb = new THREE.Matrix4())), y = (this._vb || (this._vb = new V())).crossVectors(h, u).normalize(), z = (this._vc || (this._vc = new V())).crossVectors(u, y); m.makeBasis(u, y, z); return out.setFromRotationMatrix(m); }
  // 두 마디 팔다리: 끝이 T에 닿게, 마디는 pole 쪽으로 굽힘
  _ik(L, T, px, py, pz, foot = null) {
    const [S, d, p, E, u, f, h] = this._v, [Dp, Da, Db, q] = this._q, j = this.D.j;
    L.par.updateWorldMatrix(true, false); S.setFromMatrixPosition(L.par.matrixWorld); S.copy(L.o.position).applyMatrix4(L.par.matrixWorld);
    d.subVectors(T, S); const dist = d.length() || 1e-6, R = clamp(dist, Math.abs(L.la - L.lb) + 1e-3, (L.la + L.lb) * 0.9985); d.divideScalar(dist);
    p.set(px, py, pz); p.addScaledVector(d, -p.dot(d)).normalize(); const x = (L.la * L.la - L.lb * L.lb + R * R) / (2 * R), y = Math.sqrt(Math.max(0, L.la * L.la - x * x));
    E.copy(d).multiplyScalar(x).addScaledVector(p, y); u.copy(E).divideScalar(L.la); f.copy(d).multiplyScalar(R).sub(E).divideScalar(L.lb); h.crossVectors(p, d).normalize();
    Da.copy(this._basis(u, h, q)).multiply(L.Bu); Db.copy(this._basis(f, h, q)).multiply(L.Bf); // 쉰 자세에서 세상 좌표로 돈 만큼
    Dp.copy(L.par.getWorldQuaternion(q)).multiply(L.P0).invert();
    const [a, b, c] = L.names, put = (n, Qd) => { const J = j[n]; J.o.quaternion.copy(J.Pi).multiply(Qd).multiply(J.L); };
    put(a, q.copy(Dp).multiply(Da)); put(b, q.copy(Da).invert().multiply(Db)); if (foot !== null) put(c, q.copy(Db).invert().multiply(Dp.setFromAxisAngle(this._x || (this._x = new V(1, 0, 0)), foot))); else put(c, q.identity());
  }
  // ph: 단계 (js/ult/classic.js throwPhase), kind: 던지는 탈것, w: 지금 자세(달리기)와 섞는 정도
  apply(ph, kind, w) {
    const D = this.D, K = this.K, t = poseTime(ph), H = this.H, P = this.P, g = gripOf(kind); keyAt(t, K); D.save();
    // 손: 뛰는 동안 뒤로 젖혔다 앞으로 뻗음 → 쥔 자리 → 놓고 나서 머리 뒤로 넘어갔다 내려옴
    H.g = g; H.d0 = g[0] + THROW.stand; heldAt(clamp(t, 0, RELEASE), H, P); const c = Math.cos(P.p), n = Math.sin(P.p), gf = P.f - g[0] * c - g[1] * n, gz = P.z - g[0] * n + g[1] * c, low = clamp(0.5 - g[1], -0.7, 0.4) * (1 - sm((t - 0.2) / 0.3)) * sm((t + 0.2) / 0.2);
    const free = t < 0 ? 1 - sm((t + 0.24) / 0.2) : t > RELEASE ? sm((t - RELEASE) / 0.1) : 0, late = sm((t - RELEASE - 0.12) / 0.36);
    for (let i = 0; i < 2; i++) {
      const sd = i ? -1 : 1, T = this.hand[i].set(gf + this.back, gz, -sd * g[2]).applyMatrix4(this.Ai); // (로봇 좌표 오른쪽 +z = 리깅 −x)
      if (free > 0) { const o = this._v[7]; if (t < 0) o.set(sd * 0.3, 0.66 + 0.06 * Math.sin(t * 9), -0.27); else { const a = 1.4 + clamp((t - RELEASE) / 0.2, 0, 1) * 0.95; o.set(sd * 0.25, 0.8 + 0.36 * Math.sin(a), -0.06 + 0.36 * Math.cos(a)); o.lerp(this._v[6].set(sd * 0.33, 0.57, 0.08), late); } T.lerp(o, free); }
    }
    D.j.Hips.o.position.copy(D._v.copy(D.hip0).add({ x: 0, y: K[0] - 0.63 - low * 0.1, z: K[1] })).applyMatrix4(D.hipP);
    D._set('Hips', K[2]); for (const s of ['Spine', 'Spine1', 'Spine2']) D._set(s, K[3] / 3); D._set('Neck', K[4] * 0.45); D._set('Head', K[4] * 0.55); D._set('LeftShoulder'); D._set('RightShoulder');
    const up = sm((t - 0.35) / 0.35);
    for (const [S, i, sd] of [['Left', 0, 1], ['Right', 1, -1]]) {
      const k = 5 + i * 4; this._ik(this.limb[S + 'UpLeg'], this._v[7].set(K[k], K[k + 1], K[k + 2]), sd * 0.4, 0, 1, K[k + 3]); D._set(S + 'ToeBase', -clamp(K[k + 3], 0, 0.7) * 0.8);
      this._ik(this.limb[S + 'Arm'], this._v[7].copy(this.hand[i]), sd, 0.35 - 0.5 * up, -0.5 + 0.9 * up);
    }
    if (w < 1) { for (const s in D.j) { const J = D.j[s]; J.o.quaternion.slerpQuaternions(J.q, D._q.copy(J.o.quaternion), w); } D.j.Hips.o.position.lerpVectors(D.hipL, D._v.copy(D.j.Hips.o.position), w); }
  }
}
