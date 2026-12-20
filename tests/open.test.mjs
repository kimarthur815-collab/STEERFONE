// 앱 안 브라우저(인스타·카톡 …) 알아보기와 바깥으로 여는 주소 (open.html · index.html 맨 위) — 실행: node tests/open.test.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const R = new URL('../', import.meta.url), cut = (f, id) => readFileSync(new URL(f, R), 'utf8').match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1];
const OPEN = new Function(cut('open.html', 'open-logic') + '\nreturn OPEN;')();
const gate = new Function('window', 'location', 'navigator', 'sessionStorage', 'document', 'history', cut('index.html', 'open-gate'));
const HOME = 'https://kimarthur815-collab.github.io/STEERFONE/';
const A = (v, tail) => `Mozilla/5.0 (Linux; Android 15; SM-S921N Build/AP3A${v}) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/142.0.0.0 Mobile Safari/537.36${tail}`;
const I = (tail) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${tail}`;
const INAPP = [
  ['instagram', A('; wv', ' Instagram 410.0.0.53.71 Android (35/15; 480dpi; 1080x2340; samsung; SM-S921N; ko_KR)')], ['instagram', I('Mobile/22H20 Instagram 421.0.6.37.52 (iPhone15,2; iOS 18_7; ko_KR)')],
  ['threads', A('; wv', ' Barcelona 400.0.0.30.71 Android (35/15)')], ['threads', I('Mobile/22H20 Barcelona 400.0.0.30.71 (iPhone15,2; iOS 18_7)')],
  ['facebook', A('; wv', ' [FB_IAB/FB4A;FBAV/530.0.0.48.74;IABMV/1;]')], ['facebook', I('Mobile/15E148 [FBAN/FBIOS;FBAV/550.0.0.34.65;FBDV/iPhone15,2]')], ['messenger', A('; wv', ' [FB_IAB/Orca-Android;FBAV/480.0.0.1;]')],
  ['kakao', A('; wv', ';KAKAOTALK 25.9.1 (INAPP)')], ['kakao', I('Mobile/15E148 KAKAOTALK/25.9.1 (INAPP)')], ['line', A('; wv', ' Line/15.12.0/IAB')], ['line', I('Mobile/15E148 Safari Line/15.12.0')],
  ['naver', A('; wv', ' NAVER(inapp; search; 2000; 12.14.1)')], ['naver', I('Mobile/22H20 NAVER(inapp; search; 2000; 12.14.1; 15PRO)')], ['tiktok', I('Mobile/15E148 musical_ly_41.2.0 BytedanceWebview/d8a21c6')],
  ['x', I('Mobile/22H20 Twitter for iPhone/11.2')], ['everytime', A('; wv', ' everytimeApp')], ['other', A('; wv', '')],
];
const PLAIN = [
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36', 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0', I('Version/18.6 Mobile/15E148 Safari/604.1'), I('CriOS/142.0.0.0 Mobile/15E148 Safari/604.1'), I('Mobile/15E148') /* 홈 화면에 추가한 것 */,
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Whale/4.33.325.17 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15',
];
// index.html 문지기: 어디로 보내는지 (안 보내면 null)
function run(ua, { q = '', stay = null, top = true, bot = false, store = true } = {}) {
  let to = null; const win = {}; win.top = top ? win : {}; const kv = { 'steerfone.stay': stay };
  const ss = store ? { getItem: (k) => kv[k] ?? null, setItem: (k, v) => { kv[k] = v; } } : { getItem() { throw new Error(); }, setItem() { throw new Error(); } };
  let url = null; const loc = { search: q, hash: '', href: HOME + q, replace: (u) => { to = u; } };
  gate(win, loc, { userAgent: ua, webdriver: bot }, ss, { documentElement: { style: {} } }, { state: null, replaceState: (a, b, u) => { url = u; } });
  return { to, left: !!win.__toShell, stay: kv['steerfone.stay'], url };
}
for (const [id, ua] of INAPP) {
  assert.equal(OPEN.app(ua)?.id, id, ua);
  const r = run(ua, { q: '?join=AB12CD' }); assert.equal(r.to, HOME + 'open.html?join=AB12CD', id); assert.ok(r.left);
  assert.equal(run(ua, { stay: '1' }).to, null); assert.equal(run(ua, { top: false }).to, null); assert.equal(run(ua, { bot: true }).to, null);
  const s = run(ua, { q: '?join=AB12CD&stay=1' }); assert.equal(s.to, null); assert.equal(s.stay, '1'); assert.equal(s.url, HOME + '?join=AB12CD');
  assert.equal(run(ua, { q: '?stay=1', store: false }).to, null, '저장이 막힌 앱에서도 그냥 여기서 하기');
}
for (const ua of PLAIN) { assert.equal(OPEN.app(ua), null, ua); assert.equal(run(ua, { q: '?join=AB12CD' }).to, null, ua); }
// 여는 주소: 친구 방 링크는 그대로, 이 페이지가 쓰는 말은 빠짐
const way = (k, href = HOME + 'open.html?join=AB12CD') => { const ua = INAPP[k][1]; return OPEN.way(OPEN.app(ua), OPEN.ios(ua, 5), href); }, at = (id, ios) => INAPP.findIndex(([i, u]) => i === id && /iPhone/.test(u) === ios);
const enc = encodeURIComponent(HOME + '?join=AB12CD');
assert.equal(OPEN.game(HOME + 'open.html?join=AB12CD&nochrome=1&openpage=1&stay=1'), HOME + '?join=AB12CD'); assert.equal(OPEN.game(HOME + 'open.html'), HOME);
assert.deepEqual(way(at('instagram', true)), { url: 'instagram://extbrowser/?url=' + enc, meta: 1 }); assert.deepEqual(way(at('threads', true)), { url: 'barcelona://extbrowser/?url=' + enc, meta: 1 });
assert.equal(way(at('kakao', true)).url, 'kakaotalk://web/openExternal?url=' + enc); assert.equal(way(at('kakao', false)).url, 'kakaotalk://web/openExternal?url=' + enc);
assert.equal(way(at('line', false)).url, HOME + '?join=AB12CD&openExternalBrowser=1'); assert.deepEqual(way(at('facebook', true)), { url: 'x-safari-' + HOME + '?join=AB12CD', tap: 1 });
const w = way(at('instagram', false)).url; assert.ok(w.startsWith('intent://kimarthur815-collab.github.io/STEERFONE/?join=AB12CD#Intent;scheme=https;')); assert.ok(w.includes(';package=com.android.chrome;') && w.endsWith(';end'));
assert.equal(decodeURIComponent(w.match(/browser_fallback_url=([^;]+);/)[1]), HOME + 'open.html?join=AB12CD&nochrome=1');
const w2 = way(at('instagram', false), HOME + 'open.html?join=AB12CD&nochrome=1'); assert.ok(w2.any && !w2.url.includes('package=') && !w2.url.includes('fallback'));
console.log(`open ok (앱 안 ${INAPP.length}가지 · 보통 브라우저 ${PLAIN.length}가지)`);
