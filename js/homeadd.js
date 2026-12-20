// 아이폰 '주소창 없이 하기' 안내 (v0.166 사용자 "사파리에서 전체화면 되게 해놓음?")
//   아이폰은 어느 브라우저든 웹페이지 전체화면이 막혀 있음 (아이패드·안드로이드·PC는 됨) → 홈 화면에 추가해서 열면 주소창이 없음.
//   공유 단추가 있는 곳이 사파리 버전마다 달라서 그 한 줄만 바꿈 (27: 주소창 왼쪽 단추 안 · 26: 점 세 개 안 · 그 전: 바로 보임). 안내가 필요 없으면 null
import { ko } from './ko.js';
export function homeAdd(ua, { standalone = false, full = false } = {}) {
  if (!/iPhone|iPod/.test(ua) || standalone || full) return null;
  if (!/Safari\//.test(ua) || /\bLine\//.test(ua)) return null; // 인스타·카톡 안: '홈 화면에 추가'가 없음 (open.html이 먼저 사파리로 보냄)
  const v = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\//.test(ua) ? 0 : +(ua.match(/Version\/(\d+)/) || [])[1] || 0;
  return { where: v >= 27 ? ko('안 보이면 주소창 왼쪽 단추 안에 있어요') : v === 26 ? ko('안 보이면 점 세 개 단추 안에 있어요') : '' };
}
