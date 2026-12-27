// 영어로 켠 화면에 한국어가 뜨는지 지켜봄 (사용자 "영어로 할 때 한국어 있나 확인해"): 페이지보다 먼저 넣음 → window.__han = Map(글 → 어디)
//   화면의 글 · 이름표(aria-label 따위) · 그림판에 쓰는 글(fillText) · 물어보는 창 · 복사와 공유. js/ko.js가 바꿔 준 다음에 봄
(() => {
  const H = /[ㄱ-ㆎ가-힣]/, S = (window.__han = new Map()), A = ['aria-label', 'placeholder', 'alt', 'title', 'value'];
  const add = (t, where) => { t = String(t).replace(/\s+/g, ' ').trim(); if (!H.test(t)) return; t = t.slice(0, 140); if (!S.has(t)) S.set(t, where); };
  const path = (e) => { const L = []; for (; e && e.nodeType === 1 && L.length < 4; e = e.parentElement) { L.unshift(e.id ? '#' + e.id : e.nodeName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : '')); if (e.id) break; } return L.join(' > '); };
  const seen = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const text = (n) => { const p = n.parentElement; if (p && H.test(n.data) && !/^(SCRIPT|STYLE|TITLE)$/.test(p.nodeName)) add(n.data, `${seen(p) ? '보임' : '숨음'} ${path(p)}`); };
  const attr = (e) => { for (const a of A) { const v = e.getAttribute && e.getAttribute(a); if (v && H.test(v)) add(v, `${a} ${path(e)}`); } };
  const look = (n) => { if (!n || !n.isConnected) return; if (n.nodeType === 3) return text(n); if (n.nodeType !== 1 && n.nodeType !== 9) return; const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); if (n.nodeType === 1) attr(n); while (w.nextNode()) { const q = w.currentNode; q.nodeType === 3 ? text(q) : attr(q); } };
  window.__hanLook = () => { look(document.body); add(document.title, '창 제목'); return [...S]; };
  let on = false; document.addEventListener('DOMContentLoaded', () => setTimeout(() => { on = true; look(document.body); }, 0)); // (그 전에는 아직 js/ko.js가 안 와서 페이지에 적힌 한국어 그대로임)
  new MutationObserver((L) => setTimeout(() => { if (!on) return; for (const m of L) { if (m.type === 'childList') m.addedNodes.forEach(look); else if (m.type === 'attributes') m.target.isConnected && attr(m.target); else look(m.target); } }, 0)).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: A });
  for (const P of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) if (P) for (const k of ['fillText', 'strokeText']) { const f = P.prototype[k]; P.prototype[k] = function (t, ...a) { if (H.test(t)) add(t, `그림판 ${((new Error().stack || '').split('\n')[2] || '').trim().slice(0, 120)}`); return f.call(this, t, ...a); }; }
  for (const k of ['alert', 'confirm', 'prompt']) { const f = window[k]; window[k] = function (t, ...a) { add(t, k); return f.call(window, t, ...a); }; }
  const C = navigator.clipboard; if (C && C.writeText) { const f = C.writeText.bind(C); try { C.writeText = (t) => { add(t, '복사'); return f(t); }; } catch (e) { /* 못 바꾸는 브라우저 */ } }
  const sh = navigator.share; try { navigator.share = function (d) { for (const k in d || {}) add(d[k], `공유 ${k}`); return sh ? sh.call(navigator, d) : Promise.resolve(); }; } catch (e) { /* */ }
  const tl = Object.getOwnPropertyDescriptor(Document.prototype, 'title'); Object.defineProperty(document, 'title', { configurable: true, get() { return tl.get.call(document); }, set(v) { add(v, '창 제목'); tl.set.call(document, v); } });
})();
