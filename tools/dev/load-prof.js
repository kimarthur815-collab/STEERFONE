// 사용자 PC에서 불러오기·맵 바꾸기를 재는 도구 (게임엔 안 들어감). tools/dev/pc.html이 게임 코드보다 먼저 넣음
//   await __until(__all) 맵 넷이 다 될 때까지 · __rep() 단계마다 걸린 ms, 길게 멈춘 일, 받은 양 · await __swap('city', 'race') 맵 바꾸는 데 걸린 ms (?gl: GL 부르는 시간도)
(() => {
  // 창이 가려져 있어도 진짜처럼 돌게: 일꾼 시계(4ms)로 타이머와 rAF(16.7ms)를 돌림
  Object.defineProperty(document, 'hidden', { get: () => false }); Object.defineProperty(document, 'visibilityState', { get: () => 'visible' });
  const raf = [], T = new Map(); let id = 1e6, lastF = 0; const run = (f, ...a) => { try { f(...a); } catch (e) { __err.push(String(e && e.stack || e).slice(0, 400)); } };
  const st = window.setTimeout, ct = window.clearTimeout;
  window.setTimeout = (f, ms = 0, ...a) => { if (typeof f !== 'function') return st(f, ms, ...a); T.set(++id, [performance.now() + (+ms || 0), () => f(...a)]); return id; };
  window.clearTimeout = (i) => { if (!T.delete(i)) ct(i); };
  window.requestAnimationFrame = (f) => { raf.push([++id, f]); return id; }; window.cancelAnimationFrame = (i) => { const k = raf.findIndex((x) => x[0] === i); if (k >= 0) raf.splice(k, 1); };
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),4)'])));
  w.onmessage = () => { const t = performance.now(); for (const [i, [at, f]] of [...T]) if (at <= t && T.delete(i)) run(f); if (t - lastF >= 16.2) { lastF = t; for (const [, f] of raf.splice(0)) run(f, t); } };
  window.__err = []; addEventListener('error', (e) => __err.push(e.message)); addEventListener('unhandledrejection', (e) => __err.push(String(e.reason && e.reason.stack || e.reason).slice(0, 400)));
  window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) __long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] });
  if (/[?&]gl\b/.test(location.search)) { window.__gl = {}; const G = WebGL2RenderingContext.prototype; for (const k of ['shaderSource', 'compileShader', 'createProgram', 'linkProgram', 'bufferData', 'texImage2D', 'texSubImage2D', 'texStorage2D', 'getProgramParameter', 'getActiveUniform', 'getUniformLocation', 'getActiveAttrib', 'getAttribLocation', 'readPixels', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'getExtension']) { const o = G[k]; G[k] = function (...a) { const t = performance.now(), r = o.apply(this, a), x = __gl[k] || (__gl[k] = [0, 0]); x[0]++; x[1] += performance.now() - t; return r; }; } }
  window.__rep = () => { const M = performance.getEntriesByType('mark').map((m) => [m.name, m.startTime]), out = {}; let cur = ''; for (let i = 0; i < M.length; i++) { const [n, t] = M[i]; if (n.startsWith('map ')) cur = n + ' @' + Math.round(t); (out[cur] || (out[cur] = [])).push(n.replace('world ', '') + ' ' + Math.round((M[i + 1] || [0, t])[1] - t)); } for (const k in out) out[k] = out[k].join(', ');
    return { out, done: M.filter((m) => m[0] === 'done').map((m) => Math.round(m[1])), long: __long.filter((x) => x[1] > 60), err: __err, kb: Math.round(performance.getEntriesByType('resource').reduce((a, x) => a + x.transferSize, 0) / 1024), gl: window.__gl && Object.fromEntries(Object.entries(__gl).map(([k, v]) => [k, v[0] + 'x ' + v[1].toFixed(0)])), sw: !!navigator.serviceWorker.controller, now: Math.round(performance.now()) }; };
  window.__until = (f, ms = 40000) => new Promise((r) => { const t0 = performance.now(), c = () => { if (f() || performance.now() - t0 > ms) r(performance.now()); else setTimeout(c, 4); }; c(); });
  window.__all = () => window.__sf && __sf.MADE.size >= 4 && [...__sf.MADE.values()].every((j) => j.e);
  window.__swap = async (v, mode = 'race') => { // 메뉴로 → 맵 고르기 → 그 맵
    const q = (s) => document.querySelector(s); if (__sf.mode === 'lobby') q('#lbMain .kb').click(); else if (__sf.mode !== 'menu') { document.getElementById('menuBtn').click(); await __until(() => !document.getElementById('pzBox').hidden, 2000); document.getElementById('pzMenu').click(); await __until(() => __sf.mode === 'menu', 3000); }
    q(`#mModes [data-v=${mode}]`).click(); document.getElementById('startBtn').click(); await __until(() => !document.getElementById('pkNext').offsetParent === false, 3000); document.getElementById('pkNext').click(); await __until(() => q('#mapCards [data-map]'), 2000);
    const t = performance.now(); q(`#mapCards [data-map=${v}]`).click(); await __until(() => __sf.ready && ['grid', 'race', 'free'].includes(__sf.mode)); return Math.round(performance.now() - t); };
})();
