// 사막의 움직이는 것들 (v0.117 사용자 결정 "회전초·독수리, 모래바람"): 길을 가로질러 굴러가는 마른 풀 공(차에 치이면 튕겨 나감) · 협곡 위를 도는 독수리
//   · 길 위로 흐르는 모래 · 멀리 도는 회오리 먼지. 전부 보기만 (차의 움직임·온라인 맞춤에는 영향 없음)
import * as THREE from 'three';
import { makeLeafMaterial } from './trees.js';

export const LIFE = {
  weeds: 7, speed: [5, 9.5], size: [0.85, 1.45], ahead: [45, 170], gap: [0.8, 5.5], // 회전초: 동시에 몇 개, 구르는 속도(m/s), 지름(m), 앞쪽 거리(m), 다음 것까지 쉬는 시간(초)
  birds: [{ x: -150, y: 40, z: 108, R: 46, n: 3 }, { x: 150, y: 196, z: 132, R: 38, n: 2 }, { x: -590, y: 110, z: 118, R: 52, n: 3 }], // 독수리 무리: 도는 자리·높이·반지름·마리
  drift: [[18, 250], [560, 690], [1380, 1735], [2380, 2745]], // 모래가 흐르는 길 구간 (코스 m)
  devils: [{ x: -470, y: -52, R: 26, h: 46 }, { x: 330, y: 62, R: 22, h: 38 }, { x: -60, y: 268, R: 18, h: 34 }], // 회오리 먼지: 도는 자리
};
const rand = (a, b) => a + (b - a) * Math.random();
// 길 칸마다 모래바람이 흐르는 정도 0~1 (구간 끝은 서서히) — 그 위를 달리면 바퀴가 모래를 조금 날림 (v0.118 wreck.js _sandFx)
export function sandOnRoad(track) {
  const f = new Float32Array(track.count);
  for (const [s0, s1] of LIFE.drift) for (let s = s0; s <= s1; s += track.seg) { const i = ((Math.round(s / track.seg) % track.count) + track.count) % track.count; if (!track.bridge[i]) f[i] = Math.min(1, Math.min(s - s0, s1 - s) / 25); }
  return f;
}

// 마른 풀 공 그림: 둥근 자리 안에 엉킨 잔가지
function weedTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  let a = 99; const r = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  g.lineCap = 'round';
  const pt = (rr) => { const t = r() * 6.2832, q = Math.sqrt(r()) * rr * S; return [S / 2 + Math.cos(t) * q, S / 2 + Math.sin(t) * q]; };
  for (let i = 0; i < 120; i++) {
    const p = pt(0.46), q = pt(0.46), m = pt(0.5), k = r();
    g.strokeStyle = `rgba(${104 + k * 74 | 0},${78 + k * 62 | 0},${50 + k * 46 | 0},1)`; g.lineWidth = 1.2 + r() * 2.2;
    g.beginPath(); g.moveTo(...p); g.quadraticCurveTo(...m, ...q); g.stroke();
  }
  for (let i = 0; i < 90; i++) { // 둘레로 삐친 가시
    const t = r() * 6.2832, d = S * (0.34 + r() * 0.08), e = d + S * (0.03 + r() * 0.07), b = t + (r() - 0.5) * 0.35, k = r();
    g.strokeStyle = `rgb(${120 + k * 60 | 0},${90 + k * 50 | 0},${58 + k * 38 | 0})`; g.lineWidth = 1 + r() * 1.2;
    g.beginPath(); g.moveTo(S / 2 + Math.cos(t) * d, S / 2 + Math.sin(t) * d); g.lineTo(S / 2 + Math.cos(b) * e, S / 2 + Math.sin(b) * e); g.stroke();
  }
  g.globalCompositeOperation = 'destination-over'; g.fillStyle = 'rgba(132,102,68,0.07)'; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  return t;
}
function weedGeometry() { // 가운데를 지나는 판 6장 (지름 1)
  const p = [], n = [], u = [], c = [], w = [], m = [], idx = [], V = (a) => a.clone();
  const ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0.4], [0.4, -1, 1], [-1, 0.4, 1]].map((a) => new THREE.Vector3(...a).normalize());
  for (const d of ax) {
    const s = new THREE.Vector3(0, 1, 0).cross(d); if (s.lengthSq() < 0.05) s.set(1, 0, 0); s.normalize();
    const t = V(d).cross(s), b = p.length / 3;
    for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
      const q = V(s).multiplyScalar(x).addScaledVector(t, y); p.push(q.x, q.y, q.z);
      q.normalize(); n.push(q.x, q.y, q.z); u.push(x + 0.5, y + 0.5); c.push(1, 1, 1); w.push(0, 0, 0, 0); m.push(0.95, 0.7);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k);
  g.setAttribute('position', f(p, 3)); g.setAttribute('normal', f(n, 3)); g.setAttribute('uv', f(u, 2)); g.setAttribute('color', f(c, 3)); g.setAttribute('wind', f(w, 4)); g.setAttribute('misc', f(m, 2)); g.setIndex(idx);
  return g;
}

// 독수리: 몸통 + 넓은 날개 (끝이 갈라진 깃). 앞 = −z, 날개 편 길이 2.7m
function birdGeometry() {
  const P = [], I = [];
  const tri = (a, b, c) => { const k = P.length / 3; P.push(...a, ...b, ...c); I.push(k, k + 1, k + 2); };
  for (const s of [1, -1]) {
    const rf = [0.1 * s, 0.02, -0.2], rb = [0.1 * s, 0, 0.26], mf = [0.68 * s, 0.03, -0.3], mb = [0.66 * s, 0, 0.2], tf = [1.12 * s, 0.02, -0.14], tb = [1.02 * s, 0, 0.2];
    tri(rf, rb, mf); tri(mf, rb, mb); tri(mf, mb, tf); tri(tf, mb, tb);
    for (let k = 0; k < 4; k++) { const z = -0.12 + k * 0.085; tri([1.02 * s, 0.01, z], [1.02 * s, 0, z + 0.07], [(1.36 - k * 0.03) * s, 0.03, z + 0.06 + k * 0.03]); }
  }
  const N = 5, ring = (z, r) => Array.from({ length: N }, (_, k) => [Math.cos((k / N) * 6.283) * r, Math.sin((k / N) * 6.283) * r * 0.9, z]);
  const rs = [ring(-0.46, 0.03), ring(-0.3, 0.07), ring(0.0, 0.12), ring(0.3, 0.06)];
  for (let q = 0; q < rs.length - 1; q++) for (let k = 0; k < N; k++) { const a = rs[q][k], b = rs[q][(k + 1) % N], c = rs[q + 1][k], d = rs[q + 1][(k + 1) % N]; tri(a, c, b); tri(b, c, d); }
  tri([0, 0.01, 0.22], [-0.17, 0, 0.62], [0.17, 0, 0.62]); // 꼬리
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  return g;
}

const DUST_GLSL = /* glsl */ `
uniform sampler2D tN; uniform float uTime; uniform vec3 uCol;
`;

export class DesertLife {
  // kit: TreeKit (바람·카메라 uniform), lamp: 가로등 빛 덧붙이기, noise: 하늘의 잡음 그림, low: 낮음 이하, min: 아주 낮음
  constructor({ track, terrain, kit, lamp, noise, low = false, min = false }) {
    this.track = track; this.T = terrain;
    this.group = new THREE.Group(); this.group.name = 'desert-life';
    const W = kit.uniforms.uWindDir.value; // 세계 (x, z)
    this.wind = [W.x, -W.y]; // 물리 (x, y)
    // 회전초
    const mt = lamp(makeLeafMaterial('cards', weedTexture(), { uTime: kit.uniforms.uTime, uWindDir: kit.uniforms.uWindDir, uViewPos: kit.uniforms.uViewPos, uFade: { value: new THREE.Vector4(-2, -1, 170, 215) } }, { glow: 'vec3(1.2, 1.0, 0.62)', transl: 0.25 }));
    const n = min ? 4 : LIFE.weeds;
    this.weeds = Array.from({ length: n }, (_, k) => ({ on: false, wait: 0.5 + k * 0.9, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.5, q: new THREE.Quaternion(), free: 0, t: 0 }));
    this.weedMesh = new THREE.InstancedMesh(weedGeometry(), mt, n); this.weedMesh.frustumCulled = false; this.weedMesh.castShadow = false; this.weedMesh.receiveShadow = true;
    this.group.add(this.weedMesh);
    // 독수리
    this.birds = [];
    for (const f of LIFE.birds) for (let k = 0; k < f.n; k++) this.birds.push({ f, a: (k / f.n) * 6.283 + k, R: f.R * (0.75 + 0.2 * k), z: f.z + k * 7, w: (0.17 + 0.02 * k) * (k % 2 ? 1 : 1) });
    const bm = new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 1, side: THREE.DoubleSide });
    bm.onBeforeCompile = (sh) => { // 날개: 살짝 들린 V자 + 가끔 천천히 퍼덕임
      sh.uniforms.uTime = kit.uniforms.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
{ float ph = instanceMatrix[3].y * 1.7, ax = abs(position.x), burst = smoothstep(0.72, 0.95, sin(uTime * 0.31 + ph)); transformed.y += ax * 0.2 + ax * ax * (0.03 + 0.34 * burst * sin(uTime * 7.5 + ph)); }`);
    };
    bm.customProgramCacheKey = () => 'desert-bird';
    this.birdMesh = new THREE.InstancedMesh(birdGeometry(), bm, this.birds.length); this.birdMesh.frustumCulled = false;
    this.group.add(this.birdMesh);
    // 먼지 (모래바람·회오리) 공통 값
    this.uni = { tN: { value: noise }, uTime: kit.uniforms.uTime, uCol: { value: new THREE.Vector3(0.4, 0.25, 0.14) }, uWind: { value: new THREE.Vector2(W.x, W.y).normalize() } };
    if (!min) this._drift();
    this._devils(low);
    this._m = new THREE.Matrix4(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._ax = new THREE.Vector3(); this._f = new THREE.Vector3();
    this._near = {}; this.hint = -1; this.prev = [];
    this.M0 = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  // 길 위로 바람 따라 흐르는 모래: 길 바로 위 얇은 띠에 가늘고 긴 무늬가 바람 방향으로 흘러감
  _drift() {
    const t = this.track, pos = [], idx = [], W = t.wallHalf + 0.2;
    for (const [s0, s1] of LIFE.drift) {
      let prev = -1;
      for (let i = Math.round(s0 / t.seg); i <= Math.round(s1 / t.seg); i += 2) {
        const k = ((i % t.count) + t.count) % t.count, b = pos.length / 4, e = Math.min(1, Math.min(i * t.seg - s0, s1 - i * t.seg) / 25); // 구간 끝은 서서히
        if (t.bridge[k]) { prev = -1; continue; }
        for (const d of [-W, W]) pos.push(t.x[k] - t.ty[k] * d, t.z[k] + 0.065, -(t.y[k] + t.tx[k] * d), Math.max(0, e));
        if (prev >= 0) idx.push(prev, b, prev + 1, prev + 1, b, b + 1);
        prev = b;
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 4 < 3), 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 4 === 3), 1)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ uniforms: this.uni, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide,
      vertexShader: 'attribute float aE; varying vec3 vP; varying float vE; void main() { vP = position; vE = aE; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `${DUST_GLSL}
uniform vec2 uWind; varying vec3 vP; varying float vE;
void main() {
  float along = dot(vP.xz, uWind), across = dot(vP.xz, vec2(-uWind.y, uWind.x)), d = length(vP - cameraPosition);
  float gust = smoothstep(0.44, 0.66, texture2D(tN, vec2(across / 190.0, along / 260.0 - uTime * 0.028)).r);
  float wob = (texture2D(tN, vec2(across / 40.0, along / 60.0 - uTime * 0.09)).g - 0.5) * 2.2;
  float a = texture2D(tN, vec2((across + wob) / 13.0, along / 105.0 - uTime * 0.088)).a;
  float b = texture2D(tN, vec2((across - wob) / 31.0 + 0.4, along / 170.0 - uTime * 0.067)).a;
  float k = smoothstep(0.5, 0.78, a * 0.6 + b * 0.4) * (0.35 + 0.65 * gust) * vE * (1.0 - smoothstep(110.0, 190.0, d));
  if (k < 0.004) discard;
  gl_FragColor = vec4(uCol, k * 0.62);
}` });
    this.driftMesh = new THREE.Mesh(g, m); this.driftMesh.frustumCulled = false; this.driftMesh.renderOrder = 20;
    this.group.add(this.driftMesh);
  }

  // 회오리 먼지: 위로 벌어진 원통에 나선 무늬가 돌아 올라감 (가장자리는 흐리게)
  _devils(low) {
    const N = 22, M = 9, pos = [], idx = [];
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) pos.push(i / N, j / M, 0);
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.devils = LIFE.devils.slice(0, low ? 2 : 3).map((o, k) => {
      const m = new THREE.ShaderMaterial({ uniforms: { ...this.uni, uH: { value: o.h }, uSeed: { value: k * 3.7 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `uniform float uTime, uH, uSeed; varying vec2 vU; varying float vF, vD;
void main() {
  float a = position.x * 6.2831853, h = position.y, t = uTime + uSeed;
  float r = (0.028 + 0.15 * pow(h, 1.25)) * uH * (1.0 + 0.12 * sin(t * 1.3 + h * 5.0));
  vec3 c = vec3(sin(t * 0.7 + h * 2.6) * h * 0.09 * uH, h * uH, cos(t * 0.55 + h * 2.1) * h * 0.09 * uH);
  vec3 n = vec3(cos(a), 0.0, sin(a)), wp = (modelMatrix * vec4(c + n * r, 1.0)).xyz;
  vec3 v = normalize(cameraPosition - wp); vF = abs(dot(n, normalize(vec3(v.x, 0.0, v.z)))); vD = length(cameraPosition - wp); vU = vec2(position.x, h);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,
        fragmentShader: `${DUST_GLSL}
uniform float uSeed; varying vec2 vU; varying float vF, vD;
void main() {
  float t = uTime * 0.9 + uSeed;
  float a = texture2D(tN, vec2(vU.x * 0.25 + vU.y * 0.12 - t * 0.11, vU.y * 0.16 - t * 0.035)).g, b = texture2D(tN, vec2(vU.x * 0.5 - t * 0.17, vU.y * 0.4 - t * 0.05 + 0.3)).a;
  float k = smoothstep(0.36, 0.72, a * 0.6 + b * 0.4) * pow(max(vF, 0.0), 1.6) * smoothstep(0.0, 0.05, vU.y) * pow(max(1.0 - vU.y, 0.0), 0.8) * smoothstep(14.0, 45.0, vD);
  if (k < 0.004) discard;
  gl_FragColor = vec4(uCol * 1.05, k * (0.42 + 0.3 * (1.0 - vU.y)));
}` });
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 21;
      this.group.add(mesh);
      return { o, mesh, a: k * 2 };
    });
  }

  _ground(x, y, q) {
    const ox = x - q.px, oy = y - q.py, d = q.d + ox * q.nx + oy * q.ny;
    this._d = d;
    if (Math.abs(d) < this.track.wallHalf + 0.3 && !this.track.bridge[q.i]) return q.z + 0.03;
    return this.T.heightAt(x, y);
  }
  _spawn(b, i0, dir) {
    const t = this.track, ahead = rand(...LIFE.ahead), i = (((i0 + Math.round((dir * ahead) / t.seg)) % t.count) + t.count) % t.count;
    const nx = -t.ty[i], ny = t.tx[i], w = this.wind, along = w[0] * nx + w[1] * ny;
    b.wait = rand(...LIFE.gap);
    if (Math.abs(along) < 0.4 || t.bridge[i]) return; // 바람과 나란한 길·다리는 안 건넘
    const d = -Math.sign(along) * rand(13, 34), x = t.x[i] + nx * d, y = t.y[i] + ny * d, g = this.T.heightAt(x, y);
    if (Math.abs(g - t.z[i]) > 3.5) return; // 낭떠러지·벽 쪽에서는 안 나옴
    const v = rand(...LIFE.speed);
    Object.assign(b, { on: true, t: 0, free: 0, x, y, r: rand(...LIFE.size) / 2, z: g + 0.6, vx: w[0] * v, vy: w[1] * v, vz: 1, v, i });
    b.q.set(Math.random(), Math.random(), Math.random(), 1).normalize();
  }

  // cars: 차 그룹들 (세계 행렬), light: daytime.lightAt 결과, E: 바닥 조도 (하늘빛 + 햇빛, sky.illuminance)
  update(dt, camera, cars, light, E) {
    const t = this.track, cam = camera.getWorldPosition(this._p), cx = cam.x, cy = -cam.z, cz = cam.y, M = this._m;
    // 먼지 색: 모래빛 × (햇빛 + 하늘빛) / π — 땅에 놓인 모래와 같은 밝기라 해가 져도 혼자 환하지 않음
    const up = Math.max(0, light.dir[1]) * light.sun, S = light.ground.map((v) => v * up), sky = Math.max(E - (0.2126 * S[0] + 0.7152 * S[1] + 0.0722 * S[2]), E * 0.06);
    this.uni.uCol.value.set((S[0] + sky * 0.95) * 0.172, (S[1] + sky * 0.98) * 0.098, (S[2] + sky * 1.25) * 0.054);
    const q = t.closest(cx, cy, this.hint < 0 ? undefined : this.hint, cz, this._near); this.hint = q.i;
    const f = camera.getWorldDirection(this._f), dir = f.x * t.tx[q.i] - f.z * t.ty[q.i] >= 0 ? 1 : -1;
    // 차들의 속도 (치인 회전초가 튕겨 나갈 방향)
    const C = cars.map((g, k) => { const e = g && g.matrixWorld ? g.matrixWorld.elements : null, p = this.prev[k] || (this.prev[k] = { x: 0, y: 0, vx: 0, vy: 0 }); if (!e) return null; const x = e[12], y = -e[14]; if (dt > 0) { const vx = (x - p.x) / dt, vy = (y - p.y) / dt; if (Math.hypot(vx, vy) < 160) { p.vx = vx; p.vy = vy; } } p.x = x; p.y = y; p.z = e[13]; return p; });
    this.weeds.forEach((b, k) => {
      if (!b.on) { b.wait -= dt; if (b.wait <= 0) this._spawn(b, q.i, dir); if (!b.on) { this.weedMesh.setMatrixAt(k, this.M0); return; } }
      b.t += dt; b.free -= dt;
      const w = this.wind, nq = t.closest(b.x, b.y, b.i, b.z, b.near || (b.near = {})); b.i = nq.i; nq.px = b.x; nq.py = b.y;
      if (b.free <= 0) { b.vx += (w[0] * b.v - b.vx) * Math.min(1, dt * 1.4); b.vy += (w[1] * b.v - b.vy) * Math.min(1, dt * 1.4); }
      b.vz -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const g = this._ground(b.x, b.y, nq), ad = Math.abs(this._d), toRoad = this._d * (b.vx * nq.nx + b.vy * nq.ny) < 0;
      if (b.z < g + b.r * 0.86) {
        b.z = g + b.r * 0.86;
        const rail = ad > 5 && ad < 9.5 && (toRoad ? ad > 6.2 : ad < 6); // 가드레일 앞에서는 폴짝
        b.vz = rail ? 4.3 : Math.max(-b.vz * 0.42, Math.random() < 0.5 ? rand(0.6, 2.4) : 0);
      }
      for (const c of C) { // 차에 치임
        if (!c || b.free > 0) continue;
        const dx = b.x - c.x, dy = b.y - c.y, sp = Math.hypot(c.vx, c.vy);
        if (dx * dx + dy * dy > (1.5 + b.r) ** 2 || Math.abs(b.z - c.z) > 1.9 || sp < 4) continue;
        b.free = 1.6; b.vx = c.vx * rand(0.75, 1.05) + rand(-5, 5); b.vy = c.vy * rand(0.75, 1.05) + rand(-5, 5); b.vz = Math.min(11, 3.5 + sp * 0.11); b.v = rand(...LIFE.speed);
      }
      const back = (b.x - cx) * f.x - (b.y - cy) * f.z;
      if (b.t > 16 || (!toRoad && ad > 38) || back < -25 || b.z < t.z[b.i] - 12) { b.on = false; b.wait = rand(...LIFE.gap); this.weedMesh.setMatrixAt(k, this.M0); return; }
      const sp = Math.hypot(b.vx, b.vy); // 구르는 방향으로 돎
      if (sp > 0.1) b.q.premultiply(this._q.setFromAxisAngle(this._ax.set(-b.vy / sp, 0, -b.vx / sp), (sp * dt) / b.r * 0.8)).normalize();
      this.weedMesh.setMatrixAt(k, M.compose(this._s.set(b.x, b.z, -b.y), b.q, this._ax.setScalar(b.r * 2)));
    });
    this.weedMesh.instanceMatrix.needsUpdate = true;
    this.birds.forEach((b, k) => {
      b.a += b.w * dt;
      const F = b.f, x = F.x + Math.cos(b.a) * b.R, y = F.y + Math.sin(b.a) * b.R * 0.85, z = b.z + Math.sin(b.a * 0.7 + k) * 4;
      // 왼쪽으로 돎 (반시계): 앞 = 접선, 안쪽 날개를 내림
      this._e.set(0, Math.atan2(Math.cos(b.a) * 0.85, -Math.sin(b.a)) - Math.PI / 2, 0.36);
      this.birdMesh.setMatrixAt(k, M.compose(this._s.set(x, z, -y), this._q.setFromEuler(this._e), this._ax.setScalar(1.25)));
    });
    this.birdMesh.instanceMatrix.needsUpdate = true;
    for (const d of this.devils) {
      d.a += dt * 0.05;
      const x = d.o.x + Math.cos(d.a) * d.o.R, y = d.o.y + Math.sin(d.a * 1.4) * d.o.R * 0.5;
      d.mesh.position.set(x, this.T.heightAt(x, y) - 0.4, -y);
    }
  }
}
