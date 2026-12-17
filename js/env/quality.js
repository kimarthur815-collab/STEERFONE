// 그래픽 품질 등급: 폰은 가볍게(low), 태블릿은 중간(mid), PC·노트북은 높게(high). (성능 피드백: 약한 내장 그래픽 PC는 낮춰 시작)
// 주소에 ?q=low|mid|high 로 바꿔 볼 수 있음. 해상도는 따로 프레임에 맞춰 자동 조절(DynRes)
const TIERS = {
  high: {
    name: 'high', dpr: 2, samples: 4, fxaa: false, envSize: 128, pmremSize: 128, envStep: 0.12, skySteps: 40, cloudShadow: 3,
    oceanDet: 256, oceanWaves: 48, oceanEvery: 1, lace: 2, fragWaves: 8, nearDeriv: false, bump: 3, far: [60, 500, 3000],
    minScale: 0.55, slowMs: 24, fastMs: 17.5,
    trees: { near: 90, band: 16, mid: 450, midBand: 60, far: 2400, farBand: 400, nearMax: 120, midMax: 400, midDensity: 0.14, impCell: 256, leafTex: 1024, forestTex: 1024 },
    grass: { grid: 112, cell: 0.55 },
    shadow: { size: 2048, range: 75 },
    props: { bush: [45, 180], rock: [70, 260], max: [200, 700] },
  },
  mid: {
    name: 'mid', dpr: 1.5, samples: 0, fxaa: true, envSize: 128, pmremSize: 64, envStep: 0.2, skySteps: 30, cloudShadow: 2,
    oceanDet: 192, oceanWaves: 40, oceanEvery: 1, lace: 1, fragWaves: 6, nearDeriv: true, bump: 1, far: [90, 800, 4000],
    minScale: 0.5, slowMs: 30, fastMs: 20,
    trees: { near: 45, band: 12, mid: 250, midBand: 45, far: 1600, farBand: 300, nearMax: 80, midMax: 250, midDensity: 0.1, impCell: 128, leafTex: 512, forestTex: 512, leafDensity: 0.75 },
    grass: { grid: 80, cell: 0.6 },
    shadow: { size: 1024, range: 50 },
    props: { bush: [30, 130], rock: [50, 190], max: [140, 450] },
  },
  low: {
    name: 'low', dpr: 1.25, samples: 0, fxaa: true, envSize: 64, pmremSize: 64, envStep: 0.3, skySteps: 24, cloudShadow: 1,
    oceanDet: 128, oceanWaves: 32, oceanEvery: 1, lace: 1, fragWaves: 5, nearDeriv: true, bump: 1, far: [120, 1000, 5000],
    minScale: 0.45, slowMs: 30, fastMs: 20,
    trees: { near: 25, band: 8, mid: 80, midBand: 20, far: 650, farBand: 150, nearMax: 40, midMax: 80, midDensity: 0.2, impCell: 128, leafTex: 512, forestTex: 512, leafDensity: 0.55 },
    grass: { grid: 42, cell: 0.65 },
    shadow: null,
    props: { bush: [20, 90], rock: [30, 120], max: [70, 260] },
  },
};

// 메뉴 '그래픽'에서 고른 등급 (기기에 기억): 'auto' | 'low' | 'mid' | 'high'
export const QUALITY_KEY = 'steerfone.quality';
export function qualityChoice() {
  try { const v = localStorage.getItem(QUALITY_KEY); if (TIERS[v]) return v; } catch (e) { /* 저장 안 되는 브라우저 */ }
  return 'auto';
}
// (성능 피드백) 그래픽 장치를 한 번 살펴봄: WebGL2가 되는지, 밝은 빛 계산(half float)이 되는지, 그래픽 칩 이름.
// 작은 캔버스에 잠깐 만들었다 바로 놓아 줌. 브라우저가 아니면(테스트) null
let probed;
export function probeGL() {
  if (probed !== undefined) return probed;
  probed = null;
  if (typeof document === 'undefined') return probed;
  try {
    // (게임과 같이 'high-performance'로 물어야 그래픽이 둘인 노트북에서 내장 대신 외장 칩 이름이 나옴)
    const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
    if (!gl) return (probed = { webgl2: false, half: false, gpu: '' });
    let gpu = String(gl.getParameter(gl.RENDERER) || '');
    if (!gpu || /^webkit webgl$/i.test(gpu)) { // 크롬은 실제 이름을 따로 알려 줌
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) gpu = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || gpu);
    }
    const half = !!(gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float'));
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    probed = { webgl2: true, half, gpu };
  } catch (e) { probed = null; } // (살펴보다 오류가 나면 모름으로 — 게임은 그래도 그려 보고, 안 되면 그때 알림)
  return probed;
}

// 그래픽 칩 이름으로 본 PC 등급 상한: 인텔 내장(HD·UHD) = 중간, 크롬북 등 ARM 그래픽 = 중간, 소프트웨어로 그림 = 낮음.
// 모르는 이름·외장 그래픽·애플·인텔 Iris·Arc는 null (= 지금처럼 높음)
export function gpuCap(name) {
  const s = String(name || '').toLowerCase();
  if (!s) return null;
  if (/swiftshader|llvmpipe|softpipe|microsoft basic render|software/.test(s)) return 'low';
  if (/videocore/.test(s)) return 'low';
  if (/intel/.test(s) && /\bu?hd\b/.test(s) && !/iris|\barc\b/.test(s)) return 'mid';
  if (/\bmali\b|mali-|powervr/.test(s)) return 'mid';
  return null;
}

// (성능 피드백) 해상도를 끝까지 낮춰도 계속 느렸던 기기: 다음에 켤 때 이 등급부터 (메뉴 '그래픽'에서 자동을 다시 고르면 지움)
export const QUALITY_CAP_KEY = 'steerfone.quality.cap';
const ORDER = ['low', 'mid', 'high'];
export const lowerTier = (a, b) => (b && ORDER.indexOf(b) >= 0 && ORDER.indexOf(b) < ORDER.indexOf(a) ? b : a);
export const tierBelow = (t) => ORDER[Math.max(0, ORDER.indexOf(t) - 1)];
function savedCap() {
  try { const v = localStorage.getItem(QUALITY_CAP_KEY); if (v === 'low' || v === 'mid') return v; } catch (e) { /* */ }
  return null;
}
export function saveCap(t) {
  try { if (t === 'low' || t === 'mid') localStorage.setItem(QUALITY_CAP_KEY, t); else localStorage.removeItem(QUALITY_CAP_KEY); } catch (e) { /* */ }
}

// 기기를 보고 고르는 등급: 폰 = 낮음, 태블릿 = 중간, PC·노트북 = 높음
// (성능 피드백) PC라도 그래픽 칩이 약하면(gpuCap) 낮춰 시작, 지난번에 끝까지 느렸으면(savedCap) 그 등급부터
export function autoTier() {
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const small = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 600;
  let t = coarse ? (small ? 'low' : 'mid') : 'high';
  if (!coarse) { const g = probeGL(); if (g) t = lowerTier(t, gpuCap(g.gpu)); }
  return lowerTier(t, savedCap());
}
// 지금 등급을 어디서 골랐나: 'url' (주소 ?q=) | 'menu' (메뉴에서 고름) | 'auto'
export function qualitySource() {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('q') : null;
  if (q && TIERS[q]) return 'url';
  return qualityChoice() !== 'auto' ? 'menu' : 'auto';
}
// 순서: 주소 ?q= (시험용) → 메뉴에서 고른 등급 → 자동
export function pickQuality() {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('q') : null;
  if (q && TIERS[q]) return TIERS[q];
  const c = qualityChoice();
  return TIERS[c !== 'auto' ? c : autoTier()];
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
    this.slowFor = 0;
    this.wait = 1.5; // 처음 셰이더 준비 동안은 재지 않음
    this.fps = 0;
    this.frozen = false;
    this.age = 0; // 처음 20초는 빨리 맞춰 가고, 그 뒤로는 천천히
    // (성능 피드백) 가장 낮은 해상도에서도 많이 느린 게 10초(2초 × 5번) 넘게 이어지면 한 번 부름 (게임: 다음에 켤 때 등급 낮춤)
    // 느림 기준은 slowMs의 1.5배 — 배터리 절약으로 30fps에 묶인 노트북(33ms)은 걸리지 않게
    this.onFloor = null;
    this.floorFor = 0;
  }
  get scale() { return this.steps[this.i]; }
  // dtMs: 실제 프레임 간격(ms)
  frame(dtMs) {
    this.age += dtMs / 1000;
    if (this.wait > 0) { this.wait -= dtMs / 1000; return; }
    this.acc += dtMs;
    this.n++;
    if (this.acc < 2000) return; // 2초씩 재서
    const avg = this.acc / this.n;
    this.fps = 1000 / avg;
    this.acc = 0;
    this.n = 0;
    if (this.frozen) return;
    if (this.onFloor) {
      const floor = this.i === this.steps.length - 1;
      if (floor && this.age > 20 && avg > this.q.slowMs * 1.5) {
        if (++this.floorFor >= 5) { const f = this.onFloor; this.onFloor = null; f(this.fps); }
      } else this.floorFor = 0;
    }
    // 바꿀 때마다 화면 버퍼를 새로 만들어서 잠깐 멈칫하니, 자주 바꾸지 않게: 내릴 땐 두 번 연속 느릴 때
    // (처음 20초는 한 번만 느려도), 올릴 땐 네 번(8초) 연속 여유 있을 때, 바꾼 뒤 5초(처음엔 1초)는 그대로
    const early = this.age < 20;
    if (avg > this.q.slowMs && this.i < this.steps.length - 1) {
      this.fastFor = 0;
      if (++this.slowFor >= (early ? 1 : 2)) {
        this.i++;
        this.slowFor = 0;
        this.apply(this.scale);
        this.wait = early ? 1 : 5;
      }
    } else if (avg < this.q.fastMs && this.i > 0) {
      this.slowFor = 0;
      if (++this.fastFor >= 4) {
        this.i--;
        this.fastFor = 0;
        this.apply(this.scale);
        this.wait = 5;
      }
    } else this.fastFor = this.slowFor = 0;
  }
}
