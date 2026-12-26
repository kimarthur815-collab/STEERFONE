// 달리는 화면에서 보이는 글·단추끼리 겹치는지: OVL.scan() → [이름A, 이름B, 겹친 크기, 글]
window.OVL = (() => {
  const seenOp = (e) => { let o = 1; for (let n = e; n && n !== document.documentElement; n = n.parentElement) { if (n.hidden) return 0; const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden') return 0; o *= +c.opacity; if (o < 0.25) return 0; } return o; };
  const name = (e) => { let n = e, s = []; for (let k = 0; n && n !== document.body && k < 4; k++, n = n.parentElement) { if (n.id) { s.unshift('#' + n.id); break; } s.unshift(n.className && typeof n.className === 'string' ? '.' + n.className.split(' ')[0] : n.tagName.toLowerCase()); } return s.join(' '); };
  const root = (e) => { for (let n = e; n && n !== document.body; n = n.parentElement) if (n.id) return n.id; return ''; };
  const SKIP = 'load,lobby,menu,pick,ruleCard,score,finish,pause,pzBox,rotate,glLost,names,qr,toast'.split(',');
  function list() {
    const L = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) { const t = n.nodeValue.trim(); if (!t) continue; const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|TITLE|NOSCRIPT)$/.test(p.tagName) || SKIP.some((id) => p.closest('#' + id))) continue; if (!seenOp(p)) continue; const r = document.createRange(); r.selectNodeContents(n); for (const q of r.getClientRects()) if (q.width > 1 && q.height > 1) { const cut = (q.height - parseFloat(getComputedStyle(p).fontSize) * 0.82) / 2, y0 = q.top + Math.max(0, cut), y1 = q.bottom - Math.max(0, cut); L.push({ e: p, n: name(p), r: root(p), t, x0: q.left, x1: q.right, y0, y1 }); } }
    for (const e of document.querySelectorAll('#soloBtnPad button, .bpad button, #soloShift button, #menuBtn, #hud svg, #hud canvas')) { if (!seenOp(e)) continue; const q = e.getBoundingClientRect(); if (q.width > 4 && q.height > 4) L.push({ e, n: name(e), r: e.id || root(e), t: `[${e.tagName}]`, x0: q.left, x1: q.right, y0: q.top, y1: q.bottom, box: 1 }); }
    return L; }
  function scan() {
    const L = list(), out = new Map(), W = innerWidth, H = innerHeight;
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (!a.box && (a.x0 < -2 || a.x1 > W + 2 || a.y0 < -2 || a.y1 > H + 2) && a.x1 > 0 && a.y1 > 0 && a.x0 < W && a.y0 < H) out.set(`${a.n} 화면 밖`, [a.n, '화면 밖', Math.round(Math.max(-a.x0, a.x1 - W, -a.y0, a.y1 - H)), a.t.slice(0, 40)]);
      for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue; if (a.box && b.box) continue; if ((a.box || b.box) && a.r === b.r) continue; const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); if (ox > 3 && oy > 3) { const k = [a.n, b.n].sort().join(' × '); if (!out.has(k)) out.set(k, [k, `${Math.round(ox)}x${Math.round(oy)}`, `"${a.t.slice(0, 34)}" "${b.t.slice(0, 34)}"`]); } } }
    return [...out.values()]; }
  return { scan, list };
})();
