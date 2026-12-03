// 게임 화면 (PC·노트북·TV·폰·태블릿, 가로만)
// 1단계(회색 상자): QR로 폰 연결 → 가운데 맞추기 → 산길·해안 코스를 1인칭으로 자유 주행. 키보드(WASD)로도 가능
import { DisplayNet } from './net.js';
import { Track } from './track.js';
import { Car, phoneToSteer, STEER_MAP } from './car.js';
import { World } from './scene.js';
import { PHONE_DISPLAY, autoFullscreen } from './device.js';
import { VERSION } from './version.js';
import qrcode from '../vendor/qrcode.js';

const $ = (id) => document.getElementById(id);
$('ver').textContent = `v${VERSION}`;
if (PHONE_DISPLAY) document.body.classList.add('phone-display');
autoFullscreen('landscape');

const track = new Track();
const car = new Car();
const start = track.start();
car.reset(start.x, start.y, start.heading, start.z);
const world = new World($('gl'), track, { phone: PHONE_DISPLAY });
window.addEventListener('resize', () => world.resize());

// 1P 입력 (2인용 대비해 폰마다 따로 둠)
const P1 = { link: null, angle: 0, gas: false, brake: false, zeroed: false };
let mode = 'lobby'; // lobby → drive ⇄ pause
let kbMode = false; // '키보드로 하기'로 시작했으면 폰이 없어도 멈추지 않음
let tipTimer = 0;
let wrongT = 0; // 거꾸로 달린 시간

// 도로 가운데로 다시 놓기 (폰 '복귀' 버튼, 키보드 R)
function doReset() {
  if (mode !== 'drive') return;
  car.resetToTrack(track);
  showTip('도로로 복귀', 1.5);
}

// ---------- 키보드 (WASD). 키를 누르는 동안은 폰보다 키보드가 우선 ----------
const KB = { w: false, a: false, s: false, d: false, steer: 0 };
const KB_STEER = { in: 2.5, out: 5 }; // 조향이 끝까지 가는 속도·가운데로 돌아오는 속도 (1/s, 임시값)
const KEYS = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd' }; // 한글 입력 상태여도 같은 자리 키로 인식
window.addEventListener('keydown', (e) => {
  if (KEYS[e.code]) KB[KEYS[e.code]] = true;
  if (e.code === 'KeyR' && !e.repeat) doReset();
});
window.addEventListener('keyup', (e) => { if (KEYS[e.code]) KB[KEYS[e.code]] = false; });
window.addEventListener('blur', () => { KB.w = KB.a = KB.s = KB.d = false; });
for (const b of document.querySelectorAll('.kb')) {
  b.onclick = () => {
    kbMode = true;
    setMode('drive');
    showTip('W = 가속 · S = 브레이크 · A·D = 조향 · R = 복귀', 6);
    b.blur();
  };
}

function qrImg(url) {
  const q = qrcode(0, 'M');
  q.addData(url);
  q.make();
  return q.createDataURL(6, 2);
}
function lobbyMsg(text, cls = '') {
  $('lobbyMsg').textContent = text;
  $('lobbyMsg').className = cls;
}

const net = new DisplayNet();
net.open().then(() => {
  const url = net.phoneUrl(0);
  for (const id of ['qr', 'qr2']) $(id).innerHTML = `<img alt="폰 연결 QR" src="${qrImg(url)}">`;
  $('url').textContent = url;
  lobbyMsg('폰 카메라로 QR을 찍으세요');
}).catch((e) => {
  lobbyMsg(`연결 서버에 접속할 수 없어요 (${e.type || e.message || e}). 새로고침해 주세요`, 'err');
});

net.on('phone', (slot, link) => {
  if (slot !== 0) return;
  P1.link = link;
  if (mode === 'lobby') lobbyMsg("폰 연결됨 — 폰을 가로로 두 손에 쥐고 '가운데 맞추기'를 누르세요", 'ok');
});
net.on('phone-lost', (slot) => {
  if (slot !== 0) return;
  P1.link = null;
  if (mode === 'drive' && !kbMode) setMode('pause');
  else if (mode === 'lobby') lobbyMsg('폰 연결이 끊겼어요. QR을 다시 찍으세요', 'err');
});
net.on('event', (slot, ev) => {
  if (slot === 0 && ev.kind === 'reset') doReset();
});
net.on('input', (slot, s) => {
  if (slot !== 0) return;
  P1.angle = s.angle; P1.gas = s.gas; P1.brake = s.brake; P1.zeroed = s.zeroed;
  if (s.zeroed && mode !== 'drive') setMode('drive');
});

function setMode(m) {
  const first = mode === 'lobby' && m === 'drive';
  mode = m;
  $('lobby').hidden = m !== 'lobby';
  $('pause').hidden = m !== 'pause';
  $('hud').hidden = m === 'lobby';
  if (first && !kbMode) showTip('오른쪽 엄지 = 가속 · 왼쪽 엄지 = 브레이크', 6);
}
function showTip(text, secs) {
  $('tip').textContent = text;
  $('tip').classList.remove('off');
  tipTimer = secs;
}

// ---------- 루프: 물리는 1/240초 고정 간격, 그리기는 화면 주사율대로 ----------
const STEP = 1 / 240;
let acc = 0, last = performance.now(), hudT = 0;
const input = { steer: 0, gas: 0, brake: 0 };
let wheelDeg = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  // 신호가 1.5초 넘게 안 오면 끊긴 걸로 봄 (빠른 채널은 끊김 알림이 늦을 수 있음)
  if (mode === 'drive' && !kbMode && P1.link && now - P1.link.last > 1500) setMode('pause');
  // 키보드 조향: 누르면 서서히 끝까지, 떼면 가운데로
  const kt = (KB.d ? 1 : 0) - (KB.a ? 1 : 0);
  const rate = kt !== 0 && kt * KB.steer >= 0 ? KB_STEER.in : KB_STEER.out;
  KB.steer += Math.max(-rate * dt, Math.min(rate * dt, kt - KB.steer));
  const kbSteering = kt !== 0 || KB.steer !== 0;
  wheelDeg = kbSteering ? KB.steer * STEER_MAP.fullLockDeg : P1.angle; // 화면 속 핸들
  if (mode === 'drive') {
    input.steer = kbSteering ? KB.steer : phoneToSteer(P1.angle);
    input.gas = P1.gas || KB.w ? 1 : 0;
    input.brake = P1.brake || KB.s ? 1 : 0;
    acc += dt;
    while (acc >= STEP) { car.step(STEP, input, track); acc -= STEP; }
    wrongT = car.vAlong < -2 ? wrongT + dt : 0; // 코스 반대 방향으로 달림
  } else acc = 0;
  $('wrong').hidden = wrongT < 1;
  world.update(car, wheelDeg, dt);
  world.render();
  hudT -= dt;
  if (hudT <= 0) { hud(); hudT = 1 / 20; }
  if (tipTimer > 0 && (tipTimer -= dt) <= 0) $('tip').classList.add('off');
  requestAnimationFrame(frame);
}

function hud() {
  if (mode === 'lobby') return;
  $('speed').textContent = Math.round(car.kmh);
  $('gear').textContent = car.gearLabel;
  const x = Math.min(1, car.rpm / car.p.redline);
  $('rpm').firstElementChild.style.width = `${(x * 100).toFixed(1)}%`;
  $('rpm').classList.toggle('red', car.rpm > car.p.shiftUpRpm);
  const l = mode === 'drive' ? P1.link : null;
  $('conn').textContent = l ? `1P · 지연 약 ${Math.round(l.rtt / 2)}ms · 핸들 ${Math.round(wheelDeg)}°`
    : kbMode ? '키보드 · W 가속 · S 브레이크 · A/D 조향' : '1P · 연결 끊김';
  $('conn').classList.toggle('bad', !l && !kbMode || (l && l.rtt > 120));
}

requestAnimationFrame(frame);

// 자동 테스트용 (게임에는 영향 없음)
window.__sf = { car, track, P1, KB, net, get mode() { return mode; } };
