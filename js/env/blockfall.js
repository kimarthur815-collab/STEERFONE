// 네모 세상: 카메라 둘레에 떠다니는 작은 네모들. 눈산은 눈, 초원은 꽃잎, 사막은 모래 (한 번에 그림)
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './blockmat.js';

// 스테이지마다 [보이는 비율, 아래로 m/s, 바람 x, 바람 z, 크기 m, 색 (선형), 흔들림] — 전부 임시값
const KIND = [[0.1, 0.8, 1.5, 0.6, 0.1, [0.95, 0.5, 0.62], 0.7], [0.22, 0.1, 6.5, 1.4, 0.055, [0.92, 0.7, 0.36], 0.2], [0, 0.5, 1, 0, 0.1, [1, 1, 1], 0], [1, 2.6, 1.3, 0.5, 0.11, [0.86, 0.93, 1.15], 0.5], [0, 0.5, 0, 0, 0.1, [1, 1, 1], 0]];
const VERT = `${AIR_GLSL} attribute vec4 iP; uniform vec3 uOff, uCol; uniform vec4 uF; varying vec3 vL; varying float vK;
void main() { vec3 S = vec3(46., 22., 46.), c = cameraPosition + vec3(0., 3., 0.); vec3 p = iP.xyz * S + uOff + uF.z * vec3(sin(uTime * 1.1 + iP.w * 40.), 0., cos(uTime * .9 + iP.w * 70.)); p = mod(p - c + S * .5, S) - S * .5; float r = length(p.xz), e = smoothstep(3., 7., length(p)) * (1. - smoothstep(17., 22., r)) * (1. - smoothstep(9., 11., abs(p.y))) * step(iP.w, uF.x); vec3 w = p + c;
  vL = uCol * (.8 + .35 * fract(iP.w * 17.)); vK = fogK(length(p)); vec4 q = viewMatrix * vec4(w, 1.); q.xy += position.xy * uF.y * (.7 + .6 * fract(iP.w * 31.)) * e; gl_Position = projectionMatrix * q; if (e <= .001) gl_Position = vec4(2., 2., 2., 1.); }`;
export class BlockFall {
  constructor(n = 420) {
    const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < a.length; i++) a[i] = i % 4 === 3 ? (i >> 2) / n : r();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iP', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = 0; this.g = g; this.n = n;
    this.u = { uOff: { value: new THREE.Vector3() }, uCol: { value: new THREE.Vector3(1, 1, 1) }, uF: { value: new THREE.Vector4(0, 0.1, 0, 0) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...AIR, ...this.u }, vertexShader: VERT, fragmentShader: `${AIR_GLSL} varying vec3 vL; varying float vK; void main() { gl_FragColor = vec4(mix(vL, uFog.rgb, vK * .5), 1.); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false; this.mesh.name = 'block-fall';
  }
  // a: 지금 공기 (from · to · mix)
  update(dt, a) { const k = a.mix > 0.5 ? a.to : a.from, q = KIND[k], m = Math.min(1, Math.abs(a.mix - 0.5) * 2) * q[0], o = this.u.uOff.value; o.x = (o.x + q[2] * dt) % 4600; o.y = (o.y - q[1] * dt) % 2200; o.z = (o.z + q[3] * dt) % 4600; this.u.uCol.value.set(...q[5]); this.u.uF.value.set(m, q[4], q[6], 0); this.g.instanceCount = Math.ceil(this.n * m); this.mesh.visible = m > 0.01; }
}
