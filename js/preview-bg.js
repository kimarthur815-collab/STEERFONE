// 배경 미리보기: 하늘·해·구름·바다·모래사장, 시간 흐름(늦은 오후 → 노을 → 푸른 저녁)
import * as THREE from 'three';
import { Track } from './track.js';
import { buildTerrain } from './terrain.js';
import { terrainGeometry, farTerrainGeometry, buildRoad } from './scene.js';
import { Sky } from './env/sky.js';
import { Ocean } from './env/ocean.js';
import { makeGroundMaterial } from './env/ground.js';
import { Post } from './env/post.js';
import { lightAt, exposureFor, nightFor } from './env/daytime.js';
import { landDist, coastY } from './env/coast.js';
import { VERSION } from './version.js';

const $ = (id) => document.getElementById(id);
$('ver').textContent = `v${VERSION}`;
const PHONE = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;

const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, PHONE ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE[new URLSearchParams(location.search).get('tm') || 'ACESFilmicToneMapping'];
renderer.toneMappingExposure = 1; // 노출은 후처리(번짐 전)에서
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.3, 160000);
camera.rotation.order = 'YXZ';

const track = new Track();
const terrain = buildTerrain(track);
const shared = { uTime: { value: 0 } };
const sky = new Sky(renderer);
scene.add(sky.dome);
const groundMat = makeGroundMaterial(shared);
scene.add(new THREE.Mesh(terrainGeometry(terrain), groundMat));
const far = new THREE.Mesh(farTerrainGeometry(terrain), groundMat);
far.frustumCulled = false;
scene.add(far);
scene.add(buildRoad(track, terrain, (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o })));
const ocean = new Ocean(renderer);
scene.add(ocean.mesh);
const sun = new THREE.DirectionalLight(0xffffff, 1);
scene.add(sun, sun.target);
const post = new Post(renderer, scene, camera, sky, { samples: PHONE ? 2 : 4 });
if (new URLSearchParams(location.search).get('nobloom')) post.bloom.enabled = false;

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

// 끌어서 둘러보기
let drag = null;
$('gl').addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw: look.yaw, pitch: look.pitch, at: performance.now() }; $('gl').setPointerCapture(e.pointerId); });
$('gl').addEventListener('pointermove', (e) => {
  if (!drag) return;
  const k = (camera.fov * Math.PI) / 180 / innerHeight;
  look.yaw = drag.yaw + (e.clientX - drag.x) * k;
  look.pitch = Math.max(-1.2, Math.min(1.2, drag.pitch + (e.clientY - drag.y) * k));
});
// 끌지 않고 톡 치면 아래 메뉴 숨기기/보이기
$('gl').addEventListener('pointerup', (e) => {
  if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6 && performance.now() - drag.at < 350) $('ui').classList.toggle('hide');
  drag = null;
});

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

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  const s = renderer.getDrawingBufferSize(new THREE.Vector2());
  post.setSize(s.x, s.y);
});

const clock = new THREE.Clock();
let time = 0;
function frame() {
  const dt = Math.min(0.1, clock.getDelta());
  time += dt;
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
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 자동 테스트·스크린샷용
window.__bg = { dbg: () => { const a = new Uint16Array(4); renderer.readRenderTargetPixels(post.meter.adapt[post.meter.cur], 0, 0, 1, 1, a); const avg = 2 ** THREE.DataUtils.fromHalfFloat(a[0]), br = 2 ** THREE.DataUtils.fromHalfFloat(a[1]); const L = lightAt(t); return { t, el: +L.el.toFixed(2), E: +sky.illuminance(L.el).toPrecision(3), expE: +post.exposure.toPrecision(3), avg: +avg.toPrecision(3), auto: +Math.log2(Math.min(0.16 / avg, 0.55 / br) / post.exposure).toFixed(2), br: +br.toPrecision(3), night: +post.night.toFixed(2) }; }, hideUi: (h) => $('ui').classList.toggle('hide', h), setClouds: (a) => sky.setClouds(a), setT: (v) => { t = v; $('t').value = String(Math.round(v * 1000)); post.snap(); }, setCam, get t() { return t; }, renderer, sky, post, scene, ocean, camera, THREE };
