// 1인칭 (오토바이 필살기 — 사용자 "1인칭에 가깝게가 아니라 그냥 1인칭"): 레이서의 눈에서 본 화면
//   장갑 낀 두 팔(손가락 마디마다 뼈) · 핸들과 켜진 계기판·거울이 있는 앞머리 · 눈 자리 카메라. 왼손이 시한폭탄을 꺼내 연료통에 붙이는 움직임은 js/ult/c4.js. 모양은 tools/eject/fp.c로 만들어 줄인 것 (assets/fp/fp.glb)
//   내 화면에서만 보이고, 그동안 원래 모델의 핸들·거울·앞유리와 레이서 윗몸은 안 그림 (js/bike/bike.js · js/horse/rider.js uFp)
import * as THREE from 'three';
import { loadGLB } from '../classic/tripo.js';
import { once } from '../assets.js';
import { VERSION } from '../version.js';
import { EJECT } from './bike.js';
import { handAt } from './c4.js';

const V = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, AX = new V(1, 0, 0), AZ = new V(0, 0, 1), UP = new V(0, 1, 0);
// 전부 임시값 (오토바이 좌표 m: 앞 −z · 오른쪽 +x · 위 +y)
export const EYES = {
  at: [0, 1.49, 0.35], pitch: -13.5, tank: -29, fov: 84, wide: 102, // (사용자 "1인칭 좀 광각으로": 69 → 84) 눈 자리 · 내려다보는 각 ° · 폭탄을 붙일 때 내려다보는 각 ° · 세로 시야 ° · 화면이 좁아도 가로로 적어도 이만큼 °
  in: 0.42, out: 0.75, lean: 0.8, roll: 0.55, near: 0.05, // 들어가는 초 · 나오는 초 · 누운 각에서 자리가 따라가는 몫 · 화면이 기우는 몫 · 가까이 자르는 거리 m
};
const D2R = Math.PI / 180;
// ---------- 모양 ----------
const load = once(() => loadGLB(`assets/fp/fp.glb?v=${VERSION}`).then((g) => {
  const o = {}, v = new V(); g.scene.updateMatrixWorld(true);
  g.scene.traverse((m) => {
    if (!m.isMesh) return; const s = m.geometry, n = s.attributes.position.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), N3 = new THREE.Matrix3().getNormalMatrix(m.matrixWorld), d = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(s.attributes.position, i).applyMatrix4(m.matrixWorld).toArray(P, i * 3); v.fromBufferAttribute(s.attributes.normal, i).applyMatrix3(N3).normalize().toArray(N, i * 3); }
    d.setAttribute('position', new THREE.BufferAttribute(P, 3)); d.setAttribute('normal', new THREE.BufferAttribute(N, 3)); const c4 = (a, k = 1) => { const b = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let e = 0; e < 4; e++) b[i * 4 + e] = Math.round(a.getComponent(i, e) * k); return b; };
    d.setAttribute('aCol', new THREE.BufferAttribute(c4(s.attributes.color, 255), 4, true)); d.setAttribute('aAtt', new THREE.BufferAttribute(c4(s.attributes._att, 255), 4, true)); d.setIndex(s.index);
    if (s.attributes.skinIndex) { d.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(c4(s.attributes.skinIndex)), 4)); const w = new Float32Array(n * 4); for (let i = 0; i < n; i++) for (let e = 0; e < 4; e++) w[i * 4 + e] = s.attributes.skinWeight.getComponent(i, e); d.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); }
    d.boundingSphere = new THREE.Sphere(new V(0, 1, -0.5), 3); o[m.name || m.parent.name] = d;
  }); return o;
}));
// 재질 하나: 정점 색·거칠기·금속 + 가죽 결·탄소 무늬·천 결 (가까이서만)
const PATTERN = /* glsl */ `
float fh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float fn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(fh(i), fh(i + vec3(1, 0, 0)), f.x), mix(fh(i + vec3(0, 1, 0)), fh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(fh(i + vec3(0, 0, 1)), fh(i + vec3(1, 0, 1)), f.x), mix(fh(i + vec3(0, 1, 1)), fh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float grain(vec3 p, float k) { // 결의 높이
  if (k < 0.5) return 0.0; float w = max(max(fwidth(p.x), fwidth(p.y)), fwidth(p.z));
  if (k < 1.5) { vec3 q = p * 520.0; float a = abs(fn(q) - 0.5) + 0.6 * abs(fn(q * 2.1) - 0.5); return a * (1.0 - smoothstep(0.25, 0.9, w * 520.0)) * 0.00030; }
  if (k < 2.5) return 0.0;
  if (k < 3.5) { vec2 q = vec2(p.x + p.y * 0.6, p.z) * 1500.0; return (sin(q.x) * sin(q.y)) * (1.0 - smoothstep(0.4, 1.4, w * 1500.0)) * 0.00010; }
  return fn(p * 900.0) * (1.0 - smoothstep(0.25, 0.9, w * 900.0)) * 0.00022; }
float weave(vec3 p) { vec2 q = p.xz / 0.0030; vec2 i = floor(q), f = fract(q); float t = mod(i.x + i.y, 4.0); float o = step(1.5, t); float a = o > 0.5 ? abs(f.x - 0.5) : abs(f.y - 0.5); return (o > 0.5 ? 0.62 : 1.0) * (1.0 - a * 0.7); }`;
function material() {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }); m.userData.tint = { value: new THREE.Color(0.8, 0.02, 0.02) }; m.userData.wind = { value: new THREE.Vector2(0, 0) }; // (wind: 소매가 바람에 떨리는 세기 · 시각)
  m.onBeforeCompile = (s) => {
    s.uniforms.uTint = m.userData.tint; s.uniforms.uWind = m.userData.wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCol, aAtt; varying vec4 vC4, vA4; varying vec3 vBd; uniform vec2 uWind;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vC4 = aCol; vA4 = aAtt; vBd = position;\n#ifdef USE_SKINNING\n if ( uWind.x > 0.001 ) { float sl = smoothstep( 0.045, 0.12, position.z ) * smoothstep( 0.62, 0.40, position.z ), a = position.z * 78.0 - uWind.y * 46.0, b = atan( position.y, position.x ); transformed += normal * sl * uWind.x * ( 0.0030 * sin( a + b * 2.0 ) + 0.0021 * sin( a * 1.7 - b * 3.0 + uWind.y * 17.0 ) ); }\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uTint; varying vec4 vC4, vA4; varying vec3 vBd; ${PATTERN}`)
      .replace('#include <map_fragment>', 'float fpK = floor( vA4.w * 5.1 + 0.5 ); diffuseColor.rgb = vC4.rgb * vC4.rgb * mix( vec3( 1.0 ), uTint * 1.35, vA4.z ); if ( fpK > 1.5 && fpK < 2.5 ) { float wv = weave( vBd ), wf = 1.0 - smoothstep( 0.35, 1.2, fwidth( vBd.x + vBd.z ) / 0.0030 ); diffuseColor.rgb *= mix( 0.85, 0.45 + 1.1 * wv, wf ); }')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vC4.a, 0.04, 1.0 );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vA4.y;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { float h = grain( vBd, fpK ); vec3 px = dFdx( - vViewPosition ), py = dFdy( - vViewPosition ); vec3 r1 = cross( py, normal ), r2 = cross( normal, px ); float d = dot( px, r1 ); vec3 g = sign( d ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 ); if ( abs( d ) > 1e-12 ) normal = normalize( abs( d ) * normal - g ); }')
      .replace('#include <aomap_fragment>', 'float fpAo = vA4.x; reflectedLight.indirectDiffuse *= fpAo; reflectedLight.indirectSpecular *= mix( 1.0, fpAo, 0.85 ); reflectedLight.directDiffuse *= mix( 0.62, 1.0, fpAo ); reflectedLight.directSpecular *= mix( 0.45, 1.0, fpAo );');
  };
  m.customProgramCacheKey = () => 'fp2'; return m;
}
// 앞유리: 둥글게 휜 옅은 유리 + 검은 테
function screenGeo() {
  const nu = 22, nv = 14, P = [], I = [], edge = [], at = (u, t0) => { const t = t0 * (1 - 0.20 * Math.abs(u) ** 3.2), a = u * 1.02, w = mix(0.158, 0.118, t ** 1.6), y = mix(0.946, 1.182, t) + 0.018 * Math.sin(Math.PI * t), z = mix(-0.812, -0.486, t ** 1.12); return [w * Math.sin(a) / Math.sin(1.02), y - 0.055 * (1 - Math.cos(a)) * (1 - t * 0.5), z + 0.21 * (1 - Math.cos(a))]; };
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { P.push(...at((j / nu) * 2 - 1, i / nv)); if (i < nv && j < nu) { const q = i * (nu + 1) + j; I.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  for (let i = 0; i <= 8; i++) edge.push(new V(...at(-1, i / 8))); for (let j = 1; j < 24; j++) edge.push(new V(...at((j / 24) * 2 - 1, 1))); for (let i = 8; i >= 0; i--) edge.push(new V(...at(1, i / 8)));
  return [g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge), 90, 0.0026, 7)];
}
function screenMat() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x0a0c10, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float fpF = pow( 1.0 - abs( dot( normalize( vViewPosition ), normal ) ), 3.0 ); diffuseColor.a = clamp( 0.13 + 0.62 * fpF, 0.0, 0.8 ); #include <opaque_fragment>'.replace('; #include', ';\n#include')); }; m.customProgramCacheKey = () => 'fpglass1'; return m;
}

// ---------- 계기판 ----------
const DASH = { at: [0, 1.0140, -0.5640], n: [0, 0.4650, 0.8853], w: 0.159, h: 0.090, px: [512, 290], hz: 24, max: 14000, red: 0.84 };
class Dash {
  constructor() {
    this.c = document.createElement('canvas'); [this.c.width, this.c.height] = DASH.px; this.g = this.c.getContext('2d'); this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.mat = new THREE.MeshBasicMaterial({ map: this.tex }); this.t = 9; this.r = 0; this.v = 0;
    this.geo = new THREE.PlaneGeometry(DASH.w, DASH.h); const n = new V(...DASH.n).normalize(); this.q = new Q().setFromUnitVectors(AZ, n); this.p = new V(...DASH.at).addScaledVector(n, 0.0006);
  }
  mesh() { const m = new THREE.Mesh(this.geo, this.mat); m.position.copy(this.p); m.quaternion.copy(this.q); return m; }
  // o: { kmh, rev 0~1, gear, boot 새 오토바이가 켜지는 중 0~1 (1 = 다 켜짐), hot 빨갛게 번쩍 }
  draw(o, dt, expo) {
    this.mat.color.setScalar(clamp(0.62 / Math.max(0.12, expo), 0.35, 2.6)); if ((this.t += dt) < 1 / DASH.hz && dt > 0) return; this.t = 0; const g = this.g, [W, H] = DASH.px, b = o.boot ?? 1, hot = !!o.hot; this.r += (o.rev - this.r) * 0.75;
    let k = this.r, dim = 1; if (b < 1) { k = b < 0.12 ? 0 : b < 0.55 ? sm((b - 0.12) / 0.43) : 1 - sm((b - 0.55) / 0.45) * (1 - this.r); dim = b < 0.12 ? 0 : 1; }
    g.fillStyle = hot ? '#1c0402' : '#050608'; g.fillRect(0, 0, W, H); if (!dim) { this.tex.needsUpdate = true; return; }
    const n = 46, x0 = 20, w = (W - 40) / n; for (let i = 0; i < n; i++) { const f = i / n, on = f < k, red = f >= DASH.red, h = 24 + 34 * f ** 1.7; g.fillStyle = on ? (red ? '#ff3a22' : hot ? '#ffd9cf' : '#eef1f4') : red ? '#3c120e' : '#1d2025'; g.fillRect(x0 + i * w, 78 - h, w - 3, h); }
    g.fillStyle = '#7d848d'; g.font = "700 15px 'Steer Gothic', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; for (let i = 0; i <= 14; i += 2) g.fillText(String(i), x0 + (W - 40) * (i / 14) * 0.985 + 3, 99);
    g.textAlign = 'right'; g.fillStyle = '#f6f8fa'; g.font = "900 128px 'Steer Wide', 'Arial Black', sans-serif"; g.fillText(String(Math.round(b < 1 ? o.kmh * sm((b - 0.4) / 0.5) : o.kmh)), 352, 232); g.textAlign = 'left'; g.font = "700 25px 'Steer Gothic', sans-serif"; g.fillStyle = '#8c939c'; g.fillText('km/h', 364, 232);
    g.fillStyle = k > DASH.red ? '#ff3a22' : '#f6f8fa'; g.font = "900 74px 'Steer Wide', 'Arial Black', sans-serif"; g.fillText(String(Math.max(1, o.gear || 1)), 384, 188);
    g.fillStyle = '#1d2025'; g.fillRect(20, 252, W - 40, 3); g.fillStyle = '#8c939c'; g.fillRect(20, 252, (W - 40) * 0.985, 3); g.fillStyle = '#59606a'; for (let i = 0; i < 5; i++) g.fillRect(20 + i * 28, 266, 18, 8); this.tex.needsUpdate = true;
  }
}

// ---------- 팔 ----------
const J = [[[-0.0245, -0.012, -0.03], [-0.05542, -0.02083, -0.06003], [-0.07089, -0.02787, -0.09063], [-0.07773, -0.03357, -0.1177]], [[-0.0315, 0.004, -0.09], [-0.03475, -0.00301, -0.13332], [-0.03668, -0.0127, -0.15898], [-0.03815, -0.02368, -0.17856]], [[-0.0095, 0.0085, -0.0955], [-0.00974, 0.00085, -0.14289], [-0.00988, -0.00989, -0.17143], [-0.00998, -0.02136, -0.19194]], [[0.0128, 0.0055, -0.0905], [0.01605, -0.00151, -0.13382], [0.01805, -0.01155, -0.16041], [0.01952, -0.02253, -0.18]], [[0.033, -0.002, -0.08], [0.03859, -0.0075, -0.1136], [0.0419, -0.01507, -0.13345], [0.04484, -0.02508, -0.15109]]].map((f) => f.map((p) => new V(...p)));
const FAN = [0, -0.075, -0.005, 0.075, 0.165], A0 = [0.16, 0.36, 0.51]; // 쉰 자세의 벌어짐 · 굽힘 (rad)
// 손 모양: 손가락마다 굽힘 ° [첫·둘째·셋째 마디] (엄지는 마디가 향하는 쪽), fan 벌어짐 배율
const HANDS = {
  grip: { f: [[33, 78, 52], [35, 80, 55], [37, 80, 55], [40, 76, 52]], fan: 0.35, th: [[-0.40, -0.60, -0.69], [0.02, -0.56, -0.83], [0.46, -0.34, -0.82]] },
  air: { f: [[2, 16, 11], [-3, 11, 9], [4, 17, 12], [10, 22, 14]], fan: 2.7, th: [[-0.84, -0.03, -0.54], [-0.74, -0.02, -0.67], [-0.66, 0.03, -0.75]] },
  hold: { f: [[34, 60, 34], [37, 62, 36], [40, 62, 36], [44, 58, 34]], fan: 1.0, th: [[-0.82, -0.40, -0.40], [-0.62, -0.75, -0.24], [-0.32, -0.93, -0.16]] }, // 폭탄을 쥔 손
  reach: { f: [[14, 30, 20], [12, 28, 18], [14, 30, 20], [18, 32, 22]], fan: 1.3, th: [[-0.74, -0.30, -0.60], [-0.52, -0.28, -0.80], [-0.35, -0.22, -0.91]] },
};
const basis = (fan, a, o) => { const x = new V(Math.cos(fan), 0, Math.sin(fan)), z = new V(-Math.sin(fan) * Math.cos(a), Math.sin(a), Math.cos(fan) * Math.cos(a)); return o.setFromRotationMatrix(new M4().makeBasis(x, new V().crossVectors(z, x), z)); }; // z = 손가락이 뻗는 쪽의 반대
const REST = J.map((f, i) => [0, 1, 2].map((k) => (i ? basis(FAN[i], A0[k], new Q()).invert() : f[k + 1].clone().sub(f[k]).normalize())));
const poseOf = (H) => J.map((f, i) => [0, 1, 2].map((k) => { if (!i) return new Q().setFromUnitVectors(REST[0][k], new V(...H.th[k]).normalize()); let a = 0; for (let e = 0; e <= k; e++) a += H.f[i - 1][e] * D2R; return basis(FAN[i] * H.fan, a, new Q()).multiply(REST[i][k]); }));
const POSE = Object.fromEntries(Object.entries(HANDS).map(([k, h]) => [k, poseOf(h)]));
// 손잡이 (오토바이 좌표, 오른쪽): 가운데 · 바깥쪽 방향. 손 좌표에서 손잡이가 지나는 자리
const BAR = { c: [0.3292, 0.9387, -0.3695], d: [0.8845, -0.2149, 0.4124] }, HOLD = [0.0015, -0.0300, -0.0935], ELBOW = [0.40, 0.10, 0.91];

class Arm {
  constructor(geo, mat, side) {
    this.side = side; this.root = new THREE.Group(); this.bones = Array.from({ length: 18 }, () => new THREE.Bone()); const rest = [new V(), new V(), ...J.flatMap((f) => f.slice(0, 3)), new V(0, 0, L1)]; for (const b of this.bones) { b.matrixAutoUpdate = false; this.root.add(b); }
    const inv = rest.map((p) => new M4().makeTranslation(-p.x, -p.y, -p.z)); this.mesh = new THREE.SkinnedMesh(geo, mat); this.mesh.bindMode = 'detached'; this.mesh.bind(new THREE.Skeleton(this.bones, inv), new M4()); this.mesh.frustumCulled = false; this.mesh.scale.x = side; // (왼팔 = 거울)
    this.W = new V(0.3 , -0.3, -0.4); this.H = new Q(); this.F = new V(0, -0.3, 1);
  }
  // 손목 W · 손 돌림 H (카메라 좌표, 왼팔은 거울 좌표) · fin: 손가락 다섯의 마디 돌림. 어깨는 늘 화면 아래 귀퉁이 밖 — 팔꿈치는 손목과 어깨 사이에서 바깥·아래로 (모자라면 팔이 조금 늘어남)
  set(W, H, fin) {
    const put = (i, p, q) => this.bones[i].matrixWorld.compose(p, q, ONE), S = _s1.fromArray(SHOULDER), d = _s2.copy(S).sub(W), D = d.length(), k = Math.max(1, D / ((L1 + L2) * 0.985)), a = L1 * k, b = L2 * k; d.divideScalar(D); const x0 = (a * a - b * b + D * D) / (2 * D), r = Math.sqrt(Math.max(0, a * a - x0 * x0)), n = _s3.fromArray(POLE); n.addScaledVector(d, -n.dot(d)).normalize(); const E = _s4.copy(W).addScaledVector(d, x0).addScaledVector(n, r), Y = _f2.set(0, 1, 0).applyQuaternion(H), sc = _s5.set(1, 1, k);
    const limb = (i, from, to) => { const z = _f1.copy(to).sub(from).normalize(), y = _s6.copy(Y), x = _f3.crossVectors(y, z).normalize(); y.crossVectors(z, x); this.bones[i].matrixWorld.compose(from, _fq.setFromRotationMatrix(_fm.makeBasis(x, y, z)), sc); }; limb(0, W, E); limb(17, E, S); put(1, W, H);
    for (let f = 0; f < 5; f++) { const p = _f1.copy(J[f][0]).applyQuaternion(H).add(W); for (let s = 0; s < 3; s++) { const q = _fq.copy(H).multiply(fin[f][s]); put(2 + f * 3 + s, p, q); if (s < 2) p.add(_f2.copy(J[f][s + 1]).sub(J[f][s]).applyQuaternion(q)); } }
    this.mesh.skeleton.update();
  }
}
const ONE = new V(1, 1, 1), L1 = 0.285, L2 = 0.345, SHOULDER = [0.245, -0.40, 0.02], POLE = [0.85, -0.62, 0.10], _s1 = new V(), _s2 = new V(), _s3 = new V(), _s4 = new V(), _s5 = new V(), _s6 = new V(), _f1 = new V(), _f2 = new V(), _f3 = new V(), _fq = new Q(), _fq2 = new Q(), _fm = new M4();
const MIRR = new M4().makeScale(-1, 1, 1);
// 손잡이를 쥔 손의 자리·돌림 (오토바이 좌표, 오른손). tw: 스로틀을 감은 각
const GRIP0 = (() => { const x = new V(...BAR.d).normalize(), e = new V(...ELBOW).normalize(), z = e.clone().addScaledVector(x, -e.dot(x)).normalize(), y = new V().crossVectors(z, x), H = new Q().setFromRotationMatrix(new M4().makeBasis(x, y, z)).multiply(new Q().setFromAxisAngle(AX, 0.20)); return { x, H, W: new V(...BAR.c).sub(new V(...HOLD).applyQuaternion(H)) }; })();


// ---------- 앞머리 한 벌 (오토바이 tilt에 붙임) ----------
export class Front {
  constructor(geo, mat, dash) {
    this.g = new THREE.Group(); this.g.name = 'fp-front'; const c = new THREE.Mesh(geo, mat); c.receiveShadow = true; this.sg = screenGeo(); const s = new THREE.Mesh(this.sg[0], Front.glass || (Front.glass = screenMat())), r = new THREE.Mesh(this.sg[1], Front.rim || (Front.rim = new THREE.MeshStandardMaterial({ color: 0x060607, roughness: 0.4 }))); s.renderOrder = 5; this.g.add(c, s, r, dash.mesh()); this.g.traverse((o) => { o.frustumCulled = false; }); this.g.visible = false;
  }
}

// 떠 있을 때 손 (카메라 좌표, 오른손): 손목 · 손 돌림 (yxz) · FLAIL 중심을 잡으려고 팔을 크게 휘젓는 폭 m·rad와 빠르기 (사용자 "공중에 있을 때 손을 좀 휘두른 다거나 그런 디테일")
const AIR = { W: [0.43, -0.20, -0.46], e: [0.62, -0.20, 0.42] }, FLAIL = { x: 0.105, y: 0.155, z: 0.10, w: 7.4, a: [0.42, 0.30, 0.55] };
const _p = new V(), _q = new Q(), _c = new V(), _cq = new Q(), _w = new V(), _r = new Q(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _A = new M4(), _B = new M4(), _C = new M4(), NOK = { k: 0, h: 0 }, _W = new V(), _H = new Q(), _F = new V(), _Wg = new V(), _Hg = new Q(), _t = new Q();

// 폭발 속을 지날 때 눈앞을 스쳐 가는 연기와 불빛 (팔보다 뒤)
const VEIL_V = /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const VEIL_F = /* glsl */ `
uniform float uK, uHot, uT, uGain; uniform vec3 uSun, uAmb; varying vec2 vP;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float puff(vec2 q, float z) { vec2 p = q * z; return n2(p * 2.1) * 0.5 + n2(p * 4.7 + 3.1) * 0.3 + n2(p * 9.8 + 7.7) * 0.2; }
void main() { // 가운데에서 바깥으로 다가오는 연기 덩이 세 겹
  float a = 0.0, l = 0.0, hot = 0.0; for (int i = 0; i < 3; i++) { float s = fract(uT * 1.15 + float(i) / 3.0), z = mix(3.4, 0.35, s), w = smoothstep(0.0, 0.25, s) * (1.0 - smoothstep(0.7, 1.0, s)), n = puff(vP + float(i) * 11.3 + floor(uT * 1.15 + float(i) / 3.0) * 5.7, z), d = smoothstep(0.42, 0.72, n) * w; a = a + d * 0.75 * (1.0 - a); l += d * (0.55 + 0.9 * (n - 0.4)); hot += d * smoothstep(0.72, 0.45, n); }
  float k = clamp(a * uK, 0.0, 0.9); vec3 smoke = vec3(0.13, 0.12, 0.115) * (uAmb * 0.7 + uSun * 0.45) * 0.3183 * (0.7 + 0.5 * l), fire = vec3(3.4, 0.95, 0.12) * hot * uHot * uGain;
  gl_FragColor = vec4(smoke * k + (fire + vec3(1.6, 0.5, 0.08) * uHot * uGain * 0.35) * uK, k); }`;

export class Eyes {
  constructor(tier = 'high') { this.tier = tier; this.ok = false; this.warm = 3; this.arms = null; this.fin = J.map(() => [new Q(), new Q(), new Q()]); }
  load() { return this._p || (this._p = load().then((G) => { this.mat = material(); this.dash = new Dash(); this.arms = [1, -1].map((s) => new Arm(G.arm, this.mat, s)); this.grp = new THREE.Group(); this.grp.name = 'fp-arms'; for (const a of this.arms) this.grp.add(a.mesh); this.grp.visible = false; this.cock = G.cock; this.bomb = G.bomb; this.VU = { uK: { value: 0 }, uHot: { value: 0 }, uT: { value: 0 }, uGain: { value: 1 }, uSun: { value: new V() }, uAmb: { value: new V() } }; this.veil = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), new THREE.ShaderMaterial({ vertexShader: VEIL_V, fragmentShader: VEIL_F, uniforms: this.VU, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); this.veil.position.z = -1.6; this.veil.renderOrder = 7; this.veil.frustumCulled = false; this.veil.visible = false; this.grp.add(this.veil); this.ok = true; }).catch((e) => console.warn('fp', e))); }
  front() { return new Front(this.cock, this.mat, this.dash); }
  hide() { if (this.grp) this.grp.visible = false; }
  // 한 화면의 카메라·팔. w = World (js/scene.js), g = 따라가는 오토바이 그림, v = 그 보기
  //   X: { hold 손잡이가 있는 tilt, rocket 날아가는 오토바이 자리 · boom 터진 자리 (화면 좌표, 없으면 null), tb 터진 뒤 초 }. 돌려줌: 얼마나 눈 자리에 들어왔나 0~1
  cam(w, g, v, dt, X) {
    const C = EYES, T = EJECT, S = w._fp || (w._fp = { k: 0, p: C.pitch, pv: 0, y: 0, yv: 0, r: 0, rv: 0, d: 0, dv: 0, f: 0, land: true, tw: 0 }), th = g && v ? v.th || 0 : 0, on = th > 0 && this.ok, tu = on ? th - T.rev : 9, cam = w.camera;
    S.k = g && this.ok ? clamp(S.k + (on ? dt / C.in : -dt / C.out), 0, 1) : 0; if (S.k <= 0) { S.p = C.pitch; S.pv = S.y = S.yv = S.r = S.rv = S.d = S.dv = S.f = 0; S.land = true; if (cam.near < 0.5) lens(w, 0.8); return 0; }
    const air = on && tu >= 0 && tu < T.air, e = sm(S.k), t = w.time, ln = air ? 0 : (g.lean || 0) * (1 - (g.fall || 0)), rev = on && tu < 0 ? sm((th - T.stick - 0.08) / (T.rev - T.stick - 0.18)) : 0;
    // 눈 자리
    g.updateMatrixWorld(true); const a = ln * C.lean, ca = Math.cos(a), sa = Math.sin(a), up = air ? sm(tu / 0.25) * sm((T.air - tu) / 0.35) : 0, crouch = on && tu < 0 ? 0.10 * sm((th - T.rev + 0.34) / 0.3) : 0;
    if (!on || th < T.stick) S.st = false; else if (!S.st) { S.st = true; if (th < T.stick + 0.2) { S.dv -= 0.5; S.pv -= 16; } } // (탁 붙는 순간)
    if (on && tu >= T.air && !S.land) { S.land = true; S.dv = -2.3; S.pv -= 60; } if (air) S.land = false;
    const x = C.at[0], y = C.at[1] + S.d - crouch + 0.05 * up, z = C.at[2] - 0.16 * up - 0.10 * crouch; _p.set(x * ca - y * sa, x * sa + y * ca, z).applyMatrix4(g.matrixWorld);
    // 보는 쪽
    let P = C.pitch, Y = 0; const yaw = g.rotation.y, at = (o, dy) => { _w.copy(o); _w.y += dy; _w.sub(_p); const f = -(_w.x * Math.sin(yaw) + _w.z * Math.cos(yaw)), s = _w.x * Math.cos(yaw) - _w.z * Math.sin(yaw); return [Math.atan2(_w.y, Math.hypot(f, s)) / D2R, f > 1 ? -Math.atan2(s, f) / D2R : 0]; };
    if (on && tu < 0) P = mix(mix(C.pitch, -7.5, rev), C.tank, sm(th / 0.25) * (1 - sm((th - T.stick - 0.12) / 0.42))); // (폭탄을 붙이는 동안 연료통을 내려다봄)
    else if (air) {
      if (X.rocket) { const q = at(X.rocket, 0.7); P = clamp(q[0] * 0.78, -38, -5); Y = clamp(q[1] * 0.6, -16, 16); } else if (X.boom) { const q = at(X.boom, 3.2); P = clamp(q[0] * 0.8, -14, 0); Y = clamp(q[1] * 0.5, -14, 14); }
      const dn = sm((tu - (T.air - 0.72)) / 0.36); P = mix(P, -47, dn); Y *= 1 - dn; P = mix(P, -26, sm((tu - (T.air - 0.2)) / 0.2));
    } else if (on) P = mix(-22, C.pitch, sm((tu - T.air) / 0.45));
    const F = on ? (tu < 0 ? 4 * rev : air ? 5 + 5 * Math.exp(-tu * 3.5) : 0) + (X.tb >= 0 ? 5 * Math.exp(-X.tb * 4) : 0) : 0;
    for (let h = Math.min(dt, 0.1); h > 1e-6; h -= 1 / 120) { const d = Math.min(h, 1 / 120), W1 = 12; S.pv += (W1 * W1 * (P - S.p) - 2 * W1 * S.pv) * d; S.p += S.pv * d; S.yv += (100 * (Y - S.y) - 20 * S.yv) * d; S.y += S.yv * d; S.rv += (49 * (ln * C.roll - S.r) - 14 * S.rv) * d; S.r += S.rv * d; S.dv += (-196 * S.d - 13 * S.dv) * d; S.d += S.dv * d; S.f += (F - S.f) * (1 - Math.exp(-d * 11)); }
    const jt = 0.0007 + 0.0042 * rev * rev + (air ? 0.0016 : 0) + (X.tb >= 0 ? 0.030 * Math.exp(-X.tb * 6) * clamp(1.3 - X.far / 70, 0.15, 1) : 0) + (on && tu >= T.air ? 0.010 * Math.exp(-(tu - T.air) * 9) : 0), n = (f, o) => Math.sin(t * f + o) + 0.5 * Math.sin(t * f * 1.73 + o * 2.1);
    _e.set((S.p + (g.rotation.x / D2R) * 0.6) * D2R + jt * n(71, 0), yaw + S.y * D2R + jt * 0.7 * n(59, 2), S.r + (w.viewRoll || 0) + jt * 0.8 * n(47, 4) + (air ? (0.014 * Math.sin(tu * 2.6) + 0.030 * Math.sin(tu * FLAIL.w * 0.5) * sm((tu - 0.2) / 0.3) * sm((T.air - 0.6 - tu) / 0.4)) : 0)); _q.setFromEuler(_e); _p.y += jt * 0.5 * n(83, 1);
    // 뒤에서 보던 화면과 섞음: 어깨 위로 넘어 들어감
    w.car.updateMatrixWorld(true); const cp = w.cam.getWorldPosition(_c), cq = w.cam.getWorldQuaternion(_cq), D = cp.distanceTo(_p); cp.lerp(_p, e); cp.y += 0.42 * Math.sin(Math.PI * e) * (1 - 0.4 * e); cq.slerp(_q, sm(S.k * 1.05)); this.near = cp.distanceTo(_p);
    w.cam.quaternion.copy(w.car.getWorldQuaternion(_r).invert().multiply(cq)); w.cam.position.copy(w.car.worldToLocal(cp)); w._camLift = 0;
    const h0 = w._hNow > 0 ? w._hNow : 90, as = cam.aspect || 1.7, vf = clamp((2 * Math.atan(Math.tan((C.wide * D2R) / 2) / as)) / D2R, C.fov, 92) + S.f, H = (2 * Math.atan(Math.tan((vf * D2R) / 2) * as)) / D2R; w._applyFov(h0 + (H - h0) * e, 100); w._hNow = -1; lens(w, this.near < 1.6 ? C.near : 0.8); { const hz = w.post.haze.uniforms; if (hz.uBlur.value > 0) hz.uBlur.value *= 1 - (X.tb >= 0 && X.tb < 1.6 ? 0.95 : 0.72) * e; }
    const see = this.near < 0.5; this.grp.visible = see; if (see) this._arms(w, X, on, tu, rev, t, dt, S);
    { const R = 9.0 * (1 - Math.exp(-Math.max(0, X.tb) * 5)), d = X.tb >= 0 ? Math.hypot(cp.x - X.boom.x, (cp.y - X.boom.y - R * 0.5) * 0.9, cp.z - X.boom.z) : 1e3, k = X.tb >= 0.05 ? sm((R * 1.05 - d) / (R * 0.55)) * Math.exp(-Math.max(0, X.tb - 0.45) * 3.2) * 0.85 : 0; S.vk = (S.vk || 0) + (k - (S.vk || 0)) * (1 - Math.exp(-dt * 16)); this.veil.visible = see && S.vk > 0.01; if (this.veil.visible) { this.VU.uK.value = S.vk; this.VU.uHot.value = Math.exp(-X.tb * 2.4) * S.vk; this.VU.uT.value += dt; this.VU.uGain.value = X.gain || 1; if (X.sun) { this.VU.uSun.value.copy(X.sun); this.VU.uAmb.value.copy(X.amb); } } }
    return e;
  }
  _arms(w, X, on, tu, rev, t, dt, S) {
    const T = EJECT, P = POSE, out = on ? sm((tu + 0.02) / 0.26) : 0, back = on ? sm((tu - (T.air - 0.52)) / 0.50) : 1, h = on ? (tu < T.air - 0.52 ? 1 - out : back) : 1, open = on ? (tu < 0.4 ? sm((tu + 0.07) / 0.1) : 1 - sm((tu - (T.air - 0.10)) / 0.13)) : 0, rch = on ? sm((tu - (T.air - 0.6)) / 0.3) : 1, sh = X.tb >= 0 ? sm(X.tb / 0.1) * Math.exp(-X.tb * 3.2) : 0;
    if (this.grp.parent !== w.cam) w.cam.add(this.grp); this.mat.userData.wind.value.set(on ? 0.35 + 0.65 * (tu >= 0 && tu < T.air ? 1 : 0) : 0, t % 60); w.car.updateMatrixWorld(true); _A.copy(w.cam.matrixWorld).invert().multiply(X.hold.matrixWorld); S.tw += ((on && tu < 0.05 ? 0.62 * sm((tu + T.rev - T.stick - 0.10) / 0.36) : on && tu > T.air ? 0.35 : 0.12) - S.tw) * (1 - Math.exp(-dt * 16));
    for (const A of this.arms) {
      const s = A.side; _B.copy(_A); if (s < 0) _B.multiply(MIRR).premultiply(MIRR);
      _t.setFromAxisAngle(GRIP0.x, s > 0 ? S.tw : 0.06); _Wg.copy(GRIP0.W).sub(_w.fromArray(BAR.c)).applyQuaternion(_t).add(_w); _Hg.copy(_t).multiply(GRIP0.H); const K = s < 0 && on && tu < 0 ? handAt(tu + T.rev, _C) : NOK; if (K.k > 0) { _C.decompose(_w, _t, _s6); _Wg.lerp(_w, K.k); _Hg.slerp(_t, K.k); } _Wg.applyMatrix4(_B); _Hg.premultiply(_r.setFromRotationMatrix(_B));
      const k = (f, o) => Math.sin(t * f + o + s * 1.3), up = on ? 1 - sm((tu - 0.1) / 0.5) : 0;
      // 휘젓기: 뛰어오르자마자 두 팔이 확 올라갔다가, 엇갈려 큰 원을 그리며 허우적거리고, 내려앉을 핸들을 찾으며 잦아듦
      const F = FLAIL, fl = on ? sm((tu - 0.16) / 0.30) * (1 - sm((tu - (T.air - 0.92)) / 0.38)) * (1 - 0.55 * sh) : 0, ph = Math.max(0, tu) * F.w * (s > 0 ? 1 : 1.09) + (s > 0 ? 0.4 : 2.7), am = fl * (0.82 + 0.18 * Math.sin(tu * 3.1 + s)), throwUp = on ? Math.sin(Math.PI * clamp(tu / 0.42, 0, 1)) : 0;
      _W.set(AIR.W[0] + 0.05 * up + 0.010 * k(5.3, 0) - 0.10 * sh + am * F.x * Math.cos(ph) + 0.05 * throwUp, AIR.W[1] + 0.07 * up + 0.014 * k(4.1, 1) + 0.13 * sh + am * F.y * Math.sin(ph) + 0.17 * throwUp, AIR.W[2] + 0.010 * k(3.7, 2) + 0.05 * sh + am * F.z * Math.cos(ph + 1.1) - 0.03 * throwUp);
      _e.set(AIR.e[0] + 0.5 * sh + 0.05 * k(6.1, 3) + am * F.a[0] * Math.sin(ph + 0.7) + 0.35 * throwUp, AIR.e[1] + 0.04 * k(4.7, 4) + am * F.a[1] * Math.cos(ph + 0.3), AIR.e[2] + 0.06 * k(5.1, 5) - am * F.a[2] * Math.cos(ph)); _H.setFromEuler(_e);
      if (h > 0) { if (_Wg.length() > 0.86) _Wg.multiplyScalar(0.86 / _Wg.length()); _W.lerp(_Wg, h); _W.y += 0.05 * Math.sin(Math.PI * h); _H.slerp(_Hg, h); }
      for (let f = 0; f < 5; f++) for (let q = 0; q < 3; q++) { const o = this.fin[f][q].copy(P.air[f][q]).slerp(P.reach[f][q], rch).slerp(P.grip[f][q], 1 - open); if (K.k > 0) o.slerp(_t.copy(P.reach[f][q]).slerp(P.hold[f][q], K.h), K.k); if (open > 0.05 && f && !q) o.multiply(_r.setFromAxisAngle(AX, 0.05 * open * Math.sin(t * (15 + f * 2.3) + f + s) - am * 0.24 * (0.5 + 0.5 * Math.sin(ph + 1.6 + f * 0.35)))); }
      A.set(_W, _H, this.fin);
    }
  }
}
function lens(w, n) { if (w.camera.near !== n) { w.camera.near = n; w.camera.updateProjectionMatrix(); } }
