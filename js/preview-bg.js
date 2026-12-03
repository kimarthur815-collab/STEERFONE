// 배경 미리보기: 하늘·해·구름·바다·모래사장, 시간 흐름(늦은 오후 → 노을 → 푸른 저녁)
// PC·태블릿·폰 모두: 기기 등급별 품질 + 프레임에 맞춘 해상도 자동 조절
import * as THREE from 'three';
import { Track } from './track.js';
import { buildTerrain } from './terrain.js';
import { terrainGeometry, farTerrainGeometry, buildRoad } from './scene.js';
import { Sky } from './env/sky.js';
import { Ocean } from './env/ocean.js';
import { makeGroundMaterial } from './env/ground.js';
import { Post } from './env/post.js';
import { lightAt, exposureFor, nightFor } from './env/daytime.js';
import { coastY } from './env/coast.js';
import { pickQuality, DynRes } from './env/quality.js';
import { PHONE_DISPLAY, autoFullscreen } from './device.js';
import { VERSION } from './version.js';

const $ = (id) => document.getElementById(id);
const Q = pickQuality();
const ARGS = new URLSearchParams(location.search);
$('vtext').textContent = `v${VERSION}`;
const loadMsg = (m) => { $('loadMsg').textContent = m; };
const fail = (m) => { $('load').classList.remove('done'); $('load').classList.add('err'); loadMsg(m); };
const nextPaint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
if (PHONE_DISPLAY) autoFullscreen('landscape');

// ---------- 그리기 준비 ----------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' });
} catch (e) {
  fail('이 기기·브라우저에서는 3D(WebGL2)를 켤 수 없어요. 크롬이나 사파리 최신 버전으로 열어 주세요.');
  throw e;
}
if (!renderer.extensions.has('EXT_color_buffer_half_float') && !renderer.extensions.has('EXT_color_buffer_float')) {
  fail('이 기기의 그래픽이 밝은 빛 계산(HDR)을 지원하지 않아요. 다른 브라우저로 열어 주세요.');
  throw new Error('no half float render targets');
}
$('gl').addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail('그래픽이 멈췄어요 (메모리 부족 등). 새로고침해 주세요.'); });
const baseDpr = Math.min(devicePixelRatio || 1, Q.dpr);
renderer.setPixelRatio(baseDpr);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE[ARGS.get('tm') || 'ACESFilmicToneMapping'];
renderer.toneMappingExposure = 1; // 노출은 후처리(번짐 전)에서
renderer.outputColorSpace = THREE.SRGBColorSpace;

await nextPaint(); // '준비 중' 글자가 먼저 보이게
loadMsg('하늘 계산 중…');
await nextPaint();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.3, 160000);
camera.rotation.order = 'YXZ';

const track = new Track();
const terrain = buildTerrain(track);
const shared = { uTime: { value: 0 } };
const sky = new Sky(renderer, { envSize: Q.envSize, skySteps: Q.skySteps, cloudShadow: Q.cloudShadow, envStep: Q.envStep, pmremSize: Q.pmremSize });
scene.add(sky.dome);
loadMsg('땅·바다 만드는 중…');
await nextPaint();
const groundMat = makeGroundMaterial(shared, { bump: Q.bump });
scene.add(new THREE.Mesh(terrainGeometry(terrain), groundMat));
const [fine, mid, coarse] = Q.far;
const far = new THREE.Mesh(farTerrainGeometry(terrain, { fine, mid, coarse }), groundMat);
far.frustumCulled = false;
scene.add(far);
scene.add(buildRoad(track, terrain, (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o })));
const ocean = new Ocean(renderer, { detailSize: Q.oceanDet, detailWaves: Q.oceanWaves, every: Q.oceanEvery, lace: Q.lace, fragWaves: Q.fragWaves, nearDeriv: Q.nearDeriv });
scene.add(ocean.mesh);
const sun = new THREE.DirectionalLight(0xffffff, 1);
scene.add(sun, sun.target);
const post = new Post(renderer, scene, camera, sky, { samples: Q.samples, fxaa: Q.fxaa });
if (ARGS.get('nobloom')) post.bloom.enabled = false;

// ---------- 해상도: 화면 크기·방향 + 프레임에 맞춘 자동 조절 ----------
const bufSize = new THREE.Vector2();
function fitView(scale = dyn ? dyn.scale : 1) {
  renderer.setPixelRatio(baseDpr * scale);
  renderer.setSize(innerWidth, innerHeight, false);
  const a = innerWidth / innerHeight;
  camera.aspect = a;
  // 세로 화면이면 옆이 너무 좁지 않게 세로 시야를 넓힘 (게임은 가로 화면 기준)
  camera.fov = a >= 1 ? 55 : Math.min(85, (2 * Math.atan(Math.tan((60 * Math.PI) / 360) / a) * 180) / Math.PI);
  camera.updateProjectionMatrix();
  renderer.getDrawingBufferSize(bufSize);
  post.setSize(bufSize.x, bufSize.y);
}
const dyn = new DynRes(Q, (s) => fitView(s));
if (ARGS.get('fixres')) dyn.frozen = true;
fitView(1);
addEventListener('resize', () => fitView());

// ---------- 카메라 자리 ----------
function nearest(x, y) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < track.count; i++) {
    const d = Math.hypot(track.x[i] - x, track.y[i] - y);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
// 나침반 방위(도, 북 0 · 동 90) → 물리 좌표 방향각
const az = (deg) => ((90 - deg) * Math.PI) / 180;
const CAMS = {
  // 바닷가 언덕길(고가 지나 남서쪽으로 내려가는 곳): 운전자 눈높이, 노을 쪽으로 달림
  road: () => { const i = nearest(222, -72); return { x: track.x[i], y: track.y[i], z: track.z[i] + 1.15, yaw: Math.atan2(track.ty[i], track.tx[i]), pitch: -0.035 }; },
  // 모래사장 물가: 해안선을 따라 서쪽(노을 쪽)을 봄 — 왼쪽이 바다
  beach: () => { const x = -150, c = 7; const y = coastY(x) + c * Math.hypot(1, 0.2); return { x, y, z: Math.min(2.6, 0.055 * c) + 1.6, yaw: az(266), pitch: -0.02 }; },
  // 동쪽 언덕 위 높은 곳: 해안 전체와 노을을 내려다봄
  high: () => { const i = nearest(330, 20); return { x: track.x[i] + 10, y: track.y[i] + 10, z: track.z[i] + 28, yaw: az(238), pitch: -0.13 }; },
};
let look = { yaw: 0, pitch: 0 };
function setCam(name) {
  const c = CAMS[name]();
  camera.position.set(c.x, c.z, -c.y);
  look = { yaw: c.yaw, pitch: c.pitch };
  post.snap();
  for (const b of document.querySelectorAll('[data-cam]')) b.classList.toggle('on', b.dataset.cam === name);
}
// 물리 방향(반시계, 동쪽 0) → 카메라 회전
function applyLook() {
  camera.rotation.y = look.yaw - Math.PI / 2;
  camera.rotation.x = look.pitch;
}
for (const b of document.querySelectorAll('[data-cam]')) b.onclick = () => setCam(b.dataset.cam);
setCam('road');

// 끌어서 둘러보기 (손가락 하나), 끌지 않고 톡 치면 아래 메뉴 숨기기/보이기
let drag = null;
$('gl').addEventListener('pointerdown', (e) => {
  if (drag) return; // 두 번째 손가락은 무시
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: look.yaw, pitch: look.pitch, at: performance.now(), full: !!(document.fullscreenElement || document.webkitFullscreenElement) };
  $('gl').setPointerCapture(e.pointerId);
});
$('gl').addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const k = (camera.fov * Math.PI) / 180 / innerHeight;
  look.yaw = drag.yaw + (e.clientX - drag.x) * k;
  look.pitch = Math.max(-1.2, Math.min(1.2, drag.pitch + (e.clientY - drag.y) * k));
});
const endDrag = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  // 첫 톡이 전체화면을 켠 경우는 메뉴를 그대로 둠
  const nowFull = !!(document.fullscreenElement || document.webkitFullscreenElement);
  if (e.type === 'pointerup' && nowFull === drag.full && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8 && performance.now() - drag.at < 350) $('ui').classList.toggle('hide');
  drag = null;
};
$('gl').addEventListener('pointerup', endDrag);
$('gl').addEventListener('pointercancel', endDrag);

// ---------- 시간 ----------
let t = 0.4, playing = false;
const NAMES = [[0.28, '늦은 오후'], [0.46, '금빛'], [0.56, '노을'], [0.72, '해 진 뒤'], [1.01, '푸른 저녁']];
const label = () => NAMES.find(([k]) => t < k)[1];
$('t').value = String(Math.round(t * 1000));
$('t').oninput = () => { t = +$('t').value / 1000; };
$('cloud').oninput = () => {
  sky.setClouds(+$('cloud').value / 100);
  $('clabel').textContent = `${$('cloud').value}%`;
};
$('play').onclick = () => {
  playing = !playing;
  if (playing && t >= 0.999) t = 0;
  $('play').textContent = playing ? '❚❚ 멈춤' : '▶ 시간 흐름';
};

// ---------- 매 프레임 ----------
let time = 0, last = performance.now(), first = true, perfAt = 0;
const frameMs = [];
function frame(now) {
  const realMs = Math.max(1, now - last);
  last = now;
  const dt = Math.min(0.1, realMs / 1000);
  time += dt;
  if (!first) {
    dyn.frame(realMs);
    frameMs.push(realMs);
    if (frameMs.length > 120) frameMs.shift();
  }
  if (playing) {
    t = Math.min(1, t + dt / 60); // 1분 동안 늦은 오후 → 푸른 저녁 (1바퀴 레이스 길이)
    $('t').value = String(Math.round(t * 1000));
    if (t >= 1) $('play').onclick();
  }
  $('tlabel').textContent = label();
  applyLook();
  camera.updateMatrixWorld();
  const light = lightAt(t);
  shared.uTime.value = time;
  sky.update(light, camera.position, time);
  scene.environment = sky.envMap;
  const [dx, dy, dz] = light.dir;
  sun.position.set(camera.position.x + dx * 1000, camera.position.y + dy * 1000, camera.position.z + dz * 1000);
  sun.target.position.copy(camera.position);
  sun.color.setRGB(...light.ground);
  sun.intensity = light.sun;
  ocean.update(time, camera, sky, light);
  post.exposure = exposureFor(sky.illuminance(light.el), light.el);
  post.night = nightFor(light.el);
  post.render(dt);
  if (first) {
    first = false;
    $('load').classList.add('done');
  }
  if (now - perfAt > 1000 && dyn.fps) {
    perfAt = now;
    $('perf').textContent = `${Math.round(dyn.fps)}fps · 해상도 ${Math.round(dyn.scale * 100)}% · ${Q.name}`;
  }
  requestAnimationFrame(frame);
}
loadMsg('셰이더 준비 중…');
await nextPaint();
// 셰이더를 미리 (가능하면 멈추지 않고) 준비
try { await renderer.compileAsync(scene, camera); } catch (e) { /* 안 되면 첫 프레임에서 */ }
requestAnimationFrame((now) => { last = now; frame(now); });

// 자동 테스트·스크린샷용
window.__bg = {
  Q,
  perf: () => { const a = [...frameMs].sort((x, y) => x - y); return { n: a.length, median: a[a.length >> 1], scale: dyn.scale, fps: dyn.fps, buf: [bufSize.x, bufSize.y] }; },
  dbg: () => {
    const a = new Uint16Array(4);
    renderer.readRenderTargetPixels(post.meter.adapt[post.meter.cur], 0, 0, 1, 1, a);
    const avg = 2 ** THREE.DataUtils.fromHalfFloat(a[0]), br = 2 ** THREE.DataUtils.fromHalfFloat(a[1]);
    const L = lightAt(t);
    return { t, el: +L.el.toFixed(2), E: +sky.illuminance(L.el).toPrecision(3), expE: +post.exposure.toPrecision(3), avg: +avg.toPrecision(3), br: +br.toPrecision(3), night: +post.night.toFixed(2) };
  },
  hideUi: (h) => $('ui').classList.toggle('hide', h),
  setClouds: (a) => sky.setClouds(a),
  setT: (v) => { t = v; $('t').value = String(Math.round(v * 1000)); post.snap(); },
  setCam, get t() { return t; }, renderer, sky, post, scene, ocean, camera, THREE,
};
