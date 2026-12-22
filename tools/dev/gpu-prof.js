// 그래픽 시간 재기 (v0.177): 실제 컴퓨터 브라우저에서 게임 페이지(?q=high&noshell)를 열고 레이스를 시작한 뒤 이 글을 콘솔·JS 실행으로 넣음.
//   그리기(draw call)마다 GPU 시간을 EXT_disjoint_timer_query_webgl2로 재서 물체·재질별로 더해 보여 줌. 화면은 멈추고(TEST.manual) 같은 장면을 여러 번 그림.
//   await PERF.full()  → 한 장 전체 GPU ms (가운데 값)        await PERF.prof(4)  → 그리기별 ms 표 (그림자 단계는 '그림자 ' 붙음)
//   보기: 사용자 PC 인텔 HD 4600 1080p '높음' 사막 — 한 장 41ms (땅 6.8 · 길 6.6 · 내 차 6.5 · 후처리 5.2 · MSAA 풀기·지우기 ~8 · 그림자 ~3)
(() => {
  const S = window.__sf, W = S.world, r = W.renderer, gl = r.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) throw new Error('이 브라우저는 GPU 시간을 못 잼');
  S.TEST.manual = true; S.TEST.rdt = 1 / 60; W.dyn.frame = () => {}; W.dyn.i = 0; W.resize();
  const P = (window.PERF = { S, W, r, gl, ext, R0: W.render.bind(W) }), wait = (ms) => new Promise((q) => setTimeout(q, ms));
  const read = async (q) => { let n = 0; while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) && n++ < 900) await wait(3); const v = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); return v; };
  P.full = async (n = 14) => {
    for (let i = 0; i < 10; i++) { P.R0(1 / 60, 16.7); gl.flush(); } // (그래픽 칩 빠르기가 오르게)
    const qs = []; for (let i = 0; i < n; i++) { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); P.R0(1 / 60, 16.7); gl.endQuery(ext.TIME_ELAPSED_EXT); gl.flush(); qs.push(q); }
    const v = []; for (const q of qs) v.push(await read(q)); v.sort((a, b) => a - b); return +v[n >> 1].toFixed(2);
  };
  const tag = new Map(), mark = (o, k) => o && o.isObject3D && o.traverse((q) => { if (!tag.has(q)) tag.set(q, k); });
  for (const k of ['ground', 'farGround', 'verge', 'desertProps', '_meSport']) mark(W[k], k);
  (W.opponents || []).forEach((o) => mark(o, 'opp')); W.scene.children.forEach((o, i) => mark(o, `#${i}${o.name ? ':' + o.name : ''}`));
  P.prof = async (N = 3) => {
    const A = new Map(), rb0 = r.renderBufferDirect, rb = rb0.bind(r), qs = [];
    r.renderBufferDirect = (c, sc, geo, mat, o, gr) => { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); rb(c, sc, geo, mat, o, gr); gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push([(mat.isMeshDepthMaterial ? '그림자 ' : '') + (tag.get(o) || '후처리') + ' | ' + (mat.name || mat.type), q]); };
    try { for (let i = 0; i < N; i++) { P.R0(1 / 60, 16.7); gl.flush(); } } finally { r.renderBufferDirect = rb0; }
    for (const [k, q] of qs) A.set(k, (A.get(k) || 0) + (await read(q)) / N);
    return [...A].map(([k, v]) => [k, +v.toFixed(2)]).sort((a, b) => b[1] - a[1]);
  };
  // (v0.203) 아래 셋은 사용자 PC에서 셰이더를 고칠 때 씀. 그림판이 메모리 어디에 잡히느냐로 후처리가 1.0↔1.8ms로 바뀌니, 판끼리 견주지 말고 같은 자리에서 번갈아 잴 것
  const meds = async (qs) => { const v = []; for (const q of qs) v.push(await read(q)); v.sort((a, b) => a - b); return v.length ? +v[v.length >> 1].toFixed(2) : 0; };
  const timed = (qs, f) => { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); try { return f(); } finally { gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); } };
  // await PERF.span(W.post.final, 'render') → obj[key]() 한 번의 GPU ms
  P.span = async (obj, key, n = 11) => { const own = Object.hasOwn(obj, key), f = obj[key], qs = []; obj[key] = function (...a) { return timed(qs, () => f.apply(this, a)); }; try { for (let i = 0; i < n + 4; i++) { P.R0(1 / 60, 16.7); gl.flush(); } } finally { if (own) obj[key] = f; else delete obj[key]; } return meds(qs.slice(4)); };
  // P.mk(재질, (m) => { m.fragmentShader = … }) → 값(uniforms)을 같이 쓰는 고친 재질. await PERF.ab(그물, { base: null, 새것: P.mk(…) }) → 그 그물만 번갈아 그려 잰 ms
  P.mk = (mat, f) => { const m = mat.clone(); m.uniforms = mat.uniforms; m.defines = { ...mat.defines }; if (f) f(m); m.needsUpdate = true; return m; };
  P.ab = async (mesh, V, n = 11) => { const rb0 = r.renderBufferDirect, rb = rb0.bind(r), names = Object.keys(V), Q = names.map(() => []), w = document.getElementById('gl').width; let cur = 0;
    r.renderBufferDirect = (c, sc, geo, mat, o, gr) => { const t = r.getRenderTarget(); if (o !== mesh || !t || t.width !== w) { rb(c, sc, geo, mat, o, gr); return; } timed(Q[cur], () => rb(c, sc, geo, V[names[cur]] || mat, o, gr)); };
    try { for (let i = 0; i < (n + 1) * names.length; i++) { cur = i % names.length; P.R0(1 / 60, 16.7); if (i < names.length) gl.finish(); else gl.flush(); } } finally { r.renderBufferDirect = rb0; }
    const out = {}; for (let k = 0; k < names.length; k++) out[names[k]] = await meds(Q[k].slice(1)); return out; };
  return 'PERF 준비됨';
})();
