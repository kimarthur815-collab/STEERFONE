// 도시 맵의 땅과 터널: 젖은 보도(타일·물웅덩이·불빛 번짐) · 내려가는 길 옹벽 · 네온 터널 안
import * as THREE from 'three';
import { CITY } from '../city.js';
import { AIR, CITY_GLSL } from './cityglass.js';
import { sampler } from './citygeo.js';
import { WET_GLSL, wetUniforms } from './cityroad.js';
import { ZONES, ZONE_GLSL, zoneAt } from './cityzone.js';

// ---------- 불빛 지도: 가게·간판·가로등 빛이 바닥에 번진 그림 (RGB) + 길까지 거리 m (A). 한 칸 2m. 둘째 그림은 가장 가까운 길의 구역 색 ----------
export const GLOW = { x0: -640, y0: -300, w: 1240, h: 720, c: 2 };
export function* bakeGlow(track, lights) {
  const { x0, y0, w, h, c } = GLOW, nx = w / c, ny = h / c, F = new Float32Array(nx * ny * 4), Z = new Uint8Array(nx * ny * 4); for (let i = 3; i < F.length; i += 4) F[i] = 60;
  for (let k = 0; k < track.count; k += 2) { if (k % 64 === 0) yield; if (track.bridge[k] || track.z[k] > CITY.street + 1.6) continue; const R = 42, X = track.x[k], Y = track.y[k]; for (let j = Math.max(0, Math.floor((Y - R - y0) / c)); j <= Math.min(ny - 1, (Y + R - y0) / c); j++) for (let i = Math.max(0, Math.floor((X - R - x0) / c)); i <= Math.min(nx - 1, (X + R - x0) / c); i++) { const d = Math.hypot(x0 + (i + 0.5) * c - X, y0 + (j + 0.5) * c - Y), q = (j * nx + i) * 4; if (d < F[q + 3]) { F[q + 3] = d; const w = ZONES[zoneAt(track.s[k])].wall[0]; for (let c = 0; c < 3; c++) Z[q + c] = w[c] * 255; } } }
  yield; let n = 0; for (const { x, y, r, R, col } of lights) { if (++n % 16 === 0) yield; for (let j = Math.max(0, Math.floor((y - R - y0) / c)); j <= Math.min(ny - 1, (y + R - y0) / c); j++) for (let i = Math.max(0, Math.floor((x - R - x0) / c)); i <= Math.min(nx - 1, (x + R - x0) / c); i++) { const d = Math.max(0, Math.hypot(x0 + (i + 0.5) * c - x, y0 + (j + 0.5) * c - y) - r), e = Math.max(0, 1 - d / (R - r)) ** 2, q = (j * nx + i) * 4; F[q] += col[0] * e; F[q + 1] += col[1] * e; F[q + 2] += col[2] * e; } } yield;
  const t = new THREE.DataTexture(Uint16Array.from(F, (v) => THREE.DataUtils.toHalfFloat(Math.min(v, 60))), nx, ny, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; const z = new THREE.DataTexture(Z, nx, ny); z.minFilter = z.magFilter = THREE.LinearFilter; z.needsUpdate = true; return [t, z];
}

const VERT = 'varying vec3 vW, vN; varying vec4 vR; uniform mat4 uReflM; void main() { vW = position; vN = normal; vR = uReflM * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }';
const FRAG = /* glsl */ `
${CITY_GLSL} ${WET_GLSL}
varying vec3 vN; uniform sampler2D uGlowC;
vec3 cars(float x, float y, vec2 f) { vec3 c = vec3(0.); for (int i = 0; i < 2; i++) { float s = i == 0 ? 1. : -1., l = bar(y - s * 2.3, 50., .5, f.y), u = x * s - uTime * 13., k = floor(u / 17.), q = fract(u / 17.) * 17.; c += (i == 0 ? vec3(1., .10, .08) : vec3(1., .92, .85)) * l * step(.35, h11(k + s * 9.)) * smoothstep(3.4, 2.6, q) * 2.4; } return c; }
void main() {
  vec3 V = vW - cameraPosition; float L = length(V); V /= L; vec2 p = vW.xz, f = fwidth(p); vec4 g = glowAt(p); float dr = g.a, near = smoothstep(46., 30., dr), n0 = texture2D(uNoise, p * .013).r;
  vec4 a = texture2D(uNoise, p * .017 + .2), b = texture2D(uNoise, p * .11 + .1), c = texture2D(uNoise, p * 1.7);
  // 보도 타일: 큰 판 안에 작은 판, 길 옆에는 노란 유도 줄과 파란 바닥 등
  float fd = fwidth(dr), T = 1.6, wet = smoothstep(.40, .66, a.r * .6 + b.r * .4), side = smoothstep(6.4, 6.9, dr) * smoothstep(13., 12.2, dr); vec2 tp = p / T, ti = floor(tp); ti.x += 0.; float seam = max(bar(p.x, T, .05, f.x), bar(p.y, T, .05, f.y)), tone = .75 + .5 * h12(ti);
  vec3 alb = mix(vec3(.026, .027, .034), vec3(.050, .050, .062), side) * tone * (.6 + .8 * c.a) * (1. - .55 * seam * near);
  float guide = bar(dr - 8.9, 50., .35, fd) * near; alb = mix(alb, vec3(.34, .22, .03) * (.6 + .4 * step(.5, fract((p.x + p.y) * 2.2))), guide * .8);
  float rough = mix(.66, .07, wet) + seam * .2; vec2 dn = (c.gb - .5) * mix(.040, .004, wet) + (b.gb - .5) * mix(.018, .004, wet);
  vec3 r = wetRefl(V, L, dn, rough, wet), E = vec3(.05, .045, .14) + g.rgb + lampPools(vW) * 4.; float up = clamp(-V.y, 0., 1.), F = mix(.06, .85, powp(max(1. - up, 0.), 3.4)) * mix(.45, 1., wet) * (1. - .5 * seam * near) * smoothstep(.6, .95, vN.y);
  float sh = carShade(vW); vec3 col = alb * E * (1. - F) * sh + r * F * mix(sh, 1., .35);
  col += texture2D(uGlowC, (vec2(p.x, -p.y) - uGlowR.xy) * uGlowR.zw).rgb * 4.5 * bar(dr - 7.1, 50., .07, fd) * near;
  // 멀리(고가에서 내려다보는 데): 길거리 불빛과 오가는 차
  float fa = (1. - near) * smoothstep(45., 120., L); if (fa > 0.) col += (cars(p.y, mod(p.x + 31., 62.) - 31., f.yx) + cars(p.x, mod(p.y + 24., 48.) - 24., f) + (mix(uAir[1], vec3(.7, .15, 1.), .35) * 2.2 * bar(p.x, 62., 9., f.x) * bar(p.y, 7., 2., f.y) + mix(uAir[0], vec3(.1, .35, 1.), .35) * 2.2 * bar(p.y, 48., 8., f.y) * bar(p.x, 9., 2.4, f.x)) * .16 * (.4 + n0)) * fa;
  gl_FragColor = vec4(cityFog(col, vW), 1.);
}`;

// 땅 그물: 땅 높이 그림(terrain)에서 평평한 데는 긴 띠로, 고가로 오르는 비탈은 칸대로. 내려가는 길 둘레는 뚜껑 띠가 덮음
export function groundMesh(track, T, U, mirror, lite = false) {
  const base = CITY.street - 0.3, P = [], N = [], I = [], X0 = T.x0, Y0 = T.y0, c = T.cell, X1 = X0 + (T.nx - 1) * c, Y1 = Y0 + (T.ny - 1) * c, h = (i, j) => T.h[j * T.nx + i], quad = (pts, n) => { const b = P.length / 3; for (const p of pts) { P.push(...p); N.push(...n); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const flat = (x0, y0, x1, y1) => quad([[x0, base, -y0], [x1, base, -y0], [x1, base, -y1], [x0, base, -y1]], [0, 1, 0]);
  for (let j = 0; j < T.ny - 1; j++) for (let i = 0; i < T.nx - 1; i++) {
    const lv = (k) => { const q = [h(k, j), h(k + 1, j), h(k + 1, j + 1), h(k, j + 1)]; return q.every((v) => Math.abs(v - base) < 0.03) ? 0 : q.some((v) => v < base - 0.03) ? -1 : 1; }, k0 = lv(i); if (k0 < 0) continue;
    if (k0 > 0) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [X0 + a * c, h(a, b), -(Y0 + b * c)]), u = [q[1][0] - q[0][0], q[1][1] - q[0][1], 0], v = [0, q[3][1] - q[0][1], q[3][2] - q[0][2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = -Math.hypot(...n); quad(q, n.map((x) => (x / l) * (n[1] / l > 0 ? 1 : -1))); continue; }
    let e = i; while (e + 1 < T.nx - 1 && lv(e + 1) === 0) e++; flat(X0 + i * c, Y0 + j * c, X0 + (e + 1) * c, Y0 + (j + 1) * c); i = e;
  }
  const B = 1500; flat(X0 - B, Y0 - B, X1 + B, Y0); flat(X0 - B, Y1, X1 + B, Y1 + B); flat(X0 - B, Y0, X0, Y1); flat(X1, Y0, X1 + B, Y1);
  // 갓길: 길 가장자리에서 보도로 내려가는 비탈, 내려가는 길·터널 위의 덮개
  const at = sampler(track), strip = (s0, s1, d0, d1, z0, z1, step = 3) => { const n = Math.max(1, Math.round((s1 - s0) / step)); for (let q = 0; q < n; q++) { const a = at(s0 + ((s1 - s0) * q) / n), b = at(s0 + ((s1 - s0) * (q + 1)) / n), V = (p, d, z) => [p.x - p.ty * d, z(p), -(p.y + p.tx * d)], pts = [V(a, d0, z0), V(b, d0, z0), V(b, d1, z1), V(a, d1, z1)]; quad(pts, [0, 1, 0]); } };
  const L = track.length, runs = (ok) => { const out = []; let a = -1; for (let s = 0; s <= L; s += 1) { const k = s < L && ok(track.z[Math.round(s / track.seg) % track.count], s); if (k && a < 0) a = s; if (!k && a >= 0) { out.push([a, s]); a = -1; } } return out; }, [d0, d1] = track.decks[0];
  for (const [a, b] of runs((z, s) => z > CITY.street - 0.35 && (s < d0 || s > d1))) for (const e of [1, -1]) strip(a, b, e * (track.wallHalf + 0.3), e * (track.wallHalf + 2.8), (p) => p.z - 0.02, (p) => Math.max(base + 0.01, p.z - 0.3 - Math.max(0, p.z - CITY.street) * 0.05));
  const low = runs((z) => z < CITY.street - 0.35), [t0, t1] = track.tunnel; for (const [a, b] of low) for (const e of [1, -1]) strip(a, b, e * (CITY.tunnel.wall + 0.25), e * 19.25, () => base + 0.02, () => base + 0.02); strip(t0, t1, -CITY.tunnel.wall - 0.3, CITY.tunnel.wall + 0.3, () => base + 0.02, () => base + 0.02);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: { ...(mirror && { MIRROR: 1 }), ...(lite && { LOW: 1 }) }, uniforms: { uAir: AIR, uGlowC: U.uGlowC, ...wetUniforms(U) }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = 3; m.userData.low = low; return m; // (그리는 차례: 탈것 → 길 → 건물 → 땅 — 가려질 데를 안 칠함. 사용자 PC에서 한 장 3ms쯤 아낌)
}

// ---------- 터널 안과 옹벽 ----------
const TUN_VERT = 'attribute vec3 aT; varying vec3 vW, vN, vT; void main() { vW = position; vN = normal; vT = aT; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }';
const TUN_FRAG = /* glsl */ `
${CITY_GLSL} ${ZONE_GLSL}
uniform samplerCube uEnv; uniform sampler2D uNoise; uniform float uEnvK, uTime; uniform vec2 uTun; varying vec3 vW, vN, vT; // vT: s · 벽을 따라 바닥에서 올라간 m (양쪽 다 0부터, 가운데가 가장 큼) · 1 터널 / 0 옹벽
// 물고기 떼: 줄마다 다른 빠르기로 앞뒤로 헤엄침
vec3 fishes(vec2 p, float t, float fw) {
  vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { float fi = float(i), sz = 1. + .5 * fi, dir = i == 1 ? -1. : 1., row = 1.9 * sz, x = p.x * dir - t * (3.4 - .55 * fi) + fi * 7., r = floor(p.y / row), y = p.y - (r + .5) * row; x += r * 5.3; float L = 4.6 * sz, k = floor(x / L), h = h12(vec2(k, r) + fi * 11.); if (h < .42) continue; vec2 q = vec2(x - (k + .5) * L, y + .28 * sz * sin(t * .8 + h * 20.) + (h - .7) * .5) / (sz * .62); q.y += .12 * sin(q.x * 3. - t * 7. + h * 9.) * smoothstep(.6, -1.2, q.x);
    float u = q.x - .05, hh = .36 * sqrt(max(0., 1. - (u > 0. ? u * u / .55 : powp(-u / .92, 1.7)))), body = max(abs(q.y) - hh - .015, abs(u + .1) - .84), tl = max(abs(q.y) - .06 - (-.74 - q.x) * .75, max(q.x + .70, -q.x - 1.24)), nt = abs(q.y) - (-.96 - q.x) * 1.25, fin = max(q.y - hh - .20 * max(0., 1. - abs(q.x - .02) / .40), max(-q.y, abs(q.x - .02) - .40)), d = min(min(body, max(tl, -nt)), fin), a = fw / (sz * .62) + .012;
    vec3 k3 = h < .58 ? vec3(1., .34, .05) : h < .72 ? vec3(1., .78, .12) : h < .86 ? vec3(1., .10, .40) : vec3(.10, .75, 1.), kk = k3 * (.55 + .7 * smoothstep(-.3, .3, q.y)); float bd = abs(fract((q.x + .62) / .44) - .5) * .44; if (h < .58) kk = mix(kk, vec3(1., .96, .9) * 1.1, step(.135, bd) * step(q.x, .5) * step(-.74, q.x)); else kk *= .75 + .5 * step(.5, fract(q.x * 3.2 + abs(q.y)));
    kk = mix(kk, vec3(.01), smoothstep(.06, .04, length(q - vec2(.48, .07)))); c = mix(c, kk * (1. - .15 * fi), smoothstep(a, -a, d)); c += k3 * .08 * smoothstep(.35, 0., max(d, 0.)); } return c; }
// 고래 한 마리가 천천히 지나감
float whale(vec2 p, float t) { float x = p.x - mod(t * 3.2, 150.) + 40.; vec2 q = vec2(x, p.y + .35 * sin(t * .5)); q.y += .5 * sin(q.x * .32 - t * 1.1) * smoothstep(2., -9., q.x); float w = smoothstep(-9.5, 1., q.x) * sqrt(max(0., 1. - powp(max(q.x - 1., 0.) / 5., 2.))), b = abs(q.y) - 1.75 * w, t2 = max(abs(abs(q.y) - .1 - (-q.x - 8.4) * .85) - .34, max(-q.x - 11., q.x + 8.4)), f = max(abs(q.x + q.y * 1.1 - 1.4) - .55, max(-q.y - 3.4, q.y + .8)); return min(max(b, abs(q.x + 2.) - 8.), min(t2, f)); }
void main() {
  vec3 V = vW - cameraPosition; float L = length(V); V /= L; vec3 N = normalize(vN); if (dot(N, V) > 0.) N = -N; vec3 R = reflect(V, N); vec2 f = fwidth(vT.xy); float s = vT.x, h = vT.y, in1 = vT.z, cs = max(-dot(V, N), 0.), ds = (fract(s / 8.) - .5) * 8., pk = (s - uTun.x) / (uTun.y - uTun.x);
  // 색: 들어가는 주황에서 나가는 초록까지. 세 토막: 물결 화면 → 수족관 → 빛줄기
  vec3 rc = in1 > .5 ? tunCol(pk + .05 * sin(floor(s / 8.) * .9 + uTime * .8)) : zoneA(s); float aq = in1 * smoothstep(.335, .345, pk) * smoothstep(.675, .665, pk), wp = in1 * smoothstep(.70, .74, pk);
  float seam = max(bar(s, 2., .035, f.x), bar(h, 1.25, .035, f.y)), nz = texture2D(uNoise, vec2(s, h) * .21).r; vec2 cell = floor(vec2(s / 2., h / 1.25)); float gloss = step(.35, h12(cell));
  vec3 alb = mix(vec3(.040, .043, .058), vec3(.085, .088, .110), h12(cell + 5.)) * (.7 + .5 * nz), E = vec3(.02, .02, .06) + rc * (2.0 * exp(-(4. - abs(ds)) * .9) + .20) * in1;
  // 반사: 뒤로 이어지는 빛 고리가 타일에 비침 (고리는 8m마다 — 반사 방향으로 s를 따라가 봄)
  vec3 Td = normalize(vec3(-N.z, 0., N.x)); float ry = R.y, along = dot(R, Td), q = 0.; if (in1 > .5) { float hit = s + along * 9. / max(length(vec2(dot(R, N), ry)), .25), w = .35 + .5 * abs(along); q = bar(hit + 4., 8., .9, w + f.x * 3.); }
  float F = .06 + .8 * powp(1. - cs, 4.); vec3 col = alb * E * (1. - .6 * seam) + (rc * q * 3.2 + min(textureLod(uEnv, R, 3.).rgb, 5.) * uEnvK * (1. - in1 * .8)) * F * mix(.35, 1., gloss) * (1. - seam);
  // 옆 빛 줄 셋: 달리는 쪽과 반대로 흐르는 빛
  if (aq < .5) for (int i = 0; i < 3; i++) { float y = 1.35 + float(i) * .55, on = bar(h - y, 50., .07, f.y), fl = smoothstep(.55, 1., fract(s / (26. + float(i) * 9.) + uTime * (.9 + float(i) * .3) + float(i) * .37)); vec3 c = i == 0 ? rc : i == 1 ? mix(rc, vec3(1.), .55) : in1 > .5 ? tunCol(pk + .16) : zoneB(s); col += c * on * (1.2 + 7. * fl) + c * .05 * exp(-abs(h - y) * 5.) * (1. + 3. * fl); }
  if (in1 > .5) {
    vec2 dt = fract(vec2(s, h) / .09) - .5; float led = mix(1.25 * smoothstep(.5, .3, length(dt)), .8, smoothstep(.02, .07, max(f.x, f.y)));
    if (aq > .5) { // 수족관: 벽 전체가 물속 화면
      float up = smoothstep(.8, 9.5, h); vec2 p = vec2(s, h); float nl = max(0., log2(max(f.x, f.y) * 21. + 1e-4)), n1 = textureLod(uNoise, p * vec2(.060, .085) + vec2(uTime * .012, uTime * .006), nl).g, n2 = textureLod(uNoise, p * vec2(.066, .078) - vec2(uTime * .010, -.4), nl).b, ca = powp(max(0., 1. - abs(n1 - n2) * 3.4), 7.);
      vec3 c = mix(vec3(.004, .030, .11), vec3(.010, .20, .40), up) + vec3(.10, .55, .75) * ca * (.12 + .75 * up) + vec3(.05, .30, .45) * smoothstep(.72, .9, sin(s * .23 + h * .16 + .6 * sin(uTime * .21)) * .5 + .5) * up * .7;
      float wd = whale(vec2(s - uTun.x - 80., h - 6.3), uTime); c = mix(c, vec3(.012, .05, .13) + vec3(.05, .22, .34) * smoothstep(-.9, 0., wd) + vec3(.10, .55, .75) * ca * .25, smoothstep(.06, -.06, wd)); c += vec3(.12, .6, .9) * .35 * smoothstep(.25, .0, abs(wd));
      vec3 fs = fishes(vec2(s, h - .4), uTime, max(f.x, f.y)) * step(1.1, h) * smoothstep(9.6, 8.2, h); c = mix(c, fs, smoothstep(.10, .30, max(fs.r, max(fs.g, fs.b)))) + fs * .15;
      for (int i = 0; i < 2; i++) { vec2 g = vec2(1.7, 2.6) * (1. + .6 * float(i)), u = p - vec2(.2 * sin(uTime * 1.3 + p.y), uTime * (1.1 + .5 * float(i))), k = floor(u / g), e = (fract(u / g) - .5) * g; float hb = h12(k + float(i) * 7.), r = length(e - (h22(k) - .5) * g * .6); c += vec3(.35, .85, 1.) * smoothstep(.03, .0, abs(r - .05 - .10 * hb)) * step(.72, hb) * .8; } // 거품
      col = mix(col * .2, c * 1.55 * led, step(.95, h) * (1. - .92 * bar(s + 4., 8., .5, f.x))); col += rc * 3.2 * bar(h - .95, 50., .05, f.y);
    } else if (wp > 0.) { // 빛줄기: 벽을 따라 뒤로 쏟아지는 가는 빛
      vec3 c = vec3(0.); for (int i = 0; i < 3; i++) { float n = 2.6 + float(i) * 1.7, r = floor(h * n), a = h12(vec2(r, float(i) * 9. + 3.)), v = fract(s * (.012 + .010 * a) + uTime * (.75 + .8 * a) + a * 7.), y = abs(fract(h * n) - .5); c += mix(tunCol(pk + (a - .5) * .4), vec3(1.), a * a * .5) * powp(v, 9.) * smoothstep(.42, .1, y) * step(.35, a) * step(2.9, h); } col += c * 3.2 * wp;
    } else { // 물결 화면: 48m마다 긴 띠, 꺾쇠가 앞으로 흐름
      float P = 30., x = (fract(s / P + .1) - .5) * P, m = step(abs(x), 13.4) * step(3.05, h) * step(h, 5.6), y = (h - 3.05) / 2.55; if (m > .5) { float t = uTime * .6 + floor(s / P) * 3., w = sin(x * .5 + t * 2.) * .5 + sin(x * .23 - t * 1.3 + y * 3.) * .5; vec3 c = mix(tunCol(pk + .3) * .5, tunCol(pk - .05), .5 + .5 * w); c *= .35 + 1.5 * smoothstep(.12, .0, abs(fract(y * 2. + w * .5 + t * .3) - .5)); float ch = abs(fract((x + abs(y - .5) * 2.2 - uTime * 7.) / 5.2) - .5); c = mix(c, vec3(1., .95, .9) * 1.6, smoothstep(.10, .07, ch) * step(abs(y - .5), .36)); col = c * 1.5 * led; }
    }
  }
  gl_FragColor = vec4(cityFog(col, vW), 1.);
}`;
export function tunnelMesh(track, U, low) {
  const G = new THREE.Group(), at = sampler(track), [t0, t1] = track.tunnel, W = CITY.tunnel.wall, P = [], N = [], K = [], I = [], M = 22;
  const mesh = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uAir: AIR, uEnv: U.uEnv, uEnvK: U.uEnvK, uNoise: U.uNoise, uTime: U.uTime, uTun: U.uTun }, vertexShader: TUN_VERT, fragmentShader: TUN_FRAG, side: THREE.DoubleSide })); g.computeBoundingSphere(); G.add(m); };
  // 둥근 굴: 단면이 천장 높이에 맞춰 변함
  const n = Math.round((t1 - t0) / 2), prof = (hh) => Array.from({ length: M + 1 }, (_, j) => { const a = (j / M) * Math.PI, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** (2 / 3.4) * W, Math.abs(s) ** (2 / 2.5) * (hh + 0.35) - 0.35]; });
  for (let i = 0; i <= n; i++) { const s = t0 + ((t1 - t0) * i) / n, p = at(s), Q = prof(CITY.roof - p.z); let len = [0]; for (let j = 1; j <= M; j++) len.push(len[j - 1] + Math.hypot(Q[j][0] - Q[j - 1][0], Q[j][1] - Q[j - 1][1])); for (let j = 0; j <= M; j++) { const [d, z] = Q[j], a = Q[Math.max(0, j - 1)], b = Q[Math.min(M, j + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nd = -dz / l, nz = dx / l; P.push(p.x - p.ty * d, p.z + z, -(p.y + p.tx * d)); N.push(-p.ty * nd, nz, -p.tx * nd); K.push(s, Math.min(len[j], len[M] - len[j]), 1); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  // 내려가는 길 옹벽: 안쪽 면 · 난간 윗면 · 바깥 면
  const top = CITY.street + 0.75; for (const [a, b] of low) for (const [s0, s1] of [[a, Math.min(b, t0)], [Math.max(a, t1), b]]) { if (s1 - s0 < 2) continue; const m = Math.round((s1 - s0) / 2); for (const e of [1, -1]) { const F = [[W, -0.35, W, 'top', -1, 0], [W, 'top', W + 0.35, 'top', 0, 1], [W + 0.35, 'top', W + 0.35, 'base', 1, 0]]; for (const [d0, z0, d1, z1, nd, nz] of F) { const b0 = P.length / 3; for (let i = 0; i <= m; i++) { const p = at(s0 + ((s1 - s0) * i) / m), Z = (z) => (z === 'top' ? top : z === 'base' ? CITY.street - 0.35 : p.z + z); for (const [d, z] of [[d0, Z(z0)], [d1, Z(z1)]]) { P.push(p.x - p.ty * d * e, z, -(p.y + p.tx * d * e)); N.push(-p.ty * nd * e, nz, -p.tx * nd * e); K.push(s0 + ((s1 - s0) * i) / m, z0 === -0.35 ? z - p.z : 0.4, 0); } } for (let i = 0; i < m; i++) { const q = b0 + i * 2; I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } } } }
  mesh(); return G;
}
