// 게임 화면 (PC·노트북·TV·폰·태블릿, 가로만)
// 1단계(회색 상자): QR로 폰 연결 → 가운데 맞추기 → 서킷을 1인칭으로 자유 주행
import { DisplayNet } from './net.js';
import { Track } from './track.js';
import { Car, phoneToSteer } from './car.js';
import { World } from './scene.js';
import { PHONE_DISPLAY, autoFullscreen } from './device.js';
import { VERSION } from './version.js';
import qrcode from '../vendor/qrcode.js';

const $ = (id) => document.getElementById(id);
$('ver').textContent = `v${VERSION}`;
autoFullscreen('landscape');

const track = new Track();
const car = new Car();
const start = track.start();
car.reset(start.x, start.y, start.heading);
const world = new World($('gl'), track, { phone: PHONE_DISPLAY });
window.addEventListener('resize', () => world.resize());

// 1P 입력 (2인용 대비해 폰마다 따로 둠)
const P1 = { link: null, angle: 0, gas: false, brake: false, manual: false, zeroed: false, upSeen: null, downSeen: null };
let mode = 'lobby'; // lobby → drive ⇄ pause
let tipTimer = 0;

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
  P1.upSeen = null; P1.downSeen = null; // 폰이 새로 열렸을 수 있으니 기어 버튼 횟수는 새로 셈
  if (mode === 'lobby') lobbyMsg("폰 연결됨 — 폰을 가로로 두 손에 쥐고 '가운데 맞추기'를 누르세요", 'ok');
});
net.on('phone-lost', (slot) => {
  if (slot !== 0) return;
  P1.link = null;
  if (mode === 'drive') setMode('pause');
  else if (mode === 'lobby') lobbyMsg('폰 연결이 끊겼어요. QR을 다시 찍으세요', 'err');
});
net.on('input', (slot, s) => {
  if (slot !== 0) return;
  P1.angle = s.angle; P1.gas = s.gas; P1.brake = s.brake; P1.zeroed = s.zeroed;
  if (s.manual !== P1.manual) { P1.manual = s.manual; car.setManual(s.manual); }
  if (P1.upSeen === null) { P1.upSeen = s.upN; P1.downSeen = s.downN; }
  while (P1.upSeen < s.upN) { car.shift(+1); P1.upSeen++; }
  while (P1.downSeen < s.downN) { car.shift(-1); P1.downSeen++; }
  if (s.zeroed && mode !== 'drive') setMode('drive');
});

function setMode(m) {
  const first = mode === 'lobby' && m === 'drive';
  mode = m;
  $('lobby').hidden = m !== 'lobby';
  $('pause').hidden = m !== 'pause';
  $('hud').hidden = m === 'lobby';
  if (first) showTip('오른쪽 엄지 = 가속 · 왼쪽 엄지 = 브레이크', 6);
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

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  // 신호가 1.5초 넘게 안 오면 끊긴 걸로 봄 (빠른 채널은 끊김 알림이 늦을 수 있음)
  if (mode === 'drive' && P1.link && now - P1.link.last > 1500) setMode('pause');
  if (mode === 'drive') {
    input.steer = phoneToSteer(P1.angle);
    input.gas = P1.gas ? 1 : 0;
    input.brake = P1.brake ? 1 : 0;
    acc += dt;
    while (acc >= STEP) { car.step(STEP, input, track); acc -= STEP; }
  } else acc = 0;
  world.update(car, P1.angle, dt);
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
  $('mode').textContent = car.manual ? '수동 변속' : '자동 변속';
  const l = mode === 'drive' ? P1.link : null;
  $('conn').textContent = l ? `1P · 지연 약 ${Math.round(l.rtt / 2)}ms · 핸들 ${Math.round(P1.angle)}°` : '1P · 연결 끊김';
  $('conn').classList.toggle('bad', !l || l.rtt > 120);
}

requestAnimationFrame(frame);

// 자동 테스트용 (게임에는 영향 없음)
window.__sf = { car, track, P1, net, get mode() { return mode; } };
