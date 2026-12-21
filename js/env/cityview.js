// 도시 맵 화면: 휘고 비틀린 유리 빌딩 숲 + 젖은 길 + 휘어진 전광판 + 밤하늘 (2026-12-22, 사용자가 준 사진 분위기 → "너무 네모네모야" · "디테일 살려")
import * as THREE from 'three';
import { CITY, cityLayout } from '../city.js';
import { CITY_GLSL, CityTowers, instanced } from './cityglass.js';
import { SHAPES, tubeBridge } from './cityshape.js';
import { Geo } from './citygeo.js';
import { roadMesh, noiseTex, ribbon, wallMaterial, deckProf, sampler, CityRail, Mirror } from './cityroad.js';

// 전부 임시값
export const LOOK = {
  hero: { x: -108.4, y0: 132, y1: -38, d: 38, h: 74, z: 20.5 }, // 길 바로 오른쪽 긴 유리 건물: 앞면 x · 남북 끝 · 깊이 · 키 · 바닥 높이 (큰길 위에 떠 있음)
  over: { s: [1372, 1660], d: 17.5, up: 8.2, half: 4.6 }, // 왼쪽 머리 위 고가: 구간 · 길에서 옆으로 · 위로 · 반폭 m
  bridges: [[1105, 12.5, 2.9], [1318, 13.5, 3.4], [1572, 12, 3.1]], // 길을 건너는 유리 관 구름다리: s · 길에서 위로 m · 관 반지름
  ghost: { behind: 3, fwd: 9.5, up: 1.75, k: 2.1 }, // 유리에 비친 탈것: 진짜 거울 자리(왼쪽 앞에선 난간에 가려 안 보임)보다 앞·위로 당겨 보이게
  halos: [[-72, -330, 1.05], [-205, 262, 0.95], [30, 420, 1.15]], // 고리 탑: x · y · 크기
  // 앞쪽에 크게 보이는 전광판: s · 옆 · 위 · 너비 · 높이 · 그림 · 길 쪽으로 돌린 각 · 휜 각
  boards: [[1428, 27, 17, 14, 21, 1, 0.5, 0.9], [1512, 27, 15, 13, 19, 0, 0.45, -0.7], [1196, 21, 14, 11, 17, 2, 0.4, 1.0], [1268, -17, 13, 10, 16, 1, 0.4, 0.8], [1640, 25, 13, 12, 18, 3, 0.4, 0.9]],
};
const TALL = ['twist', 'pine', 'sail', 'lobes', 'gate', 'crystal', 'needle', 'tubes', 'moons', 'brace', 'saucer'], HIGH = ['twist', 'dancer', 'pine', 'sail', 'saucer', 'moons', 'flag', 'stack', 'crystal', 'tubes', 'brace', 'gate'], MID = ['dancer', 'flag', 'stack', 'drum', 'tubes', 'twist', 'capsule', 'brace'], LOW = ['corner', 'terrace', 'vault', 'capsule', 'drum'];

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

// ---------- 밤하늘 · 아래 거리 ----------
export function citySky(U) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uNoise: U.uNoise, uTime: U.uTime },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position.z = gl_Position.w * .99999; }',
    fragmentShader: `${CITY_GLSL} uniform sampler2D uNoise; uniform float uTime; varying vec3 vD;
float cloud(vec2 p) { return texture2D(uNoise, p).r * .55 + texture2D(uNoise, p * 2.3 + .4).g * .28 + texture2D(uNoise, p * 5.1 + .7).b * .17; }
void main() { vec3 d = normalize(vD); vec3 c = nightAir(d); float y = max(d.y, .02); vec2 p = d.xz / (y + .20) * .10 + vec2(uTime * .0009, uTime * .0004); float a = cloud(p), b = cloud(p + vec2(.012, .02)), cl = smoothstep(.40, .74, a) * smoothstep(.0, .14, d.y), rim = clamp((a - b) * 5., 0., 1.);
  c = mix(c, mix(vec3(.052, .020, .115), vec3(.016, .024, .085), smoothstep(.08, .75, d.y)) * (.55 + 1.5 * smoothstep(.5, .9, a)), cl * .85) + cl * rim * mix(vec3(.16, .05, .30), vec3(.05, .08, .26), smoothstep(.1, .7, d.y)) * .8; gl_FragColor = vec4(c, 1.); }` }));
  m.frustumCulled = false; m.renderOrder = 900; return m;
}
function streets(U) { // 고가 아래 거리: 도로 불빛과 오가는 차 불빛
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2).translate(-50, CITY.street - 0.35, 0), new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uNoise: U.uNoise },
    vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `${CITY_GLSL} uniform float uTime; uniform sampler2D uNoise; varying vec3 vW;
vec3 cars(float x, float y, vec2 f) { vec3 c = vec3(0.); for (int i = 0; i < 2; i++) { float s = i == 0 ? 1. : -1., l = bar(y - s * 2.3, 50., .5, f.y), u = x * s - uTime * 13., k = floor(u / 17.), q = fract(u / 17.) * 17.; c += (i == 0 ? vec3(1., .10, .08) : vec3(1., .92, .85)) * l * step(.35, h11(k + s * 9.)) * smoothstep(3.4, 2.6, q) * 2.4; } return c; }
void main() { vec2 f = fwidth(vW.xz); float n = texture2D(uNoise, vW.xz * .013).r; vec3 c = vec3(.005, .005, .014) * (.6 + n) + (vec3(.7, .15, 1.) * bar(vW.x, 62., 9., f.x) * bar(vW.z, 7., 2., f.y) + vec3(.1, .35, 1.) * bar(vW.z, 48., 8., f.y) * bar(vW.x, 9., 2.4, f.x)) * .18 * (.4 + n);
  c += cars(vW.z, mod(vW.x + 31., 62.) - 31., f.yx) + cars(vW.x, mod(vW.z + 24., 48.) - 24., f); gl_FragColor = vec4(cityFog(c, vW), 1.); }` }));
  m.frustumCulled = false; return m;
}

// ---------- 어디에 무엇을 ----------
export function cityScene(track) {
  const H = LOOK.hero, O = LOOK.over, base = CITY.street - 0.3, list = [], ads = [], L = cityLayout(track), at = sampler(track); let seed = 41; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const side = (s, d) => { const p = at(s); return { x: p.x - p.ty * d, y: p.y + p.tx * d, z: p.z, a: p.a }; }, hue = () => rnd() * 0.95;
  const last = []; // 이웃끼리 같은 모양이 안 겹치게
  const pick = (names, b, h) => { let best = null, bc = 1e9; for (const k of names) { const S = SHAPES[k], near = last.reduce((c, q) => c + (q.k === k && Math.hypot(q.x - b.x, q.y - b.y) < 130 ? 1.1 : 0), 0), c = Math.abs(Math.log((b.w / b.d) / (S.W / S.D))) * 0.9 + Math.abs(Math.log((h / Math.sqrt(b.w * b.d)) / (S.H / Math.sqrt(S.W * S.D)))) * 0.75 + near + rnd() * 0.55 + (k === 'capsule' ? 0.45 : 0); if (c < bc) { bc = c; best = k; } } last.push({ k: best, x: b.x, y: b.y }); return best; };
  // 1) 건물 (자리는 js/city.js): 높은 탑은 받침 상가 위에
  for (const b of L.blds) {
    const q = track.closest(b.x, b.y, -1, null, {}), r = Math.hypot(b.w, b.d) / 2;
    if (b.x < H.x + 4 + r && b.x > H.x - H.d - r - 4 && b.y < H.y0 + r + 3 && b.y > H.y1 - r - 3) continue; // 긴 유리 건물 자리
    if (q.s > O.s[0] - 20 && q.s < O.s[1] + 20 && q.d > 0 && q.d < O.d + O.half + 2 + r) continue; // 머리 위 고가 자리
    if (LOOK.halos.some(([x, y, k]) => Math.hypot(b.x - x, b.y - y) < 18 * k + r)) continue;
    const low = b.kind === 0, h = low ? b.h : Math.max(b.h, 46), k = pick(low ? LOW : b.row === 2 && b.kind === 2 ? TALL : h > 78 ? HIGH : MID, b, h), pod = !low && b.row === 1 && track.z[q.i] < CITY.deck + 2, hue1 = hue(), it = { k, x: b.x, y: b.y, z: base, a: b.a, w: b.w, d: b.d, h, seed: b.seed, hue: hue1, hue2: hue(), lit: 0.45 + 0.33 * rnd(), neon: [0.12, 0.35, 0.65, 0.95][Math.floor(rnd() * 4)], row: b.row, s: q.s, side: q.d > 0 ? 1 : -1 };
    if (pod) { list.push({ ...it, k: 'podium', h: 13.4, seed: (b.seed * 3.7) % 1 }); it.w *= 0.86; it.d *= 0.86; it.z = base + 12; it.h = h - 12; } list.push(it);
    if (b.row === 1 && !low && rnd() < 0.42 && !['saucer', 'needle', 'capsule', 'crystal'].includes(k)) { const w = Math.min(15, b.w * 0.5), hh = w * 1.5, z = Math.max(base + 20, track.z[q.i] + 6) + hh / 2 + rnd() * 8; if (z + hh / 2 < base + h * 0.8) ads.push({ x: b.x + Math.cos(b.a) * (it.d / 2 + 0.9), y: b.y + Math.sin(b.a) * (it.d / 2 + 0.9), z, w, h: hh, a: b.a, k: rnd(), t: Math.floor(rnd() * 6), bend: k === 'pine' || k === 'tubes' || k === 'drum' ? 1.1 : 0.55 }); }
  }
  for (const [x, y, k] of LOOK.halos) list.push({ k: 'halo', x, y, z: base, a: 0, w: 66 * k, d: 66 * k, h: 208 * k, seed: rnd(), hue: 0.1 + rnd() * 0.45, hue2: 0.7 + rnd() * 0.2, lit: 0.55 });
  // 2) 길 바로 오른쪽 긴 유리 건물, 그 위의 건물 셋, 밑의 상가
  const hl = H.y0 - H.y1, hy = (H.y0 + H.y1) / 2, cx = H.x - H.d / 2, one = (o) => list.push({ a: 0, seed: rnd(), hue: hue(), hue2: hue(), lit: 0.55, ...o });
  one({ k: 'hero', x: cx, y: hy, z: H.z, w: hl, d: H.d, h: H.h, seed: 0.137, hue: 0.45, hue2: 0.75, lit: 0.94, hero: 1 });
  one({ k: 'stack', x: cx - 3, y: hy + 52, z: H.z + H.h - 9, w: 38, d: 32, h: 84, hue: 0.1 }); one({ k: 'flag', x: cx - 2, y: hy - 2, z: H.z + H.h - 9, w: 50, d: 24, h: 66, hue: 0.5, hue2: 0.9 }); one({ k: 'twist', x: cx - 2, y: hy - 56, z: H.z + H.h - 9, w: 32, d: 32, h: 118, hue: 0.7, hue2: 0.3 });
  for (const [y, w] of [[118, 32], [84, 34], [50, 34], [-27, 26]]) one({ k: 'podium', x: cx - 1, y, z: base, w, d: H.d - 3, h: H.z - base + 0.8 });
  // 3) 구름다리 · 가로등 · 고가 기둥
  for (const [s, up, R] of LOOK.bridges) { const p = at(s), c = Math.cos(p.a), sn = Math.sin(p.a), e = 56, A = (k) => [p.x - sn * e * k, p.z + up, -(p.y + c * e * k)], g = [2, 1, 0].map((q) => { const G = new Geo(q); tubeBridge(G, A(1), A(-1), R * 1.15, R); return G; }); one({ geo: g, x: p.x, y: p.y, z: p.z + up - 4, w: 112, d: 112, h: 8, r: 10, rooms: 3, lit: 1, fh: 4.2, hue: 0.3, hue2: 0.9 }); }
  for (const l of L.lamps) { const p = side(l.s, l.side * (track.wallHalf + 0.62)); one({ k: 'lamp', x: p.x, y: p.y, z: track.z[track.closest(p.x, p.y, -1, l.z, {}).i], a: p.a - (l.side * Math.PI) / 2, w: 1, d: 5, h: 8, hue: 1, hue2: 1, ls: 0.6 }); }
  const [d0, d1] = track.decks[0]; for (let s = d0 + 6; s < d1; s += 36) { const p = side(s, 0), h = p.z - 2.0 - base; if (h < 2.5 || track.closest(p.x, p.y, -1, CITY.street, {}).z < p.z - 6 && Math.abs(track.closest(p.x, p.y, -1, CITY.street, {}).d) < track.wallHalf + 6) continue; one({ k: 'pier', x: p.x, y: p.y, z: base, a: p.a, w: 11, d: 3, h, ls: 0.7 }); }
  for (let s = O.s[0] + 20; s < O.s[1]; s += 46) { const p = side(s, O.d), h = p.z + O.up - 1.4 - base; if (Math.abs(p.y) > 12) one({ k: 'pier', x: p.x, y: p.y, z: base, a: p.a, w: 9, d: 2.6, h, ls: 0.7 }); }
  for (const [s, d, up, w, h, t, turn, bend] of LOOK.boards) { const p = side(s, d), e = Math.sign(d), a = p.a - (e * Math.PI) / 2 - e * turn; ads.push({ x: p.x, y: p.y, z: p.z + up, w, h, a, k: rnd(), t, bend }); one({ k: 'pier', x: p.x - Math.cos(a) * 2.2, y: p.y - Math.sin(a) * 2.2, z: base, a, w: w * 0.8, d: 2.4, h: p.z + up + h * 0.2 - base, ls: 0.7 }); }
  return { list, ads, L };
}

// ---------- 전부 모으기 ----------
// opt: { scene 게임 장면 (없으면 혼자 쓰는 새 장면), mirror 젖은 길 거울 (약한 기기는 끔), top 자세함 2·1, low 방 계산 없이 }
export class CityView {
  constructor(track, renderer, { scene = null, mirror = true, top = 2, low = false, lod } = {}) {
    const U = (this.U = { uEnv: { value: null }, uEnvK: { value: 0 }, uMir: { value: null }, uMirK: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uNoise: { value: noiseTex() }, uTime: { value: 0 }, uAd: { value: null }, uRain: { value: 0 } });
    this.track = track; this.renderer = renderer; this.scene = scene || new THREE.Scene(); const S = (this.group = new THREE.Group()), D = cityScene(track), O = LOOK.over, [d0, d1] = track.decks[0]; this.scene.add(S); this.data = D;
    this.towers = new CityTowers(D.list, U, { top, low, lod }); S.add(citySky(U), streets(U), this.towers.mesh, boards(D.ads, U));
    this.road = roadMesh(track, 0, track.length, U, mirror); S.add(this.road);
    const mat = wallMaterial(U), add = (g) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; S.add(m); return m; }, W = track.wallHalf; add(ribbon(track, d0 - 8, d1 + 8, deckProf(W + 0.5), { step: 3 }));
    this.rails = new CityRail(track, U, track.rails || null, { fine: !low }); S.add(this.rails.group);
    // 왼쪽 머리 위 고가: 처음과 끝은 옆으로 벌어져 나감
    const w = O.half, off = (s) => { const k = Math.min(1, Math.max(0, (s - O.s[1] + 90) / 90)), j = Math.min(1, Math.max(0, (O.s[0] + 70 - s) / 70)); return [O.d + 26 * k * k + 18 * j * j, O.up + 7 * k * k]; }, wall = (e) => [[w - 0.1, 0.02], [w - 0.05, 0.5], [w + 0.02, 0.86], [w + 0.12, 0.95], [w + 0.22, 0.86], [w + 0.27, 0.5], [w + 0.24, 0]].map(([x, z]) => [x * e, z, 1]), tube = (d, z, r, p) => Array.from({ length: 6 }, (_, i) => [d + r * Math.cos((i / 5) * Math.PI * 2), z + r * Math.sin((i / 5) * Math.PI * 2), p]);
    add(ribbon(track, O.s[0], O.s[1], deckProf(w + 0.2, 1.5), { step: 3, off })); for (const [d, z, r, p] of [[-2.5, -1.35, 0.16, 3], [-2.95, -1.25, 0.09, 3], [2.4, -1.4, 0.12, 3], [-1.3, -1.62, 0.05, 4], [1.3, -1.62, 0.05, 5]]) add(ribbon(track, O.s[0], O.s[1], tube(d, z, r, p), { step: 4, off })); for (const e of [1, -1]) { add(ribbon(track, O.s[0], O.s[1], wall(e), { step: 3, off })); add(ribbon(track, O.s[0], O.s[1], tube(e * (w + 0.34), 0.42, 0.07, 4), { step: 3, off })); add(ribbon(track, O.s[0], O.s[1], tube(e * (w + 0.1), 1.3, 0.04, 3), { step: 3, off })); add(ribbon(track, O.s[0], O.s[1], tube(e * (w + 0.12), 1.0, 0.035, 5), { step: 3, off })); }
    this.mirror = mirror ? new Mirror(U) : null; this.heroX = LOOK.hero.x;
  }
  update(dt, cam) { this.U.uTime.value += dt; this.towers.update(cam); }
  // 둘레 비침: 고가 가운데에서 한 번 찍어 유리·쇠·탈것이 같이 씀 (두 번 찍어 유리 속 유리까지)
  capture(size = 256, s = 1490) {
    const i = Math.round(s / this.track.seg), rt = [0, 1].map(() => new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })), p = new THREE.Vector3(this.track.x[i], this.track.z[i] + 5, -this.track.y[i]);
    this.road.visible = false; this.towers.update(p);
    rt.forEach((t) => { const c = new THREE.CubeCamera(0.5, 3000, t); c.position.copy(p); c.update(this.renderer, this.scene); this.U.uEnv.value = t.texture; this.U.uEnvK.value = 1; });
    this.road.visible = true; rt[0].dispose(); return rt[1].texture;
  }
  // 젖은 길에 비친 화면: 탈것 밑 길 평면에 맞춰 (s: 길 위 자리)
  reflect(camera, s) {
    if (!this.mirror) return; const t = this.track, i = (Math.round((s + 7) / t.seg) + t.count) % t.count, n = new THREE.Vector3(-t.tx[i] * t.gz[i], 1, t.ty[i] * t.gz[i]).normalize(), k = this.U.uMirK.value;
    this.road.visible = false; this.U.uMirK.value = 0; this.mirror.render(this.renderer, this.scene, camera, new THREE.Vector3(t.x[i], t.z[i], -t.y[i]), n); this.road.visible = true; this.U.uMirK.value = k;
  }
}
