// 폰 핸들: 폰을 가로로 쥐고 핸들처럼 돌린 각도 + 엄지 페달(디지털) + 기어 버튼을 게임 화면으로 보냄
import { PhoneNet, packState } from './net.js';
import { upFromBetaGamma, rollAngle, steerAngle, holdFromUp, upright, uiRotation } from './steer.js';
import { goFullscreen } from './device.js';
import { VERSION } from './version.js';

const $ = (id) => document.getElementById(id);
$('ver').textContent = `v${VERSION}`;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const [hostId, slotStr] = decodeURIComponent(location.hash.slice(1)).split('.');
const slot = slotStr === '1' ? 1 : 0;

const S = { angle: 0, gas: false, brake: false, manual: false, zeroed: false, flat: false, upN: 0, downN: 0 };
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
  const st = $('stage').style;
  st.width = `${swap ? H : W}px`;
  st.height = `${swap ? W : H}px`;
  st.transform = `translate(-50%, -50%) rotate(${rot}deg)`;
}
window.addEventListener('resize', layout);
window.addEventListener('orientationchange', () => setTimeout(layout, 50));
if (screen.orientation) screen.orientation.addEventListener('change', layout);
layout();

// ---------- 센서 ----------
function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  liveUp = upFromBetaGamma(e.beta, e.gamma);
  if (zeroDeg !== null) {
    S.flat = upright(liveUp) < 0.25; // 거의 눕히면 각도를 못 읽으니 마지막 값 유지
    if (!S.flat) S.angle = steerAngle(liveUp, zeroDeg);
    drawWheel();
    send();
  } else layout();
}

function drawWheel() {
  $('wheel').style.transform = `rotate(${S.angle.toFixed(1)}deg)`;
  $('deg').textContent = `${S.angle > 0 ? '오른쪽 ' : S.angle < 0 ? '왼쪽 ' : ''}${Math.abs(Math.round(S.angle))}°`;
  $('flat').hidden = !S.flat;
}

// ---------- 보내기 ----------
function send() {
  if (net && net.open) net.send(packState(++seq, S));
}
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
  $('startHint').textContent = '게임 화면에 뜬 QR을 폰 카메라로 찍어서 들어와 주세요';
} else if (IOS) {
  $('startHint').textContent = '모션 센서 권한을 물어보면 허용해 주세요. 제어 센터에서 화면 세로 고정을 켜 두면 핸들을 크게 돌려도 화면이 안 돌아가요';
}

$('go').onclick = async () => {
  if (!hostId) return;
  const ok = await askPermission();
  if (!ok) { $('startHint').textContent = '모션 센서 권한이 필요해요. 설정에서 허용한 뒤 다시 눌러 주세요'; return; }
  window.addEventListener('deviceorientation', onOrient);
  goFullscreen('landscape').then(() => setTimeout(layout, 300));
  keepAwake();
  $('start').hidden = true;
  $('zeroScreen').hidden = false;
  net = new PhoneNet(hostId, slot);
  net.on('status', (s) => setStatus(s, false));
  net.on('open', () => { setStatus(`연결됨 · ${slot + 1}P`, true); send(); });
  net.on('close', () => setStatus('연결이 끊겼어요. 다시 연결하는 중…', false));
  net.on('ping', (d) => {
    if (d.rtt) $('status2').textContent = `연결됨 · ${slot + 1}P · 지연 약 ${Math.round(d.rtt / 2)}ms`;
  });
  net.start();
  setTimeout(() => {
    if (!liveUp) $('zeroHint').textContent = '모션 센서 값이 안 들어와요. 이 기기는 센서가 없거나 권한이 꺼져 있어요';
  }, 2500);
};

function setStatus(text, ok) {
  for (const id of ['status', 'status2']) {
    $(id).textContent = text;
    $(id).classList.toggle('ok', ok);
  }
}

// ---------- 가운데 맞추기 ----------
function setZero() {
  if (!liveUp) { $('zeroHint').textContent = '모션 센서 값이 아직 안 들어왔어요'; return false; }
  if (upright(liveUp) < 0.4) { $('zeroHint').textContent = '폰을 핸들처럼 세워서 쥔 채로 눌러 주세요'; return false; }
  zeroDeg = rollAngle(liveUp);
  const a = screenAngle();
  hold = a === 90 || a === 270 ? a : holdFromUp(liveUp);
  S.angle = 0; S.flat = false; S.zeroed = true;
  lastRot = -1;
  layout();
  drawWheel();
  send();
  return true;
}
$('zero').onclick = () => {
  if (!setZero()) return;
  $('zeroScreen').hidden = true;
  $('pad').hidden = false;
};
$('rezero').onclick = () => setZero();

// ---------- 페달: 누르면 100%, 떼면 0% ----------
function bindPedal(el, key) {
  const ids = new Set();
  const update = () => {
    const on = ids.size > 0;
    if (on === S[key]) return;
    S[key] = on;
    el.classList.toggle('on', on);
    send();
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    ids.add(e.pointerId);
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* */ }
    update();
  });
  const up = (e) => { if (ids.delete(e.pointerId)) update(); };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
}
bindPedal($('gas'), 'gas');
bindPedal($('brake'), 'brake');

// ---------- 기어 (수동일 때만 보임) ----------
function bindPaddle(el, key) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    S[key]++;
    el.classList.add('on');
    send();
  });
  const off = () => el.classList.remove('on');
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
}
bindPaddle($('up'), 'upN');
bindPaddle($('down'), 'downN');

$('mode').onclick = () => {
  S.manual = !S.manual;
  $('mode').textContent = S.manual ? '수동 변속' : '자동 변속';
  $('up').hidden = !S.manual;
  $('down').hidden = !S.manual;
  send();
};

// 두 손가락 확대·길게 누르기 메뉴 막기
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

// 자동 테스트용
window.__phone = { S, get hold() { return hold; }, get zero() { return zeroDeg; } };
