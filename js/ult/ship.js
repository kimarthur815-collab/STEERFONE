// '슈팅 모드' 그림 (8비트 필살기 — 사용자 결정 "위에서 보는 비행기 슈팅"): 차의 네모가 흩어져 소용돌이치며 전투기로 다시 쌓임 → 화면이 위로 올라가 길을 내려다봄 → 두 줄 총알과 유도탄 → 내려오며 차로 다시 쌓임
//   보기의 th(켠 뒤 초)와 자리만 보고 그림 → 남의 것·리플레이도 같은 모습. 총알·유도탄이 나가는 때와 날아가는 길은 js/ult/raid.js 와 같은 셈
//   전투기 모양은 js/ult/shipshape.js, 연기·불꽃·터지는 네모는 8비트가 원래 쓰는 것(js/bit/cubes.js)을 같이 씀
import * as THREE from 'three';
import { RAID, raidHigh, raidShip, raidFire, raidShots, missilePath } from './raid.js';
import { along } from './classic.js';
import { SHIP, NOZZLE, MUZZLE, shipAt, buildShip } from './shipshape.js';
import { S, GLOW } from '../bit/shape.js';
import { VoxelMesh, bitMaterial, unitCube } from '../bit/mesh.js';
import { bitPool } from '../bit/fx.js';
import { PUFF, SPARK } from '../bit/cubes.js';

const V = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, R = Math.random, rnd = (a, b) => a + R() * (b - a), PI = Math.PI, D2R = PI / 180;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _a = new V(), _b = new V(), _c = new V(), _s = new V(), _e = new THREE.Euler(), P = {}, Q = {}, N = {}, UP = new V(0, 1, 0);
const BOLT = [1, 0.80, 0.34], HOT = [1, 0.93, 0.72], LOCK = [1, 0.70, 0.10], FIRE = [[1, 0.82, 0.25], [1, 0.42, 0.05], [0.85, 0.1, 0.03]];
const gapTo = (L, a, b) => { const d = a - b; return d - Math.round(d / L) * L; };
const sOf = (v, T) => { const i = v.hint >= 0 ? Math.min(T.count - 1, Math.round(v.hint)) : 0; return T.s[i] + (v.x - T.x[i]) * T.tx[i] + (v.y - T.y[i]) * T.ty[i]; };
// 위에서 내려다보는 카메라. high·back 전투기에서 위·뒤로 m · look 이만큼 앞을 봄 · low 터널 안 · fov 세로 시야각 · in·out 올라가고 내려오는 초 · near 이 몫보다 가까운 것(머리 위 고가·전선)은 안 그림 · pix 화면을 세로 몇 칸으로 (옛날 게임 화면)
export const SKY = { high: 26, back: 17, look: 13.5, low: [4.6, 12.5, 13], fov: 58, in: 0.95, out: 0.9, near: 0.78, pix: 240, side: 0.5 };

// 코스 s 자리 앞뒤로 다른 길(고가)이 머리 위를 지나나 (한 번만 셈)
function overhead(T, s) {
  if (T._over === undefined) { const n = T.count, m = Math.max(1, Math.round(4 / T.seg)), O = new Uint8Array(Math.ceil(n / m)), W2 = (T.wallHalf + 4) ** 2; let any = 0; for (let i = 0; i < n; i += m) for (let j = 0; j < n; j += m) { const dz = T.z[j] - T.z[i]; if (dz < 3 || dz > 24 || (T.x[j] - T.x[i]) ** 2 + (T.y[j] - T.y[i]) ** 2 > W2) continue; O[i / m] = any = 1; break; } T._over = any ? { O, m } : null; }
  const o = T._over; if (!o) return false; const n = o.O.length, i = Math.round(((((s % T.length) + T.length) % T.length) / T.seg) / o.m); for (let k = -5; k <= 10; k++) if (o.O[(i + k + n) % n]) return true; return false;
}
let kit = null;
function shipKit() { if (!kit) { const B = buildShip(); kit = { ...B, on: new Uint8Array(B.V.length).fill(1), org: [-((SHIP.ni - 1) / 2) * S, S / 2, -((SHIP.nk - 1) / 2) * S] }; } return kit; }
let shadeT = null;
function shadow() { // 전투기 그늘: 위에서 본 모양 그대로 네모지게
  if (!shadeT) { const K = shipKit(), w = SHIP.ni + 2, h = SHIP.nk + 2, a = new Uint8Array(w * h * 4); for (const [i, , k] of K.list) { const o = ((h - 2 - k) * w + i + 1) * 4; a[o] = a[o + 1] = a[o + 2] = 210; } for (let i = 3; i < a.length; i += 4) a[i] = 255; shadeT = new THREE.DataTexture(a, w, h); shadeT.magFilter = THREE.NearestFilter; shadeT.minFilter = THREE.LinearMipmapLinearFilter; shadeT.generateMipmaps = true; shadeT.needsUpdate = true; }
  const m = new THREE.Mesh(new THREE.PlaneGeometry((SHIP.ni + 2) * S * SHIP.k, (SHIP.nk + 2) * S * SHIP.k).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: shadeT, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.renderOrder = 1; return m;
}

// ---------- 전투기 한 대 ----------
class Ship {
  constructor(scene, n) {
    const K = shipKit(); this.g = new THREE.Group(); this.g.name = 'raid-ship'; this.g.visible = false; this.g.rotation.order = 'YXZ'; this.vm = new VoxelMesh(K.list, [SHIP.ni, SHIP.nj, SHIP.nk], K.org, K.list.length * 4); this.vm.geo.boundingSphere = new THREE.Sphere(new V(), 4);
    this.mat = bitMaterial(); this.mesh = new THREE.Mesh(this.vm.geo, this.mat); this.mesh.scale.setScalar(SHIP.k); this.mesh.castShadow = this.mesh.receiveShadow = true; this.g.add(this.mesh); this.shade = shadow(); this.shade.visible = false; scene.add(this.g, this.shade);
    // 흩어졌다 모이는 네모
    const u = unitCube(); this.n = n; this.gl = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); u.setAttribute('glowI', this.gl); this.mo = new THREE.InstancedMesh(u, bitMaterial({ inst: true }), n); this.mo.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mo.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.mo.frustumCulled = false; this.mo.castShadow = true; this.mo.visible = false; this.g.add(this.mo); this.car = null; this.use = false;
  }
  // 이 차의 색과 네모로 (차가 바뀌었을 때만)
  dress(car) {
    const key = car.ver; if (this.car === car && this.key === key) return; this.car = car; this.key = key; this.vm.build(shipKit().V, shipKit().on, car.pal, GLOW);
    const K = car.kit, A = K.cells.filter((c) => K.shell[c] && !car.look.lost[c]).map((c) => [K.pos[c * 3], K.pos[c * 3 + 1], K.pos[c * 3 + 2], K.V[c]]), B = shipKit().shell.map(([i, j, k, c]) => [...shipAt(i, j, k), c]), z = (a, b) => a[2] - b[2] || a[0] - b[0], n = this.n; A.sort(z); B.sort(z);
    const pick = (L, i) => L[Math.min(L.length - 1, Math.floor(((i + 0.5) * L.length) / n))]; this.L = Array.from({ length: n }, (_, i) => { const a = pick(A, i), b = pick(B, i), h = R(); return { a, b, w: (i / n) * 0.7 + 0.3 * h, r: rnd(0.5, 1.5), y: rnd(0.2, 1.5), f: rnd(0.7, 1.25) * (R() < 0.5 ? 1 : 1), ax: new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), t: R() < 0.5 ? 1 : 2 }; }); this.sz = Math.cbrt(Math.max(1, A.length / n)) ** 1.5;
  }
  // T 0 차 → 1 전투기. up: 차에서 전투기로 가는 중이면 1, 돌아오는 중이면 -1 (도는 쪽)
  morph(T, up) {
    const M = this.mo, e = M.instanceMatrix.array, c = M.instanceColor.array, gl = this.gl.array, pal = this.car.pal;
    for (let i = 0; i < this.n; i++) {
      const q = this.L[i], t = clamp(T * 1.42 - q.w * 0.42, 0, 1), k = sm(t), b = Math.sin(PI * t), o = i * 16, ang = b * q.f * 1.5 * up, ca = Math.cos(ang), sa = Math.sin(ang), x0 = mix(q.a[0], q.b[0], k), z0 = mix(q.a[2], q.b[2], k), l = Math.hypot(x0, z0) || 1, out = b * q.r * 1.25, x1 = x0 + (x0 / l) * out, z1 = z0 + (z0 / l) * out;
      _a.set(x1 * ca - z1 * sa, mix(q.a[1], q.b[1], k) + b * q.y * 0.9, x1 * sa + z1 * ca); _q.setFromAxisAngle(q.ax, 2 * PI * q.t * k); const s = S * mix(this.sz, SHIP.k * 1.02, k) * (1 + 0.12 * b); _m.compose(_a, _q, _s.set(s, s, s)); _m.toArray(e, o);
      const C = pal[k < 0.5 ? q.a[3] : q.b[3]], f = b * b * b; c[i * 3] = mix(C[0], 1, f * 0.12); c[i * 3 + 1] = mix(C[1], 0.86, f * 0.12); c[i * 3 + 2] = mix(C[2], 0.6, f * 0.12); gl[i] = f * 0.55;
    }
    for (const a of [M.instanceMatrix, M.instanceColor, this.gl]) a.needsUpdate = true;
  }
}

const MAX = 240; // 총알·유도탄·조준 네모를 합쳐 (InstancedMesh 하나)
export class ShipView {
  constructor(scene, tier = 'high') {
    this.scene = scene; this.low = tier === 'low' || tier === 'min'; this.n = this.low ? 420 : tier === 'mid' ? 700 : 1000; this.cars = new Map(); this.pool = []; this.warm = 0; this.kick = 0; this.near = 0; // near: 가까운 전투기 0~1 (소리)
    const u = unitCube(); this.gl = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); u.setAttribute('glowI', this.gl); this.mat = bitMaterial({ inst: true }); this.im = new THREE.InstancedMesh(u, this.mat, MAX); this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); this.im.frustumCulled = false; this.im.visible = false; this.im.count = 0; scene.add(this.im); this.c = 0;
  }
  get meshes() { return [this.im, ...this.pool.flatMap((p) => [p.g, p.shade])]; }
  clear() { for (const E of this.cars.values()) this._drop(E); this.cars.clear(); this.im.visible = false; this.im.count = 0; this.kick = this.near = 0; }
  _drop(E) { if (E.p) { E.p.use = false; E.p.g.visible = E.p.shade.visible = false; E.p = null; } if (E.g) E.g.ship = 0; }
  _take() { let p = this.pool.find((q) => !q.use); if (!p) { p = new Ship(this.scene, this.n); this.pool.push(p); } p.use = true; return p; }
  // 네모 하나 놓기: 자리 · 방향 · 크기 · 색 · 빛
  _box(x, y, z, q, sx, sy, sz, col, glow) { if (this.c >= MAX) return; const i = this.c++; _m.compose(_a.set(x, y, z), q, _s.set(sx, sy, sz)); this.im.setMatrixAt(i, _m); const c = this.im.instanceColor.array; c[i * 3] = col[0]; c[i * 3 + 1] = col[1]; c[i * 3 + 2] = col[2]; this.gl.array[i] = glow; }

  // list = [[그림, 보기]] (js/scene.js), W = js/env/wreck.js
  update(list, dt, W) {
    const T = W.track; let nr = 0; this.c = 0; this.kick = Math.max(0, this.kick - dt * 3); if (this.warm > 0) { this.warm--; this._ready(list); }
    list.forEach(([g, v], k) => {
      const th = g && v && g.bit && !v.gone ? v.th || 0 : 0; let E = this.cars.get(k); if (!(th > 0) || !T || !T.length) { if (E) { this._drop(E); this.cars.delete(k); } return; }
      if (!E || E.g !== g || th < E.th - 0.5) { if (E) this._drop(E); this.cars.set(k, (E = { g, th: th > 0.4 ? th : 0, p: this._take(), B: [], M: [], sent: raidShots(th), m: 0, hit: new Map(), rl: 0, d: v.d || 0, ex: 0, tk: 0, mark: [] })); while (E.m < RAID.mis.at.length && RAID.mis.at[E.m] <= th) E.m++; E.p.dress(g); E.p.mat.userData.u.uFlash.value = 0; }
      this._one(E, g, v, th, k, list, dt, W, T); E.th = th; nr = Math.max(nr, clamp(1.2 - Math.hypot(v.x - W.view.x, v.y + W.view.z) / 70, 0, 1) * raidShip(th));
    });
    this.near = nr;
    if (this.c > 0) { this.im.count = this.c; this.im.visible = true; for (const [a, n] of [[this.im.instanceMatrix, 16], [this.im.instanceColor, 3], [this.gl, 1]]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.c * n); a.needsUpdate = true; } } else if (!this.warm) this.im.visible = false;
  }
  _one(E, g, v, th, k, list, dt, W, T) {
    const p = E.p, L = T.length, s = sOf(v, T), q = along(T, s, P), u = v.u || 0, ch = Math.cos(v.heading), sh = Math.sin(v.heading), up = th < RAID.dur / 2, Tm = raidShip(th), far = Math.hypot(v.x - W.view.x, v.y + W.view.z) > 260, vel = _c.set(u * ch, 0, -u * sh), B = bitPool(W); E.s = s; E.vd = E.vd || 0;
    // 소리: 켤 때와 끝날 때
    if (!E.snd) { E.snd = true; if (th < 0.3) W.sounds.push({ k: 'raid-up', x: v.x, y: v.y, gain: 1, rate: 1 }); } /* (v0.248 한 번만: 예전엔 두 장에 걸쳐 두 번 났음) */ const dn = RAID.dur - RAID.down; if (E.th < dn && th >= dn) W.sounds.push({ k: 'raid-down', x: v.x, y: v.y, gain: 1, rate: 1 });
    // 자세: 옆으로 가는 쪽으로 기울고(도트 그림처럼 한 단계씩), 조금 떠다님
    if (dt > 0) { const d = v.d || 0, w = clamp((d - E.d) / dt, -30, 30); E.d = d; E.vd += (w - E.vd) * (1 - Math.exp(-dt * 9)); } E.tk += dt; if (E.tk > 1 / 15) { E.tk %= 1 / 15; E.rl = clamp(Math.round((-E.vd / 14) * 4), -4, 4) / 4; } p.rl = (p.rl || 0) + (E.rl - (p.rl || 0)) * (1 - Math.exp(-dt * 26));
    const hov = 0.07 * Math.sin(th * 3.1) * Tm, y = v.z + hov; p.g.position.set(v.x, y, -v.y); p.g.rotation.set(-0.05 * Tm, v.heading - PI / 2, p.rl * -0.55 * Tm); p.g.visible = true; g.ship = 1; p.shade.position.set(v.x + 0.5 * Tm, q.z + 0.03, -v.y + 0.35 * Tm); p.shade.rotation.y = v.heading - PI / 2; p.shade.visible = Tm > 0.35 && !far; p.shade.material.opacity = 0.5 * sm((Tm - 0.35) / 0.5);
    const mo = Tm < 1; if (mo) p.morph(Tm, up ? 1 : -1); p.mo.visible = mo; p.mesh.visible = !mo; const F = p.mat.userData.u; if (!mo && E.mo) F.uFlash.value = 0.55 * Math.min(1, 0.45 / (this.expo || 0.4)); E.mo = mo; F.uFlash.value *= Math.exp(-dt * (this.calm ? 34 : 11)); F.uHead.value = 2.6 + 0.8 * Math.sin(th * 47); F.uTail.value = 2.4; F.uSelf.value = 0.07 + 0.05 * (g.lamp || 0); p.mo.material.userData.u.uSelf.value = F.uSelf.value;
    p.g.updateMatrixWorld(true); if (far) { E.sent = raidShots(th); return; }
    // 배기 불길: 노즐 뒤로 뻗는 네모 두 겹 (1초에 15장으로 길이가 바뀜) + 떨어져 나가는 불꽃 · 모이는 동안은 도는 작은 네모
    if (!mo) { if (E.fl === undefined || E.tk < dt) E.fl = R(); const l = 0.75 + 0.55 * E.fl; _q2.copy(p.g.quaternion); for (const e of [-1, 1]) { const at = (z) => _b.set(e * NOZZLE[0], NOZZLE[1] - S * 0.6, NOZZLE[2] + 0.12 + z).applyMatrix4(p.g.matrixWorld); at(l * 0.5); this._box(_b.x, _b.y, _b.z, _q2, 0.34, 0.26, l, FIRE[1], 3.4); at(l * 0.30); this._box(_b.x, _b.y + 0.02, _b.z, _q2, 0.20, 0.30, l * 0.6, HOT, 6.5); at(l + 0.18); this._box(_b.x, _b.y, _b.z, _q2, 0.17, 0.17, 0.3, FIRE[0], 3); } }
    E.ex += dt * (mo ? 40 * Math.sin(PI * Tm) : 120) * (this.low ? 0.55 : 1); while (E.ex >= 1) { E.ex -= 1; if (mo) { const a = R() * 6.283, o = rnd(1.2, 2.6); B.add(SPARK, v.x + Math.cos(a) * o, y + rnd(0, 1.4), -v.y + Math.sin(a) * o, vel.x * 0.9 - Math.sin(a) * 4, rnd(0.5, 3), vel.z * 0.9 + Math.cos(a) * 4, S * rnd(0.5, 1), R() < 0.5 ? HOT : BOLT, rnd(0.15, 0.35), { glow: 1.6, s1: S * 0.2, side: 0, gy: -1e9 }); }
      else { _a.set(R() < 0.5 ? NOZZLE[0] : -NOZZLE[0], NOZZLE[1], NOZZLE[2] + 0.1).applyMatrix4(p.g.matrixWorld); const o = rnd(9, 17), h = R(); B.add(SPARK, _a.x, _a.y, _a.z, vel.x - ch * o, rnd(-0.4, 0.4), vel.z + sh * o, S * rnd(1.3, 2.4), h < 0.3 ? HOT : FIRE[h < 0.7 ? 0 : 1], rnd(0.10, 0.20), { glow: 4.2, s1: S * 0.5, side: 0, gy: -1e9 }); } }
    this._guns(E, v, th, k, list, dt, W, T, s, y, vel, B); this._missiles(E, g, v, th, k, list, dt, W, T, s, y, vel, B);
  }
  // 두 줄 총알: 나간 자리에서 길을 따라 곧게, 높이는 앞으로 가며 차 높이까지 내려감. 맞으면 불꽃
  _guns(E, v, th, k, list, dt, W, T, s, y, vel, B) {
    const G = RAID.gun, L = T.length, n = raidShots(th), z0 = y - P.z + MUZZLE[1];
    while (E.sent < n) { E.sent++; const od = v.d || 0; E.B.push({ s: s + 2.2, d: od, v: (v.u || 0) + G.v, t: 0, h: z0 }); if (E.sent % 2) W.sounds.push({ k: 'raid-shot', x: v.x, y: v.y, gain: 0.55, rate: 0.96 + 0.08 * R(), far: 120 }); for (const e of [-1, 1]) { _a.set(e * MUZZLE[0], MUZZLE[1], MUZZLE[2]).applyMatrix4(E.p.g.matrixWorld); B.add(SPARK, _a.x, _a.y, _a.z, vel.x, 0, vel.z, S * 2.1, HOT, 0.055, { glow: 5, s1: S * 1.1, side: 0, gy: -1e9 }); } }
    for (let i = E.B.length - 1; i >= 0; i--) {
      const b = E.B[i], s0 = b.s; b.t += dt; b.s += b.v * dt; const x = (b.s - (E.s0 = s)) , fall = Math.exp(-Math.max(0, gapTo(L, b.s, s)) / 20), h = 0.75 + (b.h - 0.75) * fall; let hit = null;
      for (let j = 0; j < list.length; j++) { const o = list[j] && list[j][1]; if (j === k || !o || o.gone || !list[j][0] || (o.th > 0 && list[j][0].bit)) continue; const os = o._rs !== undefined && o._rt === W.t ? o._rs : (o._rt = W.t, (o._rs = sOf(o, T))), hl = 2.1, hw = 0.95, a = gapTo(L, os - hl, s0), z = gapTo(L, os + hl, s0); if (z < 0 || a > b.v * dt || Math.abs((o.d || 0) - b.d) > hw + G.w || (o.dmg && o.dmg.dead)) continue; hit = o; break; }
      const q = along(T, b.s, Q); if (hit || b.t >= G.life) { E.B.splice(i, 1); if (hit) this._ping(q, b, hit, B, h); continue; }
      _q.setFromAxisAngle(UP, q.h - PI / 2); const fade = 1 - sm((b.t - G.life + 0.08) / 0.08); for (const e of [-1, 1]) { const d = b.d + e * G.off, X = q.x - q.ty * d, Z = -(q.y + q.tx * d); this._box(X, q.z + h, Z, _q, 0.17, 0.17, 2.1 * fade + 0.1, BOLT, 7); this._box(X, q.z + h, Z, _q, 0.32, 0.12, 1.4 * fade + 0.1, FIRE[1], 1.8); } void x;
    }
  }
  _ping(q, b, o, B, h) { for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { const d = b.d + e * RAID.gun.off, vv = o.u || 0; B.add(SPARK, q.x - q.ty * d, q.z + h, -(q.y + q.tx * d), q.tx * vv + rnd(-5, 5), rnd(1, 5), -q.ty * vv + rnd(-5, 5), S * rnd(0.6, 1.3), R() < 0.4 ? HOT : FIRE[(R() * 2) | 0], rnd(0.12, 0.26), { glow: 3.4, s1: S * 0.3, side: 0.6, gy: q.z }); } }
  // 유도탄: 쏘기 LEAD초 전부터 노란 모서리가 조여들고, 옆으로 부풀었다가 휘어 들어가 터짐
  _targets(E, k, list, T, s, t) { const M = RAID.mis, L = T.length, A = []; for (let j = 0; j < list.length; j++) { const o = list[j] && list[j][1]; if (j === k || !o || !list[j][0] || o.gone || o.out || o.robot || o.big || o.hd || (o.dmg && o.dmg.dead) || o.blink || t - (E.hit.get(j) ?? -9) < M.once) continue; const d = gapTo(L, sOf(o, T), s); if (d > M.reach[0] && d < M.reach[1]) A.push([d, j]); } return A.sort((a, b) => a[0] - b[0]).slice(0, M.n).map((a) => a[1]); }
  _missiles(E, g, v, th, k, list, dt, W, T, s, y, vel, B) {
    const M = RAID.mis, L = T.length, LEAD = 0.42;
    if (E.m < M.at.length && th >= M.at[E.m] - LEAD && E.lk !== E.m) { E.lk = E.m; E.mark = this._targets(E, k, list, T, s, M.at[E.m]).map((j) => ({ j, t: 0 })); if (E.mark.length) W.sounds.push({ k: 'raid-lock', x: v.x, y: v.y, gain: 0.8, rate: 1 }); }
    while (E.m < M.at.length && th >= M.at[E.m]) { const A = this._targets(E, k, list, T, s, M.at[E.m]); E.m++; for (const [i, j] of A.entries()) { const d = gapTo(L, sOf(list[j][1], T), s), dd = (list[j][1].d || 0) - (v.d || 0); E.M.push({ j, t: 0, T: clamp(d / M.v, ...M.t), s, d: v.d || 0, u: v.u || 0, h: y - P.z, sd: A.length > 1 ? (i ? -1 : 1) * (dd >= 0 || A.length > 1 ? 1 : -1) : dd >= 0 ? 1 : -1, sm: 0 }); E.hit.set(j, th); const e = E.mark.find((m) => m.j === j); if (!e) E.mark.push({ j, t: LEAD }); } if (A.length) { W.sounds.push({ k: 'raid-mis', x: v.x, y: v.y, gain: 1, rate: 1 }); } E.mark = E.mark.filter((m) => A.includes(m.j) || m.go); for (const m of E.mark) m.go = true; }
    for (let i = E.M.length - 1; i >= 0; i--) {
      const m = E.M[i], o = list[m.j] && list[m.j][1]; m.t += dt; if (!o || o.gone) { E.M.splice(i, 1); continue; } const at = (t, out) => { const kk = clamp(t / m.T, 0, 1), pt = missilePath(kk, m.sd, N), s0 = m.s + m.u * Math.min(t, m.T), os = sOf(o, T), ss = s0 + gapTo(L, os, s0) * pt.s, q = along(T, ss, Q), d = mix(m.d, o.d || 0, pt.s) + pt.side; return out.set(q.x - q.ty * d, q.z + mix(m.h + 0.2, 0.7, pt.s) + pt.up, -(q.y + q.tx * d)); };
      at(m.t, _b); const x = _b.x, yy = _b.y, z = _b.z; at(m.t + 0.03, _b); const dx = _b.x - x, dy = _b.y - yy, dz = _b.z - z, l = Math.hypot(dx, dy, dz) || 1;
      if (m.t >= m.T) { E.M.splice(i, 1); E.mark = E.mark.filter((e) => e.j !== m.j); this._bang(o, W, T, B); continue; }
      _b.set(dx / l, dy / l, dz / l); _q.setFromUnitVectors(N3, _b); this._box(x, yy, z, _q, 0.26, 0.26, 0.95, [0.62, 0.62, 0.60], 0.25); this._box(x + _b.x * 0.56, yy + _b.y * 0.56, z + _b.z * 0.56, _q, 0.20, 0.20, 0.24, FIRE[2], 0.6); this._box(x - _b.x * 0.36, yy - _b.y * 0.36, z - _b.z * 0.36, _q, 0.66, 0.08, 0.26, [0.09, 0.09, 0.11], 0); this._box(x - _b.x * 0.36, yy - _b.y * 0.36, z - _b.z * 0.36, _q, 0.08, 0.66, 0.26, [0.09, 0.09, 0.11], 0); this._box(x - _b.x * 0.62, yy - _b.y * 0.62, z - _b.z * 0.62, _q, 0.2, 0.2, 0.3 + 0.2 * R(), HOT, 7);
      m.sm += dt * (this.low ? 38 : 70); while (m.sm >= 1) { m.sm -= 1; const f = R(), g0 = rnd(0.34, 0.62); B.add(PUFF, x - dx / 0.03 * dt * f - _b.x * 0.8, yy - _b.y * 0.8, z - dz / 0.03 * dt * f - _b.z * 0.8, dx * 3 + rnd(-0.5, 0.5), rnd(0.1, 0.8), dz * 3 + rnd(-0.5, 0.5), S * 1.1, [g0, g0, g0 * 1.02], rnd(0.35, 0.65), { s1: S * rnd(1.8, 3) }); if (f < 0.5) B.add(SPARK, x - _b.x * 0.8, yy - _b.y * 0.8, z - _b.z * 0.8, 0, 0, 0, S * 1.3, FIRE[(R() * 2) | 0], 0.10, { glow: 3.5, s1: S * 0.4, side: 0, gy: -1e9 }); }
    }
    // 조준 모서리 (길바닥에 누운 네 귀퉁이)
    for (const m of E.mark) { const o = list[m.j] && list[m.j][1]; m.t += dt; if (!o) continue; const f = sm(m.t / LEAD), w = mix(3.4, 1.7, f), h = mix(5.4, 3.1, f), on = m.t < LEAD ? 1 : Math.floor(m.t * 14) % 2 ? 1 : 0.35, c = Math.cos(o.heading), n = Math.sin(o.heading), Y = o.z + 0.12, len = 0.95, th2 = 0.17; _q.setFromAxisAngle(UP, o.heading - PI / 2); for (const a of [-1, 1]) for (const b of [-1, 1]) { const put = (lf, ll, sx, sz) => this._box(o.x + c * lf - n * ll, Y, -(o.y + n * lf + c * ll), _q, sx, 0.06, sz, LOCK, 2.6 * on); put(a * h, b * (w - len / 2 + th2 / 2), len, th2); put(a * (h - len / 2 + th2 / 2), b * w, th2, len); } }
  }
  // 네모로 터짐
  _bang(o, W, T, B) {
    const x = o.x, y = o.z + 0.5, z = -o.y, c = Math.cos(o.heading), n = Math.sin(o.heading), vx = (o.u || 0) * c, vz = -(o.u || 0) * n, k = this.low ? 0.6 : 1; W.sounds.push({ k: 'raid-boom', x: o.x, y: o.y, gain: 1, rate: rnd(0.92, 1.08), hear: 40, far: 260 }); this.kick = Math.max(this.kick, clamp(0.55 - Math.hypot(x - W.view.x, z - W.view.z) / 160, 0, 0.5));
    const ring = this.low ? 14 : 24; for (let i = 0; i < 7; i++) { const a = R() * 6.283, r = rnd(0, 0.9); B.add(SPARK, x + Math.cos(a) * r, y + rnd(0, 1.2), z + Math.sin(a) * r, vx * 0.8, rnd(0, 2), vz * 0.8, S * rnd(9, 15), HOT, rnd(0.09, 0.16), { glow: 7, s1: S * 4, side: 0, gy: -1e9 }); } // 번쩍
    for (let i = 0; i < 40 * k; i++) { const a = R() * 6.283, r = rnd(0.5, 9), h = R(); B.add(SPARK, x + Math.cos(a) * r * 0.12, y + rnd(0.2, 1.4), z + Math.sin(a) * r * 0.12, vx * 0.7 + Math.cos(a) * r, rnd(1, 6), vz * 0.7 + Math.sin(a) * r, S * rnd(5, 11), FIRE[h < 0.35 ? 0 : h < 0.8 ? 1 : 2], rnd(0.28, 0.62), { glow: 3.2, s1: S * 1.5, side: 0, gy: -1e9 }); } // 불덩이
    for (let i = 0; i < ring; i++) { const a = (i / ring) * 6.283 + rnd(-0.05, 0.05); B.add(SPARK, x, o.z + 0.25, z, vx * 0.8 + Math.cos(a) * 17, 0.2, vz * 0.8 + Math.sin(a) * 17, S * 2.4, BOLT, 0.26, { glow: 3.6, s1: S * 1.2, side: 0, gy: -1e9 }); } // 바닥으로 퍼지는 고리
    for (let i = 0; i < 46 * k; i++) { const a = R() * 6.283, r = rnd(5, 17); B.add(SPARK, x, y + rnd(0, 0.8), z, vx * 0.6 + Math.cos(a) * r, rnd(3, 13), vz * 0.6 + Math.sin(a) * r, S * rnd(1, 2.6), FIRE[(R() * 3) | 0], rnd(0.4, 0.9), { glow: 3.4, s1: S * 0.4, side: 0.9, gy: o.z }); } // 튀는 불티
    for (let i = 0; i < 34 * k; i++) { const a = R() * 6.283, r = rnd(1, 6), g0 = rnd(0.04, 0.2); B.add(PUFF, x + Math.cos(a) * r * 0.2, y + rnd(0, 1.6), z + Math.sin(a) * r * 0.2, vx * 0.5 + Math.cos(a) * r, rnd(1, 5), vz * 0.5 + Math.sin(a) * r, S * 2.5, [g0, g0, g0 * 1.05], rnd(0.7, 1.4), { s1: S * rnd(4.5, 8) }); } // 검은 연기
  }

  // ---------- 위에서 보는 카메라 (js/scene.js, 화면마다) ----------
  // 돌려줌: 올라온 정도 0~1. 자리는 길을 따라감 (전투기가 옆으로 가도 화면은 절반만 따라가고, 기울지 않음)
  sky(w, g, v, dt) {
    const Z = w._sky || (w._sky = { k: 0, h: 0, d: 0, low: 0, ok: false }), T = w.track, th = g && v ? v.th || 0 : 0, on = th > 0.10 && th < RAID.dur - RAID.down * 0.86; Z.k = g ? clamp(Z.k + (on ? dt / SKY.in : -dt / SKY.out), 0, 1) : 0; if (on && w.cutOut && w.cutOut[w.rigIdx || 0]) Z.k = 1; if (Z.k <= 0 || !T || !T.length) { if (Z.ok) { Z.ok = false; near(w, 0.8); } return 0; }
    const s = sOf(v, T), q = along(T, s + 9, P), L = T.length, tn = T.tunnel, inT = tn ? sm(1 - Math.max(0, tn[0] - 34 - s, s - tn[1] - 2) / 26) * (s > tn[0] - 70 && s < tn[1] + 40 ? 1 : 0) : 0; const dh = Math.atan2(Math.sin(q.h - Z.h), Math.cos(q.h - Z.h)); if (!Z.ok) { Z.h = q.h; Z.d = v.d || 0; Z.low = inT; Z.z = along(T, s, Q).z; Z.ok = true; } else { Z.h += dh * (1 - Math.exp(-dt * 4.2)); Z.d += ((v.d || 0) - Z.d) * (1 - Math.exp(-dt * 6)); Z.low += (inT - Z.low) * (1 - Math.exp(-dt * 3.2)); Z.z += (along(T, s, Q).z - Z.z) * (1 - Math.exp(-dt * 7)); }
    const e = sm(Z.k), lo = Z.low, H = mix(SKY.high, SKY.low[0], lo), Bk = mix(SKY.back, SKY.low[1], lo), Lk = mix(SKY.look, SKY.low[2], lo), c = Math.cos(Z.h), n = Math.sin(Z.h), a = along(T, s, Q), d = Z.d * SKY.side, cx = a.x - a.ty * d, cy = a.y + a.tx * d;
    _b.set(cx - c * Bk, Z.z + H, -(cy - n * Bk)); const pitch = -Math.atan2(H - 0.8 * (1 - lo), Bk + Lk); _e.set(pitch, Z.h - PI / 2, 0, 'YXZ'); _q.setFromEuler(_e);
    w.car.updateMatrixWorld(true); const cp = w.cam.getWorldPosition(_c), cq = w.cam.getWorldQuaternion(_q2); cp.lerp(_b, e); cq.slerp(_q, e); w.cam.quaternion.copy(w.car.getWorldQuaternion(QW).invert().multiply(cq)); w.cam.position.copy(w.car.worldToLocal(cp)); w._camLift = 0;
    const cam = w.camera, as = cam.aspect || 1.7, h0 = w._hNow > 0 ? w._hNow : 90, vf = as < 1.25 ? SKY.fov * 1.2 : as > 2.6 ? SKY.fov * 0.82 : SKY.fov, HF = (2 * Math.atan(Math.tan((vf * D2R) / 2) * as)) / D2R; w._applyFov(h0 + (HF - h0) * e, 100); w._hNow = -1; const nm = mix(0.8, Math.hypot(H, Bk) * SKY.near, e * (1 - lo)); near(w, overhead(T, s) ? nm : this._cut(w, cp, cq, Math.tan((Math.min(100, h0 + (HF - h0) * e) * D2R) / 2), as, nm, Z.z)); { const hz = w.post.haze.uniforms; if (hz.uBlur.value > 0) hz.uBlur.value *= 1 - e; }
    return e;
  }
  // 가까운 것을 안 그리는 거리: 화면 아래쪽 땅(높은 비탈)이 잘려 하늘이 보이지 않을 만큼까지만. cp·cq 카메라 자리와 방향, tx 가로로 벌어진 몫
  _cut(w, cp, cq, tx, as, n, z0) {
    const H = w.terrain && w.terrain.heightAt; if (!H || n < 2) return n; for (const x of [-1, -0.5, 0, 0.5, 1]) { _s.set(x * tx, (-0.9 * tx) / as, -1).applyQuaternion(cq); if (_s.y > -0.05) continue; let g = z0, d = 0; for (let i = 0; i < 3; i++) { d = Math.max(0, (cp.y - g) / -_s.y); g = Math.max(g, w.terrain.heightAt(cp.x + _s.x * d, -(cp.z + _s.z * d))); } n = Math.min(n, Math.max(0.8, d * 0.9)); } return n;
  }
  _ready(list) { const b = list.find(([g]) => g && g.bit); if (!b) return; if (!this.pool.length) { const p = this._take(); p.use = false; p.dress(b[0]); } const p = this.pool[0]; if (p.use) return; if (this.warm > 0) { p.g.position.copy(b[0].position); p.g.scale.setScalar(1e-4); p.g.visible = p.mo.visible = p.mesh.visible = true; p.morph(0.5, 1); p.shade.position.copy(b[0].position); p.shade.scale.setScalar(1e-4); p.shade.visible = true; this._box(b[0].position.x, b[0].position.y, b[0].position.z, _q.identity(), 1e-4, 1e-4, 1e-4, HOT, 1); } else { p.g.scale.setScalar(1); p.shade.scale.setScalar(1); p.g.visible = p.shade.visible = false; } }
}
const N3 = new V(0, 0, -1), QW = new THREE.Quaternion();
function near(w, n) { n = Math.round(n * 20) / 20; if (Math.abs(w.camera.near - n) > 0.02) { w.camera.near = n; w.camera.updateProjectionMatrix(); } }
void raidHigh; void raidFire;
