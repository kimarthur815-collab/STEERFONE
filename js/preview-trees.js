// 나무 미리보기: 해송·몬터레이 사이프러스·야자수 × 모양 5가지를 해변 뒤 언덕에 줄지어 세워 놓고 가까이·멀리서 봄
// 멀리서 보면 미리 구워 둔 그림(임포스터)으로 바뀜 → 가까운 모양과 같은지 확인용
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
import { TreeKit, TREE } from './env/trees.js';
import { SPECIES } from './env/treegen.js';
import { VERSION } from './version.js';

const $ = (id) => document.getElementById(id);
const Q = pickQuality();
const ARGS = new URLSearchParams(location.search);
$('vtext').textContent = `v${VERSION}`;
const loadMsg = (m) => { $('loadMsg').textContent = m; };
const nextPaint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' });
const baseDpr = Math.min(devicePixelRatio || 1, Q.dpr);
renderer.setPixelRatio(baseDpr);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
await nextPaint();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.3, 160000);
camera.rotation.order = 'YXZ';
const track = new Track();
const terrain = buildTerrain(track);
const shared = { uTime: { value: 0 } };
const sky = new Sky(renderer, { envSize: Q.envSize, skySteps: Q.skySteps, cloudShadow: Q.cloudShadow, envStep: Q.envStep, pmremSize: Q.pmremSize });
scene.add(sky.dome);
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

loadMsg('나무 만드는 중…');
await nextPaint();
const t0 = performance.now();
const kit = new TreeKit(renderer, { leafTex: (Q.base || Q.name) === 'high' ? 1024 : 512, impCell: (Q.base || Q.name) === 'high' ? 256 : 128, a2c: Q.samples > 0 });
const buildMs = Math.round(performance.now() - t0);

// 줄 세우기: 종류마다 한 줄 (해안에서 안쪽으로 c m), 나무 사이 간격 26m
const NORM = Math.hypot(1, 0.2);
const ROWS = { pine: { x0: -330, c: 120 }, cypress: { x0: -330, c: 175 }, palm: { x0: -330, c: 62 } };
const spots = [];
kit.variants.forEach((v, k) => {
  const R = ROWS[v.species];
  const x = R.x0 + v.index * 30;
  const y = coastY(x) + R.c * NORM;
  const z = terrain.heightAt(x, y);
  // 기운 쪽: 해송·사이프러스는 육지 쪽(바닷바람), 야자수는 바다 쪽
  const [wx, wz] = TREE.windDir;
  const yaw = v.species === 'palm' ? Math.atan2(wz, -wx) : Math.atan2(-wz, wx);
  spots.push({ v, k, x, y, z, yaw });
});
const M = new THREE.Matrix4(), q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
for (const s of spots) {
  q.setFromAxisAngle(UP, s.yaw);
  M.compose(P.set(s.x, s.z - 0.15, -s.y), q, S);
  for (const [geo, mat] of [[s.v.bark, s.v.barkMat], [s.v.leaf, s.v.leafMat], [s.v.bark1, s.v.barkMat1], [s.v.leaf1, s.v.leafMat1]]) {
    const m = new THREE.InstancedMesh(geo, mat, 1);
    m.setMatrixAt(0, M);
    m.frustumCulled = false;
    scene.add(m);
  }
}
const impGeo = new THREE.PlaneGeometry(1, 1);
impGeo.translate(0, 0.5, 0);
impGeo.setAttribute('aVar', new THREE.InstancedBufferAttribute(new Float32Array(spots.map((s) => s.k)), 1));
const impLod = { uImpLod: { value: new THREE.Vector4(450, 60, 50000, 100) } };
const imp = new THREE.InstancedMesh(impGeo, kit.impostorMaterial(kit.uniforms, impLod), spots.length);
spots.forEach((s, i) => { q.setFromAxisAngle(UP, s.yaw); imp.setMatrixAt(i, M.compose(P.set(s.x, s.z - 0.15, -s.y), q, S)); });
imp.frustumCulled = false;
scene.add(imp);
// r0 = 자세한 모양 끝, r1 = 중간 모양 끝(그 뒤는 그림)
function setLod(r0, r1 = 450, band = 16, band1 = 60) {
  kit.uniforms.uFade.value.set(-2, -1, r0 - band, r0);
  kit.uniforms1.uFade.value.set(r0 - band, r0, r1 - band1, r1);
  impLod.uImpLod.value.x = r1;
  impLod.uImpLod.value.y = band1;
}
setLod(90);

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

// ---------- 카메라: 줄 가운데를 바다 쪽에서 봄 ----------
let look = { yaw: 0, pitch: 0 }, camName = 'pine', camDist = 40;
const PRESET = { pine: 40, cypress: 50, palm: 34, row: 120, far: 420 };
function setCam(name, dist = PRESET[name]) {
  camName = name; camDist = dist;
  const list = name === 'row' || name === 'far' ? spots : spots.filter((s) => s.v.species === name);
  const cx = list.reduce((a, s) => a + s.x, 0) / list.length, cy = list.reduce((a, s) => a + s.y, 0) / list.length;
  const cz = list.reduce((a, s) => a + s.z, 0) / list.length;
  // 바다 쪽(해안 수직 방향)으로 dist만큼 물러남
  const nx = 0.2 / NORM, ny = -1 / NORM;
  const x = cx + nx * dist, y = cy + ny * dist;
  const gz = terrain.heightAt(x, y);
  camera.position.set(x, Math.max(gz, 0) + 1.6 + dist * 0.04, -y);
  const dx = cx - x, dy = cy - y;
  look = { yaw: Math.atan2(dy, dx), pitch: Math.atan2(cz + 6 - camera.position.y, Math.hypot(dx, dy)) };
  $('dist').value = String(Math.round(Math.min(100, (dist / PRESET[name]) * 100)));
  $('clabel').textContent = `${Math.round(dist)}m`;
  post.snap();
  for (const b of document.querySelectorAll('[data-cam]')) b.classList.toggle('on', b.dataset.cam === name);
}
for (const b of document.querySelectorAll('[data-cam]')) b.onclick = () => setCam(b.dataset.cam);
$('dist').oninput = () => setCam(camName, Math.max(8, (+$('dist').value / 100) * PRESET[camName]));
function applyLook() {
  camera.rotation.y = look.yaw - Math.PI / 2;
  camera.rotation.x = look.pitch;
}
setCam('pine');
let drag = null;
$('gl').addEventListener('pointerdown', (e) => {
  if (drag) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: look.yaw, pitch: look.pitch, at: performance.now() };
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
  if (e.type === 'pointerup' && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8 && performance.now() - drag.at < 350) $('ui').classList.toggle('hide');
  drag = null;
};
$('gl').addEventListener('pointerup', endDrag);
$('gl').addEventListener('pointercancel', endDrag);

// ---------- 시간 ----------
let t = 0.4, playing = false;
const NAMES = [[0.28, '늦은 오후'], [0.46, '금빛'], [0.56, '노을'], [0.72, '해 진 뒤'], [1.01, '푸른 저녁']];
$('t').value = String(Math.round(t * 1000));
$('t').oninput = () => { t = +$('t').value / 1000; };
$('play').onclick = () => {
  playing = !playing;
  if (playing && t >= 0.999) t = 0;
  $('play').textContent = playing ? '❚❚ 멈춤' : '▶ 시간 흐름';
};

let time = 0, last = performance.now(), first = true, perfAt = 0;
const frameMs = [];
function frame(now) {
  const realMs = Math.max(1, now - last);
  last = now;
  const dt = Math.min(0.1, realMs / 1000);
  time += dt;
  if (!first) { dyn.frame(realMs); frameMs.push(realMs); if (frameMs.length > 120) frameMs.shift(); }
  if (playing) { t = Math.min(1, t + dt / 60); $('t').value = String(Math.round(t * 1000)); if (t >= 1) $('play').onclick(); }
  $('tlabel').textContent = NAMES.find(([k]) => t < k)[1];
  applyLook();
  camera.updateMatrixWorld();
  const light = lightAt(t);
  shared.uTime.value = time;
  kit.uniforms.uTime.value = time;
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
  if (first) { first = false; $('load').classList.add('done'); }
  if (now - perfAt > 1000 && dyn.fps) { perfAt = now; $('perf').textContent = ` ${Math.round(dyn.fps)}fps · ${Q.name} · 나무 ${buildMs}ms`; }
  requestAnimationFrame(frame);
}
loadMsg('셰이더 준비 중…');
await nextPaint();
try { await renderer.compileAsync(scene, camera); } catch (e) { /* 첫 프레임에서 */ }
requestAnimationFrame((now) => { last = now; frame(now); });

window.__tp = {
  Q, kit, spots, setCam, setLod, buildMs, renderer, scene, camera, post, THREE, SPECIES,
  setT: (v) => { t = v; $('t').value = String(Math.round(v * 1000)); post.snap(); },
  hideUi: (h) => $('ui').classList.toggle('hide', h),
  look: (yaw, pitch) => { look = { yaw, pitch }; },
  get lookNow() { return look; },
};
