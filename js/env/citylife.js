// 도시에서 움직이는 것: 네온 간판 · 홀로그램 용과 잉어 · 광고 드론 · 비와 물보라 · 부서지는 유리와 물건 조각 (2026-12-22)
import * as THREE from 'three';
import { loadGLB } from '../classic/tripo.js';
import { AIR, CITY_GLSL, instanced } from './cityglass.js';
import { PROPS } from './cityplan.js';
import { LEDC as NEON, sampler } from './citygeo.js';

const TAU = Math.PI * 2, R = Math.random;
const still = (m) => { m.frustumCulled = false; return m; };
// 압축된 그물 → 보통 실수 그물 (마디 옮김까지 넣어서)
function plain(mesh) { const g = new THREE.BufferGeometry(), s = mesh.geometry, v = new THREE.Vector3(), n3 = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld); for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2]]) { const A = s.attributes[k], o = new Float32Array(A.count * w); for (let i = 0; i < A.count; i++) { if (w === 2) { o[i * 2] = A.getX(i); o[i * 2 + 1] = A.getY(i); continue; } v.fromBufferAttribute(A, i); if (k === 'position') v.applyMatrix4(mesh.matrixWorld); else v.applyMatrix3(n3).normalize(); v.toArray(o, i * 3); } g.setAttribute(k, new THREE.BufferAttribute(o, w)); } g.setIndex(s.index); return g; }

// ---------- 네온 간판: 모서리가 둥근 두께 있는 판 (그림은 assets/city/signs.webp — R 글자·관, G 번진 빛, B 판 바탕) ----------
function signMesh(list, U, tex) {
  const P = [], D = [], N = [], I = [], ring = []; for (const [x, y, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= 4; k++) { const a = (a0 + k / 4) * Math.PI / 2; ring.push([x, y, Math.cos(a), Math.sin(a)]); }
  for (const z of [1, -1]) { const b = P.length / 3; P.push(0, 0, z); D.push(0, 0); N.push(0, 0, z); for (const [x, y, c, s] of ring) { P.push(x, y, z); D.push(c, s); N.push(0, 0, z); } for (let i = 0; i < ring.length; i++) { const p = b + 1 + i, q = b + 1 + ((i + 1) % ring.length); if (z > 0) I.push(b, p, q); else I.push(b, q, p); } }
  { const b = P.length / 3; for (const [x, y, c, s] of ring) for (const z of [1, -1]) { P.push(x, y, z); D.push(c, s); N.push(c, s, 0); } for (let i = 0; i < ring.length; i++) { const p = b + i * 2, q = b + ((i + 1) % ring.length) * 2; I.push(p, p + 1, q, q, p + 1, q + 1); } }
  const base = new THREE.BufferGeometry(); base.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); base.setAttribute('uv', new THREE.Float32BufferAttribute(D, 2)); base.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); base.setIndex(I);
  const g = instanced(base, list, [['iPos', 3, (b) => [b.x, b.z, -b.y]], ['iSize', 4, (b) => [b.w, b.h, b.a, b.blade ? 0.09 : 0.07]], ['iK', 4, (b) => [b.tile, b.col, b.seed, 0]]]); g.attributes.iK.setUsage(THREE.DynamicDrawUsage);
  const mat = new THREE.ShaderMaterial({ uniforms: { uAir: AIR, uT: { value: tex }, uTime: U.uTime, uEnv: U.uEnv, uEnvK: U.uEnvK },
    vertexShader: `attribute vec3 iPos; attribute vec4 iSize, iK; uniform float uTime; varying vec3 vW, vN; varying vec2 vQ; flat varying vec4 vK; flat varying vec2 vS;
void main() { vec2 h = iSize.xy * .5; float r = min(h.x, h.y) * .34; vec2 p = position.xy * (h - r) + uv * r; vQ = vec2(position.z > 0. ? p.x : -p.x, p.y) / iSize.xy; vK = iK; vS = iSize.xy; vec2 n2 = normal.xy;
  if (iK.w > 0.) { float t = max(uTime - iK.w, 0.), a = (.55 + .25 * iK.z) * (1. - exp(-t * 3.) * cos(t * 9.)), c = cos(a), s = sin(a); vec2 o = vec2(h.x, h.y); p = mat2(c, s, -s, c) * (p - o) + o; n2 = mat2(c, s, -s, c) * n2; }
  float c = cos(iSize.z), s = sin(iSize.z); vec3 T = vec3(-s, 0., -c), Z = vec3(c, 0., -s); vW = iPos + T * p.x + vec3(0., p.y, 0.) + Z * position.z * iSize.w; vN = T * n2.x + vec3(0., n2.y, 0.) + Z * normal.z; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
    fragmentShader: `${CITY_GLSL} uniform sampler2D uT; uniform float uTime, uEnvK; uniform samplerCube uEnv; varying vec3 vW, vN; varying vec2 vQ; flat varying vec4 vK; flat varying vec2 vS;
void main() { vec3 V = normalize(vW - cameraPosition), N = normalize(vN), c = LEDC[int(vK.y + .5)], col; float on = 1., f = h11(floor(uTime * 14.) + vK.z * 91.); if (vK.z > .86) on = step(.12, f) * (.75 + .25 * f); if (vK.w > 0.) on = step(.55, f) * .8;
  vec2 qx = dFdx(vQ), qy = dFdy(vQ); if (abs(vQ.x) < .499 && abs(vQ.y) < .499 && vS.x > 0.) { float i = vK.x; vec2 u = vQ + .5; vec4 r = i < 16. ? vec4(i / 16., .75, 1. / 16., .25) : vec4(mod(i, 4.) / 4., 1. - (512. + 256. * (floor((i - 16.) / 4.) + 1.)) / 2048., .25, .125); vec3 t = textureGrad(uT, r.xy + clamp(u, .012, .988) * r.zw, qx * r.zw, qy * r.zw).rgb;
    col = c * (.05 + .10 * t.b) + min(textureLod(uEnv, reflect(V, N), 3.).rgb, 3.) * uEnvK * .05; col += (c * t.g * 1.15 + mix(c, vec3(1.), .38) * t.r * 3.6) * on; col += c * 2.6 * on * smoothstep(.03, .0, .5 - max(abs(vQ.x) + .02 * step(vS.x, vS.y), abs(vQ.y)) - .004) * step(.5, fract(vK.z * 5.)); }
  if (abs(N.y) > .01 || abs(dot(N, vec3(0., 1., 0.))) > .5) { float s = .04 + .3 * powp(1. - max(-dot(V, N), 0.), 3.); col = vec3(.02, .022, .03) + c * .10 * on + min(textureLod(uEnv, reflect(V, N), 3.).rgb, 3.) * uEnvK * s; }
  gl_FragColor = vec4(cityFog(col, vW), 1.); }` });
  return still(new THREE.Mesh(g, mat));
}

// ---------- 홀로그램: 앞면만 남긴 빛나는 껍질 + 가로 주사선 + 가끔 어긋남 ----------
const HOLO_V = (swim) => `uniform float uTime, uPh; varying vec3 vW, vN; varying vec2 vU; varying float vY;
void main() { vec3 p = position; ${swim ? 'p.z += .12 * sin(p.x * 6.5 - uTime * 4.2 + uPh * 30.) * smoothstep(.35, -.55, p.x); p.y += .03 * sin(p.x * 4. - uTime * 3. + uPh * 9.);' : 'p.y += .035 * sin(p.z * 3.4 + uTime * 1.3); p.x += .05 * sin(p.z * 2.6 - uTime * 1.1) * smoothstep(-.2, 1.2, p.z);'}
  float gl = step(.965, fract(sin(floor(uTime * 11.) * 12.9 + uPh * 7.) * 43758.5)); vY = p.y; vec4 w = modelMatrix * vec4(p, 1.); w.x += gl * 1.6 * step(.5, fract(p.y * 5. + uTime)) ; vW = w.xyz; vN = mat3(modelMatrix) * normal; vU = uv; gl_Position = projectionMatrix * viewMatrix * w; }`;
const HOLO_F = `${CITY_GLSL} uniform float uTime, uPh; uniform sampler2D uT; uniform vec3 uA, uB; varying vec3 vW, vN; varying vec2 vU; varying float vY;
void main() { vec3 V = normalize(vW - cameraPosition), N = normalize(vN); float f = powp(1. - abs(dot(V, N)), 1.7), l = dot(texture2D(uT, vU).rgb, vec3(.35, .5, .15)), px = fwidth(vW.y), sc = mix(.45 + .55 * smoothstep(.25, .75, fract(vW.y * 2.4 - uTime * 1.6)), .72, smoothstep(.12, .35, px)), sw = exp(-powp(abs(fract(vW.y * .012 - uTime * .11 + uPh) - .5) * 16., 2.));
  vec3 c = mix(uA, uB, clamp(vY * .8 + .3 * sin(uTime * .4 + uPh * 5.), 0., 1.)); vec3 col = c * (.10 + 1.5 * f + 1.1 * l * l + .9 * sw) * sc * (.88 + .12 * sin(uTime * 37.)); float L = length(vW - cameraPosition); gl_FragColor = vec4(col * exp(-L * .0016) * 1.35, 1.); }`;

// ---------- 비: 카메라 둘레 상자 안을 떨어지는 가는 줄 (달리는 만큼 기울어 보임) ----------
function rainMesh(n, U) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = R(); g.setAttribute('iR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAir: AIR, uTime: U.uTime, uRain: U.uRain, uVel: { value: new THREE.Vector3() } },
    vertexShader: `attribute vec4 iR; uniform float uTime, uRain; uniform vec3 uVel; varying float vA; void main() { vec3 B = vec3(24., 15., 24.), v = vec3(1.6, -13. - 4. * iR.w, .8), p = iR.xyz * B + v * uTime; p = mod(p - cameraPosition, B) - B * .5 + cameraPosition; vec3 rv = v - uVel, d = normalize(rv); float len = clamp(length(rv) * .022, .25, 1.5); vec3 q = p + d * len * position.y, side = normalize(cross(d, q - cameraPosition)); float L = length(q - cameraPosition); q += side * position.x * (.0050 + L * .00075); vA = (1. - position.y * .7) * smoothstep(1.0, 2.6, L) * smoothstep(12.5, 7., L) * step(iR.w, uRain); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    fragmentShader: 'uniform float uRain; varying float vA; void main() { gl_FragColor = vec4(vec3(.50, .56, .88) * max(vA, 0.) * .62, 1.); }' });
  const o = still(new THREE.Mesh(g, m)); o.renderOrder = 910; return o;
}

// ---------- 불꽃놀이: 비가 그치면 하늘에서 차례로 터짐 (자리·때·색은 셰이더가 시간으로 셈) ----------
function fireMesh(fires, U, n = 110) {
  const S = 5, tot = fires.length * S * n, g = new THREE.InstancedBufferGeometry(), D = new Float32Array(tot * 4), K = new Float32Array(tot * 4); let i = 0;
  fires.forEach(([x, y, z, r], q) => { for (let s = 0; s < S; s++) for (let k = 0; k < n; k++, i++) { const u = 1 - (2 * (k + 0.5)) / n, a = k * 2.39996, c = Math.sqrt(1 - u * u); D.set([c * Math.cos(a), u, c * Math.sin(a), R()], i * 4); K.set([x, z, -y, q * S + s + r / 1000], i * 4); } });
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('iD', new THREE.InstancedBufferAttribute(D, 4)); g.setAttribute('iK', new THREE.InstancedBufferAttribute(K, 4)); g.instanceCount = tot;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uAir: AIR, uTime: U.uTime, uRain: U.uRain },
    vertexShader: `${CITY_GLSL} attribute vec4 iD, iK; uniform float uTime, uRain; varying vec3 vC; varying float vX;
vec3 at(float t, vec3 d, float v, float g) { return d * v * (1. - exp(-1.7 * t)) / 1.7 + vec3(0., -g * t * t, 0.); }
void main() { float sh = floor(iK.w), T = 3.6, u = uTime / T + sh * .371, n = floor(u), f = fract(u) * T, a = h12(vec2(n, sh)), b = h12(vec2(n + 9., sh + 3.)), c = h12(vec2(n + 4., sh * 1.7)), rr = fract(iK.w) * 1000.; vec3 o = iK.xyz + vec3((a - .5) * 2. * rr, (b - .5) * 44., (c - .5) * 1.6 * rr), d = iD.xyz; float kind = h12(vec2(n * 1.3, sh + 20.));
  if (kind > .72) { d.y *= .08; d = normalize(d); float s = (a - .5) * 1.6; d.xy = mat2(cos(s), sin(s), -sin(s), cos(s)) * d.xy; } // 고리 모양
  float wl = step(.45, kind) * step(kind, .72), v = mix(96., 74., wl) * mix(.80, 1.08, iD.w) * (kind < .2 && iD.w > .5 ? .55 : 1.) * mix(.75, 1.2, c), gr = mix(1.8, 4.6, wl), t0 = max(0., f - .10 - mix(.26, .42, wl) * f), on = step(f, T * .98) * (1. - uRain);
  vec3 p = o + at(f, d, v, gr), q = o + at(t0, d, v, gr), w = p - cameraPosition; float L = length(w); vec3 s = normalize(cross(p - q + vec3(1e-4), w)); float wd = max(.22, L * .0015);
  vec3 P = mix(q, p, position.y) + s * position.x * wd; vX = position.x; vec3 k1 = ledCol(b * .999), k2 = kind < .2 && iD.w > .5 ? ledCol(fract(b + .37)) : k1; float tw = f > 1.7 ? step(.45, h11(floor(uTime * 16.) + iD.w * 97.)) : 1.;
  vC = mix(k2, vec3(1., .92, .8), exp(-f * 3.5) * .85) * (.03 + .97 * position.y * position.y) * smoothstep(.0, .40, f) * exp(-f * .70) * smoothstep(T, T * .55, f) * tw * on * 7. * exp(-L * .0008); gl_Position = on > .02 ? projectionMatrix * viewMatrix * vec4(P, 1.) : vec4(2., 2., 2., 1.); }`,
    fragmentShader: 'varying vec3 vC; varying float vX; void main() { gl_FragColor = vec4(max(vC, 0.) * max(1. - vX * vX, 0.), 1.); }' });
  const o = still(new THREE.Mesh(g, m)); o.renderOrder = 905; return o;
}
// ---------- 하늘을 훑는 빛기둥 ----------
function beamMesh(beams, U) {
  const cone = new THREE.ConeGeometry(1, 1, 18, 1, true).rotateX(Math.PI).translate(0, 0.5, 0), g = instanced(cone, beams, [['iP', 4, ([x, y, z, h]) => [x, z, -y, h]], ['iS', 2, () => [R(), R()]]]);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uAir: AIR, uTime: U.uTime },
    vertexShader: `${CITY_GLSL} attribute vec4 iP; attribute vec2 iS; uniform float uTime; varying vec3 vC, vW, vN; varying float vH; void main() { float a = sin(uTime * (.13 + .10 * iS.x) + iS.y * 30.) * .55, b = cos(uTime * (.11 + .08 * iS.y) + iS.x * 30.) * .40; mat3 X = mat3(1., 0., 0., 0., cos(a), sin(a), 0., -sin(a), cos(a)), Z = mat3(cos(b), sin(b), 0., -sin(b), cos(b), 0., 0., 0., 1.); mat3 M = Z * X; vec3 p = M * (position * vec3(11., 330., 11.)); vH = position.y; vC = mix(ledCol(iP.w), vec3(.8, .85, 1.), .35); vW = iP.xyz + p; vN = normalize(M * vec3(normal.x, 0., normal.z)); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
    fragmentShader: 'varying vec3 vC, vW, vN; varying float vH; void main() { vec3 v = vW - cameraPosition; float L = length(v), e = pow(abs(dot(v / L, normalize(vN))), 2.5); gl_FragColor = vec4(vC * .16 * pow(max(1. - vH, 0.), 1.6) * e * exp(-L * .0014), 1.); }' });
  const o = still(new THREE.Mesh(g, m)); o.renderOrder = 901; return o;
}

// ---------- 조각: 유리·껍질·빛나는 조각이 튀고 구르다 사라짐 ----------
const BITS = 260;
class Bits {
  constructor(U) {
    this.n = 0; this.p = Array.from({ length: BITS }, () => null); this.i = 0; const base = new THREE.BufferGeometry(), A = [[-0.5, -0.4], [0.55, -0.25], [0.05, 0.6]], P = [], N = []; const tri = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); for (const q of [a, b, c]) { P.push(...q); N.push(n[0] / l, n[1] / l, n[2] / l); } };
    const F = A.map(([x, y]) => [x, y, 0.5]), K = A.map(([x, y]) => [x, y, -0.5]); tri(F[0], F[1], F[2]); tri(K[0], K[2], K[1]); for (let k = 0; k < 3; k++) { const q = (k + 1) % 3; tri(F[k], K[k], F[q]); tri(F[q], K[k], K[q]); } base.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); base.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    this.mesh = still(new THREE.InstancedMesh(base, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uAir: AIR, uEnv: U.uEnv, uEnvK: U.uEnvK }, vertexShader: 'attribute vec4 iC; varying vec3 vW, vN; varying vec4 vC; void main() { vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vC = iC; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${CITY_GLSL} uniform samplerCube uEnv; uniform float uEnvK; varying vec3 vW, vN; varying vec4 vC; void main() { vec3 V = normalize(vW - cameraPosition), N = normalize(vN); if (dot(V, N) > 0.) N = -N; float F = .10 + .9 * powp(1. - max(-dot(V, N), 0.), 4.); vec3 e = min(textureLod(uEnv, reflect(V, N), 1.).rgb, 7.) * uEnvK; bool glass = vC.a < .75; vec3 c = glass ? vC.rgb * .25 + e * (F + .15) * 1.6 : vC.rgb + e * F * .6; gl_FragColor = vec4(cityFog(c, vW), glass ? clamp(.25 + F, 0., .95) : 1.); }` }), BITS));
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(BITS * 4), 4); this.mesh.geometry.setAttribute('iC', this.col); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.count = 0; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler();
  }
  // o: 자리(화면) x y z · 속도 · 크기 [가로, 세로, 두께] · 색 [r, g, b] · 종류 a (1 껍질·빛, 0.5 유리) · 바닥 높이 f
  add(o) { this.p[this.i] = { rx: R() * TAU, ry: R() * TAU, rz: R() * TAU, wx: (R() - 0.5) * 16, wy: (R() - 0.5) * 10, wz: (R() - 0.5) * 16, t: 0, life: 1.8 + R() * 1.6, ...o }; this.i = (this.i + 1) % BITS; }
  update(dt) {
    let n = 0; const m = this.m, C = this.col.array; for (let i = 0; i < BITS; i++) { const b = this.p[i]; if (!b) continue; b.t += dt; if (b.t > b.life) { this.p[i] = null; continue; } b.vy -= 9.81 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < b.f + 0.03) { b.y = b.f + 0.03; if (b.vy < 0) b.vy *= -0.32; const k = Math.exp(-dt * 5); b.vx *= k; b.vz *= k; b.wx *= k; b.wy *= k; b.wz *= k; } b.rx += b.wx * dt; b.ry += b.wy * dt; b.rz += b.wz * dt; const s = Math.min(1, (b.life - b.t) * 3);
      m.makeRotationFromQuaternion(this.q.setFromEuler(this.e.set(b.rx, b.ry, b.rz))).scale(new THREE.Vector3(b.s[0] * s, b.s[1] * s, b.s[2])).setPosition(b.x, b.y, b.z); this.mesh.setMatrixAt(n, m); C.set([b.c[0], b.c[1], b.c[2], b.a], n * 4); n++; }
    this.mesh.count = n; if (n || this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.col.needsUpdate = true; } this.n = n;
  }
}

export class CityLife {
  // n: { rain 비 줄 수, drones } · view: CityView
  constructor(view, { rain = 2600, drones = true, fire = 110 } = {}) {
    const U = view.U, D = view.data, G = (this.group = new THREE.Group()); this.view = view; this.at = sampler(view.track); this.data = D; const tl = new THREE.TextureLoader(), wait = [];
    wait.push(tl.loadAsync('assets/city/signs.webp').then((t) => { t.anisotropy = 4; U.uSign.value = t; this.signs = signMesh(D.signs, U, t); G.add(this.signs); }).catch((e) => console.warn('간판 그림을 못 불러옴', e)));
    wait.push(tl.loadAsync('assets/city/ad.webp').then((t) => { U.uAd.value = t; }).catch((e) => console.warn('전광판 그림을 못 불러옴', e))); // 전광판에 나오는 이 게임 오토바이
    if (rain) { this.rain = rainMesh(rain, U); G.add(this.rain); } this.bits = new Bits(U); G.add(this.bits.mesh); if (fire) { this.fire = fireMesh(D.fires, U, fire); G.add(this.fire, beamMesh(D.beams, U)); } this.holos = []; this.drones = D.drones.map((d) => ({ ...d }));
    for (const name of ['koi', 'dragon']) wait.push(loadGLB(`assets/city/${name}.glb`).then((g) => { g.scene.updateMatrixWorld(true); const geo = plain(g.scene.getObjectByName('hi')), map = g.scene.getObjectByName('hi').material.map; for (const h of D.holos) if (h.m === name) { const u = { uTime: U.uTime, uPh: { value: h.k }, uT: { value: map }, uA: { value: new THREE.Color(...(name === 'koi' ? (h.k < 0.5 ? [1, 0.16, 0.42] : [0.1, 0.55, 1]) : [0.08, 0.62, 1])) }, uB: { value: new THREE.Color(...(name === 'koi' ? [1, 0.45, 0.75] : [0.55, 0.16, 1])) } }, o = new THREE.Group(); const pre = still(new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uAir: AIR, ...u }, vertexShader: HOLO_V(name === 'koi'), fragmentShader: 'void main() { gl_FragColor = vec4(0., 0., .004, .72); }', transparent: true }))), m = still(new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uAir: AIR, ...u }, vertexShader: HOLO_V(name === 'koi'), fragmentShader: HOLO_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, depthFunc: THREE.LessEqualDepth }))); pre.renderOrder = 902; m.renderOrder = 903; o.add(pre, m); o.scale.setScalar(h.size); o.position.set(h.x, h.z, -h.y); o.userData = h; this.holos.push(o); G.add(o); } }).catch((e) => console.warn('빛 그림을 못 불러옴', e)));
    if (drones) wait.push(loadGLB('assets/city/drone.glb').then((g) => { g.scene.updateMatrixWorld(true); const s = g.scene.getObjectByName('lo'), n = D.drones.length, mat = s.material.clone(); mat.emissive = new THREE.Color(0.5, 0.55, 0.8); mat.emissiveMap = mat.map; mat.emissiveIntensity = 0.35; this.dm = still(new THREE.InstancedMesh(plain(s), mat, n)); G.add(this.dm);
      // 탐조등 원뿔과 깜빡이는 등
      const cone = new THREE.ConeGeometry(1, 1, 20, 1, true).translate(0, -0.5, 0); this.db = still(new THREE.InstancedMesh(cone, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float vH; varying vec3 vN, vW; void main() { vH = -position.y; vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying float vH; varying vec3 vN, vW; void main() { float e = pow(abs(dot(normalize(vW - cameraPosition), normalize(vN))), 2.); gl_FragColor = vec4(vec3(.30, .55, 1.) * .16 * (1. - vH) * (1. - vH) * e, 1.); }' }), n)); this.db.renderOrder = 904; G.add(this.db);
      this.dl = still(new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.6) }), n * 2)); G.add(this.dl); }).catch((e) => console.warn('드론을 못 불러옴', e)));
    this.ready = Promise.all(wait); this.last = new THREE.Vector3(); this.vel = new THREE.Vector3();
  }
  update(dt, cam) {
    const t = this.view.U.uTime.value; if (this.rain) { if (dt > 0) { const v = this._v || (this._v = new THREE.Vector3()); v.copy(cam).sub(this.last).divideScalar(dt); if (v.length() > 160) v.set(0, 0, 0); this.vel.lerp(v, 1 - Math.exp(-dt * 8)); this.last.copy(cam); } this.rain.material.uniforms.uVel.value.copy(this.vel).multiplyScalar(0.55); this.rain.visible = this.view.U.uRain.value > 0.01; }
    if (this.fire) this.fire.visible = this.view.U.uRain.value < 0.98;
    for (const o of this.holos) { const h = o.userData; if (h.m === 'dragon') { o.position.y = h.z + 2.5 * Math.sin(t * 0.4); o.rotation.y = -Math.PI / 2 + h.a + 0.16 * Math.sin(t * 0.23); continue; } const a = t * h.w + h.k * TAU, s = Math.sign(h.w); o.position.set(h.x + h.R * Math.cos(a), h.z + 3 * Math.sin(t * 0.5 + h.k * 9), -(h.y + h.R * 0.62 * Math.sin(a))); o.rotation.y = Math.atan2(s * h.R * 0.62 * Math.cos(a), -s * h.R * Math.sin(a)); o.rotation.z = 0.06 * Math.sin(t * 0.7); }
    if (this.dm) { const m = this._m || (this._m = new THREE.Matrix4()), q = this._q || (this._q = new THREE.Quaternion()), e = this._e || (this._e = new THREE.Euler()), P = this._p || (this._p = new THREE.Vector3()), S = this._s || (this._s = new THREE.Vector3()); this.drones.forEach((d, i) => { d.s += d.v * dt; const p = this.at(d.s), tn = this.view.track.tunnel, L = this.view.track.length, s = ((d.s % L) + L) % L, up = d.up + (s > tn[0] - 40 && s < tn[1] + 40 ? 12 : 0) + 0.7 * Math.sin(t * 1.3 + d.k * 20), o = d.d + 1.5 * Math.sin(t * 0.6 + d.k * 11); d.y = d.y === undefined ? p.z + up : d.y + (p.z + up - d.y) * Math.min(1, dt * 1.5); P.set(p.x - p.ty * o, d.y, -(p.y + p.tx * o)); q.setFromEuler(e.set(0.06 * Math.sin(t * 2 + d.k * 9), p.a + (d.v < 0 ? Math.PI : 0) - Math.PI / 2, 0.08 * Math.cos(t * 0.6 + d.k * 11), 'YXZ')); m.compose(P, q, S.set(2.1, 2.1, 2.1)); this.dm.setMatrixAt(i, m);
      for (const k of [0, 1]) { const on = (t * 1.1 + d.k * 3 + k * 0.5) % 1 < 0.35 ? 1 : 0.001; m.compose(S.set(P.x + (k ? 1 : -1) * Math.cos(p.a + 1.57) * 0.95, P.y + 0.95, P.z - (k ? 1 : -1) * Math.sin(p.a + 1.57) * 0.95), q, new THREE.Vector3(on, on, on)); this.dl.setMatrixAt(i * 2 + k, m); } q.identity(); m.compose(P.setY(P.y + 0.2), q.setFromEuler(e.set(0.18 * Math.sin(t * 0.8 + d.k * 5), 0, 0.18 * Math.cos(t * 0.7 + d.k * 8))), S.set(2.3, up + 0.5, 2.3)); this.db.setMatrixAt(i, m); }); this.dm.instanceMatrix.needsUpdate = this.db.instanceMatrix.needsUpdate = this.dl.instanceMatrix.needsUpdate = true; }
    this.bits.update(dt);
  }
  // 박은 자리 둘레 r m의 간판이 한쪽만 매달려 덜렁거림
  dropSigns(x, y, r, t) { if (!this.signs) return; const A = this.signs.geometry.attributes.iK; this.data.signs.forEach((s, i) => { if (!s.off && Math.hypot(s.x - x, s.y - y) < r) { s.off = true; A.setW(i, Math.max(t, 0.01)); A.needsUpdate = true; } }); }
  reset() { this.bits.p.fill(null); if (this.signs) { const A = this.signs.geometry.attributes.iK; this.data.signs.forEach((s, i) => { if (s.off) { s.off = false; A.setW(i, 0); A.needsUpdate = true; } }); } }
  // 물건이 부서짐: p = 자리 계획의 물건, vx·vy 치고 간 속도 (게임 좌표)
  smash(p, vx, vy) {
    const S = PROPS[p.k], sp = Math.hypot(vx, vy), tree = p.k === 'willow' || p.k === 'bloom' || p.k === 'npalm', shell = { cone: [0.5, 0.16, 0.05], crate: [0.05, 0.055, 0.08], barrel: [0.09, 0.05, 0.16], trash: [0.03, 0.03, 0.04], vending: [0.12, 0.13, 0.17], stall: [0.14, 0.13, 0.17], kiosk: [0.1, 0.11, 0.15] }[p.k] || [0.04, 0.042, 0.06];
    for (let i = 0; i < S.n; i++) { const a = R() * TAU, o = 1 + R() * 3, k = 0.35 + 0.6 * R(), lit = p.k !== 'trash' && R() < (tree ? 0.8 : 0.24), gl = (p.k === 'vending' || p.k === 'kiosk') && R() < 0.45, N = tree ? NEON[Math.floor((R() < 0.6 ? p.hue : p.hue2) * 10)] : NEON[Math.floor(R() * 10)], w = (p.k === 'vending' || p.k === 'stall' ? 0.42 : 0.24) * (0.5 + R()); this.bits.add({ x: p.x + Math.cos(a) * S.r * 0.6 * R(), y: p.z + p.h * (0.2 + 0.7 * R()), z: -(p.y + Math.sin(a) * S.r * 0.6 * R()), vx: vx * k + Math.cos(a) * o, vy: 1.6 + R() * (2.4 + sp * 0.1), vz: -(vy * k + Math.sin(a) * o), s: [w, w * (0.5 + R()), gl ? 0.012 : 0.05], c: lit ? N.map((x) => x * 3.5) : shell, a: gl && !lit ? 0.5 : 1, f: p.z }); }
  }
  // 유리벽이 깨짐: 화면 자리 P, 벽에서 나오는 쪽 n (게임 좌표 [x, y]), 세기 초속 m
  glass(x, y, z, nx, ny, v) { const n = Math.min(70, 14 + v * 2.2); for (let i = 0; i < n; i++) { const l = (R() - 0.5) * 3.4, h = R() ** 1.4 * 3.6, w = 0.10 + R() ** 2 * 0.5; this.bits.add({ x: x - ny * l + nx * 0.2, y: z + 0.2 + h, z: -(y + nx * l + ny * 0.2), vx: nx * (0.8 + R() * v * 0.22) + (R() - 0.5) * 2.5, vy: 0.5 + R() * 2.4, vz: -(ny * (0.8 + R() * v * 0.22) + (R() - 0.5) * 2.5), s: [w, w * (0.7 + R()), 0.012], c: [0.10, 0.14, 0.22], a: 0.5, f: z, life: 2.2 + R() * 2 }); } }
}
