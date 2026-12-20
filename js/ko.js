// 말 (v0.171 사용자 "언어 추가하고 싶은데 자동으로 영어나 한국어 선택되는 거 … 수동선택은 좀 그런데"): 이 기기가 쓰는 말에 한국어가 있으면 한국어, 없으면 영어. 고르는 단추는 없음
//   코드엔 한국어를 그대로 쓰고 ko로 감싸기만 함: ko('시작') · ko`${n}초 뒤` → 영어면 js/lang/en.js에서 찾아 바꿈 (값 자리는 {0} {1} …, 없으면 한국어 그대로)
//   페이지(index.html·phone.html)에 적힌 글도 여기서 바꿈. 빠진 말은 tests/lang.test.mjs가 알려 줌. 시험할 땐 주소에 ?lang=en
import { EN as WORDS } from './lang/en.js'; // (필요할 때만 받으면 좋지만, 모듈 맨 위 await는 사파리에서 순서가 꼬이는 버그가 있어서 늘 같이 받음 — 압축하면 17KB)

const web = typeof document !== 'undefined' && typeof location !== 'undefined';
function pick() { // (페이지 맨 위에서 먼저 정해 둠 — window.__lang. 여기 것은 그게 없는 미리보기 페이지용)
  const q = /[?&]lang=(ko|en)\b/.exec(location.search); if (q) return q[1];
  const L = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'ko'];
  return [...L].some((l) => /^ko\b/i.test(l)) ? 'ko' : 'en';
}
export const LANG = web ? window.__lang || pick() : 'ko';
const EN = LANG === 'en' ? WORDS : null;
const fill = (e, v) => (typeof e === 'function' ? e(...v) : e.replace(/\{(\d)\}/g, (_, i) => v[i]));
const TPL = new WeakMap(); // 템플릿마다 찾은 영어 (같은 자리의 템플릿은 늘 같은 배열)
export function ko(s, ...v) {
  if (typeof s === 'string') { const e = EN && EN[s]; return e === undefined || e === null ? s : e; }
  if (EN) {
    let e = TPL.get(s);
    if (e === undefined) { let k = s[0]; for (let i = 0; i < v.length; i++) k += `{${i}}${s[i + 1]}`; e = EN[k] ?? null; TPL.set(s, e); }
    if (e !== null) return fill(e, v);
  }
  let o = s[0]; for (let i = 0; i < v.length; i++) o += v[i] + s[i + 1]; return o;
}
// 받침에 따라 붙는 말: josa('해안 고가', '으로', '로') → '해안 고가로', josa('크롬', '을', '를') → '크롬을' (영어면 낱말만)
export const josa = (w, a, b) => { if (EN) return w; const n = (w.charCodeAt(w.length - 1) - 0xac00) % 28; return w + (n === 0 || (n === 8 && b === '로') ? b : a); };

// 페이지에 적힌 글: 글 조각마다 찾아 바꿈. 어순이 다른 문장은 그 자리에 data-en으로 통째로 적어 둠
if (EN) {
  const H = /[가-힣]/, tr = (t) => { const k = t.replace(/\s+/g, ' ').trim(), e = EN[k]; return e === undefined ? t : t.replace(t.trim(), () => e); };
  for (const el of document.querySelectorAll('[data-en]')) el.innerHTML = el.dataset.en;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode, p = n.parentNode.nodeName; if (p !== 'SCRIPT' && p !== 'STYLE' && H.test(n.data)) n.data = tr(n.data); }
  for (const el of document.querySelectorAll('[aria-label], [placeholder], [alt], [title]')) for (const a of ['aria-label', 'placeholder', 'alt', 'title']) { const t = el.getAttribute(a); if (t && H.test(t)) el.setAttribute(a, tr(t)); }
  document.title = tr(document.title); document.documentElement.classList.add('tr');
}
