// 도시 맵 화면: 휘고 비틀린 유리 빌딩 숲 + 젖은 길 + 휘어진 전광판 + 밤하늘 (2026-12-22, 사용자가 준 사진 분위기 → "너무 네모네모야" · "디테일 살려")
import * as THREE from 'three';
import { CITY } from '../city.js';
import { CITY_GLSL, CityTowers, instanced } from './cityglass.js';
import { LOOK, cityScene } from './cityplan.js';
import { CityLife } from './citylife.js';
import { groundMesh, tunnelMesh, bakeGlow, GLOW } from './cityground.js';
import { buildTerrain } from '../terrain.js';
import { roadMesh, noiseTex, ribbon, wallMaterial, deckProf, CityRail, Mirror, noLamps } from './cityroad.js';

// ---------- 전광판: 휘어지고 모서리가 둥근 화면. 깨진 수정 조각이 터지는 그림 + 이 게임 탈것 (uAd) ----------
const AD_VERT = 'attribute vec3 iPos; attribute vec4 iSize; attribute vec3 iK; varying vec3 vW; varying vec2 vUv, vS; flat varying vec2 vK; void main() { float c = cos(iSize.z), s = sin(iSize.z), b = iSize.w, w = iSize.x * (1. + iK.z * .05), h = iSize.y + iK.z * iSize.x * .05, x = position.x, side = abs(b) > .01 ? sin(x * b) / b : x, back = abs(b) > .01 ? (cos(x * b) - 1.) / b : 0.; vUv = uv; vS = vec2(w, h); vK = iK.xy; vW = iPos + vec3(-s, 0., -c) * side * w + vec3(c, 0., -s) * (back * w - iK.z * .35) + vec3(0., position.y * h, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }';
const AD_FRAG = `${CITY_GLSL} uniform sampler2D uAd; uniform float uTime; varying vec3 vW; varying vec2 vUv, vS; flat varying vec2 vK;
void main() {
  vec2 e = abs(vUv - .5) * vS - vS * .5 + .9; float sd = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - .9, aw = fwidth(sd); if (sd > 0.) discard;
#ifdef CASE
  gl_FragColor = vec4(cityFog(vec3(.010, .011, .020) + vec3(.02, .03, .09) * smoothstep(-.5, 0., sd), vW), 1.); return;
#endif
  if (!gl_FrontFacing) { gl_FragColor = vec4(cityFog(vec3(.008, .009, .016) * (1. + bar(vUv.x * vS.x, 1.2, .1, .05)), vW), 1.); return; }
  vec2 p = (vUv - .5) * vS / min(vS.x, vS.y), q = p; float t = uTime * .25 + vK.x * 40., k = vK.x; vec2 ce = vec2(.12 * sin(t), .10 * cos(t * .7)); vec3 c;
  // 가운데에서 터져 나오는 수정 조각: 길쭉한 마름모, 한쪽 면은 밝고 한쪽은 어두움
  vec3 A = vK.y > 1.5 && vK.y < 3.5 ? vec3(.05, .34, 1.) : vK.y > 4.5 ? vec3(.02, .8, .9) : vec3(1., .05, .74), B = vK.y > 1.5 ? vec3(.36, .08, 1.) : vec3(.30, .04, 1.); vec2 w = p - ce; float r = length(w), ad = step(vK.y, .5) + step(2.5, vK.y) * step(vK.y, 3.5);
  if (vK.y < 3.5) {
    float gr = smoothstep(1.1, .0, r); c = mix(B * .05, A * .20, smoothstep(-.9, .8, p.y + .5 * p.x + .2 * sin(t))) + mix(A, vec3(1., .7, 1.), .25) * .75 * gr * gr * gr; vec2 dd = w * mat2(.8, .6, -.6, .8) * 7.; c += A * .10 * step(.93, h12(floor(dd))) ;
    for (int i = 0; i < 34; i++) { // 뒤의 큰 조각부터 앞의 작은 조각까지
      float h = float(i) + floor(k * 97.) * 34., z = float(i) / 34., a = 2.39996 * float(i) + 6.2832 * k + .10 * sin(uTime * .3 + z * 9.), h1 = h11(h * 3.7 + 2.), h2 = h11(h * 5.1 + 9.), len = mix(.62, .10, z) * mix(.6, 1.2, h1), rad = len * .42 + mix(.10, .52, h2 * z) + .02 * sin(uTime * .8 + h * 2.), wd = len * mix(.09, .24, h2); vec2 u = vec2(cos(a), sin(a)); float x = dot(w, u) - rad, y = dot(w, vec2(-u.y, u.x)) + x * (h1 - .5) * .22, m = abs(y) / wd + (x > 0. ? x / len : -x / (len * .5));
      if (m < 1.) { float h3 = h11(h * 9.7); vec3 K = h3 < .30 ? B * .10 : h3 < .62 ? mix(A, B, h1) * .8 : h3 < .86 ? mix(A, vec3(1., .85, 1.), .55) : vec3(1., .95, 1.); c = K * (y > 0. ? 1.15 : .34) * (1.25 - .95 * clamp(x / len + .3, 0., 1.)) + mix(A, vec3(1.), .6) * smoothstep(.88, 1., m) * .55; }
    }
  } else if (vK.y < 4.5) { // 고리 두른 행성과 별
    c = mix(vec3(.02, .015, .10), vec3(.10, .02, .16), vUv.y); vec2 g = floor(p * 22.); c += vec3(.8, .9, 1.) * step(.965, h12(g)) * smoothstep(.35, .1, length(fract(p * 22.) - .5)) * (.5 + .5 * sin(uTime * 2. + h12(g + 3.) * 30.)); float R = .30, z = sqrt(max(0., R * R - dot(p, p))), l = clamp(dot(vec3(p, z) / R, normalize(vec3(-.6, .5, .5))), 0., 1.); float bnd = .5 + .5 * sin((p.y + .06 * sin(p.x * 9. + t)) * 46.);
    vec2 o = mat2(.94, -.34, .34, .94) * p; o.y *= 3.6; float rr = length(o), ring = smoothstep(.40, .42, rr) * smoothstep(.62, .60, rr) * (.55 + .45 * sin(rr * 150.)); if (dot(p, p) < R * R) c = mix(vec3(1., .16, .55), vec3(.35, .12, 1.), bnd) * (l * 1.3 + .05); c = mix(c, vec3(.35, .75, 1.) * 1.3, ring * (o.y < 0. || dot(p, p) > R * R ? .9 : 0.));
  } else { // 소리 막대와 물결
    c = mix(vec3(.01, .02, .07), vec3(.02, .10, .16), vUv.y); float n = 18., i = floor(vUv.x * n), hh = .12 + .62 * abs(sin(i * 1.7 + uTime * 1.3) * sin(i * .6 - uTime * .9)), fx = abs(fract(vUv.x * n) - .5); float on = step(vUv.y, hh) * step(fx, .36) * step(.22, fract(vUv.y * 34.)); c += mix(vec3(.05, .7, 1.), vec3(1., .08, .7), vUv.y / .75) * on * 1.4; for (int j = 0; j < 3; j++) { float y = .84 + .05 * sin(vUv.x * 9. + uTime * (1. + float(j) * .3) + float(j) * 2.); c += vec3(.5, .3, 1.) * smoothstep(.012, .0, abs(vUv.y - y)); }
  }
  if (ad > .5) { vec2 u = vec2(q.x * .98 + .5, q.y * .98 + .5); vec4 a = texture2D(uAd, u); if (u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) c = mix(c, a.rgb * 1.7, a.a); }
  // 가로로 지나가는 빛 · 점 격자 · 테두리
  float sw = (vUv.y - fract(uTime * .13 + k)) * 14.; c *= 1. + .5 * exp(-sw * sw); vec2 dt = vUv * vS / .11, fw = fwidth(dt); c *= mix(1., .55 + .9 * smoothstep(.55, .25, length(fract(dt) - .5)), 1. - smoothstep(.25, .8, max(fw.x, fw.y)));
  c = mix(c * 1.7, A * 4.2, smoothstep(-.12 - aw, -.12 + aw, sd));
  gl_FragColor = vec4(cityFog(c, vW), 1.); }`;
function boards(list, U) {
  const G = new THREE.Group(), base = new THREE.PlaneGeometry(1, 1, 24, 1);
  for (const k of [1, 0]) { const g = instanced(base, list, [['iPos', 3, (b) => [b.x, b.z, -b.y]], ['iSize', 4, (b) => [b.w, b.h, b.a, b.bend || 0]], ['iK', 3, (b) => [b.k, b.t, k]]]), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: k ? { CASE: 1 } : {}, uniforms: { uAd: U.uAd, uTime: U.uTime }, vertexShader: AD_VERT, fragmentShader: AD_FRAG, side: THREE.DoubleSide })); m.frustumCulled = false; G.add(m); } return G;
}

// ---------- 밤하늘 ----------
export function citySky(U) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uNoise: U.uNoise, uTime: U.uTime },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position.z = gl_Position.w * .99999; }',
    fragmentShader: `${CITY_GLSL} uniform sampler2D uNoise; uniform float uTime; varying vec3 vD;
float cloud(vec2 p) { return texture2D(uNoise, p).r * .55 + texture2D(uNoise, p * 2.3 + .4).g * .28 + texture2D(uNoise, p * 5.1 + .7).b * .17; }
void main() { vec3 d = normalize(vD); vec3 c = nightAir(d); float y = max(d.y, .02); vec2 p = d.xz / (y + .20) * .10 + vec2(uTime * .0009, uTime * .0004); float a = cloud(p), b = cloud(p + vec2(.012, .02)), cl = smoothstep(.40, .74, a) * smoothstep(.0, .14, d.y), rim = clamp((a - b) * 5., 0., 1.);
  c = mix(c, mix(vec3(.052, .020, .115), vec3(.016, .024, .085), smoothstep(.08, .75, d.y)) * (.55 + 1.5 * smoothstep(.5, .9, a)), cl * .85) + cl * rim * mix(vec3(.16, .05, .30), vec3(.05, .08, .26), smoothstep(.1, .7, d.y)) * .8; gl_FragColor = vec4(c, 1.); }` }));
  m.frustumCulled = false; m.renderOrder = 900; return m;
}
export { LOOK };
// ---------- 전부 모으기 ----------
// opt: { scene 게임 장면 (없으면 혼자 쓰는 새 장면), mirror 젖은 길 거울 (약한 기기는 끔), top 자세함 2·1, low 방 계산 없이 }
export class CityView {
  constructor(track, renderer, { scene = null, terrain = null, lamps = null, mirror = true, top = 2, low = false, lod, bytes = false, life = {} } = {}) {
    const U = (this.U = { uEnv: { value: null }, uEnvK: { value: 0 }, uMir: { value: null }, uMirK: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uRefl: { value: null }, uReflP: { value: new THREE.Vector4(0, 1, 0, -1e6) }, uGlow: { value: null }, uGlowR: { value: new THREE.Vector4(GLOW.x0, GLOW.y0, 1 / GLOW.w, 1 / GLOW.h) }, uReflM: { value: new THREE.Matrix4() }, uNoise: { value: noiseTex() }, uTime: { value: 0 }, uAd: { value: null }, uRain: { value: 0 }, uMirF: { value: 0 }, uHit: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uHitN: { value: 0 }, lamps: lamps || noLamps() });
    this.track = track; this.renderer = renderer; this.scene = scene || new THREE.Scene(); const S = (this.group = new THREE.Group()), D = cityScene(track), O = LOOK.over, [d0, d1] = track.decks[0]; this.scene.add(S); this.data = D;
    this.towers = new CityTowers(D.list, U, { top, low, lod }); U.uGlow.value = bakeGlow(track, D.lights); this.ground = groundMesh(track, terrain || buildTerrain(track, track.terrainOpts), U, mirror); S.add(citySky(U), this.ground, tunnelMesh(track, U, this.ground.userData.low), this.towers.mesh, boards(D.ads, U));
    this.road = roadMesh(track, 0, track.length, U, mirror); S.add(this.road);
    const mat = wallMaterial(U), add = (g) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; S.add(m); return m; }, W = track.wallHalf; add(ribbon(track, d0 - 8, d1 + 8, deckProf(W + 0.5), { step: 3 }));
    this.rails = new CityRail(track, U, track.rails || null, { fine: !low }); S.add(this.rails.group);
    // 왼쪽 머리 위 고가: 처음과 끝은 옆으로 벌어져 나감
    const w = O.half, off = (s) => { const k = Math.min(1, Math.max(0, (s - O.s[1] + 90) / 90)), j = Math.min(1, Math.max(0, (O.s[0] + 70 - s) / 70)); return [O.d + 26 * k * k + 18 * j * j, O.up + 7 * k * k]; }, wall = (e) => [[w - 0.1, 0.02], [w - 0.05, 0.5], [w + 0.02, 0.86], [w + 0.12, 0.95], [w + 0.22, 0.86], [w + 0.27, 0.5], [w + 0.24, 0]].map(([x, z]) => [x * e, z, 1]), tube = (d, z, r, p) => Array.from({ length: 6 }, (_, i) => [d + r * Math.cos((i / 5) * Math.PI * 2), z + r * Math.sin((i / 5) * Math.PI * 2), p]);
    add(ribbon(track, O.s[0], O.s[1], deckProf(w + 0.2, 1.5), { step: 3, off })); for (const [d, z, r, p] of [[-2.5, -1.35, 0.16, 3], [-2.95, -1.25, 0.09, 3], [2.4, -1.4, 0.12, 3], [-1.3, -1.62, 0.05, 4], [1.3, -1.62, 0.05, 5]]) add(ribbon(track, O.s[0], O.s[1], tube(d, z, r, p), { step: 4, off })); for (const e of [1, -1]) { add(ribbon(track, O.s[0], O.s[1], wall(e), { step: 3, off })); add(ribbon(track, O.s[0], O.s[1], tube(e * (w + 0.34), 0.42, 0.07, 4), { step: 3, off })); add(ribbon(track, O.s[0], O.s[1], tube(e * (w + 0.1), 1.3, 0.04, 3), { step: 3, off })); add(ribbon(track, O.s[0], O.s[1], tube(e * (w + 0.12), 1.0, 0.035, 5), { step: 3, off })); }
    this.mirror = mirror ? new Mirror(U, bytes) : null; this.bytes = bytes; this.heroX = LOOK.hero.x;
    this.life = new CityLife(this, life); S.add(this.life.group); this.ready = this.life.ready;
  }
  update(dt, cam) { this.U.uTime.value += dt; this.towers.update(cam); this.life.update(dt, cam); }
  // 둘레 비침: 코스 위치 s에서 찍은 상자 그림 (유리·쇠·탈것이 같이 씀). bounce 2면 한 번 더 찍어 유리 속 유리까지. bytes: 반정밀 밉맵을 못 만드는 폰
  capture(size = 256, s = 1490, bounce = 2, up = 5) {
    const i = Math.round(s / this.track.seg) % this.track.count, make = (n) => new THREE.WebGLCubeRenderTarget(n, { type: this.bytes ? THREE.UnsignedByteType : THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), p = new THREE.Vector3(this.track.x[i], this.track.z[i] + up, -this.track.y[i]), U = this.U, was = [U.uEnv.value, U.uEnvK.value]; let last = null;
    this.road.visible = this.ground.visible = this.life.group.visible = false; this.towers.update(p); U.uEnvK.value = 0;
    for (let b = 0; b < bounce; b++) { const t = make(size), c = new THREE.CubeCamera(0.5, 3000, t); c.position.copy(p); c.update(this.renderer, this.scene); if (last) last.dispose(); last = t; U.uEnv.value = t.texture; U.uEnvK.value = 1; }
    this.road.visible = this.ground.visible = this.life.group.visible = true; if (was[0]) { U.uEnv.value = was[0]; U.uEnvK.value = was[1]; } return last.texture;
  }
  // 젖은 길에 비친 화면: 길 평면에 맞춰 (at: 탈것 { x, y, z } 게임 좌표 — 길 위면 조금 앞의 길 기울기, 길 밖이면 평평한 땅)
  reflect(camera, at) {
    if (!this.mirror) return; const t = this.track, q = t.closest(at.x, at.y, this._h ?? -1, at.z, this._q || (this._q = {})), n = this._n || (this._n = new THREE.Vector3()), p = this._p || (this._p = new THREE.Vector3()); this._h = q.i;
    if (Math.abs(q.d) < t.wallHalf + 2) { const i = (q.i + Math.round(7 / t.seg)) % t.count; n.set(-t.tx[i] * t.gz[i], 1, t.ty[i] * t.gz[i]).normalize(); p.set(t.x[i], t.z[i], -t.y[i]); } else { n.set(0, 1, 0); p.set(at.x, CITY.street - 0.3, -at.y); }
    const k = this.U.uMirK.value; this.road.visible = this.ground.visible = false; this.U.uMirK.value = 0; this.mirror.render(this.renderer, this.scene, camera, p, n); this.road.visible = this.ground.visible = true; this.U.uMirK.value = k;
  }
}
