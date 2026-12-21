// (v0.175) 손가락 따라가기: 브라우저가 한 손가락의 신호를 끊어도 다른 손가락은 먹어야 함 (js/fingers.js)
import assert from 'node:assert/strict';
import { trackFingers, pressNow } from '../js/fingers.js';

// 화면 흉내: 왼쪽 절반 '왼쪽', 오른쪽 절반 '가속'
function pad(opt = {}) {
  const L = {}, log = [], root = { addEventListener: (t, f) => { (L[t] = L[t] || []).push(f); }, setPointerCapture() {} };
  const F = trackFingers(root, { at: (x) => (x < 50 ? 'left' : x < 100 ? 'gas' : null), change: (on) => log.push([...on].sort().join('+') || '-'), ...opt });
  const fire = (t, e) => { for (const f of L[t] || []) f({ cancelable: true, preventDefault() {}, ...e }); };
  const ptr = (t, id, x, more) => fire(t, { pointerId: id, pointerType: 'touch', clientX: x, clientY: 5, ...more });
  const tch = (t, changed, all) => fire(t, { changedTouches: changed.map(([i, x]) => ({ identifier: i, clientX: x, clientY: 5 })), touches: all.map(([i, x]) => ({ identifier: i, clientX: x, clientY: 5 })) });
  return { F, log, ptr, tch, now: () => log[log.length - 1] || '-' };
}

{ // 보통: 포인터와 터치가 같이 와도 한 번만 눌린 것으로
  const p = pad();
  p.ptr('pointerdown', 1, 20, { isPrimary: true }); p.tch('touchstart', [[0, 20]], [[0, 20]]);
  p.ptr('pointerdown', 2, 80); p.tch('touchstart', [[1, 80]], [[0, 20], [1, 80]]);
  assert.equal(p.now(), 'gas+left');
  p.ptr('pointermove', 1, 60); p.tch('touchmove', [[0, 60]], [[0, 60], [1, 80]]); // 왼쪽에서 가속 쪽으로 밀기
  assert.equal(p.now(), 'gas');
  p.ptr('pointerup', 2, 80); p.tch('touchend', [[1, 80]], [[0, 60]]);
  assert.equal(p.now(), 'gas');
  p.ptr('pointerup', 1, 60); p.tch('touchend', [[0, 60]], []);
  assert.equal(p.now(), '-'); assert.equal(p.F.size, 0);
  assert.deepEqual(p.log, ['left', 'gas+left', 'gas', '-']);
}
{ // 사용자가 겪은 일: 왼쪽 엄지를 브라우저가 가져감(pointercancel) → 그 뒤로 포인터 이벤트가 하나도 안 옴, 터치 이벤트만 옴
  const p = pad();
  p.ptr('pointerdown', 1, 20, { isPrimary: true }); p.tch('touchstart', [[0, 20]], [[0, 20]]); p.ptr('pointercancel', 1, 20);
  assert.equal(p.now(), 'left'); // 왼쪽도 계속 눌린 것
  p.tch('touchstart', [[1, 80]], [[0, 20], [1, 80]]); assert.equal(p.now(), 'gas+left');
  p.tch('touchend', [[1, 80]], [[0, 20]]); assert.equal(p.now(), 'left');
  p.tch('touchstart', [[1, 80]], [[0, 20], [1, 80]]); p.tch('touchend', [[0, 20]], [[1, 80]]); assert.equal(p.now(), 'gas');
  p.tch('touchend', [[1, 80]], []); assert.equal(p.now(), '-');
}
{ // 거꾸로: 페이지를 다시 불러오기 전부터 대고 있던 손가락 때문에 터치 이벤트가 안 옴 → 포인터만으로
  const p = pad();
  p.ptr('pointerdown', 5, 80); assert.equal(p.now(), 'gas'); p.ptr('pointerup', 5, 80); assert.equal(p.now(), '-');
}
{ // 뗐다는 소식을 놓쳐도 다음 첫 손가락에서 풀림 · 화면을 떠나면 release
  const p = pad();
  p.ptr('pointerdown', 1, 80, { isPrimary: true }); p.ptr('pointerdown', 9, 20, { isPrimary: true }); assert.equal(p.now(), 'left');
  p.F.release(); assert.equal(p.now(), '-'); assert.equal(p.F.size, 0);
}
{ // 판이 뜨기 전부터 대고 있던 손가락: adopt일 때만, 움직이는 순간부터
  let ok = false; const p = pad({ adopt: () => ok });
  p.ptr('pointermove', 3, 80); assert.equal(p.now(), '-'); // 출발 신호 동안은 안 받음 (부정 출발이 되지 않게)
  ok = true; p.ptr('pointermove', 3, 81); assert.equal(p.now(), 'gas'); p.ptr('pointerup', 3, 81); assert.equal(p.now(), '-');
  p.ptr('pointermove', 4, 80, { pointerType: 'mouse' }); assert.equal(p.now(), '-'); // 마우스는 지나가기만 한 것
}
// 페이지 맨 첫 글자부터 화면 밀기를 막아야 함 (css가 오기 전에 닿은 엄지)
{ const { readFileSync } = await import('node:fs'); for (const f of ['index.html', 'phone.html', 'play.html']) assert.match(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').slice(0, 200), /<html[^>]*style="touch-action:none"/, f); }
console.log('fingers ok');

{ // (v0.183) 복귀 단추: 페달을 밟은 채 누르면 폰이 click을 안 만듦 → 닿는 순간 한 번만
  const L = {}, el = { addEventListener: (t, f) => { (L[t] = L[t] || []).push(f); } };
  let n = 0; pressNow(el, () => n++);
  const fire = (t, e = {}) => { for (const f of L[t] || []) f(e); };
  fire('pointerdown', { button: 0 }); fire('touchstart'); // 같은 손가락이 두 신호로
  assert.equal(n, 1);
  fire('click', { detail: 1 }); // 다른 손가락이 없을 때 뒤따라오는 click은 무시
  assert.equal(n, 1);
  fire('pointerdown', { button: 2 }); // 마우스 오른쪽 단추는 아님
  assert.equal(n, 1);
  const t0 = performance.now(); while (performance.now() - t0 < 420) { /* 0.4초 */ }
  fire('touchstart'); // 페달을 밟은 채 누름: 터치만 와도 먹음
  assert.equal(n, 2);
  while (performance.now() - t0 < 840) { /* */ }
  fire('click', { detail: 0 }); // 키보드
  assert.equal(n, 3);
}
