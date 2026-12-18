// RC카를 조종하는 레이서 (v0.131 사용자 결정: '시작지점에서 레이서가 조종기로 조종하게', 모델은 말 기수 그대로 — 헬멧·옷은 자리 색)
//   두 손으로 조종기를 가슴 앞에 들고 서서 RC카 쪽을 봄. 핸들·가속에 맞춰 조종기를 기울이고 엄지를 움직임
import * as THREE from 'three';
import { Rider } from '../horse/rider.js';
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

export class Operator extends THREE.Group {
  constructor(kit, pad = true) { // pad: 조종기를 들었나 (말 기수가 시상대에서 만세할 땐 빈손)
    super();
    this.rider = new Rider(kit); this.add(this.rider);
    const P = padParts(); this.pad = new THREE.Group(); this.add(this.pad);
    const b = new THREE.Mesh(P.body, P.mat); b.castShadow = true; this.pad.add(b);
    this.hasPad = pad; this.pad.visible = pad;
    this.st = [-1, 1].map((s) => { const m = new THREE.Mesh(P.stick, P.mat); m.position.set(s * 0.058, 0.024, -0.01); this.pad.add(m); return m; });
    this.s = 0; this.g = 0; this.lk = 0; this.ch = 0; this.pr = 0; this.t = Math.random() * 9; this.dn = 0.2;
    this.tick(0, {});
  }
  setColor(lv) { this.rider.setColor(lv); }
  far(on) { this.rider.far(on); this.pad.visible = this.hasPad && !on; }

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
