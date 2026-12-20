// 시상대 (v0.115 사용자 결정 '3D 시상대' — 자리 '노을 해변', 서킷은 해 진 뒤 출발선): 점수 발표가 끝나면 1~3위가 시상대에 섬
//   로봇은 변신해서 춤추고(js/classic/dance.js), 말은 앞발을 들고 기수가 손을 흔들고(js/horse/motion.js rear), 스포츠카는 부릉거리며 앞을 들썩임. 폭죽·꽃가루는 main.js가 부름
//   칸 앞면 = 등수 · 이름 · 별명. 카메라는 왼쪽 순위판을 뺀 빈자리(frame)에 세 칸이 꽉 차게 스스로 맞춤 (js/pick/stage.js와 같은 법)
import * as THREE from 'three';
import { Damage } from '../damage.js';
import { lightAt } from '../env/daytime.js';
import { BPM } from '../classic/dance.js';

const PI = Math.PI;
// 전부 임시값
export const PODIUM = {
  w: 4.1, d: 5.3, h: [1.75, 1.25, 0.85], // 한 칸의 폭·깊이(m), 1·2·3위 높이
  order: [1, 0, 2], // 화면 왼쪽부터 2위 · 1위 · 3위
  yaw: [-0.34, 0.42, -0.42], // 1·2·3위가 비스듬히 선 각 (옆 칸은 가운데 쪽을 봄)
  fov: 30, eye: 2.5, top: { sport: 1.35, classic: 4.9, horse: 2.95, rc: 2.35, runner: 2.35, sled: 3.3, bike: 2.3, bit: 1.5, dance: 4.05 }, // (dance: 두 발로 선 말)
  // (위 줄: 세로 시야, 카메라 높이(바닥 위 m), 탈것마다 꼭대기 높이)
  sun: 0.02, key: 1000, // 해가 보일 화면 자리 (−1 왼쪽 끝 ~ 1 오른쪽 끝), 조명 세기
  medal: ['#ffcf1a', '#dfe4ea', '#e79a63'], // 금·은·동 (등수 숫자)
  robot: 0.9, // 이만큼 뒤 변신 시작 (초)
  horse: { every: 5.4, up: [0.9, 1.5], down: [3.2, 3.75] }, // 앞발 들기: 주기, 드는 때, 내리는 때 (초)
  car: { every: 3.6, at: 1.0, hold: 1.15 }, // 부릉: 주기, 시작, 길이 (초)
  conf: [[0.95, 0.18, 0.24], [1, 0.78, 0.12], [0.18, 0.55, 1], [0.2, 0.85, 0.4], [1, 1, 1], [0.85, 0.3, 0.95]], // 꽃가루 색
};
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const BEACH = { x: -150, y: -121 }; // 해안: 모래가 거의 평평한 물가
export class Podium {
  constructor(world, map) {
    this.world = world; this.on = false; this.podium = true; // (podium: scene.js _pickCam이 남의 기수도 자세히)
    const tr = world.track, S = map === 'coast' ? BEACH : null; this.noShade = true; // (noShade: 탈것 밑 그늘을 여기서 따로 그림)
    if (S) { this.x = S.x; this.y = S.y; this.tod = 0.47; this.dim = 1; this.em = 1; } else {
      const i = Math.round((tr.length - 40) / tr.seg) % tr.count;
      this.x = tr.x[i]; this.y = tr.y[i]; this.z0 = tr.z[i]; this.face = Math.atan2(tr.ty[i], tr.tx[i]); this.tod = 0.6; this.dim = 0.4; this.em = 0.26; // (em: 스스로 빛나는 것 — 어두운 저녁엔 화면 노출이 커서 그만큼 줄임)
    }
    this.frame = { x: 0.3, y: 0.08, w: 0.67, h: 0.8 };
    this.fov = PODIUM.fov; this.nx = this.ny = 0; this.keyI = 0;
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.keyPos = new THREE.Vector3(); this.keyTo = new THREE.Vector3();
    this._e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.sounds = []; // 이번에 틀 소리 { k, gain, rate } (main.js가 꺼내 감)
  }
  _gnd(x, y) { return Math.max(this.z0 ?? -1e9, this.world.terrain.heightAt(x, y)); }
  // 카메라가 보는 방향 (게임 좌표 각): 해가 화면의 PODIUM.sun 자리에 오게 — 자리가 정해지면 안 바뀜
  _az() {
    if (this.face !== undefined) return this.face;
    const s = lightAt(this.tod).dir;
    return Math.atan2(-s[2], s[0]) - Math.atan((this.nx - PODIUM.sun) * Math.tan((this.fov * PI) / 360) * this.world.camera.aspect);
  }

  // ---------- 켜고 끔 ----------
  // list: 1위부터 [{ k: −1 내 차 | others 번호, kind, lv, name, num, title }] (많아야 셋), nOthers: 남의 차 수
  open(list, nOthers, frame) {
    const W = this.world;
    this.close();
    this.on = true; this.t = 0; this.frame = frame; this.list = list;
    W.setTime(this.tod, true); W.pick = this; W.lobbySun(true); W._hNow = -1;
    this._env = W.scene.environmentIntensity; this._ang = W.headlight.angle; W.headlight.angle = 0.62; W.headlight.penumbra = 0.9;
    this.nx = 2 * (frame.x + frame.w / 2) - 1;
    this.warm = 3; this.cfT = 0.35; this.cfN = 0;
    this.views = Array.from({ length: nOthers }, () => ({ ...blank(), hide: true, x: this.x, y: this.y, z: -200 }));
    this.me = null;
    for (const r of list) { r.v = { ...blank(), hide: false }; if (r.k < 0) this.me = r.v; else this.views[r.k] = r.v; }
    this.az = this._az(); this._build(); this._camera(0, true);
    W.post.snap();
  }
  close() {
    const W = this.world;
    if (!this.on) return;
    this.on = false;
    if (this.g) { W.scene.remove(this.g); this.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const m of [].concat(o.material)) { if (m.map) m.map.dispose(); m.dispose(); } }); this.g = null; }
    W.pick = null; W.lobbySun(false); W._hNow = -1; W._camYaw = undefined;
    W.scene.environmentIntensity = this._env; W.headlight.angle = this._ang; W.headlight.penumbra = 0.65;
    W._envJump = true; W.camera.clearViewOffset(); W.resize(); W.post.snap();
  }

  // 칸 자리: 화면 오른쪽(+) 방향으로 lat m, 카메라 반대쪽으로 dep m
  _at(lat, dep = 0) { const c = Math.cos(this.az), s = Math.sin(this.az); return [this.x + c * dep + s * lat, this.y + s * dep - c * lat]; }
  _build() {
    const P = PODIUM, g = (this.g = new THREE.Group()), W = this.world, n = this.list.length;
    // 바닥: 세 칸 밑에서 가장 높은 땅
    let z = -1e9;
    for (let a = -1.5; a <= 1.5; a += 0.5) for (const d of [-0.5, 0, 0.5]) { const [x, y] = this._at(a * P.w, d * P.d); z = Math.max(z, this._gnd(x, y)); }
    this.z = z + 0.04;
    const body = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.5, metalness: 0.2 }), topM = new THREE.MeshStandardMaterial({ color: 0x24262c, roughness: 0.62, metalness: 0.1 });
    for (let i = 0; i < n; i++) {
      const r = this.list[i], slot = P.order.indexOf(i) - 1, h = P.h[i], deep = 2.2, box = new THREE.Group(); // (deep: 모래 속으로)
      const b = new THREE.Mesh(new THREE.BoxGeometry(P.w - 0.06, h + deep, P.d), body); b.position.y = (h - deep) / 2 - 0.03;
      const t = new THREE.Mesh(new THREE.BoxGeometry(P.w - 0.06, 0.06, P.d), topM); t.position.y = h - 0.03;
      b.castShadow = b.receiveShadow = t.receiveShadow = true;
      const c = new THREE.Color(r.lv.base), q = 1 / Math.max(c.r, c.g, c.b); c.multiplyScalar(q); // 자리 색 (가장 밝은 성분 1로)
      const E = this.em, lit = new THREE.MeshBasicMaterial({ color: new THREE.Color((c.r + 0.03) * 0.95 * E, (c.g + 0.03) * 0.95 * E, (c.b + 0.03) * 0.95 * E) });
      const front = new THREE.Mesh(new THREE.BoxGeometry(P.w - 0.02, 0.07, 0.05), lit); front.position.set(0, h - 0.02, P.d / 2);
      box.add(b, t, front);
      for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, P.d), lit); e.position.set((s * (P.w - 0.04)) / 2, h - 0.02, 0); box.add(e); }
      const pw = P.w - 0.3, ph = h - 0.2, tex = panel(r, i, pw / ph), pm = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.75 * E, 0.75 * E, 0.75 * E) });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), pm); p.position.set(0, h / 2 - 0.03, P.d / 2 + 0.012);
      box.add(p);
      // 그룹 좌표: 앞면(+z)이 카메라 쪽
      const [x, y] = this._at(slot * P.w);
      box.position.set(x, this.z, -y); box.rotation.y = Math.atan2(-Math.cos(this.az), Math.sin(this.az));
      g.add(box);
      r.slot = slot; r.x = x; r.y = y; r.z = this.z + h; r.yaw = this.az + PI + P.yaw[i];
      Object.assign(r.v, { x, y, z: r.z, heading: r.yaw });
      // 탈것 밑 그늘
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blob(), color: 0x000000, transparent: true, depthWrite: false, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      sh.rotation.set(-PI / 2, 0, r.yaw - PI / 2); sh.position.set(x, r.z + 0.012, -y); sh.renderOrder = 1;
      r.shade = sh; g.add(sh);
    }
    W.scene.add(g);
    this.mid = { x: this.x, y: this.y, z: this.z + 1.5, heading: this.az, pitch: 0, roll: 0 };
  }

  // ---------- 매 프레임 → { car, others, watch, me } (scene.js update에 넣을 것) ----------
  tick(dt, still = false) {
    const W = this.world;
    if (this.warm > 0) { this.warm--; W.post.snap(); } else this.t += dt;
    const t = this.t;
    if (t > this.cfT && this.cfN < 6) { this.confetti(this.cfN ? 60 : 240); this.cfN++; this.cfT = t + 5; } // 꽃가루: 처음에 크게, 그 뒤 5초마다 조금
    this.list.forEach((r, i) => { r.kind === 'classic' ? this._robot(r, t - i * 0.12, dt) : r.kind === 'runner' ? this._runner(r, t, i) : r.kind === 'rc' ? this._rc(r, t - i * 0.4, dt, still) : r.kind === 'sled' ? this._sled(r, t - i * 0.4, i, still) : r.kind === 'bike' ? this._bike(r, t - i * 0.5, i, still) : r.kind === 'bit' ? this._bit(r, t - i * 0.6, i, still) : r.kind === 'horse' ? (i === 0 && !still ? this._horseDance(r, t) : this._horse(r, t - i * 0.5, dt, still)) : this._car(r, t - i * 0.7, dt, still); });
    for (const r of this.list) { // 그늘: 뜨면 옅고 넓게
      const up = Math.max(0, r.v.z - r.z), k = 1 / (1 + up), rob = r.kind === 'classic' && r.v.robot, sm = r.kind === 'rc' ? 0.32 : r.kind === 'runner' ? 0.28 : 1;
      r.shade.scale.set((r.kind === 'horse' || r.kind === 'sled' || r.kind === 'bike' ? 1.5 : 2.7) * (2 - k) * sm, (r.kind === 'horse' || r.kind === 'bike' ? 3.2 : rob ? 2.6 : 5) * (2 - k) * sm, 1); r.shade.material.opacity = 0.75 * k; r.shade.rotation.z = r.v.heading - PI / 2;
    }
    this._camera(dt, still);
    const me = this.me, lead = this.list.find((r) => r.k >= 0);
    return { car: me || lead.v, others: this.views, watch: me ? -1 : lead.k, me };
  }
  _hit(r, n) { const was = r.n ?? -1; r.n = n; return n !== was; } // 새 주기가 시작됨
  // 로봇: 차로 섰다가 변신 → 춤 (네 동작마다 한 번 뛰어올라 한 바퀴)
  _robot(r, t) {
    const v = r.v, R = PODIUM.robot, was = v.robot;
    v.robot = t > R;
    if (v.robot && !was) this.sounds.push({ k: 'transform', gain: 0.8, rate: 1 });
    const d = t - R - 1.45, B = 60 / BPM, loop = 16 * B;
    v.dance = d > 0 ? d : null;
    if (d > 0) { // 열여섯 박마다 마지막 두 박: 뛰어올라 한 바퀴
      const u = d % loop, a = (u - (loop - 2 * B)) / (1.6 * B);
      const k = a > 0 && a < 1 ? a : 0;
      v.heading = r.yaw + (k ? 2 * PI * ease(0, 1, k) : 0); v.z = r.z + (k ? 1.1 * Math.sin(PI * k) : 0);
      if (k && !r.hop) { r.hop = true; } else if (!k && r.hop) { r.hop = false; this.sounds.push({ k: 'robot-step', gain: 1, rate: 0.9 }); this._dust(v, 14, 1); }
    }
  }
  // (v0.132 사용자 요청 "말 이기면 춤추게 사람처럼") 1등 한 말: 한 번 울고 벌떡 서서 춤 (js/horse/hdance.js), 32박마다 폴짝 뛰어 한 바퀴
  _horseDance(r, t) {
    const v = r.v, T = t - PODIUM.robot, B = 60 / BPM, loop = 32 * B;
    v.dance = Math.max(0, T); // (처음부터 기수는 옆에 서 있음)
    if (T > 0.35 && this._hit(r, 0)) this.sounds.push({ k: 'horse-neigh', gain: 0.9, rate: 1 });
    const d = T - 1.5; if (d < 0) return;
    const u = d % loop, a = (u - (loop - 2 * B)) / (1.6 * B), k = a > 0 && a < 1 ? a : 0;
    v.heading = r.yaw + (k ? 2 * PI * ease(0, 1, k) : 0); v.z = r.z + (k ? 0.7 * Math.sin(PI * k) : 0); v.spin = v.heading - r.yaw; v.lift = v.z - r.z; // (옆에 선 기수는 같이 안 돎)
    if (r.hop && !k) { this.sounds.push({ k: 'horse-step', gain: 1, rate: 0.85 }); this._dust(v, 12, 0.6); } r.hop = !!k;
    const n = Math.floor(d / B); if (n !== r.bt) { r.bt = n; if (!k) this.sounds.push({ k: n % 2 ? 'horse-step-b' : 'horse-step', gain: 0.45, rate: 1.05 }); } // (박마다 발굽 소리)
  }
  // 말: 주기마다 앞발을 들고 섬 + 기수가 손을 흔듦
  _horse(r, t, dt, still) {
    const v = r.v, H = PODIUM.horse;
    if (t < 0) return;
    const u = t % H.every, up = still ? 0 : ease(...H.up, u) * (1 - ease(...H.down, u)), n = Math.floor(t / H.every);
    if (u > H.up[0] - 0.05 && this._hit(r, n) && !still) this.sounds.push({ k: 'horse-neigh', gain: n ? 0.55 : 0.9, rate: 0.95 + Math.random() * 0.1 });
    if (r.rear > 0.12 && up <= 0.12) { this.sounds.push({ k: 'horse-step', gain: 1, rate: 0.9 }, { k: 'horse-step-b', gain: 1, rate: 0.82 }); this._dust(v, 12, 0.7); }
    r.rear = up;
    v.rear = up; v.paw = t; v.cheer = ease(0.2, 0.7, t) * (0.35 + 0.65 * Math.max(up, ease(3.6, 4, u) * (1 - ease(4.9, 5.3, u))));
  }
  // (v0.133) 마라토너: 1등은 춤, 2·3등은 박수
  _runner(r, t, i) { r.v.dance = Math.max(0, t - 0.4); r.v.rank = i; }
  // (v0.142) 썰매: 레이서가 손을 흔들고, 1등은 둥실 떠올랐다 내려앉기를 되풀이
  _sled(r, t, i, still) {
    if (t < 0) return; const v = r.v, u = (t % 6.5) - 1.4, k = i || still || u < 0 ? 0 : ease(0, 1, u) * (1 - ease(2.8, 3.8, u));
    if (!i && u > 0 && this._hit(r, Math.floor(t / 6.5))) this.sounds.push({ k: 'bells-up', gain: 0.8, rate: 1 });
    v.sky = k; v.wu = 9 * k; v.z = r.z + 1.2 * k; v.shine = 1; v.cheer = ease(0.2, 0.7, t) * (i ? 0.5 + 0.5 * (Math.sin(t * 1.3) > 0 ? 1 : 0.4) : 1);
  }
  // 오토바이: 부릉거리며 앞바퀴를 들었다 놓고(1등은 더 높이), 레이서가 손을 흔듦
  _bike(r, t, i, still) {
    if (t < 0) return; const v = r.v, u = (t % 3.8) - 1, on = u > 0 && u < 1.2, k = on ? Math.sin(PI * Math.min(1, u / 1.2)) : 0;
    if (on && this._hit(r, Math.floor(t / 3.8))) this.sounds.push({ k: 'boost-start', gain: 0.45, rate: 1.35 });
    v.rear = still ? 0 : k * (i ? 0.22 : 0.5); v.rpm = 1500 + 6500 * k; v.inGas = on ? 1 : 0; v.cheer = ease(0.2, 0.7, t) * (1 - k);
  }
  // (v0.163) 8비트: 조각으로 흩어졌다 반 바퀴 돌아선 모습으로 다시 쌓임 (1등은 공중에서), 운전자는 고개를 까딱까딱
  _bit(r, t, i, still) {
    if (t < 0) return; const v = r.v, E = 3.4, u = t % E, n = Math.floor(t / E), g = 0.34; v.cheer = 1; v.gl = !still && u > 1 && u < 1 + g;
    if (!still && u > 1 + g * 0.5) v.heading = r.yaw + Math.PI * (n + 1); else if (!still) v.heading = r.yaw + Math.PI * n; const k = (u - 1) / 0.7; v.z = r.z + (!i && !still && k > 0 && k < 1 ? 1.1 * 4 * k * (1 - k) : 0);
    if (!still && this._hit(r, u > 1 ? n : n - 1) && u > 1) this.sounds.push({ k: 'bit-back', gain: 0.5, rate: 1 });
  }
  // (v0.131) RC카: 주인이 조종기를 번쩍 들고 환호, RC카는 제자리에서 폴짝 뛰어 한 바퀴
  _rc(r, t, dt, still) {
    const v = r.v; if (t < 0) return;
    v.cheer = ease(0.2, 0.6, t) * (0.25 + 0.75 * (t % 4 < 2.6 ? 1 : 0)); v.inGas = v.cheer;
    const u = t % 4 - 0.8, a = still ? 0 : Math.min(1, Math.max(0, u / 0.75)), k = a > 0 && a < 1 ? a : 0;
    v.z = r.z + (k ? 0.75 * 4 * k * (1 - k) : 0); v.heading = r.yaw + 2 * PI * ease(0, 1, a); v.wu = 12 * Math.max(0, 1 - Math.abs(u - 0.4)); v.delta = 0.4 * Math.sin(t * 3);
    if (u > 0 && this._hit(r, Math.floor(t / 4)) && !still) this.sounds.push({ k: 'rc-on', gain: 0.6, rate: 1.1 });
    if (r.hopK && !k) this._dust(v, 8, 0.3); r.hopK = k;
  }
  // 스포츠카: 부릉 — 앞이 들썩이고 배기 불꽃
  _car(r, t, dt, still) {
    const v = r.v, C = PODIUM.car;
    if (t < 0) return;
    const u = (t % C.every) - C.at, on = u > 0 && u < C.hold, k = on ? Math.sin(PI * Math.min(1, u / C.hold)) : 0;
    if (on && this._hit(r, Math.floor(t / C.every))) this.sounds.push({ k: 'boost-start', gain: 0.5, rate: 1.1 });
    v.boost = on; v.gear = 1; v.inGas = on ? 1 : 0; v.rpm = 1200 + 6800 * k;
    const p = still ? 0 : 0.085 * Math.max(0, k) * Math.abs(Math.sin(u * 9)) + 0.0016 * k * Math.sin(t * 95);
    v.pitch = p; v.z = r.z + 1.3 * Math.sin(p);
  }
  _dust(v, n, wide) {
    const fx = this.world.wreck.fx.main.smoke;
    for (let i = 0; i < n; i++) { const a = Math.random() * 2 * PI, o = 0.8 + Math.random() * 1.4, j = 0.85 + Math.random() * 0.15;
      fx.emit(v.x + Math.cos(a) * wide, v.z + 0.08, -v.y + Math.sin(a) * wide, Math.cos(a) * o, 0.3 + Math.random() * 0.4, Math.sin(a) * o, 0.5 + Math.random() * 0.4, 0.2, 0.8, 0.7 * j, 0.66 * j, 0.62 * j, 0.22, -0.02); }
  }
  // 꽃가루: 시상대 양쪽 대포 + 위에서 흩날림
  confetti(n = 220) {
    if (!this.on) return;
    const cf = this.world.wreck.fx.main.conf, R = (a, b) => a + Math.random() * (b - a), c = Math.cos(this.az), s = Math.sin(this.az);
    for (let i = 0; i < n; i++) {
      const col = PODIUM.conf[(Math.random() * PODIUM.conf.length) | 0], side = i % 2 ? 1 : -1, can = i % 3 !== 0;
      const lat = can ? side * 1.62 * PODIUM.w : R(-7, 7), [x, y] = this._at(lat, can ? -1.5 : R(-3, 2)), z = can ? this.z + 0.6 : this.z + R(6.5, 8.5);
      const sp = can ? -side * R(1.5, 6.5) : R(-1, 1), dp = R(-1.5, 1.5), vz = can ? R(7, 12) : R(-0.5, 0.6); // (가운데 쪽 위로)
      cf.emit(x, z, -y, s * sp + c * dp, vz, -(-c * sp + s * dp), R(4.5, 7), 0.2, 0.28, col[0] * this.em, col[1] * this.em, col[2] * this.em, 1, 0.3, this.z - 0.3);
    }
  }

  // ---------- 카메라·조명 ----------
  _camera(dt, still) {
    const P = PODIUM, W = this.world, F = this.frame, asp = W.camera.aspect, T = Math.tan((P.fov * PI) / 360), t = this.t;
    this.nx = 2 * (F.x + F.w / 2) - 1; this.ny = 1 - 2 * (F.y + F.h / 2);
    const n = this.list.length, wide = (n > 2 ? 3 : n) * P.w + 0.7, top = Math.max(...this.list.map((r, i) => P.h[i] + P.top[r.kind === 'horse' && i === 0 ? 'dance' : r.kind])) + 0.25;
    const half = Math.atan(F.h * T), R = P.d / 2, ea = (r) => Math.atan((top - P.eye) / r), eb = (r) => Math.atan(P.eye / (r - R));
    let r = wide / 2 / (F.w * T * asp) + R, hi = 90;
    if ((ea(r) + eb(r)) / 2 > half) { for (let i = 0, lo = r; i < 14; i++) { const m = (lo + hi) / 2; if ((ea(m) + eb(m)) / 2 > half) lo = m; else hi = m; } r = hi; }
    const inn = still ? 1 : ease(0, 2.4, t), rr = r * (1 + 0.2 * (1 - inn)), az = this.az + (still ? 0 : 0.035 * Math.sin(t * 0.32) * inn); // 멀리서 다가온 뒤 아주 천천히 좌우로
    const px = this.x - Math.cos(az) * rr, py = this.y - Math.sin(az) * rr, eye = Math.max(this.z + P.eye + 1.2 * (1 - inn), this._gnd(px, py) + 0.8), e0 = eye - this.z;
    this.pos.set(px, eye, -py);
    const pitch = (Math.atan((top - e0) / rr) - Math.atan(e0 / (rr - R))) / 2;
    this.quat.setFromEuler(this._e.set(pitch, az - PI / 2, 0));
    const k = this.warm > 0 ? 1 : ease(0, 0.6, t), sd = az + 0.6;
    this.keyPos.set(this.x - Math.cos(sd) * 15, this.z + 8.5, -(this.y - Math.sin(sd) * 15)); this.keyTo.set(this.x, this.z + 2.2, -this.y);
    this.keyI = P.key * this.dim * k;
    W.scene.environmentIntensity = 1 + 0.56 * k;
  }
}

const blank = () => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, u: 0, v: 0, wu: 0, delta: 0, accLat: 0, accLong: 0, dmg: new Damage(), gone: false, out: false, offmap: false, wc: null,
  inGas: 0, inBrk: 0, hint: -1, d: 0, gear: 1, rpm: 0, boost: false, pen: false, robot: false, down: false, air: false, hb: false, off: false, drift: false, brk: 0, dance: null, rear: 0, paw: 0, cheer: 0 });

// 칸 앞면 그림: 큰 등수 · 이름 · 별명
function panel(r, i, ratio) {
  const W = 1024, H = Math.round(W / ratio), c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), fit = (s, font, max) => { let z = font.z; do { x.font = font.f(z); z *= 0.94; } while (x.measureText(s).width > max && z > 12); };
  x.fillStyle = '#0d0d0d'; x.fillRect(0, 0, W, H);
  x.fillStyle = PODIUM.medal[i]; x.textBaseline = 'middle';
  x.font = `900 ${H * 0.86}px "Steer Wide", sans-serif`; const nw = x.measureText(String(i + 1)).width;
  x.fillText(String(i + 1), W * 0.06, H * 0.54);
  const x0 = W * 0.06 + nw + W * 0.07, max = W - x0 - W * 0.05, t = r.title || {}, two = !!t.name;
  x.fillStyle = '#fff'; fit(r.name, { z: H * (two ? 0.4 : 0.5), f: (z) => `400 ${z}px "Steer Black", "Steer Gothic", sans-serif` }, max); x.fillText(r.name, x0, H * (two ? 0.34 : 0.52));
  if (two) { x.fillStyle = '#ffc400'; fit(t.name, { z: H * 0.24, f: (z) => `700 ${z}px "Steer Gothic", sans-serif` }, max); x.fillText(t.name, x0, H * 0.73); }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  return tx;
}
// 탈것 밑 부드러운 그늘
function blob() {
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, n, n);
  return new THREE.CanvasTexture(c);
}
