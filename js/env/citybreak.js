// 도시: 건물에 박으면 창문이 칸째로 깨져 쏟아짐 (2026-12-22 사용자 "건물 닿으면 깨지는거 너무 저퀄이야"). 깨진 창의 모습은 js/env/citycrack.js 셰이더
//   세기: 살짝 닿으면 금만 → 맞은 칸이 와장창 → 세게 박으면 둘레 칸까지. 유리 조각은 둘레를 비추며 튀고, 떨어져 한 번 더 깨지고, 납작하게 누워 남음. 사무실이면 종이가 흩날리고 가게면 물건이 쏟아짐
import * as THREE from 'three';
import { AIR, CITY_GLSL } from './cityglass.js';
import { HITS, DELAY } from './citycrack.js';
import { LEDC } from './citygeo.js';

const R = Math.random, TAU = Math.PI * 2, rnd = (a, b) => a + (b - a) * R(), still = (o) => { o.frustumCulled = false; o.matrixAutoUpdate = false; return o; };
// 전부 임시값. v: 벽 쪽으로 박은 초속 m
const B = { gone: 4, near: 0.13, max: 3.2, crack: [0.9, 0.17], merge: [2.0, 0.7], stay: [16, 26] }; // gone 이보다 약하면 금만 · near·max 떨어져 나가는 창이 퍼지는 m (초속 1m마다, 가장 멀리) · crack 금이 퍼지는 m · merge 이만큼 가깝고(m) 금방(초)이면 같은 자리로 침 · stay 조각이 남아 있는 초

// ---------- 튀는 조각: 유리(0.5) · 종이(0.8) · 물건과 껍질(1) ----------
const N = 640, G5 = 9.81;
export class Bits {
  constructor(U) {
    this.p = new Array(N).fill(null); this.i = 0; this.live = 0;
    // 다섯 모 판: 모서리는 조각마다 셰이더가 다르게 잡아당김. aK = 모서리 번호(5면 가운데) · 가장자리에서 먼 정도 · 옆면이면 1
    const P = [], K = [], I = [], v = (k, z, e, s) => { const a = (k / 5) * TAU; P.push(k > 4 ? 0 : Math.cos(a) * 0.5, k > 4 ? 0 : Math.sin(a) * 0.5, z); K.push(k, e, s); return P.length / 3 - 1; };
    for (const z of [0.5, -0.5]) { const c = v(5, z, 1, 0), r = [0, 1, 2, 3, 4].map((k) => v(k, z, 0, 0)); for (let k = 0; k < 5; k++) I.push(c, r[k], r[(k + 1) % 5]); }
    for (let k = 0; k < 5; k++) { const q = (k + 1) % 5, a = v(k, 0.5, 0, 1), b = v(q, 0.5, 0, 1), c = v(k, -0.5, 0, 1), d = v(q, -0.5, 0, 1); I.push(a, b, c, c, b, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.sd = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); g.setAttribute('iC', this.col); g.setAttribute('iS', this.sd);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uAir: AIR, uEnv: U.uEnv, uEnvK: U.uEnvK },
      vertexShader: `${CITY_GLSL} attribute vec3 aK; attribute vec4 iC; attribute float iS; varying vec3 vW; varying vec4 vC; varying vec2 vK;
void main() { vec3 p = position; bool paper = iC.a > .75 && iC.a < .9; if (paper) p.xy = aK.x > 4.5 ? vec2(0.) : vec2(aK.x < .5 || aK.x > 2.5 ? .5 : -.5, aK.x < 1.5 ? .5 : -.5); else p.xy *= .5 + .95 * h11(aK.x * 3.7 + iS * 60.);
  if (paper) p.z += .35 * sin(p.x * 3.) * sin(p.y * 2. + iS * 20.); vec4 w = instanceMatrix * vec4(p, 1.); vW = w.xyz; vC = iC; vK = aK.yz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${CITY_GLSL} uniform samplerCube uEnv; uniform float uEnvK; varying vec3 vW; varying vec4 vC; varying vec2 vK;
void main() { vec3 n0 = cross(dFdx(vW), dFdy(vW)); float ek = fwidth(vK.x), l0 = length(n0); vec3 V = normalize(vW - cameraPosition), N = l0 > 1e-12 ? n0 / l0 : vec3(0., 1., 0.); if (dot(V, N) > 0.) N = -N; float c = max(-dot(V, N), 0.), F = .06 + .94 * powp(1. - c, 4.); vec3 r = reflect(V, N), e = min(textureLod(uEnv, r, .5).rgb, 8.) * uEnvK, a = min(textureLod(uEnv, N, 5.).rgb, 4.) * uEnvK;
  if (vC.a < .75) { float rim = max(vK.y, smoothstep(.030 + ek * 1.1, .0, vK.x) * .6), gl = powp(max(dot(r, vec3(.31, .92, .24)), 0.), 110.) * 2.2; vec3 k = e * (F * 1.5 + .30) + a * .16 + vec3(.012, .017, .022) + (a * .55 + vec3(.05, .075, .09)) * rim + vec3(.9, .96, 1.) * gl; gl_FragColor = vec4(cityFog(k, vW), clamp(.24 + F * .8 + rim * .35 + gl, 0., .96)); }
  else gl_FragColor = vec4(cityFog(vC.a < .9 ? vC.rgb * (a * 1.6 + .05) : vC.rgb + e * F * .5 + vC.rgb * a, vW), 1.); }` });
    this.mesh = still(new THREE.InstancedMesh(g, m, N)); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.visible = false; this.mesh.renderOrder = 3;
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.z = new THREE.Vector3(); this.O = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, this.O);
  }
  // o: 자리(화면) x y z · 속도 vx vy vz · 크기 s [가로, 세로, 두께] · 색 c · 종류 a · 바닥 높이 f · wait 이만큼 초 뒤 떨어지기 시작 (show면 그동안 제자리에 보임)
  add(o) {
    const i = this.i, k = o.a > 0.75 && o.a < 0.9 ? 3 : 11; this.i = (i + 1) % N; const b = (this.p[i] = { q: new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * TAU, R() * TAU, R() * TAU)), w: new THREE.Vector3(rnd(-k, k), rnd(-k, k), rnd(-k, k)), t: -(o.wait || 0), life: rnd(7, 12), n: 0, rest: false, flat: rnd(0.93, 0.995), ...o });
    this.col.setXYZW(i, b.c[0], b.c[1], b.c[2], b.a); this.sd.setX(i, R()); this.col.needsUpdate = this.sd.needsUpdate = true; this.mesh.setMatrixAt(i, o.show ? this.m.compose(this.v.set(b.x, b.y, b.z), b.q, this.s.set(b.s[0], b.s[1], b.s[2])) : this.O); this.mesh.instanceMatrix.needsUpdate = true; return b;
  }
  update(dt, land) {
    let n = 0, moved = false; const M = this.mesh;
    for (let i = 0; i < N; i++) {
      const b = this.p[i]; if (!b) continue; n++; b.t += dt; if (b.t < 0 || !(dt > 0)) continue; const end = b.life - b.t; if (end <= 0) { this.p[i] = null; M.setMatrixAt(i, this.O); moved = true; continue; } if (b.rest && end > 0.5) continue; moved = true;
      if (!b.rest) {
        const paper = b.a > 0.75 && b.a < 0.9, dr = paper ? 2.2 : 0.25, k = Math.exp(-dr * dt); b.vx *= k; b.vz *= k; if (paper) { b.vy += (-1.15 - b.vy) * Math.min(1, dt * 2.6); b.vx += Math.sin(b.t * 2.7 + i) * 2.2 * dt; b.vz += Math.cos(b.t * 2.2 + i * 1.7) * 2.2 * dt; b.w.multiplyScalar(Math.exp(-dt * 0.7)); } else b.vy -= G5 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const fl = b.f + b.s[2] * 0.5 + 0.012;
        if (b.y < fl) { // 바닥: 튀고, 구르다, 납작하게 누움
          const hit = -b.vy; b.y = fl; if (hit > 0.6 && !paper) { if (land && b.n === 0) land(b, hit); b.n++; b.vy = hit * 0.24; b.vx *= 0.62; b.vz *= 0.62; b.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(Math.min(9, hit * 1.6)); } else b.vy = 0;
          const g = Math.exp(-dt * (paper ? 6 : 4.5)); b.vx *= g; b.vz *= g; this.z.set(0, 0, 1).applyQuaternion(b.q); const up = this.z.y < 0 ? -1 : 1; this.v.set(this.z.z * up, 0, -this.z.x * up).negate(); // (판의 앞면을 위로)
          if (b.vy < 0.3) { b.w.multiplyScalar(Math.exp(-dt * 12)).addScaledVector(this.v, Math.min(1, dt * 12) * 9); if (Math.abs(this.z.y) > b.flat && Math.hypot(b.vx, b.vz) < 0.06) b.rest = true; }
        }
        const w = b.w, q = b.q, h = dt / 2, x = q.x, y = q.y, z = q.z, c = q.w; q.set(x + h * (w.x * c + w.y * z - w.z * y), y + h * (w.y * c + w.z * x - w.x * z), z + h * (w.z * c + w.x * y - w.y * x), c - h * (w.x * x + w.y * y + w.z * z)).normalize();
      }
      const s = Math.min(1, end * 2); M.setMatrixAt(i, this.m.compose(this.v.set(b.x, b.y, b.z), b.q, this.s.set(b.s[0] * s, b.s[1] * s, b.s[2])));
    }
    this.live = n; M.visible = n > 0; if (moved) M.instanceMatrix.needsUpdate = true;
  }
  clear() { this.p.fill(null); for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, this.O); this.mesh.instanceMatrix.needsUpdate = true; this.mesh.visible = false; }
}

// ---------- 유리 가루: 공중에서 반짝이다 바닥에 깔림 (움직임은 셰이더가 시간으로 셈) ----------
const DUST = 1400;
class Dust {
  constructor(U) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); this.i = 0; this.a = ['iP', 'iV', 'iD'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(DUST * 4), 4); g.setAttribute(k, a); return a; }); for (let i = 0; i < DUST; i++) this.a[0].setW(i, 1e9); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAir: AIR, uTime: U.uTime, uEnv: U.uEnv, uEnvK: U.uEnvK },
      // iP 처음 자리·떨어지기 시작한 때 / iV 속도·난수 / iD 바닥 높이·크기 m·남아 있는 초·불꽃이면 1
      vertexShader: `${CITY_GLSL} attribute vec4 iP, iV, iD; uniform float uTime, uEnvK; uniform samplerCube uEnv; varying vec3 vC; varying vec2 vQ;
void main() { float t = uTime - iP.w, D = 1.3, y0 = iP.y - iD.x, k = iV.w, g = 9.81 * mix(1., .55, iD.w), tg = (iV.y + sqrt(iV.y * iV.y + 2. * g * max(y0, 0.))) / g, u = min(t, tg), s = max(t - tg, 0.); vec3 p = iP.xyz + vec3(iV.x, 0., iV.z) * ((1. - exp(-D * u)) / D + .22 * exp(-D * tg) * (1. - exp(-5. * s))); p.y = max(iP.y + iV.y * u - .5 * g * u * u, iD.x + .015);
  float hop = s > 0. ? .10 * k * abs(sin(s * 11.)) * exp(-s * 5.) : 0.; p.y += hop; vec3 w = p - cameraPosition; float L = length(w), on = step(0., t) * step(t, iD.z), wd = max(iD.y, L * .0011) * mix(1., .75 + k, .5); vec3 X = normalize(vec3(w.z, 0., -w.x) + vec3(1e-4, 0., 0.)), Y = normalize(cross(w, X)); vQ = position.xy;
  float air = powp(abs(sin(t * (7. + 19. * k) + k * 40.)), 9.) * 6. + .7, ly = powp(abs(sin(dot(cameraPosition, vec3(.9, 1.7, 1.1) * (1. + k)) + k * 70.)), 10.) * 7. + .45; vec3 e = min(textureLod(uEnv, normalize(vec3(k - .5, .55, fract(k * 7.) - .5)), 3.).rgb, 3.) * uEnvK;
  vC = iD.w > .5 ? vec3(1., .52, .16) * 6. * exp(-t * 2.4) * step(s, .25) : (e * 2.6 + vec3(.12, .15, .18)) * mix(air, ly, step(tg, t)) * smoothstep(iD.z, iD.z * .8, t); vC *= on * clamp(iD.y / wd, .25, 1.) * exp(-L * .004); vec3 q = iD.w > .5 ? p + Y * position.y * wd * 1.0 + normalize(vec3(iV.x, iV.y - g * u, iV.z)) * position.x * wd * 5. : p + (X * position.x + Y * position.y) * wd; gl_Position = on > .5 ? projectionMatrix * viewMatrix * vec4(q, 1.) : vec4(2., 2., 2., 1.); }`,
      fragmentShader: 'varying vec3 vC; varying vec2 vQ; void main() { gl_FragColor = vec4(max(vC, 0.) * smoothstep(1., .25, length(vQ)), 1.); }' });
    this.mesh = still(new THREE.Mesh(g, m)); this.mesh.renderOrder = 4; this.mesh.visible = false; this.end = 0; this.lo = this.hi = 0;
  }
  add(x, y, z, t0, vx, vy, vz, f, size, life, spark = 0) { const i = this.i; this.a[0].setXYZW(i, x, y, z, t0); this.a[1].setXYZW(i, vx, vy, vz, R()); this.a[2].setXYZW(i, f, size, life, spark); this.i = (i + 1) % DUST; const g = this.mesh.geometry; g.instanceCount = Math.max(g.instanceCount, i + 1); for (const a of this.a) a.needsUpdate = true; this.end = Math.max(this.end, t0 + life); this.mesh.visible = true; }
  update(t) { if (this.mesh.visible && t > this.end) this.clear(); }
  clear() { this.mesh.visible = false; this.mesh.geometry.instanceCount = 0; this.i = 0; this.end = 0; }
}

// ---------- 깨진 자리 ----------
export class CityBreak {
  // k: 조각 수 배 (약한 기기는 적게)
  constructor(U, towers, k = 1) {
    this.U = U; this.towers = towers; this.k = k; this.n = 0; this.on = new Map(); this.zq = new THREE.Quaternion(); this.bits = new Bits(U); this.dust = new Dust(U); this.group = new THREE.Group(); this.group.add(this.bits.mesh, this.dust.mesh);
    this.H = Array.from({ length: HITS }, () => null); this.land = (b, hit) => { if (b.a > 0.75 || hit < 3 || Math.max(b.s[0], b.s[1]) < 0.26) return; const w = Math.max(b.s[0], b.s[1]); b.s = [b.s[0] * 0.6, b.s[1] * 0.6, b.s[2]]; for (let i = 0; i < 2; i++) this.bits.add({ x: b.x, y: b.y + 0.05, z: b.z, vx: b.vx * 0.5 + rnd(-1.6, 1.6), vy: rnd(0.6, 1.8), vz: b.vz * 0.5 + rnd(-1.6, 1.6), s: [w * rnd(0.2, 0.45), w * rnd(0.2, 0.45), 0.01], c: b.c, a: b.a, f: b.f, life: b.life - b.t, n: 1 }); const t = this.U.uTime.value; for (let i = 0; i < 5 * this.k; i++) this.dust.add(b.x, b.y + 0.03, b.z, t, rnd(-2.4, 2.4), rnd(0.8, 2.6), rnd(-2.4, 2.4), b.f, rnd(0.008, 0.016), 12); }; // 큰 조각은 떨어지며 한 번 더 깨짐
  }
  // 건물 b를 자리 P(화면)에서 n(벽에서 나오는 쪽)으로, 초속 v로 박음. f 바닥 높이, cv 차의 속도(화면) → { glass, gone 떨어져 나간 창 수, fresh 새 자리 } 또는 null
  hit(b, P, n, v, f, cv) {
    const t = this.U.uTime.value; if (this.H.some((h) => h && h.b === b && t - h.t < B.merge[1] && h.v >= v * 0.8 && h.p.distanceTo(P) < B.merge[0] + 0.5)) return null; // (방금 박은 자리에 또 닿은 것)
    const S = this.towers.probe(b, P, n); if (!S || S.d > 2.5) return null; const r = this._break(b, S, v, f, cv); if (r.glass || v < B.gone * 1.3) return r;
    const G = this.towers.probe(b, P, n, true); return G && G.d < 2.2 ? this._break(b, G, v * 0.8, f, cv) : r; // 기둥에 세게 박아도 옆 유리가 같이 깨짐
  }
  _break(b, S, v, f, cv) {
    const t = this.U.uTime.value, glass = S.part === 0 || S.part === 8, part = glass ? S.part : 1, A = this.U.uHitA.value, C = this.U.uHitB.value, M = this.U.uHitM.value;
    let i = this.H.findIndex((h) => h && h.b === b && h.part === part && t - h.t < B.merge[1] && h.p.distanceTo(S.p) < B.merge[0]); const again = i >= 0;
    if (!again) { i = this.n % HITS; this.n++; const old = this.H[i]; if (old) { this.H[i] = null; if (!this.H.some((h) => h && h.b === old.b)) this.towers.mark(old.b, false); } } const h = again ? { ...this.H[i], v } : { b, part, t, p: S.p, n: S.n, v, m: 0 }; this.H[i] = this.last = h; this.towers.mark(b, true); this.U.uHitN.value = Math.min(HITS, this.n);
    const pu = Math.floor(S.u), pv = Math.floor(S.v), Rg = Math.min(B.max, 0.1 + (v - B.gone) * B.near), Rc = B.crack[0] + v * B.crack[1]; let gone = 0, crack = 0, cells = [];
    if (glass) for (let y = 0; y < 4; y++) for (let x = 0; x < 7; x++) { const cx = (pu + x - 3 + 0.5 - S.u) * S.w, cy = (pv + y - 1 + 0.5 - S.v) * S.h, rd = Math.hypot(Math.max(Math.abs(cx) - S.w / 2, 0), Math.max(Math.abs(cy) - S.h / 2, 0)), bit = 1 << (y * 7 + x); if ((v >= B.gone && rd < Rg * rnd(0.55, 1.15)) || h.m & bit) { gone |= bit; if (!(h.m & bit)) cells.push({ cx, cy, rd, wait: rd * DELAY[0] + DELAY[1] * Math.max(y - 1, 0) }); } else if (rd < Rc * rnd(0.6, 1.2)) crack |= bit; }
    h.m = gone; A[i].set(h.p.x, h.p.y, h.p.z, h.t); C[i].set(pu, pv, part, Math.min(3, 0.4 + v * 0.12)); M[i * 2] = gone >>> 0; M[i * 2 + 1] = crack >>> 0;
    this._burst(S, v, f, cv, cells, glass, b); return { glass, gone: cells.length, fresh: !again, S };
  }
  _burst(S, v, f, cv, cells, glass, b) {
    const k = this.k, T = S.t, n = S.n, t = this.U.uTime.value, bits = this.bits, dust = this.dust, stay = () => rnd(...B.stay), kick = Math.min(9, 0.8 + v * 0.30), put = (x, y, o) => ({ x: S.p.x + T.x * x + n.x * 0.10, y: Math.max(S.p.y + y, f + 0.05), z: S.p.z + T.z * x + n.z * 0.10, f, ...o });
    if (!glass) { // 껍질 벽: 돌 조각과 먼지
      for (let i = 0; i < (8 + v) * k; i++) { const s = 0.04 + 0.2 * R() ** 2, a = rnd(-1, 1); bits.add(put(rnd(-0.3, 0.3), rnd(-0.3, 0.4), { vx: n.x * rnd(0.6, kick) + T.x * a * 2.4, vy: rnd(0.4, 2.6), vz: n.z * rnd(0.6, kick) + T.z * a * 2.4, s: [s, s * rnd(0.6, 1), s * rnd(0.4, 0.8)], c: [0.05, 0.05, 0.056], a: 1, life: stay() })); } }
    const Q0 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(T, new THREE.Vector3(0, 1, 0), n)), Zv = new THREE.Vector3(0, 0, 1);
    for (const c of cells) { const H = S.h - 0.5, near = Math.exp(-c.rd * 0.55), m = Math.round(Math.min(90, 14 + S.w * H * 4) * k * 0.55 * (0.35 + 0.65 * near));
      // 유리판이 있던 자리를 조각들로 채워 두고 맞은 데부터 떨어져 나가게 (느린 화면에서도 판이 '뿅' 사라지지 않고 갈라져 흩어짐)
      const g = (0.34 + 0.1 * Math.min(2, c.rd)) / Math.sqrt(k), nx = Math.max(3, Math.min(9, Math.round(S.w / g))), ny = Math.max(4, Math.min(11, Math.round(H / g)));
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = c.cx + ((i + 0.5 + rnd(-0.32, 0.32)) / nx - 0.5) * S.w, y = c.cy + ((j + 0.5 + rnd(-0.32, 0.32)) / ny - 0.5) * H, r = Math.hypot(x, y) + 0.25, nr = Math.exp(-r * 0.55), o = kick * nr * rnd(0.35, 1.15) + rnd(0.15, 0.7), a = 1.2 + 9 * nr, z = rnd(1.05, 1.6); if (S.p.y + y < f) continue;
        bits.add(put(x, y, { show: 1, wait: c.wait + 0.016 * r + rnd(0, 0.03) + Math.max(0, y) * rnd(0, 0.05), vx: n.x * o + T.x * ((x / r) * kick * 0.32 * nr + rnd(-0.3, 0.3)) + cv[0] * 0.12 * nr, vy: (y / r) * kick * 0.26 * nr + rnd(-0.2, 0.4), vz: n.z * o + T.z * ((x / r) * kick * 0.32 * nr + rnd(-0.3, 0.3)) + cv[1] * 0.12 * nr, s: [(S.w / nx) * z, (H / ny) * z * rnd(0.8, 1.1), 0.012], c: [0.1, 0.14, 0.2], a: 0.5, life: stay(), q: Q0.clone().multiply(this.zq.setFromAxisAngle(Zv, rnd(-3, 3))), w: new THREE.Vector3(rnd(-a, a), rnd(-a, a) * 0.6, rnd(-a, a)) })); }
      for (let i = 0; i < m; i++) { const x = c.cx + rnd(-0.5, 0.5) * S.w, y = c.cy + rnd(-0.5, 0.5) * H, r = Math.hypot(x, y) + 0.3, e = R(), big = e < 0.72 ? 0 : e < 0.94 ? rnd(0.15, 0.4) : rnd(0.5, 1), s = big ? 0.06 + 0.6 * big : rnd(0.03, 0.12), o = kick * near * R() * (1 - 0.6 * big) / (0.6 + r * 0.35) + rnd(0.15, 0.7); bits.add(put(x, y, { wait: c.wait + 0.02 * r, vx: n.x * o + T.x * ((x / r) * kick * 0.35 * near + rnd(-0.6, 0.6)) + cv[0] * 0.12, vy: (y / r) * kick * 0.25 * near + rnd(-0.4, 0.9), vz: n.z * o + T.z * ((x / r) * kick * 0.35 * near + rnd(-0.6, 0.6)) + cv[1] * 0.12, s: [s, s * rnd(0.45, 1), 0.01], c: [0.1, 0.14, 0.2], a: 0.5, life: stay() })); }
      for (let i = 0; i < m * 2.2; i++) { const x = c.cx + rnd(-0.5, 0.5) * S.w, y = c.cy + rnd(-0.5, 0.5) * H, a = rnd(-1, 1), o = kick * near * R() + 0.3; const q = put(x, y, {}); dust.add(q.x, q.y, q.z, t + c.wait, n.x * o + T.x * a * kick * 0.4, rnd(-0.5, kick * 0.45), n.z * o + T.z * a * kick * 0.4, f, rnd(0.007, 0.018), rnd(14, 24)); } }
    if (cells.length) { const shop = S.part === 8; // 안에서 쏟아져 나오는 것: 사무실 종이 · 가게 물건
      for (let i = 0; i < (shop ? 12 : 14) * k; i++) { const x = rnd(-1, 1) * S.w * 0.7, y = rnd(0, 1) * Math.min(2.4, S.h * 0.5), o = rnd(0.8, 1 + kick * 0.6), a = rnd(-1.4, 1.4), col = LEDC[Math.floor(R() * 10)]; bits.add(put(x, y, { wait: rnd(0.02, shop ? 0.15 : 0.6), vx: n.x * o + T.x * a, vy: rnd(0.6, 2.8), vz: n.z * o + T.z * a, ...(shop ? { s: [rnd(0.07, 0.17), rnd(0.07, 0.2), rnd(0.05, 0.12)], c: col.map((q) => 0.05 + q * 0.16), a: 1 } : { s: [0.21, 0.3, 0.006], c: [0.75, 0.78, 0.82], a: 0.8 }), life: stay() })); }
      for (let i = 0; i < 26 * k; i++) { const q = put(rnd(-0.8, 0.8), rnd(0.2, 1.8), {}), a = rnd(-1, 1); dust.add(q.x, q.y, q.z, t + (i % 3) * rnd(0.05, 0.9), n.x * rnd(0.3, 3) + T.x * a * 2.4, rnd(0.2, 3.4), n.z * rnd(0.3, 3) + T.z * a * 2.4, f, rnd(0.008, 0.014), 1.3, 1); } } // 끊긴 전선의 불꽃
    else if (glass) for (let i = 0; i < 24 * k; i++) { const a = rnd(-1, 1), q = put(rnd(-0.15, 0.15), rnd(-0.15, 0.15), {}); dust.add(q.x, q.y, q.z, t, n.x * rnd(0.3, 2) + T.x * a, rnd(-0.2, 1.6), n.z * rnd(0.3, 2) + T.z * a, f, rnd(0.006, 0.012), 10); }
  }
  // 처음 박을 때 화면이 끊기지 않게: 메뉴에서 네 번 크기 0으로 그려 셰이더를 미리 만듦 (사용자 PC에서 처음 부술 때 한 장이 190ms였음)
  warm() { this.wm = 4; this.dust.mesh.onBeforeRender = () => { if (this.wm > 0) this.wm--; }; }
  update(dt) {
    this.bits.update(dt, this.land); this.dust.update(this.U.uTime.value);
    if (this.wm > 0) { const g = this.dust.mesh.geometry; g.instanceCount = Math.max(1, g.instanceCount); this.bits.mesh.visible = this.dust.mesh.visible = true; }
  }
  reset() { this.last = null; for (const h of this.H) if (h) this.towers.mark(h.b, false); this.H.fill(null); this.n = 0; this.U.uHitN.value = 0; this.bits.clear(); this.dust.clear(); }
}
