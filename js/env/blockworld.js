// 네모 세상 맵을 게임 화면에 끼움 (js/scene.js World): 땅·길·난간·물건·하늘을 만들고, 스테이지에 맞춰 빛과 색을 바꿔 가며 그림
import * as THREE from 'three';
import { BLOCK, blockDust } from '../block.js';
import { AIRS, airAt } from '../block/air.js';
import { Vox, meshVox, textWidth } from '../block/vox.js';
import { COL as C } from '../block/models.js';
import { Rails } from '../rails.js';
import { AIR, CARS, NC, setAir, voxGeometry, voxMaterial } from './blockmat.js';
import { LIT, landMesh, landSteps, landTextures, seaMesh } from './blockland.js';
import { roadMesh } from './blockroad.js';
import { clouds, setSky, skyDome } from './blocksky.js';
import { SHAPE, stuffSteps } from './blockstuff.js';
import { BlockBits } from './blockbits.js';
import { BlockRail } from './blockrail.js';
import { BlockFall } from './blockfall.js';
import { BlockPlay } from '../block/play.js';
import { Smash } from '../block/smash.js';
import { BlockPlayView, COIN_COL } from './blockplay.js';
import { GANTRY } from './gantry.js';
import { MAX_LAMPS } from './lamps.js';
import { bake } from '../warm.js';

// 전부 임시값. K 자세한 모양을 쓰는 거리 배율 · far 멀리 있는 물건이 사라지는 거리 배율 · dens 풀·꽃 빽빽함 (부딪히는 나무는 화질과 상관없이 같은 자리) · env 탈것에 비치는 둘레 그림 크기 · fall 떠다니는 눈·꽃잎 수 · bits 부서질 때 흩어지는 네모 수 배율
const TIER = {
  ultra: { K: 2, far: 1.9, dens: 1.8, env: 128, samples: 4, clouds: 56, fall: 620, bits: 2, fine: true },
  high: { K: 1.5, far: 1.5, dens: 1.5, env: 128, samples: 0, clouds: 50, fall: 520, bits: 1.8, fine: true },
  mid: { K: 1.15, far: 1.25, dens: 1.2, env: 96, samples: 0, clouds: 44, fall: 420, bits: 1.6, fine: true },
  low: { K: 0.85, far: 1, dens: 1, env: 64, samples: 0, clouds: 36, fall: 260, bits: 1.15, fine: true, low: true },
  min: { K: 0.6, far: 0.75, dens: 0.6, env: 64, samples: 0, clouds: 20, fall: 120, bits: 0.8, fine: false, low: true },
};
export class BlockWorld {
  static SUN = { el: 47, az: 222 };
  static tier(Q) { const T = TIER[Q.name]; return { ...Q, shadow: null, samples: T.samples, fxaa: true, quick: !!T.low }; }
  constructor(w) { this.w = w; }
  *build() {
    const w = this.w, tr = w.track; tr.dust = blockDust; const T = (this.T = { ...TIER[w.Q.name] }), G = (this.group = new THREE.Group()); G.name = 'block'; w.sky.dome.visible = false; w.sky.uniforms.uSunDir.value.set(0.4, 0.7, 0.5).normalize();
    const D = (this.D = yield* landSteps(tr, w.terrain, { fine: T.fine })); yield; this.stuff = yield* stuffSteps(tr, w.terrain, D, { K: T.K, far: T.far, dens: T.dens }); this.solids = this.stuff.P.solids; yield; this.smash = new Smash(this.stuff.P.items, tr.wallHalf); yield;
    const U = (this.U = landTextures(D)); G.add(landMesh(D, U, w.lampU)); yield; G.add(seaMesh(U), roadMesh(tr, U, w.lampU)); yield; G.add(this.stuff.group);
    this.bits = new BlockBits((x, y, z) => this._floor(x, y, z), T.bits); this.rails = new BlockRail(tr, tr.rails || new Rails(tr), this.bits, { K: T.K }); G.add(this.rails.group, this.bits.mesh); this.rails.onBreak = (x, y) => this.sounds.push({ k: 'bit-hit', x, y, gain: 0.9, rate: 0.75 + Math.random() * 0.15 }); yield;
    this.dome = skyDome(); this.cl = clouds(T.clouds); this.fall = new BlockFall(T.fall); G.add(this.dome, this.cl, this.fall.mesh); w.scene.add(G);
    // 탈것에 비치는 둘레: 스테이지마다 하늘과 땅 색을 찍어 둠
    const pm = new THREE.PMREMGenerator(w.renderer), S = new THREE.Scene(), dome = skyDome(), gm = new THREE.MeshBasicMaterial({ fog: false }), disc = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2).translate(0, -1.2, 0), gm); disc.renderOrder = 901; S.add(dome, disc); this.envs = [null, null, null, null, null];
    const FLOOR = [[0.16, 0.30, 0.09], [0.55, 0.38, 0.16], [0.34, 0.22, 0.24], [0.42, 0.52, 0.86], [0.05, 0.03, 0.12]];
    AIRS.forEach((a, k) => bake(() => { if (k && w.renderer.warm) return; setAir(a); setSky(a, k, k, 0); gm.color.setRGB(...FLOOR[k]); const c = new THREE.WebGLCubeRenderTarget(T.env, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.1, 200, c); cc.update(w.renderer, S); if (this.envs[k]) this.envs[k].dispose(); this.envs[k] = pm.fromCubemap(c.texture); c.dispose(); this.now = -1; })); yield;
    this.play = new BlockPlay(tr); this.playV = new BlockPlayView(tr, this.play); G.add(this.playV.group); this.who = [null, null]; yield; // who: 화면마다 주인 (main.js가 넣음)
    this.air = [{}, {}]; this.s = [null, null]; this.lit = [1, 1]; this.sounds = []; this.t = 0;
  }
  _floor(x, y, z) { const q = this.w.track.closest(x, y, -1, z ?? null, this._fq || (this._fq = {})), a = Math.abs(q.d); return a < this.w.track.wallHalf + 0.5 ? q.z + 0.02 : Math.max(0, this.D.top(x, y, 0)); }
  // 사고 카메라가 그 자리에서 차를 볼 수 있나 0~1: 차가 길 위면 카메라도 난간 안쪽이 좋음, 길 밖이면 나무·집 속만 아니면 됨
  camFree(p, car) { const T = this.w.track, q = this._cq || (this._cq = {}), W = T.wallHalf, out = Math.abs(T.closest(car.x, -car.z, -1, car.y, q).d) > W, d = Math.abs(T.closest(p.x, -p.z, -1, p.y, q).d); if (!out) return d < W - 0.4 ? 1 : 0.25; const L = T.obstacles ? T.obstacles.near(p.x, -p.z, 1.2, this._cb || (this._cb = [])) : []; return L.length ? 0.4 : 1; }
  // 길바닥이 햇빛인지 그늘인지 (탈것 빛을 맞춤)
  shadeAt(x, y) { const L = this.D.light, i = Math.floor((x - LIT.x0) / L.k), j = Math.floor((y - LIT.y0) / L.k); return i < 0 || j < 0 || i >= L.w || j >= L.h ? 1 : L.a[j * L.w + i] > 110 ? 1 : 0; }
  _env(k) { // 그림(scene.environment)은 하나로 두고 속만 바꿈 — 바꿔 끼우면 재질을 모두 다시 살펴봐서 멈칫함 (js/env/cityworld.js zone과 같은 법)
    if (this.now === k || !this.envs[k]) return; this.now = k; const P = this.w.renderer.properties, z = this.envs[k].texture; if (!this.env) { this.env = z.clone(); this.env.isPMREMTexture = true; this.env.version = 0; } P.get(this.env).__webglTexture = P.get(z).__webglTexture; this.w.scene.environment = this.env; }
  // 가까운 탈것 NC대의 자리·크기를 그림자 셈에 넘김
  _shadows(cam) {
    const w = this.w, L = this._sl || (this._sl = []), A = CARS.uCarA.value, B = CARS.uCarB.value, v = w._v1, d = w._v2; L.length = 0;
    for (const g of [w.meOut, ...w.opponents]) if (g && g.visible) { v.setFromMatrixPosition(g.matrixWorld); L.push({ g, r: v.distanceToSquared(cam) }); } L.sort((a, b) => a.r - b.r);
    for (let i = 0; i < NC; i++) { const e = L[i]; if (!e) { A[i].w = 0; continue; } const g = e.g, k = g.big || 1, S = g.runner ? [0.27, 0.3, 1.75] : g.rc ? [0.3 * k, 0.5 * k, 0.32 * k] : g.horse ? [0.34, 1.25, 2.2] : g.sled ? [0.72, 2.45, 1.5] : g.bike ? [0.34, 1.02, 1.45] : g.bit ? [0.98, 2.2, 1.05] : g.classic && g.rk > 0.5 ? [1.05, 0.9, 4.4] : [0.94, 2.18, 1.15]; v.setFromMatrixPosition(g.matrixWorld); d.set(0, 0, -1).transformDirection(g.matrixWorld); const n = Math.hypot(d.x, d.z) || 1; const bk = g.sled ? 0.95 : 0 /* (썰매: 사슴부터 수레 끝까지) */; A[i].set(v.x - (d.x / n) * bk, v.y - 0.03, v.z - (d.z / n) * bk, S[0]); B[i].set(d.x / n, d.z / n, S[1], S[2]); }
  }
  // 매 프레임: 길가의 작은 물건은 부딪히면 네모로 흩어지고, 사람과 동물은 비킴 (js/block/smash.js). cars: 이 화면에 보이는 차 모두
  tick(dt, cars) {
    this.near = cars; const S = this.smash, near = this.who[0]; for (const { it, c, vx, vy, sp } of S.tick(dt, cars)) { const q = SHAPE(it.m), [v, u, org] = q.lod[0], [, slow, n, loud] = it.br, me = c === this.who[0] || c === this.who[1], d = near ? Math.hypot(it.x - near.x, it.y - near.y) : 0;
      if (d < 130) this.bits.burst(v, u * it.s, org, [it.x, it.z, -it.y], it.yaw, [vx * 0.75, Math.min(3, sp * 0.05), -vy * 0.75], me ? n : Math.round(n * 0.6), 0.7 + Math.min(0.9, sp / 60));
      if (!c.remote) { c.u *= slow; if (slow < 0.99) c.kickL = (c.kickL || 0) - (1 - slow) * 9; } this.sounds.push({ k: 'bit-hit', x: it.x, y: it.y, gain: loud * (0.45 + Math.min(0.55, sp / 50)), rate: 0.85 + Math.random() * 0.4 }); }
    for (const it of S.act) this.stuff.place(it, Math.max(0, this._floor(it.x + it.ox, it.y + it.oy, it.z))); for (const it of S.takeBack() || []) this.stuff.place(it);
  }
  _v(c) { const h = Math.cos(c.heading), s = Math.sin(c.heading); return [c.u * h - c.v * s, -(c.u * s + c.v * h)]; } // 차 속도 (화면 좌표 x·z)
  coinFx(i, c) { const p = this.playV.pos[i], [vx, vz] = this._v(c); for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283 + Math.random(), q = 1.6 + Math.random() * 1.6; this.bits.add(p[0], p[1] + 0.1, p[2], { v: [vx * 0.92 + Math.cos(a) * q, 2.6 + Math.random() * 2.4, vz * 0.92 + Math.sin(a) * q], size: 0.13 + Math.random() * 0.09, col: COIN_COL[k % 3], life: 0.45 + Math.random() * 0.25, glow: 0.75, g: 9 }); } }
  padFx(i, c) { this.playV.hitPad(i); const [vx, vz] = this._v(c), h = Math.cos(c.heading), s = Math.sin(c.heading); for (let k = 0; k < 14; k++) { const e = k & 1 ? 1 : -1, w = (c.p.halfWidth || 0.9) + 0.2; this.bits.add(c.x - s * w * e - h * 1.4, c.z + 0.25 + Math.random() * 0.4, -(c.y + h * w * e - s * 1.4), { v: [vx * 0.72 - s * e * 2.6 + Math.random() - 0.5, 1 + Math.random() * 2.6, vz * 0.72 - h * e * 2.6 + Math.random() - 0.5], size: 0.09 + Math.random() * 0.11, col: k % 3 ? [0.05, 0.72, 1] : [0.9, 0.95, 1], life: 0.5 + Math.random() * 0.35, glow: 0.8, g: 7 }); } }
  gateFx(k, c) { const T = this.w.track, i = Math.round(BLOCK.gates[k] / T.seg) % T.count, [vx, vz] = this._v(c), P = [[C.red, C.yellow, C.leafB, C.white, C.pink], [C.gold, C.blue, C.sand, C.white, C.orange], [C.blue, C.white, C.sky, C.yellow, C.teal], [C.snow, C.ice, C.white, C.iceD, C.blue], [C.neonP, C.neonC, C.neonY, C.neonV, C.neonG]][k]; for (let n = 0; n < 60; n++) { const d = (Math.random() * 2 - 1) * 8.5; this.bits.add(T.x[i] - T.ty[i] * d + T.tx[i] * 2, T.z[i] + 6.4 + Math.random() * 1.2, -(T.y[i] + T.tx[i] * d + T.ty[i] * 2), { v: [vx * (0.35 + 0.35 * Math.random()) + Math.random() * 3 - 1.5, 1.5 + Math.random() * 3.5, vz * (0.35 + 0.35 * Math.random()) + Math.random() * 3 - 1.5], size: 0.16 + Math.random() * 0.16, col: P[n % 5], life: 1.5 + Math.random() * 1.2, glow: k === 4 ? 0.8 : 0, g: 7, spin: 5 }); } }
  reset() { this.bits.clear(); for (const it of this.smash.reset()) this.stuff.place(it); this.s[0] = this.s[1] = null; this.play.reset([...this.who]); for (const c of this.w.cars || []) c.bk = null; }
  render(dt, second) {
    const w = this.w, tr = w.track, v = second ? 1 : 0; w.scene.updateMatrixWorld(); const cam = w.camera.getWorldPosition(w._v3 || (w._v3 = new THREE.Vector3())), A = w.car.position; w.shared.uTime.value = w.time; AIR.uTime.value = w.time;
    const q = tr.closest(A.x, -A.z, this._h ?? -1, A.y, this._q || (this._q = {})); this._h = q.i; const a = airAt(q.s, tr.length, this.air[v]); setAir(a); setSky(a, a.from, a.to, a.mix); this._env(a.mix > 0.5 ? a.to : a.from);
    const lt = this.shadeAt(A.x, -A.z); this.lit[v] += (lt - this.lit[v]) * Math.min(1, dt * 9); const sh = 0.32 + 0.68 * this.lit[v];
    // 탈것 빛: 해 + 둘레 비침
    const m = Math.max(...a.sun, 1e-3); w.sun.color.setRGB(a.sun[0] / m, a.sun[1] / m, a.sun[2] / m); w.sun.intensity = a.car * sh; w.sun.position.set(cam.x + a.dir[0] * 1000, cam.y + a.dir[1] * 1000, cam.z + a.dir[2] * 1000); w.sun.target.position.copy(cam); w.sun.target.updateMatrixWorld(); w.scene.environmentIntensity = a.env;
    const W = w._wl || (w._wl = { sun: new THREE.Vector3(), amb: new THREE.Vector3(), dir: new THREE.Vector3() }); W.sun.set(...a.sun).multiplyScalar(2.2); W.amb.set(...a.sky).multiplyScalar(1.1); W.dir.set(...a.dir); w.wreck.setLight(W.sun, W.amb, W.dir, w.camera, 1);
    // 앞등 (노을부터 밤까지)
    const amt = (w.lampAmt = w.lampsOff ? 0 : a.lamp); w.headlight.intensity = w.spotI(4 * amt); const P = w.lampU.uLampP.value, L = w.lampU.uLampD.value, cars = [w.rigs && w.rigs.length > 1 && w.rigIdx !== 0 ? w.rigs[0].car : w.car, ...w.opponents];
    for (let i = 0; i < MAX_LAMPS; i++) { const g = cars[i]; if (!g || (i && !g.visible)) { P[i].w = 0; continue; } const f = w._v1.set(0, 0.7, -2.2).applyMatrix4(g.matrixWorld), d = w._v2.set(0, 0, -1).transformDirection(g.matrixWorld); d.y = 0; d.normalize(); P[i].set(f.x, f.y, f.z, amt); L[i].set(d.x, 0, d.z, 0); }
    this._shadows(cam);
    for (const g of w.opponents) g.setLamps(amt); if (w.classicKit) w.classicKit.setLamps(amt); if (w.meOut && !w.meOut.classic) w.meOut.setLamps(amt);
    w.treeKit.uniforms.uTime.value = w.time; w.treeKit.uniforms.uViewPos.value.copy(cam);
    if (!second) { this.t += dt; this.bits.update(dt, this.near); } this.cl.userData.at(cam); this.fall.update(second ? 0 : dt, a); this.stuff.update(second ? 0 : dt, w.camera); this.rails.cull(cam); this.playV.update(this.who[v], A.x, A.z, cam);
    if (w.renderer.warm) { this.bits.mesh.visible = this.fall.mesh.visible = this.playV.coins.visible = true; this.bits.g.instanceCount = this.fall.g.instanceCount = 1; } // (그리는 시늉: 처음 나올 때 멈칫하지 않게 셰이더를 미리 만듦 — 다음 프레임에 제 값으로)
    const p = w.post, u = p.grade.uniforms; u.uRange.value.set(0, 0); p.exposure = 1; p.night = 0; u.uLift.value = 1; p.bloom.strength = 0.15; p.bloom.radius = 0.4; p.bloom.threshold = 1.02; p.render(dt);
  }
}

// ---------- 출발 신호 문: 네모로 쌓은 것 (js/env/gantry.js와 같은 쓰임: userData.setLights · span) ----------
export function blockGantry(track) {
  const W = 48, v = new Vox(W, 32, 5), g = new THREE.Group(), R = track.wallHalf + GANTRY.post + 0.55; for (const e of [0, 44]) { v.box(e, 0, 1, e + 3, 25, 4, (x, y) => ((y >> 2) & 1 ? C.red : C.white)); v.box(e - 1, 0, 0, e + 4, 1, 4, C.stoneD); }
  v.box(0, 20, 1, 47, 31, 3, C.red); v.box(1, 21, 3, 46, 30, 3, C.white); v.box(0, 31, 1, 47, 31, 3, (x) => ((x >> 1) & 1 ? C.black : C.white)); v.box(0, 20, 1, 47, 20, 3, (x) => ((x >> 1) & 1 ? C.black : C.white)); { const k = 24 - Math.round(textWidth('START') / 2); v.text('START', k, 22, 4, C.redD); }
  for (const x0 of [6, 30]) v.box(x0, 14, 1, x0 + 11, 19, 3, C.black); // 신호판 둘
  const A = AIRS[0].dir, yaw = Math.atan2(track.ty[0], track.tx[0]) - Math.PI / 2, c = Math.cos(yaw), s = Math.sin(yaw), sun = [A[0] * c - A[2] * s, A[1], A[0] * s + A[2] * c], me = new THREE.Mesh(voxGeometry(meshVox(v, { u: 0.45, sun, org: [24, 1, 2.5] })), voxMaterial({ inst: false, u: 0.45 })); g.add(me);
  const box = new THREE.BoxGeometry(0.62, 0.62, 0.16), L = [], M = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: 0xffffff }), 20), m4 = new THREE.Matrix4(), col = new THREE.Color(); // 불: 네모난 빨간 등 다섯 줄 × 두 층 × 판 둘
  for (const x0 of [6, 30]) for (let k = 0; k < 5; k++) for (const y of [0, 1]) L.push({ c: k, x: (x0 + 1.6 + k * 2.2 - 24) * 0.45, y: (14.7 + y * 2.6 + 0.65) * 0.45, z: (4 - 2.5) * 0.45 + 0.05 }); L.forEach((l, i) => { M.setMatrixAt(i, m4.makeTranslation(l.x, l.y, l.z)); M.setColorAt(i, col.setRGB(0.1, 0.012, 0.015)); }); M.computeBoundingSphere(); g.add(M);
  g.position.set(track.x[0], track.z[0], -track.y[0]); g.rotation.y = yaw; g.userData.span = [R, R]; let lit = -1; g.userData.setLights = (n) => { if (n === lit) return; lit = g.userData.lit = n; L.forEach((l, i) => M.setColorAt(i, l.c < n ? col.setRGB(2.6, 0.08, 0.06) : col.setRGB(0.1, 0.012, 0.015))); M.instanceColor.needsUpdate = true; }; return g;
}
