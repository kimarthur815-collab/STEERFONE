// '빙판' 그림 (썰매 필살기): 썰매 둘레의 길이 고사리 모양 성에로 번지며 얼고, 양옆에서는 깨진 얼음판이 땅을 뚫고 솟아오름
//   바닥: 길 모양대로 미리 만들어 둔 얇은 판 하나 (도로 + 갓길 밖 땅). 표본마다 언 때·녹는 때를 적은 그림(tF)을 그래픽 카드가 읽어서, 매 장 보내는 건 그 한 줄뿐
//     얼음 = 비치는 층(길 줄이 보임) + 깊이마다 어긋나게 겹쳐 읽은 금(속까지 갈라져 보임) + 기포 + 하늘 비침 + 성에 깃털 · 길 밖 = 하얀 서리
//   얼음판: 모양 몇 가지를 자리마다 돌려 세움. 얼 때 튀어나오고 녹을 때 가라앉음. 속은 하늘이 꺾여 비치고 모서리가 환함
//   짜임 그림 assets/fx/ice.webp는 구워 둔 것 (tools/ice)
import * as THREE from 'three';
import { asset } from '../assets.js';
import { ICE, STAMP, Frost } from './sled.js';

const V = THREE.Vector3, rand = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const OUT = [1.25, 2.6, 4.4, 6.8, 9.6, 12.8], FADE = [1, 1, 0.92, 0.72, 0.4, 0]; // 갓길 끝에서 바깥으로 m · 거기까지 서리가 덮인 정도
const GROW = 0.32; // 한 자리가 다 어는 초
const SHARD = { gap: { low: 7, mid: 3.6, high: 2.7 }, cap: { low: 26, mid: 44, high: 60 }, kinds: { low: 3, mid: 4, high: 5 } }; // 얼음판 무리 사이 m · 모양마다 한꺼번에 있을 수 있는 수 · 모양 수
const FAR = 230; // 이보다 먼 데서는 가루를 안 뿌림 m

// ---------- 바닥 판 ----------
function buildStrip(track, G) {
  const N = track.count, L = track.length, W = track.wallHalf, C = 3 + OUT.length * 2, n = (N + 1) * C, P = new Float32Array(n * 3), D = new Float32Array(n * 4), T = new Int8Array(n * 4), S = new Float32Array(n), idx = [], first = new Uint32Array(N + 2), H = new Float32Array(C), ok = new Uint8Array((N + 1) * C), q = {}, o = {};
  const gap = (i) => track.gap && track.inGap(track.s[i % N]), tun = (i) => track.tunnel && track.s[i % N] > track.tunnel[0] - 2 && track.s[i % N] < track.tunnel[1] + 2;
  for (let r = 0; r <= N; r++) {
    const i = r % N, tx = track.tx[i], ty = track.ty[i], e = W + (track.bridge[i] ? 0.35 : 0.28) + (track.wide ? track.wide[i] : 0), bare = track.bridge[i] || track.city || tun(i);
    Object.assign(q, { px: track.x[i], py: track.y[i], d: 0, nx: -ty, ny: tx, tx, ty, z: track.z[i], gz: track.gz[i], s: track.s[i], i, bridge: track.bridge[i] === 1, gapS: track.gap ? track.s[i] : null });
    for (let c = 0; c < C; c++) {
      const k = c - OUT.length - 1, side = Math.sign(k), a = Math.abs(k), d = a < 2 ? k * e : side * (e + OUT[a - 2]), x = track.x[i] - ty * d, y = track.y[i] + tx * d, v = r * C + c; let h = track.z[i] + 0.03, f = 1;
      if (a > 1) { f = FADE[a - 2]; h = bare ? h : G.at(x, y, q, o).h; ok[v] = !bare && h > 0.12 ? 1 : 0; } else ok[v] = 1;
      H[c] = h; P.set([x, h + (a > 1 ? 0.05 : 0.018), -y], v * 3); D.set([i, d, f, a > 1 ? 1 : 0], v * 4); S[v] = r === N ? L : track.s[i];
    }
    for (let c = 0; c < C; c++) { // 기울기 (앞뒤 = 길 기울기, 옆 = 옆 칸과의 높이 차)
      const v = r * C + c, a = Math.max(0, c - 1), b = Math.min(C - 1, c + 1), gl = Math.abs(c - OUT.length - 1) < 2 ? 0 : (H[b] - H[a]) / Math.max(0.1, D[(r * C + b) * 4 + 1] - D[(r * C + a) * 4 + 1]), gz = track.gz[i]; // 왼쪽(+d) = (−ty, −tx), 앞 = (tx, −ty) (화면 x, z)
      const nx = -gz * tx + gl * ty, nz = gz * ty + gl * tx, l = 1 / Math.hypot(nx, 1, nz); T.set([Math.round(nx * l * 127), Math.round(l * 127), Math.round(nz * l * 127), 0], v * 4);
    }
    if (r === N) break;
    first[r] = idx.length; if (gap(r) || gap(r + 1)) continue;
    const w = (r + 1) * C, v = r * C;
    for (let c = 0; c < C - 1; c++) idx.push(v + c, w + c, v + c + 1, v + c + 1, w + c, w + c + 1);
  }
  first[N] = first[N + 1] = idx.length;
  // 못 덮는 자리(다리 밖·바다·절벽)는 빼고 다시 채움
  const out = new Uint32Array(idx.length), f2 = new Uint32Array(N + 1); let m = 0;
  for (let r = 0; r < N; r++) { f2[r] = m; for (let k = first[r]; k < first[r + 1]; k += 3) { const a = idx[k], b = idx[k + 1], c = idx[k + 2]; if (!ok[a] || !ok[b] || !ok[c]) continue; const y = [P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]]; if (Math.max(...y) - Math.min(...y) > 2.6) continue; out[m++] = a; out[m++] = b; out[m++] = c; } }
  f2[N] = m;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(T, 4, true)); g.setAttribute('aD', new THREE.BufferAttribute(D, 4)); g.setAttribute('aS', new THREE.BufferAttribute(S, 1)); g.setIndex(new THREE.BufferAttribute(out.slice(0, m), 1));
  return { g, first: f2, tile: L / Math.round(L / 8) };
}

const FROST_V = /* glsl */ `uniform highp sampler2D tF; uniform float uT;`;
const STRIP_V = /* glsl */ `
attribute vec4 aD; attribute float aS; ${FROST_V}
varying vec4 vD; varying vec3 vI; varying vec3 vWp; varying vec3 vWn;`;
const STRIP_F = /* glsl */ `
varying vec4 vD; varying vec3 vI; varying vec3 vWp; varying vec3 vWn;
uniform sampler2D tA, tB; uniform float uT, uTile, uEdge, uLift, uThin; // uLift: 어두운 맵일수록 1 (달빛에도 얼음이 읽히게) · uThin: 도시 1 (젖은 길에 비친 네온이 얼음 밑으로 비치게 얇게)
float iCov, iRough, iSpec, iGlow; vec3 iN;
float h13(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`;
const STRIP_MAP = /* glsl */ `
{
  vec2 uv = vec2(vD.y, vI.z) / uTile; float ad = abs(vD.y), age = uT - vI.x - ad * 0.011, lf = (vI.y - uT) / ${ICE.melt.toFixed(2)};
  if (age < 0.0 || lf <= 0.0) discard;
  vec4 A = texture2D(tA, uv); vec2 B = texture2D(tB, uv * 1.27 + 0.17).rg, B2 = texture2D(tB, uv * vec2(2.3, 0.62) + 0.53).rg; B.r = clamp(min(B.r * 0.55 + B2.r * 0.6, B2.r * 0.75 + 0.2) + 0.12 - B2.g * 0.34, 0.0, 1.0); float big = texture2D(tA, uv * 0.137 + 0.41).g; // B.r = 어는 차례 (길을 따라 길쭉한 고사리, 줄기부터 먼저)
  float x = age * ${(1.12 / GROW).toFixed(3)} - B.r, rim = exp(-max(x, 0.0) * 4.5); // x: 고사리 모양 앞머리가 지나간 정도, rim: 막 언 자리
  iGlow = rim * exp(-age * 2.6) * uLift; iCov = smoothstep(0.0, 0.08, x) * smoothstep(0.0, 0.2, lf * 1.2 - (1.0 - B.r));
  float vein = (1.0 - iCov) * smoothstep(0.22, 0.62, A.r) * smoothstep(0.0, 0.03, age) * step(0.4, lf) * (1.0 - step(0.5, vD.w)); iCov = max(iCov, vein); // (얼음이 덮이기 전에 하얀 금이 먼저 쩍 뻗음)
  if (iCov < 0.004) discard;
  vec3 up = normalize(vWn), vw = normalize(cameraPosition - vWp); vec2 lf2 = normalize(vec2(dFdx(vWp.x), dFdx(vWp.z)) + 1e-6);
  vec3 c; float a, off = step(0.5, vD.w);
  // 길 방향 (화면 x, z): d·s의 기울기로 되찾음
  vec2 dx = vec2(dFdx(vD.y), dFdx(vI.z)), dy = vec2(dFdy(vD.y), dFdy(vI.z)); vec3 px = dFdx(vWp), py = dFdy(vWp); float dt = dx.x * dy.y - dx.y * dy.x; dt = abs(dt) < 1e-9 ? 1e-9 : dt;
  vec3 eD = (px * dy.y - py * dx.y) / dt, eS = (py * dx.x - px * dy.x) / dt; // 옆으로 1m · 앞으로 1m
  float dust = smoothstep(0.7, 1.04, ad / uEdge + (big - 0.5) * 0.42 + (A.g - 0.5) * 0.26 + (B.g - 0.4) * 0.12);
  if (off < 0.5) {
    float m = A.g * 0.62 + big * 0.5 - 0.08 + 0.2 * uLift, crack = A.r;
#if DEPTH > 0
    { vec3 r = refract(-vw, up, 0.763); vec2 st = vec2(dot(r, eD) / dot(eD, eD), dot(r, eS) / dot(eS, eS)) / max(-r.y, 0.25) / uTile; float s = 0.0; // 속까지 갈라진 금: 깊이마다 어긋난 자리를 겹쳐 봄
      for (int i = 1; i <= DEPTH; i++) { float z = 0.085 * float(i); s += texture2D(tA, uv + st * z).r * exp(-z * 4.2); } crack += s * 0.85 / float(DEPTH) * 1.7; }
#endif
    c = mix(vec3(0.010, 0.040, 0.058), vec3(0.075, 0.20, 0.27), smoothstep(0.12, 0.62, m)); c = mix(c, vec3(0.42, 0.60, 0.69), smoothstep(0.6, 1.05, m) * 0.75);
    c *= 1.0 + 0.9 * uLift; c += vec3(0.60, 0.78, 0.86) * min(crack, 1.3) * (0.62 + 0.5 * uLift);
    a = mix(0.74, 0.95, clamp(m + crack * 0.6, 0.0, 1.0));
    float fk = clamp(B.g * (rim * 1.5 + exp(-age * 1.1) * 0.6 + smoothstep(0.52, 0.78, big) * 0.55 + dust), 0.0, 1.0); // 성에 깃털
    fk = max(fk, dust * (0.72 + 0.28 * A.g)); fk = max(fk, rim * 0.55); fk = max(fk, uLift * (0.1 + 0.42 * A.g * big + 0.3 * B.g));
    c = mix(c, vec3(0.64, 0.74, 0.82), fk); a = mix(a, 0.97, fk);
    c = mix(c, vec3(0.70, 0.84, 0.93), vein); a = mix(a, 1.0, vein);
    c *= 1.0 - 0.24 * uThin; a *= 1.0 - 0.2 * uThin * (1.0 - fk);
    iRough = mix(0.075 + 0.16 * m, 0.8, fk); iSpec = 1.0 - 0.8 * fk;
    vec2 b = (A.ba - 0.5) * 2.0 * 0.32 + (texture2D(tA, uv * 0.31 + 0.7).ba - 0.5) * 2.0 * 0.22; b = mix(b, b * 2.0, fk);
    iN = normalize(up - normalize(eD) * b.x - normalize(eS) * b.y);
    a *= iCov;
  } else { // 길 밖: 풀·흙 위에 하얀 서리
    float w = vD.z * (0.62 + 0.5 * B.g + 0.35 * (big - 0.5)); a = clamp(w * 1.25 - (1.0 - vD.z) * (1.0 - B.r) * 1.3, 0.0, 0.94) * iCov;
    c = mix(vec3(0.46, 0.57, 0.65), vec3(0.70, 0.78, 0.85), clamp(B.g * 0.8 + A.g * 0.4, 0.0, 1.0)); iRough = 0.85; iSpec = 0.12 * a; vec2 b = (A.ba - 0.5) * 1.6; iN = normalize(up - normalize(eD) * b.x - normalize(eS) * b.y);
  }
  diffuseColor = vec4(c, a);
}`;
const STRIP_OUT = /* glsl */ `
{ vec3 R = reflect(-normalize(cameraPosition - vWp), iN); float low = mix(0.5, 1.0, smoothstep(-0.02, 0.3, R.y)); // (낮게 비치는 데는 산과 나무가 가림)
  vec3 sp = reflectedLight.directSpecular; sp = sp * 1.6 / (1.0 + dot(sp, vec3(0.33)) * 0.55); // 해·달이 비친 자리가 하얗게 날아가지 않게
  float gl = 0.0;
#if DEPTH > 1
  { vec2 g = floor(vWp.xz * 30.0); float h = h13(g); gl = step(0.9962, fract(h + dot(cameraPosition.xz, vec2(0.13, 0.17)) * (0.4 + h))) * (1.0 - smoothstep(5.0, 22.0, length(vWp - cameraPosition))) * iRough; } // 서리 반짝임
#endif
  gl_FragColor = vec4(totalDiffuse * diffuseColor.a + (sp + reflectedLight.indirectSpecular * low) * iSpec * iCov + (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) * gl * 6.0 * diffuseColor.a + vec3(0.42, 0.62, 0.74) * iGlow * 0.16 * iCov, diffuseColor.a); }`; // (막 언 자리는 어두운 데서 잠깐 희미하게 빛남)
function stripMaterial(U, depth) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.defines = { DEPTH: depth };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${STRIP_V}`).replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz; vWn = normalize(normal); vD = aD; vI = vec3(texelFetch(tF, ivec2(int(aD.x + 0.5), 0), 0).xy, aS);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${STRIP_F}`).replace('#include <map_fragment>', STRIP_MAP).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = iRough;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(iN, 0.0)).xyz);').replace('#include <opaque_fragment>', STRIP_OUT).replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.customProgramCacheKey = () => `ice-strip-${depth}`; return m;
}

// ---------- 솟아오르는 얼음판 ----------
// 볼록한 판을 앞뒤로 두께를 주고 모서리를 깎음 → 면마다 따로인 점 (각진 빛)
function slab(B, poly, th, bevel, M, axis, len, late) {
  const n = poly.length, cx = poly.reduce((a, p) => a + p[0], 0) / n, cy = poly.reduce((a, p) => a + p[1], 0) / n, inn = poly.map(([x, y]) => { const l = Math.hypot(x - cx, y - cy) || 1, k = Math.max(0, 1 - bevel / l); return [cx + (x - cx) * k, cy + (y - cy) * k]; });
  const at = (x, y, z) => new V(x, y, z).applyMatrix4(M), face = (pts, uv, e) => { // pts: 볼록 다각형 (바깥에서 보아 반시계)
    const p = pts.map((q) => at(...q)), nn = new V().subVectors(p[1], p[0]).cross(new V().subVectors(p[2], p[0])).normalize(), b = B.n; p.forEach((q, i) => { B.P.push(q.x, q.y, q.z); B.N.push(nn.x, nn.y, nn.z); B.U.push(uv[i][0], uv[i][1], clamp(q.y / 1.6, 0, 1), e[i]); B.A.push(axis.x * len, axis.y * len, axis.z * len, late); B.n++; }); for (let i = 1; i < p.length - 1; i++) B.I.push(b, b + i, b + i + 1);
  };
  const h = th / 2, rev = (a) => a.slice().reverse(), E1 = inn.map(() => 0.25);
  face(inn.map(([x, y]) => [x, y, h]), inn, E1); face(rev(inn).map(([x, y]) => [x, y, -h]), rev(inn), E1);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = poly[i], b = poly[j], c = inn[i], d = inn[j], g = h - bevel * 0.7; if (a[1] < -0.2 && b[1] < -0.2) continue; // (땅속 옆면은 안 만듦)
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), o = i * 2.37, S0 = [o, 0.7], S1 = [o + l, 0.7]; face([[a[0], a[1], g], [b[0], b[1], g], [d[0], d[1], h], [c[0], c[1], h]], [a, b, d, c], [1, 1, 0.5, 0.5]); face([[b[0], b[1], -g], [a[0], a[1], -g], [c[0], c[1], -h], [d[0], d[1], -h]], [b, a, c, d], [1, 1, 0.5, 0.5]); face([[b[0], b[1], g], [a[0], a[1], g], [a[0], a[1], -g], [b[0], b[1], -g]], [S1, S0, [o, 0.7 + th], [o + l, 0.7 + th]], [1, 1, 1, 1]); }
}
const cut = (poly, nx, ny, k) => { const o = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = a[0] * nx + a[1] * ny - k, db = b[0] * nx + b[1] * ny - k; if (da <= 0) o.push(a); if (da * db < 0) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
const hull = (P) => { const a = P.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]), c = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), half = (L) => { const h = []; for (const p of L) { while (h.length > 1 && c(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }; return [...half(a), ...half(a.reverse())]; };
// 무리 하나: +x = 길 바깥. 큰 판이 바깥·앞으로 기대어 겹치고, 사이에 뾰족한 조각
function cluster(seed, few) {
  let s = seed * 9301 + 49297; const R = (a, b) => { s = (s * 16807) % 2147483647; return a + (s / 2147483647) * (b - a); }; for (let i = 0; i < 5; i++) R(0, 1);
  const B = { P: [], N: [], U: [], A: [], I: [], n: 0 }, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), n = few ? 2 : 3 + (seed % 2);
  for (let i = 0; i < n; i++) {
    const w = R(0.62, 1.25) * (i ? 0.8 : 1.1), h = R(1.5, 2.5) * (i ? 0.72 : 1); let p = [[-w, -0.9], [w, -0.9], [w, h], [-w, h]]; // 위쪽을 비스듬히 여러 번 잘라 깨진 모양으로
    p = cut(p, R(0.55, 1.1), 1, h * R(0.72, 0.95)); p = cut(p, -R(0.35, 1.3), 1, h * R(0.7, 0.98)); p = cut(p, R(1.6, 4), 1, w * R(1.6, 2.6) + h * 0.35); p = cut(p, -R(1.8, 5), 1, w * R(1.8, 3) + h * 0.3); if (p.length < 3) continue; { const low = p.filter((a) => a[1] < -0.85).map((a) => a[0]); if (low.length < 2 || Math.max(...low) - Math.min(...low) < w) { p = p.filter((a) => a[1] > -0.85); const xs = p.map((a) => a[0]); const x0 = Math.min(...xs), x1 = Math.max(...xs); p = hull([...p, [x0 * 0.9, -0.9], [x1 * 0.9, -0.9]]); } }
    E.set(R(-0.16, 0.16), Math.PI / 2 + R(-0.55, 0.55) + (i % 2 ? 0.5 : 0), 0); Q.setFromEuler(E); const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(R(-0.32, 0.1), 0, -R(0.24, 0.62))); Q.premultiply(lean);
    M.compose(new V(R(-0.25, 0.75) + i * 0.16, R(-0.18, 0.02), (i - (n - 1) / 2) * R(0.62, 0.95)), Q, new V(1, 1, 1)); slab(B, p, R(0.12, 0.24), few ? 0.03 : 0.045, M, new V(0, 1, 0).applyQuaternion(Q), h + 0.7, R(0, 0.12) + i * 0.05);
  }
  for (let i = 0; i < (few ? 2 : 5); i++) { // 뾰족한 조각: 다섯 모 기둥이 끝에서 한 점으로
    const h = R(0.45, 1.25), r = h * R(0.1, 0.17), k = 5, a0 = R(0, 6.28), tip = new V(R(-0.3, 0.3) * r, h, R(-0.3, 0.3) * r), ring = (y, m) => Array.from({ length: k }, (_, j) => { const a = a0 + (j / k) * 6.2832; return new V(Math.cos(a) * r * m * (1 + 0.25 * Math.sin(j * 2.3 + seed)), y + (y > 0 ? 0.12 * h * Math.sin(j * 1.9 + i) : 0), Math.sin(a) * r * m); });
    const lo = ring(-0.9, 1.35), mi = ring(h * R(0.45, 0.68), 0.82); Q.setFromEuler(new THREE.Euler(R(-0.5, 0.3), 0, -R(0.05, 0.85))); M.compose(new V(R(-0.7, 0.9), 0, R(-1.25, 1.25)), Q, new V(1, 1, 1)); const ax = new V(0, 1, 0).applyQuaternion(Q), late = R(0.02, 0.2);
    const tri = (pts, e) => { const p = pts.map((q) => q.clone().applyMatrix4(M)), nn = new V().subVectors(p[1], p[0]).cross(new V().subVectors(p[2], p[0])).normalize(), b = B.n; p.forEach((q, j) => { B.P.push(q.x, q.y, q.z); B.N.push(nn.x, nn.y, nn.z); B.U.push(pts[j].x * 1.4 + i, pts[j].y, clamp(q.y / 1.6, 0, 1), e[j]); B.A.push(ax.x * (h + 0.4), ax.y * (h + 0.4), ax.z * (h + 0.4), late); B.n++; }); for (let j = 1; j < p.length - 1; j++) B.I.push(b, b + j, b + j + 1); };
    for (let j = 0; j < k; j++) { const q = (j + 1) % k; tri([lo[q], lo[j], mi[j], mi[q]], [0.4, 0.4, 0.75, 0.75]); tri([mi[q], mi[j], tip], [0.75, 0.75, 1]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.N, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(B.U, 4)); g.setAttribute('aX', new THREE.Float32BufferAttribute(B.A, 4)); g.setIndex(B.I); return g;
}
const SHARD_V = /* glsl */ `
attribute vec4 aU; attribute vec4 aX; attribute vec4 iS; ${FROST_V}
varying vec4 vU; varying vec3 vWp; varying vec3 vWn; varying float vSd;
vec3 rise(vec3 p) { // iS: 언 때, 표본 번호, 씨앗, 더 늦게 솟는 초
  vec2 ab = texelFetch(tF, ivec2(int(iS.y + 0.5), 0), 0).xy; float t = uT - iS.x - iS.w - aX.w; if (t <= 0.0 || abs(ab.x - iS.x) > 0.002) return vec3(0.0, -60.0, 0.0);
  float g = 1.0 - exp(-8.5 * t) * cos(13.0 * t), s = smoothstep(-0.3, 0.5, ab.y - uT - 0.35 * iS.z); if (s <= 0.0) return vec3(0.0, -60.0, 0.0);
  return p - aX.xyz * (1.0 - g * s) * 1.04; }`;
const SHARD_F = /* glsl */ `
varying vec4 vU; varying vec3 vWp; varying vec3 vWn; varying float vSd; uniform sampler2D tA, tB; uniform float uTile;`;
const SHARD_LIGHT = /* glsl */ `
#include <lights_fragment_end>
{ // 속: 뒤쪽 하늘이 꺾여 비침 + 뿌연 얼음 + 모서리
  vec3 vw = normalize(cameraPosition - vWp), n = normalize(vWn); if (dot(n, vw) < 0.0) n = -n; float nv = max(dot(n, vw), 0.0), thin = vU.w * vU.w;
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
  vec3 T = refract(-vw, n, 0.763); vec3 tr = textureCubeUV(envMap, envMapRotation * T, 0.22 + 0.4 * iMilk).rgb * envMapIntensity;
  vec3 tint = exp(-vec3(1.05, 0.42, 0.30) * (0.3 + 1.0 * (1.0 - thin)) * (0.5 + 0.4 / (nv + 0.3))); tr = mix(tr, vec3(dot(tr, vec3(0.3, 0.5, 0.2))) * vec3(0.94, 1.0, 1.03), 0.72) * 1.15; // (파란 하늘이 너무 짙지 않게)
  reflectedLight.indirectDiffuse += tr * tint * (1.0 - iFrost) * (0.62 + 0.5 * thin);
#endif
  reflectedLight.directSpecular = reflectedLight.directSpecular * 1.5 / (1.0 + dot(reflectedLight.directSpecular, vec3(0.33)) * 0.5);
}`;
function shardMaterial(U, depthOnly) {
  const vs = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SHARD_V}`).replace('#include <begin_vertex>', 'vec3 transformed = rise(position); vU = aU; vSd = iS.z;'); };
  if (depthOnly) { const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); d.onBeforeCompile = vs; d.customProgramCacheKey = () => 'ice-shard-depth'; return d; }
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    vs(s); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vWn = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SHARD_F}\nfloat iMilk, iFrost, iRough;`)
      .replace('#include <map_fragment>', `{ vec2 uv = vU.xy / uTile * 1.6 + vSd * 7.3; vec4 A = texture2D(tA, uv); float fr = texture2D(tB, uv * 1.7).g, foot = 1.0 - smoothstep(0.02, 0.42, vU.z + (A.g - 0.5) * 0.3);
  iMilk = clamp(A.g * 0.7 + 0.12, 0.0, 1.0); iFrost = clamp(foot * 0.92 + fr * (0.2 + 0.5 * vU.w) + smoothstep(0.55, 1.0, normalize(vWn).y) * 0.65, 0.0, 0.95); iRough = mix(0.08 + 0.2 * iMilk, 0.78, iFrost);
  vec3 c = vec3(0.16, 0.25, 0.29) * (0.45 + iMilk) + vec3(0.55, 0.70, 0.77) * (A.r * 0.75 + vU.w * vU.w * 0.16); diffuseColor.rgb = mix(c, vec3(0.76, 0.85, 0.91), iFrost); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = iRough;').replace('#include <lights_fragment_end>', SHARD_LIGHT);
  };
  m.customProgramCacheKey = () => 'ice-shard'; return m;
}

// 구운 그림 한 장(2×2) → tA (금, 뿌연 정도·기포, 기울기 x·y), tB (성에가 자라는 차례, 성에)
function split(img, n) {
  const c = document.createElement('canvas'), m = n * 2; c.width = c.height = m; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, m, m);
  const d = g.getImageData(0, 0, m, m).data, A = new Uint8Array(n * n * 4), B = new Uint8Array(n * n * 2), h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, a = (y * m + x) * 4, b = a + n * 4, e = ((y + n) * m + x) * 4, f = e + n * 4; A[i * 4] = d[a]; A[i * 4 + 1] = d[b]; B[i * 2] = d[e]; B[i * 2 + 1] = d[f]; h[i] = d[b] * 0.02 - d[a] * 0.006 + d[f] * 0.0016; }
  const k = (52 * n) / 1024; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, X = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)], Y = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]; A[i * 4 + 2] = clamp(127.5 + X * k, 0, 255); A[i * 4 + 3] = clamp(127.5 + Y * k, 0, 255); }
  const tex = (D, f) => { const t = new THREE.DataTexture(D, n, n, f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  return [tex(A, THREE.RGBAFormat), tex(B, THREE.RGFormat)];
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new V(), _s = new V();
export class IceView {
  constructor(scene, tier = 'high') {
    this.scene = scene; this.q = tier === 'min' || tier === 'low' ? 'low' : tier === 'mid' ? 'mid' : 'high'; this.k = this.q === 'low' ? 0.45 : this.q === 'mid' ? 0.75 : 1; this.cars = new Map(); this.warm = 0; this.kick = 0; this.near = 0; this.mist = 1; /* 눈가루의 양 (컷신에서는 주인공을 안 가리게 적게) */ this.F = null; this.mesh = null;
    const z = new THREE.DataTexture(new Uint8Array(4), 1, 1); z.needsUpdate = true; this.U = { tA: { value: z }, tB: { value: z }, tF: { value: null }, uT: { value: 0 }, uTile: { value: 8 }, uEdge: { value: 8 }, uLift: { value: 0 }, uThin: { value: 0 } };
    this.ready = new Promise((ok) => new THREE.ImageLoader().load(asset('assets/fx/ice.webp'), (img) => { try { [this.U.tA.value, this.U.tB.value] = split(img, this.q === 'low' ? 512 : 1024); } catch (e) { console.warn('ice texture', e); } ok(); }, undefined, () => { console.warn('ice texture'); ok(); }));
  }
  get meshes() { return this.mesh ? [this.mesh, ...this.shards] : []; }
  _build(track) {
    this.track = track; const N = track.count, S = buildStrip(track, track.ground), U = this.U; this.S = S; this.F = new Frost(N); this.FD = new Float32Array(N * 2).fill(-1e6); const t = (U.tF.value = new THREE.DataTexture(this.FD, N, 1, THREE.RGFormat, THREE.FloatType)); t.needsUpdate = true; U.uTile.value = S.tile; U.uEdge.value = track.wallHalf + 0.28;
    const add = (m, name, order) => { m.name = name; m.frustumCulled = false; m.renderOrder = order; m.visible = false; this.scene.add(m); return m; };
    this.mesh = add(new THREE.Mesh(S.g, stripMaterial(U, this.q === 'low' ? 0 : this.q === 'mid' ? 2 : 4)), 'ice-ground', -1); this.mesh.receiveShadow = this.q !== 'low'; S.g.setDrawRange(0, 0);
    const mat = shardMaterial(U), dep = shardMaterial(U, true), cap = (this.cap = SHARD.cap[this.q]);
    this.shards = Array.from({ length: SHARD.kinds[this.q] }, (_, i) => { const g = cluster(i + 1, this.q === 'low'); g.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage)); const m = new THREE.InstancedMesh(g, mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = dep; m.castShadow = this.q !== 'low'; m.receiveShadow = false; m.count = 0; m.at = 0; m.end = -1; return add(m, `ice-shard${i}`, 0); });
  }
  clear() { this.cars.clear(); this.kick = this.near = 0; if (!this.mesh) return; this.F.a.fill(-1e6); this.F.b.fill(-1e6); this.F.end = -1e6; this.FD.fill(-1e6); this.U.tF.value.needsUpdate = true; this.mesh.visible = false; for (const m of this.shards) { m.count = m.at = 0; m.visible = false; } }
  // 그 자리가 얼마나 얼었나 0~1 (js/env/wreck.js: 바퀴에서 튀는 얼음 가루)
  at(i) { return this.F ? this.F.k(i) : 0; }

  // 표본 j가 막 언 순간: 얼음판을 세우고 가루를 뿌림. q: 썰매에서 몇 칸, burst: 켠 순간의 물결인가
  _freeze(j, q, burst, W, E) {
    const T = this.track, F = this.F, seg = T.seg, x = T.x[j], y = T.y[j], tx = T.tx[j], ty = T.ty[j], z = T.z[j], gap = Math.max(1, Math.round(SHARD.gap[this.q] / seg)), bare = T.bridge[j] || (T.tunnel && T.s[j] > T.tunnel[0] && T.s[j] < T.tunnel[1]); if (T.gap && T.inGap(T.s[j])) return;
    const e = T.wallHalf + 0.3 + (T.wide ? T.wide[j] : 0);
    if (!bare) for (const sd of [1, -1]) { // (다리·터널에는 안 세움)
      if ((j + (sd > 0 ? 0 : gap >> 1)) % gap) continue; const h = hash(j * 2 + (sd > 0 ? 1 : 0)), h2 = hash(j * 3.7 + sd); if (h < 0.1) continue;
      const d = e + 1.0 + (T.city ? 0.9 : 3.2) * h2 * h2, s = (0.62 + 1.0 * h * h) * (T.city ? 0.72 : 1);
      const px = x - ty * sd * d, py = y + tx * sd * d; const g = T.ground.at(px, py, { px: x, py: y, d: 0, nx: -ty, ny: tx, tx, ty, z, gz: T.gz[j], s: T.s[j], i: j, bridge: false, gapS: T.gap ? T.s[j] : null }, {}).h; if (g < 0.2 || Math.abs(g - z) > (T.city ? 0.6 : 3.2)) continue;
      const M = this.shards[Math.floor(h2 * 97) % this.shards.length], i = M.at; M.at = (i + 1) % this.cap; M.count = Math.max(M.count, i + 1);
      // 무리의 +x(바깥)를 길 바깥 (화면 좌표 (−ty·sd, −tx·sd))으로 돌림
      _q.setFromEuler(_e.set(0, Math.atan2(tx * sd, -ty * sd) + (h - 0.5) * 0.7, 0)); M.setMatrixAt(i, _m.compose(_p.set(px, g - 0.05, -py), _q, _s.set(s, s * (0.85 + 0.4 * h2), s))); M.geometry.attributes.iS.array.set([F.a[j], j, h2, Math.abs(d) * 0.011 + 0.05], i * 4); M.instanceMatrix.needsUpdate = true; M.geometry.attributes.iS.needsUpdate = true;
      if (Math.hypot(px - W.view.x, -py - W.view.z) < FAR) this._crack(px, g, -py, s, W);
    }
    // 어는 앞머리: 길을 가로질러 하얀 가루가 피어오름
    if (q * seg < 5 || Math.hypot(x - W.view.x, -y - W.view.z) > FAR) return; E.em = (E.em || 0) + (burst ? 4.4 : 2.2) * this.k * seg * this.mist; const fx = W.fx.main;
    while (E.em >= 1) { E.em -= 1; const d = rand(-e, e), v = rand(1.2, burst ? 5 : 3.2), s1 = rand(2.4, burst ? 5.4 : 4.2), l = rand(0.5, 1.05), w = rand(0.86, 1); fx.smoke.emit(x - ty * d + rand(-0.5, 0.5), z + 0.12 + s1 * 0.16, -(y + tx * d) + rand(-0.5, 0.5), tx * rand(0, 9) + rand(-1, 1), v * 0.55, -ty * rand(0, 9) + rand(-1, 1), l, 1.7, s1 * 1.3, 0.80 * w, 0.88 * w, 0.96 * w, burst ? 0.042 : 0.036, 0.01); }
    for (let i = 0; i < 2.4 * this.k * seg; i++) { const d = rand(-e, e), s = rand(0.012, 0.045); fx.chip.emit(x - ty * d, z + 0.05, -(y + tx * d), tx * rand(-1, 7) + rand(-1.5, 1.5), rand(1.5, burst ? 7 : 4.6), -ty * rand(-1, 7) + rand(-1.5, 1.5), rand(0.45, 1.1), s, s, 0.68, 0.84, 0.94, 1, 1, z + 0.02); }
  }
  // 얼음판이 땅을 뚫고 나옴: 조각과 눈가루
  _crack(x, y, z, s, W) {
    const fx = W.fx.main, n = Math.round(7 * this.k); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = rand(0.6, 2.6), q = rand(0.02, 0.075) * (0.5 + s * 0.6); fx.chip.emit(x + Math.cos(a) * 0.5 * s, y + rand(0.1, 0.7) * s, z + Math.sin(a) * 0.5 * s, Math.cos(a) * v, rand(2, 6) * (0.6 + 0.4 * s), Math.sin(a) * v, rand(0.7, 1.4), q, q, 0.62, 0.80, 0.90, 1, 1, y + 0.02); }
    for (let i = 0; i < Math.max(1, n * 0.4); i++) { const e = rand(1.2, 2.4) * (0.5 + 0.5 * s), a = Math.random() * 6.283; fx.smoke.emit(x + Math.cos(a) * 0.4 * s, y + e * 0.3, z + Math.sin(a) * 0.4 * s, Math.cos(a) * rand(0.4, 1.6), rand(0.5, 1.8), Math.sin(a) * rand(0.4, 1.6), rand(0.6, 1.3), 1.4 * s, e * 1.9, 0.80, 0.88, 0.96, 0.04, 0.02); }
  }

  // list = [[그림, 보기]] (js/scene.js), W = js/env/wreck.js
  update(list, dt, W, expo = 0.387) {
    const T = W.track; this.U.uThin.value = T.city ? 1 : 0; this.U.uLift.value = T.city ? 0 : clamp((expo - 0.4) / 0.6, 0, 1); let any = false; for (const [g] of list) if (g && g.sled) any = true; // (썰매가 나오는 판에서만 만듦 — 출발 전에)
    if (!this.mesh) { if (!any || !T.ground) return; this._build(T); } const F = this.F, U = this.U; F.t += dt; U.uT.value = F.t; this.kick *= Math.exp(-dt * 3.2); let near = 0, dirty = false;
    list.forEach(([g, v], k) => {
      const on = !!g && !!v && !v.gone && !!g.sled && !!v.ult; let E = this.cars.get(k); if (!on) { if (E) this.cars.delete(k); return; }
      if (!E) { this.cars.set(k, (E = { t: 0 })); this._start(v, W); } E.t += dt; let i = v.hint; if (!(i >= 0)) i = T.closest(v.x, v.y, -1, v.z).i; if (v.z - T.z[i] > ICE.up || dt <= 0) return;
      const t1 = E.t - STAMP + 0.02, was = t1 - dt, wave = ICE.wave * was < ICE.r; if (was < 0 && t1 >= 0) this._slam(v, W); if (t1 >= 0) F.spread(i, T.seg, t1, null, (j, q) => { this._freeze(j, q, wave, W, E); }); dirty = true; const D = Math.hypot(v.x - W.view.x, v.y + W.view.z); near = Math.max(near, clamp(1.2 - D / 70, 0, 1)); this._around(E, v, i, dt, W);
    });
    this.near = near; const on = F.on;
    if (on || dirty) { const D = this.FD; for (let i = 0; i < F.n; i++) { D[i * 2] = F.a[i]; D[i * 2 + 1] = F.b[i]; } U.tF.value.needsUpdate = true; } // (표본 2천여 개 = 16KB)
    const warm = this.warm > 0; if (warm) this.warm--;
    this.mesh.visible = on || warm; if (on) this._range(F); else this.mesh.geometry.setDrawRange(0, 6);
    for (const m of this.shards) { m.visible = (on || warm) && (m.count > 0 || warm); if (warm && !m.count) { m.setMatrixAt(0, _m.makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true; m.count = 1; } if (!on && !warm) m.count = m.at = 0; }
  }
  // 언 데만 그림: 처음 언 표본 ~ 마지막 (한 바퀴 이음매에 걸치면 전부)
  _range(F) {
    const n = F.n, t = F.t; let a = 0; while (a < n && F.b[a] <= t) a++; let b = n - 1; while (b > a && F.b[b] <= t) b--; const f = this.S.first; if (a >= n) { this.mesh.geometry.setDrawRange(0, 0); return; } a = Math.max(0, a - 1); this.mesh.geometry.setDrawRange(f[a], f[b + 1] - f[a]);
  }
  // 켜는 순간: 몸을 일으키며 방울이 울림 (쿵 하고 어는 소리는 앞발이 땅을 찍을 때)
  _start(v, W) { W.sounds.push({ k: 'bells-up', x: v.x, y: v.y, gain: 0.6, rate: 1.1 }); }
  // 앞발이 땅을 찍음: 발밑에서 얼음 조각이 튀고, 썰매 둘레로 눈가루가 확 퍼지고 땅이 울림
  _slam(v, W) {
    W.sounds.push({ k: 'ice-on', x: v.x, y: v.y, gain: 1, rate: 1 });
    const D = Math.hypot(v.x - W.view.x, v.y + W.view.z); this.kick = Math.max(this.kick, clamp(1.1 - D / 60, 0, 1)); if (D > FAR) return; const n0 = this.mist;
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading), vx = (v.u || 0) * ch, vz = -(v.u || 0) * sh, fx = W.fx.main, hx = v.x + 0.42 * ch, hz = -(v.y + 0.42 * sh);
    for (let i = 0; i < 90 * this.k * n0; i++) { const a = Math.random() * 6.283, s = rand(8, 30), e = rand(2.2, 4.6), l = rand(0.45, 0.95); fx.smoke.emit(v.x + Math.cos(a) * 1.6, v.z + 0.3 + e * 0.2, -v.y + Math.sin(a) * 1.6, vx * 0.9 + Math.cos(a) * s, rand(0.2, 1.6), vz * 0.9 + Math.sin(a) * s, l, 1.8, e * 1.3, 0.82, 0.90, 0.98, 0.04, 0.01); }
    for (let i = 0; i < 34 * this.k; i++) { const a = Math.random() * 6.283, s = rand(3, 9), e = rand(0.5, 1.1); fx.smoke.emit(hx + Math.cos(a) * 0.3, v.z + 0.1 + e * 0.2, hz + Math.sin(a) * 0.3, vx * 0.95 + Math.cos(a) * s, rand(0.2, 1.4), vz * 0.95 + Math.sin(a) * s, rand(0.25, 0.6), 0.3, e, 0.84, 0.92, 1.0, 0.10, 0.02); } // 발밑에서 낮게 퍼지는 찬 김
    for (let i = 0; i < 110 * this.k; i++) { const a = Math.random() * 6.283, s = rand(2, 13), q = rand(0.012, 0.055); fx.chip.emit(hx + Math.cos(a) * 0.3, v.z + 0.06, hz + Math.sin(a) * 0.3, vx * 0.96 + Math.cos(a) * s, rand(2, 8.5), vz * 0.96 + Math.sin(a) * s, rand(0.6, 1.3), q, q, 0.66, 0.84, 0.94, 1, 1, v.z + 0.02); }
  }
  // 쓰는 동안: 썰매 둘레에 반짝이는 얼음 알갱이가 떠다니고, 땅을 기는 찬 김이 흐름
  _around(E, v, i, dt, W) {
    if (Math.hypot(v.x - W.view.x, v.y + W.view.z) > 120) return; const T = this.track, fx = W.fx.main, e = T.wallHalf, n = T.count; E.dd = (E.dd || 0) + dt * 90 * this.k; E.mm = (E.mm || 0) + dt * 26 * this.k * this.mist;
    const spot = (r0, r1) => { const j = (((i + Math.round(rand(r0, r1) / T.seg)) % n) + n) % n, d = rand(-e - 3, e + 3); return [T.x[j] - T.ty[j] * d, T.z[j], -(T.y[j] + T.tx[j] * d)]; }; const lit = Math.min(3, 0.5 + 0.5 * (W.uni.uSun.value.y + W.uni.uAmb.value.y));
    while (E.dd >= 1) { E.dd -= 1; const [x, y, z] = spot(4, 46), b = rand(0.4, 1.5) * lit, s = rand(0.006, 0.016); fx.spark.emit(x, y + rand(0.2, 3.4), z, rand(-0.7, 0.7), rand(-0.5, 0.4), rand(-0.7, 0.7), rand(0.4, 1.1), s, s * 0.6, b * 0.86, b * 0.96, b * 1.1, 1, 0.02, y + 0.02); }
    while (E.mm >= 1) { E.mm -= 1; const [x, y, z] = spot(8, 44), s = rand(3, 6), l = rand(0.9, 1.8); fx.smoke.emit(x, y + s * 0.2, z, rand(-1.4, 1.4), rand(0.05, 0.35), rand(-1.4, 1.4), l, s * 0.5, s, 0.80, 0.88, 0.96, 0.045, 0); }
  }
}
