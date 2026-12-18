// 로봇 춤 (v0.115 시상대 — 사용자 결정 '3D 시상대: 로봇은 춤추고'): GLB엔 달리기만 있어서 셈으로 만든 네 동작, 동작마다 4박 (1분에 BPM박), 끝나면 처음부터
//   0 로봇 춤(팔뚝을 번갈아 위아래로 딱딱) · 1 두 팔 번쩍 · 2 디스코 찌르기 · 3 팔 물결
// 뼈 좌표(리깅): +x 로봇의 왼쪽, +y 위, +z 앞. 각은 차렷 자세에서 더 돈 만큼이고, 축은 부모 뼈를 따라감
import * as THREE from 'three';

export const BPM = 118;
const BEAT = 60 / BPM, PI = Math.PI;
const NAMES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['Left', 'Right'].flatMap((s) => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map((n) => s + n))];
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;
const L1 = 0.226, L2 = 0.3; // 넓적다리·종아리 길이 (리깅 단위, 키 = 1)

export class Dance {
  // rest: 움직인 적 없는 뼈 묶음 (쉰 자세), root: 춤출 뼈 묶음
  constructor(rest, root) {
    rest.updateMatrixWorld(true);
    this.j = {};
    for (const n of NAMES) {
      const r = rest.getObjectByName('mixamorig' + n), o = root.getObjectByName('mixamorig' + n);
      if (!r || !o) continue;
      const P = r.parent.getWorldQuaternion(new THREE.Quaternion());
      this.j[n] = { o, L: P.clone().multiply(r.quaternion), Pi: P.clone().invert(), q: new THREE.Quaternion() }; // L: 쉰 자세 세상 돌림, Pi: 부모 돌림 되돌리기
    }
    const h = rest.getObjectByName('mixamorigHips');
    this.hip0 = h.getWorldPosition(new THREE.Vector3()); this.hipP = h.parent.matrixWorld.clone().invert(); this.hipL = new THREE.Vector3();
    this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'ZYX'); this._v = new THREE.Vector3();
  }
  save() { for (const n in this.j) this.j[n].q.copy(this.j[n].o.quaternion); this.hipL.copy(this.j.Hips.o.position); }
  restore() { for (const n in this.j) this.j[n].o.quaternion.copy(this.j[n].q); this.j.Hips.o.position.copy(this.hipL); }
  // 뼈 n을 x·y·z 축으로 (앞으로 숙임 = +x, 왼쪽으로 돎 = +y, 왼팔 들기 = +z)
  _set(n, x = 0, y = 0, z = 0) {
    const J = this.j[n];
    if (J) J.o.quaternion.copy(J.Pi).multiply(this._q.setFromEuler(this._e.set(x, y, z))).multiply(J.L);
  }
  // 팔: up 옆으로 든 각 (0 = 늘어뜨림, PI/2 = 수평, PI = 머리 위), fwd 앞으로, el 팔꿈치를 위쪽으로 굽힘(−는 아래로), curl 팔꿈치를 앞으로
  _arm(left, up, fwd = 0, el = 0, curl = 0, wrist = 0) {
    const s = left ? 1 : -1, S = left ? 'Left' : 'Right', a = up - 0.4; // (쉰 자세 팔이 이미 0.4쯤 벌어져 있음)
    this._set(S + 'Shoulder', 0, 0, s * 0.18 * ss(1.2, 2.6, up));
    this._set(S + 'Arm', -fwd, 0, s * a);
    this._set(S + 'ForeArm', -curl, 0, s * el);
    this._set(S + 'Hand', 0, 0, s * wrist);
  }
  // 다리: dip 무릎을 굽혀 낮춘 정도 (0~1), sway 엉덩이가 왼쪽으로 간 거리 (리깅 단위), open 무릎을 바깥으로
  _legs(dip, sway, lift = 0) {
    const a = 0.62 * dip, b = Math.asin((L1 * Math.sin(a)) / L2), down = L1 * (1 - Math.cos(a)) + L2 * (1 - Math.cos(b)), f = -Math.asin(sway / (L1 + L2));
    for (const S of ['Left', 'Right']) { this._set(S + 'UpLeg', -a, 0, f); this._set(S + 'Leg', a + b, 0, 0); this._set(S + 'Foot', -b, 0, -f); this._set(S + 'ToeBase'); }
    this.j.Hips.o.position.copy(this._v.copy(this.hip0).add({ x: sway, y: lift - down, z: 0 })).applyMatrix4(this.hipP);
  }

  // (v0.145) 드리프트: 안쪽 무릎을 깊이 굽혀 앉고 바깥 다리를 쭉 뻗어 버팀, 안쪽 손은 땅, 바깥 팔은 뒤로. k: 0~1 (지금 자세와 섞음), s: + 왼쪽으로 돎, t: 떨림
  slide(k, s, t) {
    this.save();
    const inL = s > 0, I = inL ? 'Left' : 'Right', O = inL ? 'Right' : 'Left', e = inL ? 1 : -1, j = 0.012 * Math.sin(t * 41), th = 1.2, kn = 2.0, down = L1 + L2 - (L1 * Math.cos(th) + L2 * Math.cos(kn - th)), ab = Math.acos(Math.min(1, (L1 + L2 - down) / (L1 + L2))), bk = 0.28;
    this._set(I + 'UpLeg', -th, 0, e * 0.3); this._set(I + 'Leg', kn, 0, 0); this._set(I + 'Foot', th - kn + 0.1, 0, 0); this._set(I + 'ToeBase', 0.25);
    this._set(O + 'UpLeg', -0.3, 0, -e * (ab - 0.04)); this._set(O + 'Leg', 0.12, 0, 0); this._set(O + 'Foot', 0.18, 0, e * (ab - 0.25)); this._set(O + 'ToeBase');
    this.j.Hips.o.position.copy(this._v.copy(this.hip0).add({ x: e * 0.05, y: -down + j, z: -0.02 })).applyMatrix4(this.hipP);
    this._set('Hips'); this._set('Spine', bk, 0, -e * 0.2); this._set('Spine1', bk, -e * 0.1, -e * 0.2); this._set('Spine2', bk * 0.6, -e * 0.1, -e * 0.16);
    this._set('Neck', -0.2, -e * 0.25, e * 0.2); this._set('Head', -0.25, -e * 0.3, e * 0.2);
    this._arm(inL, 1.0, 1.0, 0, 0, 0); this._arm(!inL, 1.45, -0.55, 0.4, 0, 0);
    if (k < 1) { for (const n in this.j) { const J = this.j[n]; J.o.quaternion.slerpQuaternions(J.q, this._q.copy(J.o.quaternion), k); } this.j.Hips.o.position.lerpVectors(this.hipL, this._v.copy(this.j.Hips.o.position), k); }
  }

  // t: 춤추기 시작한 뒤 (초)
  pose(t) {
    const b = t / BEAT, n = Math.floor(b), u = b - n, mv = Math.floor(b / 4) % 4, k = ss(0, 0.32, u), alt = n % 2 ? 1 : -1; // k: 박마다 딱 옮겨 감
    const sw = mix(-alt, alt, k), bob = 0.5 - 0.5 * Math.cos(2 * PI * ss(0, 1, u)), inK = ss(0, 0.5, b % 4); // bob: 박마다 무릎 한 번
    let dip = 0.25 + 0.5 * bob, sway = 0.035 * sw, tw = 0, roll = 0, lean = 0.04, look = 0;
    if (mv === 0) { // 로봇 춤: 두 팔을 옆으로 들고 팔뚝만 하나는 위 하나는 아래, 몸은 좌우로 딱딱
      const e = (PI / 2) * sw;
      this._arm(true, 1.5, 0.1, e, 0, 0); this._arm(false, 1.5, 0.1, -e, 0, 0);
      tw = 0.3 * sw; look = -0.55 * sw; sway *= 0.6; dip = 0.2 + 0.35 * bob;
    } else if (mv === 1) { // 두 팔 번쩍: 위로 쭉, 박마다 쿵쿵
      const p = bob;
      this._arm(true, mix(2.75, 2.35, p), 0.15, 0.25 - 0.95 * p * -1, 0, 0); this._arm(false, mix(2.75, 2.35, p), 0.15, 0.25 + 0.95 * p, 0, 0);
      sway *= 1.6; roll = -0.1 * sw; look = 0.2 * sw; lean = -0.06; dip = 0.15 + 0.75 * bob;
    } else if (mv === 2) { // 디스코: 오른팔은 하늘을 찌르고(오른쪽 위) 왼 골반으로 내림, 왼손은 허리
      const up = 0.5 - 0.5 * sw;
      this._arm(false, mix(0.25, 2.35, up), mix(0.75, 0.1, up), mix(-0.5, 0.1, up), mix(0.5, 0, up)); this._arm(true, 0.95, -0.25, -1.75, 0.35);
      tw = mix(0.4, -0.3, up); look = mix(0.35, -0.5, up); roll = mix(-0.04, 0.1, up); sway *= -1.4;
    } else { // 팔 물결: 왼손 끝 → 오른손 끝으로 흘러감
      const w = (i) => 0.42 * Math.sin(PI * (b % 4) - i * 0.85);
      this._arm(true, 1.45 + w(1), 0, w(0) - w(1) + 0.12, 0, -0.4 * w(0)); this._arm(false, 1.45 - w(3), 0, -w(4) + w(3) + 0.12, 0, 0.4 * w(4));
      roll = 0.12 * Math.sin(PI * (b % 4) - 1.7); look = 0.5 * Math.cos(PI * (b % 4) * 0.5); sway = 0.04 * Math.sin(PI * (b % 4) - 1.7); dip = 0.2 + 0.25 * bob;
    }
    void inK;
    this._legs(dip, sway);
    this._set('Hips'); this._set('Spine', lean, tw * 0.4, roll * 0.5); this._set('Spine1', lean, tw * 0.35, roll * 0.3); this._set('Spine2', 0, tw * 0.25, roll * 0.2);
    this._set('Neck', 0, look * 0.4, -roll * 0.5); this._set('Head', 0.1 * bob, look * 0.6, -roll * 0.5);
  }
}
