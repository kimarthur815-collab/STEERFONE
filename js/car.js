// 아케이드 자동차 물리 (순수 JS, 테스트 가능)
// - 뒷바퀴 굴림 자전거 모델 + 단순 타이어(미끄러질수록 힘이 포화) → 나중에 드리프트 모드도 같은 물리
// - 페달은 0~1 (폰·키보드는 0 아니면 1, AI는 중간값도 씀), 변속은 자동 또는 수동(아케이드: 클러치·시동 꺼짐 없음)
// - 오르막·내리막: 도로 높이를 따라가고 경사만큼 중력이 앞뒤로 작용
// 평면 좌표(X 동쪽, Y 북쪽), heading은 반시계 +. 차 기준: u = 앞 속도, v = 왼쪽 속도, r = 반시계 회전 속도

import { Damage, DMG, spark } from './damage.js';
import { Tumble, TUMBLE } from './tumble.js';

const D2R = Math.PI / 180;
const G = 9.81;

// 전부 임시값 (조작감 보고 바꿀 것)
export const CAR = {
  mass: 1350, // kg
  a: 1.2, // 무게중심 → 앞바퀴 축 (m)
  b: 1.4, // 무게중심 → 뒷바퀴 축 (m)
  yawInertia: 2000, // kg·m²
  halfLength: 2.25, halfWidth: 0.95, // 벽 충돌용 차 크기 (m)
  wheelRadius: 0.33,
  gears: [3.3, 2.25, 1.68, 1.32, 1.08, 0.89], // 1~6단
  reverseRatio: 3.2,
  finalDrive: 3.7,
  efficiency: 0.9,
  idleRpm: 900, launchRpm: 3500, redline: 7500,
  shiftUpRpm: 7000, shiftDownRpm: 3300, // 자동 변속 기준
  shiftTime: 0.18, // 변속하는 동안 힘 끊김 (s)
  reverseDelay: 0.35, // 자동: 멈춘 채 브레이크를 이만큼 밟고 있으면 후진 (s)
  manualRSpeed: 1.5, // 수동: 1단↔R은 이보다 느릴 때만 (m/s, 약 5km/h)
  peakTorque: 520, // N·m
  engineBrake: 1400, // 가속을 떼면 엔진 브레이크 (N, 레드라인일 때)
  brakeForce: 15500, // N (ABS 있다고 침)
  brakeFront: 0.65, // 앞바퀴 제동 비율
  drag: 0.6, // 공기 저항 N/(m/s)² → 최고 속도 약 260km/h
  rolling: 8, // 굴림 저항 N/(m/s)
  mu: 1.35, // 도로 마찰
  rearGrip: 1.2, // 뒷바퀴 마찰 배율 (1보다 크면 잘 안 돎)
  offGrip: 0.6, // 도로 밖 마찰 배율
  offDrag: 900, // 도로 밖 추가 저항 (N, 달릴 때)
  peakSlipFront: 0.12, peakSlipRear: 0.11, // 타이어 힘이 최대가 되는 미끄럼 각 (rad)
  tireShape: 1.2, // 클수록 한계 넘으면 힘이 더 빠짐 (드리프트 쉬워짐)
  tractionShare: 0.95, // 굴리는 힘 최대 = 뒷바퀴 마찰 × 이 값
  frictionCircle: 0.25, // 가속·제동할 때 옆 접지가 줄어드는 정도 (0 = 안 줄어듦)
  assist: 6, // 아케이드 자세 보조: 차가 핸들보다 더 돌면 되돌리는 세기 (1/s, 0 = 끔)
  assistSlip: 4, // 뒤가 이 각도(도) 넘게 미끄러지면 보조 시작
  downforce: 2.6, // 빠를수록 눌러 주는 힘 N/(m/s)² → 접지가 시속 100km 약 1.15배, 200km 약 1.6배
  downforceFront: 0.45, // 그중 앞바퀴 몫
  maxSteer: 32, // 앞바퀴 최대 각 (도, 저속)
  // 빠를 때 앞바퀴 최대 각 = 그 속도에서 타이어 한계로 도는 각 → 폰을 끝까지 돌릴 때까지 조금씩 더 돎
  steerLimitSlip: 3, // 한계에서 앞·뒤 미끄럼 각 차이 (도)
  steerRate: 6, // 앞바퀴 도는 속도 한계 (rad/s)
  lowSpeed: 3, // 이보다 느리면 타이어 계산을 부드럽게 (m/s)
  // v0.025 브레이크 손맛 (사용자 결정: ABS 없음 — 내 차만, AI는 ABS): 페달이 0.3초에 걸쳐 들어가고, 앞바퀴에 걸린 힘이
  // 앞 접지(속도·다운포스·앞으로 쏠린 무게)보다 크면 앞바퀴가 잠김 → 미끄러지며 덜 서고(85%) 핸들이 거의 안 먹음(25%).
  // 꽉 밟으면 시속 약 95km 밑에서 잠김 → 빠를 땐 꽉, 느려지면 떼었다 밟기. 뒷바퀴는 안 잠기게 나눔 (스핀 방지)
  // (빠를 땐 ABS 차보다 세게 섬: 시속 200→0 약 99m, ABS 차 약 119m)
  brakeManual: 22000, brakeFrontManual: 0.7, brakeRamp: 3.4, cgHeight: 0.4, lockFriction: 0.85, lockLat: 0.25,
  // 슬립스트림 (사용자 결정: 현실처럼 약하게): 앞차 바로 뒤(3~30m, 옆 1.6m 안)에서 공기 저항이 최대 7% 줄어듦 → 최고 속도 약 +4km/h
  draftDrag: 0.07,
  wallBounce: 0.25, wallFriction: 0.35,
  wallSpin: 0.35, // 벽에 부딪혔을 때 차가 도는 정도 (1 = 실제대로, 작을수록 벽을 따라 미끄러짐)
  // v0.038 사용자 요청 "자동차끼리 부딫혀도 부딫힌 느낌이랑 실감이 안나": 차끼리는 더 실제대로 (예전엔 벽처럼 0.35 · 튕김 0.2 · 마찰 0.3)
  carSpin: 0.8, carBounce: 0.3, carFric: 0.5, // 차끼리 부딪힐 때 도는 정도 · 튕김 · 옆으로 긁히는 마찰 (밀려 돌거나 엉덩이를 치면 돎)
  // v0.039 사이드브레이크 (사용자 결정: 가속·브레이크를 같이 누르면): 뒷바퀴가 잠겨 미끄러짐(옆 접지 30%) → 뒤가 돌아 드리프트 시작.
  // 거는 동안 엔진은 끊김(헛돎), 발 브레이크는 안 걸림. 떼면 드리프트 시간(driftHold초, 가속하며 옆으로 미끄러지는 동안 이어짐) 동안
  // 자세 보조를 거의 끄고(10%), 뒷바퀴로 힘을 더 줄 수 있고(115%), 역핸들을 더 꺾을 수 있음(28°)
  hbLock: 0.8, hbLat: 0.45, driftHold: 1.0, driftAssist: 0.1, driftTraction: 1.15, driftSteer: 28, hbMinSpeed: 3,
  driftMax: 38, driftStab: 70000, // 드리프트 각이 이보다 커지면(도) 넘은 만큼 되돌리는 힘 (N·m/rad) — 끝없이 돌아 스핀하지 않게
};

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

export function torqueCurve(p, rpm) {
  const x = clamp(rpm / p.redline, 0, 1.05);
  const f = x <= 0.62 ? 0.55 + 0.45 * Math.sin((x / 0.62) * Math.PI / 2) : 1 - 0.35 * ((x - 0.62) / 0.38) ** 2;
  return p.peakTorque * Math.max(0, f);
}

// 단순 타이어: 미끄럼 각 → 옆 힘 (최대 = 그 바퀴가 버틸 수 있는 힘)
function tire(alpha, cap, peak, shape) {
  const B = Math.tan(Math.PI / (2 * shape)) / peak;
  return cap * Math.sin(shape * Math.atan(B * alpha));
}

export class Car {
  constructor(params = CAR) {
    this.p = params;
    this.dmg = new Damage(); // 손상 (v0.034): 복귀·맵 밖 복귀(reset)로는 안 없어짐 — 새 판에 dmg.reset()
    this.reset(0, 0, 0);
  }

  reset(x, y, heading, z = 0) {
    this.x = x; this.y = y; this.heading = heading; this.z = z;
    this.pitch = 0; // 앞이 들리면 + (rad)
    this.vAlong = 0; // 코스 진행 방향으로의 속도 (거꾸로 가면 −)
    this.u = 0; this.v = 0; this.r = 0;
    this.delta = 0; // 앞바퀴 각 (rad, + = 왼쪽)
    this.gear = 1; // -1 = R, 1~6
    this.manual = this.manual || false; // 수동 변속 (메뉴에서 고름, 리셋해도 유지)
    this.rpm = this.p.idleRpm;
    this.shiftT = 0; this.revHold = 0;
    this.surface = 0; this.hint = -1; this.trackD = 0; this.trackS = 0;
    this.accLong = 0; this.accLat = 0; // 몸으로 느끼는 가속도 (m/s², 카메라 흔들림용)
    this.hit = 0; // 이번 스텝 벽에 부딪힌 세기 (m/s)
    this.abs = this.abs !== false; // ABS (내 차는 false: 잠김 있음)
    this.brakeIn = 0; // ABS 없을 때 실제 페달 (0.3초에 걸쳐 들어감)
    this.lockF = false; // 앞바퀴 잠김 (진동·표시용)
    this.hb = false; this.driftT = 0; this.hbRev = 0; // 사이드브레이크 (v0.039)
    this.draft = 0; // 슬립스트림 세기 0~1 (draftAll이 정함)
    this.roll = 0; // 옆으로 기운 각 (rad, 맵 밖으로 날아갈 때만)
    this.breach = null; // 방금 가드레일을 뚫음 { side, t: 남은 초 }
    this.out = null; // 가드레일을 뚫고 맵 밖: { t: 지난 시간, s: 뚫은 코스 위치, hitCd } (움직임은 this.tumble 강체)
    this.tumble = null;
  }

  get speed() { return Math.hypot(this.u, this.v); }
  get kmh() { return this.speed * 3.6; }
  get gearLabel() { return this.gear === -1 ? 'R' : String(this.gear); }

  ratio() {
    return this.gear === -1 ? this.p.reverseRatio : this.p.gears[this.gear - 1];
  }

  // 수동 변속 한 번: d = +1 올림, −1 내림. 바뀌었으면 true
  // 아케이드: 내리면 엔진이 레드라인을 넘을 단은 무시, 1단에서 내리면 R·R에서 올리면 1단 (거의 멈췄을 때만)
  shift(d) {
    const p = this.p, slow = Math.abs(this.u) < p.manualRSpeed;
    let g = this.gear;
    if (d > 0) g = g === -1 ? (slow ? 1 : g) : Math.min(p.gears.length, g + 1);
    else if (g === 1) g = slow ? -1 : g;
    else if (g > 1) {
      const rpm = (Math.abs(this.u) / p.wheelRadius) * (60 / (2 * Math.PI)) * p.gears[g - 2] * p.finalDrive;
      if (rpm <= p.redline) g--;
    }
    if (g === this.gear) return false;
    this.gear = g;
    this.shiftT = p.shiftTime;
    this.revHold = 0;
    return true;
  }

  // 지금 속도에서 앞바퀴가 꺾일 수 있는 최대 각 (rad): 저속은 maxSteer, 빠르면 타이어 한계로 도는 각
  maxSteerAngle(mu = this.p.mu) {
    const p = this.p, sp = Math.abs(this.u), L = p.a + p.b;
    const aMax = mu * (G + (p.downforce * this.aero() * this.u * this.u) / p.mass);
    const limit = sp > 0.5 ? Math.atan((L * aMax) / (sp * sp)) + p.steerLimitSlip * D2R : Infinity;
    return Math.min(p.maxSteer * D2R, limit);
  }

  // 원하는 앞바퀴 각(rad, + = 왼쪽)을 내려면 줘야 할 조향 입력 (-1..1, + = 오른쪽) — AI용
  steerFor(delta) {
    return clamp(-delta / this.maxSteerAngle(), -1, 1);
  }

  // 손상으로 줄어든 다운포스 (1 = 멀쩡): 앞(스플리터)·뒤(리어 윙) 몫을 합친 것
  aero() {
    const d = this.dmg, f = this.p.downforceFront;
    return d ? f * d.aeroF + (1 - f) * d.aeroR : 1;
  }

  // 도로 가운데로 다시 놓기 (복귀): 지금 위치에서 가장 가까운 중심선, 코스 방향, 멈춘 채
  resetToTrack(track) {
    const q = track.closest(this.x, this.y, this.hint, this.z);
    this.reset(q.cx, q.cy, Math.atan2(q.ty, q.tx), q.z);
    this.hint = q.i;
  }

  // inp: { steer: -1..1 (+ = 오른쪽), gas: 0~1, brake: 0~1, hold: 출발 전·완주 뒤처럼 브레이크로 세워만 둠(후진 안 함) }
  step(dt, inp, track) {
    if (this.out) { this.fly(dt, track); return; }
    const p = this.p;
    const m = p.mass, L = p.a + p.b;
    const sp = Math.abs(this.u);
    this._dt = dt;
    // 손상 (v0.034): 엔진 힘·공기 저항·앞뒤 다운포스. 리타이어면 엔진이 꺼짐
    const dg = this.dmg, dead = !!(dg && dg.dead);
    const pw = dg ? dg.power : 1, dragK = dg ? dg.dragK : 1, aF = dg ? dg.aeroF : 1, aR = dg ? dg.aeroR : 1;

    // --- 노면·높이 ---
    const ch0 = Math.cos(this.heading), sh0 = Math.sin(this.heading);
    let grade = 0;
    if (track) {
      const q = track.closest(this.x, this.y, this.hint, this.z, this._qs || (this._qs = {}));
      this.hint = q.i; this.trackD = q.d; this.trackS = q.s;
      this.surface = track.surface(q.d);
      this.z = q.z;
      grade = q.gz * (ch0 * q.tx + sh0 * q.ty); // 차가 향한 쪽의 기울기 (+ = 오르막)
      this.vAlong = (this.u * ch0 - this.v * sh0) * q.tx + (this.u * sh0 + this.v * ch0) * q.ty;
    }
    this.pitch = Math.atan(grade);
    const off = this.surface === 1;
    const mu = p.mu * (off ? p.offGrip : 1);
    const df0 = p.downforce * this.u * this.u; // 다운포스 (N, 멀쩡할 때)
    const dfF = df0 * p.downforceFront * aF, dfR = df0 * (1 - p.downforceFront) * aR; // 앞·뒤 (윙·스플리터가 떨어지면 줄어듦)
    const df = dfF + dfR;
    const aMax = mu * (G + df / m); // 이 속도에서 옆으로 버틸 수 있는 가속도

    // --- 사이드브레이크·드리프트 (v0.039): 가속 + 브레이크 같이 (자동 후진 바꿔치기 전 원래 페달로) ---
    const rawGas = clamp(+inp.gas || 0, 0, 1), rawBrk = clamp(+inp.brake || 0, 0, 1);
    const hbOn = !dead && !inp.hold && rawGas > 0.5 && rawBrk > 0.5;
    const hb = hbOn && sp > p.hbMinSpeed;
    if (hbOn && !this.hb) { // 당김: 횟수(소리·진동·화면) + 앞이 살짝 숙여짐 (화면 출렁임)
      this.hbPulled = (this.hbPulled || 0) + 1;
      if (sp > p.hbMinSpeed) this.kickL = (this.kickL || 0) - Math.min(2.2, sp * 0.07);
    }
    this.hb = hbOn;
    if (hb) this.driftT = p.driftHold;
    else if (this.driftT > 0) {
      const betaNow = sp > 3 ? Math.abs(Math.atan2(this.v, Math.abs(this.u))) : 0;
      if (rawGas > 0.3 && betaNow > 10 * D2R) this.driftT = Math.max(this.driftT, 0.5); // 가속하며 옆으로 가는 동안 이어짐
      this.driftT = Math.max(0, this.driftT - dt);
    }
    const drift = clamp((this.driftT || 0) / 0.5, 0, 1); // 0 보통 ~ 1 드리프트

    // --- 조향: 폰 끝까지 = 이 속도에서 타이어 한계로 도는 각 (드리프트 중엔 역핸들을 더 꺾을 수 있음) ---
    const steerMax = this.maxSteerAngle(mu) + (Math.max(this.maxSteerAngle(mu), p.driftSteer * D2R) - this.maxSteerAngle(mu)) * drift;
    const target = -clamp(inp.steer || 0, -1, 1) * steerMax;
    const dmax = p.steerRate * dt;
    this.delta += clamp(target - this.delta, -dmax, dmax);

    // --- 페달 의미 (자동 후진일 땐 브레이크 = 뒤로 가속, 가속 = 브레이크. 수동 R은 가속 = 뒤로) ---
    let throttle = dead ? 0 : clamp(+inp.gas || 0, 0, 1), brake = clamp(+inp.brake || 0, 0, 1);
    this.inGas = throttle; this.inBrk = brake; // (v0.036 관전 화면 페달 막대·엔진 소리)
    if (this.manual) {
      // 단은 shift()로만 바뀜
    } else if (this.gear >= 1) {
      if (!inp.hold && sp < 0.5 && brake > 0.5 && throttle < 0.05) {
        this.revHold += dt;
        if (this.revHold >= p.reverseDelay) { this.gear = -1; this.revHold = 0; }
      } else this.revHold = 0;
    } else if (this.gear === -1 && throttle > 0.5 && this.u > -0.5) {
      this.gear = 1;
    }
    if (this.gear === -1 && !this.manual) { const t = throttle; throttle = brake; brake = t; }
    if (hbOn) { this.hbRev = throttle; throttle = 0; brake = 0; } // 사이드: 엔진 끊김(헛돎, 소리·회전수만), 발 브레이크 안 걸림

    // --- 엔진·변속 ---
    const ratio = this.ratio();
    const wheelRpm = (sp / p.wheelRadius) * 60 / (2 * Math.PI);
    const rpmWheels = wheelRpm * ratio * p.finalDrive;
    if (!this.manual && this.gear >= 1 && this.shiftT <= 0) {
      if (rpmWheels > p.shiftUpRpm && this.gear < p.gears.length) { this.gear++; this.shiftT = p.shiftTime; }
      else if (rpmWheels < p.shiftDownRpm && this.gear > 1) { this.gear--; this.shiftT = p.shiftTime; }
    }
    this.shiftT = Math.max(0, this.shiftT - dt);
    const launch = (this.gear === 1 || this.gear === -1) && throttle > 0.05 ? p.launchRpm : p.idleRpm;
    const rpmEff = Math.max(rpmWheels, launch);
    const limiter = rpmWheels >= p.redline;
    const dir = this.gear === -1 ? -1 : 1;
    // 굴리는 힘 (뒷바퀴)
    const Nf = (m * G * p.b) / L + dfF, Nr = (m * G * p.a) / L + dfR;
    const capR = mu * p.rearGrip * Nr, capF = mu * Nf;
    // 뒤가 미끄러지는 각 (아케이드 보조에 씀)
    const beta = sp > 2 ? Math.atan2(this.v, Math.abs(this.u)) : 0;
    const slipOver = Math.max(0, Math.abs(beta) - p.assistSlip * D2R);
    let drive = 0;
    if (throttle > 0 && this.shiftT <= 0 && !limiter) {
      drive = (throttle * pw * torqueCurve(p, rpmEff) * ratio * p.finalDrive * p.efficiency) / p.wheelRadius;
      drive = Math.min(drive, (p.tractionShare + (p.driftTraction - p.tractionShare) * drift) * capR) * dir;
      if (p.assist > 0) drive *= clamp(1 - slipOver / (10 * D2R), 0.3, 1) * (1 - drift) + drift; // 미끄러지면 힘 줄임 (드리프트 중엔 안 줄임)
    }
    const sgnU = this.u > 0.05 ? 1 : this.u < -0.05 ? -1 : 0;
    const eb = -sgnU * (1 - throttle) * p.engineBrake * clamp(rpmWheels / p.redline, 0, 1);
    let brakeFf, brakeFr;
    this.lockF = false;
    if (this.abs) {
      brakeFf = -sgnU * brake * p.brakeForce * p.brakeFront;
      brakeFr = -sgnU * brake * p.brakeForce * (1 - p.brakeFront);
    } else {
      // ABS 없음: 페달이 서서히 들어가고(떼면 바로), 앞바퀴는 접지를 넘으면 잠김, 뒷바퀴는 접지 안에서만
      this.brakeIn += clamp(brake - this.brakeIn, -dt * 12, dt * p.brakeRamp);
      const dN = clamp((m * -this.accLong * p.cgHeight) / L, -0.3 * m * G, 0.4 * m * G); // 서면 앞으로 쏠림
      const capFx = mu * Math.max(0, Nf + dN), capRx = mu * p.rearGrip * Math.max(0, Nr - dN);
      const want = this.brakeIn * p.brakeManual;
      let bf = want * p.brakeFrontManual;
      const br = Math.min(want - bf, capRx * 0.95);
      if (sp > 1 && bf > capFx) { this.lockF = true; bf = capFx * p.lockFriction; }
      brakeFf = -sgnU * bf; brakeFr = -sgnU * br;
    }
    if (hb) brakeFr = -sgnU * capR * p.hbLock; // 사이드: 뒷바퀴 잠김 (미끄러지는 마찰)
    const brakeF = brakeFf + brakeFr;
    const resist = -p.drag * dragK * (1 - p.draftDrag * this.draft) * this.u * Math.abs(this.u) - p.rolling * this.u - (off ? p.offDrag * clamp(this.u / 3, -1, 1) : 0)
      - (m * G * grade) / Math.sqrt(1 + grade * grade); // 오르막이면 뒤로, 내리막이면 앞으로

    // --- 타이어 옆 힘 ---
    const cd = Math.cos(this.delta), sd = Math.sin(this.delta);
    const vfa = this.v + p.a * this.r; // 앞축 옆 속도
    const uft = this.u * cd + vfa * sd, vft = -this.u * sd + vfa * cd; // 앞바퀴 기준
    const alphaF = Math.atan2(vft, Math.max(Math.abs(uft), p.lowSpeed));
    const vr = this.v - p.b * this.r;
    const alphaR = Math.atan2(vr, Math.max(Math.abs(this.u), p.lowSpeed));
    const fc = p.frictionCircle;
    const capFlat = capF * Math.sqrt(Math.max(0, 1 - fc * Math.min(1, (brakeFf / capF) ** 2))) * (this.lockF ? p.lockLat : 1); // 잠기면 핸들이 거의 안 먹음
    const fxR = drive + brakeFr + eb;
    const capRlat = capR * Math.sqrt(Math.max(0, 1 - fc * Math.min(1, (fxR / capR) ** 2))) * (hb ? p.hbLat : 1); // 잠기면 옆으로도 미끄러짐
    const Fyf = -tire(alphaF, capFlat, p.peakSlipFront, p.tireShape);
    const Fyr = -tire(alphaR, capRlat, p.peakSlipRear, p.tireShape);

    // --- 아케이드 자세 보조: 핸들이 원하는 것보다 더 돌면(오버스티어) 되돌림 ---
    let Mesc = 0;
    if (p.assist > 0 && slipOver > 0 && !hb) {
      const rMax = aMax / Math.max(sp, 1);
      const rDes = clamp((this.u * Math.tan(this.delta)) / L, -rMax, rMax);
      const over = this.r - rDes;
      if (Math.sign(over) === Math.sign(this.r)) Mesc = -p.assist * (1 - (1 - p.driftAssist) * drift) * over * p.yawInertia;
    }
    if (drift > 0 && !hb && sp > 3) { // 드리프트 각 한도: 넘은 만큼 되돌림
      const lim = p.driftMax * D2R;
      if (beta < -lim) Mesc += p.driftStab * drift * (beta + lim);
      else if (beta > lim) Mesc += p.driftStab * drift * (beta - lim);
    }

    // --- 운동 방정식 ---
    const Fx = drive + eb + brakeF + resist - Fyf * sd;
    const Fy = Fyf * cd + Fyr;
    const Mz = p.a * Fyf * cd - p.b * Fyr + Mesc;
    const uOld = this.u;
    const du = Fx / m + this.v * this.r;
    const dv = Fy / m - this.u * this.r;
    this.u += du * dt;
    this.v += dv * dt;
    this.r += (Mz / p.yawInertia) * dt;
    // 브레이크로 멈췄으면 반대로 가지 않게 (비탈에서도 브레이크를 밟고 있으면 멈춰 있음)
    const holding = brake > 0.5 && throttle < 0.05;
    if (holding && Math.sign(this.u) !== Math.sign(uOld) && uOld !== 0) this.u = 0;
    if (holding && Math.abs(this.u) < 0.05) { this.u = 0; }
    // 거의 멈췄을 때 미세하게 떠는 것 정리
    if (sp < 0.3 && throttle < 0.05) { this.v *= 0.9; this.r *= 0.9; }

    this.accLong = du - this.v * this.r;
    this.accLat = dv + this.u * this.r;

    // --- 위치 ---
    const ch = Math.cos(this.heading), sh = Math.sin(this.heading);
    this.x += (this.u * ch - this.v * sh) * dt;
    this.y += (this.u * sh + this.v * ch) * dt;
    this.heading += this.r * dt;

    // --- 엔진 회전수 (화면 표시용) ---
    let shown = dead ? 0 : this.gear >= 1 ? Math.max(rpmWheels, throttle > 0.05 ? Math.min(launch, rpmWheels + 2500) : p.idleRpm) : rpmWheels;
    if (hbOn && !dead) shown = Math.max(rpmWheels * 0.6, (this.hbRev || 0) > 0.05 ? p.redline * 0.88 : p.idleRpm); // 사이드 + 가속: 엔진이 헛돌며 높이 돎
    this.skid = hb ? 1 : 0; // (화면: 뒷바퀴 연기·자국 — 미끄럼 정도는 scene에서 속도로도 봄)
    this.rpm += (Math.min(shown, p.redline + 100) - this.rpm) * Math.min(1, dt * (dead ? 3 : 14));

    this.hit = 0;
    this.railHit = null; // 이번 스텝 가드레일: 'dent' | 'break' (소리용)
    if (this.breach && (this.breach.t -= dt) <= 0) this.breach = null;
    if (track) {
      const u0 = this.u, v0 = this.v;
      this.collide(track);
      if (Math.abs(this.u - u0) + Math.abs(this.v - v0) > 0.4) { this.kickL = (this.kickL || 0) + this.u - u0; this.kickT = (this.kickT || 0) + this.v - v0; } // 벽에 받은 속도 변화 (화면 출렁임)
      // 가드레일 뚫린 자리로 차 가운데가 빠져나가면 맵 밖 (멀쩡한 가드레일에선 가운데가 여기까지 못 감)
      if (track.rails) {
        const q = track.closest(this.x, this.y, this.hint, this.z, this._qs || (this._qs = {}));
        if (Math.abs(q.d) > track.wallHalf + 0.6) this.goOut(q.s, track);
      }
    }
  }

  // 맵 밖으로: 그 속도 그대로 날아가 떨어지고 구름. outTime초 뒤 뚫은 자리 도로 가운데로 복귀
  // v0.038: 3D 강체 (js/tumble.js) — 무게·관성·땅에 닿는 점마다 충격·마찰로 저절로 구르고 튐 (예전엔 정해 둔 빠르기로 돌다가 0·180°로 끌려감)
  goOut(s, track) {
    if (this.dmg && !this.remote) this.dmg.fall(); // 낭떠러지로 떨어지며 구름 (v0.034)
    const ch = Math.cos(this.heading), sh = Math.sin(this.heading), sp = this.speed;
    const vx = this.u * ch - this.v * sh, vy = this.u * sh + this.v * ch;
    // 가드레일을 넘으며 걸려 바깥쪽으로 기울기 시작 (빠를수록 세게) + 가드레일에 살짝 튀어 오름
    let trip = 0;
    if (track && this.hint >= 0) {
      const side = Math.sign(this.trackD) || 1, ox = -track.ty[this.hint] * side, oy = track.tx[this.hint] * side; // 바깥쪽
      const outLeft = ox * -sh + oy * ch; // 바깥이 차의 왼쪽이면 +
      trip = -Math.sign(outLeft || 1) * Math.min(1.2, 0.15 + sp * 0.015); // 앞 축으로 돎: 왼쪽 바깥이면 왼쪽이 내려가게 (−)
    }
    this.tumble = new Tumble(this, [vx, vy, 0.3 + sp * 0.015], [trip, -0.1 - sp * 0.004, 0]);
    this.out = { t: 0, s, hitCd: 0 };
    this.lockF = false; this.draft = 0;
  }

  // 복귀: 적어도 outTime초 뒤, 차가 거의 멈춘(구르기 끝난) 다음 — 늦어도 outTime + 3초. 복귀 0.6초 전부터 out.fade 0 → 1 (화면이 어두워짐)
  fly(dt, track) {
    const o = this.out, R = track && track.rails, minT = R ? R.p.outTime : 3, maxT = minT + 3, tb = this.tumble;
    o.t += dt;
    if (o.end === undefined && ((o.t >= minT - 0.6 && tb.settled) || o.t >= maxT - 0.6)) o.end = o.t + 0.6;
    if (o.end !== undefined && o.t >= o.end) { this.respawn(track); return; }
    o.fade = o.end === undefined ? 0 : Math.min(1, Math.max(0, 1 - (o.end - o.t) / 0.6));
    tb.step(dt, track, this.p.mass);
    tb.pose(this);
    // 세게 부딪힌 곳: 그 자리 손상 + 화면 흔들림·충돌 소리 (한 번 부딪힘에 한 번만)
    this.hit = 0;
    o.hitCd -= dt;
    if (tb.hits.length && o.hitCd <= 0) {
      const [f, l, sp] = tb.hits.reduce((a, b) => (b[2] > a[2] ? b : a));
      this.hit = sp;
      o.hitCd = 0.15;
      if (this.dmg && !this.remote && (o.dmgSum || 0) < TUMBLE.hitCap) { const L = Math.hypot(f, l) || 1; o.dmgSum = (o.dmgSum || 0) + this.dmg.hit(sp * TUMBLE.hitK, f, l, f / L, l / L); }
    }
    this.accLong = 0; this.accLat = 0;
    this.rpm += (this.p.idleRpm - this.rpm) * Math.min(1, dt * 3);
  }

  // 뚫은 자리(코스 위치 s)의 도로 가운데, 코스 방향, 멈춘 채
  respawn(track) {
    const N = track.count, i = ((Math.round(this.out.s / track.seg) % N) + N) % N;
    this.reset(track.x[i], track.y[i], Math.atan2(track.ty[i], track.tx[i]), track.z[i]); // 수동 변속 설정은 reset이 지킴
    this.hint = i; this.trackS = track.s[i]; this.trackD = 0;
  }

  // 벽 충돌: 차 네 귀퉁이가 벽을 넘으면 밀어내고 튕김 (회전도 반영)
  // 가드레일(track.rails)이 있으면: 뚫린 자리는 안 막고, 찌그러진 만큼 바깥에서 막고, 세게 박으면 찌그러지거나 뚫림
  collide(track) {
    const p = this.p, W = track.wallHalf, R = track.rails || null;
    const ch = Math.cos(this.heading), sh = Math.sin(this.heading);
    // (v0.029: 1초에 수백 번 불리니 새 물건을 만들지 않게 — 귀퉁이·결과 자리를 차마다 하나씩 두고 다시 씀)
    const q = this._qc || (this._qc = {}), near = this._near || (this._near = new Float64Array(8)); // 가드레일 가까운 귀퉁이 [쪽, s] ×4
    let nNear = 0, found = false, pen = 0, rx = 0, ry = 0, nx = 0, ny = 0, wSide = 0, wS = 0, wAd = 0;
    for (let c = 0; c < 4; c++) {
      const lx = c < 2 ? p.halfLength : -p.halfLength, ly = c % 2 === 0 ? p.halfWidth : -p.halfWidth;
      const cx = lx * ch - ly * sh, cy = lx * sh + ly * ch;
      track.closest(this.x + cx, this.y + cy, this.hint, null, q);
      const side = q.d >= 0 ? 0 : 1;
      if (R && Math.abs(q.d) > W - 0.6) { near[nNear * 2] = side; near[nNear * 2 + 1] = q.s; nNear++; } // 뚫릴 때 차 폭이 걸친 판을 같이 뚫음
      if (R && R.broken[side][R.panelAt(q.s)]) continue; // 뚫린 자리: 막는 게 없음
      const pc = Math.abs(q.d) - (R ? W + R.offsetAt(side, q.s) : W);
      if (pc > 0 && (!found || pc > pen)) {
        const sg = Math.sign(q.d);
        found = true; pen = pc; rx = cx; ry = cy; nx = q.nx * sg; ny = q.ny * sg; // n = 벽 바깥쪽
        wSide = side; wS = q.s; wAd = Math.abs(q.d);
      }
    }
    if (!found) return;
    // 세계 좌표 속도
    let vx = this.u * ch - this.v * sh, vy = this.u * sh + this.v * ch;
    let w = this.r;
    const cvx = vx - w * ry, cvy = vy + w * rx; // 귀퉁이 속도
    const vn = cvx * nx + cvy * ny;
    // 손상·불꽃 (v0.034): 닿은 곳·부딪힌 쪽을 차 기준으로
    const dg = this.remote ? null : this.dmg, dt = this._dt || 1 / 240;
    const lx = rx * ch + ry * sh, ly = -rx * sh + ry * ch, nlx = nx * ch + ny * sh, nly = -nx * sh + ny * ch;
    const vtAbs = Math.abs(cvx * -ny + cvy * nx); // 벽을 따라 미끄러지는 속도
    if (dg) dg.scrape(dt, vtAbs, lx, ly, nlx, nly);
    if (vtAbs > 6 && (this._spk = (this._spk || 0) + dt) > 1 / 45) { this._spk = 0; spark(this.x + rx, this.y + ry, this.z + 0.25, vx, vy, Math.min(1, vtAbs / 40), -nx, -ny); }
    let bounce = p.wallBounce;
    // 방금 뚫은 쪽(0.5초 안)은 찢어진 판이 이어서 뜯겨 나감 (비스듬히 박아도 차가 다 빠져나가게)
    const tearing = R && vn > 0 && this.breach && this.breach.side === wSide && this.breach.t > 0;
    const csp = Math.hypot(cvx, cvy); // 귀퉁이 속도
    if (R && vn > 0 && (tearing || R.severity(vn, csp) >= R.p.dentKmh)) { // 그보다 약하면 가드레일은 그대로 (그냥 튕김)
      const info = { x: this.x + rx, y: this.y + ry, z: this.z, vx, vy, nx, ny };
      let res;
      if (tearing) { R.breakPanel(wSide, R.panelAt(wS), info); res = 'break'; } else res = R.hit(wSide, wS, vn, csp, info);
      if (res) this.railHit = res;
      if (res === 'break') {
        if (dg && !tearing) dg.hit(vn * DMG.breakK, lx, ly, nlx, nly);
        if (!tearing) spark(this.x + rx, this.y + ry, this.z + 0.35, vx, vy, 1, -nx, -ny);
        for (let c = 0; c < nNear; c++) if (near[c * 2] === wSide) R.breakPanel(wSide, R.panelAt(near[c * 2 + 1]), info);
        // 판이 잠깐 버티다 뚫림: 바깥 방향 속도 일부를 판이 먹고 그대로 지나감 (이어서 뜯길 땐 조금만)
        const lose = vn * R.p.absorb * (tearing ? 0.25 : 1);
        if (!tearing) this.breach = { side: wSide, t: 0.5 };
        vx -= nx * lose; vy -= ny * lose;
        this.u = vx * ch + vy * sh; this.v = -vx * sh + vy * ch;
        this.hit = vn;
        return;
      }
      if (res === 'dent') {
        bounce *= R.p.dentBounce;
        pen = Math.max(0, wAd - (W + R.offsetAt(wSide, wS))); // 찌그러진 만큼 덜 밀어냄
      }
    }
    this.x -= nx * pen; this.y -= ny * pen;
    if (vn > 0) {
      if (dg) dg.hit(vn, lx, ly, nlx, nly);
      if (vn > 2.5) spark(this.x + rx, this.y + ry, this.z + 0.3, vx, vy, Math.min(1, vn / 15), -nx, -ny);
      const m = p.mass, I = p.yawInertia;
      const rn = rx * ny - ry * nx;
      const k = p.wallSpin;
      const j = (-(1 + bounce) * vn) / (1 / m + (k * rn * rn) / I);
      // 벽을 따라 긁히는 마찰
      const tx = -ny, ty = nx;
      const vt = cvx * tx + cvy * ty;
      const rt = rx * ty - ry * tx;
      let jt = -vt / (1 / m + (k * rt * rt) / I);
      const jmax = p.wallFriction * Math.abs(j);
      jt = clamp(jt, -jmax, jmax);
      vx += (j * nx + jt * tx) / m; vy += (j * ny + jt * ty) / m;
      w += (k * (rn * j + rt * jt)) / I;
      this.u = vx * ch + vy * sh;
      this.v = -vx * sh + vy * ch;
      this.r = w;
      this.hit = vn;
    }
  }
}

// 폰 핸들 각도(도, + = 오른쪽) → 조향 입력 -1..1
export const STEER_MAP = {
  fullLockDeg: 90, // 폰을 이만큼 돌리면 바퀴가 끝까지 (임시값)
  deadDeg: 1.5, // 가운데 흔들림 무시 (임시값)
};
export function phoneToSteer(deg, map = STEER_MAP) {
  const a = Math.abs(deg);
  if (a <= map.deadDeg) return 0;
  return Math.sign(deg) * clamp((a - map.deadDeg) / (map.fullLockDeg - map.deadDeg), 0, 1);
}

// 슬립스트림: 차마다 바로 앞(3~30m, 옆 1.6m 안, 같은 쪽을 봄)의 차가 공기를 갈라 주는 정도 0~1 (가까울수록, 줄 맞을수록 셈)
export function draftAll(cars) {
  for (const c of cars) {
    let best = 0;
    const ch = Math.cos(c.heading), sh = Math.sin(c.heading);
    if (c.speed > 15 && !c.out) {
      for (const o of cars) {
        if (o === c || o.out || Math.abs(o.z - c.z) > 3) continue;
        const dx = o.x - c.x, dy = o.y - c.y, along = dx * ch + dy * sh, side = Math.abs(-dx * sh + dy * ch);
        if (along < 3 || along > 30 || side > 1.6 || Math.cos(o.heading - c.heading) < 0.9) continue;
        best = Math.max(best, (1 - side / 1.6) * (along < 8 ? 1 : 1 - (along - 8) / 22));
      }
    }
    c.draft += (best - c.draft) * 0.05; // 공기 흐름이 바로 바뀌진 않음 (스텝마다 조금씩)
  }
}

// 폰 핸들 손맛 (v0.025): 가운데는 섬세하게(기울기 0.55), 끝으로 갈수록 빠르게(1.45) + 빠를수록 끝까지 꺾이는 양을 줄임
// (시속 90km부터 240km까지 100% → 70%: 고속에서 손이 조금만 떨려도 휙 돌지 않게). x: phoneToSteer 결과 −1..1
export const STEER_FEEL = { center: 0.55, fastFrom: 90, fastTo: 240, fastLock: 0.7 };
export function steerFeel(x, kmh, f = STEER_FEEL) {
  const a = Math.abs(x);
  const k = 1 - (1 - f.fastLock) * clamp((kmh - f.fastFrom) / (f.fastTo - f.fastFrom), 0, 1);
  return Math.sign(x) * a * (f.center + (1 - f.center) * a) * k;
}

// 차끼리 충돌: 두 직사각형(위에서 본 차)이 겹치면 밀어내고 튕김 (회전도 반영, 벽처럼 덜 돌게)
// 다리 위·아래처럼 높이가 다르면 무시. 부딪힌 세기(m/s)를 돌려줌
export function collideCars(a, b) {
  if (a.out || b.out || Math.abs(a.z - b.z) > 3) return 0;
  const hl = a.p.halfLength, hw = a.p.halfWidth;
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * dx + dy * dy > 4 * (hl * hl + hw * hw)) return 0;
  const ca = Math.cos(a.heading), sa = Math.sin(a.heading), cb = Math.cos(b.heading), sb = Math.sin(b.heading);
  const axes = [[ca, sa], [-sa, ca], [cb, sb], [-sb, cb]];
  const rad = (c, s, ax) => hl * Math.abs(c * ax[0] + s * ax[1]) + hw * Math.abs(-s * ax[0] + c * ax[1]);
  let best = Infinity, n = null, owner = 0;
  axes.forEach((ax, k) => {
    const dist = dx * ax[0] + dy * ax[1];
    const over = rad(ca, sa, ax) + rad(cb, sb, ax) - Math.abs(dist);
    if (over < best) { best = over; n = dist >= 0 ? ax : [-ax[0], -ax[1]]; owner = k < 2 ? 0 : 1; }
  });
  if (best <= 0) return 0;
  const [nx, ny] = n; // a → b 방향
  // 닿은 점: 상대 차 안으로 가장 깊이 들어간 꼭짓점
  const corners = (car, c, s) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => [car.x + hl * i * c - hw * j * s, car.y + hl * i * s + hw * j * c]);
  let px, py;
  if (owner === 0) { // 축이 a의 것 → b의 꼭짓점이 a 안으로
    const cs = corners(b, cb, sb);
    [px, py] = cs.reduce((m, q) => (q[0] * nx + q[1] * ny < m[0] * nx + m[1] * ny ? q : m));
  } else {
    const cs = corners(a, ca, sa);
    [px, py] = cs.reduce((m, q) => (q[0] * nx + q[1] * ny > m[0] * nx + m[1] * ny ? q : m));
  }
  // 겹친 만큼 반씩 밀어냄
  a.x -= nx * best / 2; a.y -= ny * best / 2;
  b.x += nx * best / 2; b.y += ny * best / 2;
  const vel = (car, c, s) => [car.u * c - car.v * s, car.u * s + car.v * c];
  let [avx, avy] = vel(a, ca, sa), [bvx, bvy] = vel(b, cb, sb);
  let aw = a.r, bw = b.r;
  const rax = px - a.x, ray = py - a.y, rbx = px - b.x, rby = py - b.y;
  const rvx = bvx - bw * rby - (avx - aw * ray), rvy = bvy + bw * rbx - (avy + aw * rax);
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0; // 이미 멀어지는 중
  const m = a.p.mass, I = a.p.yawInertia, k = a.p.carSpin;
  const ran = rax * ny - ray * nx, rbn = rbx * ny - rby * nx;
  const j = (-(1 + a.p.carBounce) * vn) / (2 / m + (k * (ran * ran + rbn * rbn)) / I);
  const tx = -ny, ty = nx;
  const vt = rvx * tx + rvy * ty;
  const rat = rax * ty - ray * tx, rbt = rbx * ty - rby * tx;
  let jt = -vt / (2 / m + (k * (rat * rat + rbt * rbt)) / I);
  jt = clamp(jt, -a.p.carFric * j, a.p.carFric * j);
  const ix = j * nx + jt * tx, iy = j * ny + jt * ty;
  avx -= ix / m; avy -= iy / m; bvx += ix / m; bvy += iy / m;
  // 받은 속도 변화 (차 기준 앞·왼쪽) → 화면 출렁임·머리 쏠림, 부딪힌 세기 → 진동·카메라 흔들림 (v0.038)
  const kick = (car, c, s, sg) => { const dx = (sg * ix) / m, dy = (sg * iy) / m; car.kickL = (car.kickL || 0) + dx * c + dy * s; car.kickT = (car.kickT || 0) - dx * s + dy * c; car.hit = Math.max(car.hit || 0, -vn); };
  kick(a, ca, sa, -1); kick(b, cb, sb, 1);
  aw -= (k * (rax * iy - ray * ix)) / I;
  bw += (k * (rbx * iy - rby * ix)) / I;
  a.u = avx * ca + avy * sa; a.v = -avx * sa + avy * ca; a.r = aw;
  b.u = bvx * cb + bvy * sb; b.v = -bvx * sb + bvy * cb; b.r = bw;
  // 손상 (v0.034): 둘 다 (온라인 남의 차는 그 기기가 계산), 닿은 곳에 불꽃
  const veff = -vn * DMG.carK;
  if (a.dmg && !a.remote) a.dmg.hit(veff, rax * ca + ray * sa, -rax * sa + ray * ca, nx * ca + ny * sa, -nx * sa + ny * ca);
  if (b.dmg && !b.remote) b.dmg.hit(veff, rbx * cb + rby * sb, -rbx * sb + rby * cb, -nx * cb - ny * sb, nx * sb - ny * cb);
  if (-vn > 3) spark(px, py, (a.z + b.z) / 2 + 0.4, (avx + bvx) / 2, (avy + bvy) / 2, Math.min(1, -vn / 12));
  return -vn;
}
