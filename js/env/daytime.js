// 시간 흐름: 레이스 진행(0~1)에 맞춰 늦은 오후 → 금빛 → 노을(중간) → 푸른 저녁(끝)
import { sunTransmit, ATMO } from './atmo.js';

// 전부 임시값
export const DAY = {
  startEl: 24, // 시작 해 높이 (도): 늦은 오후
  endEl: -6, // 끝: 해가 수평선 아래 6° (푸른 저녁)
  startAz: 232, endAz: 256, // 해 방향 (북쪽에서 시계 방향, 도): 남서 → 서남서, 바다 위로 짐
  ease: 1.6, // 클수록 해가 낮은(금빛) 시간이 길어짐
};

// (v0.116 사막 협곡, 사용자 결정 '한낮 → 노을'): 맵마다 해 흐름을 바꿈 — null이면 위 DAY (해안)
let PROFILE = DAY;
export function setDay(p) { PROFILE = p ? { ...DAY, ...p } : DAY; _lastT = NaN; }

// (v0.044 서킷, 사용자 결정 '낮 고정'): 해를 한 자리에 둠 { el, az } — null이면 진행 따라
let FIXED = null;
export function fixSun(f) { FIXED = f || null; _lastT = NaN; }

// 진행 t(0~1) → 해 높이·방향 (도). t = 0.5에서 해가 수평선에 닿음
export function sunAngles(t) {
  if (FIXED) return { el: FIXED.el, az: FIXED.az };
  t = Math.min(1, Math.max(0, t));
  const D = PROFILE;
  const el = t <= 0.5 ? D.startEl * (1 - t / 0.5) ** D.ease : D.endEl * ((t - 0.5) / 0.5) ** 0.8;
  const az = D.startAz + (D.endAz - D.startAz) * t;
  return { el, az };
}

// three.js 좌표 방향 (x = 동, y = 위, z = 남)
export function dirFrom(el, az) {
  const e = (el * Math.PI) / 180, a = (az * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}

// 화면 밝기 맞추기: 바닥 조도 E에 따라 노출. 사람 눈처럼 일부만 적응해서 해 진 뒤엔 실제로 어두워 보임
export const EXPOSURE = {
  key: 0.3, // 늦은 오후 노출 (임시값)
  Eref: 8, // 늦은 오후 바닥 조도 (대략)
  adapt: 0.55, // 1 = 어두워져도 늘 같은 밝기, 0 = 노출 고정 (임시값)
};
// el(도): 해가 지는 무렵엔 사진 찍듯 해 쪽 하늘에 맞춰 조금 어둡게 (하늘이 하얗게 날아가지 않게)
export function exposureFor(E, el = 90) {
  const { key, Eref, adapt } = EXPOSURE;
  const dip = 1 - 0.42 * Math.exp(-(((el - 1.5) / 4.5) ** 2));
  return key * (Eref / Math.max(E, 1e-7)) ** adapt * dip;
}
// 어두워질수록 푸른 색감 (0 ~ 1): 해가 수평선 아래로 0.5° → 6°
export function nightFor(el) {
  const t = Math.min(1, Math.max(0, (-0.5 - el) / 5.5));
  return t * t * (3 - 2 * t);
}

// 지금 빛 상태: 해 방향, 땅·구름 높이에서의 햇빛 색, 노출
// 같은 때를 다시 물으면 계산을 건너뜀 (자유 주행처럼 시간이 멈춰 있을 때)
let _lastT = NaN, _last = null;
export function lightAt(t) {
  if (t === _lastT) return _last;
  _lastT = t;
  _last = computeLight(t);
  return _last;
}
function computeLight(t) {
  const { el, az } = sunAngles(t);
  const dir = dirFrom(el, az);
  return {
    el, az, dir,
    ground: sunTransmit(5, dir), // 땅에 닿는 햇빛 비율 [r, g, b]
    sun: ATMO.sun,
  };
}
