// 화면 기기가 폰인지 (폰 두 대로 할 때: 한 대는 게임 화면, 한 대는 핸들)
export const PHONE_DISPLAY = (() => {
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 600;
  return !!(coarse && small) || /[?&]phonedisplay\b/.test(location.search);
})();

// (v0.121 사용자 요청 "전체화면 굳이 안 눌러도 계속 되게") 메뉴 설정 '전체화면': 자동(기본) · 끔 — 이 기기에 기억
export const FS_KEY = 'steerfone.fs';
let FS_ON = (() => { try { return localStorage.getItem(FS_KEY) !== 'off'; } catch (e) { return true; } })();
export const fullscreenAuto = () => FS_ON;
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

// 전체화면 요청 (+ 가능하면 화면 방향 고정). 브라우저가 막으면 조용히 넘어감
// 아이폰 사파리는 웹페이지 전체화면을 지원하지 않음 (홈 화면에 추가해서 열면 주소창 없이 열림)
export function goFullscreen(orientation) {
  const el = document.documentElement;
  if (!FS_ON || isFull()) return Promise.resolve();
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return Promise.resolve();
  try {
    const p = req.call(el, { navigationUI: 'hide' });
    return Promise.resolve(p).then(() => {
      const so = window.screen.orientation;
      if (orientation && so && so.lock) return so.lock(orientation).catch(() => {});
    }).catch(() => {});
  } catch (e) {
    return Promise.resolve();
  }
}

// (v0.121) 전체화면 동안 Esc를 게임이 받음 (크롬·엣지 컴퓨터: 키보드 잠금). 예전엔 메뉴를 열려고 Esc를 누르면 전체화면이 풀렸음.
//   전체화면을 나가려면 Esc를 2초쯤 꾹 (브라우저가 화면 위에 알려 줌). 다른 브라우저는 그대로 (Esc를 누르면 풀리고, 다음 클릭·키에 다시 들어감)
function escLock() {
  const kb = window.navigator.keyboard;
  if (!kb || !kb.lock) return;
  if (isFull() && FS_ON) kb.lock(['Escape']).catch(() => {}); else kb.unlock();
}

// 들어오자마자 시도하고, 막히면(터치·클릭·키가 있어야 허용) 그다음 아무 데나 누르는 순간 — 풀린 뒤에도 다음에 누르면 다시
export function autoFullscreen(orientation) {
  const go = () => goFullscreen(orientation);
  go();
  for (const ev of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(ev, go, true);
  document.addEventListener('fullscreenchange', escLock);
  document.addEventListener('webkitfullscreenchange', escLock);
}

// 메뉴 설정에서 켜고 끔: 끄면 바로 전체화면을 나감
export function setFullscreenAuto(on) {
  FS_ON = !!on;
  try { localStorage.setItem(FS_KEY, FS_ON ? 'on' : 'off'); } catch (e) { /* 저장 안 되는 브라우저 */ }
  if (FS_ON) goFullscreen('landscape');
  else if (isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document).catch?.(() => {});
  escLock();
}
