// 네모 세상 놀거리 (사용자 결정 '동전 줄 · 부스트 발판 · 스테이지 문'). 순수 JS (게임·시험이 같이 씀)
//   동전: 먹으면 능력 게이지(c.boost.g)가 참. 차마다 따로 셈 → 앞차가 다 먹어 버리는 일이 없고, 온라인도 기기마다 제 차만 셈하면 됨. 한 바퀴 돌아오면 다시 있음
//   발판: 밟으면 잠깐 공짜 부스트 (출발 부스트와 같은 길 — js/car.js launchT) · 문: 지나면 { t: 'gate', k }
import { BLOCK } from '../block.js';

// 전부 임시값 (사용자가 바꿀 수 있게 한곳에)
export const PLAY = {
  coin: 0.015, // 동전 하나에 차는 게이지 (한 줄 10개 = 15%, 한 바퀴 다 먹으면 세 번 반 — 저절로 차는 것의 두 배쯤)
  reach: 1.35, long: 1.5, up: 1.7, // 동전이 닿는 폭 (차 반너비에 더함)·앞뒤 m · 길 위로 이만큼 넘게 뜬 차는 못 먹음
  back: 14, // 먹은 동전이 다시 생기는 초
  combo: 0.9, // 이 초 안에 이어 먹으면 소리가 한 음씩 높아짐
  pad: { t: 1.0, kick: 2.6, max: 78, half: 1.75, len: 5.4, wait: 1.4 }, // 부스트 초 · 밟는 순간 빨라지는 m/s (max보다 빠르면 안 더함) · 발판 반폭·길이 m · 같은 발판을 다시 밟기까지 초
};
// 동전 줄 [시작 s, 개수, 처음 d, 끝 d, 간격, 휘는 정도]: d는 처음에서 끝으로 부드럽게, 휘는 정도는 그 사이에 물결
const LINES = [
  [86, 8, -2.2, -2.2], [196, 8, 2.4, 3.8], [292, 11, -3.9, -4.3, 6.5], [432, 8, 3.6, 4.3],
  [592, 11, -3.8, -4.3], [738, 15, 4.3, 4.3, 6.8], [900, 11, -4.0, -4.2, 6.5],
  [1060, 7, 0, 3.6], [1104, 14, 4.2, 4.2, 7.5], [1296, 14, 0, 0, 5.6, 3.8], [1452, 9, 2.6, -2.6], [1540, 9, 3.8, 3.8],
  [1734, 12, 0, 0, 5.6, 3.6], [1898, 16, 4.3, 4.3, 7.4], [2082, 7, 2.4, -3.6], [2136, 15, -4.3, -4.3, 7.4], [2326, 10, 3.8, 4.2, 7],
  [2532, 18, 0, 0, 5.8, -3.6], [2690, 8, -2.4, 3.6], [2764, 11, 4.2, 4.2, 6.6], [2872, 10, 4.2, 4.2, 6.2], [2950, 9, -4.1, -4.1, 6.2],
];
const PADS = [[146, 2.3], [540, -1.6], [862, 0.4], [1024, -2.2], [1408, -2.6], [1500, 2.6], [1690, 0], [2052, -2.2], [2292, 0], [2494, 0], [2666, 2.4], [3056, -2.3]]; // [s, d]
const wrap = (s, L) => ((s % L) + L) % L, ahead = (a, b, L) => { let d = (b - a) % L; if (d < -L / 2) d += L; else if (d > L / 2) d -= L; return d; };

export class BlockPlay {
  constructor(track) {
    this.track = track; const L = track.length; this.coins = []; for (const [s0, n, d0, d1, gap = 5.5, wave = 0] of LINES) for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0, e = t * t * (3 - 2 * t); this.coins.push({ s: wrap(s0 + i * gap, L), d: d0 + (d1 - d0) * e + wave * Math.sin(t * Math.PI * 2) }); }
    this.coins.sort((a, b) => a.s - b.s); this.coins.forEach((c, i) => { c.i = i; }); this.pads = PADS.map(([s, d], i) => ({ s: wrap(s, L), d, i })); this.gates = BLOCK.gates; this.t = 0; this.events = [];
  }
  _of(c) { let B = c.bk; if (!B || B.play !== this) B = c.bk = { play: this, s: c.trackS, d: c.trackD, tp: c.teleported || 0, got: new Float32Array(this.coins.length).fill(-1e9), pad: new Float32Array(this.pads.length).fill(-1e9), n: 0, run: 0, last: -1e9 }; return B; }
  reset(cars) { this.t = 0; this.events.length = 0; for (const c of cars) if (c) c.bk = null; }
  // 이 차에게 동전 i가 남아 있나 (c가 없으면 다 있음)
  has(c, i) { const B = c && c.bk; return !B || B.play !== this || this.t - B.got[i] > PLAY.back; }
  // 프레임마다. cars: 이 기기가 셈하는 차들 (온라인 남의 차는 뺌)
  tick(dt, cars) {
    this.t += dt; const T = this.track, L = T.length, P = PLAY;
    for (const c of cars) {
      if (!c || c.remote || c.gone) continue; const B = this._of(c), s1 = c.trackS, d1 = c.trackD, tp = c.teleported || 0, ds = ahead(B.s, s1, L), s0 = B.s, d0 = B.d; B.s = s1; B.d = d1; if (tp !== B.tp) { B.tp = tp; continue; } if (!(ds > 0) || ds > 30) continue;
      const hi = c.z - (T.z[c.hint] ?? c.z), dead = c.dmg && c.dmg.dead, hw = (c.p && c.p.halfWidth) || 0.9, at = (s) => d0 + (d1 - d0) * Math.min(1, Math.max(0, ahead(s0, s, L) / ds)), hit = (s, m) => { const a = ahead(s0, s, L); return a > -m && a <= ds + m; };
      if (hi < P.up && hi > -2 && !dead) {
        for (const k of this.coins) { if (!hit(k.s, P.long) || Math.abs(at(k.s) - k.d) > P.reach + Math.min(1, hw) * 0.75 || this.t - B.got[k.i] <= P.back) continue; B.got[k.i] = this.t; B.n++; B.run = this.t - B.last < P.combo ? Math.min(12, B.run + 1) : 0; B.last = this.t; if (c.boost && !(c.boost.robotT > 0)) c.boost.g = Math.min(1, c.boost.g + P.coin); this.events.push({ t: 'coin', c, i: k.i, run: B.run }); }
        if (hi < 0.9) for (const p of this.pads) { const m = P.pad; if (!hit(p.s, m.len / 2) || Math.abs(at(p.s) - p.d) > m.half + 0.35 || this.t - B.pad[p.i] < m.wait) continue; B.pad[p.i] = this.t; if (c.down || c.u < 2) continue; if (c.u < m.max) c.u = Math.min(m.max, c.u + m.kick); c.launchT = Math.max(c.launchT || 0, m.t); c.padOn = true; this.events.push({ t: 'pad', c, i: p.i }); }
      }
      this.gates.forEach((g, k) => { const a = ahead(s0, g, L); if (a >= 0 && a < ds) this.events.push({ t: 'gate', c, k }); });
    }
    return this.events;
  }
  take() { return this.events.splice(0); }
}
