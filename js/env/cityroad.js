// 도시 맵의 젖은 길: 거울처럼 비치는 노면(길 기울기에 맞춘 거울 카메라) · LED 난간벽 · 손잡이 · 이음매
import * as THREE from 'three';
import { CITY_GLSL } from './cityglass.js';

// 이어 붙여도 티 안 나는 잡음 그림 (R 굵은 얼룩 · G B 잔물결 · A 고운 알갱이)
export function noiseTex(n = 256) {
  let s = 9; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296), out = new Uint8Array(n * n * 4);
  [[4, 5], [8, 5], [8, 5], [64, 2]].forEach(([c0, oct], ch) => {
    const acc = new Float32Array(n * n); let amp = 1, sum = 0;
    for (let o = 0, c = c0; o < oct; o++, c *= 2, amp *= 0.55) {
      const g = Float32Array.from({ length: c * c }, rnd); sum += amp;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const fx = (x / n) * c, fy = (y / n) * c, ix = fx | 0, iy = fy | 0, a = fx - ix, b = fy - iy, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), jx = (ix + 1) % c, jy = (iy + 1) % c; acc[y * n + x] += amp * ((g[iy * c + ix] * (1 - u) + g[iy * c + jx] * u) * (1 - v) + (g[jy * c + ix] * (1 - u) + g[jy * c + jx] * u) * v); }
    }
    let lo = 1e9, hi = -1e9; for (const a of acc) { lo = Math.min(lo, a); hi = Math.max(hi, a); }
    for (let i = 0; i < n * n; i++) out[i * 4 + ch] = (255 * (acc[i] - lo)) / (hi - lo);
  });
  const t = new THREE.DataTexture(out, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// 길을 따라가는 띠: prof [[옆 m(왼쪽 +), 높이 m, 부분 번호]] → uv = (s, 단면을 따라간 길이), part
export function ribbon(track, s0, s1, prof, { step = 2, off = null } = {}) {
  const N = track.count, n = Math.max(2, Math.round((s1 - s0) / step)), P = [], U = [], K = [], I = [], m = prof.length, cum = [0];
  for (let k = 1; k < m; k++) cum.push(cum[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]));
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n, q = (((s / track.seg) % N) + N) % N, a = Math.floor(q), b = (a + 1) % N, f = q - a, L = (A) => A[a] + (A[b] - A[a]) * f, x = L(track.x), y = L(track.y), z = L(track.z), tx = L(track.tx), ty = L(track.ty), o = off ? off(s) : [0, 0];
    for (let k = 0; k < m - 1; k++) for (const e of [k, k + 1]) { const d = prof[e][0] + o[0]; P.push(x - ty * d, z + prof[e][1] + o[1], -(y + tx * d)); U.push(s, cum[e]); K.push(prof[k][2] || 0); }
  }
  const w = (m - 1) * 2; for (let i = 0; i < n; i++) for (let k = 0; k < m - 1; k++) { const a = i * w + k * 2, b = a + w; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('part', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); g.computeVertexNormals(); return g;
}

const ROAD_VERT = 'varying vec3 vW; varying vec2 vUv; varying vec4 vR; uniform mat4 uReflM; void main() { vUv = uv; vW = position; vR = uReflM * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }';
const ROAD_FRAG = /* glsl */ `
${CITY_GLSL}
uniform sampler2D uRefl, uNoise; uniform float uHalf, uTime;
varying vec3 vW; varying vec2 vUv; varying vec4 vR;
void main() {
  vec3 V = vW - cameraPosition; float L = length(V); V /= L;
  float d = vUv.y - uHalf, s = vUv.x, ad = abs(d); vec2 fw = fwidth(vec2(d, s));
  vec4 a = texture2D(uNoise, vW.xz * .021), b = texture2D(uNoise, vW.xz * .13 + .3), c = texture2D(uNoise, vW.xz * 1.9);
  // 물 고인 데(거울) ↔ 젖은 아스팔트(길게 번짐)
  float wet = smoothstep(.36, .60, a.r * .62 + b.r * .38 + .10 * smoothstep(3.2, 5.6, ad)), rough = mix(.62, .05, wet);
  float line = max(bar(d, 50., .13, fw.x) * step(.55, fract(s / 11.)), bar(ad - 4.28, 50., .14, fw.x)) * (.62 + .38 * smoothstep(.25, .5, c.a + b.g * .4));
  rough = mix(rough, .30, line * .7);
  float joint = bar(s, 24., .16, fw.y);
  vec2 dn = (c.gb - .5) * vec2(.45, 1.) * mix(.030, .0030, wet) + (b.gb - .5) * vec2(.35, 1.) * mix(.014, .0040, wet), uv = vR.xy / vR.w;
  float up = clamp(-V.y, 0., 1.), jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), near = 1. / (1. + L * .02);
  vec3 r = vec3(0.); float ws = 0.;
  for (int i = 0; i < 8; i++) { float t = (float(i) + jit) / 8. - .42, w = exp(-t * t * 5.); r += w * min(textureLod(uRefl, uv + vec2(dn.x, dn.y + t * (.03 + rough * .34)), rough * 4.2).rgb, 9.); ws += w; }
  r /= ws;
  float F = mix(.10, .96, pow(max(1. - up, 0.), 3.2)) * mix(.55, 1., wet) * (1. - .75 * joint);
  // 물 밑 아스팔트: 가로등·벽 LED 빛
  vec3 alb = mix(vec3(.020, .021, .026) * (.55 + .9 * c.a), vec3(.30, .31, .36), line);
  float ls = (fract((s - 14.) / 34. + .5) - .5) * 4., lamp = exp(-ls * ls);
  vec3 E = vec3(.18, .13, .42) + vec3(.85, .82, 1.) * lamp * .55 + vec3(.40, .50, 1.) * .8 * exp(-max(uHalf - ad, 0.) * .8);
  vec3 col = alb * E * (1. - .6 * joint) * (1. - F) + r * F;
  gl_FragColor = vec4(cityFog(col, vW), 1.);
}`;

// 난간벽·고가 상판·쇠: part 0 안쪽 면(LED) · 1 윗면 · 2 바깥·밑면 · 3 쇠 손잡이 · 4 위 고가의 밑면(LED 줄)
const WALL_FRAG = /* glsl */ `
${CITY_GLSL}
uniform samplerCube uEnv; uniform sampler2D uNoise; uniform float uEnvK, uSide;
varying vec3 vW, vN; varying vec2 vUv; varying float vPart;
void main() {
  vec3 V = normalize(vW - cameraPosition), N = normalize(vN); if (dot(N, V) > 0.) N = -N; vec3 R = reflect(V, N); vec2 fw = fwidth(vUv);
  float s = vUv.x, h = vUv.y, nz = texture2D(uNoise, vec2(s, h + vW.y) * .19).r, cs = max(-dot(V, N), 0.); vec3 col;
  if (vPart > 2.5 && vPart < 3.5) { col = vec3(.012, .013, .022) + min(textureLod(uEnv, R, 2.5).rgb, 3.) * uEnvK * mix(.55, 1., pow(max(1. - cs, 0.), 5.)); }
  else {
    vec3 alb = vec3(.050, .052, .066) * (.55 + .8 * nz), E = vec3(.10, .08, .26); float F = .05 + .6 * pow(max(1. - cs, 0.), 5.);
    if (vPart < .5) { // 9m마다 긴 LED 등 (흰·파랑 번갈아), 콘크리트에 번진 빛
      float P = 9., k = floor(s / P), x = (fract(s / P) - .5) * P, dx = max(abs(x) - 1.75, 0.), y = h - .52; vec3 lc = mix(vec3(.10, .42, 1.), vec3(1., .86, .97), step(.5, fract(k * .5 + uSide * .25 + .1)));
      float in1 = (1. - smoothstep(-fw.x, fw.x, abs(x) - 1.75)) * (1. - smoothstep(-fw.y, fw.y, abs(y) - .085));
      E += lc * 2.2 * exp(-(dx * dx * 1.4 + y * y * 9.)); alb *= 1. - .7 * bar(s, 4.5, .05, fw.x);
      col = alb * E + min(textureLod(uEnv, R, 4.).rgb, 2.) * uEnvK * F * .5; col = mix(col, lc * 6., in1);
    } else if (vPart > 3.5) { // 머리 위 고가 밑면: 갈비뼈와 빛 줄
      col = alb * E * (1. - .55 * bar(s, 6., .5, fw.x)) + vec3(.22, .16, 1.) * (4.5 * bar(h - .9, 50., .16, fw.y) + .10 * exp(-abs(h - .9) * 1.2)) + min(textureLod(uEnv, R, 4.).rgb, 2.) * uEnvK * F * .4;
    } else col = alb * E * (vPart < 1.5 ? 1.5 : .8) + min(textureLod(uEnv, R, 4.).rgb, 2.) * uEnvK * F * (vPart < 1.5 ? .8 : .4);
  }
  gl_FragColor = vec4(cityFog(col, vW), 1.);
}`;
const WALL_VERT = 'attribute float part; varying vec3 vW, vN; varying vec2 vUv; varying float vPart; void main() { vUv = uv; vPart = part; vN = normal; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }';
export const wallMaterial = (U, side = 0) => new THREE.ShaderMaterial({ uniforms: { uEnv: U.uEnv, uEnvK: U.uEnvK, uNoise: U.uNoise, uSide: { value: side } }, vertexShader: WALL_VERT, fragmentShader: WALL_FRAG, side: THREE.DoubleSide });

export function cityRoad(track, s0, s1, U) {
  const G = new THREE.Group(), W = track.wallHalf, mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; G.add(o); return o; };
  const road = mesh(ribbon(track, s0, s1, [[-W, 0], [W, 0]]), new THREE.ShaderMaterial({ uniforms: { uRefl: U.uRefl, uReflM: U.uReflM, uNoise: U.uNoise, uTime: U.uTime, uHalf: { value: W } }, vertexShader: ROAD_VERT, fragmentShader: ROAD_FRAG, side: THREE.DoubleSide }));
  const tube = (d, z, r) => Array.from({ length: 7 }, (_, i) => [d + r * Math.cos((i * Math.PI) / 3), z + r * Math.sin((i * Math.PI) / 3), 3]);
  for (const e of [1, -1]) {
    mesh(ribbon(track, s0, s1, [[e * W, 0, 0], [e * (W + 0.1), 0.92, 1], [e * (W + 0.42), 0.92, 2], [e * (W + 0.5), -1.5, 2], [0, -1.9, 2]]), wallMaterial(U, e));
    for (const z of [1.18, 1.42]) mesh(ribbon(track, s0, s1, tube(e * (W + 0.26), z, z > 1.3 ? 0.045 : 0.028)), wallMaterial(U));
  }
  return { group: G, road };
}

// 거울 카메라: 점 p·법선 n 평면에 비친 화면 (three Reflector와 같은 계산, 길 기울기에 맞게 평면을 매 장 받음)
export class Mirror {
  constructor(U) { this.U = U; this.cam = new THREE.PerspectiveCamera(); this.rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); U.uRefl.value = this.rt.texture; }
  setSize(w, h) { this.rt.setSize(Math.max(8, w | 0), Math.max(8, h | 0)); }
  render(renderer, scene, camera, p, n) {
    const V = THREE.Vector3, cp = new V().setFromMatrixPosition(camera.matrixWorld), rot = new THREE.Matrix4().extractRotation(camera.matrixWorld), c = this.cam;
    const flip = (q) => q.clone().addScaledVector(n, -2 * (q.dot(n) - p.dot(n))), look = new V(0, 0, -1).applyMatrix4(rot).add(cp);
    c.position.copy(flip(cp)); c.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); c.lookAt(flip(look)); c.far = camera.far; c.updateMatrixWorld(); c.projectionMatrix.copy(camera.projectionMatrix);
    this.U.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // 평면 밑은 잘라 냄
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, p).applyMatrix4(c.matrixWorldInverse), k = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = c.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(k.x) + e[8]) / e[0], (Math.sign(k.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); k.multiplyScalar(2 / k.dot(q));
    e[2] = k.x; e[6] = k.y; e[10] = k.z + 1 - 0.003; e[14] = k.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null);
  }
}
