// 차 미리보기: GT3 느낌 레이스카를 해안 도로 위(또는 단순한 바닥 위)에 세워 두고 돌려 봄
// 주소: ?env=studio (단순 바닥) · ?q=low|mid|high · ?view=34f|34r|side|front|rear|top|low|chase|wheel · ?fov=6 (거의 정사영)
import * as THREE from 'three';
import { Track } from './track.js';
import { buildTerrain } from './terrain.js';
import { terrainGeometry, farTerrainGeometry, buildRoad } from './scene.js';
import { Sky } from './env/sky.js';
import { Ocean } from './env/ocean.js';
import { makeGroundMaterial } from './env/ground.js';
import { Post } from './env/post.js';
import { lightAt, exposureFor, nightFor } from './env/daytime.js';
import { pickQuality, DynRes } from './env/quality.js';
import { CarKit } from './carmodel/kit.js';
import { VERSION } from './version.js';

const $ = (id) => document.getElementById(id);
const Q = pickQuality();
const ARGS = new URLSearchParams(location.search);
const STUDIO = ARGS.get('env') === 'studio';
const LIT = STUDIO && ARGS.get('lit') ? +ARGS.get('lit') : 0; // 해와 카메라 사이 각 (rad)
$('vtext').textContent = `v${VERSION}`;
const loadMsg = (m) => { $('loadMsg').textContent = m; };
const fail = (m) => { $('load').classList.remove('done'); $('load').classList.add('err'); loadMsg(m); };
const nextPaint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' });
} catch (e) {
  fail('이 기기·브라우저에서는 3D(WebGL2)를 켤 수 없어요.');
  throw e;
}
const baseDpr = Math.min(devicePixelRatio || 1, Q.dpr);
renderer.setPixelRatio(baseDpr);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
await nextPaint();
loadMsg('하늘 계산 중…');
await nextPaint();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 160000);
const shared = { uTime: { value: 0 } };
const sky = new Sky(renderer, { envSize: Q.envSize, skySteps: Q.skySteps, cloudShadow: Q.cloudShadow, envStep: Q.envStep, pmremSize: Q.pmremSize });
scene.add(sky.dome);

// ---------- 차를 세울 곳 ----------
let carPos = new THREE.Vector3(0, 0, 0), carYaw = 0, ocean = null;
if (STUDIO) {
  const g = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ color: 0x2a2b2d, roughness: 0.92 }));
  g.rotation.x = -Math.PI / 2;
  g.receiveShadow = true;
  scene.add(g);
} else {
  loadMsg('땅·바다 만드는 중…');
  await nextPaint();
  const track = new Track();
  const terrain = buildTerrain(track);
  const groundMat = makeGroundMaterial(shared, { bump: Q.bump });
  const land = new THREE.Mesh(terrainGeometry(terrain), groundMat);
  land.receiveShadow = true;
  scene.add(land);
  const [fine, mid, coarse] = Q.far;
  const far = new THREE.Mesh(farTerrainGeometry(terrain, { fine, mid, coarse }), groundMat);
  far.frustumCulled = false;
  scene.add(far);
  const road = buildRoad(track, terrain, (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o }));
  road.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  scene.add(road);
  ocean = new Ocean(renderer, { detailSize: Q.oceanDet, detailWaves: Q.oceanWaves, every: Q.oceanEvery, lace: Q.lace, fragWaves: Q.fragWaves, nearDeriv: Q.nearDeriv });
  scene.add(ocean.mesh);
  // 바닷가 언덕길 (배경 미리보기 '도로에서'와 같은 곳): 노을 쪽으로 달리는 방향
  let best = 0, bd = Infinity;
  for (let i = 0; i < track.count; i++) {
    const d = Math.hypot(track.x[i] - 230, track.y[i] + 76);
    if (d < bd) { bd = d; best = i; }
  }
  const i = best;
  carPos.set(track.x[i] - track.ty[i] * 0.6, track.z[i] + 0.03, -(track.y[i] + track.tx[i] * 0.6));
  carYaw = Math.atan2(track.ty[i], track.tx[i]) - Math.PI / 2;
}

const sun = new THREE.DirectionalLight(0xffffff, 1);
scene.add(sun, sun.target);
if (Q.shadow) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sun.castShadow = true;
  const s = sun.shadow, R = 4.5;
  s.mapSize.set(2048, 2048);
  Object.assign(s.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 60 });
  s.camera.updateProjectionMatrix();
  s.bias = -0.0002;
  s.normalBias = 0.02;
  s.radius = 3;
}
const post = new Post(renderer, scene, camera, sky, { samples: Q.samples, fxaa: Q.fxaa });

// ---------- 차 ----------
loadMsg('차 만드는 중…');
await nextPaint();
const kit = new CarKit(renderer, { level: ARGS.get('lod') || Q.name });
let livery = { base: '#' + (ARGS.get('color') || 'a8121c'), number: ARGS.get('num') || '7', style: ARGS.get('style') || 'twotone' };
const car = kit.create({ livery });
car.position.copy(carPos);
car.rotation.y = carYaw;
scene.add(car);

// ---------- 화면 크기 ----------
const bufSize = new THREE.Vector2();
function fitView(scale = dyn ? dyn.scale : 1) {
  renderer.setPixelRatio(baseDpr * scale);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.getDrawingBufferSize(bufSize);
  post.setSize(bufSize.x, bufSize.y);
}
const dyn = new DynRes(Q, (s) => fitView(s));
if (ARGS.get('fixres')) dyn.frozen = true;
fitView(1);
addEventListener('resize', () => fitView());

// ---------- 카메라: 차를 가운데 두고 돎 (yaw 0 = 차 오른쪽 옆) ----------
// yaw: 0 = 오른쪽 옆, +π/2 = 앞, −π/2 = 뒤
const VIEWS = {
  '34f': { yaw: 0.75, pitch: 0.12, dist: 7.2, fov: 32 },
  '34r': { yaw: -0.8, pitch: 0.12, dist: 7.2, fov: 32 },
  side: { yaw: 0, pitch: 0.02, dist: 8.5, fov: 34 },
  front: { yaw: Math.PI / 2, pitch: 0.04, dist: 7, fov: 30 },
  rear: { yaw: -Math.PI / 2, pitch: 0.06, dist: 7, fov: 30 },
  top: { yaw: 0.001, pitch: 1.5, dist: 9, fov: 34 },
  low: { yaw: 0.55, pitch: -0.02, dist: 5.2, fov: 40, ty: 0.35 },
  chase: { yaw: -Math.PI / 2 + 0.12, pitch: 0.035, dist: 12, fov: 50, ty: 0.9 },
  wheel: { yaw: 0.3, pitch: 0.05, dist: 2.0, fov: 40, tx: 0.8, ty: 0.33, tz: -1.2 },
};
let view = { yaw: 0.75, pitch: 0.12, dist: 7.2, fov: 32, tx: 0, ty: 0.55, tz: 0 };
function setView(name) {
  const v = VIEWS[name] || VIEWS['34f'];
  view = { tx: 0, ty: 0.55, tz: 0, ...v };
  if (ARGS.get('fov')) { const f = +ARGS.get('fov'); view.dist *= Math.tan((view.fov * Math.PI) / 360) / Math.tan((f * Math.PI) / 360); view.fov = f; }
  for (const b of document.querySelectorAll('[data-view]')) b.classList.toggle('on', b.dataset.view === name);
  post.snap();
}
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => setView(b.dataset.view);
setView(ARGS.get('view') || '34f');
const _t = new THREE.Vector3();
function placeCamera() {
  const { yaw, pitch } = view;
  // 해안 도로에서는 옆으로 너무 멀어지면 가드레일 밖으로 나감: 옆 거리를 5m 안으로 (대신 조금 높게)
  let dist = view.dist;
  if (!STUDIO) {
    const lat = Math.abs(Math.cos(pitch) * Math.cos(yaw)) * dist;
    if (lat > 5.0) dist *= 5.0 / lat;
  }
  // 차 좌표에서 카메라 위치 → 세계
  // 낮은 화면에서 메뉴가 보이면 차가 메뉴에 가리지 않게 화면 위쪽으로 (보는 점을 조금 아래로)
  const ui = $('ui'), uiH = ui.classList.contains('hide') ? 0 : ui.offsetHeight / innerHeight;
  const drop = uiH > 0.2 ? dist * Math.tan((view.fov * Math.PI) / 360) * (uiH - 0.12) : 0;
  const tl = new THREE.Vector3(view.tx, view.ty - drop, view.tz);
  const off = new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.sin(yaw)).multiplyScalar(dist);
  const lp = tl.clone().add(off);
  if (lp.y < 0.22) lp.y = 0.22; // 땅 밑으로 안 들어가게
  car.updateMatrixWorld();
  camera.position.copy(lp.applyMatrix4(car.matrixWorld));
  _t.copy(tl).applyMatrix4(car.matrixWorld);
  camera.up.set(0, 1, 0);
  camera.lookAt(_t);
  if (camera.fov !== view.fov) { camera.fov = view.fov; camera.updateProjectionMatrix(); }
}

// 끌어서 돌리기, 두 손가락·휠로 가까이
let drag = null;
const pts = new Map();
$('gl').addEventListener('pointerdown', (e) => {
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  $('gl').setPointerCapture(e.pointerId);
  if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch, at: performance.now(), moved: false };
  else drag = null;
});
$('gl').addEventListener('pointermove', (e) => {
  const prev = pts.get(e.pointerId);
  if (!prev) return;
  if (pts.size === 2) {
    const [a, b] = [...pts.values()];
    const d0 = Math.hypot(a.x - b.x, a.y - b.y);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [c, d] = [...pts.values()];
    const d1 = Math.hypot(c.x - d.x, c.y - d.y);
    if (d0 > 10) view.dist = Math.max(2.2, Math.min(30, view.dist * (d0 / d1)));
    return;
  }
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 6) drag.moved = true;
  view.yaw = drag.yaw - dx * 0.008;
  view.pitch = Math.max(-0.05, Math.min(1.45, drag.pitch + dy * 0.006));
});
const endPt = (e) => {
  if (drag && e.type === 'pointerup' && !drag.moved && performance.now() - drag.at < 350) $('ui').classList.toggle('hide');
  pts.delete(e.pointerId);
  drag = null;
};
$('gl').addEventListener('pointerup', endPt);
$('gl').addEventListener('pointercancel', endPt);
$('gl').addEventListener('wheel', (e) => { view.dist = Math.max(2.2, Math.min(30, view.dist * Math.exp(e.deltaY * 0.001))); e.preventDefault(); }, { passive: false });

// ---------- 시간 (늦은 오후 ~ 노을) ----------
let t = +(ARGS.get('t') || 0.32);
const NAMES = [[0.2, '늦은 오후'], [0.4, '금빛'], [0.51, '노을']];
$('t').value = String(Math.round(t * 1000));
$('t').oninput = () => { t = +$('t').value / 1000; };

let time = 0, last = performance.now(), first = true, perfAt = 0, spin = false;
const frameMs = [];
function frame(now) {
  const realMs = Math.max(1, now - last);
  last = now;
  const dt = Math.min(0.1, realMs / 1000);
  time += dt;
  if (!first) { dyn.frame(realMs); frameMs.push(realMs); if (frameMs.length > 120) frameMs.shift(); }
  if (spin) view.yaw += dt * 0.25;
  if (LIT) { // 단순 바닥: 해가 카메라 쪽에서 비추게 차를 돌려 둠 (모양 보기용)
    const L0 = lightAt(t), aSun = Math.atan2(L0.dir[2], L0.dir[0]);
    const aLoc = Math.atan2(-Math.cos(view.pitch) * Math.sin(view.yaw), Math.cos(view.pitch) * Math.cos(view.yaw));
    car.rotation.y = aLoc - aSun - LIT;
  }
  $('tlabel').textContent = (NAMES.find(([k]) => t < k) || NAMES[NAMES.length - 1])[1];
  partsK += ((partsOn ? 1 : 0) - partsK) * Math.min(1, dt * 4);
  car.explode(partsK < 0.002 ? 0 : partsK, partsOn || partsK > 0.02);
  placeCamera();
  camera.updateMatrixWorld();
  const light = lightAt(t);
  // 등: 해가 지면 (게임과 같은 기준) 또는 '불' 버튼
  { const x = Math.min(1, Math.max(0, (1 - light.el) / 1.5)); car.setLamps(lampsOn ? 1 : x * x * (3 - 2 * x)); }
  shared.uTime.value = time;
  sky.update(light, camera.position, time);
  scene.environment = sky.envMap;
  const [dx, dy, dz] = light.dir;
  sun.position.set(carPos.x + dx * 30, carPos.y + dy * 30, carPos.z + dz * 30);
  sun.target.position.copy(carPos);
  sun.target.updateMatrixWorld();
  sun.color.setRGB(...light.ground);
  sun.intensity = light.sun;
  if (ocean) ocean.update(time, camera, sky, light);
  post.exposure = exposureFor(sky.illuminance(light.el), light.el);
  post.night = nightFor(light.el);
  post.render(dt);
  if (first) { first = false; $('load').classList.add('done'); }
  if (now - perfAt > 1000 && dyn.fps) { perfAt = now; $('perf').textContent = ` ${Math.round(dyn.fps)}fps · ${Q.name} · 차 ${kit.stats.tris.toLocaleString()}삼각형 ${kit.buildMs}ms`; }
  requestAnimationFrame(frame);
}
$('spin').onclick = () => { spin = !spin; $('spin').classList.toggle('on', spin); };
// 색·도색 바꾸기
function paintUi() {
  for (const b of document.querySelectorAll('[data-c]')) b.classList.toggle('on', '#' + b.dataset.c === livery.base);
  for (const b of document.querySelectorAll('[data-style]')) b.classList.toggle('on', b.dataset.style === livery.style);
}
for (const b of document.querySelectorAll('[data-c]')) b.onclick = () => { livery = { ...livery, base: '#' + b.dataset.c, number: b.dataset.n }; car.setLivery(livery); paintUi(); };
for (const b of document.querySelectorAll('[data-style]')) b.onclick = () => { livery = { ...livery, style: b.dataset.style }; car.setLivery(livery); paintUi(); };
paintUi();
// 부품 나눔 보기: 부서질 단위로 나눠 둔 것을 펼쳐서 색으로
let partsK = 0, partsOn = false;
$('parts').onclick = () => { partsOn = !partsOn; $('parts').classList.toggle('on', partsOn); };
let lampsOn = false;
$('lamps').onclick = () => { lampsOn = !lampsOn; $('lamps').classList.toggle('on', lampsOn); };
loadMsg('셰이더 준비 중…');
await nextPaint();
try { await renderer.compileAsync(scene, camera); } catch (e) { /* 첫 프레임에서 */ }
requestAnimationFrame((now) => { last = now; frame(now); });

window.__car = {
  Q, kit, car, renderer, scene, camera, post, THREE, setView,
  setLivery: (lv) => { livery = { ...livery, ...lv }; car.setLivery(livery); paintUi(); },
  parts: (on) => { partsOn = on; partsK = on ? 1 : 0; },
  lamps: (on) => { lampsOn = on; },
  setT: (v) => { t = v; $('t').value = String(Math.round(v * 1000)); post.snap(); },
  hideUi: (h) => $('ui').classList.toggle('hide', h),
  get view() { return view; },
  frames: () => frameMs.length,
};
