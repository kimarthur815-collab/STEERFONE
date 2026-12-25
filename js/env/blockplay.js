// 네모 세상 동전과 부스트 발판 그리기 (규칙은 js/block/play.js). 동전은 보는 사람에게 남아 있는 것만 — 2인용은 화면마다 다름
import * as THREE from 'three';
import { stageAt } from '../block.js';
import { Vox, col, meshVox } from '../block/vox.js';
import { AIR, AIR_GLSL, voxGeometry, voxMaterial } from './blockmat.js';

const G1 = col('coin', 0xffcf33, 0.62), G2 = col('coinD', 0xf09a1a, 0.5), G3 = col('coinB', 0xfff2a0, 0.8), MAX = 64, FAR = 150;
const PADC = [[0x35e0ff, 0x1556d8], [0x35e0ff, 0x1556d8], [0xffe14d, 0xe0503a], [0xffa63a, 0xd23a78], [0x52ffd0, 0x7a35ff]];
const lin = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const coinVox = () => { const v = new Vox(9, 9, 2); for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { const d = Math.hypot(x - 4, y - 4); if (d > 4.5) continue; const c = d > 3.4 ? G2 : (x === 4 && y > 1 && y < 7) || (y === 6 && x === 3) || (x === 5 && y > 1 && y < 7) ? G3 : G1; v.box(x, y, 0, x, y, 1, c); } return v; };
export class BlockPlayView {
  constructor(track, play) {
    this.track = track; this.play = play; this.group = new THREE.Group(); this.group.name = 'block-play'; const N = track.count;
    const at = (s, d) => { const f = s / track.seg, i = Math.floor(f) % N, j = (i + 1) % N, u = f - Math.floor(f), l = (A) => A[i] + (A[j] - A[i]) * u; return [l(track.x) - l(track.ty) * d, l(track.z), -(l(track.y) + l(track.tx) * d)]; };
    this.pos = play.coins.map((c) => { const p = at(c.s, c.d); return [p[0], p[1] + 0.98, p[2]]; });
    const g = new THREE.InstancedBufferGeometry(), s = voxGeometry(meshVox(coinVox(), { u: 0.115, org: [4.5, 4.5, 1], floor: false })); for (const a of ['position', 'normal', 'aC', 'aE']) g.setAttribute(a, s.attributes[a]); g.setIndex(s.index);
    this.P = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.R = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); for (const a of [this.P, this.R]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', this.P); g.setAttribute('iR', this.R); g.instanceCount = 0; this.g = g;
    const m = voxMaterial({ inst: true, u: 0.115 }); this.coins = new THREE.Mesh(g, m); this.coins.frustumCulled = false; this.coins.renderOrder = 3; this.group.add(this.coins);
    // 발판: 길 위 5.4m × 3.5m, 앞으로 흐르는 화살 무늬
    const PD = [], S = [], C1 = [], C2 = [], I = []; for (const p of play.pads) { const L = 5.4, W = 1.75, n = 6, k = stageAt(p.s, track.length), b = PD.length / 3, [a, c] = PADC[k].map(lin); for (let q = 0; q <= n; q++) for (const e of [-1, 1]) { const s1 = p.s - L / 2 + (L * q) / n, w = at((s1 + track.length) % track.length, p.d + e * W); PD.push(w[0], w[1] + 0.045, w[2]); S.push(e * W, (L * q) / n, p.i); C1.push(...a); C2.push(...c); } for (let q = 0; q < n; q++) { const o = b + q * 2; I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(PD, 3)); pg.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3)); pg.setAttribute('aA', new THREE.Float32BufferAttribute(C1, 3)); pg.setAttribute('aB', new THREE.Float32BufferAttribute(C2, 3)); pg.setIndex(I); this.uHit = { value: new Float32Array(16).fill(-9) };
    this.pads = new THREE.Mesh(pg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { ...AIR, uHit: this.uHit }, vertexShader: `${AIR_GLSL} attribute vec3 aS, aA, aB; varying vec3 vW, vS, vA, vB; void main() { vW = position; vS = aS; vA = aA; vB = aB; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
      fragmentShader: `${AIR_GLSL} uniform float uHit[16]; varying vec3 vW, vS, vA, vB; void main() { vec2 q = floor(vec2(abs(vS.x), vS.y) / .175); float hit = max(0., 1. - (uTime - uHit[int(vS.z + .5)]) * 2.2), t = floor(uTime * 14.), a = mod(q.y + q.x - t, 12.), on = step(a, 5.), ed = max(step(1.575, abs(vS.x)), max(step(vS.y, .175), step(5.225, vS.y)));
        vec3 c = mix(vB * .5, vA, on * mix(.62, 1., smoothstep(0., 5.4, vS.y))); c = mix(c, vec3(1.), max(ed * .85, hit * .38)); float day = clamp(1.25 - uEm * .5, .8, 1.25); c *= day; vec3 v = vW - cameraPosition; gl_FragColor = vec4(mix(c, fogCol(v), fogK(length(v))), 1.); }` })); this.pads.frustumCulled = false; this.pads.renderOrder = 2; this.group.add(this.pads);
  }
  hitPad(i) { this.uHit.value[i] = AIR.uTime.value; }
  // c: 이 화면의 주인 (없으면 동전을 다 보여 줌), x·z 화면 좌표의 가운데
  update(c, x, z, cam) {
    const P = this.P.array, R = this.R.array, t = AIR.uTime.value; let n = 0; for (let i = 0; i < this.pos.length && n < MAX; i++) { const p = this.pos[i], d = Math.hypot(p[0] - x, p[2] - z); if (d > FAR || !this.play.has(c, i)) continue; const a = (Math.floor((t * 1.15 + i * 0.045) * 12) / 12) * Math.PI, o = n++ * 4, n1 = cam ? Math.min(1, Math.max(0, (Math.hypot(p[0] - cam.x, p[1] - cam.y, p[2] - cam.z) - 1.4) / 2.6)) : 1 /* (눈앞을 지나는 동전은 작아짐) */, k = Math.min(1, (FAR - d) / 25) * n1; P[o] = p[0]; P[o + 1] = p[1] + 0.1 * Math.sin(t * 3 + i * 0.6); P[o + 2] = p[2]; P[o + 3] = k; R[o] = Math.cos(a); R[o + 1] = Math.sin(a); R[o + 2] = 1; R[o + 3] = 0; }
    this.g.instanceCount = n; this.coins.visible = n > 0; for (const a of [this.P, this.R]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}
export const COIN_COL = [lin(0xffd84a), lin(0xffb020), lin(0xfff2a0)];
