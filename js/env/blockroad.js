// 네모 세상 길: 옛날 레이싱 게임처럼 밝고 어두운 띠가 번갈아 지나가는 길 + 두 색 가장자리 블록 + 다리 상판
import * as THREE from 'three';
import { BLOCK, smooth, stageAt } from '../block.js';
import { AIR, AIR_GLSL, CARS, CELL_GLSL, LAMPS, SHADE_GLSL } from './blockmat.js';
import { LIT_GLSL } from './blockland.js';

// 스테이지마다 길 색: [길 밝은 띠, 어두운 띠, 가장자리 블록 둘, 옆면(다리·둑), 밤에 빛나는 정도]
const LOOK = [
  [0x8b90a0, 0x7f8495, 0xf0443c, 0xfdfdf6, 0xa8703e, 0],
  [0xb59a86, 0xa88d7a, 0xe8622c, 0xfff2d2, 0xc4703a, 0],
  [0x9a90a8, 0x8d839c, 0x2f7de0, 0xfdfdff, 0xe9dccf, 0.1],
  [0x7f8cab, 0x7380a0, 0x3a66d8, 0xf6faff, 0x6a769c, 0.15],
  [0x3d3a58, 0x35324f, 0xff3fa6, 0x35d8ff, 0x2a2648, 1],
].map((L) => [...L.slice(0, 5).map((h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255]), L[5]]);

const VERT = `${AIR_GLSL} attribute vec4 aS; attribute vec3 aA, aB, aK1, aK2, aW; varying vec3 vW; varying vec4 vS; varying vec3 vA, vB, vK1, vK2, vWl;
void main() { vW = position; vS = aS; vA = lin(aA); vB = lin(aB); vK1 = lin(aK1); vK2 = lin(aK2); vWl = lin(aW); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
// vS: 코스 자리 s · 가운데에서 옆으로 d · 갈래(0 윗면, 1 옆면, 2 밑면) · 밤빛
const FRAG = `${AIR_GLSL} ${CELL_GLSL} ${LAMPS} ${SHADE_GLSL} ${LIT_GLSL}
uniform float uLen; varying vec3 vW; varying vec4 vS; varying vec3 vA, vB, vK1, vK2, vWl;
// 번갈아 나오는 띠 (한 칸 p): 0↔1, 멀면 반반
float alt(float x, float p) { float w = fwidth(x) / p, t = abs(fract(x / p * .5) - .5) * 2.; return mix(smoothstep(.5 - w, .5 + w, t), .5, smoothstep(.5, 1.6, w)); }
float ln(float x, float c, float h) { float w = fwidth(x); return smoothstep(h + w, h - w * .2, abs(x - c)) * min(1., 2. * h / max(w, 1e-4)); }
void main() {
  vec3 v = vW - cameraPosition, col; float dist = length(v), s = vS.x, d = vS.y, ad = abs(d); vec2 p = vW.xz;
  if (vS.z < .5) {
    float b = alt(s, ${BLOCK.band.toFixed(1)}), wd = fwidth(d); vec3 a = mix(vB, vA, b);
    float mark = max(ln(ad, 6.42, .11), ln(ad, 2.2, .11) * smoothstep(.35, .65, b)); // 가장자리 줄 · 밝은 띠에만 나오는 차로 줄
    a = mix(a, vec3(.93, .94, .95), mark * .92);
    float kerb = smoothstep(6.75 - wd * .5, 6.75 + wd * .5, ad); vec3 kc = mix(vK2, vK1, alt(s, 2.5)); a = mix(a, kc, kerb);
    a *= 1. - .45 * smoothstep(.09 + wd, .02, abs(ad - 6.77)) * (1. - smoothstep(20., 60., dist)); // 블록과 길 사이 틈
    float e0 = s > uLen * .5 ? s - uLen : s; if (abs(e0 - 1.) < 3.) { float q = step(.5, fract((floor(d) + floor(e0)) * .5)); a = mix(a, mix(vec3(.02), vec3(.95), q), step(0., e0) * step(e0, 2.) * (1. - kerb)); } // 출발선: 네모 두 줄
    vec2 l = litAt(p); if (dist < 110.) l *= carShadow(vW); col = a * (uSky * l.y + uSun * uSunD.y * l.x) * mix(1., cell(vec2(d, s) * 2., 5.), .72);
    if (dist < 110.) col += a * lampPools(vW) * 1.5 * l.y;
    col = mix(col, kc * (.9 + uEm * .42), kerb * vS.w * min(1., uEm)); // (밤 도시: 가장자리가 네온)
  } else { float w = vS.z > 1.5 ? .35 : 1.; col = vWl * (mix(uGnd, uSky, .45) + uSun * .3) * w * cell(vec2(s, vW.y) * 2., 9.); }
  gl_FragColor = vec4(mix(col, fogCol(v), fogK(dist)), 1.); }`;

export function roadMesh(track, U, lampU, { chunk = 128 } = {}) {
  const N = track.count, L = track.length, W = track.wallHalf, OUT = W + 0.55, group = new THREE.Group(); group.name = 'block-road';
  // 단면: [옆 자리, 높이, 갈래]. 윗면 다섯 토막 + 양 옆면 (다리는 밑면도)
  const topP = [[-OUT, 0], [-6.75, 0], [0, 0.02], [6.75, 0], [OUT, 0]], mat = new THREE.ShaderMaterial({ uniforms: { ...AIR, ...CARS, ...U, ...lampU, uLen: { value: L } }, vertexShader: VERT, fragmentShader: FRAG });
  const step = 2, n = Math.round(L / step), look = (s) => { const k = stageAt(s, L), a = LOOK[k], g = BLOCK.gates[k]; void g; return a; }; void smooth;
  const at = (q) => { const f = (((q % n) + n) % n) * (N / n), a = Math.floor(f) % N, b = (a + 1) % N, u = f - Math.floor(f), l = (A) => A[a] + (A[b] - A[a]) * u; return { x: l(track.x), y: l(track.y), z: l(track.z), nx: -l(track.ty), ny: l(track.tx), s: (q * L) / n, br: track.bridge[a] || track.bridge[b] }; };
  for (let q0 = 0; q0 < n; q0 += chunk / step) {
    const q1 = Math.min(n, q0 + chunk / step), P = [], S = [], A = [], B = [], K1 = [], K2 = [], Wl = [], I = [];
    const strip = (prof, part) => { for (let q = q0; q <= q1; q++) { const p = at(q), k = look(p.s - 0.01); for (const [d, z] of prof) { P.push(p.x + p.nx * d, p.z + z, -(p.y + p.ny * d)); S.push(p.s, d, part, k[5]); A.push(...k[0]); B.push(...k[1]); K1.push(...k[2]); K2.push(...k[3]); Wl.push(...k[4]); } } const m = prof.length, o = P.length / 3 - m * (q1 - q0 + 1); for (let q = 0; q < q1 - q0; q++) for (let j = 0; j < m - 1; j++) { const a = o + q * m + j, b = a + 1, c = a + m, d = c + 1; I.push(a, c, b, b, c, d); } };
    strip(topP, 0); const deep = at(q0).br || at(q1).br ? 1.5 : 1.6; strip([[-OUT, -deep], [-OUT, 0]], 1); strip([[OUT, 0], [OUT, -deep]], 1); if (at(q0).br || at(q1).br) strip([[OUT, -deep], [-OUT, -deep]], 2);
    const g = new THREE.BufferGeometry(), u8 = (L2) => new THREE.BufferAttribute(new Uint8Array(L2), 3, true); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 4)); g.setAttribute('aA', u8(A)); g.setAttribute('aB', u8(B)); g.setAttribute('aK1', u8(K1)); g.setAttribute('aK2', u8(K2)); g.setAttribute('aW', u8(Wl)); g.setIndex(I);
    const m = new THREE.Mesh(g, mat); m.renderOrder = 1; m.matrixAutoUpdate = false; group.add(m);
  }
  return group;
}
