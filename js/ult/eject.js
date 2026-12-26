// '오토바이 날리기' 그림 (오토바이 필살기): 왼손이 시한폭탄을 연료통에 탁 붙임 (js/ult/c4.js — 숫자가 줄고 불이 깜빡이며 점점 빨리 삑삑) → 회전수를 올리는 동안 커지는 배기 불길과 뒷바퀴 연기 → 레이서가 뛰어오르고 빈 오토바이가 불을 뿜으며 앞으로
//   → 노린 자리에서 폭발 (js/ult/boom.js) · 부품과 바퀴가 튕겨 날아감 → 뒤에서 달려온 새 오토바이가 밑으로 들어와 받음. 내 화면은 1인칭 (js/ult/eyes.js)
//   보기의 th(켠 뒤 초)·tk(노린 차 번호)와 자리만 보고 그림 → 남의 것·리플레이도 같은 모습. 날아가는 길은 js/ult/bike.js rocketAt
import * as THREE from 'three';
import { EJECT, BEEPS, fuseLeft, rocketAt } from './bike.js';
import { along } from './classic.js';
import { BikeCar } from '../bike/bike.js';
import { PART } from '../carmodel/partlist.js';
import { Boom } from './boom.js';
import { Eyes } from './eyes.js';
import { C4 } from './c4.js';

const V = THREE.Vector3, rand = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); }, PI = Math.PI;
const JET = { dir: [0.06, 0.16, 1], outer: { len: 2.6, w: 0.15, c0: [3.6, 1.05, 0.14], c1: [1.8, 0.18, 0.012] }, core: { len: 1.5, w: 0.066, c0: [3.2, 4.4, 8.6], c1: [1.6, 0.9, 2.2] }, beads: 5, gap: 0.24 };
const PIECES = ['splitter', 'door_l', 'door_r', 'hood', 'mirror_l', 'mirror_r', 'skirt_r', 'bumperR'];
const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _d2 = new V(), P = {}, Q = {};
const dustOf = (T, v) => (T.dust ? T.dust(v.x, v.y) : T.winter ? [0.84, 0.90, 0.98] : T.desert ? [0.60, 0.395, 0.245] : T.city ? [0.62, 0.67, 0.75] : [0.62, 0.58, 0.52]);
// 보기의 정확한 코스 거리 (hint는 표본 번호라 칸마다 튐)
const sOf = (v, T) => { const i = v.hint >= 0 ? Math.min(T.count - 1, Math.round(v.hint)) : 0; return T.s[i] + (v.x - T.x[i]) * T.tx[i] + (v.y - T.y[i]) * T.ty[i]; };

export class EjectView {
  constructor(scene, tier = 'high') { this.scene = scene; this.k = tier === 'min' || tier === 'low' ? 0.45 : tier === 'mid' ? 0.75 : 1; this.cars = new Map(); this.pool = []; this.c4 = []; this.boom = new Boom(scene, tier); this.eyes = new Eyes(tier); this.warm = 0; this.kick = 0; this.near = 0; this.fr = []; this.ready = this.boom.ready; }
  get meshes() { return [...this.boom.meshes, ...this.pool.map((p) => p.g)]; }
  clear() { for (const E of this.cars.values()) this._drop(E); this.cars.clear(); this.boom.clear(); this.eyes.hide(); this.kick = this.near = 0; }
  // 빈 오토바이 한 대 (같은 색)
  _ghost(g) { let p = this.pool.find((q) => !q.use); if (!p) { p = { g: new BikeCar(g.kit), use: false }; p.g.visible = false; p.g.name = 'eject-bike'; p.g.userData.spin = 0; this.scene.add(p.g); this.pool.push(p); } p.use = true; if (g.lv) p.g.setLivery(g.lv); p.g.visible = true; p.g.userData.look.reset(); for (const k of ['lean', 'wh', '_steer', '_spin', '_sp0', 'yaw']) p.g[k] = g[k]; p.g.userData.spin = g.userData.spin || 0; p.g._px = null; return p; }
  _drop(E) { if (E.p) { E.p.use = false; E.p.g.visible = false; E.p = null; } this._c4off(E); }
  _c4off(E) { if (E.c4) { E.c4.use = false; E.c4.off(); E.c4 = null; } }
  // 시한폭탄: 손에 들렸다가 연료통에 붙고, 뛰어오른 뒤엔 날아가는 오토바이를 따라감. 남은 초가 BEEPS만큼일 때마다 삑 하고 불이 켜짐
  _c4(E, tilt, v, th, dt, W, D) {
    const l0 = fuseLeft(E.th), left = fuseLeft(th), at = E.rp && E.p ? E.rp : null, x = at ? at.x : v.x, y = at ? -at.z : v.y; E.lit = Math.max(0, (E.lit || 0) - dt);
    if (E.th < EJECT.stick && th >= EJECT.stick && th < EJECT.stick + 0.4) W.sounds.push({ k: 'c4-stick', x, y, gain: 1, rate: 1 }); if (left >= 0) for (const b of BEEPS) if (l0 >= b && left < b) { E.lit = 0.11; if (left > b - 0.3) W.sounds.push({ k: 'c4-beep', x, y, gain: b < 0.2 ? 0.8 : 1, rate: b < 0.2 ? 1.12 : 1, hear: 26, far: 130 }); }
    if (!this.eyes.ok || !this.eyes.bomb || th < 0.2 || D > 240) { this._c4off(E); return; } if (!E.c4) { E.c4 = this.c4.find((c) => !c.use); if (!E.c4) this.c4.push((E.c4 = new C4(this.eyes.bomb, this.eyes.mat))); E.c4.use = true; }
    E.c4.put(tilt, th, left, left >= 0 ? (left < 0.05 ? 1.3 : Math.max(at ? 0.22 : 0.08, sm(E.lit / 0.05))) : 0, this.boom.U.uGain.value);
  }

  // list = [[그림, 보기]] (js/scene.js), W = js/env/wreck.js, expo 지금 화면 노출. 그림마다 drive()가 끝난 뒤
  update(list, dt, W, expo = 0.387) {
    const T = W.track; let near = 0; this.time = (this.time || 0) + dt; this.kick = Math.max(0, this.kick - dt * 2.2);
    if (!this.eyes.ok && !this.eyes._p && list.some(([g]) => g && g.bike)) this.eyes.load(); // (오토바이가 나오는 판에서만)
    if (this.wg && !(this.warm > 0)) { if (!this.wg.use) this.wg.g.visible = false; this.wg = null; }
    if (this.warm > 0) { this.boom.warm = this.warm--; const b = list.find(([g]) => g && g.bike); if (b && !this.pool.length) { this.wg = this._ghost(b[0]); this.wg.use = false; this.wg.g.position.set(0, -500, 0); } } // (날아갈 오토바이도 땅속에서 몇 장 그려 셰이더를 준비)
    list.forEach(([g, v], k) => {
      const th = g && v && g.bike && !v.gone ? v.th || 0 : 0; let E = this.cars.get(k);
      if (!(th > 0)) { if (E) { this._drop(E); this.cars.delete(k); } return; }
      if (!E || E.g !== g || th < E.th - 0.5) { if (E) this._drop(E); this.cars.set(k, (E = { g, th: 0, t0: th, p: null, R: null, boom: null, tb: -1, sm: 0, jet: 0, land: false })); }
      const D = Math.hypot(v.x - W.view.x, v.y + W.view.z); near = Math.max(near, clamp(1.2 - D / 60, 0, 1)); this._one(E, g, v, th, k, list, dt, W, T, D); E.th = th;
    });
    this.near = near; this.boom.update(dt, W, expo); this.expo = expo;
  }
  _one(E, g, v, th, k, list, dt, W, T, D) {
    const tu = th - EJECT.rev, ch = Math.cos(v.heading), sh = Math.sin(v.heading), u = v.u || 0, far = D > 240, vel = _d.set(u * ch, 0, -u * sh); g.updateMatrixWorld(true);
    if (tu < 0) { // 안장에서 회전수를 올림
      const go = EJECT.stick + 0.04; if (E.th < go && th >= go && th < go + 0.3) W.sounds.push({ k: 'eject-rev', x: v.x, y: v.y, gain: 1, rate: 1 }); const r = sm((th - go) / 0.48); this._c4(E, g.tilt, v, th, dt, W, D); if (!far) { this._jet(g, W, r, 0.55 + 0.9 * r); this._spin(E, g, v, vel, dt, W, r); } return;
    }
    // 뛰어오름: 타던 오토바이는 앞으로
    if (!E.R) { E.R = { s: sOf(v, T), d: v.d || 0, u: Math.max(8, u) }; E.p = this._ghost(g); E.o = null; if (!E.t0 || E.t0 < EJECT.rev + 0.3) { if (!far) this._go(g, v, vel, W, T); W.sounds.push({ k: 'eject-go', x: v.x, y: v.y, gain: 1, rate: 1 }); } }
    const gz = along(T, sOf(v, T), P).z, h = Math.max(0, v.z - gz);
    if (tu < EJECT.boom) {
      const o = v.tk >= 0 && v.tk < list.length && list[Math.round(v.tk)] ? list[Math.round(v.tk)][1] : null, tg = o && Math.round(v.tk) !== k ? { trackS: sOf(o, T), trackD: o.d || 0 } : null; this._rocket(E, v, tu, tg, dt, W, T, far); if (E.p) this._c4(E, E.p.g.tilt, v, th, dt, W, D);
    } else if (!E.boom) { const r = rocketAt(E.R, E.tg, EJECT.boom, T, Q), q = along(T, r.s, P); E.boom = new V(q.x - q.ty * r.d, q.z, -(q.y + q.tx * r.d)); E.bv = new V(q.tx * E.R.u * 0.22, 0, -q.ty * E.R.u * 0.22); E.tb = tu - EJECT.boom; this._c4off(E); if (E.tb < 0.5) this._bang(E, W, T); if (E.p) { E.p.use = false; E.p.g.visible = false; E.p = null; } }
    if (E.boom) { E.tb += dt; E.boom.addScaledVector(E.bv, dt * Math.exp(-E.tb * 1.7)); }
    // 새 오토바이: 뒤에서 달려와 밑으로
    const air = tu < EJECT.air && h > 0.02; if (air && !g.ej.away && !far) { this._jet(g, W, 0.8, 0.8); this._wake(E, g, v, vel, dt, W, T, gz); }
    if (!air && !E.land && tu >= EJECT.air - 0.05) { E.land = true; if (tu < EJECT.air + 0.4) { W.sounds.push({ k: 'eject-land', x: v.x, y: v.y, gain: 1, rate: 1 }); if (!far) this._thump(g, v, vel, W, T, gz); } }
    if (E.land && !far) this._jet(g, W, Math.max(0, 1 - (tu - EJECT.air) / 0.9), 1.1);
  }
  // 날아가는 빈 오토바이
  _rocket(E, v, tu, tg, dt, W, T, far) {
    E.tg = tg || E.tg || null; const p = E.p; if (!p) return; const g = p.g, r = rocketAt(E.R, E.tg, tu, T, Q), s = r.s, d = r.d, k = r.k, q = along(T, s, P), x = q.x - q.ty * d, y = q.y + q.tx * d, r2 = rocketAt(E.R, E.tg, tu + 0.03, T, {}), q2 = along(T, r2.s, {}), x2 = q2.x - q2.ty * r2.d, y2 = q2.y + q2.tx * r2.d, sp = Math.hypot(x2 - x, y2 - y) / 0.03, hd = Math.atan2(y2 - y, x2 - x);
    // 뛰어오른 순간의 자리에서 이어지게
    if (!E.off) E.off = { x: v.x - x, y: v.y - y, h: v.heading - hd }; const f = 1 - sm(tu / 0.45), hop = 0.9 * sm((k - 0.86) / 0.14); g.position.set(x + E.off.x * f, q.z + 0.006 + hop, -(y + E.off.y * f)); g.rotation.set(Math.atan2(q2.z - q.z, sp * 0.03), hd + Math.atan2(Math.sin(E.off.h), Math.cos(E.off.h)) * f - PI / 2 + 0.05 * Math.sin(tu * 13) * k, 0);
    g.userData.spin += (sp / 0.33) * dt; g.setWheels(g.userData.spin, 0.12 * Math.sin(tu * 17)); g.drive({ u: sp, v: 0, accLat: 0, whl: k < 0.8, boost: true, dmg: null }, dt); g.tilt.rotation.x += 0.35 * hop; g.updateMatrixWorld(true); E.rp = (E.rp || new V()).copy(g.position); E.rv = (E.rv || new V()).set(Math.cos(hd) * sp, 0, -Math.sin(hd) * sp);
    if (far) return; this._jet(g, W, 1, 1.7 + 0.9 * Math.exp(-tu * 5), 1.9); this._wake(E, g, null, E.rv, dt, W, T, q.z);
  }
  // 배기 불길
  _jet(g, W, k, len, fat = 1) {
    if (!(k > 0.02)) return; const T = g.tilt, dir = _c.set(...JET.dir).transformDirection(T.matrixWorld), tip = _a.set(...g.kit.exTip).applyMatrix4(T.matrixWorld).addScaledVector(dir, -0.03), fl = () => 1 + (Math.random() * 2 - 1) * 0.18;
    for (const [core, J] of [[0, JET.outer], [1, JET.core]]) { const b = _b.copy(tip).addScaledVector(dir, J.len * len * k * fl()), y = W.ground(b.x, b.z, b.y) + 0.42; if (b.y < y && y - b.y < 3) b.y = y; W.jets.add(tip, b, -J.w * (0.8 + 0.25 * len) * fat, Math.min(1, k * 1.4), 0.37, core, J.c0, J.c1); } // (앞바퀴가 들리면 불길이 길에 부딪혀 바닥을 따라 흐름)
    if (fat > 1.2) for (let i = 0; i < JET.beads; i++) { const q = _d2.copy(tip).addScaledVector(dir, JET.gap * (i + 0.7) * fl()), s = 1 - i / (JET.beads + 0.6); W.jets.add(q, _b.copy(q).addScaledVector(dir, 0.16 * s), 0.075 * s, s, 0.37, 1, [8, 7.6, 8.4], [5, 4, 4.4]); } // 마디마다 밝은 점
  }
  // 뒷바퀴가 헛돌며 나는 연기
  _spin(E, g, v, vel, dt, W, r) {
    E.sm += dt * 95 * r * this.k; const ch = Math.cos(v.heading), sh = Math.sin(v.heading), y0 = W.ground(v.x, -v.y, v.z); while (E.sm >= 1) { E.sm -= 1; const s = rand(0.9, 2.2), q = Math.random() * dt, o = rand(1, 5), sd = rand(-1.3, 1.3); W.fx.main.smoke.emit(v.x - 0.85 * ch - vel.x * q, y0 + 0.2 + s * 0.30, -(v.y - 0.85 * sh) - vel.z * q, vel.x * rand(0.25, 0.6) - ch * o - sh * sd, rand(0.3, 1.3), vel.z * rand(0.25, 0.6) + sh * o - ch * sd, rand(0.5, 1.2), 0.35, s, 0.80, 0.80, 0.82, 0.10 * r + 0.02, 0.02); }
    if (W.skids && r > 0.5) W.skids.add(`ej${E.id ?? (E.id = ++ID)}`, v.x - 0.72 * ch, y0, -(v.y - 0.72 * sh), 0.9, vel.length() * dt * 2 + 0.5);
  }
  // 박차고 나가는 순간: 불길·연기·먼지 고리
  _go(g, v, vel, W, T) {
    const fx = W.fx.main, c = dustOf(T, v), ch = Math.cos(v.heading), sh = Math.sin(v.heading), y0 = W.ground(v.x, -v.y, v.z), rx = v.x - 0.9 * ch, rz = -(v.y - 0.9 * sh);
    for (let i = 0; i < 46 * this.k; i++) { const s = rand(1.2, 3), a = rand(-0.7, 0.7), o = rand(3, 13); fx.smoke.emit(rx, y0 + 0.25 + s * 0.34, rz, vel.x * rand(0.3, 0.7) - Math.cos(v.heading + a) * o, rand(0.4, 2.2), vel.z * rand(0.3, 0.7) + Math.sin(v.heading + a) * o, rand(0.6, 1.4), 0.4, s, 0.62, 0.62, 0.64, 0.085, 0.02); }
    for (let i = 0; i < 34 * this.k; i++) { const a = Math.random() * 6.283, o = rand(6, 15), s = rand(1.3, 2.8); fx.smoke.emit(v.x + Math.cos(a), y0 + 0.2 + s * 0.32, -v.y + Math.sin(a), vel.x * 0.85 + Math.cos(a) * o, rand(0.1, 0.8), vel.z * 0.85 + Math.sin(a) * o, rand(0.4, 0.9), 0.5, s, c[0], c[1], c[2], 0.09, 0.01); }
    for (let i = 0; i < 40 * this.k; i++) { const h = Math.random(), s = rand(0.2, 0.8), a = rand(-0.8, 0.8), o = rand(3, 12); fx.spark.emit(rx, y0 + 0.08, rz, vel.x * s - Math.cos(v.heading + a) * o, rand(0.6, 5), vel.z * s + Math.sin(v.heading + a) * o, rand(0.2, 0.6), rand(0.014, 0.028), 0.005, 14 + 10 * h, 5 + 6 * h, 1 + 2 * h, 1, 1, y0); }
  }
  // 달리는 빈 오토바이 뒤로 이는 먼지와 불꽃
  _wake(E, g, v, vel, dt, W, T, y0) {
    if (!(dt > 0)) return; const p = _b.set(0, 0, 0.7).applyMatrix4(g.tilt.matrixWorld), c = dustOf(T, v || { x: p.x, y: -p.z }) /* (빈 오토바이는 제 자리의 땅 색) */, sp = vel.length(), fx = W.fx.main; E.jet += Math.min(26, dt * (30 + sp * 2.4)) * this.k; const dx = vel.x / (sp || 1), dz = vel.z / (sp || 1);
    while (E.jet >= 1) { E.jet -= 1; const sd = Math.random() < 0.5 ? 1 : -1, s = rand(2, 4.2), q = Math.random() * dt, o = sd * rand(0.6, 4), lf = rand(0.7, 1.6); fx.smoke.emit(p.x - vel.x * q, y0 + 0.45, p.z - vel.z * q, vel.x * rand(0.06, 0.2) + dz * o, ((s * 0.5 - 0.45) * 1.6) / (1 - Math.exp(-1.6 * lf)), vel.z * rand(0.06, 0.2) - dx * o, lf, 0.9, s, c[0], c[1], c[2], 0.055, 0.02); if (!v && Math.random() < 0.3) { const h = Math.random(); fx.spark.emit(p.x, y0 + 0.05, p.z, vel.x * rand(0.3, 0.8) + rand(-3, 3), rand(0.5, 4), vel.z * rand(0.3, 0.8) + rand(-3, 3), rand(0.2, 0.5), rand(0.015, 0.03), 0.005, 14 + 10 * h, 5 + 6 * h, 1 + 2 * h, 1, 1, y0); } }
  }
  // 터짐: 불덩이 + 오토바이 부품이 사방으로
  _bang(E, W, T) {
    const y = W.ground(E.boom.x, E.boom.z, E.boom.y); if (Math.abs(y - E.boom.y) < 4) E.boom.y = y; this.boom.fire(E.boom, E.bv, W); W.sounds.push({ k: 'eject-boom', x: E.boom.x, y: -E.boom.z, gain: 1, rate: 1, far: 320, hear: 70 }); this.kick = Math.max(this.kick, clamp(1.15 - Math.hypot(E.boom.x - W.view.x, E.boom.z - W.view.z) / 130, 0, 1));
    const g = E.p && E.p.g; if (!g || !W.debris) return; const L = g.userData.look, K = g.kit; for (const n of [...PIECES, 'wheel_f', 'wheel_r']) { const a = Math.random() * 6.283, s = rand(5, 16), vv = new V(E.bv.x * 2 + Math.cos(a) * s, rand(7, 16), E.bv.z * 2 + Math.sin(a) * s); if (PART[n] !== undefined && K.idOf[K.names.indexOf(n)] >= 0) L.detach(W.debris, PART[n], vv, W.scene || this.scene); else L.loose && L.loose(W.debris, n, vv, W.scene || this.scene); }
  }
  // 새 오토바이에 내려앉음: 눌리며 나는 연기와 먼지
  _thump(g, v, vel, W, T, y0) {
    const fx = W.fx.main, c = dustOf(T, v), ch = Math.cos(v.heading), sh = Math.sin(v.heading); for (let i = 0; i < 40 * this.k; i++) { const a = Math.random() * 6.283, o = rand(4, 11), s = rand(1, 2.3), b = i % 2 ? 0.75 : -0.7; fx.smoke.emit(v.x + b * ch, y0 + 0.14 + s * 0.1, -(v.y + b * sh), vel.x * 0.8 + Math.cos(a) * o, rand(0.2, 1), vel.z * 0.8 + Math.sin(a) * o, rand(0.4, 0.9), 0.4, s, c[0], c[1], c[2], 0.10, 0.01); }
    for (let i = 0; i < 26 * this.k; i++) { const h = Math.random(), s = rand(0.4, 0.9); fx.spark.emit(v.x + rand(-0.3, 0.3), y0 + 0.06, -v.y + rand(-0.3, 0.3), vel.x * s + rand(-4, 4), rand(0.6, 4.5), vel.z * s + rand(-4, 4), rand(0.2, 0.55), rand(0.014, 0.026), 0.005, 14 + 10 * h, 5 + 6 * h, 1 + 2 * h, 1, 1, y0); }
  }
  // 한 화면의 1인칭 (js/scene.js — 화면마다). g = 따라가는 오토바이 그림, v = 그 보기. 돌려줌: 눈 자리에 들어온 정도
  eye(w, g, v, dt) {
    const Y = this.eyes, E = g ? this.cars.get(this._key(g)) : null; for (const f of this.fr) if (f) f.g.visible = false; if (this._fp) { for (const b of this._fp) { b.mat.userData.fp.value = 0; if (b.rider) b.rider.mat.userData.fp.value = 0; } this._fp = null; }
    if (!Y.ok) { if (Y._p && w._fp) w._fp.k = 0; return 0; }
    const out = !!(w.cutOut && w.cutOut[w.rigIdx || 0]); if (out && w._fp && v && v.th > 0) w._fp.k = 1; // (v0.248 컷신: 밖에서 보는 동안 눈 자리는 미리 가 있고, 손과 계기판은 안 그림)
    const S = w._fp, on = !!(v && v.th > 0); if (!on && !(S && S.k > 0)) { if (S || w.camera.near < 0.5) Y.cam(w, null, null, dt, {}); Y.hide(); if (g && Y.warm > 0) this._ready(w, g); return 0; } if (!g) { Y.cam(w, null, null, dt, {}); Y.hide(); return 0; } if (Y.warm > 0) { Y.warm = 1; this._ready(w, g); }
    // 지금 손을 대고 있는(있던) 오토바이: 막 떠난 동안은 날아가는 쪽
    const tu = on ? v.th - EJECT.rev : 9, gh = E && E.p ? E.p.g : null, leave = gh && tu < 0.45, hold = (leave ? gh : g).tilt, ft = (i, b) => { let f = this.fr[i]; if (!f) f = this.fr[i] = Y.front(); if (f.g.parent !== b.tilt) b.tilt.add(f.g); f.g.visible = true; return f; };
    const X = { hold, rocket: gh && tu < EJECT.boom ? E.rp : null, boom: E && E.boom, tb: E && E.boom ? E.tb : -1, gain: this.boom.U.uGain.value, sun: this.boom.U.uSun.value, amb: this.boom.U.uAmb.value, far: E && E.boom ? Math.hypot(E.boom.x - g.position.x, E.boom.z - g.position.z) : 99 }, e = Y.cam(w, g, v, dt, X), cam = w.cam.getWorldPosition(_a), list = []; if (out) { Y.grp.visible = Y.veil.visible = false; return e; }
    if (e > 0) { const nr = Y.near < 0.5; if (nr && !g.ej.away) { ft(0, g); list.push(g); } else if (nr) list.push(g); if (gh && gh.position.distanceTo(cam) < 14 && nr) { ft(1, gh); list.push(gh); }
      for (const b of list) b.mat.userData.fp.value = 1; if (nr && g.rider) g.rider.mat.userData.fp.value = 1; this._fp = list.length ? list : null; if (nr && this._fp && !list.includes(g)) this._fp.push(g);
      const kmh = Math.abs(v ? v.u || 0 : 0) * 3.6, rv = on && tu < 0 ? clamp(0.35 + 0.72 * sm((v.th - EJECT.stick - 0.06) / 0.42), 0, 1) + 0.02 * Math.sin(this.time * 60) : clamp(((v && v.rpm) || 6000) / 9500, 0.3, 0.98); Y.dash.draw({ kmh, rev: rv, gear: v ? v.gear : 4, boot: on && tu > 0.6 ? clamp((tu - (EJECT.air - 0.42)) / 0.95, 0, 1) : 1, hot: on && tu < 0.1 && rv > 0.9 && Math.sin(this.time * 70) > 0 }, dt, this.expo || 0.387); }
    return e;
  }
  // 처음 켤 때 안 끊기게: 판이 시작될 때 팔·핸들을 안 보일 만큼 작게 두 번 그려 둠 (셰이더 준비)
  _ready(w, g) {
    if (Y0(this) && !this.c4.length) this.c4.push(new C4(this.eyes.bomb, this.eyes.mat)); const Y = this.eyes, on = --Y.warm > 0, f = this.fr[0] || (this.fr[0] = Y.front()), s = on ? 1e-5 : 1; if (Y.grp.parent !== w.cam) w.cam.add(Y.grp); if (f.g.parent !== g.tilt) g.tilt.add(f.g);
    { const c = this.c4[0]; if (c && !c.use) { if (on) { c.put(g.tilt, 9, 1, 1, 1e-4); c.g.matrix.makeScale(1e-5, 1e-5, 1e-5); } else c.off(); } }
    f.g.scale.setScalar(s); Y.grp.scale.setScalar(s); Y.VU.uK.value = 0; f.g.visible = Y.grp.visible = Y.veil.visible = on;
  }
  _key(g) { for (const [k, E] of this.cars) if (E.g === g) return k; return -1; }
}
let ID = 0;
const Y0 = (E) => E.eyes.ok && E.eyes.bomb;
