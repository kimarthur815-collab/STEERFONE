// 그래픽 품질 등급: 폰은 가볍게(low), 태블릿은 중간(mid), PC·노트북은 높게(high).
// 주소에 ?q=low|mid|high 로 바꿔 볼 수 있음. 해상도는 따로 프레임에 맞춰 자동 조절(DynRes)
const TIERS = {
  high: {
    name: 'high', dpr: 2, samples: 4, fxaa: false, envSize: 128, envStep: 0.12, skySteps: 40, cloudShadow: 3,
    oceanDet: 256, oceanWaves: 48, oceanEvery: 1, lace: 2, fragWaves: 8, nearDeriv: false, bump: 3, far: [60, 500, 3000],
    minScale: 0.55, slowMs: 24, fastMs: 17.5,
  },
  mid: {
    name: 'mid', dpr: 1.5, samples: 0, fxaa: true, envSize: 128, envStep: 0.2, skySteps: 30, cloudShadow: 2,
    oceanDet: 192, oceanWaves: 40, oceanEvery: 1, lace: 1, fragWaves: 6, nearDeriv: true, bump: 1, far: [90, 800, 4000],
    minScale: 0.5, slowMs: 36, fastMs: 22,
  },
  low: {
    name: 'low', dpr: 1.25, samples: 0, fxaa: true, envSize: 64, envStep: 0.3, skySteps: 24, cloudShadow: 1,
    oceanDet: 128, oceanWaves: 32, oceanEvery: 2, lace: 1, fragWaves: 5, nearDeriv: true, bump: 1, far: [120, 1000, 5000],
    minScale: 0.45, slowMs: 38, fastMs: 24,
  },
};

export function pickQuality() {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('q') : null;
  if (q && TIERS[q]) return TIERS[q];
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const small = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 600;
  return coarse ? (small ? TIERS.low : TIERS.mid) : TIERS.high;
}

// 프레임이 느리면 그리는 해상도를 단계적으로 낮추고, 여유 있으면 다시 올림 (화면 크기는 그대로, 브라우저가 늘려 보여 줌)
export class DynRes {
  constructor(q, apply) {
    this.q = q;
    this.apply = apply; // (scale) => 렌더러·후처리 크기 다시 맞추기
    this.steps = [1, 0.88, 0.76, 0.66, 0.57, 0.5, 0.45].filter((s) => s >= q.minScale - 1e-6);
    this.i = 0;
    this.acc = 0;
    this.n = 0;
    this.fastFor = 0;
    this.wait = 1.5; // 처음 셰이더 준비 동안은 재지 않음
    this.fps = 0;
    this.frozen = false;
  }
  get scale() { return this.steps[this.i]; }
  // dtMs: 실제 프레임 간격(ms)
  frame(dtMs) {
    if (this.wait > 0) { this.wait -= dtMs / 1000; return; }
    this.acc += dtMs;
    this.n++;
    if (this.acc < 1200) return;
    const avg = this.acc / this.n;
    this.fps = 1000 / avg;
    this.acc = 0;
    this.n = 0;
    if (this.frozen) return;
    if (avg > this.q.slowMs && this.i < this.steps.length - 1) {
      this.i++;
      this.fastFor = 0;
      this.apply(this.scale);
      this.wait = 0.6;
    } else if (avg < this.q.fastMs && this.i > 0) {
      if (++this.fastFor >= 3) {
        this.i--;
        this.fastFor = 0;
        this.apply(this.scale);
        this.wait = 0.6;
      }
    } else this.fastFor = 0;
  }
}
