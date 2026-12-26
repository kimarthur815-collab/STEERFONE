// 폰 핸들: 폰을 가로로 쥐고 핸들처럼 돌린 각도 + 엄지 페달(디지털)을 게임 화면으로 보냄
import { PhoneNet, packState, makeEventSender } from './net.js';
import { upFromBetaGamma, rollAngle, steerAngle, holdFromUp, upright, uiRotation, STEER_SENS, STEER_SENS_KEY, scaleSteer, makeSteerFilter, PHONE_BASE } from './steer.js';
import { goFullscreen } from './device.js';
import { bindBtnPad } from './btnpad.js';
import { trackFingers, pressNow } from './fingers.js'; // (v0.175 · v0.183 pressNow)
import { mapCard, gpDraw, gpHelp } from './mapcard.js';
import { OPT, optLabel, optNext } from './menuopt.js';
import { ko, josa, clock } from './ko.js';
import { VERSION } from './version.js';
import { VEHICLES } from './vehicles.js';
import { Hexagon, SkillCard } from './pick/hexagon.js';
import { asset } from './assets.js';
import { UltHud } from './ult/hud.js'; // (필살기)

const $ = (id) => document.getElementById(id);
$('ver').textContent = `v${VERSION}`; try { sessionStorage.removeItem('steerfone.again'); } catch (e) { /* */ }
const BROWSER = ((u) => (/SamsungBrowser/.test(u) ? ko('삼성 인터넷') : /Whale/.test(u) ? ko('웨일') : /EdgA/.test(u) ? ko('엣지') : /Chrome|CriOS/.test(u) ? ko('크롬') : ko('지금 쓰는 브라우저')))(navigator.userAgent);
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const [hostId, slotStr, netKey] = decodeURIComponent(location.hash.slice(1)).split('.'); // (v0.168 netKey: 직접 안 붙을 때 쓰는 중계 열쇠)
let slot = slotStr === '1' ? 1 : 0; // (v0.140 1P QR을 두 번째로 찍으면 게임 화면이 2P로 바꿔 줌)
const phoneId = (() => { try { let v = sessionStorage.getItem('steerfone.phone') || localStorage.getItem('steerfone.phone'); if (!v) v = Math.random().toString(36).slice(2, 10); localStorage.setItem('steerfone.phone', v); sessionStorage.setItem('steerfone.phone', v); return v; } catch (e) { return Math.random().toString(36).slice(2, 10); } })();

const S = { angle: 0, gas: false, brake: false, zeroed: false, flat: false, btn: false, left: false, right: false, boost: false, side: false }; // (v0.066 btn: 버튼 운전)
let liveUp = null; // 하늘 방향 (기기 좌표)
let zeroDeg = null; // 가운데 맞춘 각도
let hold = null; // 가로로 쥔 방향 (90 = 폰 머리 왼쪽, 270 = 오른쪽)
let net = null, seq = 0, wakeLock = null;

// ---------- 화면 세우기: 브라우저가 돌아가도 UI는 내가 쥔 방향 그대로 ----------
function screenAngle() {
  const o = screen.orientation;
  const a = o && typeof o.angle === 'number' ? o.angle : typeof window.orientation === 'number' ? window.orientation : 0;
  return ((a % 360) + 360) % 360;
}
let lastRot = -1, lastW = 0, lastH = 0;
function layout() {
  const a = screenAngle();
  let h = hold;
  if (h === null) {
    // 가운데 맞추기 전: 브라우저가 가로면 그대로, 세로로 잠겨 있어도 폰을 가로로 들고 있으면 그 방향으로
    if (a === 90 || a === 270) h = a;
    else if (liveUp && upright(liveUp) > 0.4 && Math.abs(liveUp[0]) > Math.abs(liveUp[1]) * 1.3) h = holdFromUp(liveUp);
  }
  const rot = h === null ? 0 : uiRotation(h, a);
  const W = window.innerWidth, H = window.innerHeight;
  if (rot === lastRot && W === lastW && H === lastH) return;
  lastRot = rot; lastW = W; lastH = H;
  const swap = rot === 90 || rot === 270;
  const st = $('stage').style, cw = swap ? H : W, ch = swap ? W : H, root = document.documentElement;
  st.width = `${cw}px`;
  st.height = `${ch}px`;
  root.style.setProperty('--vw', `${cw / 100}px`); root.style.setProperty('--vh', `${ch / 100}px`); root.classList.toggle('por', ch > cw); root.classList.toggle('r90', rot === 90); root.classList.toggle('r270', rot === 270); // (css/style.css의 크기 기준)
  st.transform = `translate(-50%, -50%) rotate(${rot}deg)`;
}
window.addEventListener('resize', layout);
window.addEventListener('orientationchange', () => setTimeout(layout, 50));
if (screen.orientation) screen.orientation.addEventListener('change', layout);
layout();

// ---------- 센서 ----------
const steerFilter = makeSteerFilter();
function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  liveUp = upFromBetaGamma(e.beta, e.gamma);
  if (zeroDeg !== null) {
    const u = upright(liveUp);
    S.flat = u < 0.25; // 거의 눕히면 각도를 못 읽으니 마지막 값 유지
    if (!S.flat) S.angle = steerFilter(steerAngle(liveUp, zeroDeg), e.timeStamp || performance.now(), u); // (v0.158 폰 한 대 모드와 같은 필터: 센서 튐·손떨림)
    drawWheel();
    send();
  } else layout();
}

function drawWheel() {
  $('wheel').style.transform = `rotate(${S.angle.toFixed(1)}deg)`;
  $('flat').hidden = !S.flat;
}

// ---------- 보내기 ----------
// (성능 피드백) 조향 감도: 이 폰에 기억, 보낼 때만 곱함 (폰 화면 속 핸들은 실제로 돌린 만큼)
let sensKey = 'normal';
try { const v = localStorage.getItem(STEER_SENS_KEY); if (STEER_SENS[v]) sensKey = v; } catch (e) { /* */ }
function send() {
  if (!net || !net.open) return;
  const k = STEER_SENS[sensKey] * PHONE_BASE; // (v0.158 보통 = 60°에 끝까지 — 게임은 90°를 끝으로 봄)
  net.send(packState(++seq, { ...S, angle: scaleSteer(S.angle, k) }));
}
const sendEvent = makeEventSender((m) => { if (net && net.open) net.send(m); });
setInterval(send, 50); // 센서가 조용해도 페달 상태는 계속 (초당 20번)

// ---------- 시작 ----------
async function askPermission() {
  const asks = [];
  if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) asks.push(DeviceOrientationEvent.requestPermission());
  if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) asks.push(DeviceMotionEvent.requestPermission());
  const res = await Promise.all(asks.map((p) => p.catch(() => 'denied')));
  return res.every((r) => r === 'granted');
}
async function keepAwake() {
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* 지원 안 함 */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && net) keepAwake(); });

if (!hostId) {
  $('go').disabled = true;
  $('startHint').textContent = ko('게임 화면에 뜬 QR을 폰 카메라로 찍어서 들어와 주세요');
} else if (IOS) {
  $('startHint').textContent = ko('모션 센서 권한을 물어보면 허용해 주세요. 제어 센터에서 화면 세로 고정을 켜 두면 핸들을 크게 돌려도 화면이 안 돌아가요');
}

$('go').onclick = async () => {
  if (!hostId) return;
  const ok = await askPermission(); // (v0.066 권한이 없어도 '버튼으로 하기'는 됨)
  if (ok) window.addEventListener('deviceorientation', onOrient);
  else { $('zeroScreen').classList.add('nosens'); $('zeroHint').textContent = ko('모션 센서 권한이 없어요. 버튼으로 하기를 누르세요'); }
  goFullscreen('landscape').then(() => setTimeout(layout, 300));
  keepAwake();
  $('start').hidden = true;
  $('zeroScreen').hidden = false;
  net = new PhoneNet(hostId, slot, phoneId, netKey);
  net.on('slot', (n) => { slot = n; linked(); try { history.replaceState(null, '', `#${hostId}.${slot}${netKey ? `.${netKey}` : ''}`); } catch (e) { /* */ } });
  net.on('status', (t) => setStatus(ko(t), ko('연결하는 중이에요'))); // (net.js의 말은 한국어 그대로 옴 — 껍데기 play.html도 쓰는 파일이라 혼자 서 있게)
  net.on('open', () => { linked(); send(); });
  net.on('close', () => setStatus(ko('연결이 끊겼어요. 다시 연결하는 중이에요'), ko('다시 연결하는 중이에요')));
  net.on('msg', (d) => {
    if (d.t === 'ui') { ui = kos(d); if (net.open) linked(); applyUi(); }
    else if (d.t === 'hud') pHud(d);
    else if (d.t === 'vib' && navigator.vibrate) navigator.vibrate(d.p); // 게임 화면이 보낸 진동 (벽·길 밖·미끄러짐·변속)
  });
  net.start();
  setTimeout(() => {
    if (!liveUp && !S.btn) { $('zeroScreen').classList.add('nosens'); $('zeroHint').textContent = ko('이 기기는 기울이기가 안 돼요. 버튼으로 하기를 누르세요'); }
  }, 2500);
};

// (v0.171) 게임 화면은 한국어, 이 폰은 영어일 때: 게임 화면이 보낸 글 가운데 아는 것은 이 폰의 말로
const kos = (d) => { const f = (o, ...K) => { if (o) for (const k of K) if (typeof o[k] === 'string') o[k] = ko(o[k]); }; f(d.pause, 'note', 'menu'); f(d.veh, 'next'); f(d.go, 't'); f(d.watch, 'name'); f(d.score, 'again', 'next', 'title'); if (d.pick) for (const m of d.pick) f(m, 'name', 'tag'); if (d.card) { f(d.card, 'title', 'ok', 'no'); d.card.lines = d.card.lines.map((x) => ko(x)); } return d; };
// 글 둘: 조종 방법 고르는 화면(길게) · 달리는 화면(짧게 — 잘 붙어 있으면 비우고, 2인용일 때만 몇 P인지)
function setStatus(long, short, ok = false) {
  $('status').textContent = long; $('status').classList.toggle('ok', ok);
  const slow = ok && net.relayed; $('netWhy').hidden = !slow;
  for (const id of ['status2', 'status3']) { $(id).textContent = short; $(id).classList.toggle('slow', slow); }
}
const linked = () => setStatus(net.relayed ? ko('연결됐어요. 그런데 늦게 반응하는 중이에요') : ko`연결됐어요. 이 폰은 ${slot + 1}P예요`, net.relayed ? ko('늦게 반응하는 중') : slot || (ui.menu && ui.menu.mode === 'split') ? `${slot + 1}P` : '', true);
// 직접 못 붙고 먼 길(중계)로 돌아 붙었을 때: 까닭에 맞는 고치는 법
//   (v0.169 사용자 갤럭시에서 확인) 안드로이드 17부터는 브라우저에 '근처 기기' 권한이 없으면 같은 공유기여도 바로 못 붙음 — 허용하니 왕복 365ms → 6ms
function netHelp(on) {
  $('netScreen').hidden = !on;
  if (!on) return;
  const same = net.sameNet, android = /Android/.test(navigator.userAgent);
  $('nhWhy').textContent = same ? ko('폰과 컴퓨터가 같은 공유기에 있는데, 폰이 둘이 바로 통신하는 걸 막고 있어요.') : ko('폰과 컴퓨터가 서로 다른 인터넷에 있어서 먼 길로 돌아가고 있어요.');
  const steps = same && android ? [[ko`홈 화면에서 ${BROWSER} 아이콘을 꾹 누르고 앱 정보를 눌러요`, ''], [ko('권한, 근처 기기, 허용 차례로 눌러요'), ko('안드로이드 17부터 새로 생긴 권한이에요')], [ko('이 화면으로 돌아와 다시 연결을 눌러요'), ko`그래도 늦으면 ${josa(BROWSER, '을', '를')} 껐다 켜고 QR을 다시 찍어요`]]
    : same ? [[ko('폰 설정에서 개인정보 보호 및 보안, 로컬 네트워크를 열어요'), ''], [ko('지금 쓰는 브라우저를 켜요'), ko('목록에 없으면 폰과 공유기를 껐다 켜 보세요')], [ko('이 화면으로 돌아와 다시 연결을 눌러요'), '']]
      : [[ko('컴퓨터가 연결된 공유기의 와이파이에 폰을 연결해요'), ko('컴퓨터는 랜선으로 연결돼 있어도 돼요')], [ko('이 화면으로 돌아와 다시 연결을 눌러요'), '']];
  $('nhSteps').innerHTML = steps.map(([a, b]) => `<li><span>${a}<small>${b}</small></span></li>`).join('');
}
for (const id of ['netWhy', 'status2', 'status3']) $(id).onclick = () => { if (net && net.relayed) netHelp(true); };
$('nhOk').onclick = () => netHelp(false);
$('nhTry').onclick = () => { netHelp(false); net.retry(); };

// ---------- 가운데 맞추기 ----------
function setZero() {
  if (!liveUp) { $('zeroHint').textContent = ko('모션 센서 값이 아직 안 들어왔어요'); return false; }
  if (upright(liveUp) < 0.4) { $('zeroHint').textContent = ko('폰을 핸들처럼 세워서 쥔 채로 눌러 주세요'); return false; }
  zeroDeg = rollAngle(liveUp);
  steerFilter.reset();
  const a = screenAngle();
  hold = a === 90 || a === 270 ? a : holdFromUp(liveUp);
  S.angle = 0; S.flat = false; S.zeroed = true;
  lastRot = -1;
  layout();
  drawWheel();
  send();
  return true;
}
const TILT_KEY = 'steerfone.padTilt'; // (v0.161) 이 폰으로 기울이기를 해 봤나 → 다음부턴 이름이 '가운데 맞추기' (v0.238 처음에도 기울이기가 먼저, 센서가 안 되면 .nosens)
function zeroLook(tilt) {
  $('zeroScreen').classList.toggle('nosens', $('zeroScreen').classList.contains('nosens') && !liveUp); $('zeroLead').textContent = tilt ? ko('똑바로 들고 맞추세요') : ko('어떻게 조종할까요?');
  $('zero').querySelector('b').textContent = tilt ? ko('가운데 맞추기') : ko('기울여서 하기');
}
let tilted = false; try { tilted = localStorage.getItem(TILT_KEY) === '1'; } catch (e) { /* */ }
zeroLook(tilted);
$('zero').onclick = async () => {
  if (!liveUp) { const ok = await askPermission(); if (ok) window.addEventListener('deviceorientation', onOrient); } // (버튼으로 하다가 기울이기로 바꿀 때)
  if (!setZero()) return;
  try { localStorage.setItem(TILT_KEY, '1'); } catch (e) { /* */ } zeroLook(true);
  $('zeroScreen').hidden = true;
  applyUi();
};
// (v0.066) 버튼 운전: 센서 없이 바로 (게임 쪽 '폰 조향' 설정도 버튼으로)
function btnMode(on) {
  if (on === S.btn && (!on || S.zeroed)) return;
  S.btn = on;
  if (on) { S.zeroed = true; S.angle = 0; S.flat = false; $('zeroScreen').hidden = true; }
  else { btnPad.release(); if (zeroDeg === null) { S.zeroed = false; zeroLook(true); $('zeroScreen').hidden = false; } } // (설정에서 '기울이기'를 고름)
  send();
  applyUi();
}
$('zeroBtn').onclick = () => { btnPick = performance.now(); sendEvent({ kind: 'set', key: 'steer', value: 'btn' }); btnMode(true); };
let btnPick = 0; // 폰에서 고른 직후엔 (오가는 중인) 예전 설정 알림으로 되돌리지 않음
// (v0.175) 판이 뜨기 전부터 폰에 대고 있던 엄지: 달리기 시작하고 조금 뒤부터 받음 (출발 신호 동안 얹어 둔 것이 부정 출발이 되지 않게)
let goAt = 0;
function padAdopt() { return ['race', 'free'].includes(ui.screen) && performance.now() - goAt > 900; }
const btnPad = bindBtnPad($('bpad'), (st) => {
  S.gas = st.gas; S.brake = st.brake; S.left = st.left; S.right = st.right; S.boost = st.boost; S.side = st.side;
  send();
}, padAdopt);

// (v0.067) 맵 고르기: 게임 화면이 보낸 맵 목록 (바뀔 때만 다시 그림)
let pMapKey = '';
function pMapCards(list, cur, gp) { // gp: { n, sel } (v0.249 그랑프리: 달릴 맵을 차례로 고름)
  $('mapScreen').classList.toggle('gp', !!gp); $('pMapHelp').hidden = $('pMapGo').hidden = !gp; if (gp) cur = '';
  const key = list.map((m) => m.id).join() + cur, nums = () => { if (!gp || !Array.isArray(gp.sel)) return; gpDraw($('pMapCards'), gp.sel); $('pMapGo').disabled = gp.sel.length < gp.n; $('pMapHelp').textContent = gpHelp(gp.sel, gp.n, (id) => (list.find((m) => m.id === id) || {}).name); };
  if (key === pMapKey) { nums(); return; }
  pMapKey = key;
  $('pMapCards').innerHTML = list.filter((m) => /^[a-z]+$/.test(m.id)).map((m) => mapCard(m, m.id === cur)).join(''); nums();
}
$('pMapCards').onclick = (e) => { const b = e.target.closest('[data-map]'); if (b) sendEvent({ kind: 'map', value: b.dataset.map }); };
$('pMapRand').onclick = () => sendEvent({ kind: 'map', value: 'random' });
$('pMapBack').onclick = () => sendEvent({ kind: 'map', value: 'back' }); $('pMapGo').onclick = () => sendEvent({ kind: 'map', value: 'go' });

// (v0.098 사용자 결정 '폰에도 넣기') 탈것 고르기: 그림 + 육각형 + 능력. 고르는 것은 게임 화면이 정하고 폰은 따라 그림
const pHex = new Hexagon($('pcHex')), pSkill = new SkillCard($('pcSkill'), ko('화면에서 보기')), veh = (value) => sendEvent({ kind: 'veh', value });
const COLOR_NAME = [ko('빨강'), ko('파랑'), ko('노랑'), ko('하양'), ko('검정'), ko('초록')]; // (pick/picker.js와 같게 — 폰은 3D 코드를 안 불러옴)
$('pcCol').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) veh(`c${b.dataset.c}`); };
function pCols(v) { // (v0.103 색)
  if (!Array.isArray(v.cols)) return;
  if ($('pcCol').children.length !== v.cols.length) $('pcCol').innerHTML = v.cols.map((c, i) => `<button type="button" role="radio" data-c="${i}" aria-label="${COLOR_NAME[i]}" style="--c:${c}"><i></i><em></em></button>`).join('');
  [...$('pcCol').children].forEach((b, i) => { const on = i === v.paint, t = (v.taken || {})[i]; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.disabled = t !== undefined && !on; b.lastChild.textContent = b.disabled ? t : ''; });
}
let pCar = { kind: '', demo: 0 };
function pCars(v) {
  const V = VEHICLES[v.kind]; if (!V) return;
  const first = $('carScreen').hidden, dir = first || !pCar.kind ? 0 : Math.sign(Object.keys(VEHICLES).indexOf(v.kind) - Object.keys(VEHICLES).indexOf(pCar.kind));
  $('carScreen').style.setProperty('--hc', v.hc); $('carScreen').classList.toggle('duo', !!v.tag); $('pcTag').textContent = v.tag;
  if (v.kind !== pCar.kind) { $('pcName').textContent = V.name; $('pcLine').textContent = V.line; pHex.set(v.kind); pSkill.set(v.kind); }
  pCols(v);
  const src = asset(`img/vehicles/${v.kind}-${v.paint}.webp`), im = $('pcImg');
  if (!im.src.endsWith(src)) { im.src = src; if (dir) { im.style.setProperty('--d', dir); im.classList.remove('sw'); void im.offsetWidth; im.classList.add('sw'); } }
  $('pcGo').textContent = v.next;
  $('pcWait').hidden = v.mine; $('pcWait').textContent = v.mine ? '' : ko`${v.who}P가 고르는 중이에요`; $('carScreen').classList.toggle('wait', !v.mine);
  if (v.demo && !pCar.demo) pSkill.play(v.demo);
  pCar = { kind: v.kind, demo: v.demo };
}
$('pcL').onclick = () => veh('l'); $('pcR').onclick = () => veh('r'); $('pcGo').onclick = () => veh('next'); $('pcBack').onclick = () => veh('back'); $('pcSkill').onclick = () => veh('demo'); pSkill.ut.el.onclick = () => veh('ult'); // (v0.243 필살기도 게임 화면에서 보여 줌)
{ // 그림을 옆으로 밀어서 넘기기 (화면을 돌려 세웠어도 내가 보는 왼쪽·오른쪽)
  let s = null; const el = $('pcPic');
  el.addEventListener('pointerdown', (e) => { s = [e.clientX, e.clientY]; });
  addEventListener('pointerup', (e) => { if (!s) return; const a = (lastRot * Math.PI) / 180, d = (e.clientX - s[0]) * Math.cos(a) + (e.clientY - s[1]) * Math.sin(a); s = null; if (Math.abs(d) > 45) veh(d < 0 ? 'r' : 'l'); });
}

// ---------- (v0.103 사용자 요청) 달리는 동안 속도·순위·능력 게이지 ----------
// d: { v 시속, g 게이지 0~100, b 쓰는 중, k 탈것, r 순위, n 몇 대 (자유 주행이면 0) } — 게임 화면이 바뀔 때만 1초에 10번까지 보냄
const HUDS = [...document.querySelectorAll('.phud')].map((el) => ({ el, r: el.querySelector('.ph-r'), v: el.querySelector('.ph-v b'), g: el.querySelector('.ph-g i b'), nm: el.querySelector('.ph-g small') }));
const skillName = (k) => (k === 'sled' ? ko('날기') : k === 'runner' ? ko('뺏기') : k === 'rc' ? ko('거대화') : k === 'classic' ? ko('로봇 팔') : k === 'horse' ? ko('점프') : k === 'bike' ? ko('윌리') : k === 'bit' ? ko('글리치') : ko('부스트'));
// (필살기) 게임 화면과 같은 동그란 게이지, 다 차면 누름. d.u 찬 정도 0~100 (없으면 이 탈것은 필살기가 없음), d.ua 쓰는 동안 남은 %, d.un 다 찼지만 지금은 못 씀, d.um 쓰는 동안 한 번 더 누를 수 있음 — 기울이기 판에선 핸들 그림 자리
const PULT = [...document.querySelectorAll('.pult')].map((el) => ({ el, H: null, c: { kind: '', ult: { g: 0, t: 0, adds: 0, add: null } } }));
function pUlt(d) {
  const on = !!d.k && d.u !== undefined; $('wheel').style.display = on ? 'none' : '';
  for (const P of PULT) {
    P.el.hidden = !on; if (!on) { if (P.H) P.H.draw(null); continue; }
    if (!P.H) P.H = new UltHud(0, () => sendEvent({ kind: 'ult' }), P.el);
    P.c.kind = d.k; P.c.ult.g = d.u / 100; P.c.ult.t = (d.ua || 0) / 100; P.H.draw(P.c, 0.1, { key: '', dur: 1, name: '', no: !!d.un, more: d.um || 0, act: d.um ? ko('터뜨리기') : '', full: () => {} });
  }
}
function pHud(d) {
  pUlt(d);
  for (const id of ['reset', 'bReset']) { const b = $(id), on = !!d.st; if (b.classList.contains('rescue') !== on) { b.classList.toggle('rescue', on); if (on && navigator.vibrate) navigator.vibrate([40, 60, 40]); } } // (v0.158 걸려서 못 움직이면 복귀 단추가 깜빡임)
  const jumps = d.k === 'horse', rc = d.k === 'runner', need = d.k === 'bit' || d.k === 'classic' ? 50 : d.k === 'sled' ? 15 : d.k === 'rc' || rc ? 100 : jumps ? 33 : 10; // 이만큼 차야 쓸 수 있음 (v0.221 마라토너도 100 — 뺏기는 가득 차야 하는데 폰에선 절반부터 쓸 수 있는 것처럼 보였음)
  for (const h of HUDS) {
    const c = h.el.classList;
    h.el.hidden = !d.k;
    if (!d.k) continue;
    c.toggle('robot', d.k === 'classic'); c.toggle('jump', jumps); c.toggle('radio', rc); c.toggle('sky', d.k === 'sled'); c.toggle('ride', d.k === 'runner'); c.toggle('big', d.k === 'rc'); c.toggle('bit', d.k === 'bit'); c.toggle('on', !!d.b); c.toggle('full', !d.b && d.g >= 99); c.toggle('low', !d.b && d.g < need);
    h.v.textContent = d.v;
    h.r.hidden = !d.n; h.r.innerHTML = `<b>${d.r}</b><small>/${d.n}</small>`;
    h.g.style.width = `${d.g}%`; h.nm.textContent = d.ro ? ko('던지기') : skillName(d.k); // (v0.247 ro: 클래식이 로봇인 동안은 앞차 던지기)
  }
}

// ---------- 게임 화면이 알려 주는 지금 화면: 메뉴·결과·주행 ----------
let ui = { screen: 'race', menu: null, result: null }, lastSc = '';
// 메뉴 안 '설정' 판 (v0.045): 변속·폰 조향·음악·그래픽
function pPanel(on) { $('pMain').hidden = on; $('pSet').hidden = !on; }
function applyUi() {
  if (ui.menu && ui.menu.steer && performance.now() - btnPick > 1500) { const b = ui.menu.steer === 'btn'; if (b !== S.btn) { btnMode(b); return; } } // (v0.066 게임 쪽 설정을 따름)
  if (!S.zeroed) return; // 가운데 맞추기 전엔 그 화면 그대로
  const sc = ui.screen; if (sc !== lastSc && ['race', 'free'].includes(sc)) goAt = performance.now();
  const pz = !!ui.pause && ['grid', 'race', 'free'].includes(sc); // (v0.158 일시정지)
  const padOn = sc !== 'menu' && sc !== 'finish' && sc !== 'watch' && sc !== 'score' && !pz;
  $('pauseScreen').hidden = !pz;
  if (pz) { $('pzNoteP').textContent = ui.pause.note || ''; $('pzRestartP').hidden = !ui.pause.restart; $('pzMenuP').textContent = ui.pause.menu || ko('메뉴로'); }
  if (!['grid', 'race', 'free'].includes(sc) || pz) pHud({});
  const pick = sc === 'menu' && Array.isArray(ui.pick); // (v0.067 맵 고르기)
  const cars = sc === 'menu' && !!ui.veh; // (v0.098 탈것 고르기)
  if (cars) pCars(ui.veh); else pCar.demo = 0;
  const card = sc === 'menu' && ui.card; // (v0.161 방식 설명)
  $('cardScreen').hidden = !card; if (card && $('cardScreen')._k !== card.title + '|' + card.lines.join('|')) { $('cardScreen')._k = card.title + '|' + card.lines.join('|'); $('cdTitleP').textContent = card.title; $('cdLinesP').innerHTML = card.lines.map((t) => `<li>${t}</li>`).join(''); $('cdLinesP').className = card.no ? 'ask' : 'numl'; $('cdOkP').textContent = card.ok || ko('알겠어요'); $('cdNoP').hidden = !card.no; $('cdNoP').textContent = card.no || ''; }
  $('menuScreen').hidden = sc !== 'menu' || pick || cars || !!card;
  $('carScreen').hidden = !cars;
  $('mapScreen').hidden = !pick;
  if (pick) pMapCards(ui.pick, ui.menu && ui.menu.map, ui.gp);
  $('finishScreen').hidden = sc !== 'finish' && sc !== 'score'; // (v0.047 점수 합산도 같은 판)
  $('watchScreen').hidden = sc !== 'watch';
  if (!padOn && !$('pad').hidden) releasePedals(); // 페달을 누른 채 화면이 바뀌면 떼어 줌
  if (!(padOn && S.btn) && !$('bwrap').hidden) btnPad.release();
  $('pad').hidden = !padOn || S.btn;
  $('bwrap').hidden = !padOn || !S.btn; // (v0.066 버튼 운전 판)
  const man = !!(ui.menu && ui.menu.gearbox === 'manual') && ui.kind !== 'horse' && ui.kind !== 'runner' && ui.kind !== 'sled'; // 수동일 때만 변속 버튼 (말은 단이 없음)
  for (const id of ['shUp', 'shDown', 'bShUp', 'bShDown']) $(id).hidden = !man;
  for (const b of document.querySelectorAll('[data-b="boost"]')) { const t = skillName(ui.kind); if (b.textContent !== t) b.textContent = t; } // (v0.245 클래식: 부스트 자리가 로봇 팔)
  if (sc === 'menu' && lastSc !== 'menu') pPanel(false); // (v0.045 메뉴로 올 때마다 처음 판부터 — 1초마다 오는 화면 알림엔 그대로)
  lastSc = sc;
  if (sc === 'menu' && ui.menu) {
    const m = ui.menu;
    for (const b of $('pModes').children) { const on = b.dataset.v === m.mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }
    drawOpts();
    for (const r of document.querySelectorAll('#pMain .race-only')) r.hidden = m.mode === 'free' || (m.rule !== 'race' && r.classList.contains('laps-row')) || (r.classList.contains('gp-row') && m.rule !== 'gp') || (r.dataset.k === 'aifit' && m.mode !== 'race'); // (v0.148 온라인도 방식 고름 — 친구 폰에서 눌러도 방장 것만 바뀜)
    for (const r of document.querySelectorAll('#pMain .online-note')) r.hidden = m.mode !== 'online'; // 온라인 방은 게임 화면에서
    for (const r of document.querySelectorAll('#pMain .split-note')) r.hidden = m.mode !== 'split';
    { const g = ui.go, b = $('mStart'); b.textContent = g ? g.t : ko('시작'); b.disabled = !!(g && g.off); b.classList.toggle('alt', !!(g && g.alt)); } // (v0.249 온라인: 준비하기 · 준비 해제 · 친구 준비 1/2)
    $('pTut').hidden = ui.menu.mode === 'online' || slot === 1; // (v0.075 튜토리얼은 혼자 · v0.193 2P 폰엔 안 보임 — 눌러도 아무 일 없던 단추)
  }
  if (sc === 'finish' && ui.result) {
    const { rank, of, time, canWatch, canEnd, out } = ui.result;
    $('fRank').textContent = out ? ko`${rank}위로 탈락` : ko`${rank}위로 완주`; // (v0.188 서바이벌에서 떨어져도 '완주'라고 뜨던 것)
    $('fTime').textContent = time != null ? ko`${of}대 중 ${rank}위, ${clock(time)}` : '';
    $('fWatch').hidden = !canWatch;
  }
  const going = sc === 'score' && !!ui.score && !ui.score.done, early = sc === 'finish' && !!ui.result && !!ui.result.canEnd;
  $('fSkip').hidden = !going; $('fNext').hidden = !(going || early); // (v0.112 '다음': 한 항목씩 · v0.113 아직 발표 전이면 '바로 발표 보기')
  $('fNext').textContent = early ? ko('바로 발표 보기') : ko('다음');
  $('fAgain').hidden = going || sc === 'finish'; // (다시 하기는 발표가 끝난 뒤에)
  $('fAgain').textContent = (ui.score && ui.score.again) || ko('다시 하기'); // (v0.141 그랑프리: 다음 맵)
  { const nx = sc === 'score' && ui.score && ui.score.done ? ui.score.next : ''; $('fMap').hidden = !nx; $('fMap').textContent = nx ? ko`다음 맵 ${nx}` : ''; } // (v0.156)
  if (sc === 'score') { // (v0.047) 발표 중엔 '건너뛰기', 끝나면 합계 순위·점수
    const s = ui.score || { done: false };
    $('fWatch').hidden = true;
    $('fAgain').disabled = !s.done;
    $('fRank').textContent = !s.done ? ko('점수 합산 중') : s.win ? ko('우승!') : s.time ? ko`${s.rank}위` : ko`합계 ${s.rank}위`;
    $('fTime').textContent = s.done && s.time ? `${ko`${s.of}대 중 ${s.rank}위, ${`${Math.floor(s.total / 60)}:${String(Math.floor(s.total % 60)).padStart(2, '0')}`}`}${s.title ? `. ${s.title}` : ''}` : s.done ? ko`${s.of}대 중 ${s.rank}위, ${s.total.toLocaleString('ko-KR')}점${s.title ? `. ${s.title}` : ''}` : ko('게임 화면을 봐 주세요'); // (v0.112 별명)
  }
  if (sc === 'watch' && ui.watch) { $('wWho').textContent = ui.watch.name; $('wPosP').textContent = ko`지금 ${ui.watch.pos}위로 달리는 중이에요`; }
}
// 고르는 단추 (.opt, js/menuopt.js): 게임 화면 메뉴와 같게 — 누르면 다음 값, ‹ 를 누르면 앞 값
//   조향 감도는 이 폰 것. 그래픽은 바꾸면 게임을 다시 불러와야 해서 설정을 나갈 때 한 번만 보냄 (gfxP)
const OPTB = [...document.querySelectorAll('#menuScreen .opt')]; let gfxP = null;
for (const b of OPTB) { const n = b.dataset.k === 'car' ? ko('탈것') : OPT[b.dataset.k].n; b.innerHTML = b.closest('#pSet') ? `<span>${n}</span><i class="l"></i><b></b><i class="r"></i>` : `<small>${n}</small><i class="l"></i><b></b><i class="r"></i>`; }
const optVal = (k) => (k === 'sens' ? sensKey : k === 'gfx' && gfxP ? gfxP : ui.menu ? ui.menu[k] : '');
function drawOpts() { for (const b of OPTB) { const k = b.dataset.k, v = optVal(k), t = k === 'laps' ? String(v) : k === 'car' ? (VEHICLES[v] || {}).name || '' : optLabel(k, v, ui.menu && ui.menu.gfxAuto), el = b.querySelector('b'); if (el.textContent !== t) el.textContent = t; } }
function optStep(k, d) {
  if (k === 'laps') { sendEvent({ kind: 'set', key: 'laps', value: d > 0 ? '+1' : '-1' }); return; }
  if (k === 'car') { const L = Object.keys(VEHICLES); sendEvent({ kind: 'set', key: 'car', value: L[(L.indexOf(ui.menu.car) + d + L.length) % L.length] }); return; }
  const v = optNext(k, optVal(k), d);
  if (k === 'sens') { sensKey = v; try { localStorage.setItem(STEER_SENS_KEY, v); } catch (e) { /* */ } send(); drawOpts(); return; }
  if (k === 'gfx') { gfxP = v; drawOpts(); return; }
  if (ui.menu) ui.menu[k] = v; // (게임 화면 답이 오기 전에 먼저 바꿔 보여 줌)
  drawOpts(); sendEvent({ kind: 'set', key: k, value: v });
}
for (const b of OPTB) {
  const dir = (e) => { const i = b.querySelector('i.l'), B = b.querySelector('b'); return b.closest('#pSet') || b.dataset.k === 'laps' ? (inLeft(e, b, i, B) ? -1 : 1) : 1; };
  if (b.dataset.k === 'laps') { // (v0.140 누르고 있으면 계속)
    let t = 0; const stop = () => clearTimeout(t), go = (d, ms) => { t = setTimeout(() => { if (!b.offsetParent) return; optStep('laps', d); go(d, 130); }, ms); };
    b.addEventListener('pointerdown', (e) => { stop(); const d = dir(e); optStep('laps', d); go(d, 450); }); // (v0.220 stop: 두 손가락이 같이 닿으면 안 멈추고 끝까지 가던 것)
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
    window.addEventListener('blur', stop);
  } else b.onclick = (e) => optStep(b.dataset.k, dir(e));
}
// 값 글자의 왼쪽 절반을 눌렀나 (화면을 돌려 세웠어도 내가 보는 왼쪽)
function inLeft(e, b, i, B) { const r = B.getBoundingClientRect(), a = (lastRot * Math.PI) / 180; return (e.clientX - (r.left + r.width / 2)) * Math.cos(a) + (e.clientY - (r.top + r.height / 2)) * Math.sin(a) < 0; }
for (const b of $('pModes').children) b.onclick = () => { if (ui.menu) ui.menu.mode = b.dataset.v; sendEvent({ kind: 'set', key: 'mode', value: b.dataset.v }); applyUi(); };
drawOpts();
$('mStart').onclick = () => sendEvent({ kind: 'start' });
$('pTut').onclick = () => sendEvent({ kind: 'tutorial' }); // (v0.075)
$('pSetBtn').onclick = () => pPanel(true);
$('pSetDone').onclick = () => { pPanel(false); if (gfxP && ui.menu && gfxP !== ui.menu.gfx) sendEvent({ kind: 'set', key: 'gfx', value: gfxP }); gfxP = null; };
$('fAgain').onclick = () => sendEvent({ kind: 'again' });
$('fMap').onclick = () => sendEvent({ kind: 'nextmap' }); // (v0.156 결과 화면: 다음 맵으로 바로)
$('fMenu').onclick = () => sendEvent({ kind: 'menu' });
$('fWatch').onclick = () => sendEvent({ kind: 'watch', d: 0 });
$('fNext').onclick = () => sendEvent({ kind: 'next' });
$('fSkip').onclick = () => sendEvent({ kind: 'skip' });
$('wPrevP').onclick = () => sendEvent({ kind: 'watch', d: -1 });
$('wNextP').onclick = () => sendEvent({ kind: 'watch', d: 1 });
$('wResP').onclick = () => sendEvent({ kind: 'results' });
$('wMenuP').onclick = () => sendEvent({ kind: 'menu' });
pressNow($('padMenu'), () => sendEvent({ kind: 'menu' })); // (v0.158 달리는 중이면 게임이 일시정지 판을 엶 · v0.185 페달을 밟은 채로도)
pressNow($('bMenu'), () => sendEvent({ kind: 'menu' })); // (v0.185 페달을 밟은 채로도)
$('pzGoP').onclick = () => sendEvent({ kind: 'resume' });
$('cdOkP').onclick = () => sendEvent({ kind: 'card' }); $('cdNoP').onclick = () => sendEvent({ kind: 'card', value: 'no' }); // (v0.161 방식 설명 카드 · v0.249 묻는 카드는 단추 둘)
$('pzRestartP').onclick = () => sendEvent({ kind: 'restart' });
$('pzMenuP').onclick = () => sendEvent({ kind: 'quit' });
pressNow($('bReset'), () => sendEvent({ kind: 'reset' })); // (v0.183 페달을 밟은 채로도 눌리게)
pressNow($('rezero'), () => setZero()); // (v0.185 페달을 밟은 채로도)
pressNow($('reset'), () => sendEvent({ kind: 'reset' })); // 도로 가운데로 다시 놓기 (v0.183 페달을 밟은 채로도 눌리게)
// 수동 변속: 누르는 순간 바로 보냄
for (const [id, d] of [['shUp', 1], ['shDown', -1], ['bShUp', 1], ['bShDown', -1]]) {
  const el = $(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.classList.add('on'); sendEvent({ kind: 'shift', d }); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, () => el.classList.remove('on'));
}

// ---------- 페달: 누르면 100%, 떼면 0% ----------
// (v0.175 손가락은 js/fingers.js가 따라감: 브라우저가 한 손가락의 신호를 끊어도 다른 엄지는 그대로 먹게)
const pedals = ['gas', 'brake'].map((key) => trackFingers($(key), { at: () => key, adopt: padAdopt, change: (on) => { S[key] = on.has(key); $(key).classList.toggle('on', S[key]); send(); } }));
function releasePedals() { for (const p of pedals) p.release(); }

// 두 손가락 확대·길게 누르기 메뉴 막기
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

// 자동 테스트용
window.__phone = { S, get hold() { return hold; }, get zero() { return zeroDeg; } };
