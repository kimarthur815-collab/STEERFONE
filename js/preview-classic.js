// 클래식 미리보기 (v0.076 사용자 요청 "새로운 차 '클래식' — 평범한 현대 차 같은데 로봇으로 변신, 일단 3D 모델만"):
// 해안 모래사장(노을)에 흰 세단을 세우고 '변신'으로 키 4.6m 로봇 ↔ 차 (v0.077: 차·로봇은 트리포로 만든 모델). 끌어서 돌려 보기 · 단계 막대로 변신 중간 보기
// 주소: ?env=studio (단순 바닥) · ?q=low|mid|high · ?t=0~1 (변신 단계) · ?view=34f|side|34r|front|rear|top|face
import * as THREE from 'three';
import { Track } from './track.js';
import { buildTerrain } from './terrain.js';
import { terrainGeometry, farTerrainGeometry } from './scene.js';
import { Sky } from './env/sky.js';
import { Ocean } from './env/ocean.js';
import { makeGroundMaterial } from './env/ground.js';
import { Post } from './env/post.js';
import { lightAt, exposureFor, nightFor } from './env/daytime.js';
import { pickQuality, DynRes } from './env/quality.js';
import { buildClassic } from './classic/classic.js';
import { VERSION } from './version.js';

const $ = (id) => document.getElementById(id);
const Q = pickQuality();
const ARGS = new URLSearchParams(location.search);
const STUDIO = ARGS.get('env') === 'studio';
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
const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.05, 160000);
const shared = { uTime: { value: 0 } };
const sky = new Sky(renderer, { envSize: Q.envSize, skySteps: Q.skySteps, cloudShadow: Q.cloudShadow, envStep: Q.envStep, pmremSize: Q.pmremSize });
scene.add(sky.dome);

// ---------- 세울 곳: 해안 출발선 근처 모래사장의 평평한 곳, 노을이 비스듬히 뒤로 ----------
const stage = new THREE.Group();
scene.add(stage);
let ocean = null, groundAt = () => 0;
const SPOT = { x: -140, y: -116 }; // 코스 좌표 (x 동쪽, y 북쪽) — 모래사장에서 평평한 곳 (기울기 5%)
if (STUDIO) {
  const g = new THREE.Mesh(new THREE.CircleGeometry(80, 64), new THREE.MeshStandardMaterial({ color: 0x6b6156, roughness: 0.95 }));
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
  ocean = new Ocean(renderer, { detailSize: Q.oceanDet, detailWaves: Q.oceanWaves, every: Q.oceanEvery, lace: Q.lace, fragWaves: Q.fragWaves, nearDeriv: Q.nearDeriv });
  scene.add(ocean.mesh);
  groundAt = (x, y) => terrain.heightAt(x, y);
  const z = [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].reduce((a, [dx, dy]) => a + groundAt(SPOT.x + dx, SPOT.y + dy), 0) / 5;
  stage.position.set(SPOT.x, z, -SPOT.y);
}
let t = +(ARGS.get('tod') || 0.44); // 하루 때 (노을 가까이)
const light0 = lightAt(t);
// 해를 비스듬히 뒤로: 차 앞(+x)이 해 방향에서 50° 돌아간 쪽을 봄 (?lit=각도(도): 해가 그만큼 돌아간 쪽에서 비춤 — 모양 확인용)
const sunAz = Math.atan2(light0.dir[2], light0.dir[0]);
const LIT = ARGS.get('lit');
stage.rotation.y = -(sunAz + ((LIT !== null ? +LIT : 105) * Math.PI) / 180); // 기본: 해가 옆뒤에서 (차·로봇 모양이 보이고 노을빛도 화면에)
// 모래사장은 바다 쪽으로 조금 기울어 있음 → 무대를 땅 기울기에 맞춤 (바퀴 넷이 다 땅에 닿게)
if (!STUDIO) {
  const e = 2.5, hx = (groundAt(SPOT.x + e, SPOT.y) - groundAt(SPOT.x - e, SPOT.y)) / (2 * e), hy = (groundAt(SPOT.x, SPOT.y + e) - groundAt(SPOT.x, SPOT.y - e)) / (2 * e);
  const n = new THREE.Vector3(-hx, 1, hy).normalize(); // (화면 z = -코스 y)
  stage.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n));
  stage.position.y = groundAt(SPOT.x, SPOT.y);
}

const sun = new THREE.DirectionalLight(0xffffff, 1);
scene.add(sun, sun.target);
if (Q.shadow) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sun.castShadow = true;
  const s = sun.shadow, R = 4.6;
  s.mapSize.set(2048, 2048);
  Object.assign(s.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 70 });
  s.camera.updateProjectionMatrix();
  s.bias = -0.0003;
  s.normalBias = 0.025;
  s.radius = 3;
}
const post = new Post(renderer, scene, camera, sky, { samples: Q.samples, fxaa: Q.fxaa });

// ---------- 클래식 ----------
loadMsg('클래식 불러오는 중…');
await nextPaint();
let classic;
try {
  const dbg = {}; // (?carglb=·?robotglb=: 다른 GLB로 비교 — 개발용)
  if (ARGS.get('carglb')) dbg.carUrl = ARGS.get('carglb');
  if (ARGS.get('robotglb')) dbg.robotUrl = ARGS.get('robotglb');
  classic = await buildClassic((f) => loadMsg(`클래식 불러오는 중… ${Math.round(f * 100)}%`), dbg);
} catch (e) {
  fail('클래식 모델을 못 불러왔어요. 새로고침해 보세요.');
  throw e;
}
stage.add(classic.root);
let stepT = +(ARGS.get('t') || 0), goal = stepT, playing = 0; // 변신 단계 0 차 ~ 1 로봇
classic.setT(stepT);

// ---------- 카메라 (yaw 0 = 오른쪽 옆, +π/2 = 앞) ----------
const VIEWS = {
  '34f': { yaw: 0.72, pitch: 0.1, dist: 9.5, ty: 0.8 },
  side: { yaw: 0, pitch: 0.06, dist: 10.5, ty: 0.8 },
  '34r': { yaw: -0.85, pitch: 0.1, dist: 9.5, ty: 0.8 },
  front: { yaw: Math.PI / 2, pitch: 0.06, dist: 9, ty: 0.8 },
  rear: { yaw: -Math.PI / 2, pitch: 0.08, dist: 9, ty: 0.8 },
  top: { yaw: 0.4, pitch: 1.2, dist: 11, ty: 0.5 },
  low: { yaw: 0.95, pitch: -0.08, dist: 7.5, ty: 1.1 },
  face: { yaw: 1.2, pitch: 0.02, dist: 3.8, ty: 4.3 },
};
let view = { ...VIEWS['34f'] };
function setView(name) {
  view = { ...(VIEWS[name] || VIEWS['34f']) };
  for (const b of document.querySelectorAll('[data-view]')) b.classList.toggle('on', b.dataset.view === name);
  post.snap();
}
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => setView(b.dataset.view);
setView(ARGS.get('view') || '34f');
const _t = new THREE.Vector3();
function placeCamera() {
  // 로봇(키 4.6m)이거나 변신 중 차가 꼬리로 서 있으면(높이 4.5m) 위를 보고 조금 멀리
  const k = Math.max(classic.robotK(), classic.standK()), far = view.dist > 5 ? 1 : 0;
  const ty = view.ty + (view.ty < 2 ? 1.45 * k : 0), dist = view.dist * (1 + 0.16 * k * far);
  const off = new THREE.Vector3(Math.cos(view.pitch) * Math.sin(view.yaw), Math.sin(view.pitch), Math.cos(view.pitch) * Math.cos(view.yaw)).multiplyScalar(dist); // (yaw 0 = 오른쪽(+z) 옆, +π/2 = 앞(+x))
  const tl = new THREE.Vector3(classic.robotX * k, ty, 0), lp = tl.clone().add(off); // (로봇은 코로 선 차 자리 = 차 앞쪽에 섬)
  stage.updateMatrixWorld();
  camera.position.copy(lp.applyMatrix4(stage.matrixWorld));
  const gh = STUDIO ? 0 : groundAt(camera.position.x, -camera.position.z);
  if (camera.position.y < gh + 0.35) camera.position.y = gh + 0.35;
  _t.copy(tl).applyMatrix4(stage.matrixWorld);
  camera.lookAt(_t);
}
let drag = null;
const pts = new Map();
$('gl').addEventListener('pointerdown', (e) => {
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  $('gl').setPointerCapture(e.pointerId);
  drag = pts.size === 1 ? { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch, at: performance.now(), moved: false } : null;
});
$('gl').addEventListener('pointermove', (e) => {
  const prev = pts.get(e.pointerId);
  if (!prev) return;
  if (pts.size === 2) {
    const [a, b] = [...pts.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [c, d] = [...pts.values()], d1 = Math.hypot(c.x - d.x, c.y - d.y);
    if (d0 > 10) view.dist = Math.max(2.4, Math.min(30, view.dist * (d0 / d1)));
    return;
  }
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 6) drag.moved = true;
  view.yaw = drag.yaw + dx * 0.008;
  view.pitch = Math.max(-0.15, Math.min(1.45, drag.pitch + dy * 0.006));
});
const endPt = (e) => {
  if (drag && e.type === 'pointerup' && !drag.moved && performance.now() - drag.at < 350) $('ui').classList.toggle('hide');
  pts.delete(e.pointerId);
  drag = null;
};
$('gl').addEventListener('pointerup', endPt);
$('gl').addEventListener('pointercancel', endPt);
$('gl').addEventListener('wheel', (e) => { view.dist = Math.max(2.4, Math.min(30, view.dist * Math.exp(e.deltaY * 0.001))); e.preventDefault(); }, { passive: false });

// ---------- 변신 단추·단계 막대 ----------
const DUR = 5.0; // 차 → 로봇 (초) — 반대도 같음 (v0.079 사용자 "더 빠르게")
const setGoal = (g) => { goal = g; playing = g > stepT ? 1 : -1; $('go').textContent = g > 0.5 ? '차로' : '변신'; };
$('go').onclick = () => setGoal(goal > 0.5 ? 0 : 1);
$('step').oninput = () => { playing = 0; stepT = +$('step').value / 1000; goal = stepT > 0.5 ? 1 : 0; $('go').textContent = goal > 0.5 ? '차로' : '변신'; };
$('tod').value = String(Math.round(t * 1000));
$('tod').oninput = () => { t = +$('tod').value / 1000; };
let spin = false;
$('spin').onclick = () => { spin = !spin; $('spin').classList.toggle('on', spin); };

// 화면 크기·자동 해상도 (v0.104: 창 크기를 바꿔도 그대로였고, 느려도 해상도를 안 낮추던 것)
const dyn = new DynRes(Q, () => fit());
function fit() {
  renderer.setPixelRatio(baseDpr * dyn.scale); renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  const s = renderer.getDrawingBufferSize(new THREE.Vector2()); post.setSize(s.x, s.y);
}
addEventListener('resize', fit);
let time = 0, last = performance.now(), first = true, perfAt = 0;
function frame(now) {
  const realMs = Math.max(1, now - last);
  last = now;
  const dt = window.__fixedDt ?? Math.min(0.1, realMs / 1000);
  time += dt;
  if (!first) dyn.frame(realMs);
  if (playing) {
    stepT = Math.max(0, Math.min(1, stepT + (playing * dt) / DUR));
    if ((playing > 0 && stepT >= goal) || (playing < 0 && stepT <= goal)) { stepT = goal; playing = 0; }
    $('step').value = String(Math.round(stepT * 1000));
  }
  classic.setT(stepT, time);
  if (spin) view.yaw += dt * 0.22;
  placeCamera();
  camera.updateMatrixWorld();
  const light = lightAt(t);
  shared.uTime.value = time;
  sky.update(light, camera.position, time);
  scene.environment = sky.envMap;
  const c = new THREE.Vector3().setFromMatrixPosition(stage.matrixWorld);
  const [dx, dy, dz] = light.dir;
  sun.position.set(c.x + dx * 40, c.y + dy * 40, c.z + dz * 40);
  sun.target.position.set(c.x, c.y + 1.2, c.z);
  sun.target.updateMatrixWorld();
  sun.color.setRGB(...light.ground);
  sun.intensity = light.sun;
  if (ocean) ocean.update(time, camera, sky, light);
  post.exposure = exposureFor(sky.illuminance(light.el), light.el);
  post.night = nightFor(light.el);
  post.render(dt);
  if (first) { first = false; $('load').classList.add('done'); }
  if (now - perfAt > 1000 && dyn.fps) { perfAt = now; $('perf').textContent = ` ${Math.round(dyn.fps)}fps · ${Q.name} · ${classic.tris.toLocaleString()}삼각형`; }
  if (!window.__manual) requestAnimationFrame(frame);
}
loadMsg('셰이더 준비 중…');
await nextPaint();
try { await renderer.compileAsync(scene, camera); } catch (e) { /* 첫 프레임에서 */ }
requestAnimationFrame((now) => { last = now; frame(now); });

window.__classic = { Q, classic, renderer, scene, camera, post, THREE, setView, frame, get view() { return view; },
  setStep: (v) => { stepT = v; goal = v > 0.5 ? 1 : 0; playing = 0; $('step').value = String(Math.round(v * 1000)); post.snap(); },
  play: (g) => setGoal(g), hideUi: (h, clean = false) => { $('ui').classList.toggle('hide', h); for (const id of ['hint', 'ver']) $(id).style.display = h && clean ? 'none' : ''; }, setTod: (v) => { t = v; $('tod').value = String(Math.round(v * 1000)); post.snap(); } };
