// 마라토너 (v0.133): 사용자가 트리포로 만든 1.8m 사람 (tools/runner로 다듬음 — 기수와 같은 뼈 17개). 말(js/horse/horse.js)과 같은 자리: scene.js가 자리·방향을 넣고 drive()를 부름
// 동작은 전부 셈: 서기(몸 풀기) · 걷기 · 달리기(빠를수록 보폭·발 빠르기·숙임이 커짐) · 뛰어오르기 · 차 지붕 위 서핑 · 나뒹굴기(레그돌) · 일어나기 · 시상대 춤
import * as THREE from 'three';
import { loadPeople, Rider, RiderRag } from '../horse/rider.js';
import { once } from '../assets.js';
import { PARTS } from '../carmodel/partlist.js';
import { BPM } from '../classic/dance.js';
import { DriftPose } from '../driftpose.js';

const URLS = ['assets/runner/runner.glb', 'assets/runner/runner-far.glb'];
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = THREE.Quaternion, AX = V(1, 0, 0), UP = V(0, 1, 0), AZ = V(0, 0, 1), PI = Math.PI;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const RUN_LOOK = { getUp: 0.6, jump: 0.5 }; // (car.js RUNNER.upT·jump와 같게)
export const loadRunnerKit = once(() => loadPeople(URLS).then((k) => Object.assign(k, { matte: true })));

class RunnerLook {
  constructor(car) { this.car = car; this.horse = true; this.runner = true; this.state = new Uint8Array(PARTS.length); this.color = [0.8, 0.1, 0.1]; this.steps = []; this.reset(); } // (horse: 떨어질 부품·불·배기가 없는 몸)
  get noFx() { return true; }
  reset() { this.ver = -1; this.fire = 0; this.boomT = -1e9; this.flatT = 0; }
  sync(d) { this.ver = d.ver; }
  animate() {}
  detach() {}
  partAt() { return this.car.getWorldPosition(V(0, 0, 0)); }
}

// 자세 하나: 엉덩이 자리 · 몸통 각 · 손발 목표 (말 좌표와 같음: 오른쪽 +x, 위 +y, 뒤 +z)
export const blank = () => ({ hip: V(0, 0.97, 0), yaw: 0, roll: 0, a: [0, 0, 0, 0, 0], look: 0, hand: [V(0, 0, 0), V(0, 0, 0)], elbow: [V(-0.5, -0.3, 1), V(0.5, -0.3, 1)], foot: [V(0, 0, 0), V(0, 0, 0)], toe: [0, 0] });
function blend(o, b, k) { // o ← o와 b를 섞음
  o.hip.lerp(b.hip, k); o.yaw = mix(o.yaw, b.yaw, k); o.roll = mix(o.roll, b.roll, k); o.look = mix(o.look, b.look, k);
  for (let i = 0; i < 5; i++) o.a[i] = mix(o.a[i], b.a[i], k);
  for (let i = 0; i < 2; i++) { o.hand[i].lerp(b.hand[i], k); o.elbow[i].lerp(b.elbow[i], k); o.foot[i].lerp(b.foot[i], k); o.toe[i] = mix(o.toe[i], b.toe[i], k); }
}

export class RunnerCar extends THREE.LOD {
  constructor(kit) {
    super();
    this.runner = true; this.kit = kit; this.rotation.order = 'YXZ';
    this.man = new Rider(kit); this.add(this.man); this.models = [this];
    this.userData.look = new RunnerLook(this);
    this.P = blank(); this.B = blank(); this.ph = Math.random(); this.t = Math.random() * 50; this.vs = 0; this.kAir = 0; this.kRide = 0; this.kRun = 0; this.rush = 0; this.vault = 0; /* (필살기 '잔상': 들어와 있는 정도 · 차를 넘느라 뜬 높이 — js/ult/neon.js) */ this.dp = new DriftPose(); this.rt = 0; this.lean = 0; this.turn = 0; this.up = 1; this.down = false; this.rag = null; this.on = [false, false];
    this._hist = []; this._sp = kit.names.map(() => V(0, 0, 0)); this._sq = kit.names.map(() => new Q());
    this.drive(null, 0);
  }
  far(on) { this.man.far(on); }
  setLodK() {} setDistances() {} setLamps() {}
  setLivery(lv) { this.lv = lv; this.man.setColor(lv); }
  setWheels(spin, steer = 0) { this._steer = steer; }

  // ---------- 자세들 ----------
  _run(p, v, dt) {
    const K = this.kit.rest, f = ss(2, 14, v), top = ss(10, 60, v), hz = v < 0.4 ? 0 : mix(mix(0.85, 1.55, ss(1, 5, v)), 2.75, top), rs = this.rush || 0, ph = (this.ph = (this.ph + hz * (1 + 0.22 * rs) * dt) % 1), c = ph * 2 * PI, mv = ss(0.3, 1.2, v), L = this.L0 || (this.L0 = K.footl.y);
    const duty = mix(0.6, 0.24, f), A = mix(0.24, 0.42, f) * mv, Bk = mix(0.24, 0.62, f) * mv, kick = mix(0.12, 0.62, f) * mv;
    p.hip.set(0, mix(0.975, 0.9, f) + mix(0.012, 0.05, f) * mv * Math.cos(2 * c + 0.6), 0); p.yaw = 0.16 * f * Math.sin(c); p.roll = this.lean; p.look = -p.yaw + this.turn * 0.45;
    const ln = mix(0.02, 0.1, f) + 0.12 * top + 0.13 * rs; p.a[0] = -ln * 0.9; p.a[1] = -ln * 1.5; p.a[2] = -ln * 1.7 + 0.02 * Math.cos(2 * c); p.a[3] = -ln * 0.9; p.a[4] = -0.02 + 0.02 * Math.cos(2 * c);
    const st = this._steps || (this._steps = []);
    for (let i = 0; i < 2; i++) {
      const sd = i ? 1 : -1, u = (ph + i * 0.5) % 1, x = sd * mix(0.11, 0.07, f); let y = L, z, toe = 0;
      if (u < duty) { const w = u / duty; z = mix(-A, Bk, w); const off = ss(0.6, 1, w); y += 0.1 * off * mv; toe = -0.75 * off * mv + 0.22 * (1 - ss(0, 0.18, w)) * mv * (1 - f); } else {
        const w = (u - duty) / (1 - duty); z = mix(Bk, -A, ss(0, 1, w * 0.94 + 0.06 * w * w)) + 0.1 * f * Math.sin(PI * w); y += 0.1 * (1 - ss(0, 0.3, w)) * mv + kick * Math.sin(PI * Math.pow(w, 0.78)) + 0.16 * f * Math.sin(PI * ss(0.35, 1, w)); toe = mix(-0.75, 0.15, ss(0.1, 0.8, w)) * mv - 0.75 * f * Math.sin(PI * ss(0, 0.7, w));
      }
      const on = u < duty && v > 1; if (on && !this.on[i]) st.push(i); this.on[i] = on;
      p.foot[i].set(x, y, z); p.toe[i] = toe;
      // 팔: 반대쪽 다리와 같이 — 팔꿈치를 굽혀 앞은 가슴, 뒤는 엉덩이 옆
      const s = -Math.cos(c + i * PI + 0.5), w = 0.5 + 0.5 * s, C = mix(1.22, 1.16, f) + p.hip.y - 0.97;
      p.hand[i].set(sd * mix(mix(0.27, 0.3, f), 0.13, w), mix(mix(0.93, 0.98, f), mix(1.0, 1.3, f), w) + C - 1.2, mix(mix(0.02, 0.27, f), mix(-0.12, -0.42, f) - ln * 0.5, w)).lerp(V(sd * 0.25, 0.93, -0.02), 1 - mv);
      p.elbow[i].set(sd * 0.55, -0.35, 1);
    }
  }
  _idle(p) { // 출발 전: 제자리에서 통통 + 팔 털기
    const t = this.t, b = Math.abs(Math.sin(t * 5.2)), L = this.kit.rest.footl.y, al = Math.sin(t * 5.2);
    p.hip.set(0.015 * Math.sin(t * 2.6), 0.94 + 0.045 * b, 0); p.yaw = 0.05 * Math.sin(t * 2.6); p.roll = 0; p.look = 0.25 * Math.sin(t * 0.7); p.a = [-0.03, -0.06, -0.08, -0.03, 0];
    for (let i = 0; i < 2; i++) { const sd = i ? 1 : -1, h = Math.max(0, al * sd); p.foot[i].set(sd * 0.11, L + 0.075 * h, 0.02); p.toe[i] = -0.45 * h; p.hand[i].set(sd * 0.25, 1.0 + 0.03 * Math.sin(t * 10.4 + i), -0.18 - 0.06 * h); p.elbow[i].set(sd * 0.5, -0.4, 1); }
  }
  _leap(p) { // 공중: 한 무릎을 높이 들고 두 팔을 번쩍
    const L = this.kit.rest.footl.y, w = 0.05 * Math.sin(this.t * 14); p.hip.set(0, 1.0, 0); p.yaw = 0.12; p.roll = this.lean; p.look = 0; p.a = [-0.16, -0.14, -0.06, 0.02, 0.1];
    p.foot[0].set(-0.1, L + 0.42, -0.42); p.foot[1].set(0.1, L + 0.26, 0.55); p.toe = [0.1, -1.1]; p.hand[0].set(-0.42, 1.62 + w, 0.02); p.hand[1].set(0.34, 1.82 - w, -0.22); p.elbow[0].set(-1, -0.2, 0.4); p.elbow[1].set(1, -0.2, 0.4);
  }
  _hurdle(p) { // (필살기 '잔상') 차를 넘을 때: 한 다리를 앞으로 뻗고 몸을 숙여 낮고 길게
    const L = this.kit.rest.footl.y, w = 0.02 * Math.sin(this.t * 17); p.hip.set(0, 1.0, 0); p.yaw = 0.16; p.roll = this.lean; p.look = -0.1; p.a = [-0.30, -0.30, -0.24, 0.10, 0.24];
    p.foot[0].set(-0.09, L + 0.56, -0.66); p.foot[1].set(0.13, L + 0.44, 0.62); p.toe = [0.25, -1.25]; p.hand[0].set(-0.36, 1.02 + w, 0.44); p.hand[1].set(0.17, 1.26 - w, -0.56); p.elbow[0].set(-0.7, -0.1, 1); p.elbow[1].set(0.7, -0.6, 0.6);
  }
  _surf(p) { // 지붕 위: 옆으로 서서 무릎을 굽히고 두 팔로 중심 잡기 (앞 = 왼발)
    const t = this.t, L = this.kit.rest.footl.y, s = Math.sin(t * 2.3), s2 = Math.sin(t * 3.7 + 1); p.hip.set(0.02 * s, 0.72 + 0.025 * s2, 0.02); p.yaw = -1.05 + 0.08 * s; p.roll = 0.1 * s - this.turn * 0.25; p.look = 0.85; p.a = [-0.28, -0.22, 0.02, 0.05, 0.02];
    p.foot[0].set(-0.04, L, -0.3); p.foot[1].set(0.05, L, 0.28); p.toe = [0, 0];
    p.hand[0].set(-0.1 + 0.05 * s2, 1.32 + 0.1 * s, -0.66); p.hand[1].set(0.12 - 0.05 * s2, 1.34 - 0.1 * s, 0.62); p.elbow[0].set(0.2, -1, -0.2); p.elbow[1].set(0.2, -1, 0.2);
  }
  // (v0.145) 드리프트: 안쪽 무릎을 깊이 굽혀 주저앉고 바깥 다리를 쭉 뻗어 신발로 버팀, 안쪽 손은 땅을 짚고 바깥 팔은 뒤로 번쩍 (s: + 왼쪽으로 돎)
  _slide(p, s, b) {
    const L = this.kit.rest.footl.y, j = 0.012 * Math.sin(this.t * 47), j2 = 0.01 * Math.sin(this.t * 61 + 1), o = s > 0 ? 1 : 0, i = 1 - o, f = Math.cos(Math.min(1.5, b * 0.8)); // o 바깥 · i 안쪽, f: 앞으로 뻗는 만큼 (옆으로 많이 미끄러질수록 옆으로)
    p.hip.set(-s * 0.1, 0.44 + j, 0.1); p.yaw = -s * 0.25; p.roll = s * 0.72; p.look = -s * 0.5; p.a = [-0.34, -0.42, -0.46, 0.14, 0.3];
    p.foot[o].set(s * (0.64 - 0.14 * f), L + j2, -0.16 - 0.38 * f); p.toe[o] = 0.3; p.foot[i].set(-s * 0.2, L + 0.02, 0.2); p.toe[i] = -0.5;
    p.hand[i].set(-s * 0.66, 0.06 + j2, -0.26); p.elbow[i].set(-s * 0.6, 0.3, 0.8); p.hand[o].set(s * 0.5, 1.42 + 2 * j, 0.42); p.elbow[o].set(s * 0.6, -0.5, 0.8);
  }
  _dance(p, T, win) { // 시상대: 1등은 네 동작 × 8박, 2·3등은 박수
    const b = T / (60 / BPM), n = Math.floor(b), u = b - n, mv = win ? Math.floor(b / 8) % 4 : 4, go = ss(0, 0.4, u), alt = n % 2 ? 1 : -1, sw = mix(-alt, alt, go), bob = 0.5 - 0.5 * Math.cos(2 * PI * u), L = this.kit.rest.footl.y;
    p.hip.set(0.09 * sw, 0.95 - 0.07 * bob, 0); p.yaw = 0; p.roll = 0.06 * sw; p.look = 0.2 * sw; p.a = [0, -0.03, -0.03, 0, 0.05 - 0.1 * bob]; p.toe = [0, 0];
    for (let i = 0; i < 2; i++) { const sd = i ? 1 : -1; p.foot[i].set(sd * 0.2, L + (sd === -alt ? 0.05 * Math.sin(PI * go) : 0), 0.02); p.elbow[i].set(sd, -0.5, 0.5); }
    const H = p.hand;
    if (mv === 0) { // 두 주먹 번쩍번쩍
      for (let i = 0; i < 2; i++) { const sd = i ? 1 : -1; H[i].set(sd * 0.3, 1.95 - 0.3 * bob, -0.08); } p.hip.y += 0.05 * Math.sin(PI * u); p.foot[0].y += 0.07 * Math.sin(PI * u); p.foot[1].y += 0.07 * Math.sin(PI * u); p.a[4] = 0.15;
    } else if (mv === 1) { // 디스코 찌르기
      const s = Math.floor(b / 4) % 2 ? 0 : 1, sd = s ? 1 : -1, k = 0.5 - 0.5 * sw; H[s].set(sd * mix(-0.2, 0.5, k), mix(0.95, 1.95, k), mix(-0.25, -0.12, k)); H[1 - s].set(-sd * 0.24, 1.0, 0.06); p.elbow[1 - s].set(-sd, 0, 0.6); p.yaw = -sd * mix(-0.3, 0.25, k); p.look = sd * -mix(-0.2, 0.5, k); p.roll = sd * 0.1 * (k - 0.5);
    } else if (mv === 2) { // 제자리 달리기 (무릎 높이)
      const i = alt > 0 ? 1 : 0, sd = i ? 1 : -1, k = Math.sin(PI * u); p.hip.set(0, 0.95 + 0.03 * k, 0); p.roll = 0; p.foot[i].set(sd * 0.12, L + 0.5 * k, -0.3 * k); p.toe[i] = -0.3 * k; p.foot[1 - i].set(-sd * 0.12, L, 0.02); H[1 - i].set(-sd * 0.14, 1.35, -0.4 * k - 0.1); H[i].set(sd * 0.3, 1.0, 0.2 * k); p.yaw = -sd * 0.15 * k;
    } else if (mv === 3) { // 팔 크게 돌리며 옆걸음
      const a = PI * b; p.hip.x = 0.16 * Math.sin(a * 0.5); H[0].set(-0.3 + 0.3 * Math.sin(a), 1.5 + 0.38 * Math.cos(a), -0.25); H[1].set(0.3 + 0.3 * Math.sin(a), 1.5 + 0.38 * Math.cos(a), -0.25); p.roll = -0.12 * Math.sin(a); p.look = -0.4 * Math.sin(a);
    } else { const cl = Math.abs(Math.cos(PI * b)); H[0].set(-0.03 - 0.16 * (1 - cl), 1.32, -0.36); H[1].set(0.03 + 0.16 * (1 - cl), 1.32, -0.36); p.hip.x *= 0.4; }
  }
  // 자세 → 뼈
  _apply(p) {
    const R = this.man, K = this.kit.rest, b = R.b, B = new Q().setFromAxisAngle(AZ, p.roll).multiply(new Q().setFromAxisAngle(UP, p.yaw));
    R.torso(p.hip, B, ...p.a, p.look);
    // 발 (엉덩이가 도는 만큼 무릎 쪽도)
    for (let i = 0; i < 2; i++) {
      const q = i ? 'r' : 'l', sd = i ? 1 : -1, kn = V(sd * 0.22, 0, -1).applyAxisAngle(UP, p.yaw * 0.7);
      R.limb('leg' + q, 'shin' + q, 'foot' + q, p.foot[i], kn, R.L.leg, R.L.shin);
      b['foot' + q].quaternion.setFromAxisAngle(UP, p.yaw * 0.8 - sd * 0.08).multiply(new Q().setFromAxisAngle(AX, p.toe[i]));
      R.limb('arm' + q, 'fore' + q, 'hand' + q, p.hand[i], p.elbow[i], R.L.arm, R.L.fore); b['hand' + q].quaternion.copy(b['fore' + q].quaternion);
    }
    void K;
  }

  // 매 프레임. o: 보이는 상태 { u, v, wu, air, down, ride, dance, rank, accLat, dmg }
  drive(o, dt, time = 0) {
    const L = this.userData.look, u = o ? o.wu ?? o.u ?? 0 : 0, vl = o ? o.v || 0 : 0, down = !!(o && (o.down || (o.dmg && o.dmg.dead))), ride = !!(o && o.ride), K = (r) => 1 - Math.exp(-Math.min(dt, 0.1) * r), p = this.P, B = this.B;
    this.t += dt; void time;
    const q = new Q().setFromAxisAngle(UP, this.rotation.y), now = V(-vl, 0, -u).applyQuaternion(q);
    this._hist.push(now); if (this._hist.length > 9) this._hist.shift();
    if (down) { // 나뒹굴기
      if (!this.down || (this._px && this._px.distanceToSquared(this.position) > 64)) {
        if (!this.rag) { this.rag = new RiderRag(this.man); this.rag.pull = 22; this.rag.drag = 7; this.rag.far = 3; }
        this.rag.side = this.fallSide || (Math.random() < 0.5 ? 1 : -1); this.fallSide = 0; this.rag.start(this.man, this, now); this.rag.lift((o.hu || 0) * 0.85 - 2.4); // (v0.154 fallSide: 정해진 쪽으로 넘어짐 — 자리 뺏기)
      }
      if (dt > 0) this.rag.step(this, dt);
      this.rag.pose(this.man, this); this.up = 0; this.down = true; (this._px || (this._px = V(0, 0, 0))).copy(this.position);
      this.man.bones.forEach((b, i) => { this._sp[i].copy(b.position); this._sq[i].copy(b.quaternion); });
      return;
    }
    this.down = false; (this._px || (this._px = V(0, 0, 0))).copy(this.position);
    this.vs += (Math.abs(u) - this.vs) * K(9); this.lean += (clamp((o ? o.accLat || 0 : 0) * 0.022, -0.34, 0.34) - this.lean) * K(7); this.turn += (clamp((this._steer || 0) * 2.2, -1, 1) - this.turn) * K(6);
    this.rt = ride ? this.rt + dt : 0;
    const air = !!(o && o.air) || (ride && this.rt < RUN_LOOK.jump) || this.vault > 0.18, surf = ride && this.rt >= RUN_LOOK.jump;
    this.kRun += ((this.vs > 0.6 ? 1 : 0) - this.kRun) * K(8); this.kAir += ((air ? 1 : 0) - this.kAir) * K(air ? 16 : 12); this.kRide += ((surf ? 1 : 0) - this.kRide) * K(14);
    if (o && o.dance != null) { this._dance(p, o.dance, (o.rank || 0) === 0); } else {
      this._run(p, this.vs, dt);
      if (this.kRun < 0.99) { this._idle(B); blend(p, B, 1 - this.kRun); }
      const dk = this.dp.update(o, dt, air || ride); if (Math.abs(dk) > 0.01) { this._slide(B, dk > 0 ? 1 : -1, this.dp.b); blend(p, B, ss(0, 1, Math.abs(dk))); }
      if (this.kAir > 0.01) { if (this.rush > 0) this._hurdle(B); else this._leap(B); blend(p, B, this.kAir); }
      if (this.kRide > 0.01) { this._surf(B); blend(p, B, this.kRide); }
    }
    this._apply(p);
    if (this.up < 1) { // 일어나기: 누운 자세에서 웅크렸다 벌떡
      this.up = Math.min(1, this.up + dt / RUN_LOOK.getUp); const k = ss(0, 1, this.up), dip = -0.28 * Math.sin(PI * k);
      this.man.bones.forEach((b, i) => { b.position.lerp(this._sp[i], 1 - k); b.position.y += dip * Math.min(1, b.position.y); b.quaternion.slerp(this._sq[i], 1 - k); });
    }
    // 발 디딤 → 화면 좌표 (wreck.js가 먼지·발소리)
    const st = this._steps;
    if (o && o.dance == null && this.dp.puff(dt)) { this.updateMatrixWorld(true); const f = p.foot[this.dp.k > 0 ? 1 : 0]; (L.slide || (L.slide = [])).push(V(f.x, 0.04, f.z).applyMatrix4(this.matrixWorld)); }
    if (st && st.length) { if (dt > 0 && Math.abs(this.dp.k) < 0.4 && this.kRun > 0.5 && this.kAir < 0.4 && !ride && this.up >= 1 && L.steps.length < 4) { this.updateMatrixWorld(true); for (const i of st) L.steps.push(V(i ? 0.08 : -0.08, 0.02, -0.2).applyMatrix4(this.matrixWorld)); } st.length = 0; }
  }
}
