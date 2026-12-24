// 사람 (v0.095 사용자 "사람도 타게 하고 싶은데 … 스포츠카 안에 사람도 좀 다듬고"): 사용자가 트리포로 만든 레이서 — 말을 탄 기수 + 스포츠카 운전자
// 모양: tools/horse/ 로 다듬음 (뼈 17개로 정리, 1.8m, 빨간 부분은 자리 색으로 물들게 회색으로 바꾸고 알파에 적음, 가슴 글자 지움) → assets/rider
// 뼈는 모두 한 겹 (부모 없이 자리 + 돌림을 바로 넣음): 손·발이 닿을 곳을 정하면 팔꿈치·무릎이 따라옴
import * as THREE from 'three';
import { loadGLB } from '../classic/tripo.js';
import { once } from '../assets.js';
import { COCKPIT as CK, WHEEL } from '../carmodel/layout.js';
import { Verlet } from './verlet.js';
import { VERSION } from '../version.js';

const URLS = ['assets/rider/rider.glb', 'assets/rider/rider-far.glb'];
const V = THREE.Vector3, Q = THREE.Quaternion, v3 = (x, y, z) => new V(x, y, z);
const _a = v3(), _b = v3(), _c = v3(), _d = v3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new Q(), _q2 = new Q();
const AX = v3(1, 0, 0), UP = v3(0, 1, 0);
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SPHERE = new THREE.Sphere(v3(0, 1.2, 0), 6);

// 털 대신 천: 헬멧(머리 뼈)만 반짝, 옷은 은은하게. 자리 색 = 알파가 있는 곳
// (마라토너 필살기 '잔상') 등뼈와 팔다리 뒤쪽에 켜지는 빛의 선: 쉰 자세 좌표(vBP)에서 뼈를 따라 그은 선까지의 거리로 그림. uNe: 세기 · 시각 · 밝기 · 켜져 올라간 만큼 0~1
const NEON_PARS = /* glsl */ `
varying vec3 vBP, vBN; uniform vec4 uNe; uniform vec4 uSeg[ 9 ];
vec3 neonHue( float a ) { a = clamp( a, 0.0, 1.0 ); vec3 c = mix( vec3( 0.00, 0.82, 1.00 ), vec3( 0.02, 0.36, 1.20 ), smoothstep( 0.0, 0.32, a ) ); c = mix( c, vec3( 0.46, 0.12, 1.25 ), smoothstep( 0.28, 0.56, a ) ); return mix( c, vec3( 1.15, 0.05, 0.66 ), smoothstep( 0.52, 0.85, a ) ); }
vec3 neonLines( vec3 N, vec3 Vw ) {
  float back = smoothstep( 0.02, 0.45, vBN.z ), sum = 0.0, glow = 0.0;
  for ( int i = 0; i < 9; i ++ ) {
    vec2 a = uSeg[ i ].xy, b = uSeg[ i ].zw - a, p = vBP.xy - a; float h = clamp( dot( p, b ) / dot( b, b ), 0.0, 1.0 ), d = length( p - b * h ), w = i == 0 ? 0.013 : 0.0042, s0 = i == 0 ? 0.0 : i < 5 ? ( i % 2 == 1 ? 0.35 : 0.6 ) : ( i % 2 == 1 ? 0.15 : 0.5 ), at = s0 + 0.32 * h;
    float on = smoothstep( at - 0.03, at + 0.03, uNe.w * 1.05 ), seg = i == 0 ? smoothstep( 0.18, 0.30, abs( fract( vBP.y * 26.0 ) - 0.5 ) * -1.0 + 0.5 ) : 1.0, run = 0.75 + 0.55 * smoothstep( 0.86, 1.0, sin( h * 5.0 - uNe.y * 16.0 + float( i ) ) );
    sum += on * seg * run * ( 1.0 - smoothstep( w * 0.7, w * 1.25, d ) ); glow += on * exp( - d / ( i == 0 ? 0.022 : 0.014 ) );
  }
  float r = pow( 1.0 - clamp( abs( dot( N, Vw ) ), 0.0, 1.0 ), 2.6 ); vec3 c = neonHue( 0.62 * ( 1.0 - vBP.y / 1.55 ) );
  return ( ( mix( c, vec3( 1.0 ), 0.55 ) * sum * 1.5 + c * glow * 0.34 ) * back + neonHue( 0.15 + 0.7 * ( 1.0 - vBP.y / 1.8 ) ) * r * 0.55 * uNe.w ) * uNe.x * uNe.z;
}`;
function riderMaterial(src, matte = false) { // matte (마라토너): 검은 반바지가 햇빛에 허옇게 번들거리지 않게
  const m = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  m.userData.tint = { value: new THREE.Color(0.8, 0.02, 0.02) }; m.userData.fp = { value: 0 }; // (fp: 오토바이 필살기의 1인칭 — 내 눈에는 다리만 보임)
  if (matte) { m.userData.neon = { value: new THREE.Vector4(0, 0, 1, 0) }; m.userData.bp = { value: new THREE.Matrix4() }; m.userData.seg = { value: Array.from({ length: 9 }, () => new THREE.Vector4(0, 0, 1, 1)) }; }
  m.onBeforeCompile = (s) => {
    s.uniforms.uTint = m.userData.tint; s.uniforms.uFp = m.userData.fp;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHelm, vLeg;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vHelm = abs( skinIndex.x - 4.0 ) < 0.5 ? skinWeight.x : 0.0; { vec4 lg = step( vec4( 7.5 ), skinIndex ) * ( 1.0 - step( vec4( 10.5 ), skinIndex ) ) + step( vec4( 13.5 ), skinIndex ) + step( skinIndex, vec4( 0.5 ) ); vLeg = dot( lg, skinWeight ); }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHelm, vLeg; uniform vec3 uTint; uniform float uFp;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if ( uFp > 0.5 && vLeg < 0.55 ) discard;')
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n vec4 rt = texture2D( map, vMapUv ); rt.a = clamp( ( rt.a - 0.19 ) / 0.8, 0.0, 1.0 );\n diffuseColor.rgb *= mix( rt.rgb, rt.r * uTint * 1.25, rt.a );\n#endif')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.74, 0.2, smoothstep( 0.6, 0.95, vHelm ) );');
    if (matte) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n { float dk = ( 1.0 - smoothstep( 0.01, 0.09, dot( diffuseColor.rgb, vec3( 0.333 ) ) ) ) * ( 1.0 - smoothstep( 0.4, 0.8, vHelm ) ); material.specularColorBlended *= 1.0 - 0.97 * dk; material.diffuseColor *= 1.0 - 0.7 * dk; }');
    if (matte) {
      s.uniforms.uNe = m.userData.neon; s.uniforms.uBP = m.userData.bp; s.uniforms.uSeg = m.userData.seg;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBP, vBN; uniform mat4 uBP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vBP = ( uBP * vec4( position, 1.0 ) ).xyz; vBN = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NEON_PARS).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if ( uNe.x > 0.001 ) totalEmissiveRadiance += diffuseColor.rgb * uNe.x * uNe.z * 0.26 + neonLines( normalize( normal ), normalize( vViewPosition ) );').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n if ( uNe.x > 0.001 ) gl_FragColor.a = 1.0 + uNe.x;');
    }
  };
  m.customProgramCacheKey = () => (matte ? 'rider3m' : 'rider2');
  return m;
}

export const loadRiderKit = once(() => loadPeople(URLS));
// 사람 모양 불러오기 (기수·마라토너가 같이 씀 — 뼈 17개가 같은 차례)
export function loadPeople(urls) {
  return Promise.all(urls.map((u) => loadGLB(`${u}?v=${VERSION}`))).then((gs) => {
    const ms = gs.map((g) => { let m = null; g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isSkinnedMesh) m = o; }); return m; });
    const B = ms[0].skeleton.bones;
    return { geo: ms.map((m) => m.geometry), inv: ms.map((m) => m.skeleton.boneInverses), bind: ms.map((m) => m.bindMatrix.clone()), src: ms[0].material, names: B.map((b) => b.name), rest: Object.fromEntries(B.map((b) => [b.name, b.getWorldPosition(v3())])) };
  });
}

// 방향 d(뼈 방향)·p(굽는 쪽)로 선 자세 → 돌림
function frame(d, p, out) {
  const z = _c.copy(d).normalize(), x = _d.copy(p).cross(z); if (x.lengthSq() < 1e-8) x.set(1, 0, 0); x.normalize();
  const y = v3().crossVectors(z, x);
  return out.setFromRotationMatrix(_m2.makeBasis(x, y, z));
}

export class Rider extends THREE.Group {
  constructor(kit) {
    super();
    this.kit = kit;
    const R = kit.rest, bones = kit.names.map((n) => { const b = new THREE.Bone(); b.name = n; b.position.copy(R[n]); this.add(b); return b; });
    this.b = Object.fromEntries(bones.map((b) => [b.name, b])); this.bones = bones;
    this.mat = riderMaterial(kit.src, !!kit.matte);
    this.mesh = kit.geo.map((g, i) => { const m = new THREE.SkinnedMesh(g, this.mat); m.bind(new THREE.Skeleton(bones, kit.inv[i]), kit.bind[i]); m.castShadow = m.receiveShadow = true; m.boundingSphere = SPHERE.clone(); this.add(m); return m; });
    this.mesh[1].visible = false;
    if (kit.matte) { // ('잔상'의 빛나는 선: 쉰 자세 좌표로 바꾸는 행렬 — 가까운·먼 모양이 다름 — 과 뼈를 따라 그은 선)
      this.bp = kit.geo.map((_, i) => new THREE.Matrix4().makeTranslation(...R[kit.names[0]].toArray()).multiply(kit.inv[i][0]).multiply(kit.bind[i])); this.mat.userData.bp.value.copy(this.bp[0]);
      const S = this.mat.userData.seg.value, P = (i, a, b) => S[i].set(a[0], a[1], b[0], b[1]), J = (n) => [R[n].x, R[n].y]; P(0, [R.chest.x, 0.98], [R.chest.x, 1.47]); ['l', 'r'].forEach((s, k) => { P(1 + 2 * k, J('arm' + s), J('fore' + s)); P(2 + 2 * k, J('fore' + s), J('hand' + s)); P(5 + 2 * k, J('leg' + s), J('shin' + s)); P(6 + 2 * k, J('shin' + s), J('foot' + s)); });
    }
    // 뼈 길이·쉰 방향
    const len = (a, c) => R[a].distanceTo(R[c]);
    this.L = { arm: len('arml', 'forel'), fore: len('forel', 'handl'), leg: len('legl', 'shinl'), shin: len('shinl', 'footl') };
    this.rq = {}; // 뼈마다 쉰 자세의 틀 (뒤집은 돌림)
    const set = (n, c, p) => { this.rq[n] = frame(_a.copy(R[c]).sub(R[n]), p, new Q()).invert(); };
    for (const s of ['l', 'r']) { set('arm' + s, 'fore' + s, v3(0, 0, 1)); set('fore' + s, 'hand' + s, v3(0, 0, 1)); set('leg' + s, 'shin' + s, v3(0, 0, -1)); set('shin' + s, 'foot' + s, v3(0, 0, -1)); }
    this.lean = 0.1; this.rise = 0; this.rag = null; this.off = 0;
    this._sp = kit.names.map(() => v3()); this._sq = kit.names.map(() => new Q());
  }
  seat(k) { this.scale.setScalar(k); this.k = k; this.inCar(0); }
  setColor(lv) { if (lv) this.mat.userData.tint.value.set(lv.base || '#c00'); }
  far(on) { this.mesh[0].visible = !on; this.mesh[1].visible = on; if (this.bp && this._fr !== on) { this._fr = on; this.mat.userData.bp.value.copy(this.bp[on ? 1 : 0]); } }

  // 몸통: 엉덩이 자리 P, 기운 각들 (옆 축, − = 앞으로), 바탕 돌림 B
  torso(P, B, aH, aS, aC, aN, aHd, yaw = 0) {
    const R = this.kit.rest, b = this.b, chain = [['hips', aH], ['spine', aS], ['chest', aC], ['neck', aN], ['head', aHd]];
    let prev = null;
    for (const [n, a] of chain) {
      const o = b[n];
      o.quaternion.copy(B).multiply(_q.setFromAxisAngle(AX, a));
      if (n === 'head' && yaw) o.quaternion.premultiply(_q.setFromAxisAngle(UP, yaw));
      if (!prev) o.position.copy(P); else o.position.copy(R[n]).sub(R[prev]).applyQuaternion(b[prev].quaternion).add(b[prev].position);
      prev = n;
    }
    for (const s of ['l', 'r']) {
      b['arm' + s].position.copy(R['arm' + s]).sub(R.chest).applyQuaternion(b.chest.quaternion).add(b.chest.position);
      b['leg' + s].position.copy(R['leg' + s]).sub(R.hips).applyQuaternion(b.hips.quaternion).add(b.hips.position);
    }
  }
  // 두 마디: 위 뼈 u → 아래 뼈 w → 끝 e가 T에 닿게, 무릎·팔꿈치는 pole 쪽
  limb(u, w, e, T, pole, L1, L2) {
    const b = this.b, A = b[u].position, d = _a.copy(T).sub(A); let D = d.length(); D = Math.min(Math.max(D, 0.12), (L1 + L2) * 0.998); d.normalize();
    const x = (L1 * L1 - L2 * L2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, L1 * L1 - x * x)), p = _b.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
    const K = b[w].position; K.copy(A).addScaledVector(d, x).addScaledVector(p, h);
    b[e].position.copy(A).addScaledVector(d, D);
    const pp = p.clone();
    b[u].quaternion.copy(frame(v3().copy(K).sub(A), pp, _q)).multiply(this.rq[u]);
    b[w].quaternion.copy(frame(v3().copy(b[e].position).sub(K), pp, _q)).multiply(this.rq[w]);
  }

  // ---------- 말 위 ----------
  onHorse(h, M, s, dt, vel) {
    const fallen = h.down, up = h.up;
    if (fallen) { // 힘없이 떨어짐
      if (!this.down) { this.down = true; if (!this.rag) this.rag = new RiderRag(this); this.rag.start(this, h, vel); }
      if (dt > 0) this.rag.step(h, dt);
      this.rag.pose(this, h);
      this.bones.forEach((b, i) => { this._sp[i].copy(b.position); this._sq[i].copy(b.quaternion); });
      return;
    }
    this.down = false;
    h.updateMatrixWorld(true);
    const inv = _m.copy(h.matrixWorld).invert(), at = (n, x, y, z, out) => out.set(x, y, z).sub(_b.fromArray(h.kit.rest[n])).applyMatrix4(h.bone[n].matrixWorld).applyMatrix4(inv);
    const P = M.out, air = M.air, K = (r) => 1 - Math.exp(-dt * r), fast = ease(4, 16, M.vs), trot = ease(1.5, 4, M.vs);
    this.lean += ((0.07 + 0.1 * trot + 0.78 * fast) * (1 - 0.75 * Math.abs(s.drift || 0)) + 0.12 * air - this.lean) * K(5); this.rise += (Math.max(fast * 0.1, air * 0.14) - this.rise) * K(7);
    const rr = s.rear || 0, ch = s.cheer || 0; // (v0.115 시상대) 말이 앞발을 들면 몸을 앞으로 숙여 버티고, 오른손을 번쩍
    const th = -this.lean - 0.2 * rr, body = P.pitch * (1 - 0.55 * rr), post = trot * (1 - fast) * 0.035 * Math.max(0, Math.sin(M.ph * Math.PI * 4));
    const dr = (s.drift || 0) * (1 - air), dk = Math.abs(dr); // (v0.145 드리프트: 안쪽으로 몸을 빼고 바깥 팔을 번쩍 — 로데오)
    const B = _q2.setFromAxisAngle(v3(0, 0, 1), P.roll * 0.9 + dr * 0.22).clone();
    const hip = at('spine2', 0, 1.72 + this.rise + post, -0.18 + 0.3 * this.lean, v3());
    this.torso(hip, B, th * 0.75 + body * 0.5, th * 0.95 + body * 0.35, th * 1.1 + body * 0.25, th * 0.7, th * 0.12 - 0.05 + body * 0.1, M.turn * 0.35);
    const T = v3(), pole = v3();
    for (const sd of [-1, 1]) {
      const q = sd < 0 ? 'l' : 'r', k = Math.min(1, this.lean / 0.7);
      at('spine2', sd * 0.36, 1.06 + 0.13 * k, -0.38 + 0.2 * k, T); this.limb('leg' + q, 'shin' + q, 'foot' + q, T, pole.set(sd * 0.75, 0.25, -1), this.L.leg, this.L.shin);
      this.b['foot' + q].quaternion.copy(B).multiply(_q.setFromAxisAngle(AX, body + 0.12)).multiply(new Q().setFromAxisAngle(UP, sd * 0.12));
      at('neck1', sd * 0.12, mix(1.79, 1.82, k), mix(-0.66, -0.98, k), T); this.limb('arm' + q, 'fore' + q, 'hand' + q, T, pole.set(sd * 0.7, -0.5, 0.9), this.L.arm, this.L.fore);
      if (ch && sd > 0) { // 손 흔들기
        const C = this.b.chest.position, wv = 0.1 * Math.sin((s.paw || 0) * 8);
        T.lerp(v3(C.x + 0.34 + wv, C.y + 0.78, C.z - 0.1), ch); this.limb('arm' + q, 'fore' + q, 'hand' + q, T, pole.set(0.9, -0.3, 0.35), this.L.arm, this.L.fore);
      }
      if (dk > 0.02 && sd * dr > 0) {
        const C = this.b.chest.position; T.lerp(v3(C.x + sd * 0.42, C.y + 0.62, C.z + 0.12), dk); this.limb('arm' + q, 'fore' + q, 'hand' + q, T, pole.set(sd * 0.9, -0.3, 0.5), this.L.arm, this.L.fore);
      }
      this.b['hand' + q].quaternion.copy(this.b['fore' + q].quaternion);
    }
    if (up < 1) { // 일어나는 말에 다시 올라탐
      const k = ease(0.3, 1, up), a = Math.sin(Math.PI * k) * 0.8;
      this.bones.forEach((b, i) => { b.position.lerp(this._sp[i], 1 - k); b.position.y += a; b.quaternion.slerp(this._sq[i], 1 - k); });
    }
  }

  // ---------- 스포츠카 운전석 (차 좌표, 핸들 각 steer rad + = 왼쪽) ----------
  inCar(steer) {
    const S = CAR_SEAT, w = steer * CK.steerRatio;
    if (this._w !== undefined && Math.abs(w - this._w) < 0.004) return;
    this._w = w;
    const back = Math.atan2(CK.seatUp[2], CK.seatUp[1]), B = new Q(), T = v3(), pole = v3(), k = this.k || 1;
    this.torso(v3(CK.x, S.hip[0], S.hip[1]).divideScalar(k), B, back * 1.05, back * 0.95, back * 0.75, 0.08, -0.03, Math.max(-0.35, Math.min(0.35, w * 0.12)));
    const Wb = v3(...CK.wheelBack).normalize(), turn = _q2.setFromAxisAngle(Wb, w).clone();
    for (const sd of [-1, 1]) {
      const q = sd < 0 ? 'l' : 'r';
      T.set(sd * WHEEL.grip, 0, 0).applyQuaternion(turn).add(v3(...CK.wheel)).addScaledVector(Wb, S.grip).divideScalar(k);
      this.limb('arm' + q, 'fore' + q, 'hand' + q, T, pole.set(sd * 0.6, -1, 0.3), this.L.arm, this.L.fore);
      this.b['hand' + q].quaternion.copy(this.b['fore' + q].quaternion);
      this.limb('leg' + q, 'shin' + q, 'foot' + q, T.set(CK.x + sd * 0.09, 0.26, -0.42).divideScalar(k), pole.set(sd * 0.25, 1, -0.2), this.L.leg, this.L.shin);
      this.b['foot' + q].quaternion.setFromAxisAngle(AX, 0.55);
    }
  }
}
const mix = (a, b, k) => a + (b - a) * k;
export const CAR_SEAT = { scale: 0.9, hip: [0.3, 0.42], grip: 0.05 }; // 사람 크기 (지붕 밑에 맞게) · 엉덩이 높이·앞뒤 (차 좌표 m) · 손이 핸들에서 떨어진 거리

// ---------- 떨어진 사람 ----------
export class RiderRag extends Verlet {
  constructor(r) {
    super();
    this.pull = 1.2; this.drag = 1.6; this.far = 9;
    const R = r.kit.rest, N = (this.names = []), P = (this.rest = []); this.rad = [];
    const add = (n, p, rad) => { N.push(n); P.push(p.clone()); this.rad.push(rad); };
    for (const n of ['legl', 'legr', 'arml', 'armr']) add(n, R[n], n[0] === 'l' ? 0.11 : 0.09);
    add('front', v3(0, 1.25, -0.12), 0.04); this.core = 5;
    add('headc', v3(0, 1.68, -0.02), 0.15);
    for (const s of ['l', 'r']) { add('fore' + s, R['fore' + s], 0.05); add('hand' + s, R['hand' + s], 0.05); add('shin' + s, R['shin' + s], 0.07); add('foot' + s, R['foot' + s], 0.08); }
    const I = (this.I = Object.fromEntries(N.map((n, i) => [n, i])));
    this.x = P.map((p) => p.clone()); this.o = P.map((p) => p.clone()); this.con = [];
    const c = (a, b, kind = 0, f = 1, k = 1) => this.con.push([I[a], I[b], P[I[a]].distanceTo(P[I[b]]) * f, kind, k]);
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) this.con.push([i, j, P[i].distanceTo(P[j]), 0, 1]);
    for (const n of ['arml', 'armr', 'front']) { c(n, 'headc', 1, 0.9); c(n, 'headc', 2, 1.08); }
    for (const s of ['l', 'r']) {
      c('arm' + s, 'fore' + s); c('fore' + s, 'hand' + s); c('leg' + s, 'shin' + s); c('shin' + s, 'foot' + s);
      c('arm' + s, 'hand' + s, 1, 0.45); c('leg' + s, 'foot' + s, 1, 0.5); c('shin' + s, 'front', 1, 0.45); c('fore' + s, 'leg' + s, 1, 0.5);
    }
    c('shinl', 'shinr', 1, 0.7); c('footl', 'footr', 1, 0.5);
  }
  start(r, h, vel) {
    h.updateMatrixWorld(true);
    const v0 = h._hist.reduce((a, b) => (b.lengthSq() > a.lengthSq() ? b : a), vel), side = h.rag ? h.rag.side : 1, right = v3(1, 0, 0).applyQuaternion(h.getWorldQuaternion(_q));
    this.names.forEach((n, i) => {
      const src = n === 'front' ? 'chest' : n === 'headc' ? 'head' : n, b = r.b[src];
      this.x[i].copy(this.rest[i]).sub(r.kit.rest[src]).applyQuaternion(b.quaternion).add(b.position).applyMatrix4(h.matrixWorld);
      const hi = this.rest[i].y / 1.7, v = v3().copy(vel).lerp(v0, 0.55 + 0.3 * hi).addScaledVector(right, -side * (2.4 + 0.8 * hi)); v.y += 2.4 + (Math.random() - 0.5) * 0.8;
      this.o[i].copy(this.x[i]).addScaledVector(v, -1 / 120);
    });
    this.acc = 0; this.t = 0; (this.cp || (this.cp = v3())).copy(h.position); (this.cv || (this.cv = v3())).copy(vel);
  }
  pose(r, h) {
    const I = this.I, R = this.rest, inv = _m.copy(h.matrixWorld).invert(), p = this._l || (this._l = this.x.map(() => v3())), b = r.b, K = r.kit.rest;
    this.x.forEach((x, i) => p[i].copy(x).applyMatrix4(inv));
    const at = (n) => p[I[n]], y = v3().copy(at('arml')).add(at('armr')).sub(at('legl')).sub(at('legr')).normalize(), x = v3().copy(at('armr')).sub(at('arml')).add(at('legr')).sub(at('legl'));
    x.addScaledVector(y, -x.dot(y)).normalize();
    const B = new Q().setFromRotationMatrix(_m2.makeBasis(x, y, v3().crossVectors(x, y)));
    const y0 = v3().copy(R[I.arml]).add(R[I.armr]).sub(R[I.legl]).sub(R[I.legr]).normalize(); B.multiply(_q.setFromUnitVectors(y0, UP));
    const mid = v3().copy(R[I.legl]).add(R[I.legr]).multiplyScalar(0.5), hip = v3().copy(at('legl')).add(at('legr')).multiplyScalar(0.5).add(_a.copy(K.hips).sub(mid).applyQuaternion(B));
    r.torso(hip, B, 0, 0, 0, 0, 0);
    const aim = (n, a, c, from, to) => { const q = new Q().setFromUnitVectors(v3().copy(c).sub(a).normalize().applyQuaternion(B), v3().copy(to).sub(from).normalize()).multiply(B); b[n].quaternion.copy(q); return q; };
    const nk = b.neck.position, hq = aim('head', K.neck, R[I.headc], nk, at('headc')); b.neck.quaternion.slerp(hq, 0.6); b.head.position.copy(K.head).sub(K.neck).applyQuaternion(b.neck.quaternion).add(nk);
    for (const s of ['l', 'r']) for (const [u, w, e] of [['arm', 'fore', 'hand'], ['leg', 'shin', 'foot']]) {
      const U = u + s, W = w + s, E = e + s;
      aim(U, K[U], K[W], at(U), at(W)); b[W].position.copy(K[W]).sub(K[U]).applyQuaternion(b[U].quaternion).add(b[U].position);
      aim(W, K[W], K[E], at(W), at(E)); b[E].position.copy(K[E]).sub(K[W]).applyQuaternion(b[W].quaternion).add(b[W].position); b[E].quaternion.copy(b[W].quaternion);
    }
  }
}
