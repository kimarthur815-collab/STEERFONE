// 도시 맵 화면: 유리 빌딩 숲 + 젖은 고가도로 + 전광판 + 밤하늘 (2026-12-22 첫 조각: 고가 구간만. 사용자가 준 사진 분위기)
import * as THREE from 'three';
import { CITY, cityLayout } from '../city.js';
import { CITY_GLSL, glassTowers, instanced } from './cityglass.js';
import { cityRoad, noiseTex, ribbon, wallMaterial, Mirror } from './cityroad.js';

// 전부 임시값
export const LOOK = {
  run: [985, 1800], // 화면에 만드는 길 (고가)
  hero: { x: -108.4, y0: 132, y1: -38, d: 38, h: 74, z: 20.5 }, // 길 바로 오른쪽 긴 유리 건물: 앞면 x · 남북 끝 · 깊이 · 키 · 바닥 높이 (큰길 위에 떠 있음)
  over: { s: [1372, 1660], d: 17.5, up: 8.2, half: 4.6 }, // 왼쪽 머리 위 고가: 구간 · 길에서 옆으로 · 위로 · 반폭 m
  bridges: [[1105, 12.5], [1318, 13.5], [1572, 12]], // 길을 건너는 구름다리: s · 길에서 위로 m
  ghost: { behind: 3, fwd: 9.5, up: 1.75, k: 2.1 }, // 유리에 비친 탈것: 진짜 거울 자리(왼쪽 앞에선 난간에 가려 안 보임)보다 앞·위로 당겨 보이게
  rings: [[-72, -330, 34, 205], [-205, 262, 30, 190], [30, 420, 36, 240]], // 고리 달린 둥근 탑: x · y · 지름 · 키
};
const LED = [[0.07, 0.3, 1], [0.05, 0.62, 1], [0.42, 0.1, 1], [1, 0.07, 0.62]], led = (k) => LED[k < 0.42 ? 0 : k < 0.62 ? 1 : k < 0.86 ? 2 : 3];

// ---------- 쇠붙이·LED 막대 (상자 하나로 다 그림): { x, y, z, w(옆), h, d(앞뒤), a, e:[r,g,b] 빛 } ----------
const TRIM_VERT = 'attribute vec3 iPos, iE; attribute vec4 iSize; varying vec3 vW, vN, vE; void main() { vec3 l = position * vec3(iSize.z, iSize.y, iSize.x); float c = cos(iSize.w), s = sin(iSize.w); mat3 R = mat3(c, 0., -s, 0., 1., 0., s, 0., c); vW = iPos + R * l; vN = R * normal; vE = iE; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }';
const TRIM_FRAG = `${CITY_GLSL} uniform samplerCube uEnv; uniform float uEnvK; varying vec3 vW, vN, vE;
void main() { vec3 V = normalize(vW - cameraPosition), N = normalize(vN); float F = .12 + .88 * pow(clamp(1. + dot(V, N), 0., 1.), 4.);
  vec3 c = dot(vE, vE) > 0. ? vE : vec3(.006, .007, .013) + min(textureLod(uEnv, reflect(V, N), 3.).rgb, 3.) * uEnvK * F * .6; gl_FragColor = vec4(cityFog(c, vW), 1.); }`;
function trims(list, U) {
  const g = instanced(new THREE.BoxGeometry(1, 1, 1), list, [['iPos', 3, (b) => [b.x, b.z, -b.y]], ['iSize', 4, (b) => [b.w, b.h, b.d, b.a || 0]], ['iE', 3, (b) => b.e || [0, 0, 0]]]);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uEnv: U.uEnv, uEnvK: U.uEnvK }, vertexShader: TRIM_VERT, fragmentShader: TRIM_FRAG })); m.frustumCulled = false; return m;
}

// ---------- 전광판: 깨진 수정 조각이 터지는 그림 + 이 게임 탈것 (uAd) ----------
const AD_VERT = 'attribute vec3 iPos; attribute vec4 iSize; attribute vec2 iK; varying vec3 vW; varying vec2 vUv, vS; flat varying vec2 vK; void main() { float c = cos(iSize.z), s = sin(iSize.z); vUv = uv; vS = iSize.xy; vK = iK; vW = iPos + vec3(-s, 0., -c) * position.x * iSize.x + vec3(0., position.y * iSize.y, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }';
const AD_FRAG = `${CITY_GLSL} uniform sampler2D uAd; uniform float uTime; varying vec3 vW; varying vec2 vUv, vS; flat varying vec2 vK;
void main() {
  vec2 p = (vUv - .5) * vS / min(vS.x, vS.y), q = p; float t = uTime * .25 + vK.x * 40., k = vK.x; vec2 ce = vec2(.12 * sin(t), .10 * cos(t * .7));
  // 가운데에서 터져 나오는 수정 조각: 길쭉한 마름모, 한쪽 면은 밝고 한쪽은 어두움
  vec3 A = vK.y > 1.5 ? vec3(.05, .34, 1.) : vec3(1., .05, .74), B = vK.y > 1.5 ? vec3(.36, .08, 1.) : vec3(.30, .04, 1.); vec2 w = p - ce; float r = length(w), ad = step(vK.y, .5) + step(2.5, vK.y);
  vec3 c = mix(B * .22, A * .62, smoothstep(-.9, .8, p.y + .5 * p.x + .2 * sin(t))) + A * .55 * exp(-r * 3.2);
  for (int i = 0; i < 20; i++) {
    float h = float(i) + floor(k * 97.), a = 6.2832 * h11(h * 7.13), h1 = h11(h * 3.7 + 2.), h2 = h11(h * 5.1 + 9.), len = mix(.10, .62, h1 * h1), rad = len * .5 + .22 * h2 + .03 * sin(uTime * .8 + h * 2.), wd = len * mix(.10, .27, h2); vec2 u = vec2(cos(a), sin(a)); float x = dot(w, u) - rad, y = dot(w, vec2(-u.y, u.x)), m = abs(y) / wd + (x > 0. ? x / len : -x / (len * .5));
    if (m < 1.) { vec3 K = h2 < .28 ? B * .16 : mix(mix(A, B, h1), vec3(1., .88, 1.), step(.62, h11(h * 9.7))); c = K * (y > 0. ? 1.25 : .42) * (1.15 - .75 * clamp(x / len + .3, 0., 1.)) + vec3(1., .8, 1.) * smoothstep(.86, 1., m) * .5; }
  }
  if (ad > .5) { vec2 u = vec2(q.x * .98 + .5, q.y * .98 + .5); vec4 a = texture2D(uAd, u); if (u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) c = mix(c, a.rgb * 1.7, a.a); }
  // 가로로 지나가는 빛 · 점 격자 · 테두리
  float sw = (vUv.y - fract(uTime * .13 + k)) * 14.; c *= 1. + .5 * exp(-sw * sw); vec2 dt = vUv * vS / .11, fw = fwidth(dt); c *= mix(1., .55 + .9 * smoothstep(.55, .25, length(fract(dt) - .5)), 1. - smoothstep(.25, .8, max(fw.x, fw.y)));
  vec2 b = (.5 - abs(vUv - .5)) * vS; c = mix(c * 1.75, A * 5., 1. - smoothstep(.12, .16 + fwidth(b.x), min(b.x, b.y)));
  gl_FragColor = vec4(cityFog(c, vW), 1.); }`;
function boards(list, U) {
  const g = instanced(new THREE.PlaneGeometry(1, 1), list, [['iPos', 3, (b) => [b.x, b.z, -b.y]], ['iSize', 4, (b) => [b.w, b.h, b.a, 0]], ['iK', 2, (b) => [b.k, b.t]]]);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uAd: U.uAd, uTime: U.uTime }, vertexShader: AD_VERT, fragmentShader: AD_FRAG, side: THREE.DoubleSide })); m.frustumCulled = false; return m;
}

// ---------- 밤하늘 · 아래 거리 ----------
function sky(U) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uNoise: U.uNoise, uTime: U.uTime },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position.z = gl_Position.w * .99999; }',
    fragmentShader: `${CITY_GLSL} uniform sampler2D uNoise; uniform float uTime; varying vec3 vD;
void main() { vec3 d = normalize(vD); vec3 c = nightAir(d); float y = max(d.y, .02); vec2 p = d.xz / (y + .16) * .085 + uTime * .0006; float a = texture2D(uNoise, p).r * .60 + texture2D(uNoise, p * 2.7 + .4).g * .40, cl = smoothstep(.40, .82, a) * smoothstep(.0, .16, d.y);
  c += cl * mix(vec3(.050, .022, .105), vec3(.020, .030, .100), smoothstep(.1, .8, d.y)) * (1.2 - .5 * d.y); gl_FragColor = vec4(c, 1.); }` }));
  m.frustumCulled = false; m.renderOrder = -30; return m;
}
function streets() { // 고가 아래 거리: 어두운 바닥에 도로 불빛 줄
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2).translate(-50, CITY.street - 0.35, 0), new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `${CITY_GLSL} varying vec3 vW; void main() { vec2 f = fwidth(vW.xz); vec3 c = vec3(.004, .004, .012) + (vec3(.7, .15, 1.) * bar(vW.x, 62., 9., f.x) * bar(vW.z, 7., 2., f.y) + vec3(.1, .35, 1.) * bar(vW.z, 48., 8., f.y) * bar(vW.x, 9., 2.4, f.x)) * .22; gl_FragColor = vec4(cityFog(c, vW), 1.); }` }));
  m.frustumCulled = false; return m;
}

// ---------- 어디에 무엇을 ----------
function layout(track) {
  const N = track.count, S0 = LOOK.run[0], S1 = LOOK.run[1], H = LOOK.hero, O = LOOK.over, base = CITY.street - 0.3, towers = [], bars = [], ads = [], L = cityLayout(track);
  let seed = 41; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const at = (s, d) => { const i = Math.round(s / track.seg) % N; return { x: track.x[i] - track.ty[i] * d, y: track.y[i] + track.tx[i] * d, z: track.z[i], a: Math.atan2(track.ty[i], track.tx[i]) }; };
  const box = (b, o) => towers.push({ fh: 4.4, pw: 2.2, rooms: 4, lit: 0.5, led: 0, edge: 0, hero: 0, ...b, ...o });
  const crown = (b, z, w, d, c, t = 0.35) => { const co = Math.cos(b.a), si = Math.sin(b.a); for (const e of [1, -1]) { bars.push({ x: b.x + co * e * d / 2, y: b.y + si * e * d / 2, z, w: w + t, h: t, d: t, a: b.a, e: c }, { x: b.x - si * e * w / 2, y: b.y + co * e * w / 2, z, w: t, h: t, d: d + t, a: b.a, e: c }); } };
  const spire = (x, y, z, h) => { bars.push({ x, y, z: z + h / 2, w: 0.5, h, d: 0.5 }, { x, y, z: z + h, w: 0.9, h: 0.9, d: 0.9, e: [6, 0.3, 0.3] }); };
  // 1) 건물 숲 (자리는 js/city.js): 받침 → 몸통 → 위로 갈수록 좁게, 꼭대기 테두리 LED·첨탑
  for (const b of L.blds) {
    const q = track.closest(b.x, b.y, -1, null, {}), r = Math.hypot(b.w, b.d) / 2;
    if (b.x < H.x + 4 + r && b.x > H.x - H.d - r - 4 && b.y < H.y0 + r + 3 && b.y > H.y1 - r - 3) continue; // 긴 유리 건물 자리
    if (q.s > O.s[0] - 20 && q.s < O.s[1] + 20 && q.d > 0 && q.d < O.d + O.half + 2 + r) continue; // 머리 위 고가 자리
    if (LOOK.rings.some(([x, y, w]) => Math.hypot(b.x - x, b.y - y) < w / 2 + r + 6)) continue;
    const k = b.seed, h = Math.max(b.h, b.kind === 0 ? 30 : 48), st = Math.floor(k * 4), lc = led((k * 23.7) % 1).map((c) => c * 6), o = { a: b.a, x: b.x, y: b.y, seed: k };
    const look = [{ pw: 1.6, fh: 4.2, rooms: 6, lit: 0.52, led: 11 }, { pw: 2.6, fh: 4.6, rooms: 3, lit: 0.55, edge: 1 }, { pw: 3.2, fh: 4.4, rooms: 5, lit: 0.66, led: 9 }, { pw: 1.4, fh: 3.9, rooms: 8, lit: 0.46, edge: 1 }][st];
    if (h < 60) { box({ ...o, z: base, w: b.w, d: b.d, h }, look); if (k > 0.5) crown(b, base + h, b.w, b.d, lc); continue; }
    const p = 14 + 12 * k, h2 = h * (0.62 + 0.2 * rnd()), k1 = 0.9, k2 = 0.66 + 0.1 * rnd();
    box({ ...o, z: base, w: b.w, d: b.d, h: p }, { ...look, lit: 0.85, led: 4, edge: 0 }); box({ ...o, z: base + p, w: b.w * k1, d: b.d * k1, h: h2 - p }, look); box({ ...o, seed: (k * 7.3) % 1, z: base + h2, w: b.w * k2, d: b.d * k2, h: h - h2 }, look);
    crown(b, base + h, b.w * k2, b.d * k2, lc, 0.5); if (rnd() < 0.5) crown(b, base + h2, b.w * k1, b.d * k1, lc, 0.4);
    if (rnd() < 0.55) spire(b.x + (rnd() - 0.5) * b.w * 0.3, b.y, base + h, 10 + rnd() * 26);
    // 전광판: 길 쪽을 보는 큰 화면
    if (b.row === 1 && q.s > S0 && q.s < S1 && rnd() < 0.5) { const w = b.w * 0.62, hh = w * 1.55, z = q.z + 7 + hh / 2, f = (b.d * (z + hh / 2 > base + h2 ? k2 : k1)) / 2 + 0.5; ads.push({ x: b.x + Math.cos(b.a) * f, y: b.y + Math.sin(b.a) * f, z, w, h: hh, a: b.a, k: rnd(), t: Math.floor(rnd() * 4) }); }
  }
  // 2) 길 바로 오른쪽 긴 유리 건물 (앞면은 동쪽): 층마다 튀어나온 LED 턱, 18m마다 검은 기둥
  const hl = H.y0 - H.y1, hy = (H.y0 + H.y1) / 2, cx = H.x - H.d / 2;
  box({ x: cx, y: hy, z: H.z, a: 0, w: hl, d: H.d, h: H.h, seed: 0.137 }, { fh: 5.2, pw: 2.65, rooms: 9, lit: 0.94, hero: 1 });
  box({ x: cx - 3, y: hy + 8, z: H.z + H.h, a: 0, w: hl * 0.62, d: H.d * 0.7, h: 58, seed: 0.61 }, { fh: 4.6, pw: 2.0, rooms: 6, lit: 0.6, led: 5, edge: 1 }); crown({ x: cx - 3, y: hy + 8, a: 0 }, H.z + H.h + 58, hl * 0.62, H.d * 0.7, [2.6, 0.6, 6], 0.5);
  for (const e of [1, -1]) box({ x: cx - 2, y: e > 0 ? (H.y0 + 14) / 2 : (H.y1 - 14) / 2, z: base, a: 0, w: e > 0 ? H.y0 - 14 : -14 - H.y1, d: H.d - 4, h: H.z - base, seed: 0.3 }, { fh: 5, pw: 3, rooms: 4, lit: 0.9 });
  for (let y = H.y0; y >= H.y1 - 0.1; y -= hl / 9) bars.push({ x: H.x + 0.25, y, z: H.z + H.h / 2, w: 1.5, h: H.h, d: 1.3 });
  const nf = Math.round(H.h / 5.2), fh = H.h / nf; for (let k = 0; k <= nf; k++) { const z = H.z + k * fh; bars.push({ x: H.x + 0.2, y: hy, z, w: hl, h: 0.34, d: 0.8 }); if (k % 2 === 0 || k === 3) bars.push({ x: H.x + 0.62, y: hy, z: z + 0.02, w: hl, h: 0.13, d: 0.1, e: k % 4 === 0 ? [0.5, 2.6, 8] : [2.6, 0.8, 8] }); }
  // 3) 구름다리: 길을 가로질러 양쪽 건물을 이음
  for (const [s, up] of LOOK.bridges) { const p = at(s, 0), w = 108, b = { x: p.x, y: p.y, z: p.z + up, a: p.a, seed: s % 1 || 0.42 }; box({ ...b, w, d: 7, h: 4.6 }, { fh: 4.6, pw: 2.3, rooms: 32, lit: 1 }); for (const [z, h] of [[-0.9, 0.9], [4.6, 0.7]]) bars.push({ ...b, z: b.z + z + h / 2, w, h, d: 7.6 }); for (const e of [1, -1]) for (const z of [-0.45, 4.95]) bars.push({ x: p.x + Math.cos(p.a) * 3.86 * e, y: p.y + Math.sin(p.a) * 3.86 * e, z: b.z + z, w, h: 0.16, d: 0.1, a: p.a, e: z < 0 ? [0.4, 2.4, 8] : [6, 0.5, 5] }); }
  // 4) 가로등: 왼쪽 난간 위, 세로 막대와 길 쪽으로 뻗은 등
  for (const l of L.lamps) { if (l.s < S0 + 4 || l.s > S1 - 4) continue; const p = at(l.s, track.wallHalf + 0.55), i = [Math.sin(p.a), -Math.cos(p.a)]; bars.push({ x: p.x, y: p.y, z: p.z + 3.4, w: 0.16, h: 7, d: 0.2, a: p.a }, { x: p.x + i[0] * 0.11, y: p.y + i[1] * 0.11, z: p.z + 3.7, w: 0.05, h: 3.4, d: 0.1, a: p.a, e: [4.6, 4.2, 5.4] }, { x: p.x + i[0] * 1.2, y: p.y + i[1] * 1.2, z: p.z + 6.95, w: 2.8, h: 0.14, d: 0.4, a: p.a }, { x: p.x + i[0] * 1.35, y: p.y + i[1] * 1.35, z: p.z + 6.84, w: 2.3, h: 0.09, d: 0.28, a: p.a, e: [6, 5.5, 6.8] }); }
  // 5) 손잡이 기둥 · 고가 기둥
  for (let s = S0 + 1; s < S1; s += 3) for (const e of [1, -1]) { const p = at(s, e * (track.wallHalf + 0.26)); bars.push({ x: p.x, y: p.y, z: p.z + 1.18, w: 0.05, h: 0.54, d: 0.11, a: p.a }); }
  for (let s = S0 + 10; s < S1; s += 38) { const p = at(s, 0), h = p.z - 1.9 - base; if (Math.abs(p.y) > 10 && h > 2) bars.push({ x: p.x, y: p.y, z: base + h / 2, w: 4, h, d: 2.4, a: p.a }); }
  for (let s = O.s[0] + 20; s < O.s[1]; s += 46) { const p = at(s, O.d), h = p.z + O.up - 1 - base; if (Math.abs(p.y) > 10) bars.push({ x: p.x, y: p.y, z: base + h / 2, w: 2.2, h, d: 2.2, a: p.a }); }
  // 앞쪽에 크게 보이는 전광판 (건물 숲의 것 말고 따로 세움)
  for (const [s, d, up, w, h, t, turn] of [[1428, 27, 17, 13, 21, 1, 0.5], [1512, 27, 15, 12, 19, 0, 0.45], [1196, 21, 14, 11, 17, 2, 0.4], [1268, -17, 13, 10, 16, 1, 0.4], [1640, 25, 13, 12, 18, 3, 0.4]]) { const p = at(s, d), e = Math.sign(d), a = p.a - e * Math.PI / 2 - e * turn; ads.push({ x: p.x, y: p.y, z: p.z + up, w, h, a, k: rnd(), t }); bars.push({ x: p.x - Math.cos(a) * 0.55, y: p.y - Math.sin(a) * 0.55, z: p.z + up, w: w + 0.5, h: h + 0.5, d: 0.9, a }, { x: p.x - Math.cos(a) * 1.4, y: p.y - Math.sin(a) * 1.4, z: (base + p.z + up) / 2, w: 1.6, h: p.z + up - base, d: 1.2, a }); }
  return { towers, bars, ads };
}

// ---------- 전부 모으기 ----------
export class CityView {
  constructor(track, renderer) {
    const U = (this.U = { uEnv: { value: null }, uEnvK: { value: 0 }, uMir: { value: null }, uMirK: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uNoise: { value: noiseTex() }, uTime: { value: 0 }, uAd: { value: null } });
    this.track = track; this.renderer = renderer; this.scene = new THREE.Scene(); const S = this.scene, L = layout(track), O = LOOK.over;
    S.add(sky(U), streets(), glassTowers(L.towers, U), trims(L.bars, U), boards(L.ads, U));
    S.add(glassTowers(LOOK.rings.map(([x, y, w, h], i) => ({ x, y, z: CITY.street, a: 0, w, d: w, h, seed: 0.23 + i * 0.31, fh: 4.4, pw: 2.4, rooms: 5, lit: 0.5, led: 7 })), U, true));
    for (const [x, y, w, h] of LOOK.rings) for (const [r, t, z, e] of [[w * 0.86, 1.5, 0.93, null], [w * 0.86, 0.5, 0.934, [0.6, 3.4, 9]], [w * 0.62, 0.35, 0.86, [3, 0.8, 8]]]) { const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, 90).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uE: { value: new THREE.Vector3(...(e || [0.012, 0.014, 0.03])) } }, vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `${CITY_GLSL} uniform vec3 uE; varying vec3 vW; void main() { gl_FragColor = vec4(cityFog(uE, vW), 1.); }` })); m.position.set(x, CITY.street + h * z + (e ? 1.6 : 0), -y); S.add(m); }
    const R = cityRoad(track, LOOK.run[0], LOOK.run[1], U); this.road = R.road; S.add(R.group);
    // 왼쪽 머리 위 고가: 처음과 끝은 옆으로 벌어져 나감
    const w = O.half, off = (s) => { const k = Math.min(1, Math.max(0, (s - O.s[1] + 90) / 90)), j = Math.min(1, Math.max(0, (O.s[0] + 70 - s) / 70)); return [O.d + 26 * k * k + 18 * j * j, O.up + 7 * k * k]; }, prof = [[-w, 1.0, 2], [-w, -0.4, 2], [-w + 0.6, -1.2, 4], [0, -1.35, 4], [w - 0.6, -1.2, 2], [w, -0.4, 2], [w, 1.0, 1], [w - 0.3, 1.0, 2], [w - 0.3, 0, 1], [-w + 0.3, 0, 2], [-w + 0.3, 1.0, 1], [-w, 1.0, 1]];
    const sky2 = new THREE.Mesh(ribbon(track, O.s[0], O.s[1], prof, { step: 3, off }), wallMaterial(U)); sky2.frustumCulled = false; S.add(sky2);
    const edge = (d, z, r, e) => { const m = new THREE.Mesh(ribbon(track, O.s[0], O.s[1], [[d - r, z], [d + r, z + 0.02], [d - r, z + r * 2], [d - r, z]], { step: 3, off }), new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `${CITY_GLSL} varying vec3 vW; void main() { gl_FragColor = vec4(cityFog(vec3(${e}), vW), 1.); }` })); m.frustumCulled = false; S.add(m); };
    edge(-w - 0.06, 0.15, 0.1, '.6, 3., 9.'); edge(-w - 0.06, 1.02, 0.05, '6.5, 1.0, 6.');
    this.mirror = new Mirror(U); this.heroX = LOOK.hero.x;
  }
  // 둘레 비침: 고가 가운데에서 한 번 찍어 유리·쇠·탈것이 같이 씀 (두 번 찍어 유리 속 유리까지)
  capture(size = 256) {
    const i = Math.round(1490 / this.track.seg), rt = [0, 1].map(() => new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }));
    this.road.visible = false;
    rt.forEach((t, k) => { const c = new THREE.CubeCamera(0.5, 3000, t); c.position.set(this.track.x[i], this.track.z[i] + 5, -this.track.y[i]); c.update(this.renderer, this.scene); this.U.uEnv.value = t.texture; this.U.uEnvK.value = 1; });
    this.road.visible = true; rt[0].dispose(); return rt[1].texture;
  }
  // 젖은 길에 비친 화면: 탈것 밑 길 평면에 맞춰 (s: 길 위 자리)
  reflect(camera, s) {
    const t = this.track, i = (Math.round((s + 7) / t.seg) + t.count) % t.count, n = new THREE.Vector3(-t.tx[i] * t.gz[i], 1, t.ty[i] * t.gz[i]).normalize(), k = this.U.uMirK.value;
    this.road.visible = false; this.U.uMirK.value = 0; this.mirror.render(this.renderer, this.scene, camera, new THREE.Vector3(t.x[i], t.z[i], -t.y[i]), n); this.road.visible = true; this.U.uMirK.value = k;
  }
}
