// 아이폰 '주소창 없이 하기' 안내가 나올 때와 공유 단추 자리 (js/homeadd.js) — 실행: node tests/homeadd.test.mjs
import assert from 'node:assert/strict';
import { homeAdd } from '../js/homeadd.js';
const I = (v) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${v}`;
assert.match(homeAdd(I('Version/27.2 Mobile/15E148 Safari/604.1')).where, /왼쪽 단추/);
assert.match(homeAdd(I('Version/26.4 Mobile/15E148 Safari/604.1')).where, /점 세 개/);
for (const v of ['Version/18.6 Mobile/15E148 Safari/604.1', 'Version/16.1 Mobile/15E148 Safari/604.1', 'CriOS/142.0.0.0 Mobile/15E148 Safari/604.1']) assert.deepEqual(homeAdd(I(v)), { where: '' });
// 안 나와야 하는 곳: 이미 홈 화면에서 연 것 · 전체화면이 되는 기기 · 앱 안 브라우저 · 아이패드 · 안드로이드 · PC
assert.equal(homeAdd(I('Version/27.2 Mobile/15E148 Safari/604.1'), { standalone: true }), null); assert.equal(homeAdd(I('Version/27.2 Mobile/15E148 Safari/604.1'), { full: true }), null);
for (const u of [I('Mobile/22H20 Instagram 421.0.6.37.52 (iPhone15,2)'), I('Mobile/15E148 KAKAOTALK/25.9.1 (INAPP)'), I('Mobile/15E148 Safari Line/15.12.0'),
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15', 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36']) assert.equal(homeAdd(u), null, u);
console.log('homeadd ok');
