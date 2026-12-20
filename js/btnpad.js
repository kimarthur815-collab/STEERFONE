// 버튼 운전 판 (v0.066 사용자 요청 "폰에서 버튼만으로 되게"): ◀ ▶ 조향 · 가속 · 브레이크 · 부스트 · 사이드
// 손가락마다 지금 어느 버튼 위에 있는지 봄 — 누른 채 옆 버튼으로 밀어도 그 버튼 (◀에서 ▶로 바로 넘어가기)
// 폰 한 대 모드(main.js)와 핸들 폰(phone.js)이 같이 씀
import { trackFingers } from './fingers.js';
export const BTN_KEYS = ['left', 'right', 'gas', 'brake', 'boost', 'side'];

// (v0.175) 손가락은 js/fingers.js가 따라감. adopt: 판이 뜨기 전부터 대고 있던 손가락을 받아 줄 때인지
export function bindBtnPad(root, onChange, adopt) {
  const st = { left: false, right: false, gas: false, brake: false, boost: false, side: false };
  const at = (x, y) => {
    const el = document.elementFromPoint(x, y);
    const b = el && el.closest && el.closest('[data-b]');
    return b && root.contains(b) ? b.dataset.b : null;
  };
  const F = trackFingers(root, { at, adopt, change: (on) => {
    for (const k of BTN_KEYS) st[k] = on.has(k);
    for (const b of root.querySelectorAll('[data-b]')) b.classList.toggle('on', st[b.dataset.b]);
    onChange(st);
  } });
  return { state: st, release: F.release };
}

// 누르고 있는 동안 서서히 끝까지 꺾이고, 떼면 가운데로 (1/초). 반대쪽을 누르면 돌아오는 빠르기로 넘어감
export const BTN_STEER = { in: 2.2, out: 5 };
export function btnRamp(cur, left, right, dt, r = BTN_STEER) {
  const kt = (right ? 1 : 0) - (left ? 1 : 0);
  const rate = kt !== 0 && kt * cur >= 0 ? r.in : r.out;
  return cur + Math.max(-rate * dt, Math.min(rate * dt, kt - cur));
}
