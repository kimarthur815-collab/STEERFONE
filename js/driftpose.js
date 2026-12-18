// 드리프트 자세 (v0.145 사용자 요청 "드리프트 자세 추가하고 손 볼 거 손보기 (로봇, 말, 사람)"): 몸이 있는 탈것이 같이 쓰는 셈
// 몸이 향한 쪽과 실제로 미끄러지는 쪽의 각(beta)이 벌어진 만큼 자세를 잡음. k: -1~1 (+ = 왼쪽으로 도는 드리프트 → 몸은 왼쪽으로 기울고 오른쪽 앞으로 미끄러짐)
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const DRIFT = { beta: [0.12, 0.5], v: [3, 7], hb: 0.65, rate: [9, 7] }; // 각(rad)·빠르기(m/s)가 이 사이에서 자세가 나옴 · 사이드를 당기면 바로 이만큼 · 잡고 푸는 빠르기

export class DriftPose {
  constructor() { this.k = 0; this.b = 0; this.acc = 0; }
  // o: 보이는 상태 { u, v, hb, air, down }, off: 자세를 안 잡을 때 (공중·쓰러짐·춤)
  update(o, dt, off = false) {
    const u = o ? o.u || 0 : 0, v = o ? o.v || 0 : 0, sp = Math.hypot(u, v), b = sp > 1 && u > -0.7 * sp ? Math.atan2(-v, u) : 0, a = Math.abs(b);
    let k = off || !o ? 0 : ss(...DRIFT.beta, a) * ss(...DRIFT.v, sp);
    if (k < DRIFT.hb && !off && o && o.hb && a > 0.04) k = Math.max(k, DRIFT.hb * ss(...DRIFT.v, sp));
    const K = 1 - Math.exp(-Math.min(dt, 0.1) * (k > Math.abs(this.k) ? DRIFT.rate[0] : DRIFT.rate[1]));
    this.k += (k * Math.sign(b) - this.k) * K; this.b += (Math.min(1.9, a) - this.b) * K;
    if (!Number.isFinite(this.k)) this.k = this.b = 0;
    return this.k;
  }
  // 미끄러지는 발에서 먼지를 낼 때인가 (1초에 hz번)
  puff(dt, hz = 30) { if (Math.abs(this.k) < 0.35 || dt <= 0) { this.acc = 0; return false; } this.acc += dt * hz; if (this.acc < 1) return false; this.acc %= 1; return true; }
}
