// 폰 핸들: 폰을 가로로 쥐고 핸들처럼 돌린 각도 + 엄지 페달(디지털)을 게임 화면으로 보냄
import { PhoneNet, packState, makeEventSender } from './net.js';
import { upFromBetaGamma, rollAngle, steerAngle, holdFromUp, upright, uiRotation, STEER_SENS, STEER_SENS_KEY, scaleSteer, makeSteerFilter, PHONE_BASE } from './steer.js';
import { goFullscreen } from './device.js';
import { bindBtnPad } from './btnpad.js';
import { MAP_ART } from './mapart.js';
import { VERSION } from './version.js';
import { VEHICLES } from './vehicles.js';
import { Hexagon, SkillCard } from './pick/hexagon.js';
import { LL, nextLabel, trDom } from './i18n.js';
import { DOM_EN } from './i18n-dom.js';
trDom(document.body, DOM_EN); // (v0.166) HTML에 박힌 글을 이 폰의 언어로 (js/i18n.js)

const $ = (id) => document.getElementById(id);
$('ver').textContent = `v${VERSION}`;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const [hostId, slotStr] = decodeURIComponent(location.hash.slice(1)).split('.');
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
  $('deg').textContent = LL(`${S.angle > 0 ? '오른쪽 ' : S.angle < 0 ? '왼쪽 ' : ''}${Math.abs(Math.round(S.angle))}°`, `${S.angle > 0 ? 'Right ' : S.angle < 0 ? 'Left ' : ''}${Math.abs(Math.round(S.angle))}°`);
  $('flat').hidden = !S.flat;
}

// ---------- 보내기 ----------
// (성능 피드백) 조향 감도: 이 폰에 기억, 보낼 때만 곱함 (폰 화면 속 핸들은 실제로 돌린 만큼)
let sensKey = 'normal';
try { const v = localStorage.getItem(STEER_SENS_KEY); if (STEER_SENS[v]) sensKey = v; } catch (e) { /* */ }
function drawSens() { for (const b of document.querySelectorAll('#pSens button')) b.classList.toggle('on', b.dataset.s === sensKey); }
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
  $('startHint').textContent = LL('게임 화면에 뜬 QR을 폰 카메라로 찍어서 들어와 주세요', 'Scan the QR on the game screen with your phone camera to join');
} else if (IOS) {
  $('startHint').textContent = LL('모션 센서 권한을 물어보면 허용해 주세요. 제어 센터에서 화면 세로 고정을 켜 두면 핸들을 크게 돌려도 화면이 안 돌아가요', 'Allow motion sensors when asked. Turn on portrait orientation lock in Control Center so the screen does not rotate when you turn hard');
}

$('go').onclick = async () => {
  if (!hostId) return;
  const ok = await askPermission(); // (v0.066 권한이 없어도 '버튼으로 하기'는 됨)
  if (ok) window.addEventListener('deviceorientation', onOrient);
  else $('zeroHint').textContent = LL('모션 센서 권한이 없어요. "버튼으로 하기"를 눌러 주세요', 'No motion sensor permission. Please tap "Use buttons"');
  goFullscreen('landscape').then(() => setTimeout(layout, 300));
  keepAwake();
  $('start').hidden = true;
  $('zeroScreen').hidden = false;
  net = new PhoneNet(hostId, slot, phoneId);
  net.on('slot', (s) => { slot = s; setStatus(LL(`연결됨 · ${slot + 1}P`, `Connected · ${slot + 1}P`), true); try { history.replaceState(null, '', `#${hostId}.${slot}`); } catch (e) { /* */ } });
  net.on('status', (s) => setStatus(s, false));
  net.on('open', () => { setStatus(LL(`연결됨 · ${slot + 1}P`, `Connected · ${slot + 1}P`), true); send(); });
  net.on('close', () => setStatus(LL('연결이 끊겼어요. 다시 연결하는 중…', 'Disconnected. Reconnecting…'), false));
  net.on('msg', (d) => {
    if (d.t === 'ui') { ui = d; applyUi(); }
    else if (d.t === 'hud') pHud(d);
    else if (d.t === 'vib' && navigator.vibrate) navigator.vibrate(d.p); // 게임 화면이 보낸 진동 (벽·길 밖·미끄러짐·변속)
  });
  net.on('ping', (d) => {
    if (d.rtt) $('status2').textContent = LL(`연결됨 · ${slot + 1}P · 지연 약 ${Math.round(d.rtt / 2)}ms`, `Connected · ${slot + 1}P · lag about ${Math.round(d.rtt / 2)}ms`);
  });
  net.start();
  setTimeout(() => {
    if (!liveUp && !S.btn) $('zeroHint').textContent = LL('모션 센서 값이 안 들어와요. "버튼으로 하기"를 눌러 주세요', 'No motion sensor data. Please tap "Use buttons"');
  }, 2500);
};

function setStatus(text, ok) {
  for (const id of ['status', 'status2', 'status3']) {
    $(id).textContent = text;
    $(id).classList.toggle('ok', ok);
  }
}

// ---------- 가운데 맞추기 ----------
function setZero() {
  if (!liveUp) { $('zeroHint').textContent = LL('모션 센서 값이 아직 안 들어왔어요', 'No motion sensor data yet'); return false; }
  if (upright(liveUp) < 0.4) { $('zeroHint').textContent = LL('폰을 핸들처럼 세워서 쥔 채로 눌러 주세요', 'Hold the phone upright like a wheel and tap'); return false; }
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
const TILT_KEY = 'steerfone.padTilt'; // (v0.161) 이 폰으로 기울이기를 해 봤나 → 다음부턴 '가운데 맞추기'가 먼저
function zeroLook(tilt) {
  $('zeroScreen').classList.toggle('tilt', tilt); $('zeroLead').textContent = tilt ? LL('가운데 맞추기', 'Center') : LL('어떻게 조종할까요?', 'How do you want to steer?');
  $('zero').querySelector('b').textContent = tilt ? LL('가운데 맞추기', 'Center') : LL('가운데 맞추고 기울여서 하기', 'Center it and tilt to steer'); $('zeroBtn').querySelector('small').hidden = tilt;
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
const btnPad = bindBtnPad($('bpad'), (st) => {
  S.gas = st.gas; S.brake = st.brake; S.left = st.left; S.right = st.right; S.boost = st.boost; S.side = st.side;
  send();
});

// (v0.067) 맵 고르기 카드: 게임 화면이 보낸 맵 목록 + 코스 모양 (바뀔 때만 다시 그림)
let pMapKey = '';
function pMapCards(list, cur) {
  const key = list.map((m) => m.id).join() + cur;
  if (key === pMapKey) return;
  pMapKey = key;
  $('pMapCards').innerHTML = list.map((m) => { const a = MAP_ART[m.id];
    return `<button class="mapcard${m.id === cur ? ' on' : ''}" data-map="${m.id}"><span class="mc-img" style="background-image:url(img/maps/${m.id}.jpg)">`
      + (a ? `<svg viewBox="0 0 160 90" aria-hidden="true"><path class="mc-road" d="${a.d}"/><path class="mc-line" d="${a.d}"/><circle class="mc-dot" r="2.4"><animateMotion dur="${(a.km * 3.2).toFixed(1)}s" repeatCount="indefinite" path="${a.d}"/></circle></svg>` : '')
      + `</span><span class="mc-text"><b>${m.name}</b><small>${m.desc}</small></span>${m.id === cur ? LL('<em>지금 맵</em>', '<em>Current</em>') : ''}</button>`; }).join('')
    + `<button class="mapcard rand" data-map="random"><span class="mc-img mc-rand">${list.map((m, k) => `<i style="background-image:url(img/maps/${m.id}.jpg);--a:${(k * 100 / list.length).toFixed(1)}%;--b:${((k + 1) * 100 / list.length).toFixed(1)}%"></i>`).join('')}<b>?</b></span>`
    + LL(`<span class="mc-text"><b>랜덤</b><small>${list.map((m) => m.name).join(' · ')} 중 하나</small></span></button>`, `<span class="mc-text"><b>Random</b><small>One of ${list.map((m) => m.name).join(' · ')}</small></span></button>`); // (v0.068 랜덤)
}
$('pMapCards').onclick = (e) => { const b = e.target.closest('[data-map]'); if (b) sendEvent({ kind: 'map', value: b.dataset.map }); };
$('pMapBack').onclick = () => sendEvent({ kind: 'map', value: 'back' });

// (v0.098 사용자 결정 '폰에도 넣기') 탈것 고르기: 그림 + 육각형 + 능력. 고르는 것은 게임 화면이 정하고 폰은 따라 그림
const pHex = new Hexagon($('pcHex')), pSkill = new SkillCard($('pcSkill'), LL('화면에서 보기', 'Show on screen')), veh = (value) => sendEvent({ kind: 'veh', value });
document.querySelector('.pc-foot').before(pSkill.ps); // (기본 효과는 육각형 밑에 — 왼쪽은 그림 자리가 모자람)
const COLOR_NAME = [LL('빨강', 'Red'), LL('파랑', 'Blue'), LL('노랑', 'Yellow'), LL('하양', 'White'), LL('검정', 'Black'), LL('초록', 'Green')]; // (pick/picker.js와 같게 — 폰은 3D 코드를 안 불러옴)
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
  const src = `img/vehicles/${v.kind}-${v.paint}.webp`, im = $('pcImg');
  if (!im.src.endsWith(src)) { im.src = src; if (dir) { im.style.setProperty('--d', dir); im.classList.remove('sw'); void im.offsetWidth; im.classList.add('sw'); } }
  $('pcGo').innerHTML = v.next === '완료' ? LL('이걸로 하기', 'Choose this') : `${LL('다음', 'Next')}<small>${nextLabel(v.next)}</small>`;
  $('pcWait').hidden = v.mine; $('pcWait').textContent = v.mine ? '' : LL(`${v.who}P가 고르는 중이에요`, `${v.who}P is choosing`); $('carScreen').classList.toggle('wait', !v.mine);
  if (v.demo && !pCar.demo) pSkill.play(v.demo);
  pCar = { kind: v.kind, demo: v.demo };
}
$('pcL').onclick = () => veh('l'); $('pcR').onclick = () => veh('r'); $('pcGo').onclick = () => veh('next'); $('pcBack').onclick = () => veh('back'); $('pcSkill').onclick = () => veh('demo');
{ // 그림을 옆으로 밀어서 넘기기 (화면을 돌려 세웠어도 내가 보는 왼쪽·오른쪽)
  let s = null; const el = $('pcPic');
  el.addEventListener('pointerdown', (e) => { s = [e.clientX, e.clientY]; });
  addEventListener('pointerup', (e) => { if (!s) return; const a = (lastRot * Math.PI) / 180, d = (e.clientX - s[0]) * Math.cos(a) + (e.clientY - s[1]) * Math.sin(a); s = null; if (Math.abs(d) > 45) veh(d < 0 ? 'r' : 'l'); });
}

// ---------- (v0.103 사용자 요청) 달리는 동안 속도·순위·능력 게이지 ----------
// d: { v 시속, g 게이지 0~100, b 쓰는 중, k 탈것, r 순위, n 몇 대 (자유 주행이면 0) } — 게임 화면이 바뀔 때만 1초에 10번까지 보냄
const HUDS = [...document.querySelectorAll('.phud')].map((el) => ({ el, r: el.querySelector('.ph-r'), v: el.querySelector('.ph-v b'), g: el.querySelector('.ph-g i b'), nm: el.querySelector('.ph-g small'), num: el.querySelector('.ph-g em') }));
const skillName = (k) => (k === 'sled' ? LL('날기', 'Fly') : k === 'runner' ? LL('뺏기', 'Hijack') : k === 'rc' ? LL('거대화', 'Giant') : k === 'classic' ? LL('변신', 'Transform') : k === 'horse' ? LL('점프', 'Jump') : k === 'bike' ? LL('윌리', 'Wheelie') : k === 'bit' ? LL('글리치', 'Glitch') : LL('부스트', 'Boost'));
function pHud(d) {
  for (const id of ['reset', 'bReset']) { const b = $(id), on = !!d.st; if (b.classList.contains('rescue') !== on) { b.classList.toggle('rescue', on); if (on && navigator.vibrate) navigator.vibrate([40, 60, 40]); } } // (v0.158 걸려서 못 움직이면 복귀 단추가 깜빡임)
  const jumps = d.k === 'horse', rc = d.k === 'runner', need = rc || d.k === 'bit' ? 50 : d.k === 'sled' ? 15 : d.k === 'classic' || d.k === 'rc' ? 100 : jumps ? 33 : 10; // 이만큼 차야 쓸 수 있음
  for (const h of HUDS) {
    const c = h.el.classList;
    h.el.hidden = !d.k;
    if (!d.k) continue;
    c.toggle('robot', d.k === 'classic'); c.toggle('jump', jumps); c.toggle('radio', rc); c.toggle('sky', d.k === 'sled'); c.toggle('ride', d.k === 'runner'); c.toggle('big', d.k === 'rc'); c.toggle('bit', d.k === 'bit'); c.toggle('on', !!d.b); c.toggle('full', !d.b && d.g >= 99); c.toggle('low', !d.b && d.g < need);
    h.v.textContent = d.v;
    h.r.hidden = !d.n; h.r.innerHTML = `<b>${d.r}</b><small>/${d.n}</small>`;
    h.g.style.width = `${d.g}%`; h.nm.textContent = skillName(d.k); h.num.textContent = jumps ? Math.floor(d.g / 33) : rc ? Math.floor(d.g / 50) : d.g;
  }
}

// ---------- 게임 화면이 알려 주는 지금 화면: 메뉴·결과·주행 ----------
let ui = { screen: 'race', menu: null, result: null }, lastSc = '';
// 메뉴 안 '설정' 판 (v0.045): 변속·폰 조향·음악·그래픽
function pPanel(on) { $('pMain').hidden = on; $('pSet').hidden = !on; }
function applyUi() {
  if (ui.menu && ui.menu.steer && performance.now() - btnPick > 1500) { const b = ui.menu.steer === 'btn'; if (b !== S.btn) { btnMode(b); return; } } // (v0.066 게임 쪽 설정을 따름)
  if (!S.zeroed) return; // 가운데 맞추기 전엔 그 화면 그대로
  const sc = ui.screen;
  const pz = !!ui.pause && ['grid', 'race', 'free'].includes(sc); // (v0.158 일시정지)
  const padOn = sc !== 'menu' && sc !== 'finish' && sc !== 'watch' && sc !== 'score' && !pz;
  $('pauseScreen').hidden = !pz;
  if (pz) { $('pzNoteP').textContent = ui.pause.note || ''; $('pzRestartP').hidden = !ui.pause.restart; $('pzMenuP').textContent = ui.pause.menu || LL('메뉴로', 'Menu'); }
  if (!['grid', 'race', 'free'].includes(sc) || pz) pHud({});
  const pick = sc === 'menu' && Array.isArray(ui.pick); // (v0.067 맵 고르기)
  const cars = sc === 'menu' && !!ui.veh; // (v0.098 탈것 고르기)
  if (cars) pCars(ui.veh); else pCar.demo = 0;
  const card = sc === 'menu' && ui.card; // (v0.161 방식 설명)
  $('cardScreen').hidden = !card; if (card && $('cdTitleP').textContent !== card.title) { $('cdTitleP').textContent = card.title; $('cdLinesP').innerHTML = card.lines.map((t) => `<li>${t}</li>`).join(''); }
  $('menuScreen').hidden = sc !== 'menu' || pick || cars || !!card;
  $('carScreen').hidden = !cars;
  $('mapScreen').hidden = !pick;
  if (pick) pMapCards(ui.pick, ui.menu && ui.menu.map);
  $('finishScreen').hidden = sc !== 'finish' && sc !== 'score'; // (v0.047 점수 합산도 같은 판)
  $('watchScreen').hidden = sc !== 'watch';
  if (!padOn && !$('pad').hidden) releasePedals(); // 페달을 누른 채 화면이 바뀌면 떼어 줌
  if (!(padOn && S.btn) && !$('bwrap').hidden) btnPad.release();
  $('pad').hidden = !padOn || S.btn;
  $('bwrap').hidden = !padOn || !S.btn; // (v0.066 버튼 운전 판)
  const man = !!(ui.menu && ui.menu.gearbox === 'manual') && ui.kind !== 'horse' && ui.kind !== 'runner' && ui.kind !== 'sled'; // 수동일 때만 변속 버튼 (말은 단이 없음)
  for (const id of ['shUp', 'shDown', 'bShUp', 'bShDown']) $(id).hidden = !man;
  for (const b of document.querySelectorAll('[data-b="boost"]')) { const t = skillName(ui.kind); if (b.textContent !== t) b.textContent = t; } // (v0.081 클래식: 부스트 자리가 변신)
  if (sc === 'menu' && lastSc !== 'menu') pPanel(false); // (v0.045 메뉴로 올 때마다 처음 판부터 — 1초마다 오는 화면 알림엔 그대로)
  lastSc = sc;
  if (sc === 'menu' && ui.menu) {
    $('pLapsN').textContent = ui.menu.laps;
    for (const b of document.querySelectorAll('#menuScreen .mrow button')) b.classList.toggle('on', String(ui.menu[b.dataset.k]) === b.dataset.v);
    drawSens();
    for (const r of document.querySelectorAll('#menuScreen .race-only')) r.hidden = ui.menu.mode === 'free' || (ui.menu.rule !== 'race' && r.classList.contains('laps-row')) || (r.classList.contains('gp-row') && ui.menu.rule !== 'gp'); // (v0.148 온라인도 방식 고름 — 친구 폰에서 눌러도 방장 것만 바뀜)
    for (const r of document.querySelectorAll('#menuScreen .online-note')) r.hidden = ui.menu.mode !== 'online'; // 온라인 방은 게임 화면에서
    $('pTut').hidden = ui.menu.mode === 'online'; // (v0.075 튜토리얼은 혼자)
  }
  if (sc === 'finish' && ui.result) {
    const { rank, of, time, canWatch, canEnd } = ui.result;
    $('fRank').textContent = LL(`${rank}위로 완주`, `Finished P${rank}`);
    $('fTime').textContent = time != null ? LL(`${of}대 중 ${rank}위 · ${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, '0')}`, `P${rank} of ${of} · ${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, '0')}`) : '';
    $('fWatch').hidden = !canWatch;
  }
  const going = sc === 'score' && !!ui.score && !ui.score.done, early = sc === 'finish' && !!ui.result && !!ui.result.canEnd;
  $('fSkip').hidden = !going; $('fNext').hidden = !(going || early); // (v0.112 '다음': 한 항목씩 · v0.113 아직 발표 전이면 '바로 발표 보기')
  $('fNext').textContent = early ? LL('바로 발표 보기', 'Skip to results') : LL('다음', 'Next');
  $('fAgain').hidden = going || sc === 'finish'; // (다시 하기는 발표가 끝난 뒤에)
  $('fAgain').textContent = (ui.score && ui.score.again) || LL('다시 하기', 'Play again'); // (v0.141 그랑프리: 다음 맵)
  { const nx = sc === 'score' && ui.score && ui.score.done ? ui.score.next : ''; $('fMap').hidden = !nx; $('fMap').textContent = nx ? LL(`다음 맵 · ${nx}`, `Next map · ${nx}`) : ''; } // (v0.156)
  if (sc === 'score') { // (v0.047) 발표 중엔 '건너뛰기', 끝나면 합계 순위·점수
    const s = ui.score || { done: false };
    $('fWatch').hidden = true;
    $('fAgain').disabled = !s.done;
    $('fRank').textContent = !s.done ? LL('점수 합산 중', 'Adding up scores') : s.win ? LL('우승!', 'You win!') : LL(`합계 ${s.rank}위`, `P${s.rank} overall`);
    $('fTime').textContent = s.done ? LL(`${s.of}대 중 ${s.rank}위 · ${s.total.toLocaleString('ko-KR')}점${s.title ? ` · ${s.title}` : ''}`, `P${s.rank} of ${s.of} · ${s.total.toLocaleString('en-US')} pts${s.title ? ` · ${s.title}` : ''}`) : LL('게임 화면을 봐 주세요', 'Watch the game screen'); // (v0.112 별명)
  }
  if (sc === 'watch' && ui.watch) $('wWho').textContent = LL(`${ui.watch.name} · ${ui.watch.pos}위`, `${ui.watch.name} · P${ui.watch.pos}`);
}
for (const b of document.querySelectorAll('#menuScreen .mrow button')) {
  if (b.dataset.k === 'laps') { // (v0.140 바퀴 − +: 누르고 있으면 계속)
    if (!b.dataset.v) continue;
    let t = 0; const one = () => sendEvent({ kind: 'set', key: 'laps', value: b.dataset.v }), go = (ms) => { t = setTimeout(() => { one(); go(130); }, ms); };
    b.addEventListener('pointerdown', () => { one(); go(450); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => clearTimeout(t));
    continue;
  }
  b.onclick = () => sendEvent({ kind: 'set', key: b.dataset.k, value: b.dataset.v });
}
for (const b of document.querySelectorAll('#pSens button')) { // (조향 감도는 게임 화면 설정이 아니라 이 폰 것)
  b.onclick = () => { sensKey = b.dataset.s; try { localStorage.setItem(STEER_SENS_KEY, sensKey); } catch (e) { /* */ } drawSens(); send(); };
}
drawSens();
$('mStart').onclick = () => sendEvent({ kind: 'start' });
$('pTut').onclick = () => sendEvent({ kind: 'tutorial' }); // (v0.075)
$('pSetBtn').onclick = () => pPanel(true);
$('pSetDone').onclick = () => pPanel(false);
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
$('padMenu').onclick = () => sendEvent({ kind: 'menu' }); // (v0.158 달리는 중이면 게임이 일시정지 판을 엶)
$('bMenu').onclick = () => sendEvent({ kind: 'menu' });
$('pzGoP').onclick = () => sendEvent({ kind: 'resume' });
$('cdOkP').onclick = () => sendEvent({ kind: 'card' }); // (v0.161 방식 설명 카드)
$('pzRestartP').onclick = () => sendEvent({ kind: 'restart' });
$('pzMenuP').onclick = () => sendEvent({ kind: 'quit' });
$('bReset').onclick = () => sendEvent({ kind: 'reset' });
$('rezero').onclick = () => setZero();
$('reset').onclick = () => sendEvent({ kind: 'reset' }); // 도로 가운데로 다시 놓기
// 수동 변속: 누르는 순간 바로 보냄
for (const [id, d] of [['shUp', 1], ['shDown', -1], ['bShUp', 1], ['bShDown', -1]]) {
  const el = $(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.classList.add('on'); sendEvent({ kind: 'shift', d }); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, () => el.classList.remove('on'));
}

// ---------- 페달: 누르면 100%, 떼면 0% ----------
const pedalIds = {};
function releasePedals() {
  for (const key of ['gas', 'brake']) {
    if (pedalIds[key]) pedalIds[key].clear();
    S[key] = false;
    $(key).classList.remove('on');
  }
  send();
}
function bindPedal(el, key) {
  const ids = new Set();
  pedalIds[key] = ids;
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

// 두 손가락 확대·길게 누르기 메뉴 막기
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

// 자동 테스트용
window.__phone = { S, get hold() { return hold; }, get zero() { return zeroDeg; } };
