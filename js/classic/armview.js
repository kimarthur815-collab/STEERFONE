// 클래식 '로봇 팔' 그림 (v0.245): 지붕이 뒤로 밀려 열리며 주먹부터 튀어나옴 → 앞으로 눕고 손을 펴며 쏨 (쇠줄이 풀리며 출렁) → 앞차 꽁무니(없으면 길바닥)를 움켜쥠 → 줄이 팽팽해져 떨림 → 놓고 감아 들인 뒤 접혀 들어감
//   자리는 모두 단계(js/classic/arm.js armPhase 0~3)와 그 순간 두 차의 자리로 정함 → 리플레이·멈춤에서도 같은 모습. 모양은 armshape.js, 입자는 js/env/wreck.js 것을 같이 씀
import * as THREE from 'three';
import { ARM } from './arm.js';
import { BONES, BI, handPose } from './armshape.js';
import { classicMaterial } from './classic.js';
import { along } from '../ult/classic.js';

const V = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, TAU = Math.PI * 2, rand = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
const back = (x) => { const k = clamp(x, 0, 1) - 1; return 1 + 2.2 * k * k * k + 1.2 * k * k; }; // (끝에서 살짝 넘쳤다 돌아옴)
const POSE = { // 클래식 좌표 (앞 +x · 위 +y · 오른쪽 +z, 차 가운데 바닥이 0)
  elbow: [-0.84, 1.98], low: [-0.5, -0.35], mid: [-0.62, 1.35], lean: 0.2, // 다 섰을 때 팔꿈치 · 차 속 · 지붕 위로 막 나왔을 때 · 위팔이 뒤로 기운 각
  wrist: 0.23, kick: 0.24, // 팔 끝에서 손바닥 가운데까지 m · 쏠 때 팔이 물러나는 m
  fire: 0.46, // 0~1 단계에서 쏘는 때
};
// 움켜쥐는 자리: 차 가운데에서 손바닥 가운데까지 [앞으로, 높이] m, 손 크기, 치켜든 각 rad (손끝이 위로), 오므린 정도
const HOLD = { sport: [-2.36, 1.0, 1, 0.42, 1.0], classic: [-2.4, 0.95, 1, 0.42, 1.0], bit: [-2.4, 0.95, 1, 0.42, 1.0], horse: [-1.35, 1.3, 0.82, 0.3, 1.05], sled: [-1.8, 0.85, 0.9, 0.35, 1.0], runner: [-0.42, 1.05, 0.62, 0.3, 0.95], bike: [-1.1, 0.95, 0.75, 0.3, 1.0], rc: [-0.66, 0.36, 0.7, 0.25, 0.95] };
const LINK = { gap: 0.2, max: 300, r: 0.072 }; // 쇠줄 마디 사이 m · 많아야 · 굵기
const ARMCAM = { x: 0.55, y: 1.25, z: 0.9, pitch: -0.085, yaw: 0.03 }; // 카메라가 앞차 쪽·위·뒤로 비키는 m, 고개를 숙이는·돌리는 rad
const ROAD = [0.62, 0.6, 0.57], SNOW = [0.84, 0.89, 0.97];
const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _e = new V(), _m = new M4(), _n = new M4(), _q = new Q(), _r = new Q(), _s = new Q(), ONE = new V(1, 1, 1), X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), P = {}, A = {};

// 쇠줄 마디: 속 기둥 + 튀어나온 테 (축 +x, 길이 1)
function linkGeo() {
  const n = 7, p = [], N = [], I = [], ring = (x, r, nx) => { const o = p.length / 3; for (let k = 0; k < n; k++) { const a = (k / n) * TAU; p.push(x, Math.cos(a) * r, Math.sin(a) * r); const l = Math.hypot(1, nx); N.push(nx / l, Math.cos(a) / l, Math.sin(a) / l); } return o; };
  const put = (x0, r0, x1, r1) => { const nx = (r0 - r1) / Math.max(0.05, x1 - x0) / 6, a = ring(x0, r0, nx), b = ring(x1, r1, nx); for (let k = 0; k < n; k++) { const j = (k + 1) % n; I.push(a + k, a + j, b + k, a + j, b + j, b + k); } };
  put(-0.5, 0.72, -0.22, 0.72); put(-0.22, 0.72, -0.18, 1.12); put(-0.18, 1.12, 0.18, 1.12); put(0.18, 1.12, 0.22, 0.72); put(0.22, 0.72, 0.5, 0.72);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setIndex(I); return g;
}

class Arm { // 클래식 한 대의 팔
  constructor(view, g) {
    const kit = g.kit; this.g = g; this.L = kit.arm; this.th = 0; this.fx = {}; this.rel = new V(); this.relQ = new Q(); this.w0 = new V(); this.tg = new V(); this.tq = new Q(); this.gp = new V(); this.gq = new Q(); this.at = null; this.roof = 0; this.seed = Math.random() * 9; this.out = this.lat = 0;
    this.mat = classicMaterial('armor', kit.robot.map, g.tint); this.mat.vertexColors = true;
    this.bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); this.sk = new THREE.Skeleton(this.bones, this.bones.map(() => new M4()));
    this.mesh = new THREE.SkinnedMesh(kit.arm.geo, this.mat); this.mesh.name = 'arm'; this.mesh.bind(this.sk, new M4()); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false;
    this.wire = new THREE.InstancedMesh(view.link, view.wireMat, LINK.max); this.wire.name = 'arm-wire'; this.wire.frustumCulled = false; this.wire.castShadow = true; this.wire.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.wire.count = 0; this.pose = { pos: BONES.map(() => new V()), quat: BONES.map(() => new Q()) };
    this.mesh.visible = this.wire.visible = false; view.scene.add(this.mesh, this.wire);
  }
  hide() { this.mesh.visible = this.wire.visible = false; this.th = 0; this.out = 0; this.at = null; if (this.roof) { this.roof = 0; this.g.openRoof(0); } }
}

export class ArmView {
  constructor(scene, tier = 'high') { this.scene = scene; this.q = tier === 'min' || tier === 'low' ? 0.5 : 1; this.arms = new Map(); this.t = 0; this.warm = 0; this.link = linkGeo(); this.wireMat = new THREE.MeshStandardMaterial({ color: 0xa3a6ac, metalness: 0.7, roughness: 0.34 }); }
  clear() { for (const E of this.arms.values()) E.hide(); }
  of(g) { let E = this.arms.get(g); if (!E) this.arms.set(g, (E = new Arm(this, g))); return E; }

  // list: [[그림, 보기]] (차 번호 차례) · W: js/env/wreck.js · track: 바닥을 잡을 때 길 (없으면 선택창 무대 — 카메라가 늘 가까이)
  update(list, dt, W, track) {
    this.t += dt; const T = track; this.stage = !T; this.dust = T && T.winter ? SNOW : ROAD;
    for (const [g, v] of list) {
      if (!g || !g.classic || !g.kit.arm) continue; const a = v && !v.gone && g.visible !== false && !(g.k > 0.02) ? v.arm || 0 : 0; let E = this.arms.get(g);
      if (!E) { if (!(a > 0) && !(this.warm > 0)) continue; E = this.of(g); }
      if (!(a > 0)) { if (E.mesh.visible || E.roof) E.hide(); if (this.warm > 0) this._warm(E, v); continue; }
      this._draw(E, g, v, a, list, dt, W, T); E.th = a;
    }
    if (this.warm > 0) this.warm--;
  }
  // 뒤에서 보는 카메라: 팔이 나와 있는 동안 위로 올라가 지붕 위의 팔 너머로 손·쇠줄·앞차가 보이게 (부드럽게 갔다가 돌아옴). C: 그 화면의 { k, s, p 고개를 숙인 각 }, 돌려줌: 고개를 돌린 각
  cam(g, C, p, dt) {
    const E = g && g.classic ? this.arms.get(g) : null, k = E && E.mesh.visible ? E.out : 0; C.k = (C.k || 0) + (k - (C.k || 0)) * (1 - Math.exp(-dt * (k > (C.k || 0) ? 6 : 3.2))); if (E && k > 0.05) C.s = (C.s || 0) + (E.lat - (C.s || 0)) * (1 - Math.exp(-dt * 5)); if (C.k < 0.003) { C.k = C.s = C.p = 0; return 0; }
    if (E) { if (E.th >= 1 && E.th < 2 && C.w > 0 && C.w < 1) { C.q = 1; C.t = 0; } C.w = E.th; } if (C.q > 0.01) { C.t += dt; C.q *= Math.exp(-dt * 7); p.y -= 0.07 * C.q * Math.cos(C.t * 38); p.x += 0.05 * C.q * Math.sin(C.t * 43); } // (움켜쥐는 순간 덜컥)
    p.x += ARMCAM.x * C.s * C.k; p.y += ARMCAM.y * C.k; p.z += ARMCAM.z * C.k; C.p = ARMCAM.pitch * C.k; return -ARMCAM.yaw * C.s * C.k;
  }
  _warm(E, v) { if (!v) return; _m.makeScale(0, 0, 0).setPosition(v.x, v.z, -v.y); for (const b of E.bones) b.matrixWorld.copy(_m); E.wire.setMatrixAt(0, _m); E.wire.count = 1; E.wire.instanceMatrix.needsUpdate = true; E.mesh.visible = E.wire.visible = true; } // (처음 몇 장은 안 보이는 크기로 그려 셰이더를 미리)

  _draw(E, g, v, a, list, dt, W, track) {
    const S = POSE, L = E.L, ph = a < 1 ? 0 : a < 2 ? 1 : 2, f = a - ph, was = E.th; g.updateWorldMatrix(true, false); g.rig.updateWorldMatrix(false, false); const R = g.rig.matrixWorld; // R: 클래식 좌표 → 화면 좌표
    const hold = ph === 1 ? f / 0.36 : 0, ret = ph === 2 ? f : 0; // 잡은 뒤 초 · 돌아오는 정도
    // ---------- 나오고 들어가는 정도 ----------
    const open = ph === 0 ? sm(f / (S.fire * 0.5)) : ph === 2 ? 1 - sm((ret - 0.8) / 0.2) : 1, up = ph === 0 ? f / S.fire : ph === 2 ? 1 - (ret - 0.52) / 0.36 : 1, u = clamp(up, 0, 1);
    if (open !== E.roof) { E.roof = open; g.openRoof(open); }
    // ---------- 손이 갈 데 ----------
    this._target(E, v, list, track, ph === 0 || (ph === 1 && was < 1));
    // ---------- 팔 ----------
    _m.copy(R).invert(); const hx = _a.copy(E.gp.lengthSq() ? E.gp : E.tg); if (ph === 0) hx.copy(E.tg); hx.applyMatrix4(_m); // 손 쪽 (차 기준)
    const k0 = sm((u - 0.45) / 0.55), rise = sm(u / 0.55); let ex = S.low[0] + (S.mid[0] - S.low[0]) * rise, ey = S.low[1] + (S.mid[1] - S.low[1]) * rise; const kk = u < 1 ? back((u - 0.42) / 0.58) : 1; ex += (S.elbow[0] - S.mid[0]) * kk; ey += (S.elbow[1] - S.mid[1]) * kk; if (u < 0.42) { ex = S.low[0] + (S.mid[0] - S.low[0]) * rise; ey = S.low[1] + (S.mid[1] - S.low[1]) * rise; }
    E.out = ph === 2 ? 1 - sm(ret / 0.75) : sm(u); E.lat = clamp(hx.z / 2.2, -1, 1) * sm((Math.abs(hx.x) + 2) / 6); // (옆 −1 왼쪽 ~ 1 오른쪽)
    const dx = hx.x - ex, dy = hx.y - ey, dz = hx.z, yaw = clamp(Math.atan2(dz, dx), -2.4, 2.4) * k0, pit = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.42, 0.6) * k0 + 1.5 * (1 - (u < 0.42 ? 0 : kk));
    const since = ph === 0 ? Math.max(0, f - S.fire) * 0.45 : ph === 1 ? 0.2 + hold : 9, shot = ph === 0 && f <= S.fire ? 0 : S.kick * Math.exp(-since * 9), buzz = ph === 1 && E.on !== false ? (0.012 + 0.05 * Math.exp(-hold * 7)) * Math.sin(this.t * 95 + E.seed) : 0, dock = ph === 2 ? 0.12 * Math.exp(-Math.max(0, ret - 0.52) * 22) * (ret > 0.52 ? 1 : 0) : 0;
    _q.setFromAxisAngle(Y, -yaw); _r.copy(_q).multiply(_s.setFromAxisAngle(Z, pit)); const root = _e.set(-0.62, 0, 0); // (위팔 뿌리를 축으로 돎)
    const el = _b.set(ex - root.x, ey, 0).applyQuaternion(_q).add(root); el.addScaledVector(_c.copy(X).applyQuaternion(_r), -shot - dock + buzz);
    // 위팔: 팔꿈치에 붙어 차 속으로 (어깨는 안 보임)
    const sx = -0.62, sy = 0.9, ua = Math.atan2(el.y - sy, Math.hypot(el.x - sx, el.z) * Math.sign(el.x - sx || -1) || -0.01); _s.setFromAxisAngle(Z, u < 0.5 ? Math.PI / 2 + S.lean : ua); _q.multiply(_s);
    this._bone(E, BI.upper, _d.copy(X).applyQuaternion(_q).multiplyScalar(-L.lu).add(el), _q, R); this._bone(E, BI.fore, el, _r, R); E.el = (E.el || new V()).copy(el); E.fq = (E.fq || new Q()).copy(_r);
    const wr = _d.copy(X).applyQuaternion(_r).multiplyScalar(L.lf + S.wrist).add(el); // 손이 붙어 있을 때 손바닥 가운데 (차 기준)
    E.w0.copy(wr).applyMatrix4(R); const wq = E.wq || (E.wq = new Q()); wq.setFromRotationMatrix(R).multiply(_r); // 화면 좌표
    // ---------- 손 ----------
    const D = E.D; let grip, size = 1; const hs = D ? D[2] : 1.05;
    if (ph === 0) {
      const k = clamp((f - S.fire) / (1 - S.fire), 0, 1); size = 1 + (hs - 1) * k; if (k <= 0) { E.gp.copy(E.w0); E.gq.copy(wq); grip = 1.55 - 1.5 * sm((u - 0.72) / 0.28); } else {
        const dist = E.w0.distanceTo(E.tg); E.gp.lerpVectors(E.w0, E.tg, k); E.gp.y += Math.sin(Math.PI * k) * Math.min(1.1, dist * 0.03); _c.subVectors(E.tg, E.w0).normalize(); this._look(_c, E.gq); E.gq.slerp(E.tq, sm((k - 0.6) / 0.4)); _s.setFromAxisAngle(X, 0.5 * Math.sin(k * 5) * (1 - k)); E.gq.multiply(_s); grip = 0.05 - 0.1 * Math.sin(Math.PI * k) + 0.3 * sm((k - 0.8) / 0.2);
      }
    } else if (ph === 1) { size = hs; E.gp.copy(E.tg); E.gq.copy(E.tq); const hit = Math.exp(-hold * 16); E.gp.addScaledVector(_c.copy(X).applyQuaternion(E.tq), 0.1 * hit); grip = 0.35 + ((D ? D[4] : 1.1) - 0.35) * sm(hold / 0.07); } else {
      if (was < 2 && was > 0) { _n.copy(R).invert(); E.rel.copy(E.gp).applyMatrix4(_n); E.relQ.setFromRotationMatrix(R).invert().multiply(E.gq); E.rs = was < 1 ? 1 : hs; } // (놓은 자리: 차 기준 — 차를 따라가며 감겨 옴)
      const k = clamp(ret / 0.5, 0, 1), e = k * k * (1.4 - 0.4 * k); size = (E.rs || 1) + (1 - (E.rs || 1)) * e; _c.copy(E.rel).applyMatrix4(R); E.gp.lerpVectors(_c, E.w0, e); E.gp.y += Math.sin(Math.PI * k) * (0.35 + 0.8 * clamp((E.rel.x - 1) / 1.5, 0, 1) * clamp(1.5 - Math.abs(E.rel.z), 0, 1) * clamp(1.5 - E.rel.y, 0, 1)); _s.setFromRotationMatrix(R).multiply(E.relQ); // (바로 앞에서 놓았으면 보닛을 넘어 돌아옴)
      E.gq.slerpQuaternions(_s, wq, sm(k * 1.15)); if (k >= 1) { E.gp.copy(E.w0); E.gq.copy(wq); size = 1; }
      grip = k < 1 ? 1 - 0.95 * sm(ret / 0.12) + 1.5 * sm((k - 0.3) / 0.6) : 1.55;
    }
    handPose(grip, E.pose); _m.compose(E.gp, E.gq, _c.set(size, size, size)); E.bones[BI.palm].matrixWorld.copy(_m); for (let i = BI.palm + 1; i < BI.drum; i++) E.bones[i].matrixWorld.compose(E.pose.pos[i], E.pose.quat[i], ONE).premultiply(_m);
    // ---------- 쇠줄: 팔 끝 → 손목 ----------
    const p0 = _a.copy(X).applyQuaternion(_r).multiplyScalar(L.lf - 0.1).add(el).applyMatrix4(R), p1 = _b.set(-0.5 * size, 0, 0).applyQuaternion(E.gq).add(E.gp), len = p0.distanceTo(p1); let n = 0;
    if (len > 0.12) this._wire(E, p0, p1, len, ph, ph === 0 ? clamp((f - S.fire) / (1 - S.fire), 0, 1) : 0, hold, ret); else { E.wire.count = 0; E.wire.visible = false; } n = E.wire.count;
    _q.copy(E.fq).multiply(_s.setFromAxisAngle(Z, -len / 0.17)); this._bone(E, BI.drum, E.el, _q, R); // 줄이 풀리고 감기는 만큼 통이 돎
    E.mesh.visible = true; E.sk.update(); if (W && dt > 0) this._fx(E, g, v, ph, f, hold, was, dt, W, n);
  }
  _bone(E, i, p, q, R) { E.bones[i].matrixWorld.compose(p, q, ONE).premultiply(R); }
  // +x가 dir을 보고 +y가 위인 돌림
  _look(dir, out) { const z = _d.crossVectors(dir, Y); if (z.lengthSq() < 1e-6) z.set(0, 0, 1); z.normalize(); _n.makeBasis(dir, _c.crossVectors(z, dir).normalize(), z); return out.setFromRotationMatrix(_n); }

  // 손이 갈 데 (화면 좌표 E.tg·E.tq): 잡을 차의 꽁무니, 없으면 길바닥
  _target(E, v, list, track, fresh) {
    const o = v.armO >= 0 ? list[v.armO] : null, og = o && o[0], ov = o && o[1]; E.on = true;
    if (og && ov) {
      const kind = og.classic ? 'classic' : og.horse ? 'horse' : og.sled ? 'sled' : og.runner ? 'runner' : og.bike ? 'bike' : og.rc ? 'rc' : og.bit ? 'bit' : 'sport', D = (E.D = HOLD[kind]); E.at = null;
      let f = D[0], s = 0, h = ov.heading, z = ov.z + D[1]; if (kind === 'sled' && ov.tdx !== undefined) { f = ov.tdx + D[0]; s = ov.tdy || 0; h += ov.tdh || 0; z += ov.tdz || 0; }
      const c = Math.cos(ov.heading), n = Math.sin(ov.heading); z += Math.sin(ov.pitch || 0) * f; E.tg.set(ov.x + f * c - s * n, z, -(ov.y + f * n + s * c)); _c.set(Math.cos(h) * Math.cos(D[3]), Math.sin(D[3]), -Math.sin(h) * Math.cos(D[3])); this._look(_c, E.tq); return;
    }
    E.D = null; if (!E.at || (fresh && E.th === 0)) { // 바닥 자리는 한 번만 정함 (리플레이는 켠 순간의 자리·빠르기로 어림)
      const h = v.heading, F = v.armFar ?? ARM.road.far; if (track && track.closest) { const s = v.armAt !== undefined && v.armAt ? v.armAt : (() => { const q = track.closest(v.x, v.y, v.hint, v.z, A); return q.s + Math.max(0, v.u || 0) * 0.36 + F; })(), p = along(track, s, P), d = v.armD ?? v.d ?? 0, p1 = along(track, s + 1, A); E.at = { x: p.x - p.ty * d, y: p.y + p.tx * d, z: p.z, h: p.h, pi: Math.atan(p1.z - p.z) }; } else E.at = { x: v.x + Math.cos(h) * F, y: v.y + Math.sin(h) * F, z: v.z, h, pi: 0 };
    }
    const T = E.at, pi = T.pi - 0.72; E.tg.set(T.x, T.z + 0.2, -T.y); _c.set(Math.cos(T.h) * Math.cos(pi), Math.sin(pi), -Math.sin(T.h) * Math.cos(pi)); this._look(_c, E.tq);
  }

  // 쇠줄 마디를 p0 → p1로: 날아가는 동안 출렁, 잡으면 팽팽해지며 떨림, 감아 들일 땐 살짝 처짐
  _wire(E, p0, p1, len, ph, k, hold, ret) {
    const w = E.wire, n = Math.min(LINK.max, Math.max(2, Math.ceil(len / LINK.gap))), L = len / n, d = _c.subVectors(p1, p0).normalize(), side = _d.crossVectors(d, Y).normalize(), up = _e.crossVectors(side, d), t = this.t, wave = ph === 0 ? 0.3 * (1 - 0.55 * k) * Math.min(1, len / 8) : ph === 1 ? 0.26 * Math.exp(-hold * 8) + 0.012 : 0.22 * Math.min(1, len / 6), fr = ph === 1 ? 62 : 34, sag = ph === 2 ? 0.25 * Math.min(1, len / 8) : ph === 0 ? 0.12 * Math.min(1, len / 10) : 0;
    const o = (this._w0 || (this._w0 = new V())).copy(p0), at = (x, out) => { const b = Math.sin(Math.PI * x), q = x * (4 + len * 0.22) - t * fr * 0.35; return out.copy(o).addScaledVector(d, len * x).addScaledVector(up, b * (wave * Math.sin(q) - sag)).addScaledVector(side, b * wave * 0.8 * Math.cos(q * 0.9 + E.seed)); };
    const a = at(0, _a), b = this._wb || (this._wb = new V()), v = this._wv || (this._wv = new V()), c = this._wc || (this._wc = new V());
    for (let i = 0; i < n; i++) { at((i + 1) / n, b); v.subVectors(b, a); const l = v.length() || 1e-4; v.divideScalar(l); _q.setFromUnitVectors(X, v); w.setMatrixAt(i, _m.compose(c.addVectors(a, b).multiplyScalar(0.5), _q, v.set(l * 1.02, LINK.r, LINK.r))); a.copy(b); }
    w.count = n; w.visible = true; w.instanceMatrix.needsUpdate = true; return L;
  }

  // ---------- 불꽃·연기 ----------
  _spark(W, p, vel, n, sp, up, keep = [0.6, 1]) { // (보는 차보다 느린 불꽃은 카메라까지 떠밀려 와 커다란 줄무늬가 되니, 그 전에 꺼지게)
    const fx = W.fx.main.spark, room = this.stage ? 6 : Math.max(0, Math.hypot(p.x - W.view.x, p.y - W.view.y, p.z - W.view.z) + 1.5), M = this._v1, gy = this.stage ? this.floor : W.ground(p.x, p.z, p.y); n = Math.round(n * this.q); for (let i = 0; i < n; i++) { const t = Math.random() * TAU, s = rand(0.2, 1) * sp, k = rand(keep[0], keep[1]), h = Math.random(), L = Math.min(rand(0.2, 0.6), room / Math.max(1, Math.hypot(vel.x * k - M.x, vel.z * k - M.z) + s * 0.5)); if (L < 0.04) continue; fx.emit(p.x + rand(-0.12, 0.12), p.y + rand(-0.08, 0.08), p.z + rand(-0.12, 0.12), vel.x * k + Math.cos(t) * s, rand(up[0], up[1]), vel.z * k + Math.sin(t) * s, L, rand(0.012, 0.024), 0.004, 14 + 10 * h, 5 + 6 * h, 1 + 2.4 * h, 1, 1, gy - 0.02); }
  }
  _chip(W, p, vel, n, sp, col, keep = 0.8, up = [1, 5]) { const fx = W.fx.main.chip; n = Math.round(n * this.q); for (let i = 0; i < n; i++) { const t = Math.random() * TAU, s = rand(0.3, 1) * sp, z = rand(0.015, 0.05), k = rand(0.6, 1.1), gy = this.stage ? this.floor : W.ground(p.x, p.z, p.y); fx.emit(p.x + rand(-0.3, 0.3), p.y, p.z + rand(-0.3, 0.3), vel.x * keep + Math.cos(t) * s, rand(up[0], up[1]), vel.z * keep + Math.sin(t) * s, rand(0.6, 1.2), z, z, col[0] * k, col[1] * k, col[2] * k, 1, 1, gy + 0.01); } }
  _puff(W, p, vel, n, sp, size, col, a, keep = 0.6) { const fx = W.fx.main.smoke; if (this.stage) { n *= 0.5; a *= 0.6; } n = Math.round(n * this.q); // (선택창 무대는 카메라가 가까워서 먼지를 적게)
    for (let i = 0; i < n; i++) { const t = Math.random() * TAU, s = rand(0.2, 1) * sp, j = rand(0.85, 1.05), L = rand(0.35, 0.8), e = size * rand(0.7, 1.2); fx.emit(p.x + Math.cos(t) * 0.2, p.y + rand(0, 0.15), p.z + Math.sin(t) * 0.2, vel.x * keep + Math.cos(t) * s, rand(0.2, 1.2), vel.z * keep + Math.sin(t) * s, L, e * 0.3, e, col[0] * j, col[1] * j, col[2] * j, a * rand(0.5, 1), -0.01); } }
  _fx(E, g, v, ph, f, hold, was, dt, W) {
    if (this.stage) this.floor = v.z; else if (Math.hypot(v.x - W.view.x, v.y + W.view.z) > 200) return; const c = Math.cos(v.heading), s = Math.sin(v.heading), vel = this._v1 || (this._v1 = new V()), ov = this._v2 || (this._v2 = new V()), S = POSE.fire; vel.set((v.u || 0) * c, 0, -(v.u || 0) * s); ov.set(0, 0, 0); const O = v.armO; if (O >= 0 && E.lastT) ov.subVectors(E.tg, E.lastT).divideScalar(Math.max(1e-3, dt)); if (ov.length() > 120) ov.set(0, 0, 0); (E.lastT || (E.lastT = new V())).copy(E.tg);
    if (ph === 0 && was === 0) { const p = _a.set(-0.45, 1.5, 0).applyMatrix4(g.rig.matrixWorld); this._puff(W, p, vel, 4, 1.4, 0.5, [0.8, 0.82, 0.85], 0.1, 0.8); this._spark(W, p, vel, 12, 2, [0.5, 2.5], [0.9, 1]); } // 지붕이 튀어 열림
    if (ph === 0 && was <= S && f > S) { this._puff(W, E.w0, vel, 6, 2.2, 0.55, [0.85, 0.86, 0.88], 0.12, 0.8); this._spark(W, E.w0, vel, 26, 5, [-1, 3], [0.95, 1.15]); } // 쏨
    if (ph === 1 && was < 1) { // 움켜쥠
      if (O >= 0) { this._spark(W, E.tg, ov, 60, 6, [0.5, 6], [0.75, 1.05]); this._chip(W, E.tg, ov, 16, 4, [0.5, 0.5, 0.52], 0.9); this._puff(W, E.tg, ov, 8, 2, 0.7, [0.75, 0.75, 0.77], 0.14, 0.85); } else { this._spark(W, E.tg, ov, 70, 8, [1, 7]); this._chip(W, E.tg, ov, 46, 6, [0.11, 0.11, 0.115], 0, [2, 8]); this._puff(W, E.tg, ov, 26, 5, 1.7, this.dust, 0.2, 0); }
    }
    if (ph === 1) {
      const n = (E.em = (E.em || 0) + dt * (O >= 0 ? 42 : 90)); let k = Math.floor(n); E.em = n - k; while (k-- > 0) this._spark(W, E.tg, ov, 1.6, O >= 0 ? 2.5 : 5, [0.5, 4], [0.7, 1]);
      if (O < 0) { const m = (E.du = (E.du || 0) + dt * 60); k = Math.floor(m); E.du = m - k; while (k-- > 0) { this._chip(W, E.tg, ov, 1.6, 4, [0.12, 0.12, 0.125], 0, [1.5, 6]); this._puff(W, E.tg, ov, 1.6, 2.6, 1.2, this.dust, 0.13, 0); } }
    }
    if (ph === 2 && was < 2 && was >= 1) { this._spark(W, E.gp, O >= 0 ? ov : vel, 18, 4, [0.5, 4]); this._chip(W, E.gp, ov, 8, 3, [0.4, 0.4, 0.42], 0.9); }
    if (ph === 2 && was < 2.5 && f >= 0.5) this._spark(W, E.w0, vel, 10, 2.5, [-0.5, 2], [0.95, 1.05]); // 손이 팔에 물림
  }
}
