// 8비트 (v0.163 사용자 "도트 자동차 하나 만들어줘 그럴듯 하게 복셀로" · "그냥 옛날 게임 컨셉") — 옛날 게임 화면 속 도트 자동차가 네모 그대로 튀어나온 것
//   클래식·RC카와 같은 자리: scene.js가 자리·방향·바퀴·색을 넣고 drive()를 부름. 불러올 그림 파일이 없음 (js/bit/shape.js가 쌓음)
//   · 차 자리와 방향은 부드럽게, 차체·바퀴·고개는 1초에 12장으로 한 칸씩 딱딱 (옛날 게임 그림처럼)
//   · 내구도가 닳으면(부딪힌 자리·떨어진 부품) 그 자리 네모가 떨어져 구멍이 남음 — 손상 상태만 보고 정하니 온라인·리플레이도 같음. 세게 부딪히면 둘레 네모도 흩어졌다 돌아옴 (js/bit/fx.js · cubes.js)
import * as THREE from 'three';
import { PART, PARTS } from '../carmodel/partlist.js';
import { OFF, LOOSE as SWAY } from '../damage.js';
import { S, NI, NJ, NK, at, idx, WHEEL, GLOW, palette, buildShape, buildDriver, buildWheel } from './shape.js';
import { VoxelMesh, bitMaterial } from './mesh.js';

export const BIT_LOOK = {
  fps: 12, // 차체·바퀴·고개가 바뀌는 빠르기 (1초에 이만큼)
  pitch: 0.05, roll: 0.05, yaw: 0.07, // 한 단계에 기우는 각 (rad): 앞뒤 · 옆 · 코너에서 돌아가는 그림
  acc: [5, 7, 6], // 한 단계 넘어가는 가속도 m/s²: 앞뒤 · 옆 기울기 · 옆 돌림
  bob: 0.022, bump: S / 2, // 달릴 때 위아래로 떠는 폭 · 길 밖에서 튀는 폭 (m)
  build: 0.06, // 그물을 다시 쌓는 사이 (초)
  lost: { part: 1, sway: 0.32, dent: 1.0, pow: 0.7, r: [1.5, 0.35], wear: 0.1, deep: 0.72 }, // 떨어지는 정도: 부품이 떨어짐 · 덜렁 · 찌그러진 자리 (깊이^pow, 반지름 배율·더하기) · 닳은 만큼 여기저기 · 이보다 심하면 속 네모까지
};
const DENT_MAX = 0.12, SHADE_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ORG = [-((NI - 1) / 2) * S, S / 2, -((NK - 1) / 2) * S];

let kitP = null;
export function loadBitKit() { return kitP || (kitP = Promise.resolve().then(bitKit)); }

// 칸마다 어느 부품인지 (js/damage.js 부품 이름) — 부품이 떨어지면 그 칸들이 통째로 없어짐
function partOf(i, j, k) {
  const e = Math.min(i, NI - 1 - i), s = i < NI / 2 ? '_l' : '_r';
  if (j >= 7 && k >= 33 || (j >= 6 && k >= 33 && e === 2)) return 'wing';
  if (k === NK - 1 && (j === 3 || j === 4) && e >= 1 && e <= 5) return `tail${s}`;
  if (j === 1) return k <= 2 ? 'splitter' : k >= 32 ? 'diffuser' : k >= 12 && k <= 24 && e <= 1 ? `skirt${s}` : null;
  if (j >= 5 && k >= 13 && k <= 15 && e === 0) return `mirror${s}`;
  if (j === 4 && k >= 2 && k <= 4 && e <= 2) return `head${s}`;
  if (k <= 3) return 'bumperF'; if (k >= 33) return 'bumperR';
  if (e <= 1 && k >= 13 && k <= 21) return `door${s}`;
  if (e >= 3 && k <= 12) return 'hood'; if (e >= 3 && k >= 23) return 'trunk';
  return null;
}

let shared = null;
export function bitKit() {
  if (shared) return shared;
  const { V, keep } = buildShape(), N = V.length, list = [], shell = new Uint8Array(N), part = new Int16Array(N).fill(-1), pos = new Float32Array(N * 3), pri = new Float32Array(N), full = (i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < NI && j < NJ && k < NK && V[idx(i, j, k)] > 0;
  for (let k = 0; k < NK; k++) for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) {
    const q = idx(i, j, k); if (!V[q]) continue; list.push([i, j, k]); pos.set(at(i, j, k), q * 3);
    if (!full(i + 1, j, k) || !full(i - 1, j, k) || !full(i, j + 1, k) || !full(i, j - 1, k) || !full(i, j, k + 1) || !full(i, j, k - 1)) shell[q] = 1;
    const n = partOf(i, j, k); if (n) part[q] = PART[n];
  }
  // 떨어지는 차례 0~1 (작을수록 먼저): 두세 칸씩 뭉텅이로 뜯기게 성긴 무늬 + 낱개 무늬
  const h = (a, b, c) => { let n = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }, sm = (t) => t * t * (3 - 2 * t);
  const noise = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z); let s = 0; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) s += h(X + a, Y + b, Z + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w); return s; };
  const order = []; for (const [i, j, k] of list) { const q = idx(i, j, k); pri[q] = noise(i / 2.6, j / 2.6, k / 2.6) * 0.68 + h(i + 91, j + 7, k + 13) * 0.32; order.push(q); } order.sort((a, b) => pri[a] - pri[b]); order.forEach((q, n) => { pri[q] = 0.04 + 0.96 * (n + 0.5) / order.length; });
  // 바퀴 그물 [왼쪽·오른쪽][그림 두 장] (색이 차 색과 상관없어 다 같이 씀)
  const P0 = palette([0.5, 0.5, 0.5]), one = new Uint8Array(50).fill(1), wheel = [0, 1].map((sd) => [0, 1].map((fr) => { const W = new Uint8Array(50), l = []; for (const [o, b, a, c] of buildWheel(fr)) { const i = sd ? 1 - o : o; W[i + 2 * (b + 2 + 5 * (a + 2))] = c; l.push([i, b + 2, a + 2]); } const m = new VoxelMesh(l, [2, 5, 5], [-0.5 * S, -2 * S, -2 * S], 220); m.build(W, one, P0, GLOW); m.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.5); return m.geo; }));
  const D = buildDriver(), grid = (l) => { const G = new Uint8Array(N); for (const [i, j, k, c] of l) G[idx(i, j, k)] = c; return { V: G, list: l.map((v) => v.slice(0, 3)) }; };
  const can = new Uint8Array(N); for (const [i, j, k] of list) { const q = idx(i, j, k); can[q] = keep[q] ? 0 : 1; } // 떨어질 수 있는 칸
  const ps = [0, 1, 2, 3].map((n) => { const r = n >= 2, right = n & 1; return [(at(right ? 14 : 0, 0, 0)[0] + at(right ? 15 : 1, 0, 0)[0]) / 2, (WHEEL.j + 0.5) * S, at(0, 0, WHEEL.k[r ? 1 : 0])[2]]; }); // 바퀴 가운데: 앞왼·앞오·뒤왼·뒤오
  return (shared = { V, keep, can, list, cells: list.map(([i, j, k]) => idx(i, j, k)), shell, part, pos, pri, wheel, wheelAt: ps, body: grid(D.body), head: grid(D.head), pivot: at(...D.pivot), dim: [NI, NJ, NK] });
}

// ---------- 부서진 모습: 칸마다 붙어 있나(on) · 떨어져 없어졌나(lost) · 날아다니는 중인가(fly) ----------
export class BitLook {
  constructor(car) {
    this.car = car; this.bit = true; this.small = false; this.noFx = true; this.state = new Uint8Array(PARTS.length); this.color = [1, 0, 0]; this.phase = Math.random() * 10;
    const N = car.kit.V.length; this.on = new Uint8Array(N).fill(1); this.built = new Uint8Array(N); this.lost = new Uint8Array(N); this.fly = new Uint8Array(N); this.rx = 1; this.rz = 0; this.serial = 0;
    this.reset();
  }
  // 새 차 (새 판): 흩어진 것 없이 바로 멀쩡하게
  reset() { this.state.fill(0); this.ver = -1; this.hp = 100; this.fire = 0; this.boomT = -1e9; this.flatT = 0; this.dead = false; this.lost.fill(0); this.on.fill(1); this.fly.fill(0); this.dirty = true; this.hide = 0; this.rise = this._fix = false; this.backT = this.flashT = 0; this.glWas = false; if (this.later) this.later.clear(); this._dn = null; if (this.pool) this.pool.drop(this); this.serial++; }
  animate(dt, kmh, t) { this.kmh = kmh; this.t = t; }
  // 손상 → 없어질 칸 (떨어진 부품 · 찌그러진 자리 · 닳은 만큼). 바뀌었으면 true
  sync(d) {
    if (d.ver === this.ver && d.hp === this.hp) return false; this.ver = d.ver; this.hp = d.hp; this.dead = d.dead; for (let n = 0; n < this.state.length; n++) this.state[n] = d.parts[n];
    const K = this.car.kit, R = BIT_LOOK.lost, wear = R.wear * (1 - d.hp / 100), P = K.pos; let ch = false;
    const ds = d.dents.map((e) => ({ x: e.x, y: e.y, z: e.z, k: R.dent * (Math.min(DENT_MAX, e.d) / DENT_MAX) ** R.pow, r: e.r * R.r[0] + R.r[1] })).filter((e) => e.k > 0.05);
    for (const q of K.cells) {
      if (!K.can[q]) continue; let D = wear; const st = K.part[q] >= 0 ? this.state[K.part[q]] : 0;
      if (d.dead) D = 2; else { if (st === OFF) D = 2; else if (st === SWAY) D += R.sway; for (const e of ds) { const f = 1 - Math.hypot(P[q * 3] - e.x, (P[q * 3 + 1] - e.y) * 0.55, P[q * 3 + 2] - e.z) / e.r; if (f > 0) D += e.k * Math.sqrt(f); } }
      const l = D > (K.shell[q] ? K.pri[q] : d.dead ? 0 : st === OFF ? 9 : R.deep + K.pri[q] * 0.5) ? 1 : 0; if (l !== this.lost[q]) { this.lost[q] = l; ch = true; }
    }
    if (ch) this.serial++; return ch;
  }
  // --- 흩어진 네모(cubes.js)가 물어봄 ---
  home(c, t, q) { const P = this.car.kit.pos, b = this.car.body; t.set(P[c * 3], P[c * 3 + 1], P[c * 3 + 2]).applyMatrix4(b.matrixWorld); q.copy(this.car.bodyQ); return this.car.parent !== null; }
  alive(c) { return !this.lost[c]; }
  landed(c) { if (!this.lost[c]) { this.on[c] = 1; this.dirty = true; } }
  drawn(c) { return !this.hide && (this.built[c] === 1 || this.lost[c] === 1); }
  partAt() { return this.car.getWorldPosition(new THREE.Vector3()); }
  detach() {}
}

let shadeT = null;
function shadeMat() { // 차 밑 그늘도 네모 세 단계 (가장자리로 갈수록 옅게)
  if (!shadeT) {
    const W = 18, H = 38, a = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const e = Math.min(x, W - 1 - x, y, H - 1 - y), o = (y * W + x) * 4; a[o] = a[o + 1] = a[o + 2] = e < 1 ? 45 : e < 2 ? 110 : 190; a[o + 3] = 255; }
    shadeT = new THREE.DataTexture(a, W, H); shadeT.magFilter = THREE.NearestFilter; shadeT.minFilter = THREE.LinearMipmapLinearFilter; shadeT.generateMipmaps = true; shadeT.needsUpdate = true;
  }
  return new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: shadeT, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

// ---------- 차 한 대 ----------
export class BitCar extends THREE.Group {
  constructor(kit = bitKit()) {
    super(); this.bit = true; this.kit = kit; this.rotation.order = 'YXZ'; this.models = [this];
    this.body = new THREE.Group(); this.body.rotation.order = 'YXZ'; this.add(this.body); this.bodyQ = new THREE.Quaternion(); // 한 칸씩 움직이는 몫 (바퀴는 빼고)
    this.mat = bitMaterial(); const mk = (g, p, m = this.mat) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
    this.vm = new VoxelMesh(kit.list, kit.dim, ORG, 4300); this.hull = mk(this.vm.geo, this.body);
    this.bm = new VoxelMesh(kit.body.list, kit.dim, ORG, kit.body.list.length * 5); this.seat = mk(this.bm.geo, this.body);
    const pv = kit.pivot; this.hm = new VoxelMesh(kit.head.list, kit.dim, ORG.map((v, n) => v - pv[n]), kit.head.list.length * 5); this.head = mk(this.hm.geo, this.body); this.head.position.set(...pv); this.head.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.6);
    this.wheelM = bitMaterial(); this.wh = kit.wheelAt.map((p, n) => { const g = new THREE.Group(); g.position.set(...p); this.add(g); return { g, f: [0, 1].map((f) => { const o = mk(kit.wheel[n & 1][f], g, this.wheelM); o.visible = f === 0; return o; }) }; });
    this.shade = new THREE.Mesh(SHADE_GEO, shadeMat()); this.shade.name = 'ao'; this.shade.renderOrder = 1; this.shade.scale.set(18 * S, 1, 38 * S); this.shade.position.y = 0.012; this.add(this.shade);
    this._one = new Uint8Array(kit.V.length).fill(1); this.look = this.userData.look = new BitLook(this); this.T = Math.random(); this.tk = -1; this._steer = 0; this._spin = 0; this._sp = 0; this.lamp = 0; this.flash = 0; this.bt = 9; this.gone = false; this.ship = 0;
    this.setLivery({ base: '#a8121c' });
  }
  setRider() {} setDistances() {} setLodK() {}
  setLivery(lv) {
    this.lv = lv; const c = new THREE.Color(lv.base); this.pal = palette([c.r, c.g, c.b]); const K = this.kit;
    this.bm.build(K.body.V, this._one, this.pal, GLOW); this.hm.build(K.head.V, this._one, this.pal, GLOW); this.look.dirty = true; this._build();
  }
  _build() { const L = this.look; this.vm.build(this.kit.V, L.on, this.pal, GLOW); L.built.set(L.on); L.dirty = false; this.bt = 0; this.ver = (this.ver || 0) + 1; }
  setWheels(spin, steer = 0) { this._spin = spin; this._steer = steer; }
  setLamps(a) { this.lamp = a; }

  drive(o, dt, time = 0) {
    const L = this.look, B = BIT_LOOK, U = this.mat.userData.u; this.T += dt; this.bt += dt; if (L.dirty && this.bt >= B.build) this._build();
    const tk = Math.floor(this.T * B.fps), sp = o ? Math.hypot(o.wu ?? o.u ?? 0, o.v || 0) : 0, air = !!(o && (o.air || o.out));
    if (tk !== this.tk) { // 그림 한 장 넘김
      this.tk = tk; const st = (v, a, n) => { const q = Math.trunc((v || 0) / a * 1.0001); return clamp(q, -n, n); }, A = B.acc, off = !!(o && (o.off || o.offmap)) && !air && sp > 4;
      const pt = !o || air ? 0 : st(o.accLong, A[0], 1), rl = !o || air ? 0 : st(o.accLat, A[1], 2), yw = !o || air ? 0 : st(o.accLat, A[2], 2);
      this.body.rotation.set(pt * B.pitch, yw * B.yaw, rl * -B.roll); this.body.position.y = air ? 0 : off ? B.bump * ((Math.random() * 3) | 0) : sp > 1 || (o && o.inGas > 0.1) ? ((tk >> 1) & 1) * B.bob : 0; this.body.position.y += Math.abs(rl) * 0.02 + Math.abs(pt) * 0.02;
      const fr = sp > 7 ? tk & 1 : Math.floor(Math.abs(this._spin) / 0.7) & 1; for (const w of this.wh) { w.f[0].visible = !fr; w.f[1].visible = !!fr; }
      const s = clamp(Math.round((this._steer * 1.5) / 0.17), -3, 3) * 0.17; this.wh[0].g.rotation.y = this.wh[1].g.rotation.y = s; this.head.rotation.y = clamp(Math.round((this._steer * 2.2 + (o ? (o.accLat || 0) * 0.02 : 0)) / 0.3), -2, 2) * 0.3;
      this.head.position.y = this.kit.pivot[1] + (o && o.cheer ? (tk & 1) * S * 0.5 : 0);
    }
    const st = L.state, ids = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']; this.wh.forEach((w, n) => { w.g.visible = st[PART[ids[n]]] !== OFF && !L.hide && !this.ship; });
    this.hull.visible = this.seat.visible = this.head.visible = !L.hide && !this.ship; this.shade.visible = !air && !L.hide && !this.ship && !this.noShade; // (ship: 필살기 '슈팅 모드' — 전투기로 그리는 중, js/ult/ship.js)
    this.flash *= Math.exp(-dt * 14); U.uFlash.value = this.flash > 0.01 ? this.flash : 0; const br = o && !L.dead ? (o.inBrk > 0.1 || o.hb ? 1 : 0) : 0;
    U.uTail.value = L.dead ? 0 : br ? 5 : 0.5 + 2.2 * this.lamp; U.uHead.value = L.dead ? 0 : 0.3 + 1.5 * this.lamp; U.uSelf.value = this.wheelM.userData.u.uSelf.value = 0.05 + 0.04 * this.lamp;
    this.updateWorldMatrix(true, false); this.body.updateWorldMatrix(false, false); this.body.getWorldQuaternion(this.bodyQ); const e = this.matrixWorld.elements; L.rx = e[0]; L.rz = e[2];
  }
}
