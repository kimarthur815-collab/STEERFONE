// 화면 그리기만 빼고 진짜 게임을 빠르게 돌림 (main.js 그대로)
window.BF = (() => {
  const S = __sf, $ = (i) => document.getElementById(i), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  let T = performance.now(), sd = 1; const R = () => { sd = (sd + 0x6D2B79F5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const texts = new Map(), tips = new Map(), bad = [];
  const BAD = /undefined|NaN|\[object|Infinity|null|:60(\.|\b)|function|=>|\$\{/;
  const say = (m) => { if (bad.length < 40 && !bad.some((x) => x.split(' @')[0] === m)) bad.push(`${m} @${S.mode} t=${S.race ? S.race.time.toFixed(1) : '-'}`); };
  const vis = (e) => { for (let n = e; n && n !== document.body; n = n.parentElement) if (n.hidden) return false; return e.getClientRects().length > 0; };
  function scan() {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) { const t = n.nodeValue.trim(); if (!t || t.length > 200) continue; const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|TITLE)$/.test(p.tagName)) continue; if (BAD.test(t) && vis(p)) say(`글 "${t}" (${p.id || p.className || p.tagName})`); }
  }
  function tip() { for (const id of ['tip', 'react', 'react2', 'retire', 'retire2', 'own', 'own2', 'elim', 'elim2', 'endCd', 'notes', 'notes2', 'wrong', 'wrong2', 'dRate', 'dRate2', 'conn', 'finNote', 'finishTitle', 'bitCont']) { const e = $(id); if (!e || e.classList.contains('off') || !vis(e)) continue; const t = e.innerText.replace(/\s+/g, ' ').trim().replace(/\d+(\.\d+)?/g, '#'); if (t) { const k = `${id}: ${t}`; tips.set(k, (tips.get(k) || 0) + 1); } } }
  const drive = (c, st, wild) => { // 길 따라 + 가끔 엉뚱하게
    const t = S.track; if ((st.t = (st.t || 0) - 1) <= 0) { st.m = R() < wild ? 1 + Math.floor(R() * 5) : 0; st.t = st.m ? 8 + R() * 40 : 30 + R() * 120; st.boost = R() < 0.5; st.cap = 90 + R() * 160; }
    const i = (Math.max(0, c.hint) + 10 + Math.round(c.kmh / 12)) % t.count, d = wrap(Math.atan2(t.y[i] - c.y, t.x[i] - c.x) - c.heading);
    const o = { steer: Math.max(-1, Math.min(1, -2.6 * d)), w: c.kmh < st.cap, s: false, sp: false, f: st.boost && R() < 0.96, r: false };
    if (st.m === 1) { o.steer = 1; } else if (st.m === 2) { o.steer = -1; } else if (st.m === 3) { o.w = false; o.s = true; } else if (st.m === 4) { o.sp = true; } else if (st.m === 5) { o.r = R() < 0.03; }
    return o; };
  const key = (code, down, st) => { if (!!st[code] === down) return; st[code] = down; window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true })); };
  const s1 = {}, s2 = {}, k2 = {}, k1 = {};
  function step(n, o = {}) { // n장
    const W = S.world; if (!W._bf) { W._bf = 1; W.render = () => { W._frameNo = (W._frameNo || 0) + 1; W.time += 1 / 30; }; }
    for (let f = 0; f < n; f++) {
      if (['race', 'free'].includes(S.mode) && !o.idle) {
        const a = drive(S.car, s1, o.wild ?? 0.25), K = S.KB; K.a = K.d = false; K.steer = a.steer; K.w = a.w; K.s = a.s; K.sp = a.sp; K.f = a.f; if (a.r) { key('KeyR', true, k1); key('KeyR', false, k1); }
        const p2 = S.others.find((c) => c.p2); if (p2) { const b = drive(p2, s2, o.wild ?? 0.25); key('ArrowLeft', b.steer < -0.25, k2); key('ArrowRight', b.steer > 0.25, k2); key('ArrowUp', b.w, k2); key('ArrowDown', b.s, k2); key('ShiftRight', b.sp, k2); key('Enter', b.f, k2); if (b.r) { key('Slash', true, k2); key('Slash', false, k2); } }
      }
      S.frame(T += 1000 / 30);
      if (f % 3 === 0) { tip(); check(); }
      if (f % 30 === 0) scan();
      if (o.until && o.until()) return f;
    }
    return -1;
  }
  let pr = null;
  // 점수 화면 살피기: 줄 순서 = 합계 순서, 등수 겹침 없음
  function scoreCheck() {
    const SC = S.score, res = SC && SC.res; if (!res) { say('점수 결과 없음'); return null; }
    const rk = res.rows.map((r) => r.rank).sort().join(), od = res.rows.map((r) => r.order).sort().join(), n = res.rows.length, want = [...Array(n).keys()].map((k) => k + 1).join();
    if (rk !== want) say(`합계 등수가 ${rk}`); if (od !== want) say(`들어온 차례가 ${od}`);
    const top = res.rows.find((r) => r.rank === 1); if (top.id !== res.winner) say('우승과 1등이 다름');
    if (SC.done) { const dom = [...document.querySelectorAll('#scRows .sc-row')].map((li) => ({ id: li.dataset.id, i: +li.style.getPropertyValue('--i'), rank: +li.querySelector('.sc-rank').textContent, tot: li.querySelector('.sc-total').textContent, t: li.innerText.replace(/\s+/g, ' ') })).sort((a, b) => a.i - b.i);
      dom.forEach((d, k) => { const r = res.rows.find((x) => x.id === d.id); if (r.rank !== k + 1 || d.rank !== k + 1) say(`점수판 줄 ${k + 1}번째가 ${r.rank}등 (${d.rank}로 보임)`); });
      return dom.map((d) => d.t); }
    return res.rows.map((r) => [r.name, r.order, r.rank, r.total]);
  }
  function check() {
    const m = S.mode, r = S.race;
    if (r && ['race', 'grid'].includes(m)) {
      const st = r.standings(), cs = [...document.querySelectorAll('#tRows .tRow')];
      if (cs.length && cs.length !== r.racers.length) say(`순위표 줄 ${cs.length} ≠ 차 ${r.racers.length}`);
      const L = S.track.length; for (const q of r.racers) { const p = r.progress(q), tp = q.car.teleported || 0; if (!q.done && q._p !== undefined && q._tp === tp && Math.abs(p - q._p) > L * 0.7 && !q.car.out) say(`진행 거리가 한 바퀴 튐 (${q.car.kind}) ${q._p.toFixed(0)}→${p.toFixed(0)}`); q._p = p; q._tp = tp; }
      const lap = +$('lap').textContent; if (m === 'race' && !(lap >= 1 && lap <= r.laps)) say(`바퀴 표시 ${lap}/${r.laps}`);
    }
    for (const c of [S.car, ...S.others]) for (const f of ['x', 'y', 'z', 'u', 'v', 'heading']) if (!Number.isFinite(c[f])) say(`숫자 아님 ${c.kind} ${f}`);
  }
  return { S, $, step, scan, scoreCheck, vis, tips, bad, seed: (v) => { sd = v; }, get T() { return T; }, R };
})();
