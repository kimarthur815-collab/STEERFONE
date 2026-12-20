// 오토바이 뒷불 빛 꼬리 (v0.162 사용자 "바이크 빨라지면 뒤에 불빛 따라가는 거 좀 고퀄로 만들어줘")
//   오래 열어 둔 카메라로 찍은 밤길 자동차 불빛처럼: 지나온 길을 따라 끊김 없이 휘는 가는 빛 줄 여러 가닥(가운데는 하얗게 뜨겁고 둘레는 붉게 번짐) + 길바닥에 깔리는 붉은 빛
//   마디마다 앞뒤 이웃까지 네 점을 셰이더에 넘겨 부드러운 곡선(Catmull-Rom)으로 이음 → 마디 사이 꺾임·틈 없음. 전부 더하는 빛 한 번에 그림 (그리기 1번)
import * as THREE from 'three';

const VS = /* glsl */ `
attribute vec3 iA; attribute vec3 iB; attribute vec3 iC; attribute vec3 iD; // 네 점: iB → iC 를 그림
attribute vec4 iS; // 꼬리에서의 자리 처음·끝 (0 뒷불 ~ 1 꼬리 끝), 반 너비 m, 밝기
attribute vec4 iM; // 하얀 심 0~1, 길바닥에 누움 1 · 카메라를 봄 0, 씨앗, 안 씀
attribute vec4 iO; attribute vec3 iX; // 고리(공중 회전)의 가운데, 고리면 1 · 도는 축 (오토바이의 옆)
varying vec2 vUv; varying vec3 vK;
void main() {
  float t = position.x, t2 = t * t, t3 = t2 * t, s = mix(iS.x, iS.y, t);
  vec3 p = 0.5 * (2.0 * iB + (iC - iA) * t + (2.0 * iA - 5.0 * iB + 4.0 * iC - iD) * t2 + (3.0 * iB - iA - 3.0 * iC + iD) * t3);
  vec3 d = 0.5 * ((iC - iA) + 2.0 * (2.0 * iA - 5.0 * iB + 4.0 * iC - iD) * t + 3.0 * (3.0 * iB - iA - 3.0 * iC + iD) * t2);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec3 dv = (modelViewMatrix * vec4(d, 0.0)).xyz, up = normalize((modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  vec3 side = cross(dv, iM.y > 0.5 ? up : mv.xyz); float L = length(side); side = L > 1e-5 ? side / L : vec3(1.0, 0.0, 0.0);
  float far = length(mv.xyz), w = iS.z * mix(mix(0.3, 1.0, smoothstep(0.8, 5.5, far)), 1.0, iM.y) * mix(mix(0.8, 1.0, smoothstep(0.0, 0.08, s)) * (1.0 - 0.72 * s), 1.0 + 0.5 * s, iM.y), w2 = max(w, far * 0.0016); // (멀어도 한 픽셀보다 안 가늘어지게 — 대신 그만큼 옅게)
  mv.xyz += side * w2 * position.y;
  mv.xyz *= 1.0 - 0.02 * iM.y; // (길바닥 빛은 눈 쪽으로 조금 당김 — 길 요철에 묻혀 가장자리가 딱 잘려 보이지 않게)
  gl_Position = projectionMatrix * mv;
  float near = mix(smoothstep(1.5, 4.4, far), smoothstep(1.5, 5.0, far), iM.y); // (카메라로 다가올수록 가늘고 옅게 — 바로 뒤에서 봐도 화면을 안 덮음)
  float hide = 1.0; // 고리가 오토바이 앞을 가로지르는 자리는 안 그림 (앞·뒤에서 봐도 몸을 뚫고 지나가는 줄로 안 보이게)
  if (iO.w > 0.5) { vec3 c = (modelViewMatrix * vec4(iO.xyz, 1.0)).xyz, e = normalize(-c), q = (modelViewMatrix * vec4(p, 1.0)).xyz - c, x = (modelViewMatrix * vec4(iX, 0.0)).xyz; float f = dot(q, e); q -= e * f; float a = dot(q, x); // 몸 = 옆으로 42cm, 위아래·앞뒤로 1.2m
    hide = mix(1.0, smoothstep(0.62, 0.86, length(vec2(a / 0.42, sqrt(max(0.0, dot(q, q) - a * a)) / 1.2))), smoothstep(-0.1, 0.35, f)); }
  vUv = vec2(s, position.y); vK = vec3(iS.w * near * hide * w / w2, iM.x, iM.y);
}`;
const FS = /* glsl */ `
uniform vec3 uHot; uniform vec3 uRed; uniform vec3 uDeep;
varying vec2 vUv; varying vec3 vK;
void main() {
  float s = clamp(vUv.x, 0.0, 1.0), v = clamp(abs(vUv.y), 0.0, 1.0), q = 1.0 - s, e = 1.0 - v * v; // (0~1로 묶음: MSAA가 띠 밖 값으로 칠해도 NaN이 안 나게)
  float body = q * sqrt(q) * smoothstep(0.0, 0.012, s + 0.006);
  vec3 c = uHot * exp(-v * v * 90.0) * vK.y * q * q * q + uRed * exp(-v * v * 22.0) * body + uDeep * exp(-v * v * 4.5) * e * body;
  c = mix(c, uDeep * e * e * e * q * q * smoothstep(0.0, 0.3, s), vK.z); // (길바닥: 앞뒤·옆으로 서서히)
  gl_FragColor = vec4(c * vK.x, 1.0);
}`;

export class LightTrail {
  constructor(scene, max = 420) {
    this.max = max; this.n = 0;
    const geo = new THREE.InstancedBufferGeometry(), R = 4, P = [], I = []; // 한 마디를 길이로 4칸 (마디가 많아서 이만하면 매끈함)
    for (let r = 0; r <= R; r++) P.push(r / R, -1, 0, r / R, 1, 0);
    for (let r = 0; r < R; r++) { const k = r * 2; I.push(k, k + 2, k + 3, k, k + 3, k + 1); }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); geo.setIndex(I);
    this.at = {}; for (const [k, n] of [['iA', 3], ['iB', 3], ['iC', 3], ['iD', 3], ['iS', 4], ['iM', 4], ['iO', 4], ['iX', 3]]) geo.setAttribute(k, (this.at[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage)));
    geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uHot: { value: new THREE.Vector3(6.4, 3.3, 2.2) }, uRed: { value: new THREE.Vector3(4.3, 0.26, 0.1) }, uDeep: { value: new THREE.Vector3(0.8, 0.022, 0.012) } } }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false; scene.add(this.mesh);
  }
  // P: 점들 [x, y, z, x, y, z …] (앞 = 뒷불), N 점 수. w 반 너비 m · k 밝기 · hot 하얀 심 · flat 길바닥. K(i): 점마다 밝기 배 (없으면 1). mid·ax: 고리면 그 가운데와 도는 축
  line(P, N, w, k, hot, flat = 0, K = null, mid = null, ax = null) {
    const A = this.at, M = N - 1;
    for (let i = 0; i < M && this.n < this.max; i++) {
      const kk = K ? k * Math.min(K[i], K[i + 1]) : k; if (kk <= 0.002) continue;
      const j = this.n++, a = Math.max(0, i - 1) * 3, b = i * 3, c = (i + 1) * 3, d = Math.min(M, i + 2) * 3;
      for (let q = 0; q < 3; q++) { A.iB.array[j * 3 + q] = P[b + q]; A.iC.array[j * 3 + q] = P[c + q]; A.iA.array[j * 3 + q] = i ? P[a + q] : 2 * P[b + q] - P[c + q]; A.iD.array[j * 3 + q] = i + 2 <= M ? P[d + q] : 2 * P[c + q] - P[b + q]; }
      A.iS.array.set([i / M, (i + 1) / M, w, kk], j * 4); A.iM.array.set([hot, flat, 0, 0], j * 4); if (mid) { A.iO.array.set([mid.x, mid.y, mid.z, 1], j * 4); A.iX.array.set([ax.x, ax.y, ax.z], j * 3); } else A.iO.array[j * 4 + 3] = 0;
    }
  }
  flush(warm = false) {
    if (warm && !this.n) { this.at.iS.array.fill(0, 0, 4); this.n = 1; } // (셰이더를 미리 만들게 크기 0짜리 하나)
    const n = this.n; this.mesh.visible = n > 0; this.mesh.geometry.instanceCount = n;
    if (n) for (const a of Object.values(this.at)) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    this.n = 0;
  }
}
