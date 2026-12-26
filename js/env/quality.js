// 그래픽 품질 등급: 폰은 가볍게(low), 태블릿은 중간(mid), PC·노트북은 높게(high). 아주 낮음(min)은 메뉴에서 고를 때만 (v0.102). (성능 피드백: 약한 내장 그래픽 PC는 낮춰 시작)
// (v0.175 발열) 화면이 1초에 hz번 바뀔 때 몇 번에 한 번 그릴지: 60~82장이 되게 (mode 'max'면 늘 1)
export const paceOf = (hz, mode) => (mode === 'max' || !(hz > 0) ? 1 : Math.max(1, Math.floor(hz / 58)));
// (v0.175 발열) 고해상도 화면(맥북·2.5K·4K)에서 그리는 픽셀 수의 위쪽 한계 (글자·단추는 화면 그대로 또렷함)
export const MAX_PIX = { ultra: 3.0e6, high: 3.0e6, mid: 2.4e6, low: 2.4e6, min: 2.4e6 };
export const dprFor = (Q, dpr, w, h) => Math.min(dpr, Q.dpr, Math.max(0.5, Math.sqrt(MAX_PIX[Q.name] / Math.max(1, w * h))));
// (v0.235) 화면 배율이 1이 아닌 기기(폰·고해상도 노트북)는 그동안 안쪽 그림을 배율만큼 더 크게 그려서(js/env/post.js) 느렸음 → 그때 낮춰 둔 해상도·등급은 버리고 새로 맞춤
const REDO = typeof devicePixelRatio === 'number' && Math.abs(devicePixelRatio - 1) > 0.01 ? '2' : '';
// 주소에 ?q=min|low|mid|high|ultra 로 바꿔 볼 수 있음. 해상도는 따로 프레임에 맞춰 자동 조절(DynRes)
export const TIERS = {
  high: {
    name: 'high', dpr: 2, samples: 4, fxaa: false, envSize: 128, pmremSize: 128, envStep: 0.12, skySteps: 40, cloudShadow: 3,
    oceanDet: 256, oceanWaves: 48, oceanEvery: 1, lace: 2, fragWaves: 8, nearDeriv: false, bump: 3, far: [60, 500, 3000],
    minScale: 0.55, slowMs: 24, fastMs: 17.5,
    trees: { near: 90, band: 16, mid: 450, midBand: 60, far: 2400, farBand: 400, nearMax: 120, midMax: 400, midDensity: 0.14, impCell: 256, leafTex: 1024, forestTex: 1024 },
    grass: { grid: 112, cell: 0.55 },
    shadow: { size: 2048, range: 75 },
    props: { bush: [45, 180], rock: [70, 260], max: [200, 700] },
    desert: { bush: [45, 190], grass: 85, max: [110, 420, 1100], tex: 1024 }, // (v0.117 사막) 덤불 [가까운 모양 끝, 먼 모양 끝] · 풀 끝 (m)
    sand: 1, // (v0.118) 바퀴에서 튀는 모래·먼지의 양
  },
  mid: {
    name: 'mid', noiseTex: true, dpr: 1.75, /* (v0.235 1.5였음: 안쪽 그림이 2.25배 크던 버그를 고치며 화면은 조금 더 또렷하게 — 그래도 장면을 그리는 픽셀은 예전의 60%) */ samples: 0, fxaa: true, envSize: 128, pmremSize: 64, envStep: 0.2, skySteps: 30, cloudShadow: 2,
    oceanDet: 192, oceanWaves: 40, oceanEvery: 1, lace: 1, fragWaves: 6, nearDeriv: true, bump: 1, far: [90, 800, 4000],
    minScale: 0.5, slowMs: 30, fastMs: 20,
    trees: { near: 45, band: 12, mid: 250, midBand: 45, far: 1600, farBand: 300, nearMax: 80, midMax: 250, midDensity: 0.1, impCell: 128, leafTex: 512, forestTex: 512, leafDensity: 0.75 },
    grass: { grid: 80, cell: 0.6 },
    shadow: { size: 1024, range: 50 },
    props: { bush: [30, 130], rock: [50, 190], max: [140, 450] },
    desert: { bush: [30, 150], grass: 62, max: [80, 320, 700], tex: 1024 },
    sand: 0.8,
  },
  low: {
    name: 'low', noiseTex: true, cheapNature: true, bloomDiv: 2, dpr: 1.35, /* (v0.235 1.25였음 — 장면을 그리는 픽셀은 예전의 75%) */ samples: 0, fxaa: true, envSize: 64, pmremSize: 64, envStep: 0.3, skySteps: 24, cloudShadow: 1,
    oceanDet: 128, oceanWaves: 32, oceanEvery: 1, lace: 1, fragWaves: 5, nearDeriv: true, bump: 1, far: [120, 1000, 5000],
    minScale: 0.45, slowMs: 30, fastMs: 20,
    trees: { near: 25, band: 8, mid: 80, midBand: 20, far: 650, farBand: 150, nearMax: 40, midMax: 80, midDensity: 0.2, impCell: 128, leafTex: 512, forestTex: 512, leafDensity: 0.55 },
    grass: { grid: 42, cell: 0.65 },
    shadow: null,
    props: { bush: [20, 90], rock: [30, 120], max: [70, 260] },
    desert: { bush: [20, 110], grass: 40, max: [50, 220, 380], tex: 512 },
    sand: 0.55,
  },
  // 아주 낮음 (v0.102 사용자 결정 "60fps가 안 나오면 '아주 낮음'을 새로"): 내장 그래픽 + 큰 화면용.
  //   풀 없음, 나무·덤불은 가까운 것만 3D, 길·땅·나무의 빛은 간단히(cheap: 번들거림 없이), 번짐은 4분의 1 크기
  min: {
    name: 'min', base: 'low', noiseTex: true, cheap: true, bloomDiv: 2, lod: 0.6, dpr: 1, samples: 0, fxaa: true, envSize: 64, pmremSize: 64, envStep: 0.3, skySteps: 16, cloudShadow: 1,
    oceanDet: 64, oceanWaves: 24, oceanEvery: 2, lace: 1, fragWaves: 3, nearDeriv: true, bump: 1, far: [120, 1000, 5000],
    minScale: 0.33, slowMs: 18.6, fastMs: 17.3,
    trees: { near: 14, band: 6, mid: 45, midBand: 14, far: 480, farBand: 120, nearMax: 20, midMax: 40, midDensity: 0.2, impCell: 128, leafTex: 512, forestTex: 512, leafDensity: 0.55 },
    grass: null,
    shadow: null,
    props: { bush: [10, 50], rock: [15, 70], max: [30, 120] },
    desert: { bush: [10, 70], grass: 24, max: [24, 130, 160], tex: 512 },
    sand: 0.35,
  },
};

// (v0.178 사용자 결정 "매우 높음 새로 추가") 매우 높음(ultra) = 예전 높음 그대로: 가장자리 MSAA 4배, 움직임 흐림도 원래 크기에서.
//   높음은 가장자리를 MSAA 대신 FXAA로 (중간·낮음과 같은 방식, 나뭇잎 가장자리도 그쪽 방식) — 나무·그림자·땅·차 모양 등 나머지는 둘이 같음.
//   사용자 PC 인텔 HD 4600 1080p 높음 사막에서 MSAA 풀기·지우기만 한 장 8ms쯤. 자동은 높음까지만 고름 (매우 높음은 메뉴에서)
TIERS.ultra = { ...TIERS.high, name: 'ultra', base: 'high' };
TIERS.high = { ...TIERS.high, samples: 0, fxaa: true };

// 메뉴 '그래픽'에서 고른 등급 (기기에 기억): 'auto' | 'min' | 'low' | 'mid' | 'high' | 'ultra'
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

// 그래픽 칩 이름으로 본 PC 등급 상한: 인텔 내장 = HD는 낮음 (v0.162 사용자 결정 — 실제 PC HD 4600에서 재 보니 중간은 처음 25초가 33fps, 낮음은 처음부터 48fps) · UHD(2017년부터)는 중간, 크롬북 등 ARM 그래픽 = 중간, 소프트웨어로 그림 = 낮음.
// 모르는 이름·외장 그래픽·애플·인텔 Iris·Arc는 null (= 지금처럼 높음)
export function gpuCap(name) {
  const s = String(name || '').toLowerCase();
  if (!s) return null;
  if (/swiftshader|llvmpipe|softpipe|microsoft basic render|software/.test(s)) return 'low';
  if (/videocore/.test(s)) return 'low';
  if (/intel/.test(s) && /\bu?hd\b/.test(s) && !/iris|\barc\b/.test(s)) return /\buhd\b/.test(s) ? 'mid' : 'low';
  if (/\bmali\b|mali-|powervr/.test(s)) return 'mid';
  // (v0.175 사용자 "노트북 … 발열이 심했어") 요즘 노트북의 내장 그래픽(인텔 Iris·Arc 내장, 라데온 내장)은 빠르지만 CPU와 같이 뜨거워짐 → 자동이면 중간. 따로 달린 Arc A·B, 라데온 RX·Pro는 높음
  if (/intel/.test(s) && (/iris/.test(s) || /\barc\b(\(tm\))?\s*(pro\s*)?(graphics|1[0-9]{2}[a-z]\b)/.test(s))) return 'mid';
  if (/radeon/.test(s) && !/\brx\b|\bpro\b|firepro|radeon vii/.test(s) && /radeon(\(tm\))?\s*(vega\s*\d+\s*|\d{3}m\s*)?graphics/.test(s)) return 'mid';
  return null;
}

// (v0.161 사용자 "해상도 폰 나 좋은 폰인데 낮음으로 되는 이유" — 예전엔 폰이면 성능을 안 보고 늘 '낮음'. 사용자 결정 "좋은 폰은 자동으로 '중간'")
//   그래픽 칩 이름으로 좋은 폰인지: 아이폰은 칩 이름을 안 알려 줘서 iOS 17 이상(= XS·XR부터), 아드레노 640번대·720번 이상·820번 이상, 말리 G76 이상(G610·G615는 코어 6개부터), 이모탈리스, 엑스클립스 900번대, PowerVR D-시리즈
export function phoneGood(name, ua = '') {
  const s = String(name || '').toLowerCase(); let m;
  if (/apple gpu/.test(s) || (!s && /iphone/i.test(ua))) return (m = /iphone os (\d+)/i.exec(ua)) ? +m[1] >= 17 : false;
  if ((m = /adreno[^0-9]*(\d{3})/.exec(s))) { const n = +m[1]; return (n >= 640 && n < 700) || (n >= 720 && n < 800) || n >= 820; }
  if (/immortalis/.test(s)) return true;
  if ((m = /xclipse[^0-9]*(\d{3})/.exec(s))) return +m[1] >= 900;
  if ((m = /mali-g(\d+)/.exec(s))) { const n = +m[1], c = /m[cp](\d+)/.exec(s), core = c ? +c[1] : 0; return n === 610 || n === 615 ? core >= 6 : n >= 76 && n < 100 ? core === 0 || core >= 7 : n >= 710; }
  return /powervr d-?series/.test(s);
}
const isPhone = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches && typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 600;

// (성능 피드백) 해상도를 끝까지 낮춰도 계속 느렸던 기기: 다음에 켤 때 이 등급부터 (메뉴 '그래픽'에서 자동을 다시 고르면 지움)
export const QUALITY_CAP_KEY = 'steerfone.quality.cap' + REDO;
const ORDER = ['low', 'mid', 'high', 'ultra'];
export const lowerTier = (a, b) => (b && ORDER.indexOf(b) >= 0 && ORDER.indexOf(b) < ORDER.indexOf(a) ? b : a);
export const tierBelow = (t) => ORDER[Math.max(0, ORDER.indexOf(t) - 1)];
function savedCap() {
  try { const v = localStorage.getItem(QUALITY_CAP_KEY); if (v === 'low' || v === 'mid') return v; } catch (e) { /* */ }
  return null;
}
export function saveCap(t) {
  try { if (t === 'low' || t === 'mid') localStorage.setItem(QUALITY_CAP_KEY, t); else localStorage.removeItem(QUALITY_CAP_KEY); } catch (e) { /* */ }
}

// 기기를 보고 고르는 등급: 폰 = 낮음 (v0.161 좋은 폰 = 중간), 태블릿 = 중간, PC·노트북 = 높음
// (성능 피드백) PC라도 그래픽 칩이 약하면(gpuCap) 낮춰 시작, 지난번에 끝까지 느렸으면(savedCap) 그 등급부터
export function autoTier(cap = savedCap()) {
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  let t = coarse ? (isPhone() ? (phoneGood((probeGL() || {}).gpu, navigator.userAgent) ? 'mid' : 'low') : 'mid') : 'high';
  if (!coarse) { const g = probeGL(); if (g) t = lowerTier(t, gpuCap(g.gpu)); }
  return lowerTier(t, cap);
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
  const c = qualityChoice(), t = c !== 'auto' ? c : autoTier();
  // (v0.161) 자동으로 '중간'이 된 폰: 예전 '낮음'보다 덜 매끄러워지지 않게 초당 48장 밑이면 해상도를 낮추고, 한참 낮춘 채면(3단계) 다음에 켤 때 '낮음'으로
  return c === 'auto' && t === 'mid' && isPhone() ? { ...TIERS.mid, slowMs: 21, fastMs: 17.6, capAt: 3 } : TIERS[t];
}

// (v0.212 사용자 "가끔 뚝 멈춰요") 그래픽 카드가 앞의 두 장을 아직 그리는 중이면 이번 박자는 건너뜀. 윈도우(Direct3D)에서만
//   그래픽이 화면 박자보다 느릴 때 넷째 장까지 쌓이면, 드라이버가 앞의 것이 다 끝날 때까지 한꺼번에 기다려서 1초에 세 번쯤 80~100ms씩 멈췄음 (사용자 PC에서 잼).
//   셋까지만 쌓으면 1초에 그리는 장수는 같고 안 멈춤 → 브라우저가 화면에 얹는 몫을 남겨 두려고 둘까지만
export class GpuQueue {
  constructor(gl, on = true) { this.gl = gl; this.on = on; this.q = []; this.t = 0; this.bad = 0; }
  static wants(gpu) { return /direct3d/i.test(gpu || ''); }
  // 이번엔 건너뛸지. 0.25초 동안 아무 신호가 없으면 한 장은 그냥 그림 (셰이더를 만드느라 오래 걸리는 중 등), 3초 내리 그러면 신호가 고장 난 기기라 끔
  full(now) {
    const { gl, q } = this; if (!this.on) return false; if (gl.isContextLost()) q.length = 0;
    while (q.length && gl.getSyncParameter(q[0], gl.SYNC_STATUS) === gl.SIGNALED) { gl.deleteSync(q.shift()); this.t = now; this.bad = 0; }
    if (q.length < 2) { this.t = now; return false; } if (now - this.t < 250) return true;
    this.t = now; if (++this.bad > 11) this.on = false; return false;
  }
  // 한 장을 다 시킨 뒤에
  mark() { if (!this.on) return; const { gl, q } = this, s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) q.push(s); gl.flush(); if (q.length > 4) gl.deleteSync(q.shift()); }
}

// 프레임이 느리면 그리는 해상도를 단계적으로 낮추고, 여유 있으면 다시 올림 (화면 크기는 그대로, 브라우저가 늘려 보여 줌)
// (v0.102) 컴퓨터의 낮음·아주 낮음은 60fps를 목표로 (폰·중간·높음은 예전 기준 그대로). 올려 봤다가 느려지면 도로 내리고 한동안 다시 안 올림.
//   (v0.104) 픽셀을 절반 가까이 줄여도 안 빨라지면 그래픽이 아니라 다른 것(느린 CPU·30fps 제한)이 막는 것 → 내려오기 시작한 해상도로 되돌리고 한동안 안 내림
//   (v0.105) 다른 창을 보고 온 시간·한두 번 멈칫한 프레임은 느린 걸로 안 침. 50Hz 모니터는 50fps가 목표 (예전엔 맨 아래까지 흐려져서 안 돌아옴)
//   맞춘 단계는 기기에 기억 → 다음엔 그 해상도에서 시작 (예전엔 켤 때마다 20초쯤 느리게 시작)
//   (v0.212) 맵마다 따로 기억 { q 등급, a 창 넓이, i 마지막 단계, m: { 맵: 단계 } } — 예전엔 하나만 기억해서, 가벼운 맵에서 맞춘 해상도로 도시를 시작해 처음 몇 초가 느리고 여러 번 바뀌었음
const RES_KEY = 'steerfone.res' + REDO;
export class DynRes {
  constructor(q, apply, keep = false, map = '') {
    this.q = q;
    this.apply = apply; // (scale) => 렌더러·후처리 크기 다시 맞추기
    this.keep = keep; this.map = map; // 맞춘 단계를 기억 (게임만 — 미리보기 페이지는 안 함)
    this.steps = [1, 0.88, 0.76, 0.66, 0.57, 0.5, 0.45, 0.39, 0.33].filter((s) => s >= q.minScale - 1e-6);
    this.i = 0;
    this.acc = 0; this.dts = []; // 이번 2초 동안의 프레임 간격들(ms)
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
    this.gap = 0; // 1초 넘는 프레임이 이어진 수
    this.hz = Infinity; // 지금까지 본 가장 짧은 간격(ms) = 화면이 한 번 바뀌는 시간 (60Hz 16.7, 50Hz 20)
    const pc = !(typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches), sixty = pc && (q.base === 'low' || q.name === 'low');
    this.slowMs = sixty ? q.sixty || 18.6 : q.slowMs; this.fastMs = sixty ? 17.3 : q.fastMs;
    this.path = []; // 내려온 자리들 [{ i, avg }] (안 빨라졌으면 그리로 되돌림)
    this.back = 0; // 되돌리기 바로 전의 시간(ms)
    this.noDown = 0; this.still = 120; this.floor = 0; // 안 내릴 시간(초), 다음번엔 두 배, 그때의 시간(ms): 이보다 훨씬 느려지면 바로 내림
    this.lock = 0; this.upT = -1; this.hold = 60; // 올린 뒤 느려져 도로 내리면 hold초(다음엔 두 배) 동안 안 올림
    this.begin();
  }
  // 어느 단계에서 시작할지: 이 맵에서 맞췄던 단계 → 없으면 방금 하던 맵의 단계(from) → 그것도 없으면 마지막으로 기억한 단계
  begin(from = null) { const r = this._saved(), i = (r && r.m && r.m[this.map]) ?? from ?? (r ? r.i : 0); this.i = i > 0 ? Math.min(i, this.steps.length - 1) : 0; }
  // 지난번과 같은 등급·거의 같은 창 크기(넓이 15% 안: 전체 화면으로 켜고 끄는 정도)일 때만
  _saved() { if (this.keep) try { const r = JSON.parse(localStorage.getItem(RES_KEY) || 'null'); if (r && r.q === this.q.name && Math.abs(Math.log(r.a / this._area())) < 0.16) return r; } catch (e) { /* 저장 안 되는 브라우저 */ } return null; }
  _save() { const r = this._saved(), m = { ...(r && r.m) }; if (this.map) m[this.map] = this.i; if (this.keep) try { localStorage.setItem(RES_KEY, JSON.stringify({ q: this.q.name, a: this._area(), i: this.i, m })); } catch (e) { /* */ } }
  get scale() { return this.steps[this.i]; }
  _area() { return typeof innerWidth === 'number' ? innerWidth * innerHeight : 1; }
  _set(i, wait) {
    this.i = i; this.apply(this.scale); this.wait = wait; this._save(); this.told = true;
  }
  // (v0.248) 필살기 컷신처럼 잠깐만 더 무거운 동안은 재지 않음 (그 1~2초 때문에 그 뒤로 계속 흐려지지 않게)
  pause() { this.acc = this.dts.length = 0; }
  // dtMs: 실제 프레임 간격(ms)
  frame(dtMs) {
    // 1초 넘는 프레임 = 다른 창·탭을 보고 온 것: 빼고 처음부터 다시 잼 (세 번 이어지면 정말 느린 것)
    if (dtMs > 1000) { if (++this.gap < 3) { this.acc = this.dts.length = 0; return; } } else this.gap = 0;
    const s = dtMs / 1000;
    this.age += s;
    if (this.upT >= 0) this.upT += s;
    if (this.lock > 0) this.lock -= s;
    if (this.noDown > 0) this.noDown -= s;
    if (this.wait > 0) { this.wait -= s; return; }
    this.acc += dtMs; this.dts.push(dtMs);
    if (this.acc < 2000) return; // 2초씩 재서
    const L = this.dts.sort((a, b) => a - b), n = L.length, top = L[n >> 1] * 3;
    let m = n, avg = 0;
    while (m > 1 && m > n - 3 && L[m - 1] > top) m--; // 한두 번 크게 멈칫한 것(셰이더 준비 등, 보통의 3배 넘게 걸린 프레임)은 뺌
    for (let k = 0; k < m; k++) avg += L[k] / m;
    this.hz = Math.min(this.hz, L[Math.floor(n * 0.1)]);
    this.acc = this.dts.length = 0;
    this.fps = 1000 / avg;
    if (this.frozen) return;
    if (!this.told && this.age > 25) { this.told = true; this._save(); } // (한 번도 안 바꿨으면 이대로 괜찮다는 것도 기억)
    const lim = this.hz > 19.3 && this.hz < 21.5 ? this.hz : 0; // 60fps를 못 보여 주는 모니터(48·50Hz)면 그 모니터의 최고 속도가 목표
    const slow = Math.max(this.slowMs, lim * 1.1), fast = Math.max(this.fastMs, lim * 1.04);
    if (this.onFloor) {
      const floor = this.i === this.steps.length - 1, cap = this.q.capAt; // (cap: 자동으로 '중간'이 된 폰은 이만큼 낮춘 채로 10초)
      if (cap ? this.i >= cap && this.age > 20 : floor && this.age > 20 && avg > slow * 1.5) {
        if (++this.floorFor >= 5) { const f = this.onFloor; this.onFloor = null; f(this.fps); }
      } else this.floorFor = 0;
    }
    // 화면이 자꾸 흐려졌다 또렷해졌다 하지 않게: 내릴 땐 두 번 연속 느릴 때 (v0.212 방금 올린 게 무리였으면 한 번 만에)
    // (처음 20초는 한 번만 느려도), 올릴 땐 네 번(8초) 연속 여유 있을 때, 바꾼 뒤 5초(처음엔 1초)는 그대로
    const early = this.age < 20, quick = early || avg > slow * 1.5 || (this.upT >= 0 && this.upT < 6); // (v0.105 전체 화면으로 키웠을 때처럼 갑자기 많이 느려져도 빨리)
    if (this.back) { // 되돌린 뒤 처음 잰 것: 그대로면 해상도 탓이 아님 → 한동안 안 내림. 더 느려졌으면 그사이 장면이 무거워졌던 것 → 바로 다시 내림
      if (avg < this.back * 1.12) { this.noDown = this.still; this.still = Math.min(1800, this.still * 2); this.floor = avg; } else this.slowFor = 9;
      this.back = 0;
    }
    if (avg > slow) {
      this.fastFor = 0;
      const P = this.path.find((p) => avg > p.avg * 0.95 && (this.scale / this.steps[p.i]) ** 2 < 0.6);
      if (P) { this.back = avg; this.path = []; this.slowFor = 0; this._set(P.i, 1); return; }
      if (this.i < this.steps.length - 1 && (this.noDown <= 0 || avg > this.floor * 1.2) && ++this.slowFor >= (quick ? 1 : 2)) {
        this.slowFor = 0;
        if (this.upT >= 0 && this.upT < 30) { this.lock = this.hold; this.hold = Math.min(600, this.hold * 2); } // 올린 게 무리였음
        this.upT = -1;
        this.path.push({ i: this.i, avg });
        // 많이 느리면 몇 단계를 한 번에 (픽셀 수에 비례한다고 보고 조금 덜)
        const want = this.scale * Math.sqrt(slow / avg) * 1.08;
        let k = this.i + 1;
        while (k < this.steps.length - 1 && this.steps[k] > want) k++;
        this._set(k, quick ? 1 : 5);
      }
      return;
    }
    this.slowFor = 0; this.path = [];
    if (avg < fast && this.i > 0 && this.lock <= 0) {
      if (++this.fastFor >= 4) { this.fastFor = 0; this.upT = 0; this._set(this.i - 1, 1); }
    } else this.fastFor = 0;
  }
}
