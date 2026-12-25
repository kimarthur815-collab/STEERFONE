// 클래식 '로봇 팔'의 모양 (v0.245): 위팔·아래팔은 변신한 로봇의 부품 그대로(assets/classic/game-robot.glb), 손은 여기서 새로 만듦 — 로봇 손은 주먹이라 못 폄
//   손: 손바닥 + 마디 셋짜리 손가락 넷 + 두 마디 엄지, 등에는 흰 갑옷 · 속은 짙은 쇠. 뼈 하나에 한 덩어리씩 붙음 (BONES 차례)
//   재질은 그 클래식의 갑옷 재질과 같은 텍스처를 씀: 흰 곳·짙은 곳 한 점만 찍어 쓰고(UV), 밝기는 꼭짓점 색으로 → 차 색이 그대로 따라오고 한 번에 그려짐
// 좌표 (손): +x 손가락 쪽 · +y 손등 · +z 오른쪽 (m). 가운데 = 손바닥 가운데
import * as THREE from 'three';

const UV = { white: [0.0234, 0.3516], dark: [0.2734, 0.0703] }; // 로봇 아틀라스의 깨끗한 흰 곳·짙은 쇠 (바꾸면 tools에서 다시 찾아야 함)
// 색 (꼭짓점 — 텍스처 색에 곱함): 갑옷 · 손가락 쇠 · 밝은 관절 · 틈
const C = { armor: ['white', 1.0], plate: ['white', 0.86], bone: ['dark', 1.7], joint: ['dark', 5.5], deep: ['dark', 0.7], grey: ['dark', 3.2] };
export const FINGERS = [ // 뿌리 [앞, 위, 옆], 벌어진 각 rad, 마디 길이 셋, 굵기 배율
  { at: [0.27, 0.045, -0.255], yaw: 0.16, len: [0.25, 0.2, 0.2], w: 1 },
  { at: [0.3, 0.055, -0.085], yaw: 0.05, len: [0.27, 0.215, 0.21], w: 1.04 },
  { at: [0.29, 0.05, 0.085], yaw: -0.05, len: [0.26, 0.205, 0.2], w: 1 },
  { at: [0.25, 0.04, 0.25], yaw: -0.17, len: [0.22, 0.17, 0.175], w: 0.9 },
];
export const THUMB = { at: [-0.06, -0.07, -0.3], len: [0.25, 0.24], w: 1.12 };
export const BONES = ['upper', 'fore', 'palm', ...FINGERS.flatMap((_, i) => [`f${i}a`, `f${i}b`, `f${i}c`]), 'ta', 'tb', 'drum'];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));

class Mold {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.b = []; this.i = []; }
  // 납작한 면 하나 (볼록한 다각형, 앞에서 볼 때 시계 반대로)
  face(pts, tone, bone) {
    const [a, b, c] = pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    const m = [n[0] / l, n[1] / l, n[2] / l], k = pts.map((q) => this._v(q, m, tone, bone));
    for (let i = 1; i + 1 < pts.length; i++) this.i.push(k[0], k[i], k[i + 1]);
  }
  _v(q, n, tone, bone) { const [k, g] = C[tone]; this.p.push(...q); this.n.push(...n); this.t.push(...UV[k]); const s = g * (n[1] < -0.3 ? 0.72 : 1); this.c.push(s, s, s); return this.b.push(bone) - 1; }
  // 옆모습 prof [[x, y] …] (+z에서 볼 때 시계 반대)를 z0~z1로 밀어 낸 덩어리, 양 끝 모서리는 bv만큼 깎음. M: 자리 바꾸는 함수
  slab(prof, z0, z1, bv, tone, bone, M = (q) => q, taper = 0) {
    const n = prof.length, inset = prof.map((p, i) => { const a = prof[(i + n - 1) % n], b = prof[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1, m = [-(u[1] / lu + v[1] / lv), u[0] / lu + v[0] / lv], lm = Math.hypot(...m) || 1, k = bv / Math.max(0.5, (m[0] * -(u[1] / lu) + m[1] * (u[0] / lu)) / lm); return [p[0] + (m[0] / lm) * k, p[1] + (m[1] / lm) * k]; });
    const at = (p, z) => M([p[0], p[1], z * (1 - taper * Math.max(0, p[0]))]);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.face([at(prof[i], z0 + bv), at(prof[j], z0 + bv), at(prof[j], z1 - bv), at(prof[i], z1 - bv)], tone, bone); this.face([at(prof[i], z1 - bv), at(prof[j], z1 - bv), at(inset[j], z1), at(inset[i], z1)], tone, bone); this.face([at(inset[i], z0), at(inset[j], z0), at(prof[j], z0 + bv), at(prof[i], z0 + bv)], tone, bone); }
    this.face(inset.map((p) => at(p, z1)), tone, bone); this.face(inset.map((p) => at(p, z0)).reverse(), tone, bone);
  }
  // 둥근 기둥: 축 z, 반지름 r, z0~z1 (끝 모서리 깎음, 옆면은 매끈). hub: 끝 가운데에 볼트 머리
  rod(r, z0, z1, seg, tone, bone, M = (q) => q, hub = null) {
    const bv = Math.min(r * 0.28, Math.abs(z1 - z0) * 0.2), P = (k, rr, z) => M([Math.cos((k / seg) * 2 * Math.PI) * rr, Math.sin((k / seg) * 2 * Math.PI) * rr, z]), O = M([0, 0, 0]);
    for (let k = 0; k < seg; k++) {
      const j = k + 1, a = P(k, r, z0 + bv), b = P(j, r, z0 + bv), c = P(j, r, z1 - bv), d = P(k, r, z1 - bv), nk = P(k, 1, 0).map((x, i) => x - O[i]), nj = P(j, 1, 0).map((x, i) => x - O[i]);
      const [ia, ib, ic, id] = [[a, nk], [b, nj], [c, nj], [d, nk]].map(([q, m]) => this._v(q, m, tone, bone)); this.i.push(ia, ib, ic, ia, ic, id);
      this.face([d, c, P(j, r - bv, z1), P(k, r - bv, z1)], tone, bone); this.face([P(k, r - bv, z0), P(j, r - bv, z0), b, a], tone, bone);
    }
    const cap = (z, s) => { const c = [...Array(seg).keys()].map((k) => P(k, r - bv, z)); this.face(s > 0 ? c : c.reverse(), tone, bone); }; cap(z1, 1); cap(z0, -1);
    if (hub) { this.rod(r * 0.5, z1 - 0.002, z1 + r * 0.16, 6, hub, bone, M); this.rod(r * 0.5, z0 - r * 0.16, z0 + 0.002, 6, hub, bone, M); }
  }
  // 이미 있는 그물 (로봇 부품): g의 점을 M(Matrix4)으로 옮겨 넣음
  add(g, M, bone) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index, n3 = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), o = this.b.length;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); this.n.push(v.x, v.y, v.z); this.t.push(U.getX(i), U.getY(i)); this.c.push(1, 1, 1); this.b.push(bone); }
    for (let j = 0, m = I ? I.count : P.count; j < m; j++) this.i.push(o + (I ? I.getX(j) : j));
  }
  build() {
    const g = new THREE.BufferGeometry(), n = this.b.length, si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = this.b[i]; sw[i * 4] = 255; }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.t), 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(this.i); return g;
  }
}

// 손가락 마디: 뿌리(관절) → +x. L 길이, w 굵기 배율, k 몇째 마디(0·1·2). 점은 그 마디 뼈의 좌표
function phalanx(m, bone, L, w, k) {
  const hw = 0.062 * w, t = [0.062, 0.056, 0.05][k] * w, t1 = [0.054, 0.049, 0.02][k] * w, j = [0.068, 0.058, 0.05][k] * w;
  m.rod(j, -hw * 0.92, hw * 0.92, 14, 'joint', bone, undefined, 'deep'); // 관절
  // 속뼈 (짙은 쇠): 마지막 마디는 끝이 뾰족하게 굽은 발톱
  const core = k < 2 ? [[0.02, -t * 0.82], [L - 0.05, -t1 * 0.82], [L - 0.01, -t1 * 0.4], [L - 0.01, t1 * 0.5], [L - 0.05, t1 * 0.8], [0.02, t * 0.8]] : [[0.015, -t * 0.85], [L * 0.45, -t * 0.95], [L * 0.8, -t * 1.1], [L, -t * 1.5], [L * 0.96, -t * 0.7], [L * 0.72, t * 0.25], [L * 0.3, t * 0.78], [0.015, t * 0.78]];
  m.slab(core, -hw * 0.8, hw * 0.8, 0.014 * w, 'bone', bone);
  // 안쪽 고무 받침 두 줄
  if (k < 2) for (const x of [0.36, 0.66]) m.slab([[L * x - 0.022, -t * 0.98], [L * x + 0.022, -t * 0.98], [L * x + 0.026, -t * 0.6], [L * x - 0.026, -t * 0.6]], -hw * 0.66, hw * 0.66, 0.008, 'deep', bone);
  // 등 갑옷
  const y0 = t * 0.62, y1 = t * 1.24;
  if (k < 2) m.slab([[0.045, y0], [L * 0.8, y0 * 0.92], [L * 0.8 + 0.012, y1 * 0.82], [L * 0.8 - 0.03, y1 * 1.02], [0.075, y1 * 1.04], [0.04, y1 * 0.86]], -hw * 1.02, hw * 1.02, 0.02 * w, k ? 'plate' : 'armor', bone);
  else m.slab([[0.04, y0 * 0.8], [L * 0.56, y0 * 0.5], [L * 0.54, y1 * 0.72], [0.06, y1 * 0.98]], -hw * 0.94, hw * 0.94, 0.012 * w, 'plate', bone);
}

export function handMold(m, b = B) {
  // 손바닥: 짙은 몸통 (앞이 넓고 손목 쪽이 좁음)
  const P = b.palm, wide = (q) => { const k = Math.min(1, Math.max(0, (q[0] + 0.3) / 0.36)); return [q[0], q[1], q[2] * (0.56 + 0.44 * k)]; };
  m.slab([[-0.3, -0.1], [0.12, -0.125], [0.27, -0.075], [0.3, 0.0], [0.26, 0.075], [-0.1, 0.1], [-0.3, 0.085]], -0.335, 0.335, 0.04, 'bone', P, wide);
  // 손바닥 받침 (가운데가 우묵)
  m.slab([[-0.2, -0.15], [0.08, -0.165], [0.13, -0.12], [-0.22, -0.095]], -0.25, -0.06, 0.02, 'deep', P, wide); m.slab([[-0.2, -0.15], [0.08, -0.165], [0.13, -0.12], [-0.22, -0.095]], 0.06, 0.25, 0.02, 'deep', P, wide);
  // 손등 갑옷: 가운데 두꺼운 판 + 양옆 낮은 판 + 마디 덮개
  m.slab([[-0.24, 0.085], [0.17, 0.07], [0.215, 0.105], [0.15, 0.165], [-0.1, 0.195], [-0.22, 0.16]], -0.13, 0.13, 0.035, 'armor', P, wide);
  for (const s of [-1, 1]) { const z = (a, c) => (s < 0 ? [-c, -a] : [a, c]), [z0, z1] = z(0.155, 0.345); m.slab([[-0.2, 0.06], [0.2, 0.045], [0.235, 0.085], [0.17, 0.128], [-0.12, 0.15], [-0.2, 0.12]], z0, z1, 0.03, 'armor', P, wide); const [y0, y1] = z(0.135, 0.153); m.slab([[-0.2, 0.05], [0.18, 0.04], [0.18, 0.1], [-0.18, 0.12]], y0, y1, 0.004, 'deep', P, wide); }
  for (const f of FINGERS) { const [x, y, z] = f.at; m.slab([[x - 0.075, y - 0.05], [x - 0.01, y - 0.055], [x - 0.005, y + 0.05], [x - 0.06, y + 0.07]], z - 0.075 * f.w, z + 0.075 * f.w, 0.014, 'grey', P); }
  // 손목: 목 + 테 둘 + 쇠줄 물림쇠
  const X = (q) => [-q[2], q[1], q[0]]; // (기둥 축 z → −x)
  m.rod(0.15, 0.26, 0.4, 20, 'bone', P, X); m.rod(0.175, 0.32, 0.36, 20, 'joint', P, X); m.rod(0.105, 0.38, 0.52, 16, 'grey', P, X); m.rod(0.125, 0.46, 0.495, 16, 'joint', P, X);
  FINGERS.forEach((f, i) => f.len.forEach((L, k) => phalanx(m, b[`f${i}${'abc'[k]}`], L, f.w, k)));
  THUMB.len.forEach((L, k) => phalanx(m, b[`t${'ab'[k]}`], L, THUMB.w, k ? 2 : 0));
  // 엄지 뿌리
  const T = THUMB.at; m.slab([[T[0] - 0.1, T[1] - 0.05], [T[0] + 0.08, T[1] - 0.06], [T[0] + 0.1, T[1] + 0.06], [T[0] - 0.08, T[1] + 0.08]], T[2] - 0.05, T[2] + 0.1, 0.025, 'bone', P);
}

// 팔: 로봇 오른팔의 부품을 눕혀서 (kit: js/classic/game.js loadClassicKit). 뼈 좌표 — upper: 어깨가 0, 팔꿈치 쪽 +x · fore: 팔꿈치가 0, 손목 쪽 +x, 바깥 갑옷이 위(+y)
export const ARMS = { k: 1.55, upper: [30], fore: [17, 33, 41, 51, 58, 64] }; // k: 로봇 팔을 몇 배로 (로봇 키 4.6m의 팔 → 차 지붕에 어울리는 크기)
export function armMold(m, kit) {
  const R = kit.run, at = (n) => new THREE.Vector3().setFromMatrixPosition(R.scene.getObjectByName('mixamorig' + n).matrixWorld).applyMatrix4(R.A), S = at('RightArm'), E = at('RightForeArm'), W = at('RightHand'), k = ARMS.k;
  const frame = (a, b) => { const d = b.clone().sub(a).normalize(), up = new THREE.Vector3(0, 0, 1).addScaledVector(d, -d.z).normalize(); return new THREE.Matrix4().makeBasis(d, up, new THREE.Vector3().crossVectors(d, up)).setPosition(a).invert().premultiply(new THREE.Matrix4().makeScale(k, k, k)); };
  const FU = frame(S, E), FF = frame(E, W);
  for (const [ids, F, b] of [[ARMS.upper, FU, B.upper], [ARMS.fore, FF, B.fore]]) for (const n of ids) { const p = kit.robot.parts.find((q) => q.n === n), q = p.pivot.position; m.add(p.mesh.geometry, new THREE.Matrix4().makeTranslation(q.x, q.y, q.z).multiply(p.mesh.matrix).premultiply(F), b); }
  const lu = S.distanceTo(E) * k, lf = E.distanceTo(W) * k;
  // 손목 소켓: 로봇 부품의 뚫린 손목 안에 쇠줄이 감긴 통 + 테 · 팔꿈치 축
  const X = (q) => [q[2], q[1], -q[0]]; m.rod(0.2, lf - 0.42, lf - 0.06, 20, 'deep', B.fore, X); m.rod(0.225, lf - 0.13, lf - 0.05, 20, 'joint', B.fore, X);
  // 팔꿈치 = 쇠줄을 감는 통 (줄이 풀리고 감기는 만큼 돎): 테 둘 · 감긴 줄 · 바깥쪽 볼트
  m.rod(0.12, -0.36, 0.36, 12, 'bone', B.fore); const D = B.drum; for (const z of [-0.27, 0.235]) m.rod(0.235, z, z + 0.035, 22, 'grey', D); for (let i = 0; i < 9; i++) m.rod(0.172 + (i % 2) * 0.012, -0.232 + i * 0.052, -0.232 + i * 0.052 + 0.05, 14, 'joint', D);
  for (const z of [-0.292, 0.27]) for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * Math.PI; m.rod(0.026, z, z + 0.022, 6, i ? 'deep' : 'armor', D, (q) => [q[0] + Math.cos(a) * 0.17, q[1] + Math.sin(a) * 0.17, q[2]]); }
  // 위팔 양옆 유압 막대
  for (const z of [-0.23, 0.23]) { m.rod(0.045, 0.12, lu - 0.16, 10, 'bone', B.upper, (q) => [q[2], q[1] - 0.05, z - q[0]]); m.rod(0.028, lu - 0.2, lu + 0.02, 10, 'joint', B.upper, (q) => [q[2], q[1] - 0.05, z - q[0]]); }
  return { lu, lf };
}

// 손 자세 → 뼈마다 손바닥 기준 자리·돌림. g: 오므린 정도 0 (활짝) ~ 1 (움켜쥠) ~ 1.6 (주먹), out: { pos[], quat[] } (BONES 차례, palm 뒤부터)
const CURL = [[-0.3, -0.12, -0.05], [0.62, 0.86, 0.62], [1.25, 1.45, 0.95]], TCURL = [[-0.35, -0.1], [0.55, 0.75], [0.95, 1.2]]; // 활짝 · 움켜쥠 · 주먹
const mix3 = (A, k, i) => (k <= 1 ? A[0][i] + (A[1][i] - A[0][i]) * k : A[1][i] + (A[2][i] - A[1][i]) * Math.min(1, (k - 1) / 0.6));
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0), X1 = new THREE.Vector3(1, 0, 0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3();
const TBASE = new THREE.Quaternion().setFromAxisAngle(Y, 0.62).multiply(new THREE.Quaternion().setFromAxisAngle(Z, -0.62)).multiply(new THREE.Quaternion().setFromAxisAngle(X1, -1.9)); // (엄지가 뻗는 쪽: 앞·왼쪽 밑, 굽는 쪽: 손가락과 마주)
export function handPose(g, out, base = B.palm) {
  FINGERS.forEach((f, i) => {
    const k = g + (g > 0 && g < 1 ? (i - 1.5) * 0.05 * g * (1 - g) * 4 : 0); _q.setFromAxisAngle(Y, f.yaw * Math.max(0, 1 - 0.75 * Math.max(0, k))); _v.set(...f.at);
    for (let j = 0; j < 3; j++) { const n = base + 1 + i * 3 + j; _q.multiply(_q2.setFromAxisAngle(Z, -mix3(CURL, k, j))); out.pos[n].copy(_v); out.quat[n].copy(_q); _v.add(X1.clone().multiplyScalar(f.len[j]).applyQuaternion(_q)); }
  });
  _q.copy(TBASE); _v.set(...THUMB.at); for (let j = 0; j < 2; j++) { const n = base + 1 + FINGERS.length * 3 + j; _q.multiply(_q2.setFromAxisAngle(Z, -mix3(TCURL, g, j))); out.pos[n].copy(_v); out.quat[n].copy(_q); _v.add(X1.clone().multiplyScalar(THUMB.len[j]).applyQuaternion(_q)); }
  return out;
}
export { Mold, B as BI };
// 팔 하나의 그물과 치수 (모든 클래식이 같이 씀 — 한 번만): js/classic/game.js buildKit
export function buildArm(kit) { const m = new Mold(); handMold(m); const L = armMold(m, kit); return { geo: m.build(), lu: L.lu, lf: L.lf }; }
