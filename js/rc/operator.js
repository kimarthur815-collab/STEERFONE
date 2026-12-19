// RC카를 조종하는 레이서 (v0.131 사용자 결정: '시작지점에서 레이서가 조종기로 조종하게', 모델은 말 기수 그대로 — 헬멧·옷은 자리 색)
//   두 손으로 조종기를 가슴 앞에 들고 서서 RC카 쪽을 봄. 핸들·가속에 맞춰 조종기를 기울이고 엄지를 움직임
import * as THREE from 'three';
import { Rider, RiderRag } from '../horse/rider.js';
import { RunnerCar, blank } from '../runner/runner.js';
import { MeshBuilder } from '../carmodel/mesh.js';
import { box, lathe, basisFor } from '../carmodel/geom.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q0 = new THREE.Quaternion(), AX = V(1, 0, 0), UP = V(0, 1, 0), AZ = V(0, 0, 1);
let padKit = null;
// 조종기: 몸통 · 손잡이 둘 · 조종 막대 둘(따로 움직임) · 화면 · 안테나 · 전원 불빛
function padParts() {
  if (padKit) return padKit;
  const geoOf = (f) => { const mb = new MeshBuilder(); f(mb); const g = mb.build().m, o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(g.position, 3)); o.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3)); o.setAttribute('color', new THREE.BufferAttribute(g.color, 3)); o.setIndex(new THREE.BufferAttribute(g.index, 1)); return o; };
  const K = { blk: [0.018, 0.018, 0.02], gry: [0.07, 0.072, 0.08], alu: [0.45, 0.46, 0.48], scr: [0.03, 0.2, 0.24], red: [0.7, 0.03, 0.02] };
  const cyl = (mb, c, ax, r0, r1, len, col, seg = 12) => lathe(mb, 'm', 0, [[0, 0], [r0, 0], [r1, len], [0, len]], { c, ...basisFor(ax) }, seg, { smooth: false, col });
  const body = geoOf((mb) => { // (좌표: x 오른쪽, y 위(조종기 앞면), z 몸 쪽)
    box(mb, 'm', 0, [0, 0, 0], [0.2, 0.045, 0.13], undefined, K.gry); box(mb, 'm', 0, [0, 0.004, 0], [0.214, 0.03, 0.1], undefined, K.blk);
    for (const s of [-1, 1]) { box(mb, 'm', 0, [s * 0.088, -0.012, 0.062], [0.042, 0.05, 0.07], undefined, K.blk); cyl(mb, [s * 0.058, 0.022, -0.01], [0, 1, 0], 0.026, 0.024, 0.004, K.blk, 16); }
    box(mb, 'm', 0, [0, 0.024, 0.032], [0.072, 0.004, 0.038], undefined, K.scr); box(mb, 'm', 0, [0, 0.025, -0.02], [0.012, 0.006, 0.012], undefined, K.red);
    cyl(mb, [0, 0.01, -0.06], [0, 0.82, -0.57], 0.0065, 0.0055, 0.16, K.alu, 8); cyl(mb, [0, 0.14, -0.15], [0, 0.82, -0.57], 0.0042, 0.0034, 0.2, K.alu, 8); cyl(mb, [0, 0.304, -0.264], [0, 0.82, -0.57], 0.008, 0.008, 0.014, K.red, 8);
  });
  const stick = geoOf((mb) => { cyl(mb, [0, 0, 0], [0, 1, 0], 0.004, 0.004, 0.026, K.alu, 8); cyl(mb, [0, 0.024, 0], [0, 1, 0], 0.011, 0.009, 0.008, K.blk, 12); });
  padKit = { body, stick, mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.15 }) };
  return padKit;
}

// (v0.160 사용자 요청 "RC카 조종하는 사람 칠 수 있게" · 사용자 결정 "5초동안 일어나는 거 봐야함") 치인 뒤 5초 (js/rc/owner.js OWNER.t):
//   rag초까지 튕겨 나가 구름 → up초까지 손 짚고 일어남 → back초까지 제자리로 뛰어옴 → grab초에 떨어진 조종기를 집음 → end초 다시 조종
export const FALL = { rag: 2.0, up: 2.95, back: 4.25, grab: 4.52, end: 5, far: [1.2, 0.26, 6.4], fwd: [0.22, 1.5, 4.6], lift: [0.4, 0.17, 4.1] }; // far 날아가는 거리 [처음 m, 빠르기마다, 최대] · fwd 몸이 받는 빠르기 [배, 최소, 최대 m/s] · lift 위로 [처음, 빠르기마다, 최대 m/s + RiderRag 2.4] — 세게 치이면 차 지붕을 넘어감
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const setPose = (p, hip, a, hand, elbow, foot, toe, look = 0) => { p.hip.set(...hip); p.yaw = p.roll = 0; p.look = look; for (let i = 0; i < 5; i++) p.a[i] = a[i]; for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; p.hand[i].set(s * hand[0], hand[1], hand[2]); p.elbow[i].set(s * elbow[0], elbow[1], elbow[2]); p.foot[i].set(s * foot[0], foot[1], i ? foot[2] : foot[3]); p.toe[i] = i ? toe[0] : toe[1]; } };

export class Operator extends THREE.Group {
  constructor(kit, pad = true) { // pad: 조종기를 들었나 (말 기수가 시상대에서 만세할 땐 빈손)
    super();
    this.rider = new Rider(kit); this.add(this.rider);
    const P = padParts(); this.pad = new THREE.Group(); this.add(this.pad);
    const b = new THREE.Mesh(P.body, P.mat); b.castShadow = true; this.pad.add(b);
    this.hasPad = pad; this.pad.visible = pad;
    this.st = [-1, 1].map((s) => { const m = new THREE.Mesh(P.stick, P.mat); m.position.set(s * 0.058, 0.024, -0.01); this.pad.add(m); return m; });
    this.home = new THREE.Vector3(); this.fall = null; this.focus = new THREE.Vector3(); // (v0.160 치임)
    this.s = 0; this.g = 0; this.lk = 0; this.ch = 0; this.pr = 0; this.t = Math.random() * 9; this.dn = 0.2;
    this.tick(0, {});
  }
  setColor(lv) { this.rider.setColor(lv); }
  far(on) { this.rider.far(on); this.pad.visible = this.hasPad && !on; }

  // 치임: dir 날아가는 쪽 (길을 따라, 화면 좌표 길이 1), sp 친 빠르기 m/s, slope 그쪽 오르막 기울기
  knock(dir, sp, slope = 0) {
    const R = this.rider, F = FALL, L = Math.min(F.far[2], F.far[0] + F.far[1] * sp), vf = Math.min(F.fwd[2], Math.max(F.fwd[1], F.fwd[0] * sp)), vu = Math.min(F.lift[2], F.lift[0] + F.lift[1] * sp);
    if (!this.G) { this.G = { kit: R.kit, man: R, ph: 0, lean: 0, turn: 0, t: 0, on: [false, false], run: RunnerCar.prototype._run, apply: RunnerCar.prototype._apply }; this.P = blank(); this._sp = R.bones.map(() => V(0, 0, 0)); this._sq = R.bones.map(() => new THREE.Quaternion()); this._pp = V(0, 0, 0); this._pq = new THREE.Quaternion(); }
    this.position.copy(this.home); this.updateMatrixWorld(true);
    const f = this.fall = { t: 0, dir: dir.clone(), L, slope, yaw: this.rotation.y, phase: 0, at: V(0, 0, 0), v: 0 };
    // 조종기: 손에서 튀어 올라 제자리 바로 옆에 떨어짐
    f.pad = { p: this.pad.getWorldPosition(V(0, 0, 0)), q: this.pad.getWorldQuaternion(new THREE.Quaternion()), v: dir.clone().multiplyScalar(0.35).setY(3.1), w: V(5.5, 1.2, 3.5), rest: false };
    this._hist = [dir.clone().multiplyScalar(vf).setY(vu)]; this.rag = { side: 0 };
    if (!R.rag) R.rag = new RiderRag(R);
    const rg = R.rag; rg.pull = 5; rg.drag = 1.4; rg.far = 12; rg.start(R, this, this._hist[0]);
    rg.o.forEach((o, i) => o.addScaledVector(dir, -(1 - Math.min(1, rg.rest[i].y / 1.7)) * 0.75 * vf / 120)); // (다리부터 채임)
    this.focus.copy(this.home).y += 1.0;
  }
  _snap() { this.rider.bones.forEach((b, i) => { this._sp[i].copy(b.position); this._sq[i].copy(b.quaternion); }); }
  _mixSnap(k, dip = 0) { this.rider.bones.forEach((b, i) => { b.position.lerp(this._sp[i], 1 - k); if (dip) b.position.y -= dip * Math.min(1, b.position.y); b.quaternion.slerp(this._sq[i], 1 - k); }); }
  _padAt(p, q) { const iq = this._iq || (this._iq = new THREE.Quaternion()); iq.copy(this.quaternion).invert(); this.pad.position.copy(p).sub(this.position).applyQuaternion(iq); this.pad.quaternion.copy(iq).multiply(q); }
  // 넘어져 있는 동안 매 프레임. 다 끝나면 false
  fallTick(dt, o) {
    const f = this.fall, F = FALL, R = this.rider, rg = R.rag, K = R.kit.rest, p = this.P, G = this.G; if (!f) return false;
    const t = (f.t += dt), gnd = (x, z) => this.home.y + ((x - this.home.x) * f.dir.x + (z - this.home.z) * f.dir.z) * f.slope, L0 = K.footl.y;
    // 조종기: 튀어 올랐다 떨어져 두어 번 튐 (땅에 닿으면 바로 누움)
    const pd = f.pad, steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
    for (let k = 0; k < steps && !pd.rest; k++) {
      pd.v.y -= 9.81 * h; pd.p.addScaledVector(pd.v, h); const w = pd.w.length(); if (w > 0.01) pd.q.premultiply(Q0.setFromAxisAngle(this._pp.copy(pd.w).divideScalar(w), w * h));
      const y = gnd(pd.p.x, pd.p.z) + 0.03; if (pd.p.y < y && pd.v.y < 0) { pd.p.y = y; if (pd.v.y > -0.7) { pd.rest = true; pd.up = pd.q.clone(); } pd.v.y *= -0.32; pd.v.x *= 0.5; pd.v.z *= 0.5; pd.w.multiplyScalar(0.35); }
    }
    if (pd.rest) pd.q.slerp(this._flat || (this._flat = new THREE.Quaternion()), 1 - Math.exp(-dt * 14)); // (앞면이 위로)
    if (t < F.rag) { // 튕겨 나가 구름: 몸은 레그돌, 이 그림은 따라갈 자리만 옮김
      const e = (1 - Math.exp(-2.4 * t)) / (1 - Math.exp(-2.4 * F.rag)), x = f.L * e;
      this.position.copy(this.home).addScaledVector(f.dir, x); this.position.y = this.home.y + x * f.slope; this.updateMatrixWorld(true);
      if (dt > 0) rg.step(this, dt); rg.pose(R, this);
      f.at.set(0, 0, 0); for (let i = 0; i < 4; i++) f.at.addScaledVector(rg.x[i], 0.25);
      this._focus(f.at.x, Math.max(f.at.y, this.position.y + 0.45), f.at.z, dt, 9); this._padAt(pd.p, pd.q); return true;
    }
    if (f.phase === 0) { // 누운 자리로 옮겨 앉음 (몸은 그대로 있고 그림의 원점만)
      f.phase = 1; const n = this._pp.set(f.at.x, gnd(f.at.x, f.at.z), f.at.z), d = n.clone().sub(this.position).applyQuaternion(this.quaternion.clone().invert());
      this._snap(); for (const b of this._sp) b.sub(d); this.position.copy(n); f.lie = n.clone(); f.yaw = this.rotation.y;
      const to = this._tgt = pd.p.clone().setY(this.home.y), back = to.clone().sub(n); f.D = Math.max(0, back.length() - 0.42); f.run = f.D > 0.05 ? back.normalize() : f.dir.clone().negate(); f.toYaw = Math.atan2(-f.run.x, -f.run.z); // (앞 = −z)
    }
    if (t < F.up) { // 손을 짚고 웅크렸다 일어남
      const k = (t - F.rag) / (F.up - F.rag), a = ss(0.05, 0.62, k), b = ss(0.55, 1, k);
      const sh = 0.5 * Math.sin(Math.min(1, k) * 19) * (1 - k); // (머리를 털며)
      setPose(p, [0, 0.5 + 0.44 * b, 0.12 * (1 - b)], [-0.62 * (1 - b) - 0.03, -0.42 * (1 - b) - 0.06, -0.3 * (1 - b) - 0.06, 0.1, 0.12], [0.24, 0.1 + 0.83 * b, -0.46 * (1 - b) - 0.05], [0.5, -0.2, 0.8], [0.13, L0, -0.12 * (1 - b), 0.34 * (1 - b) + 0.02], [0, -0.7 * (1 - b)], sh);
      G.apply(p); this._mixSnap(a, 0.1 * Math.sin(Math.PI * a)); this._focus(this.position.x, this.position.y + 0.45 + 0.6 * b, this.position.z, dt, 5); this._padAt(pd.p, pd.q); return true;
    }
    const wr = (x) => x - Math.round(x / (2 * Math.PI)) * 2 * Math.PI, turn = ss(0, 0.28, t - F.up);
    if (t < F.back) { // 제자리로 뛰어옴
      const u = (t - F.up) / (F.back - F.up), e = u < 0.18 ? u * u / 0.36 / 0.82 : u > 0.82 ? 1 - (1 - u) * (1 - u) / 0.36 / 0.82 : (u - 0.09) / 0.82, x = f.D * e, v = dt > 0 ? (x - (f.x || 0)) / dt : 0; f.x = x; f.v += (v - f.v) * (1 - Math.exp(-dt * 12));
      this.rotation.y = f.yaw + wr(f.toYaw - f.yaw) * turn; this.position.copy(f.lie).addScaledVector(f.run, x); this.position.y = gnd(this.position.x, this.position.z);
      G.run(p, Math.max(0.2, f.v), dt); G.apply(p); this._focus(this.position.x, this.position.y + 1.0, this.position.z, dt, 5); this._padAt(pd.p, pd.q); return true;
    }
    // 허리를 굽혀 조종기를 집고 → 원래 자세로
    if (f.phase === 1) { f.phase = 2; f.gx = this.position.clone(); this._snap(); this._pp.copy(pd.p); }
    const down = ss(F.back, F.grab, t), q = this.quaternion, g = pd.p.clone().sub(this.position).applyQuaternion(q.clone().invert());
    if (t < F.grab) {
      setPose(p, [0, 0.94 - 0.38 * down, 0.2 * down], [-0.75 * down, -0.5 * down, -0.35 * down, 0.1 * down, 0.2 * down], [0.1, 0.95 + (g.y + 0.04 - 0.95) * down, g.z * down], [0.6, -0.1, 0.7], [0.14, L0, 0.04, 0.1], [0, -0.2]);
      for (let i = 0; i < 2; i++) p.hand[i].x += g.x * down; G.apply(p); this._mixSnap(ss(F.back, F.back + 0.14, t)); this._focus(this.position.x, this.position.y + 0.8, this.position.z, dt, 5); this._padAt(pd.p, pd.q); return true;
    }
    if (f.phase === 2) { f.phase = 3; this._snap(); f.pp = this.pad.position.clone(); f.pq = this.pad.quaternion.clone(); }
    const k = ss(F.grab, F.end, t);
    this.position.copy(f.gx).lerp(this.home, k); this.tick(dt, o); this._mixSnap(k); // (허리를 펴며 제자리로 한 걸음)
    this.pad.position.lerp(f.pp, 1 - k); this.pad.quaternion.slerp(f.pq, 1 - k); this._focus(this.position.x, this.position.y + 1.05, this.position.z, dt, 5);
    if (t >= F.end) { this.fall = null; this.position.copy(this.home); this.yaw = this.rotation.y; return false; }
    return true;
  }
  _focus(x, y, z, dt, r) { this.focus.lerp((this._fv || (this._fv = V(0, 0, 0))).set(x, y, z), 1 - Math.exp(-dt * r)); }

  // o: steer 앞바퀴 각(+ 왼쪽) · gas 0~1 · look 고개를 돌리는 각(+ 왼쪽, rad) · down 고개 숙임 · cheer 만세 0~1 · press 능력 단추를 누르는 정도 0~1
  tick(dt, o) {
    const k = (r) => (dt ? 1 - Math.exp(-dt * r) : 1), R = this.rider, K = R.kit.rest, b = R.b;
    this.t += dt; this.s += ((o.steer || 0) * 2.2 - this.s) * k(10); this.s = Math.max(-1, Math.min(1, this.s)); this.g += ((o.gas || 0) - this.g) * k(9); this.lk += ((o.look || 0) - this.lk) * k(5); this.dn += ((o.down ?? 0.2) - this.dn) * k(4); this.ch += ((o.cheer || 0) - this.ch) * k(6); this.pr += ((o.press || 0) - this.pr) * k(16);
    const t = this.t, br = 0.006 * Math.sin(t * 1.7), s = this.s, ch = this.ch, lk = Math.max(-1.15, Math.min(1.15, this.lk)), hop = ch * 0.05 * Math.abs(Math.sin(t * 7));
    // 몸: 살짝 숙이고 RC카가 도는 쪽으로 몸을 기울임 (조종하는 사람 버릇), 환호하면 폴짝
    const B = new THREE.Quaternion().setFromAxisAngle(AZ, 0.07 * s * (1 - ch)).premultiply(new THREE.Quaternion().setFromAxisAngle(UP, lk * 0.3));
    R.torso(V(0.02 * Math.sin(t * 0.7), K.hips.y - 0.035 + br + hop, 0.02), B, -0.03, -0.08 - 0.03 * this.g, -0.1 + 0.1 * ch, -0.1 - 0.35 * this.dn + 0.35 * ch, -0.12 - 0.5 * this.dn + 0.5 * ch, lk * 0.65);
    const ft = [0.135, 0.15];
    for (const sd of [-1, 1]) {
      const q = sd < 0 ? 'l' : 'r', i = sd < 0 ? 0 : 1;
      R.limb('leg' + q, 'shin' + q, 'foot' + q, V(sd * ft[i], K['foot' + q].y + hop, sd * 0.05 + 0.01), V(sd * 0.25, 0, -1), R.L.leg, R.L.shin);
      b['foot' + q].quaternion.setFromAxisAngle(UP, -sd * 0.2);
    }
    // 조종기: 가슴 앞, 앞면이 얼굴을 봄. 핸들 쪽으로 기울고, 능력을 쓸 땐 앞으로 내밂
    const C = b.chest.position, yaw = new THREE.Quaternion().setFromAxisAngle(UP, lk * 0.35), off = V(0, -0.1 + 0.07 * this.pr, -0.34 - 0.1 * this.pr).applyQuaternion(yaw), P = this.pad;
    P.position.copy(C).add(off); P.quaternion.copy(yaw).multiply(Q0.setFromAxisAngle(AX, 0.62 - 0.45 * this.pr)).multiply(new THREE.Quaternion().setFromAxisAngle(AZ, 0.3 * s));
    const up = V(C.x + 0.3, C.y + 0.62 + 0.05 * Math.sin(t * 9), C.z - 0.08); // (환호: 오른손에 조종기를 들고 번쩍)
    if (ch > 0.01) P.position.lerp(V(up.x, up.y + 0.06, up.z - 0.04), ch);
    for (const sd of [-1, 1]) {
      const q = sd < 0 ? 'l' : 'r', g = V(sd * 0.1, -0.012, 0.085).applyQuaternion(P.quaternion).add(P.position);
      if (ch > 0.01) g.lerp(sd > 0 ? up : V(C.x - 0.36, C.y + 0.58 + 0.05 * Math.sin(t * 9 + 1), C.z - 0.05), ch);
      R.limb('arm' + q, 'fore' + q, 'hand' + q, g, V(sd * (0.55 + 0.4 * ch), -1 + ch, 0.45), R.L.arm, R.L.fore);
      b['hand' + q].quaternion.copy(b['fore' + q].quaternion);
    }
    this.st[0].rotation.set(0, 0, 0.45 * s); this.st[1].rotation.set(-0.45 * this.g, 0, 0);
  }
}
