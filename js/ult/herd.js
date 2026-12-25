// '말 떼' 그림 (말 필살기): 게임 속 말과 같은 모양을 털빛만 바꿔 한꺼번에 그림.
//   질주 네 걸음을 미리 셈해 뼈 자리를 그림 한 장(tB)에 적어 두고, 그래픽 카드가 말마다 제 때의 자세를 꺼내 씀 → 열여섯 마리를 두 번(가까운·먼 모양)에 그림
//   먼지 속에서 나타나고 먼지로 사라짐 (점점이). 발굽마다 먼지, 떼 뒤로 자욱한 흙먼지
import * as THREE from 'three';
import { HorseCar } from '../horse/horse.js';
import { HERD, PACK, herdAt } from './horse.js';
import { along } from './classic.js';

const V = THREE.Vector3, rand = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2;
const HZ = 2.74, PER = 24, STEPS = 4, F = PER * STEPS; // 1초 걸음 수 · 한 걸음을 나눈 장수 · 걸음 수
const NEAR = { low: 0, mid: 11, high: 20 }; // 화면이 따라가는 탈것에서 이만큼(m) 안은 가까운 모양
// 털빛: [빨 초 파 배율, 무채색으로 빼는 정도] — 밤색(원래) · 흑마 · 적갈색 · 회색 · 크림색 · 짙은 밤색
const COAT = [[0.26, 0.255, 0.28, 0.8], [1, 1, 1, 0], [1.75, 1.08, 0.72, 0.05], [5.2, 5.4, 5.7, 0.96], [4.6, 3.5, 2.2, 0.55], [0.58, 0.55, 0.52, 0.1]];
const DUST = { road: [0.66, 0.61, 0.53], snow: [0.86, 0.9, 0.97], red: [0.76, 0.52, 0.33], city: [0.5, 0.5, 0.54] };

const HEAD = /* glsl */ `
attribute vec4 skinIndex; attribute vec4 skinWeight; attribute vec4 iA; attribute vec4 iC;
uniform highp sampler2D tB; varying float vFade; varying vec4 vCoat;
mat4 herdBone(float j) { ivec2 p = ivec2(int(j + 0.5) * 3, int(iA.x)); vec4 a = texelFetch(tB, p, 0), b = texelFetch(tB, p + ivec2(1, 0), 0), c = texelFetch(tB, p + ivec2(2, 0), 0); return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0); }
`;
const POSE = 'mat4 herdM = herdBone(skinIndex.x) * skinWeight.x + herdBone(skinIndex.y) * skinWeight.y + herdBone(skinIndex.z) * skinWeight.z + herdBone(skinIndex.w) * skinWeight.w; vFade = iA.y; vCoat = iC;';
const vertex = (s) => s.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <skinbase_vertex>', POSE).replace('#include <skinnormal_vertex>', 'objectNormal = mat3(herdM) * objectNormal;').replace('#include <skinning_vertex>', 'transformed = (herdM * vec4(transformed, 1.0)).xyz;');
const FADE = /* glsl */ `if (vFade < 0.995) { vec3 q = vec3(0.06711056, 0.00583715, 52.9829189); if (fract(q.z * fract(dot(gl_FragCoord.xy, q.xy))) > vFade) discard; }`;

function bake(kit) {
  const h = new HorseCar(kit), o = { u: 40, v: 0, air: false, down: false, accLat: 0, accLong: 0 }, dt = 1 / (HZ * PER); h.position.set(0, 0, 0); h.rotation.set(0, 0, 0);
  for (let i = 0; i < 140; i++) h.drive(o, dt); h.motion.vs = 40;
  const n = kit.names.length, D = [0, 1].map(() => new Float32Array(n * 3 * F * 4)), M = new THREE.Matrix4(), B = new THREE.Matrix4(), steps = [];
  for (let f = 0; f < F; f++) {
    h.position.y = 0; h.drive(o, dt); h.updateMatrixWorld(true); for (const L of h.motion.steps) steps.push([f, L]);
    for (let q = 0; q < 2; q++) { const sk = h.mesh[q].skeleton; sk.update(); for (let j = 0; j < n; j++) { M.fromArray(sk.boneMatrices, j * 16).multiply(B.copy(h.mesh[q].bindMatrix)); const e = M.elements, a = (f * n * 3 + j * 3) * 4; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) D[q][a + r * 4 + c] = e[c * 4 + r]; } }
  }
  return { n, steps, tex: D.map((d) => { const t = new THREE.DataTexture(d, n * 3, F, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }) };
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new V(), _s = new V(), P = {}, R0 = {}, R1 = {};
export class HerdView {
  constructor(scene, tier = 'high') { this.scene = scene; this.q = tier === 'min' || tier === 'low' ? 'low' : tier === 'mid' ? 'mid' : 'high'; this.k = this.q === 'low' ? 0.5 : 1; this.cars = new Map(); this.t = 0; this.shake = 0; this.near = 0; this.hits = new Map(); this.mesh = null; this.warm = 0; }
  _build(kit) {
    const B = (this.B = bake(kit)), cap = PACK.length * 2; this.cap = cap;
    this.mesh = kit.geo.map((g0, i) => {
      const g = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) g.setAttribute(a, g0.attributes[a]); g.setIndex(g0.index);
      const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; }; g.setAttribute('iA', at(4)); g.setAttribute('iC', at(4));
      const m = new THREE.MeshStandardMaterial({ map: kit.mat.map, normalMap: kit.mat.normalMap, normalScale: kit.mat.normalScale.clone(), roughness: 1, metalness: 0, side: THREE.DoubleSide }), tB = { value: B.tex[i] };
      m.onBeforeCompile = (s) => {
        s.uniforms.tB = tB; s.vertexShader = vertex(s.vertexShader);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade; varying vec4 vCoat;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FADE}`)
          .replace('#include <map_fragment>', '#include <map_fragment>\n{ float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = min(mix(diffuseColor.rgb, vec3(l), vCoat.w) * vCoat.rgb, vec3(0.82)); }')
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness;\n#ifdef USE_MAP\n roughnessFactor *= texture2D( map, vMapUv ).a;\n#endif');
      };
      m.customProgramCacheKey = () => 'herd1';
      const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); d.onBeforeCompile = (s) => { s.uniforms.tB = tB; s.vertexShader = vertex(s.vertexShader); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade; varying vec4 vCoat;').replace('void main() {', `void main() { ${FADE}`); }; d.customProgramCacheKey = () => 'herd-depth1';
      const M = new THREE.InstancedMesh(g, m, cap); M.instanceMatrix.setUsage(THREE.DynamicDrawUsage); M.customDepthMaterial = d; M.frustumCulled = false; M.castShadow = true; M.receiveShadow = true; M.count = 0; M.visible = false; M.name = `herd${i}`; this.scene.add(M); return M;
    });
  }
  get meshes() { return this.mesh || []; }
  clear() { this.cars.clear(); this.hits.clear(); this.shake = this.near = 0; if (this.mesh) for (const m of this.mesh) { m.count = 0; m.visible = false; } }

  update(list, dt, W) {
    this.t += dt; const T = W.track, N = [0, 0]; let near = 0; const h0 = T.dust && list.find(([g, v]) => g && v && g.horse && (v.ult || v.herd)); this.dust = h0 ? T.dust(h0[1].x, h0[1].y) : T.winter ? DUST.snow : T.desert ? DUST.red : T.city ? DUST.city : DUST.road;
    list.forEach(([g, v], k) => {
      if (g && g.horse && !this.mesh) this._build(g.kit); // (말이 나오는 판에서만 — 출발 전에 만들어 둠)
      const live = g && v && !v.gone && g.horse && (v.ult || v.herd); let E = this.cars.get(k); if (!live) { if (E) this.cars.delete(k); return; }
      if (!E || (v.herd && E.H0 !== v.herd)) { this.cars.set(k, (E = { H0: v.herd || null, H: { t: 0, s: 0, v: 0, own: { trackS: 0, trackD: 0 } }, a: PACK.map((p) => ({ f: p[4] * F, d: null, y: 0, r: 0, em: Math.random(), on: false })) })); if (!v.herd) { const q = T.closest(v.x, v.y, v.hint ?? -1, v.z); Object.assign(E.H, { t: 0, s: q.s, v: Math.max(HERD.min, v.u || 0) + HERD.rel }); } }
      const H = E.H; if (v.herd) { H.t = v.herdT; H.end = v.herd.end; H.s = v.herd.s; H.v = v.herd.v; H.own.trackS = v.herd.own.trackS; H.own.trackD = v.herd.own.trackD; } else { H.t += dt; const q = T.closest(v.x, v.y, v.hint ?? -1, v.z, R1); H.own.trackS = q.s; H.own.trackD = q.d; } // (리플레이: 적어 둔 표시로 다시 만듦)
      if (H.t > (H.end ?? HERD.dur)) return; const L = T.length, vx = W.view;
      for (let i = 0; i < PACK.length; i++) {
        const A = E.a[i]; herdAt(H, i, T, P); if (!(P.k > 0.003)) { A.d = null; continue; }
        if (A.d === null) A.d = P.d; const d0 = A.d; A.d += (P.d - A.d) * (1 - Math.exp(-dt * 9)); const c = along(T, P.s, R0), x = c.x - c.ty * A.d, y = c.y + c.tx * A.d;
        let z = c.z, pitch = Math.atan(T.gz ? T.gz[c.i] : 0); if (T.gap) { let u = P.s - T.gap[0]; u -= Math.round(u / L) * L; const w = T.gap[1] - T.gap[0], q = (u + 5) / (w + 10); if (q > 0 && q < 1) { const za = along(T, T.gap[0] - 5, R1).z, zb = along(T, T.gap[1] + 5, R1).z; z = za + (zb - za) * q + 4 * 3.2 * q * (1 - q); pitch = 0.32 * (1 - 2 * q); } } // (끊긴 길은 뛰어넘음)
        const yaw = dt > 0 ? clamp(((A.d - d0) / dt) / H.v, -0.2, 0.2) : 0; A.y += (yaw - A.y) * (1 - Math.exp(-dt * 8)); A.f = (A.f + dt * HZ * PER * (0.97 + 0.06 * ((i * 0.37) % 1))) % F;
        const dist = Math.hypot(x - vx.x, -y - vx.z), lod = dist < NEAR[this.q] ? 0 : 1, M = this.mesh[lod]; if (N[lod] >= this.cap) continue; const j = N[lod]++;
        _q.setFromEuler(_e.set(pitch, c.h + A.y - Math.PI / 2, 0)); _m.compose(_p.set(x, z + 0.01, -y), _q, _s.setScalar(P.size)); M.setMatrixAt(j, _m); const a = M.geometry.attributes, C = COAT[PACK[i][3]]; a.iA.array.set([Math.floor(A.f), P.k, 0, 0], j * 4); a.iC.array.set(C, j * 4);
        near = Math.max(near, P.k * clamp(1 - (dist - 3) / 26, 0, 1)); if (dt > 0 && dist < 170) this._dust(A, W, x, z, -y, c, H, P.k, dt, i, dist);
      }
    });
    list.forEach(([g, v], k) => { // 받힌 탈것: 흙과 조각이 튐
      if (!g || !v || v.gone) return; const n = v.trm || 0, was = this.hits.get(k); this.hits.set(k, n); if (was === undefined || n <= was || dt <= 0 || Math.hypot(v.x - W.view.x, v.y + W.view.z) > 200) return;
      const ch = Math.cos(v.heading), sh = Math.sin(v.heading), vx = v.u * ch, vz = -v.u * sh, fx = W.fx.main, D = this.dust, col = (g.userData.look && g.userData.look.color) || [0.4, 0.4, 0.4], y = v.z;
      for (let i = 0; i < 26 * this.k; i++) { const a = Math.random() * TAU, sp = rand(1.5, 6), e = rand(0.7, 2.1), L = rand(0.5, 1.1), q = rand(0.85, 1.03); fx.smoke.emit(v.x + Math.cos(a) * 0.9, y + 0.25 + e * 0.12, -v.y + Math.sin(a) * 0.9, vx * 0.55 + Math.cos(a) * sp, (e * 0.4) / L + rand(0, 1.4), vz * 0.55 + Math.sin(a) * sp, L, 0.35, e, D[0] * q, D[1] * q, D[2] * q, 0.16, -0.01); }
      for (let i = 0; i < 26 * this.k; i++) { const a = Math.random() * TAU, sp = rand(1.5, 5.5), s = rand(0.02, 0.07), c = i % 3 ? col : [D[0] * 0.3, D[1] * 0.28, D[2] * 0.24]; fx.chip.emit(v.x + rand(-0.9, 0.9), y + rand(0.3, 1), -v.y + rand(-0.9, 0.9), vx * 0.8 + Math.cos(a) * sp, rand(2, 6.5), vz * 0.8 + Math.sin(a) * sp, rand(0.7, 1.4), s, s, c[0], c[1], c[2], 1, 1, y + 0.01); }
      if (!g.horse && !g.runner && !g.sled) for (let i = 0; i < 24 * this.k; i++) { const a = Math.random() * TAU, h = Math.random(), sp = rand(1, 6); fx.spark.emit(v.x + rand(-0.8, 0.8), y + rand(0.2, 0.7), -v.y + rand(-0.8, 0.8), vx * 0.9 + Math.cos(a) * sp, rand(1, 5), vz * 0.9 + Math.sin(a) * sp, rand(0.2, 0.5), rand(0.014, 0.026), 0.005, 13 + 9 * h, 5 + 5 * h, 1 + 2 * h, 1, 1, y); }
    });
    if (this.mesh) this.mesh.forEach((M, i) => { const warm = this.warm > 0; if (warm && !N[i]) { _m.makeScale(0, 0, 0); M.setMatrixAt(0, _m); N[i] = 1; } M.count = N[i]; M.visible = N[i] > 0; if (N[i]) { M.instanceMatrix.needsUpdate = true; M.geometry.attributes.iA.needsUpdate = true; M.geometry.attributes.iC.needsUpdate = true; } });
    if (this.warm > 0 && this.mesh) this.warm--; this.near = near; this.shake += (near - this.shake) * (1 - Math.exp(-dt * 6));
  }
  // 발굽 먼지: 말마다 뒤로 흩날림 + 나타나고 사라질 때는 자욱하게
  _dust(A, W, x, y, z, c, H, k, dt, i, dist) {
    const fx = W.fx.main, D = this.dust, vx = c.tx * H.v, vz = -c.ty * H.v, thick = k < 0.97 ? 2.6 : 1; A.em += dt * 46 * this.k * thick * (dist > 70 ? 0.55 : 1);
    while (A.em >= 1) { A.em -= 1; const j = Math.random() * dt, back = rand(-1.1, 1.0), e = rand(0.7, 2.4) * (thick > 1 ? 1.35 : 1), L = rand(0.55, 1.3), f = rand(0.02, 0.5), q = rand(0.82, 1.04); fx.smoke.emit(x + c.tx * back - vx * j + rand(-0.6, 0.6), y + 0.16 + e * 0.13, z - c.ty * back - vz * j + rand(-0.35, 0.35), vx * f + rand(-1.3, 1.3), (e * 0.36) / L + rand(0, 0.7), vz * f + rand(-1.3, 1.3), L, 0.3, e, D[0] * q, D[1] * q, D[2] * q, thick > 1 ? 0.14 : 0.06, -0.012); }
    if (i % 2 === 1 && Math.random() < dt * 7 * this.k * thick) { const e = rand(4, 7.5), L = rand(0.9, 1.8), f = rand(0.1, 0.35), q = rand(0.85, 1.02); fx.smoke.emit(x + rand(-1.5, 1.5), y + e * 0.28, z + rand(-1.5, 1.5), vx * f, rand(0.3, 0.9), vz * f, L, e * 0.35, e, D[0] * q, D[1] * q, D[2] * q, 0.075, -0.005); } // (떼 전체를 감싸는 옅은 흙먼지)
    if (Math.random() < dt * 9 * this.k) { const s = rand(0.02, 0.06), g = D[0] * 0.35; fx.chip.emit(x + rand(-0.4, 0.4), y + 0.08, z + rand(-0.4, 0.4), vx * rand(0.3, 0.7) + rand(-2, 2), rand(1.5, 4.5), vz * rand(0.3, 0.7) + rand(-2, 2), rand(0.5, 1), s, s, g, g * 0.92, g * 0.82, 1, 1, y + 0.01); }
  }
}
