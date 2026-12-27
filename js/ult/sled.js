// 썰매 필살기 '빙판' (사용자 "눈보라는 자기 주변 영역 몇초간 얼음지형으로 만드는 걸로"):
//   누르면 썰매 둘레가 쩍 얼어붙으며 얼음이 퍼지고, 쓰는 동안 달리는 자리마다 앞뒤 r m가 얼음이 됨. 썰매가 지나간 뒤에도 stay초 남았다가 녹음.
//   얼음 위의 다른 탈것은 접지가 크게 줄어 미끄러지고 잘 안 섬 (겨울 맵 얼음길과 같은 셈 — js/car.js iceU). 썰매는 원래 얼음에서 안 미끄러지고, 그동안 더 빨리 달림
// 언 땅은 길 표본마다 [언 때, 녹는 때]로 적음 (Frost) → 물리·AI·그림(js/ult/ice.js)이 같은 셈을 씀. 온라인은 각 기기가 제 차만 셈. 순수 JS. 값은 임시값
export const ICE = {
  dur: 6, r: 32, wave: 75, stay: 4.5, // 얼리는 초 · 앞뒤로 어는 거리 m · 켠 순간 퍼지는 빠르기 m/s · 지나간 뒤 남는 초
  grip: 0.34, set: 0.25, melt: 0.9, // 얼음 위 접지 배율 · 발밑이 얼고 다 미끄러워지는 초 · 녹는 초
  force: 1.45, up: 4, // 그동안 썰매를 미는 힘 배율 · 이보다 높이 날면 땅이 안 얾 m
  ai: [4, 45], // AI: 뒤나 앞 이 거리 안에 차가 있으면 씀 m
};
export const STAMP = 0.135; // 켠 뒤 루돌프의 앞발이 땅을 찍는 때 (초) — 얼음은 거기서부터 퍼져 보임 (그림 js/sled/sled.js · js/ult/ice.js)
const NEVER = -1e6;
export class Frost {
  constructor(n) { this.n = n; this.t = 0; this.a = new Float32Array(n).fill(NEVER); this.b = new Float32Array(n).fill(NEVER); this.by = new Array(n).fill(null); this.end = NEVER; }
  get on() { return this.t < this.end; }
  // 표본 i에 있는 썰매가 둘레를 얼림 (seg 표본 사이 m, age 켠 뒤 초). 새로 언 표본마다 on(j, 썰매에서 몇 칸)
  spread(i, seg, age, by = null, on = null) {
    const n = this.n, m = Math.floor(Math.min(ICE.r, ICE.wave * Math.max(0, age)) / seg), end = this.t + ICE.stay;
    for (let q = -m; q <= m; q++) { const j = (((i + q) % n) + n) % n; if (this.b[j] <= this.t) { this.a[j] = this.t; if (on) on(j, q); } this.b[j] = end; this.by[j] = by; }
    this.end = Math.max(this.end, end);
  }
  // 그 자리가 얼마나 얼었나 0~1
  k(i) { const t = this.t; if (!(i >= 0) || t >= this.b[i]) return 0; return Math.min(1, (t - this.a[i]) / ICE.set, (this.b[i] - t) / ICE.melt); }
}
export const iceGrip = (k) => 1 - (1 - ICE.grip) * k; // 접지 배율

export function iceStart(c) { c.ultF = ICE.force; c.ices = (c.ices || 0) + 1; }
export function iceStep(c, cars, track) {
  if (!c.remote) c.ultF = ICE.force; if (!track || !track.count) return; const i = c.hint < 0 ? 0 : c.hint, F = track.frost || (track.frost = new Frost(track.count));
  if (!(c.z - track.z[i] > ICE.up)) F.spread(i, track.seg, ICE.dur - c.ult.t, c);
}
// 물리 스텝마다 한 번 (모두 움직인 뒤): 시계 · 차마다 발밑이 얼마나 얼었나
export function iceAll(cars, track, dt, o) {
  const F = track && track.frost; if (!F) return; F.t += dt; const on = F.on;
  for (const c of cars) {
    const k = on && !c.out && !c.gone && c.kind !== 'sled' && !(c.z - track.z[c.hint < 0 ? 0 : c.hint] > 0.6) ? F.k(c.hint) : 0; c.iceU = k;
    if (k > 0.5 && !c.remote && c.stats) { const by = F.by[c.hint]; if (by && by !== c && by.meta) { c.stats.contact(by.meta.id, o.t); const U = by.ult; if (U && (c._icU !== U || c._icN !== U.n)) { c._icU = U; c._icN = U.n; c.stats.bother(by.meta.id); } } } // (얼음에서 미끄러져 박은 것은 얼린 사람 몫)
  }
}
export function iceAi(c, cars, track) { const L = track.length; for (const e of cars) { if (e === c || e.gone || e.dmg.dead || e.kind === 'sled') continue; let d = e.trackS - c.trackS; d = Math.abs(d - Math.round(d / L) * L); if (d > ICE.ai[0] && d < ICE.ai[1]) return 1; } return 0; }
