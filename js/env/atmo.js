// 대기 산란 (하늘 색): 레일리(파란 하늘) + 미(해 주변 뿌연 금빛) + 오존(해 진 뒤 푸른 하늘)
// Hillaire(2020) 방식: 투과율 표 + 다중 산란 표를 미리 구워 두고 하늘을 그림.
// GLSL(하늘 그리기)과 JS(햇빛 색 계산)가 같은 상수를 씀. 단위 m
export const ATMO = {
  Re: 6360e3, // 지구 반지름
  Ra: 6460e3, // 대기 끝
  betaR: [5.802e-6, 13.558e-6, 33.1e-6], Hr: 8000,
  // 바닷가 습한 공기: 미 산란을 맑은 날 기본값보다 많게 (임시값)
  betaMs: 8.1e-6, betaMe: 9e-6, Hm: 1200, g: 0.88,
  betaO: [0.65e-6, 1.881e-6, 0.085e-6],
  groundAlbedo: 0.08, // 아래(바다)에서 되튀는 빛
  sun: 22, // 햇빛 세기 (화면 노출은 따로 맞춤)
  sunR: 0.0047, // 지구 그림자 경계를 해 크기만큼 부드럽게 (rad)
};

// 미리보기에서 값 바꿔 보기용: ?atmo={"msScale":0.5}
export const TUNE = { msScale: 1 };
if (typeof location !== 'undefined') {
  try {
    const q = new URLSearchParams(location.search).get('atmo');
    if (q) { const o = JSON.parse(q); for (const k of Object.keys(o)) (k in TUNE ? TUNE : ATMO)[k] = o[k]; }
  } catch (e) { /* 무시 */ }
}

export const LUT = { tW: 256, tH: 64, msN: 32, vW: 192, vH: 160 };

const f = (x) => x.toExponential(6);
const H = Math.sqrt((ATMO.Ra - ATMO.Re) * (ATMO.Ra + ATMO.Re));

export const ATMO_GLSL = /* glsl */ `
const float A_RE = ${f(ATMO.Re)};
const float A_RA = ${f(ATMO.Ra)};
const float A_H = ${f(H)};
const vec3 A_BR = vec3(${ATMO.betaR.map(f).join(', ')});
const float A_HR = ${f(ATMO.Hr)};
const float A_BMS = ${f(ATMO.betaMs)};
const float A_BME = ${f(ATMO.betaMe)};
const float A_HM = ${f(ATMO.Hm)};
const float A_G = ${ATMO.g.toFixed(3)};
const vec3 A_BO = vec3(${ATMO.betaO.map(f).join(', ')});
const float A_GALB = ${ATMO.groundAlbedo.toFixed(3)};
const float A_SUN = ${ATMO.sun.toFixed(2)};
const float A_SUNR = ${ATMO.sunR.toFixed(5)};
const float A_PI = 3.14159265;
const float A_MSS = ${TUNE.msScale.toFixed(3)};
const float A_TW = ${LUT.tW.toFixed(1)}, A_TH = ${LUT.tH.toFixed(1)}, A_MSN = ${LUT.msN.toFixed(1)};

float aDensR(float h) { return exp(-max(h, 0.0) / A_HR); }
float aDensM(float h) { return exp(-max(h, 0.0) / A_HM); }
float aDensO(float h) { return max(0.0, 1.0 - abs(h - 25000.0) / 15000.0); }
vec3 aExt(float h) { return A_BR * aDensR(h) + vec3(A_BME * aDensM(h)) + A_BO * aDensO(h); }

// 지구 중심에서 r0 떨어진 곳에서, 위쪽과 이루는 cos가 mu인 방향으로 갈 때 반지름 r 구와 만나는 거리 (안 만나면 -1)
// (r0-r)(r0+r)로 계산해서 지구 크기 숫자끼리 빼며 생기는 정밀도 손실을 막음
vec2 aRaySphere(float r0, float mu, float r) {
  float b = r0 * mu, c = (r0 - r) * (r0 + r), d = b * b - c;
  if (d < 0.0) return vec2(-1.0);
  d = sqrt(d);
  return vec2(-b - d, -b + d);
}
float aPhaseR(float mu) { return 3.0 / (16.0 * A_PI) * (1.0 + mu * mu); }
float aCS(float mu, float g) {
  float g2 = g * g;
  return 3.0 / (8.0 * A_PI) * ((1.0 - g2) * (1.0 + mu * mu)) / ((2.0 + g2) * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-4), 1.5));
}
// 해 바로 둘레는 밝고 좁게(금빛 후광), 넓은 쪽은 은은하게
float aPhaseM(float mu) { return 0.62 * aCS(mu, A_G) + 0.38 * aCS(mu, 0.45); }

// 투과율 표 좌표 (Bruneton 2017): r = 지구 중심 거리, mu = 위쪽과의 cos
vec2 aTransUv(float r, float mu) {
  float rho = sqrt(max(0.0, (r - A_RE) * (r + A_RE)));
  float b = r * mu;
  float disc = b * b - (r - A_RA) * (r + A_RA);
  float d = max(0.0, -b + sqrt(max(disc, 0.0)));
  float dmin = A_RA - r, dmax = rho + A_H;
  float xmu = clamp((d - dmin) / max(dmax - dmin, 1.0), 0.0, 1.0);
  float xr = clamp(rho / A_H, 0.0, 1.0);
  return vec2(0.5 / A_TW + xmu * (1.0 - 1.0 / A_TW), 0.5 / A_TH + xr * (1.0 - 1.0 / A_TH));
}
// 다중 산란 표 좌표: (해 높이 cos, 고도)
vec2 aMsUv(float h, float muS) {
  float x = clamp(muS * 0.5 + 0.5, 0.0, 1.0), y = clamp(sqrt(max(h, 0.0) / (A_RA - A_RE)), 0.0, 1.0);
  return vec2(0.5 / A_MSN + x * (1.0 - 1.0 / A_MSN), 0.5 / A_MSN + y * (1.0 - 1.0 / A_MSN));
}
`;

// 투과율·다중 산란 표를 쓰는 함수들 (uTrans, uMs 텍스처가 있는 셰이더에서만)
export const ATMO_LUT_GLSL = /* glsl */ `
uniform sampler2D uTrans, uMs;
// 해 쪽 투과율. 지구 그림자 경계는 해 크기만큼 부드럽게
vec3 aSunT(float r, float muS) {
  float muHor = -sqrt(max(0.0, (r - A_RE) * (r + A_RE))) / r;
  float vis = smoothstep(muHor - A_SUNR, muHor + A_SUNR, muS);
  if (vis <= 0.0) return vec3(0.0);
  return texture2D(uTrans, aTransUv(r, max(muS, muHor))).rgb * vis;
}
// 위치 ro(지구 중심 기준)에서 rd로 걸어가며 쌓이는 하늘빛 (tLimit까지). trans: 남은 투과율
vec3 aMarch(vec3 ro, vec3 rd, vec3 s, float tLimit, int N, out vec3 trans) {
  float r0 = length(ro), mu0 = dot(ro, rd) / r0;
  vec2 gG = aRaySphere(r0, mu0, A_RE), gA = aRaySphere(r0, mu0, A_RA);
  float tmax = gG.x > 0.0 ? gG.x : gA.y;
  tmax = min(tmax, tLimit);
  float nu = dot(rd, s), pR = aPhaseR(nu), pM = aPhaseM(nu);
  vec3 L = vec3(0.0), T = vec3(1.0);
  float tPrev = 0.0;
  for (int i = 0; i < 64; i++) {
    if (i >= N) break;
    float k = (float(i) + 1.0) / float(N);
    float tNew = tmax * k * k;
    float dt = tNew - tPrev, t = tPrev + 0.5 * dt;
    tPrev = tNew;
    vec3 p = ro + rd * t;
    float rp = length(p), hp = rp - A_RE, muS = dot(p, s) / rp;
    vec3 sR = A_BR * aDensR(hp);
    float sM = A_BMS * aDensM(hp);
    vec3 ext = aExt(hp);
    vec3 S = aSunT(rp, muS) * (sR * pR + sM * pM) + texture2D(uMs, aMsUv(hp, muS)).rgb * (sR + sM) * A_MSS;
    vec3 segT = exp(-ext * dt);
    L += T * S * (1.0 - segT) / max(ext, vec3(1e-12));
    T *= segT;
  }
  trans = T;
  return L * A_SUN;
}
`;

// ---------- JS 버전 (CPU에서 햇빛 색 계산) ----------
const raySphere = (r0, mu, r) => {
  const b = r0 * mu, c = (r0 - r) * (r0 + r), d = b * b - c;
  if (d < 0) return [-1, -1];
  const q = Math.sqrt(d);
  return [-b - q, -b + q];
};
// out 배열에 써 넣음 (매 프레임 쓰여서 새 배열을 만들지 않게)
const extinction = (h, out) => {
  h = Math.max(h, 0);
  const o = Math.max(0, 1 - Math.abs(h - 25000) / 15000);
  const r = Math.exp(-h / ATMO.Hr), m = Math.exp(-h / ATMO.Hm) * ATMO.betaMe;
  for (let k = 0; k < 3; k++) out[k] = ATMO.betaR[k] * r + m + ATMO.betaO[k] * o;
  return out;
};
const _e = [0, 0, 0];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 높이 h(m)에서 해 방향 s(단위 벡터 [x, y(위), z])로 남는 빛의 비율 [r, g, b] (지구 그림자 경계 부드럽게)
export function sunTransmit(h, s) {
  const r0 = ATMO.Re + h;
  const muHor = -Math.sqrt((r0 - ATMO.Re) * (r0 + ATMO.Re)) / r0;
  const vis = smooth(muHor - ATMO.sunR, muHor + ATMO.sunR, s[1]);
  if (vis <= 0) return [0, 0, 0];
  const mu = Math.max(s[1], muHor);
  const len = raySphere(r0, mu, ATMO.Ra)[1];
  const od = [0, 0, 0];
  const M = 48;
  for (let j = 0; j < M; j++) {
    const t0 = len * (j / M) ** 2, t1 = len * ((j + 1) / M) ** 2, t = (t0 + t1) / 2;
    const e = extinction(Math.sqrt(t * t + 2 * r0 * mu * t + r0 * r0) - ATMO.Re, _e);
    for (let k = 0; k < 3; k++) od[k] += e[k] * (t1 - t0);
  }
  return od.map((x) => Math.exp(-x) * vis);
}

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
export { lum };
