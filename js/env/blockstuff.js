// 네모 세상 물건 그리기: 모양마다 세 단계(가까이 · 중간 · 멀리)로 여러 개를 한 번에. 화면 안에 있는 것만 골라 자리를 다시 적음 (js/block/plan.js가 정한 자리)
import * as THREE from 'three';
import { MODELS } from '../block/models.js';
import { meshVox, shadowOf } from '../block/vox.js';
import { AIRS } from '../block/air.js';
import { planSteps } from '../block/plan.js';
import { voxGeometry, voxMaterial } from './blockmat.js';

const SEC = 8; // 해가 비치는 쪽을 여덟 갈래로 나눠 구움
const yawOf = (a) => Math.atan2(Math.cos(a), -Math.sin(a)); // 앞(+z)이 게임 각도 a를 보게

// 모양 하나의 세 단계 그물 (해 쪽 sun: 모델 좌표)
const LOD = new Map();
function lods(m, k, sec) {
  const key = `${m}|${k}|${sec}`; if (LOD.has(key)) return LOD.get(key); const q = SHAPE(m), A = AIRS[k].dir, h = Math.hypot(A[0], A[2]), t = (sec / SEC) * 2 * Math.PI, sun = [Math.cos(t) * h, A[1], Math.sin(t) * h];
  const out = q.lod.map(([v, u, org]) => ({ g: voxGeometry(meshVox(v, { u, sun, org, floor: q.floor !== false, sway: q.sway && u === q.u ? q.sway : null })), u })); LOD.set(key, out); return out;
}
const SH = new Map(); export function SHAPE(m) { let o = SH.get(m); if (o) return o; const q = MODELS[m](), v = q.v, org = q.org || [v.nx / 2, 0, v.nz / 2], h = v.half(), hh = h.half(); o = { ...q, org, lod: q.lo ? [[v, q.u, org], ...q.lo.map((f, i) => [f, q.u * (v.nx / f.nx), [f.nx / 2, 0, f.nz / 2]])] : [[v, q.u, org], [h, q.u * 2, org.map((x) => x / 2)], [hh, q.u * 4, org.map((x) => x / 4)]], R: Math.hypot(Math.max(org[0], v.nx - org[0]), v.ny, Math.max(org[2], v.nz - org[2])) * q.u, H: v.ny * q.u }; SH.set(m, o); return o; }
export function dropShapes() { SH.clear(); LOD.clear(); }

// o: { K 자세함 거리 배율, far 가장 먼 거리 배율, dens 숲 빽빽함 }
export function* stuffSteps(track, T, D, o = {}) {
  const ground = (x, y) => { const h = D.top(x, y, 0); return h < 0 ? 0 : h; }, P = yield* planSteps(track, ground, { dens: o.dens ?? 1 }); yield;
  const S = new Stuff(P, o), by = new Map(); let n = 0, w = 0; // (w: 쉬지 않고 만든 ms)
  for (const it of P.items) { const q = SHAPE(it.m), yaw = yawOf(it.a), A = AIRS[it.k].dir, az = Math.atan2(A[2], A[0]) + yaw, sec = it.hop || q.H < 2 ? 1 : ((Math.round((az / (2 * Math.PI)) * SEC) % SEC) + SEC) % SEC /* (작은 것은 한 가지로 — 그리는 횟수를 줄임) */, key = `${it.m}|${it.k}|${sec}`; it.yaw = yaw; if (!by.has(key)) by.set(key, { m: it.m, k: it.k, sec, L: [], q }); by.get(key).L.push(it);
    if (!it.mov && !it.hop && D.light) { // 바닥 그림자
      if (++n % 24 === 0) yield; const s = it.s, c = Math.cos(yaw), z = Math.sin(yaw), sun = [A[0] * c - A[2] * z, A[1], A[0] * z + A[2] * c]; let M = q[`sh${it.k}`]; const flat = Math.abs(((yaw / (Math.PI / 2)) % 1 + 1) % 1) < 0.01 && s > 0.8 && s < 1.25;
      if (flat && Math.abs(((yaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) < 0.01) { if (!M) M = q[`sh${it.k}`] = shadowOf(q.v, q.u, sun, 0.5, q.org); D.light.stamp(M, it.x, it.y); } else S.shade(q, it, sun, D.light); } }
  for (const v of by.values()) { const t0 = performance.now(); S.kind(v); w += performance.now() - t0; if (w > 6) { w = 0; yield; } } S.finish(); return S;
}

export class Stuff {
  constructor(P, { K = 1, far = 1 } = {}) { this.P = P; this.K = K; this.far = far; this.group = new THREE.Group(); this.group.name = 'block-stuff'; this.kinds = []; this.mats = new Map(); this.t = 0; this.F = new THREE.Frustum(); this.M4 = new THREE.Matrix4(); this.sp = new THREE.Sphere(); this.uH = { value: 720 }; }
  mat(u, hop) { const k = `${u.toFixed(3)}${hop ? 'h' : ''}`; let m = this.mats.get(k); if (!m) { m = voxMaterial({ inst: true, u }); if (hop) m.defines.HOP = 1; this.mats.set(k, m); } return m; }
  // 돌려 놓은 물건의 그림자: 모양의 네모마다 바닥에 찍음
  shade(q, it, sun, light) { const v = q.v, u = q.u * it.s, O = q.org, c = Math.cos(it.yaw), z = Math.sin(it.yaw), st = u < 0.3 ? 2 : 1, sx = -sun[0] / Math.max(0.12, sun[1]), sz = -sun[2] / Math.max(0.12, sun[1]), n = Math.max(1, Math.ceil((u * st) / 0.45)), one = { x0: 0, y0: 0, w: 1, h: 1, a: [1] };
    for (let k = 0; k < v.nz; k += st) for (let j = 0; j < v.ny; j += st) for (let i = 0; i < v.nx; i += st) { if (!v.v[i + v.nx * (j + v.ny * k)]) continue; if (i && k && j && i < v.nx - 1 && k < v.nz - 1 && v.v[i - 1 + v.nx * (j + v.ny * k)] && v.v[i + 1 + v.nx * (j + v.ny * k)] && v.v[i + v.nx * (j + v.ny * (k - 1))] && v.v[i + v.nx * (j + v.ny * (k + 1))] && v.v[i + v.nx * (j - 1 + v.ny * k)]) continue; const Y = (j + 0.5 - O[1]) * u; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const X = (i + ((a + 0.5) / n) * st - O[0]) * u + sx * Y, Z = (k + ((b + 0.5) / n) * st - O[2]) * u + sz * Y; light.stamp(one, it.x + X * c + Z * z, it.y - (-X * z + Z * c)); } } }
  kind({ m, k, sec, L, q }) {
    const G = lods(m, k, sec), hop = !!L[0].hop, dyn = L.some((i) => i.mov), base = (24 + q.H * 2.4) * (q.crisp || 1) /* (글자·화살표가 있는 것은 멀리서도 또렷하게) */, D0 = hop ? 13 : base, D1 = hop ? 42 : base * 3.1 + 20, D2 = hop ? 120 : q.big ? 1e9 : 110 + q.H * 48;
    const parts = G.map(({ g, u }) => { const ig = new THREE.InstancedBufferGeometry(); for (const a of ['position', 'normal', 'aC', 'aE']) ig.setAttribute(a, g.attributes[a]); ig.setIndex(g.index); const p = new THREE.InstancedBufferAttribute(new Float32Array(L.length * 4), 4), r = new THREE.InstancedBufferAttribute(new Float32Array(L.length * 4), 4); p.setUsage(THREE.DynamicDrawUsage); r.setUsage(THREE.DynamicDrawUsage); ig.setAttribute('iP', p); ig.setAttribute('iR', r); ig.instanceCount = 0; const me = new THREE.Mesh(ig, this.mat(u, hop)); me.frustumCulled = false; me.visible = false; me.renderOrder = 3; me.name = m; this.group.add(me); return { me, ig, p, r, n: 0 }; });
    const A = new Float32Array(L.length * 8); L.forEach((it, i) => { A.set([it.x, it.z, -it.y, it.s, Math.cos(it.yaw), Math.sin(it.yaw), it.t, it.w], i * 8); it.at = [A, i * 8]; }); this.kinds.push({ m, L, A, parts, D0, D1, D2, R: q.R, H: q.H, dyn, hop });
  }
  finish() { // 풍차 날개: 따로 도는 것
    this.spin = []; for (const it of this.P.items) if (it.m === 'mill') { const q = SHAPE('blades'), yaw = it.yaw, A = AIRS[it.k].dir, c = Math.cos(yaw), s = Math.sin(yaw), g = voxGeometry(meshVox(q.v, { u: q.u, sun: [A[0] * c - A[2] * s, A[1], A[0] * s + A[2] * c], org: q.org, floor: false })), me = new THREE.Mesh(g, voxMaterial({ inst: false, u: q.u })), P = new THREE.Group(); P.position.set(it.x + s * 3.6, it.z + 10.4, -it.y + c * 3.6); P.rotation.y = yaw; P.add(me); this.group.add(P); this.spin.push(me); } }
  // 비켜난 사람·동물의 자리 (js/block/smash.js가 ox·oy·oz·face를 정함)
  place(it, gz) { const [A, o] = it.at, y = it.face != null ? yawOf(it.face) : it.yaw; A[o] = it.x + (it.ox || 0); A[o + 1] = (gz ?? it.z) + (it.oz || 0); A[o + 2] = -(it.y + (it.oy || 0)); A[o + 4] = Math.cos(y); A[o + 5] = Math.sin(y); }
  // 움직이는 것의 지금 자리 → [x, y, z(위), 각]
  move(it, i, A) {
    const t = this.t, o = i * 8, w = it.w * 6.283; if (it.mov === 'float') { A[o] = it.x + 9 * Math.sin(t * 0.05 + w); A[o + 1] = it.z + 2.2 * Math.sin(t * 0.32 + w); A[o + 2] = -it.y + 9 * Math.cos(t * 0.04 + w); }
    else if (it.mov === 'bob') { const u = Math.floor((t + it.w * 3) * 5) / 5; A[o + 1] = it.z + 0.14 * Math.sin(u * 1.5 + w) - 0.05; const y = it.yaw + 0.05 * Math.sin(u * 0.8 + w); A[o + 4] = Math.cos(y); A[o + 5] = Math.sin(y); }
    else if (it.mov === 'cruise') { const L = 1500, x = ((it.x + t * 5 + 900) % L) - 500; A[o] = x; A[o + 1] = it.z + 0.2 * Math.sin(t * 0.5); }
    else if (it.mov === 'gull') { const R = 16 + 14 * it.w, a = t * (0.35 + 0.2 * it.w) + w, y = -a + Math.PI; A[o] = it.x + R * Math.cos(a) + 20 * Math.sin(t * 0.05 + w); A[o + 1] = it.z + 2 * Math.sin(t * 0.7 + w); A[o + 2] = -it.y + R * Math.sin(a); A[o + 4] = Math.cos(y); A[o + 5] = Math.sin(y); }
    else if (it.mov === 'lift') { const F = this.P.items.lift.a, n = F.length - 1, q = (it.q * 2 + t * 0.008) % 2, back = q > 1, f = (back ? 2 - q : q) * n, a = Math.min(n - 1, Math.floor(f)), u = f - a, x = F[a][0] + (F[a + 1][0] - F[a][0]) * u, y = F[a][1] + (F[a + 1][1] - F[a][1]) * u, z = F[a][2] + (F[a + 1][2] - F[a][2]) * u - 0.9 * 4 * u * (1 - u), h = Math.atan2(F[n][1] - F[0][1], F[n][0] - F[0][0]), e = back ? 1 : -1, Y = yawOf(h + (back ? Math.PI : 0)); A[o] = x - Math.sin(h) * 3.2 * e; A[o + 2] = -(y + Math.cos(h) * 3.2 * e); A[o + 1] = z; A[o + 4] = Math.cos(Y); A[o + 5] = Math.sin(Y); }
  }
  update(dt, cam) {
    this.t += dt; for (let i = 0; i < this.spin.length; i++) this.spin[i].rotation.z = -Math.floor(this.t * 9) / 9 * 0.8;
    this.F.setFromProjectionMatrix(this.M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const e = cam.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], K = this.K, sp = this.sp, zoom = cam.fov ? 60 / Math.max(20, cam.fov) : 1;
    for (const V of this.kinds) {
      const { L, A, parts, R, H, D2 } = V, d0 = V.D0 * K * zoom, d1 = V.D1 * K * zoom, d2 = D2 * this.far * zoom; for (const p of parts) p.n = 0;
      if (V.dyn) L.forEach((it, i) => it.mov && this.move(it, i, A));
      for (let i = 0; i < L.length; i++) { const o = i * 8, dx = A[o] - cx, dy = A[o + 1] + H * 0.4 - cy, dz = A[o + 2] - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz), r = R * A[o + 3]; if (d - r > d2 || L[i].gone || (V.hop && d < 3.2) /* (사람이 카메라를 가리지 않게) */) continue; sp.center.set(A[o], A[o + 1] + H * 0.45 * A[o + 3], A[o + 2]); sp.radius = r; if (!this.F.intersectsSphere(sp)) continue; const p = parts[d < d0 ? 0 : d < d1 ? 1 : 2], q = p.n++ * 4, P = p.p.array, Q = p.r.array; P[q] = A[o]; P[q + 1] = A[o + 1]; P[q + 2] = A[o + 2]; P[q + 3] = A[o + 3]; Q[q] = A[o + 4]; Q[q + 1] = A[o + 5]; Q[q + 2] = A[o + 6]; Q[q + 3] = A[o + 7]; }
      for (const p of parts) { p.me.visible = p.n > 0; p.ig.instanceCount = p.n; if (!p.n) continue; for (const a of [p.p, p.r]) { a.clearUpdateRanges(); a.addUpdateRange(0, p.n * 4); a.needsUpdate = true; } }
    }
  }
}
