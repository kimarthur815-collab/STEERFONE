// 네모 세상: 흩어지는 작은 네모들 (부서진 난간·물건, 동전 반짝임, 문을 지날 때 꽃가루). 튀고 구르다 누워 있다가 줄어들어 사라짐
import * as THREE from 'three';
import { Vox, col, meshVox, PAL } from '../block/vox.js';
import { AIR, AIR_GLSL, voxGeometry } from './blockmat.js';

const MAX = 1000, lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const VERT = `${AIR_GLSL} attribute vec4 aE, iP, iQ, iC; varying vec3 vL, vFg; varying float vK; vec3 rot(vec3 v, vec4 q) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() { vec3 p = rot(position, iQ) * iP.w * smoothstep(1.6, 4.6, distance(iP.xyz, cameraPosition)) /* (눈앞을 가리지 않게 작아짐) */ + iP.xyz, n = rot(normal, iQ); vec3 c = iC.rgb; vL = c * (mix(uGnd, uSky, n.y * .5 + .5) + uSun * max(0., dot(n, uSunD))); vL = mix(vL, c * 1.7, iC.a); vec3 v = p - cameraPosition; vK = fogK(length(v)); vFg = fogCol(v); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
export class BlockBits {
  constructor(groundAt, more = 1.6) { // more: 흩어지는 네모 수 (화질마다)
    this.more = more;
    const v = new Vox(1, 1, 1); v.set(0, 0, 0, col('white', 0xffffff)); const s = voxGeometry(meshVox(v, { u: 1, org: [0.5, 0.5, 0.5], floor: false })), g = new THREE.InstancedBufferGeometry(); for (const a of ['position', 'normal', 'aE']) g.setAttribute(a, s.attributes[a]); g.setIndex(s.index); { // 면마다 바깥 방향 (voxGeometry의 법선은 축만 담음)
      const P = s.attributes.position.array, N = new Float32Array(P.length); for (let i = 0; i < P.length; i += 12) { const m = [0, 0, 0]; for (let k = 0; k < 12; k++) m[k % 3] += P[i + k] / 4; for (let k = 0; k < 4; k++) for (let a = 0; a < 3; a++) N[i + k * 3 + a] = Math.abs(m[a]) > 0.4 ? Math.sign(m[a]) : 0; } g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); }
    const A = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.P = A('iP'); this.Q = A('iQ'); this.C = A('iC'); g.instanceCount = 0; this.g = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...AIR }, vertexShader: VERT, fragmentShader: 'varying vec3 vL, vFg; varying float vK; void main() { gl_FragColor = vec4(mix(vL, vFg, vK), 1.); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false; this.L = []; this.ground = groundAt;
  }
  // x, y(위), z 화면 좌표. o: { v 속도 [x, y, z], size, col 색 번호나 [r, g, b] 선형, life, glow, g 중력, spin }
  add(x, y, z, o) { if (this.L.length >= MAX) this.L.shift(); const c = typeof o.col === 'number' ? PAL[o.col].slice(0, 3).map(lin) : o.col, r = () => Math.random() * 2 - 1, q = new THREE.Quaternion(r(), r(), r(), r()).normalize(); this.L.push({ x, y, z, vx: o.v[0], vy: o.v[1], vz: o.v[2], s: o.size, c, t: 0, life: o.life || 1.6, glow: o.glow || 0, g: o.g ?? 16, q, w: new THREE.Vector3(r(), r(), r()).multiplyScalar(o.spin ?? 7), gy: null, n: 0 }); }
  // 모양을 네모로 흩음: v 모양 (Vox) · u 한 변 · at 자리 [x, y, z] · yaw · vel 밀려나는 속도 · n 네모 수
  //   (v0.249 사용자 "도트맵 픽셀 좀 잘 흩어지게") 예전엔 모두 비슷한 빠르기로 한 덩어리째 날아가 1~2초 만에 사라졌음 → 가는 쪽으로 부채처럼 벌어지고(어떤 것은 그 자리에, 어떤 것은 멀리), 가운데에서 바깥으로 터지고,
  //     크고 작은 것이 섞이고, 튀고 구르다 한 면으로 누워서 몇 초 남아 있음. 남은 네모는 지나가는 차에 채임
  burst(v, u, org, at, yaw, vel, n = 40, power = 1) {
    const c = Math.cos(yaw), s = Math.sin(yaw), idx = [], R = Math.random; for (let i = 0; i < v.v.length; i++) if (v.v[i]) idx.push(i); if (!idx.length) return; n = Math.round(n * this.more); const size = Math.max(u, Math.min(0.42, (u * Math.cbrt(idx.length / n)) * 0.85)), sp = Math.hypot(vel[0], vel[2]), fx = sp > 0.1 ? vel[0] / sp : 0, fz = sp > 0.1 ? vel[2] / sp : 0;
    for (let k = 0; k < n; k++) {
      const i = idx[Math.floor(R() * idx.length)], x = i % v.nx, y = Math.floor(i / v.nx) % v.ny, z = Math.floor(i / (v.nx * v.ny)), X = (x + 0.5 - org[0]) * u, Y = (y + 0.5 - org[1]) * u, Z = (z + 0.5 - org[2]) * u, ox = X * c + Z * s, oz = -X * s + Z * c, l = Math.hypot(ox, oz) || 1;
      const a = (R() + R() - 1) * 1.05, f = sp * (0.1 + 0.98 * R() ** 1.25), ca = Math.cos(a), sa = Math.sin(a), o = (1.2 + 4.4 * R()) * power, big = R() < 0.3 ? 1.05 + 0.5 * R() : 0.5 + 0.5 * R();
      this.add(at[0] + ox, at[1] + Math.max(0.1, Y), at[2] + oz, { v: [(fx * ca - fz * sa) * f + (ox / l) * o + (R() - 0.5) * 2, vel[1] * 0.6 + (1.4 + 7 * R() ** 1.7) * power + Math.max(0, Y) * 0.7, (fz * ca + fx * sa) * f + (oz / l) * o + (R() - 0.5) * 2], size: size * big, col: v.v[i], life: 2.3 + 2.4 * R(), spin: 11 });
    }
  }
  clear() { this.L.length = 0; this.g.instanceCount = 0; this.mesh.visible = false; }
  // cars: 이 화면에 보이는 차들 (바닥에 남은 네모를 차고 지나감)
  update(dt, cars) {
    const L = this.L; if (!L.length) { if (this.mesh.visible) { this.mesh.visible = false; this.g.instanceCount = 0; } return; } const P = this.P.array, Q = this.Q.array, C = this.C.array, tq = this._q || (this._q = new THREE.Quaternion()); let n = 0;
    for (let i = 0; i < L.length; i++) {
      const e = L[i]; e.t += dt; if (e.t > e.life) continue; e.vy -= e.g * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; if (e.g > 0 && (e.n++ & 7) === 0) e.gy = this.ground(e.x, -e.z, e.y); const lo = (e.gy ?? -1e9) + e.s * 0.5;
      if (e.g > 0 && e.y < lo) {
        e.y = lo; const q = e.q;
        if (e.vy < -1.5) { const k = -e.vy; e.vy = k * (0.3 + 0.25 * Math.random()); e.vx = e.vx * 0.8 + (Math.random() - 0.5) * k * 0.45; e.vz = e.vz * 0.8 + (Math.random() - 0.5) * k * 0.45; e.w.set(e.vz, 0, -e.vx).multiplyScalar(0.9 / Math.max(0.12, e.s)); if (e.w.lengthSq() > 400) e.w.setLength(20); } // 튀면서 옆으로도 흩어지고, 가는 쪽으로 구름
        else { e.vy = 0; const f = Math.exp(-dt * 3.4); e.vx *= f; e.vz *= f; // 미끄러지다 멈추며 가까운 면으로 누움
          const a = 2 * (q.x * q.y + q.w * q.z), b = 1 - 2 * (q.x * q.x + q.z * q.z), c = 2 * (q.y * q.z - q.w * q.x), m = Math.abs(a) > Math.abs(b) && Math.abs(a) > Math.abs(c) ? 0 : Math.abs(b) > Math.abs(c) ? 1 : 2, g = Math.sign(m === 0 ? a : m === 1 ? b : c) || 1;
          const ax = (m === 0 ? 1 - 2 * (q.y * q.y + q.z * q.z) : m === 1 ? 2 * (q.x * q.y - q.w * q.z) : 2 * (q.x * q.z + q.w * q.y)) * g, az = (m === 0 ? 2 * (q.x * q.z - q.w * q.y) : m === 1 ? 2 * (q.y * q.z + q.w * q.x) : 1 - 2 * (q.x * q.x + q.y * q.y)) * g; e.w.set(-az * 14, e.w.y * f, ax * 14); }
        if (cars) for (const c of cars) { const dx = e.x - c.x, dz = e.z + c.y; if (dx * dx + dz * dz > 7 || Math.abs(e.y - c.z) > 1.2 || !(c.u * c.u > 9)) continue; const h = Math.cos(c.heading), s = Math.sin(c.heading), fo = dx * h - dz * s, la = -dx * s - dz * h; if (Math.abs(fo) > c.p.halfLength + 0.3 || Math.abs(la) > c.p.halfWidth + 0.25) continue; // 차에 채임
          const k = Math.abs(c.u) * (0.35 + 0.6 * Math.random()), o = (Math.sign(la) || 1) * (1.5 + 4 * Math.random()); e.vx = h * k * Math.sign(c.u) - s * o; e.vz = -s * k * Math.sign(c.u) - h * o; e.vy = 1.5 + 4.5 * Math.random(); e.y += 0.05; e.w.set(e.vz, 0, -e.vx).setLength(14); e.life = Math.max(e.life, e.t + 1.3); break; }
      }
      tq.set(e.w.x * dt * 0.5, e.w.y * dt * 0.5, e.w.z * dt * 0.5, 0).multiply(e.q); e.q.x += tq.x; e.q.y += tq.y; e.q.z += tq.z; e.q.w += tq.w; e.q.normalize(); const k = Math.min(1, (e.life - e.t) / 0.45), o = n * 4; P[o] = e.x; P[o + 1] = e.y; P[o + 2] = e.z; P[o + 3] = e.s * k; Q[o] = e.q.x; Q[o + 1] = e.q.y; Q[o + 2] = e.q.z; Q[o + 3] = e.q.w; C[o] = e.c[0]; C[o + 1] = e.c[1]; C[o + 2] = e.c[2]; C[o + 3] = e.glow; L[n++] = e;
    }
    L.length = n; this.g.instanceCount = n; this.mesh.visible = n > 0; for (const a of [this.P, this.Q, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}
