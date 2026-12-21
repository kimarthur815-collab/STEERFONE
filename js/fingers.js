// 손가락 따라가기 (v0.175 사용자 "가끔 가속이나 브레이크 안건드려지는 판 있는데 맵 바꾸면 그러는 것 같아서"): 화면 단추판·페달이 같이 씀
// 까닭: 맵을 바꾸면 페이지를 다시 불러오는데, 모양(css)이 오기 전 잠깐 사이에 엄지가 화면에 닿아 조금 움직이면 브라우저가 '화면 밀기'로 알고
//   그 손가락을 가져감(pointercancel). 그러면 그 엄지를 뗄 때까지 다른 손가락의 포인터 이벤트도 하나도 안 보내 줌 —
//   한 엄지를 댄 채로는 가속·브레이크를 아무리 눌러도 안 먹는 판이 됨 (tests/fingers.test.mjs, 진짜 터치로 재현함).
// 고침 하나: 페이지 맨 첫 글자(<html style="touch-action:none">)부터 화면 밀기를 막음.
// 고침 둘: 여기서 두 가지 신호를 같이 봄. 한쪽이 끊기는 때가 서로 달라서 둘 중 하나는 늘 옴. 같은 손가락이 양쪽에 잡혀도 '어디를 눌렀나'만 보니 괜찮음.
//   터치 이벤트   — 브라우저가 한 손가락을 가져가도 옴
//   포인터 이벤트 — 다시 불러오기 전부터 대고 있던 손가락이 남아 있어도 옴 (이때 새 페이지에는 터치 이벤트가 안 옴). 마우스·펜도 이쪽
// at(x, y) → 그 자리의 단추 이름(없으면 null), change(Set) ← 지금 눌린 이름들이 바뀔 때마다,
// adopt() → 판이 뜨기 전부터(로딩 화면) 대고 있던 손가락을 받아 줄 때인지 (받으면 조금 움직이는 순간부터 먹음)
export function trackFingers(root, { at, change, adopt = () => false }) {
  const P = new Map(), T = new Map(); // 포인터 번호 · 터치 번호 → { x, y, k 단추 이름, touch 손가락인지 }
  let was = '';
  const tell = () => {
    const on = new Set(); for (const m of [P, T]) for (const f of m.values()) if (f.k) on.add(f.k);
    const now = [...on].sort().join(); if (now !== was) { was = now; change(on); }
  };
  // 같은 손가락이 포인터와 터치로 잇달아 옴 → 같은 자리면 다시 안 찾음
  // (v0.188 다른 쪽 신호의 '같은 자리'만 씀 — 예전엔 자기 앞 자리도 0.6px 안이면 써서, 엄지를 천천히 밀면 옆 단추로 안 넘어감)
  const keyAt = (x, y, self) => { for (const m of [P, T]) if (m !== self) for (const f of m.values()) if (Math.abs(f.x - x) < 0.01 && Math.abs(f.y - y) < 0.01) return f.k; return at(x, y); };
  const put = (m, id, e, touch) => { const k = keyAt(e.clientX, e.clientY, m); m.set(id, { x: e.clientX, y: e.clientY, k, touch }); };
  const dropTouch = (but) => { for (const [id, f] of P) if (f.touch && id !== but) P.delete(id); };
  root.addEventListener('pointerdown', (e) => {
    const touch = e.pointerType === 'touch';
    if (touch && e.isPrimary) dropTouch(e.pointerId); // 첫 손가락 = 그 전 손가락은 다 떼었음 (뗐다는 소식을 놓쳤어도 여기서 풀림)
    put(P, e.pointerId, e, touch);
    try { root.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    tell();
    e.preventDefault();
  });
  root.addEventListener('pointermove', (e) => {
    if (!P.has(e.pointerId) && !(e.pointerType === 'touch' && adopt())) return;
    put(P, e.pointerId, e, e.pointerType === 'touch');
    tell();
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(ev, (e) => { if (P.delete(e.pointerId)) tell(); });

  // e.touches = 지금 화면에 닿아 있는 손가락 모두 → 빠진 것은 뗀 것
  const sync = (e) => { const now = new Set([...e.touches].map((t) => t.identifier)); for (const id of T.keys()) if (!now.has(id)) T.delete(id); if (!now.size) dropTouch(); };
  const on = (ev, fn) => root.addEventListener(ev, (e) => { fn(e); sync(e); tell(); if (e.cancelable) e.preventDefault(); }, { passive: false });
  on('touchstart', (e) => { for (const t of e.changedTouches) put(T, t.identifier, t, true); });
  on('touchmove', (e) => { for (const t of e.changedTouches) if (T.has(t.identifier) || adopt()) put(T, t.identifier, t, true); });
  for (const ev of ['touchend', 'touchcancel']) on(ev, (e) => { for (const t of e.changedTouches) T.delete(t.identifier); });

  // (v0.179 사용자 "폰을 핸들로 할 때 드리프트하면 브레이크가 계속 눌러짐") 안전장치: 화면 어디서든 터치 이벤트가 오면, 브라우저가 아는 '지금 닿아 있는 손가락' 중
  //   이 판에서 누르기 시작한 게 하나도 없으면 이 판의 터치 손가락은 다 뗀 것 (뗐다는 소식이 이 판에 안 왔어도 — 다른 엄지를 계속 대고 있어도 풀림)
  if (typeof document !== 'undefined' && root.contains) {
    const guard = (e) => {
      if (!T.size && ![...P.values()].some((f) => f.touch)) return;
      for (const t of e.touches) if (t.target && root.contains(t.target)) return;
      T.clear(); for (const [id, f] of P) if (f.touch) P.delete(id);
      tell();
    };
    for (const ev of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) document.addEventListener(ev, guard, { passive: true, capture: true });
  }
  const release = () => { P.clear(); T.clear(); tell(); };
  if (typeof window !== 'undefined') { window.addEventListener('blur', release); document.addEventListener('visibilitychange', () => { if (document.hidden) release(); }); } // (알림 창 등으로 화면을 떠나면 떼어 줌)
  return { release, get size() { return P.size + T.size; } };
}

// (v0.183 사용자 "2P 기울기로 폰 했을 때 복귀버튼 안눌림") 누르는 순간 바로 먹는 단추
// 까닭: 폰 브라우저는 다른 손가락이 화면에 닿아 있으면(페달을 밟은 채) 새로 누른 손가락에 'click'을 안 만들어 줌 → onclick 단추는 안 눌림.
//   손가락이 닿는 순간(pointerdown · touchstart)에 바로 부름. 같은 손가락으로 둘 다 오니 0.4초 안의 것은 한 번만. 키보드 Enter·스페이스(click, detail 0)도 받음
export function pressNow(el, fn) {
  let t = -1e9;
  const go = (e) => { const now = performance.now(); if (now - t < 400) return; t = now; fn(e); };
  el.addEventListener('pointerdown', (e) => { if (!e.button) go(e); });
  el.addEventListener('touchstart', go, { passive: true });
  el.addEventListener('click', (e) => { if (!e.detail) go(e); });
}
