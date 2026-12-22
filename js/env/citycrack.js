// 도시: 건물에 박아 깨진 창의 셰이더 조각 (2026-12-22 사용자 "건물 닿으면 깨지는거 너무 저퀄이야")
//   창 한 칸씩: 떨어져 나간 칸은 천장·바닥·전선이 보이는 방, 틀에는 뾰족하게 남은 조각, 옆 칸은 조각마다 다르게 비치는 거미줄 금. 유리가 아닌 벽은 패인 자국
//   어느 칸이 깨지는지는 js/env/citybreak.js가 정해 줌
export const HITS = 12; // 한 판에 남아 있는 깨진 자리 수 (넘으면 오래된 것부터 지워짐)
export const DELAY = [0.055, 0.13]; // 맞은 자리에서 멀수록, 위층일수록 늦게 떨어짐 (초/m, 초/층)
export const CRACK_GLSL = /* glsl */ `
uniform vec4 uHitA[${HITS}], uHitB[${HITS}]; uniform uvec2 uHitM[${HITS}]; uniform int uHitN; // A 맞은 자리·때 / B 창 번호·부분(0 유리 1 벽 8 가게)·세기 m / M 떨어진 칸·금 간 칸 (가로 7 × 세로 4 비트)
// 이 창의 상태: x 0 멀쩡 1 금 2 떨어짐, yz 맞은 자리에서 본 이 점 m, w 깨진 지 몇 초. pn 창 번호, lp 창 안 자리 m, sz 창 크기 m
vec4 hurt(vec2 pn, vec2 lp, vec2 sz, float part, vec3 T) {
  vec4 o = vec4(0.); float best = 1e9;
  for (int i = 0; i < uHitN; i++) {
    vec4 A = uHitA[i], B = uHitB[i]; vec3 dv = A.xyz - vW; vec2 c = pn - B.xy + vec2(3., 1.);
    if (dot(dv, dv) > 600. || abs(B.z - part) > .5 || c.x < -.5 || c.x > 6.5 || c.y < -.5 || c.y > 3.5) continue;
    uint bit = 1u << uint(c.y * 7. + c.x + .5); vec2 h = vec2(dot(dv, T), dv.y); float rd = length(max(abs(h + lp - sz * .5) - sz * .5, 0.)), age = uTime - A.w, s = 0.;
    if ((uHitM[i].x & bit) != 0u) s = age > rd * ${DELAY[0]} + ${DELAY[1]} * max(c.y - 1., 0.) ? 2. : 1.; else if ((uHitM[i].y & bit) != 0u && age > rd * .03) s = 1.;
    float r = length(h); if (s > o.x || (s > .5 && s > o.x - .5 && r < best)) { o = vec4(s, -h, age); best = r; }
  }
  return o;
}
// 거미줄 금: 맞은 자리에서 뻗은 곧은 금과, 그 사이를 잇는 곧은 토막 (마디를 이웃 조각과 같이 씀 → 진짜 유리처럼 각진 조각)
float node(float c, float k, float sd) { return (exp2(k / 1.9) - 1.) * .30 * (1. + .30 * (h12(vec2(mod(c + 32., 16.), k) + sd * 30.) - .5)); }
// p 맞은 자리에서 m, aw 화면 한 점의 크기 m → x 금, yz 조각마다 다른 기울기, w 조각의 난수. ce 이 조각의 가운데(맞은 자리에서 m), rim 조각의 테두리
vec4 web(vec2 p, float sd, float aw, out vec2 ce, out float rim) {
  float r = length(p) + 1e-4, a = (atan(p.y, p.x) / 6.2831853 + .5) * 16., c = floor(a), lo, hi; // 부챗살 16개, 금마다 각이 조금씩 다름
  if (a < c + .7 * h11(mod(c, 16.) + sd * 70.)) c -= 1.; lo = c + .7 * h11(mod(c + 16., 16.) + sd * 70.); hi = c + 1. + .7 * h11(mod(c + 1., 16.) + sd * 70.);
  float t0 = lo * .3926991, t1 = hi * .3926991, t = a * .3926991, w0 = t1 - t0, s0 = sin(t - t0), s1 = sin(t1 - t), sw = sin(w0), k = max(floor(log2(1. + r / .30) * 1.9) - 1., 0.), r0 = 0., r1 = 0.;
  for (int i = 0; i < 3; i++) { float A = node(c, k + 1., sd), B = node(c + 1., k + 1., sd); r1 = A * B * sw / max(A * s0 + B * s1, 1e-4); if (r < r1) break; k += 1.; } { float A = node(c, k, sd), B = node(c + 1., k, sd); r0 = k < .5 ? 0. : A * B * sw / max(A * s0 + B * s1, 1e-4); }
  float h = h12(vec2(mod(c + 16., 16.), k) + sd * 41.), l0 = .9 + 3.2 * h11(mod(c + 16., 16.) + sd * 9.), l1 = .9 + 3.2 * h11(mod(c + 17., 16.) + sd * 9.), W = .0065 + aw, g = .0065 / W * .7 + .3, d0 = r * s0, d1 = r * s1, dv = min(r1 - r, k < .5 ? 9. : r - r0);
  float x = max(smoothstep(W, W * .3, d0) * smoothstep(l0, l0 * .6, r), smoothstep(W, W * .3, d1) * smoothstep(l1, l1 * .6, r)), y = smoothstep(W * .85, W * .25, dv) * step(.20 + .06 * k, h) * smoothstep(max(l0, l1), .5 * max(l0, l1), r), tm = (t0 + t1) * .5 - 3.1415927, rm = (node(c, k, sd) + node(c + 1., k + 1., sd)) * .5;
  ce = rm * vec2(cos(tm), sin(tm)); rim = smoothstep(W * 1.6, W * .4, min(min(d0, d1), dv)); return vec4(max(x, y) * g, (h22(vec2(c * 3.1, k * 1.7) + sd * 110.) - .5) * smoothstep(max(l0, l1) * 1.1, max(l0, l1) * .7, r), h);
}
// 깨진 창 안. q 방 왼쪽 아래에서 m, d 보는 쪽(옆·위·안쪽), R 방 크기, C 방의 불빛, shop 가게면 1
vec3 den(vec2 q, vec3 d, vec3 R, vec2 id, vec3 C, float f, bool shop) {
  if (abs(d.x) < 1e-3) d.x = 1e-3; if (abs(d.y) < 1e-3) d.y = 1e-3; vec3 iv = 1. / d;
  float ty = d.y > 0. ? (R.y - q.y) * iv.y : -q.y * iv.y, tx = d.x > 0. ? (R.x - q.x) * iv.x : -q.x * iv.x, tz = R.z * iv.z, t = min(min(tx, ty), tz), fl = .40 + .60 * step(.42, h11(floor(uTime * 12.) + id.x * 3.1 + id.y)), ff = f * (1. + t * .14); // (fl 지직거리는 등)
  vec3 h = vec3(q, 0.) + d * t, n = t == ty ? vec3(0., -sign(d.y), 0.) : t == tz ? vec3(0., 0., -1.) : vec3(-sign(d.x), 0., 0.), lp = vec3(R.x * .42, R.y - .55, 1.9), l = lp - h, alb; float dl = dot(l, l), sd = floor(h12(id + 5.) * 90.);
  if (t == ty && d.y < 0.) { // 바닥: 타일 위에 쌓인 유리 부스러기와 넘어진 것들
    vec2 g = vec2(h.x + h.z * .37, h.z - h.x * .29) / vec2(.052, .036), i = floor(g), e = fract(g) - .5; float a = h12(i), dn = .62 * exp(-h.z * .95), on = step(1. - dn, a) * step(abs(e.x) + abs(e.y) * (.6 + a), .62), k = smoothstep(.03, .10, ff / max(-d.y, .15));
    alb = vec3(.12, .12, .14) * (.75 + .5 * mod(floor(h.x / .6) + floor(h.z / .6), 2.)) * (1. - .5 * max(step(fract(h.x / .6), .03), step(fract(h.z / .6), .03))) + vec3(.55, .70, .80) * mix(on * (.15 + 1.1 * powp(h12(i + 9.), 3.)), dn * .28, k); }
  else if (t == ty) { vec2 c = floor(h.xz / .9), e = fract(h.xz / .9); float a = h12(c + id * 1.3); alb = mix(vec3(.30, .30, .32), vec3(.015), step(.68, a)) * (1. - .7 * max(step(e.x, .045), step(e.y, .045))) * (.8 + .4 * a); } // 판이 빠진 천장
  else { vec2 p = t == tz ? h.xy : h.zy; alb = vec3(.23, .235, .27) * (.6 + .4 * p.y / R.y) * (1. - .5 * step(p.y, .12)); 
    if (shop) { if (p.y < 2.35) alb = goods(p, .34, .42, sd, vec3(.55), ff); alb *= 1. - .8 * step(.90, h12(floor(vec2(p.x / 1.36, p.y / .84)) + id)); }
    else { float x = p.x / 1.5, c = floor(x), u = fract(x), a = h11(c + sd); alb *= 1. - .55 * smoothstep(.02 + ff, 0., abs(u - .5) * 1.5 - .73 + ff); if (a > .62 && p.y < 2.1 && abs(u - .5) < .30) alb = vec3(.05, .05, .062) * (1. - .5 * step(abs(abs(u - .5) - .27), .012)); else if (a < .30 && abs(p.y - 1.5) < .42 && abs(u - .5) < .34) alb = mix(ledCol(a * 3.3), vec3(.8), .5) * .20 * (.5 + step(.5, h12(floor(p / .12)))); } }
  vec3 col = alb * (C * fl * max(dot(n, l), 0.) / sqrt(dl) * 9. / (1.2 + dl) + (uAir[0] * 2.6 + vec3(.10, .11, .17)) * exp(-h.z * .30) + vec3(.34, .32, .33) * exp(-h.z * .42)); float w = f + .006;
  { float t2 = lp.z * iv.z; if (t2 < t) { vec2 p = q + d.xy * t2 - lp.xy; p = mat2(.966, .259, -.259, .966) * p; float s = max(abs(p.x) - .62, abs(p.y) - .028); col = mix(col, (C + .12) * fl * 5., smoothstep(w, 0., s)) + (C + .05) * fl * .10 * exp(-max(length(vec2(max(abs(p.x) - .6, 0.), p.y)), 0.) * 3.); } } // 한쪽만 매달린 형광등
  { float t1 = .55 * iv.z; if (t1 < t) { vec2 p = q + d.xy * t1; for (int k = 0; k < 3; k++) { float a = h12(id + float(k) * 7.3), x = R.x * (.12 + .3 * float(k) + .16 * a), y = R.y - p.y, L = .5 + 1.5 * a; if (y > L) continue; float dx = abs(p.x - x - .16 * sin(y * 1.9 + a * 9. + .25 * sin(uTime * 1.4 + a * 20.))); col = mix(col, vec3(.004), smoothstep(.013 + w, w * .3, dx)); col += vec3(1., .62, .25) * 3. * exp(-(dx * dx + (L - y) * (L - y)) * 260.) * step(.72, h11(floor(uTime * 15.) + a * 30.)); } } } // 늘어진 전선과 불꽃
  return col * exp(-h.z * .05);
}
// 유리가 아닌 벽: 패이고 금이 감
vec3 scar(vec3 col, vec3 N, float aw) {
  vec3 T = normalize(vec3(-N.z, 1e-5, N.x));
  for (int i = 0; i < uHitN; i++) {
    vec4 A = uHitA[i], B = uHitB[i]; vec3 dv = vW - A.xyz; float r = length(dv), R = .16 + B.w * .16; if (abs(B.z - 1.) > .5 || r > R * 6.) continue;
    vec2 p = vec2(dot(dv, T), dv.y); float a = atan(p.y, p.x) * 2.2, e = R * mix(.65 + .6 * h11(floor(a) + A.x), .65 + .6 * h11(floor(a) + 1. + A.x), fract(a)); vec2 ce; float rim; vec4 w = web(p, fract(A.x), aw, ce, rim);
    col = mix(col, col * .12, w.x * smoothstep(R * 5.5, R * 1.5, r)); col = mix(col, (envAt(N, 6.) * .9 + .03) * vec3(.42, .40, .39) * (.35 + .8 * h12(floor(p / .055))) * (.5 + .5 * smoothstep(0., e, r)), smoothstep(e + aw, e - aw - .02, r)); col *= 1. + .9 * smoothstep(.03 + aw, 0., abs(r - e - .02));
  }
  return col;
}
`;
