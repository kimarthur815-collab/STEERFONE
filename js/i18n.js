// (v0.166 사용자 요청 "언어 선택 자동으로 … 자동으로 되게") 언어: 한국어 · 영어
//   기본 = 자동: 이 브라우저·폰의 첫 번째 언어가 한국어(ko…)면 한국어, 아니면 영어. 해외 게임잼에서 여는 사람은 영어로 봄.
//   설정 '언어'에서 고르면 이 기기에 기억 (steerfone.lang = 'ko' | 'en', 없으면 자동). 주소에 ?lang=en|ko 를 붙이면 이 창만 그 언어.
//   글은 LL('한국어', 'English')로 그 자리에서 고름 (숫자·이름이 들어간 글도 같이). HTML에 박힌 글은 trDom()이 사전(DOM_EN)으로 바꿈.
//   폰과 주고받는 값(예: next '완료')은 한국어 그대로 두고, 보여 줄 때만 바꿈. 노드(테스트)에선 한국어.
export const LANG_KEY = 'steerfone.lang';

// langs: navigator.languages, saved: 기억한 값, q: location.search → 'ko' | 'en'
export function pickLang(langs, saved, q = '') {
  const m = /[?&]lang=(ko|en)\b/.exec(q || '');
  if (m) return m[1];
  if (saved === 'ko' || saved === 'en') return saved;
  const first = (langs || []).find((x) => typeof x === 'string' && x) || '';
  return /^ko\b/i.test(first) ? 'ko' : 'en';
}

export function savedLang() { try { const v = localStorage.getItem(LANG_KEY); return v === 'ko' || v === 'en' ? v : 'auto'; } catch (e) { return 'auto'; } }
export function setSavedLang(v) { try { if (v === 'ko' || v === 'en') localStorage.setItem(LANG_KEY, v); else localStorage.removeItem(LANG_KEY); } catch (e) { /* 저장 안 되는 브라우저 */ } }
// 자동이면 무엇이 될지 (설정에 '자동 (English)'처럼 보여 줌)
export const autoLang = () => (typeof navigator === 'undefined' ? 'ko' : pickLang(navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]));

export const LANG = (() => {
  if (typeof document === 'undefined') return globalThis.__SF_LANG === 'en' ? 'en' : 'ko';
  const nav = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
  const s = savedLang();
  return pickLang(nav, s === 'auto' ? null : s, location.search);
})();
export const EN = LANG === 'en';
if (typeof document !== 'undefined') document.documentElement.lang = LANG;

// 그 자리에서 고르기: LL('출발', 'Go')
export const LL = (ko, en) => (EN ? en : ko);

// HTML에 박힌 한국어 글·속성을 사전으로 바꿈 (앞뒤 빈칸은 그대로). 사전에 없는 글은 그대로 둠
const ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];
export function trDom(root, dict) {
  if (!EN || !root) return;
  const KO = /[\uAC00-\uD7A3]/;
  const tr = (t) => { const k = t.trim(); if (!k || !KO.test(k)) return null; const v = dict[k]; return v === undefined ? null : t.replace(k, v); };
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentNode && /^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const nodes = []; for (let n = w.nextNode(); n; n = w.nextNode()) nodes.push(n);
  for (const n of nodes) { const v = tr(n.nodeValue); if (v !== null) n.nodeValue = v; }
  if (root === document.body) { const v = tr(document.title); if (v !== null) document.title = v; }
  for (const el of root.querySelectorAll ? root.querySelectorAll('[' + ATTRS.join('],[') + ']') : []) {
    for (const a of ATTRS) { const t = el.getAttribute(a); if (t) { const v = tr(t); if (v !== null) el.setAttribute(a, v); } }
  }
}
// 사전에 없는 한국어가 남았나 (시험용): root 안의 글 중 사전에 없는 것들
export function missingDom(texts, dict) { const KO = /[\uAC00-\uD7A3]/; return [...new Set(texts.map((t) => t.trim()).filter((t) => t && KO.test(t) && dict[t] === undefined))]; }

// 탈것 고르기 '다음' 단추 밑 글: 게임↔폰 사이엔 한국어 값('완료' · '2P 고르기' · '출발' · '맵 고르기')이 오가고 보여 줄 때만 바꿈
const NEXT_EN = { 완료: 'Done', '2P 고르기': 'Pick 2P', 출발: 'Go', '맵 고르기': 'Pick map' };
export const nextLabel = (v) => (EN && NEXT_EN[v] ? NEXT_EN[v] : v);
