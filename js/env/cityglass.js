// 도시 맵의 유리 빌딩 (2026-12-22 사용자 사진: 깨끗한 유리 빌딩 · 파랑·보라 네온 · 거울처럼 젖은 길. "너무 낡은데 난 이런 분위기를 원해")
//   창문은 그림이 아니라 셰이더가 방 안을 계산해 그림 (천장등 줄·안쪽 벽·책상·사람 그림자가 보는 각도에 따라 움직임) → 상자 하나에 삼각형 12개
//   유리에는 둘레 도시(uEnv)가 비치고, 길 바로 옆 건물(hero)에는 달리는 탈것(uMir)도 비침
import * as THREE from 'three';

// 화면이 같이 쓰는 셰이더 조각: 난수 · 가장자리 부드러운 줄 · 밤공기
export const CITY_GLSL = /* glsl */ `
float h11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// per마다 있는 너비 w 줄이 폭 f 픽셀을 덮는 몫 (멀어져도 안 반짝거림)
float bar(float x, float per, float w, float f) {
  float g = max(f / per, 1e-4), k = min(w / per, 1.), a = x / per + .5 * k, p0 = a - .5 * g, p1 = a + .5 * g;
  return clamp((floor(p1) * k + min(fract(p1), k) - floor(p0) * k - min(fract(p0), k)) / g, 0., 1.);
}
vec3 ledCol(float k) { return k < .42 ? vec3(.07, .30, 1.) : k < .62 ? vec3(.05, .62, 1.) : k < .86 ? vec3(.42, .10, 1.) : vec3(1., .07, .62); }
// 밤공기: 지평선은 도시 불빛에 물든 보라, 위는 짙은 남색
vec3 nightAir(vec3 d) {
  float y = max(d.y, 0.), az = .5 + .5 * sin(atan(d.z, d.x) * 2. + .8);
  vec3 low = mix(vec3(.030, .042, .210), vec3(.130, .034, .215), az);
  return mix(low, vec3(.0050, .0065, .030), 1. - exp(-y * 3.4));
}
vec3 cityFog(vec3 c, vec3 w) {
  vec3 d = w - cameraPosition; float L = length(d);
  return mix(nightAir(d / L), clamp(c, 0., 40.), exp(-L * .0024 * exp(-max(w.y - 30., 0.) * .0045)));
}`;

const VERT = /* glsl */ `
invariant gl_Position;
attribute vec3 iPos; attribute vec4 iSize, iA, iB;
varying vec3 vW, vN, vT; varying vec2 vP; flat varying vec4 vA, vB; flat varying vec2 vF;
void main() {
  vec3 l = position * vec3(iSize.z, iSize.y, iSize.x); float c = cos(iSize.w), s = sin(iSize.w);
  mat3 R = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
  vec3 t = cross(vec3(0., 1., 0.), normal);
  vW = iPos + R * l; vN = R * normal; vT = R * t; vA = iA; vB = iB;
#ifdef ROUND
  vF = vec2(3.14159 * iSize.x, iSize.y); vP = vec2(uv.x * vF.x, l.y);
#else
  vF = vec2(abs(normal.x) > .5 ? iSize.x : iSize.z, iSize.y); vP = vec2(dot(l, t) + .5 * vF.x, l.y);
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;

// iA: 난수 · 층 높이 · 유리 한 장 너비 · 방 하나가 유리 몇 장  /  iB: 켜진 몫 · LED 줄이 몇 층마다 · 모서리 LED · hero(길 옆)
const FRAG = /* glsl */ `
${CITY_GLSL}
uniform samplerCube uEnv; uniform sampler2D uMir; uniform vec2 uRes; uniform float uMirK, uEnvK;
varying vec3 vW, vN, vT; varying vec2 vP; flat varying vec4 vA, vB; flat varying vec2 vF;
vec3 roomCol(float k) { return k < .40 ? vec3(1., .64, .82) : k < .66 ? vec3(.52, .70, 1.) : k < .82 ? vec3(.16, .48, 1.) : k < .94 ? vec3(.62, .20, 1.) : vec3(1., .66, .46); }
// 방 안: q = 유리 위 자리(방 왼쪽 아래에서 m), d = 보는 쪽(옆, 위, 안쪽), 크기 R = 너비·높이·깊이
vec3 room(vec2 q, vec3 d, vec3 R, vec2 id, vec3 C, float f, float hero) {
  if (abs(d.x) < 1e-3) d.x = 1e-3; if (abs(d.y) < 1e-3) d.y = 1e-3; vec3 iv = 1. / d;
  float ty = d.y > 0. ? (R.y - q.y) * iv.y : -q.y * iv.y, tx = d.x > 0. ? (R.x - q.x) * iv.x : -q.x * iv.x, tz = R.z * iv.z, t = min(min(tx, ty), tz);
  vec3 h = vec3(q, 0.) + d * t, col; float g = f * (1. + t * .12) / max(d.z, .25), fade = exp(-h.z * .075);
  float strip = bar(h.z - 1.5, 2.7, .17, g) * (1. - bar(h.x, 3.6, .5, g)); // 천장등: 앞면과 나란한 긴 줄
  if (t == ty && d.y > 0.) col = C * (.10 + .30 * exp(-abs(mod(h.z - .15, 2.7) - 1.35) * 1.9)) * (1. - .45 * bar(h.x, 1.2, .06, g)) + mix(C, vec3(1.), .35) * strip * 6.5;
  else if (t == ty) col = C * (.035 + .55 * strip);
  else if (t == tz) { // 안쪽 벽: 칸막이·화면·선반
    vec2 c = floor(vec2(h.x / 2.4, h.y / 1.25)), e = fract(vec2(h.x / 2.4, h.y / 1.25)); float k = h12(c + id * 3.7);
    col = C * mix(.05, .34, h.y * h.y / (R.y * R.y)) * (.55 + .7 * h11(c.x + id.x));
    float sc = step(.80, k) * step(.08, e.x) * step(e.x, .92) * step(.14, e.y) * step(e.y, .86);
    col = mix(col, mix(ledCol(fract(k * 57.)), vec3(1.), .25) * 1.3, sc);
    col *= 1. - .6 * bar(h.x, 2.4, .10, g);
  } else col = C * (.05 + .20 * h.y / R.y);
  col *= fade;
  if (hero > .5 && f < .20) { // 가까운 건물만: 책상·의자 더미와 사람
    float k = 1. - smoothstep(.09, .20, f), t3 = 3.4 * iv.z, t1 = 1.3 * iv.z;
    if (t3 < t) { vec2 p = q + d.xy * t3; float c = floor(p.x / .85), a = h11(c * 1.37 + id.x * 9.1 + id.y * 4.3), y = a < .42 ? .74 : a < .62 ? 1.18 : a < .70 ? 1.95 : .0; col = mix(col, C * .035, k * step(p.y, y) * step(0., p.x) * step(p.x, R.x)); }
    if (t1 < t) {
      vec2 p = q + d.xy * t1; float c = floor(p.x / 1.05), a = h12(vec2(c, 5.) + id * 1.9), s = .92 + .14 * h11(c + 3.); vec2 e = vec2((fract(p.x / 1.05) - .5) * 1.05 + (a - .1) * .8, p.y) / s;
      float body = length(vec2(e.x, max(abs(e.y - 1.13) - .20, 0.))) - .20, legs = length(vec2(abs(e.x) - .085, max(abs(e.y - .45) - .40, 0.))) - .085, head = length(e - vec2(0., 1.63)) - .115;
      float m = 1. - smoothstep(0., .02 + f, min(min(body, legs), head));
      col = mix(col, C * .022, k * m * step(a, .30));
      col = mix(col, C * .05, k * .8 * bar(p.y - 1.05, 50., .05, f)); // 난간
    }
  }
  return col;
}
void main() {
  vec3 V = vW - cameraPosition; float L = length(V); V /= L;
  if (vN.y > .5) { gl_FragColor = vec4(cityFog(vec3(.004, .005, .010), vW), 1.); return; }
  float FH = vA.y, PW = vA.z, RW = PW * vA.w, sd = vA.x, hero = vB.w, U = clamp(vP.x, 0., vF.x), v = clamp(vP.y, 0., vF.y); // (모서리 픽셀은 면 밖 값이 들어와 터짐)
  vec2 f = fwidth(vP); vec3 N = normalize(vN), T = normalize(vT), d = vec3(dot(V, T), V.y, max(-dot(V, N), .015));
  vec2 pn = floor(vec2(U / PW, v / FH)); float rx = floor(U / RW), fl = pn.y + floor(sd * 911.), SB = hero > .5 ? .55 : .42 + .7 * fract(sd * 7.);
  vec2 id = vec2(rx + floor(sd * 317.), fl), q = vec2(U - rx * RW, v - pn.y * FH);
  // 방의 불: 층 전체가 같은 불인 데도 있고 방마다 다른 데도 있음
  float same = step(h11(fl * 3.7 + 1.), .55), on = step(mix(h12(id), h11(fl * 5.3), same), vB.x), k = mix(h12(id + 7.3), h11(fl * 3.1 + sd * 9.), .75 * same + .1);
  vec3 C = mix(roomCol(k), ledCol(fract(sd * 23.7 + .12 * step(.7, h12(id + 4.)))) * 1.5 + .06, (1. - hero) * mix(.25, .8, fract(sd * 41.))) * on * mix(.45, 1.6, h12(id + 1.9)), avg = C * .30; // (먼 건물은 건물마다 파랑·보라로 물듦)
  float far = max(f.x / PW * .4, f.y / FH), k1 = smoothstep(.10, .30, far), k2 = smoothstep(.5, 1.3, max(f.x / RW, f.y / FH));
  vec3 col = k1 < 1. && on > .5 ? mix(room(vec2(q.x, min(q.y, FH - SB - .01)), d, vec3(RW, FH - SB, hero > .5 ? 11. : 7.), id, C, max(f.x, f.y), hero), avg, k1) : avg;
  col = mix(col, mix(vec3(.24, .25, .40), ledCol(fract(sd * 23.7)) * .55, (1. - hero) * .6) * vB.x, k2) + vec3(.0016, .0022, .006);
  col *= vec3(.80, .90, 1.05);
  // 유리에 비친 도시: 유리 한 장마다 아주 조금 기울어 끊겨 보임
  vec2 j = (h22(pn + sd * 57.) - .5) * mix(.030, .012, hero) * (1. - k1);
  vec3 Np = normalize(N + T * j.x + vec3(0., j.y, 0.)), R = reflect(V, Np), en = textureLod(uEnv, R, mix(1., 4., k1)).rgb * uEnvK;
  float F = .07 + .93 * pow(max(1. - d.z, 0.), 4.6), sp = bar(v + SB * .5, FH, SB, f.y);
  col = mix(col, vec3(.0035, .005, .012), sp);
  col = mix(col, min(en, 6.), F);
  // 달리는 탈것이 비침 (길 바로 옆 건물의 앞면만)
  if (hero > .5 && uMirK > 0.) { vec4 m = texture2D(uMir, gl_FragCoord.xy / uRes + j * vec2(.55, .35) + vec2(0., .0012 * sin(U * 2.1))); col = mix(col, m.rgb, m.a * uMirK * (.58 + .35 * F)); }
  // 창틀: 비스듬히 보면 튀어나온 만큼 넓어 보임
  float dep = hero > .5 ? .10 : .05, mw = .07 + dep * min(abs(d.x) / d.z, 6.), fr = max(bar(U, PW, min(mw, PW * .6), f.x), max(bar(v, FH, .12, f.y), hero > .5 ? bar(v - FH * .30, FH, .05, f.y) : 0.));
  if (hero < .5) fr = max(fr, bar(U, PW * 8., .9, f.x) * step(.45, fract(sd * 13.)));
  col = mix(col, vec3(.0045, .0055, .011) + min(textureLod(uEnv, reflect(V, N), 5.).rgb, 2.) * .10 * uEnvK, fr);
  // LED: 몇 층마다 가로 줄 · 모서리 세로 줄
  vec3 lc = ledCol(fract(sd * 23.7));
  if (vB.y > .5) { float w = .20 + f.y * .35, on2 = bar(v, FH * vB.y, w, f.y), gl = exp(-abs(mod(v + FH * vB.y * .5, FH * vB.y) - FH * vB.y * .5) * 1.7); col += lc * (on2 * 6.5 + gl * .16); }
  if (vB.z > .5) { float e = min(U, vF.x - U), w = .16 + f.x * .4; col += lc * (6. * (1. - smoothstep(w - f.x * .5, w + f.x * .5, e)) + .22 * exp(-e * 1.4)); }
  gl_FragColor = vec4(cityFog(col, vW), 1.);
}`;

// 상자 (바닥 가운데가 원점, 밑면 없음)
function unitBox() { const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); g.setIndex(Array.from(g.index.array).filter((_, i) => i < 18 || i > 23)); return g; }
export function instanced(base, list, attrs) {
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, base.attributes[k]);
  for (const [k, n, fn] of attrs) { const a = new Float32Array(list.length * n); list.forEach((o, i) => a.set(fn(o), i * n)); g.setAttribute(k, new THREE.InstancedBufferAttribute(a, n)); }
  g.instanceCount = list.length; return g;
}
// 건물 덩어리들 → 그물 둘 (깊이만 먼저 → 색은 보이는 데만: 방 계산이 겹쳐 그려지지 않게)
//   덩어리: { x, y(북), z(바닥 높이), a, w, d, h, seed, fh, pw, rooms, lit, led, edge, hero }
export function glassTowers(list, uniforms, round = false) {
  const u = { uEnv: uniforms.uEnv, uMir: uniforms.uMir, uRes: uniforms.uRes, uMirK: uniforms.uMirK, uEnvK: uniforms.uEnvK };
  const base = round ? new THREE.CylinderGeometry(0.5, 0.5, 1, 56, 1, false).translate(0, 0.5, 0) : unitBox();
  const geo = instanced(base, list, [['iPos', 3, (b) => [b.x, b.z, -b.y]], ['iSize', 4, (b) => [b.w, b.h, b.d, b.a]],
    ['iA', 4, (b) => { const W = round ? Math.PI * b.w : b.w, pw = W / Math.max(1, Math.round(W / b.pw)), fh = b.h / Math.max(1, Math.round(b.h / b.fh)); return [b.seed, fh, pw, b.rooms]; }], ['iB', 4, (b) => [b.lit, b.led || 0, b.edge ? 1 : 0, b.hero ? 1 : 0]]]);
  const defines = round ? { ROUND: 1 } : {}, mat = new THREE.ShaderMaterial({ uniforms: u, defines, vertexShader: VERT, fragmentShader: FRAG, depthFunc: THREE.LessEqualDepth });
  const pre = new THREE.ShaderMaterial({ defines, vertexShader: VERT, fragmentShader: 'void main() { gl_FragColor = vec4(0.); }', colorWrite: false });
  const G = new THREE.Group(); [pre, mat].forEach((m, i) => { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = -20 + i; G.add(o); });
  return G;
}
