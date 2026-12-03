// 화면 기기가 폰인지 (폰 두 대로 할 때: 한 대는 게임 화면, 한 대는 핸들)
export const PHONE_DISPLAY = (() => {
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 600;
  return !!(coarse && small) || /[?&]phonedisplay\b/.test(location.search);
})();

// 전체화면 요청 (+ 가능하면 화면 방향 고정). 브라우저가 막으면 조용히 넘어감
// 아이폰 사파리는 웹페이지 전체화면을 지원하지 않음
export function goFullscreen(orientation) {
  const el = document.documentElement;
  if (document.fullscreenElement || document.webkitFullscreenElement) return Promise.resolve();
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return Promise.resolve();
  try {
    const p = req.call(el, { navigationUI: 'hide' });
    return Promise.resolve(p).then(() => {
      if (orientation && screen.orientation && screen.orientation.lock) return screen.orientation.lock(orientation).catch(() => {});
    }).catch(() => {});
  } catch (e) {
    return Promise.resolve();
  }
}

// 들어오자마자 시도하고, 막히면(터치가 있어야 허용) 아무 데나 터치하는 순간
export function autoFullscreen(orientation) {
  const go = () => goFullscreen(orientation);
  go();
  window.addEventListener('pointerdown', go, true);
  window.addEventListener('keydown', go, true);
}
