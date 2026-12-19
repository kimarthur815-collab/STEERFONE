// 탈것 고르기 무대 (v0.098 사용자 요청 "탈 것 선택창 … 왼쪽에 탈 것 외형같은 거 뜨게", '능력도 … 누르면 능력 나오게 3d에서')
//   노을 해변에 놓은 둥근 받침대(엔진 회전수 계기판 모양) 위 탈것: 천천히 돌고(끌면 따라 돎), 바꾸면 조명이 꺼졌다 켜지며 새 탈것,
//   능력을 누르면 그 자리에서 보여 줌 (스포츠카 = 부스트 불길, 클래식 = 로봇 변신, 말 = 점프)
//   카메라는 화면의 빈자리(frame: 화면에 대한 비율)에 탈것이 꽉 차게 스스로 맞춤 — 넓은 화면·폰 화면 모두
import * as THREE from 'three';
import { Damage } from '../damage.js';
import { RunnerCar } from '../runner/runner.js';

const PI = Math.PI;
// 전부 임시값
export const STAGE = {
  spot: { coast: { x: -150, y: -121 } }, // 자리 (해안: 모래가 거의 평평한 물가)
  r: 2.65, lift: 0.16, // 받침대 반지름·모래 위 높이 (m)
  fov: 30, // 세로 시야 (도) — 좁게 잡아 탈것이 안 휘어 보이게
  sun: 0.06, // 해가 화면에 보일 자리 (가로 −1 왼쪽 끝 ~ 1 오른쪽 끝)
  yaw: 0.62, // 처음 선 각도: 0 = 카메라를 정면으로, + = 앞이 화면 오른쪽을 봄
  spin: 0.14, idle: 1.4, // 저절로 도는 빠르기 (rad/s), 손을 떼고 다시 돌기 시작할 때까지 (초)
  key: 150, keyAng: 0.46, env: 1.7, // 조명 세기·폭 (rad), 하늘빛이 탈것에 비치는 세기
  // 탈것마다: top 꼭대기 높이 (받침대 앞 끝부터 여기까지 빈자리에 들어오게, m), eye 카메라 높이 (받침대 위 m)
  view: { sport: { top: 1.3, eye: 1.35 }, classic: { top: 1.5, eye: 1.4 }, horse: { top: 2.8, eye: 1.4 }, robot: { top: 5.5, eye: 1.5 }, jump: { top: 5.05, eye: 1.6 }, rc: { top: 1.95, eye: 1.15 }, runner: { top: 2.1, eye: 1.2 }, steal: { top: 2.3, eye: 1.5 }, giant: { top: 3.9, eye: 1.5 }, sled: { top: 2.9, eye: 1.5 }, soar: { top: 5.4, eye: 1.6 }, bike: { top: 1.85, eye: 1.2 }, wheelie: { top: 2.55, eye: 1.3 }, bit: { top: 1.45, eye: 1.35 } },
  wide: 1.04, // 받침대가 빈자리 폭보다 이만큼 넓어도 됨 (양 끝이 살짝 넘침)
  ring: 0.9, // 받침대 둘레 불빛 세기
  swap: { off: 0.13, on: 0.5 }, // 바꿀 때 조명이 꺼지고 켜지는 시간 (초)
};
// 능력 시범 (초)
const DEMO = {
  sport: { dur: 4.3, on: [0.6, 3.4], yaw: PI + 0.66 },
  classic: { dur: 6.4, on: [0.15, 4.7], run: [2.2, 4.2], yaw: 0.34 },
  // (v0.161 사용자 "마라토너 자리뺏기 선택화면에서 볼 때 제대로 나오게" — 예전엔 옛 능력 '얻어 타기'가 그대로 나왔음) dip 불이 깜빡하는 때 · jump 뛰어드는 때(leap초) · out 레이서가 끌려 나오는 초 · up 레이서가 일어나는 때 · boost 뺏은 차로 부스트 · side·me·he 차 옆 자리 (왼쪽 +, 앞 +, m)
  runner: { dur: 6.4, dip: [0.3, 5.8], jump: 1.3, leap: 0.6, out: 0.45, up: 2.7, turn: 2.55, boost: [3.15, 5.4], side: -1.72, me: 0.75, he: -0.95, yaw: 0.5, yaw2: PI - 0.95 },
  rc: { dur: 4.6, on: [0.7, 3.6], run: [0.2, 3.9], yaw: 0.5 },
  sled: { dur: 5.2, up: 0.9, down: 3.6, h: 2.3, yaw: PI / 2 - 0.42 },
  bike: { dur: 5.0, on: [0.6, 2.9], kick: 3.5, yaw: PI / 2 - 0.45 }, // (윌리 → 발차기)
  bit: { dur: 5.6, back: [0.25, 0.85], on: 1.15, gl: 0.34, hit: 2.7, home: [4.4, 5.2], d: 0.75, yaw: 0.62 }, // (v0.163 뒤로 물러났다 글리치로 앞에 나타남 → 부딪힌 것처럼 네모가 흩어졌다 돌아옴)
  horse: { dur: 3.5, trot: [0.1, 2.9], air: 0.95, v: 7.4, g: 10.9, yaw: PI / 2 - 0.3 },
};
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => a - Math.round(a / (2 * PI)) * 2 * PI;

export class PickStage {
  constructor(world, map, small = false) {
    this.world = world; this.on = false; this.small = small;
    const tr = world.track, S = STAGE.spot[map];
    if (S) { this.x = S.x; this.y = S.y; } else { // 서킷: 출발선 40m 앞 (처음 화면과 같은 자리)
      const i = Math.round((tr.length - 40) / tr.seg) % tr.count, d = -2.2;
      this.x = tr.x[i] - tr.ty[i] * d; this.y = tr.y[i] + tr.tx[i] * d; this.z0 = tr.z[i];
    }
    this.z = this.z0 ?? -1e9;
    for (let k = 0; k < 24; k++) { const a = (k / 24) * 2 * PI; this.z = Math.max(this.z, this._gnd(this.x + Math.cos(a) * STAGE.r, this.y + Math.sin(a) * STAGE.r)); }
    this.z += STAGE.lift;
    this.tod = 0.47; this.dim = 1; // 하루 중 때 (해안: 해가 수평선에 닿는 노을), 조명·불빛 배율
    if (!S) { const i = Math.round((tr.length - 40) / tr.seg) % tr.count; this.tod = 0.6; this.dim = 0.42; this.face = Math.atan2(tr.ty[i], tr.tx[i]) + 0.02; } // 서킷: 해 진 뒤 푸른 저녁, 출발 신호 문과 관중석 쪽 (해 쪽은 벽이라)
    this.frame = { x: 0.02, y: 0.2, w: 0.58, h: 0.58 };
    this.v = { x: this.x, y: this.y, z: this.z, heading: 0, pitch: 0, roll: 0, u: 0, v: 0, wu: 0, delta: 0, accLat: 0, accLong: 0, dmg: new Damage(), gone: false, out: false, offmap: false, wc: null,
      inGas: 0, inBrk: 0, hint: -1, d: 0, gear: 1, rpm: 0, boost: false, kicks: 0, kkS: 1, pen: false, robot: false, down: false, air: false, hb: false, off: false, drift: false, brk: 0 };
    this.yaw = STAGE.yaw; this.vy = 0; this.yawT = null; this.idle = 0; this.drag = null;
    this.light = 0; this.next = null; this.swT = 0; this.kind = 'sport';
    this.demo = null; this.gauge = 1; // 받침대 둘레 불빛 = 능력 게이지 (0~1)
    this.cam = { ...STAGE.view.sport }; this.shake = 0; this.blur = 0;
    this.nx = -0.38; this.ny = 0;
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.fov = STAGE.fov;
    this.sounds = []; // 이번에 틀 소리 (main.js가 꺼내 감): { k, gain, rate }
    this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._w = new THREE.Vector3(); this._w2 = new THREE.Vector3();
  }
  _gnd(x, y) { return Math.max(this.z0 ?? -1e9, this.world.terrain.heightAt(x, y)); }

  // ---------- 받침대 ----------
  _build() {
    const g = this.g = new THREE.Group(), R = STAGE.r, H = 1.1, W = this.world;
    const tex = new THREE.CanvasTexture(dial(this.small ? 512 : 1024)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const top = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.1 }));
    top.rotation.x = -PI / 2; top.receiveShadow = true;
    const side = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.04, H, 96, 1, true), new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.5, metalness: 0.2 }));
    side.position.y = -H / 2;
    // 둘레 불빛 (게이지): 윗면 바깥 테 + 옆면 위 띠 — 앞(−z)에서 시계 방향으로 채워짐
    this.ringN = 120;
    const lit = this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff }), dim = new THREE.MeshBasicMaterial({ color: 0x24262c });
    const band = (mat) => { const m = new THREE.Mesh(ringBand(R, this.ringN), mat); m.position.y = 0.006; return m; };
    this.ring = band(lit); this.ringBack = band(dim); // (켜진 만큼은 ring, 나머지는 ringBack — 겹쳐 그리지 않음)
    // 모래에 번지는 빛: 모래 높이를 따라가는 고리
    const gl = this.glow = new THREE.Mesh(this._glowGeo(R, 2.4), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    // 탈것 밑 그늘 (조명은 그림자가 없어서): 길쭉한 부드러운 점
    const sh = this.shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.shCar = shadowTex(false), color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    sh.rotation.x = -PI / 2; sh.position.y = 0.008; sh.renderOrder = 1; this.shHorse = shadowTex(true);
    this.turn = new THREE.Group(); this.turn.add(top, sh); // 탈것과 같이 도는 것
    g.add(this.turn, side, this.ringBack, this.ring, gl);
    g.position.set(this.x, this.z, -this.y);
    g.visible = false;
    W.scene.add(g);
  }
  _glowGeo(R, w) {
    const n = 72, m = 5, p = [], c = [], idx = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const a = (i / n) * 2 * PI, r = R + (w * j) / m, x = Math.cos(a) * r, z = Math.sin(a) * r, k = (1 - j / m) ** 2;
      p.push(x, this._gnd(this.x + x, this.y - z) - this.z + 0.02, z); c.push(k, k, k);
      if (i < n && j < m) { const q = i * (m + 1) + j; idx.push(q, q + m + 1, q + 1, q + 1, q + m + 1, q + m + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geo.setIndex(idx);
    return geo;
  }

  // ---------- 켜고 끔 ----------
  open(kind, lv) {
    const W = this.world;
    if (!this.g) this._build();
    this.on = true; this.g.visible = true;
    W.pick = this; W.lobbySun(true); W._hNow = -1; W.wreck.pad = { x: this.x, z: -this.y, y: this.z, r: STAGE.r }; // (v0.163 8비트 네모가 받침대 위에 떨어지게)
    this._env = W.scene.environmentIntensity; this._ang = W.headlight.angle; W.headlight.angle = STAGE.keyAng; W.headlight.penumbra = 0.9;
    this.setColor(lv); W.setPlayerKind(kind);
    this.kind = kind; this.next = null; this.demo = null; this.light = 0; this.swT = -0.35; // (잠깐 노을 앞 검은 모습으로 있다가 조명이 켜짐)
    this.warm = 2; // 처음 두 장은 조명을 켠 채로 눈 밝기(노출)를 맞춤 — 화면은 그동안 까맣게 (main.js fadeV)
    this.yaw = STAGE.yaw + 1.1; this.yawT = STAGE.yaw; this.vy = 0; this.idle = 0; this.gauge = 1; this.drag = null;
    this.cam = { ...STAGE.view[kind] }; this.camV = null; this.blur = this.shake = 0;
    W.post.snap();
  }
  close() { // (도색은 부른 쪽이 정함: 메뉴로 돌아가면 내 색, 출발하면 그 판의 색)
    const W = this.world;
    if (!this.on) return;
    this.on = false; this.g.visible = false; this._end();
    W.pick = null; W.wreck.pad = null; W.lobbySun(false); W._hNow = -1; W._camYaw = undefined;
    W.scene.environmentIntensity = this._env; W.headlight.angle = this._ang; W.headlight.penumbra = 0.65;
    W.post.haze.uniforms.uBlurC.value.set(0.5, 0.58);
    W.camera.clearViewOffset(); W.resize(); // (시야·LOD 거리 되돌림)
    W.post.snap();
  }
  setColor(lv) {
    this.lv = lv; this.world.setPlayerLivery(lv);
    const c = new THREE.Color(lv.base), k = 1 / Math.max(c.r, c.g, c.b); // 자리 색을 가장 밝은 성분 1로
    this.tint = c.multiplyScalar(k);
  }
  // (v0.103) 색만 바꿈: 조명이 한 번 깜빡이며 새 색으로
  paint(lv) { if (this.next) { this.nextLv = lv; return; } this.setColor(lv); this.swT = STAGE.swap.on * 0.45; }
  // 다른 탈것으로 (dir: 넘기는 방향 — 그쪽으로 돌며 들어옴)
  swap(kind, dir = 1, lv = null) { // lv: 도색도 같이 (2인용 1P → 2P)
    if (kind === (this.next || this.kind) && (!lv || lv === this.lv)) return;
    this.next = kind; this.dir = dir; this.nextLv = lv; this.swT = STAGE.swap.off * (1 - Math.min(1, this.light)); this._end();
  }
  play() {
    if (this.next || this.demo || this.light < 0.6) return false;
    this.demo = { t: 0, k: this.kind, air: false }; this.yawT = null; this.drag = null;
    return true;
  }
  _end() { this.demo = null; Object.assign(this.v, { boost: false, robot: false, air: false, inGas: 0, rpm: 0, wu: 0, pitch: 0, x: this.x, y: this.y, z: this.z, delta: 0, press: 0, hide: false, big: false, sky: 0, whl: undefined, gl: false }); if (this.prop) this.prop.visible = this.racer.visible = false; if (this.shP) for (const m of this.shP) m.visible = false; }
  propLv(W) { return W.oppLv(this.lv); }
  get demoDur() { return DEMO[this.kind].dur; }

  // ---------- 끌어서 돌리기 (px: 화면 폭에 대한 비율로 움직인 양) ----------
  grab() { if (!this.demo) { this.drag = { v: 0 }; this.yawT = null; } }
  move(dx, dt) { if (!this.drag) return; const d = dx * 7; this.yaw += d; this.drag.v = damp(this.drag.v, d / Math.max(0.004, dt), 18, Math.max(0.004, dt)); }
  drop() { if (!this.drag) return; this.vy = Math.max(-7, Math.min(7, this.drag.v)); this.drag = null; this.idle = 0; }

  // ---------- 매 프레임: 그릴 탈것 상태를 돌려줌 ----------
  tick(dt, still = false) { // still: 움직임 줄이기 설정 (저절로 안 돎)
    const v = this.v, S = STAGE;
    // 바꾸기: 조명 끔 → 모양 바꿈 → 켬
    if (this.next) {
      this.swT += dt; this.light = Math.max(0, 1 - this.swT / S.swap.off);
      if (this.swT >= S.swap.off) {
        this.kind = this.next; this.next = null; this.swT = 0; this.world.setPlayerKind(this.kind);
        if (this.nextLv) { this.setColor(this.nextLv); this.nextLv = null; }
        this.yawT = S.yaw; this.yaw = S.yaw - this.dir * (still ? 0 : 1.5); this.vy = 0; this.idle = 0; this.gauge = 1; this.appeared = true;
        this.cam = { ...S.view[this.kind] };
      }
    } else {
      this.swT += dt;
      const k = ease(0, S.swap.on, this.swT);
      this.light = k * (1 + 0.35 * Math.sin(PI * Math.min(1, this.swT / S.swap.on)) * (this.swT < S.swap.on ? 1 : 0)); // 켜질 때 살짝 번쩍
    }
    if (this.warm > 0) { this.warm--; this.light = 1; this.world.post.snap(); }
    if (this.demo) this._demo(dt); else { this.gauge = Math.min(1, this.gauge + dt * 0.9); this.blur = damp(this.blur, 0, 5, dt); this.shake = damp(this.shake, 0, 8, dt); }
    // 돌기
    if (!this.drag) {
      if (this.yawT !== null) {
        const d = wrap(this.yawT - this.yaw); this.yaw += d * (1 - Math.exp(-dt * 5));
        if (Math.abs(d) < 0.01 && !this.demo) { this.yawT = null; this.vy = 0; this.idle = 0; }
      } else if (!this.demo) {
        this.idle += dt;
        const go = still ? 0 : S.spin * ease(S.idle, S.idle + 1.2, this.idle);
        this.vy = damp(this.vy, go, this.idle < S.idle ? 2.2 : 3, dt); this.yaw += this.vy * dt;
      }
    }
    v.heading = this.az + PI + this.yaw;
    this._camera(dt);
    return v;
  }

  _demo(dt) {
    const d = this.demo, D = DEMO[d.k], v = this.v, t0 = d.t, t = (d.t += dt), hit = (a) => t0 < a && t >= a;
    if (t < D.dur - 0.5 && !this.drag) this.yawT = D.yaw2 && t > D.turn ? D.yaw2 : D.yaw; else this.yawT = null;
    if (d.k === 'sport') {
      const on = t >= D.on[0] && t < D.on[1], k = ease(D.on[0], D.on[0] + 0.25, t) * (1 - ease(D.on[1], D.on[1] + 0.35, t));
      v.boost = on; v.inGas = t > 0.25 && t < D.on[1] ? 1 : 0; v.gear = 3;
      v.wu = 62 * ease(0.3, 1.0, t) * (1 - ease(D.on[1], D.dur, t));
      v.rpm = 1500 + 6900 * ease(0.2, 1.1, t) * (1 - ease(D.on[1], D.dur - 0.2, t));
      v.pitch = 0.016 * k + 0.0016 * k * Math.sin(t * 95); this.shake = k; this.blur = 1.5 * k; // 뒤로 주저앉으며 떨림
      this.gauge = 1 - ease(D.on[0], D.on[1], t);
      if (hit(D.on[0])) this.sounds.push({ k: 'boost-start', gain: 1, rate: 1 });
      this._burnout(dt, k);
    } else if (d.k === 'classic') {
      const was = v.robot; v.robot = t >= D.on[0] && t < D.on[1];
      if (v.robot !== was) this.sounds.push({ k: 'transform', gain: 1, rate: v.robot ? 1 : 1.12 });
      v.wu = t < D.on[1] ? 12.5 * ease(D.run[0], D.run[0] + 0.5, t) * (1 - ease(D.run[1] - 0.4, D.run[1], t)) : 0;
      this.shake = 0.25 * (v.wu > 2 ? 1 : 0);
      this.gauge = 1 - ease(D.on[0] + 1.5, D.on[1], t);
    } else if (d.k === 'runner') { this._steal(D, t, dt, hit);
    } else if (d.k === 'sled') { // (v0.142) 달리다 둥실 떠올라 살짝 흔들리며 날다 사뿐히 내려앉음
      const k = ease(D.up, D.up + 0.9, t) * (1 - ease(D.down, D.down + 0.9, t)); v.wu = 11 * ease(0.1, 0.8, t) * (1 - ease(D.down + 0.8, D.dur, t)); v.sky = k; v.z = this.z + D.h * k + 0.12 * k * Math.sin(t * 3.2); v.pitch = 0.16 * (ease(D.up, D.up + 0.4, t) * (1 - ease(D.up + 0.4, D.up + 1, t))) - 0.1 * (ease(D.down, D.down + 0.4, t) * (1 - ease(D.down + 0.4, D.down + 1, t)));
      if (hit(D.up)) this.sounds.push({ k: 'bells-up', gain: 1, rate: 1 }); this.gauge = 1 - 0.15 * ease(D.up, D.up + 0.3, t) - 0.65 * ease(D.up + 0.9, D.down, t); // (v0.152 누르는 동안 닳음)
    } else if (d.k === 'bike') { // 앞바퀴를 번쩍 들고 달리다 내려놓고, 옆으로 발차기
      const on = t >= D.on[0] && t < D.on[1], k = ease(D.on[0], D.on[0] + 0.25, t) * (1 - ease(D.on[1], D.on[1] + 0.35, t)); v.whl = on; v.wu = 34 * ease(0.1, 0.8, t) * (1 - ease(D.on[1], D.dur - 0.3, t)); v.inGas = t < D.on[1] ? 1 : 0; v.rpm = 1500 + 6500 * k;
      if (hit(D.on[0])) this.sounds.push({ k: 'boost-start', gain: 0.9, rate: 1.25 }); if (hit(D.kick)) { v.kicks = (v.kicks || 0) + 1; v.kkS = -1; this.sounds.push({ k: 'jump-air', gain: 0.8, rate: 1.4 }, { k: 'stomp', gain: 0.5, rate: 1.5 }); }
      this.shake = 0.5 * k; this.blur = 1.1 * k; this.gauge = 1 - ease(D.on[0], D.on[1], t);
    } else if (d.k === 'bit') {
      const f = t < D.on + D.gl * 0.5 ? -D.d * ease(D.back[0], D.back[1], t) : D.d * (1 - ease(D.home[0], D.home[1], t)), c = Math.cos(v.heading), s = Math.sin(v.heading); v.x = this.x + c * f; v.y = this.y + s * f;
      v.wu = t < D.back[1] ? -3.2 * ease(D.back[0], D.back[0] + 0.15, t) : t > D.home[0] && t < D.home[1] ? -3 : 0; v.gl = t >= D.on && t < D.on + D.gl; v.inGas = t > 0.8 && t < D.on ? 1 : 0;
      if (hit(D.hit)) { v.dmg.fx.push(['h', 2.1, 0.55, 15, 7]); this.shake = 1; this.sounds.push({ k: 'stomp', gain: 0.5, rate: 1.4 }); }
      this.shake = damp(this.shake, v.gl ? 0.5 : 0, 7, dt); this.gauge = 1 - 0.5 * ease(D.on, D.on + 0.2, t);
    } else if (d.k === 'rc') { // 레이서가 조종기를 내밀면 RC카가 쑥 커짐 (6m), 바퀴가 돌며 좌우로 꺾이다 도로 작아짐
      const k = ease(D.run[0], D.run[0] + 0.5, t) * (1 - ease(D.run[1] - 0.5, D.run[1], t)); v.big = t >= D.on[0] && t < D.on[1];
      v.wu = 9 * k; v.inGas = k; v.delta = 0.36 * k * Math.sin(t * 4.2); v.press = t > D.on[0] - 0.2 && t < D.on[1] ? 1 : 0;
      if (hit(D.on[0])) { this.sounds.push({ k: 'transform', gain: 1, rate: 0.8 }, { k: 'rc-zap', gain: 0.8, rate: 0.6 }); this.shake = 1; this.world.zap(v.x, this.z, -v.y, this.lv.base, 9); this._dust(26); }
      if (hit(D.on[1])) { this.sounds.push({ k: 'transform', gain: 0.8, rate: 1.35 }); this._dust(14); }
      this.shake = damp(this.shake, 0, 5, dt); this.gauge = 1 - ease(D.on[0], D.on[1], t);
    } else {
      v.wu = 8.5 * ease(D.trot[0], D.trot[0] + 0.5, t) * (1 - ease(D.trot[1] - 0.6, D.trot[1], t));
      const a = t - D.air, z = a > 0 ? D.v * a - (D.g * a * a) / 2 : 0, up = a > 0 && z > 0;
      if (up && !d.air) this.sounds.push({ k: 'horse-snort', gain: 1, rate: 1 });
      if (!up && d.air) { this.sounds.push({ k: 'horse-step', gain: 1, rate: 0.9 }, { k: 'horse-step-b', gain: 1, rate: 0.82 }); this.shake = 0.8; this._dust(22); }
      d.air = up; v.air = up; v.z = this.z + Math.max(0, z);
      this.shake = damp(this.shake, 0, 7, dt);
      this.gauge = 1 - ease(D.air, D.air + 0.3, t) / 3;
    }
    if (t >= D.dur) { this._end(); this.idle = 0; this.vy = 0; }
  }
  // (v0.161) 자리 뺏기: 불이 깜빡하면 레이서가 모는 스포츠카와 나란히 달리고 있음 → 운전석으로 뛰어들고 레이서는 끌려 나와 나뒹굶 → 레이서는 일어나 뛰어 쫓아오고 마라토너는 그 차로 부스트 → 다시 깜빡하면 혼자
  _steal(D, t, dt, hit) {
    const W = this.world, v = this.v, on = t > D.dip[0] && t < D.dip[1], c = Math.cos(v.heading), s = Math.sin(v.heading), lv = this.propLv(W), clr = (g) => { if (g.userData.lv !== lv) { g.setLivery(lv); g.userData.lv = lv; g.userData.look.color = new THREE.Color(lv.base).toArray(); } };
    if (!this.prop) { this.prop = W._carOutside(lv); this.racer = W._classicOutside(W.riderKit || W.runKit, lv, RunnerCar); this.propA = 0; this.pv = { ...v, dmg: new Damage(), kicks: 0, gear: 3 }; }
    const P = this.prop, R = this.racer, pv = this.pv; clr(P); clr(R); if (!P.rider && W.riderKit) P.setRider(W.riderKit, lv);
    const at = (g, f, l, h) => g.set(this.x + f * c - l * s, this.z + 0.03 + h, -(this.y + f * s + l * c)), go = 11 * ease(0, 0.5, t) * (1 - ease(D.dip[1], D.dur, t)), rot = v.heading - PI / 2;
    const k = Math.min(1, Math.max(0, (t - D.jump) / D.leap)), f = Math.max(0, (k - 0.18) / 0.82), e = f * f * (3 - 2 * f), seat = k >= 1, b = ease(D.boost[0], D.boost[0] + 0.25, t) * (1 - ease(D.boost[1], D.boost[1] + 0.3, t));
    // 나 (마라토너): 차 옆에서 달리다 살짝 웅크렸다 운전석으로 — 내려앉으면 운전석 사람이 내 색으로
    const w = this._w2; at(w, on ? D.me * (1 - e) : 0, on ? D.side * (1 - e) : 0, on ? 0.4 * e + 0.42 * Math.sin(PI * f) - 0.12 * Math.sin(PI * Math.min(1, k / 0.18)) : 0);
    v.x = w.x; v.y = -w.z; v.z = w.y - 0.03; v.air = on && f > 0; v.wu = go; v.hide = on && seat;
    // 차: 운전석 사람은 뛰어드는 동안 안 보임
    P.visible = on; this.demo.drv = on && seat;
    if (P.rider) { P.rider.visible = !(on && k > 0 && !seat); const col = seat ? this.lv : lv; if (P.userData.drv !== col) { P.userData.drv = col; P.rider.setColor(col); } }
    Object.assign(pv, { x: this.x, y: this.y, z: this.z, heading: v.heading, boost: on && b > 0.4, inGas: on && b > 0.05 ? 1 : 0.3, rpm: 2600 + 5400 * b, pitch: 0.014 * b + 0.0016 * b * Math.sin(t * 95) }); // (v.heading은 이번 프레임 끝에 다시 정해짐 — 한 프레임 차이)
    at(P.position, 0, 0, -0.05 * (f > 0.85 ? Math.sin((PI * (f - 0.85)) / 0.15) : 0)); P.rotation.set(pv.pitch, rot, 0);
    if (on) { this.propA += dt * (36 + 34 * b); P.setWheels(this.propA, 0); W.wreck.car(P.userData.look, P.models[0], pv, dt); }
    // 레이서: 운전석에서 옆으로 끌려 나와 나뒹굴다 일어나 뛰어서 쫓아옴
    const q = (t - D.jump - 0.12) / D.out, out = on && q > 0; R.visible = out;
    if (out) {
      const j = Math.min(1, q), o = (1 - j) ** 3; at(R.position, D.he * (1 - o), D.side * 0.8 * (1 - o), 0.25 * o + 0.1 * Math.sin(PI * j));
      if (!this._rOn) { R.down = false; R._hist.length = 0; R.fallSide = Math.sign(D.side) * 0.5; R.rotation.set(0, rot, Math.sign(D.side) * 1.05); R.drive({ u: 1.5, v: 0, down: true }, 0, W.time); } // (처음 한 번만 옆으로 기울여 끌려 나오게 · 받침대 밖으로 안 떨어지게 살살)
      R.rotation.set(0, rot, 0); R.setWheels(0, 0); R.drive({ u: 0, wu: t < D.up ? 1.5 : go, v: 0, down: t < D.up }, dt, W.time);
    }
    this._rOn = out;
    // 발밑 그늘 (차 그늘은 아래 _camera에서)
    if (!this.shP) this.shP = [0, 1].map(() => { const m = new THREE.Mesh(this.shade.geometry, new THREE.MeshBasicMaterial({ map: this.shCar, color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.rotation.x = -PI / 2; m.position.y = 0.009; m.renderOrder = 1; this.turn.add(m); return m; });
    const [A, B] = this.shP, sh = (m, g, l, vis, up) => { m.visible = vis; m.position.x = -l; m.position.z = -g; const a = 1 / (1 + up * 1.4); m.scale.set(0.75 * (2 - a), 1.1 * (2 - a), 1); m.material.opacity = 0.8 * a; };
    sh(A, D.me * (1 - e), D.side * (1 - e), on && !seat, Math.max(0, v.z - this.z)); sh(B, D.he, D.side * 0.8, out, Math.max(0, R.position.y - this.z - 0.03));
    this.gauge = 1 - 0.5 * ease(D.jump, D.jump + 0.3, t) - 0.5 * ease(D.boost[0], D.boost[1], t); this.blur = 1.3 * b;
    const dip = (a) => 1 - Math.max(0, 1 - Math.abs(t - a) / 0.22); this.light *= dip(D.dip[0]) * dip(D.dip[1]);
    if (hit(D.jump)) this.sounds.push({ k: 'jump-air', gain: 0.9, rate: 1.1 }); if (hit(D.jump + D.leap)) { this.sounds.push({ k: 'part-light', gain: 0.9, rate: 0.75 }, { k: 'stomp', gain: 0.6, rate: 1.5 }); this.shake = 0.7; }
    if (hit(D.boost[0])) this.sounds.push({ k: 'boost-start', gain: 0.9, rate: 1 });
    this.shake = Math.max(0.8 * b, damp(this.shake, 0, 7, dt));
  }
  // 제자리에서 헛도는 뒷바퀴 연기
  _burnout(dt, k) {
    this._ba = (this._ba || 0) + 13 * k * dt;
    const fx = this.world.wreck.fx.main.smoke, v = this.v, c = Math.cos(v.heading), s = Math.sin(v.heading);
    while (this._ba >= 1) {
      this._ba -= 1;
      const sd = Math.random() < 0.5 ? 0.82 : -0.82, b = -1.45 - Math.random() * 0.25, g = 0.8 + Math.random() * 0.12, o = 1.2 + Math.random() * 1.6;
      fx.emit(v.x + b * c - sd * s, this.z + 0.12, -(v.y + b * s + sd * c), -c * o + (Math.random() - 0.5), 0.3 + Math.random() * 0.6, s * o + (Math.random() - 0.5), 0.9 + Math.random() * 0.8, 0.28, 1.3 + Math.random() * 0.8, g, g, g * 1.03, 0.17, -0.02);
    }
  }
  _dust(n) {
    const fx = this.world.wreck.fx.main.smoke, v = this.v;
    for (let i = 0; i < n; i++) { const a = Math.random() * 2 * PI, o = 1 + Math.random() * 1.8, j = 0.9 + Math.random() * 0.15;
      fx.emit(v.x + Math.cos(a) * 0.7, this.z + 0.08, -v.y + Math.sin(a) * 0.7, Math.cos(a) * o, 0.3 + Math.random() * 0.5, Math.sin(a) * o, 0.6 + Math.random() * 0.5, 0.25, 0.9 + Math.random() * 0.5, 0.78 * j, 0.68 * j, 0.55 * j, 0.3, -0.02); }
  }

  // ---------- 카메라·조명 ----------
  // 카메라 → 탈것 방향 (게임 좌표 각): 해가 늘 화면의 같은 자리(STAGE.sun)에 오게 (서킷은 정해 둔 방향 — face)
  get az() { if (this.face !== undefined) return this.face; const s = this.world.sky.uniforms.uSunDir.value; return Math.atan2(-s.z, s.x) - Math.atan((this.nx - STAGE.sun) * Math.tan((STAGE.fov * PI) / 360) * this.world.camera.aspect); }
  _camera(dt) {
    const S = STAGE, W = this.world, F = this.frame, asp = W.camera.aspect, T = Math.tan((S.fov * PI) / 360), d = this.demo, c = this.cam;
    // 보는 크기·높이: 로봇일 땐 키에 맞춰, 말이 뛸 땐 조금 물러나 위를 봄
    let to = S.view[this.kind];
    if (d && d.k === 'classic') { const k = this.robotK = W.classicKit ? W.classicKit.tf.robotK(W.meOut.k || 0) : 0; to = mixV(to, S.view.robot, k); }
    if (d && d.k === 'runner') to = mixV(to, S.view.steal, ease(0.3, 1.0, d.t) * (1 - ease(5.6, 6.2, d.t)));
    if (d && d.k === 'sled') to = mixV(to, S.view.soar, ease(0.6, 1.5, d.t) * (1 - ease(3.8, 4.7, d.t)));
    if (d && d.k === 'rc') to = mixV(to, S.view.giant, ease(0.4, 1.0, d.t) * (1 - ease(3.6, 4.2, d.t)));
    if (d && d.k === 'bike') to = mixV(to, S.view.wheelie, ease(0.4, 0.9, d.t) * (1 - ease(2.9, 3.4, d.t)));
    if (d && d.k === 'horse') to = mixV(to, S.view.jump, ease(0.25, 0.95, d.t) * (1 - ease(2.3, 3.2, d.t)));
    for (const k in to) c[k] = damp(c[k], to[k], 9, dt);
    const nx = 2 * (F.x + F.w / 2) - 1, ny = 1 - 2 * (F.y + F.h / 2);
    // 빈자리에 꽉 차는 거리: 받침대 폭이 들어오고, 받침대 앞 끝 ~ 탈것 꼭대기가 들어오게
    const R = S.r, half = Math.atan(F.h * T), ea = (r) => Math.atan((c.top - c.eye) / r), eb = (r) => Math.atan(c.eye / (r - R));
    let r = R / Math.sin(Math.atan(F.w * S.wide * T * asp)), hi = 60;
    if ((ea(r) + eb(r)) / 2 > half) { for (let i = 0, lo = r; i < 14; i++) { const m = (lo + hi) / 2; if ((ea(m) + eb(m)) / 2 > half) lo = m; else hi = m; } r = hi; }
    this.nx = nx; this.ny = ny; // 탈것을 똑바로 보면서 그림만 옆으로 밀어 둠 (렌즈 이동 — 카메라를 돌리면 받침대가 비스듬히 찌그러져 보임)
    const az = this.az, sh = this.shake, n = (a, b) => Math.sin(W.time * a) * Math.sin(W.time * b);
    const px = this.x - Math.cos(az) * r, py = this.y - Math.sin(az) * r, eye = Math.max(this.z + c.eye, this._gnd(px, py) + 0.7);
    this.pos.set(px, eye + 0.012 * sh * n(61, 37), -py);
    const e0 = eye - this.z, pitch = (Math.atan((c.top - e0) / r) - Math.atan(e0 / (r - R))) / 2; // 꼭대기와 받침대 앞 끝의 가운데를 봄
    this.quat.setFromEuler(this._e.set(pitch + 0.0022 * sh * n(53, 41), az - PI / 2 + 0.002 * sh * n(47, 59), 0));
    this.r = r;
    // 조명: 카메라 왼쪽 위에서, 하늘빛도 조금 세게 · 둘레 불빛과 그늘
    const L = this.light, side = az + 0.75, kx = this.x - Math.cos(side) * 7.5, ky = this.y - Math.sin(side) * 7.5, tall = Math.max(0, c.top - 2.8) / 2;
    this._w.set(kx, this.z + 4.6 + tall * 1.5, -ky); this._w2.set(this.x, this.z + c.top * 0.48, -this.y);
    this.keyPos = this._w; this.keyTo = this._w2; this.keyI = S.key * this.dim * L * (1 + tall * 0.9);
    W.scene.environmentIntensity = 1 + (S.env - 1) * L;
    const gl = (0.25 + 0.75 * L) * (0.3 + 0.7 * this.dim), t = this.tint;
    this.ringMat.color.setRGB((t.r + 0.03) * S.ring * gl, (t.g + 0.03) * S.ring * gl, (t.b + 0.03) * S.ring * gl);
    this.glow.material.color.setRGB(t.r * 0.16 * gl, t.g * 0.16 * gl, t.b * 0.16 * gl);
    const on = Math.round(this.ringN * this.gauge), per = this.ring.geometry.userData.per;
    this.ring.geometry.setDrawRange(0, on * per); this.ringBack.geometry.setDrawRange(on * per, (this.ringN - on) * per);
    this.turn.rotation.y = this.v.heading - PI / 2;
    const up = this.prop && this.prop.visible ? 0 : this.v.z - this.z, k = 1 / (1 + up * 0.5), rk = d && d.k === 'classic' ? this.robotK || 0 : 0, car = this.kind !== 'horse' && this.kind !== 'bike', prop = !!(this.prop && this.prop.visible), rc = this.kind === 'rc' ? 0.3 * (W.meOut && W.meOut.rc ? Math.min(3.9, W.meOut.big) : 1) : this.kind === 'runner' && !prop ? 0.26 : 1;
    const tx = car ? this.shCar : this.shHorse; if (this.shade.material.map !== tx) { this.shade.material.map = tx; this.shade.material.needsUpdate = true; }
    this.shade.scale.set((car ? 2.9 : 1.7) * (2 - k) * rc, (car ? 5.6 - 2.4 * rk : 3.7) * (2 - k) * rc * 0.95, 1); this.shade.material.opacity = 0.92 * k * k;
    const hz = W.post.haze.uniforms; // 부스트: 탈것 둘레로 배경이 흐름
    hz.uBlur.value = this.blur; hz.uBlurC.value.set(F.x + F.w / 2, 1 - (F.y + F.h / 2)); hz.uBlurIn.value = 0.2;
  }
}
const mixV = (a, b, k) => { const o = {}; for (const n in a) o[n] = a[n] + (b[n] - a[n]) * k; return o; };

// 둘레 띠: 윗면 바깥 테 5cm + 옆면 위 4cm (앞에서 시계 방향 순서 → 앞에서부터 잘라 그리면 게이지)
function ringBand(R, n) {
  const p = [], idx = [], r0 = R - 0.06, r1 = R + 0.004;
  for (let i = 0; i <= n; i++) { const a = -PI / 2 + (i / n) * 2 * PI, c = Math.cos(a), s = Math.sin(a); p.push(c * r0, 0, s * r0, c * r1, 0, s * r1, c * r1, -0.05, s * r1); }
  for (let i = 0; i < n; i++) { const a = i * 3, b = a + 3; idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.userData.per = 12;
  return g;
}
// 탈것 밑 그늘 그림 (위 = 앞): 차 = 둥근 네모 + 바퀴 자리 진하게, 말 = 옅은 몸통 + 발굽 넷
function shadowTex(horse) {
  const W = 96, H = 192, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), im = x.createImageData(W, H), len = horse ? 3.7 : 5.6, wid = horse ? 1.7 : 2.9; // 그림 한 장의 크기 (m)
  const hw = horse ? 0.24 : 0.82, hl = horse ? 0.95 : 2.05, rad = horse ? 0.22 : 0.4, soft = horse ? 0.55 : 0.5;
  const feet = horse ? [[0.17, -0.72], [-0.17, -0.72], [0.17, 0.72], [-0.17, 0.72]] : [[0.8, -1.28], [-0.8, -1.28], [0.8, 1.4], [-0.8, 1.4]], fr = horse ? 0.2 : 0.36;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const px = ((i + 0.5) / W - 0.5) * wid, py = ((j + 0.5) / H - 0.5) * len;
    const qx = Math.max(Math.abs(px) - hw + rad, 0), qy = Math.max(Math.abs(py) - hl + rad, 0), d = Math.hypot(qx, qy) - rad; // 둥근 네모까지 거리
    let a = (1 - ease(-0.25, soft, d)) * (horse ? 0.55 : 0.88);
    for (const [fx, fy] of feet) { const e = Math.hypot(px - fx, (py - fy) * (horse ? 1 : 0.8)); a = 1 - (1 - a) * (1 - 0.8 * (1 - ease(0.05, fr, e))); }
    const o = (j * W + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = 255 * a;
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.premultiplyAlpha = false;
  return t;
}
// 받침대 윗면: 엔진 회전수 계기판 (눈금 0~9, 8부터 빨간 구간)
function dial(n) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), R = n / 2, g = x.createRadialGradient(R, R, 0, R, R, R);
  g.addColorStop(0, '#26282e'); g.addColorStop(0.7, '#1b1c21'); g.addColorStop(1, '#121317');
  x.fillStyle = g; x.fillRect(0, 0, n, n); x.translate(R, R);
  const A0 = PI * 0.75, A1 = PI * 2.25, at = (k) => A0 + ((A1 - A0) * k) / 9, line = (a, r0, r1, w, col) => { x.strokeStyle = col; x.lineWidth = w * n; x.beginPath(); x.moveTo(Math.cos(a) * r0 * R, Math.sin(a) * r0 * R); x.lineTo(Math.cos(a) * r1 * R, Math.sin(a) * r1 * R); x.stroke(); };
  x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 0.003 * n; x.beginPath(); x.arc(0, 0, 0.9 * R, A0, at(8)); x.stroke();
  x.strokeStyle = '#e0202a'; x.lineWidth = 0.014 * n; x.beginPath(); x.arc(0, 0, 0.885 * R, at(8), A1); x.stroke();
  for (let i = 0; i <= 45; i++) { const k = i / 5, big = i % 5 === 0; line(at(k), big ? 0.78 : 0.84, 0.9, big ? 0.008 : 0.004, k >= 8 ? '#ff4049' : big ? '#fff' : 'rgba(255,255,255,.6)'); }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `italic 800 ${0.062 * n}px "Saira Condensed", sans-serif`;
  for (let k = 0; k <= 9; k++) { const a = at(k); x.save(); x.translate(Math.cos(a) * 0.68 * R, Math.sin(a) * 0.68 * R); x.fillStyle = k >= 8 ? '#ff4049' : '#e9eaed'; x.fillText(String(k), 0, 0); x.restore(); }
  return c;
}
