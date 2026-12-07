// 차 미리보기: GT3 느낌 레이스카를 해안 도로 위(또는 단순한 바닥 위)에 세워 두고 돌려 봄
// 주소: ?env=studio (단순 바닥) · ?q=low|mid|high · ?view=34f|34r|side|front|rear|top|low|chase|wheel|fp · ?fov=6 (거의 정사영)
// fp = 1인칭 (v0.021): 운전석에 앉아 해안 코스를 스스로 달림 (게임과 같은 차 물리) — 핸들 화면·움직이는 팔·거울 확인용
// v0.022 후보: ?wheel=now|a|b · ?mirror=now|a|b (1인칭 메뉴 버튼으로도 바꿈). 1인칭에선 파랑 23번이 뒤에서 따라옴 (거울·화면 확인용)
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
import { FirstPerson } from './carmodel/fp.js';
import { Car, CAR } from './car.js';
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
let carPos = new THREE.Vector3(0, 0, 0), carYaw = 0, ocean = null, track = null, startI = 0;
if (STUDIO) {
  const g = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ color: 0x2a2b2d, roughness: 0.92 }));
  g.rotation.x = -Math.PI / 2;
  g.receiveShadow = true;
  scene.add(g);
} else {
  loadMsg('땅·바다 만드는 중…');
  await nextPaint();
  track = new Track();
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
  startI = best;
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
// 1인칭: 내 차는 따로 된 장면(운전석)에 넣고 가까운 범위(2cm~30m)로 따로 그림 — 게임과 같은 방식 (먼 해안선 깊이 정밀도)
const cockpitScene = new THREE.Scene();
const cockpitSun = new THREE.DirectionalLight(0xffffff, 1);
const cockpitFill = new THREE.AmbientLight(0xffffff, 0); // 실내로 튀어 들어오는 빛 (햇빛의 약 75%, 실내가 새까맣게 뭉개지지 않게 — 게임 화면용으로 밝힘)
cockpitScene.add(cockpitSun, cockpitSun.target, cockpitFill);
const post = new Post(renderer, scene, camera, sky, { samples: Q.samples, fxaa: Q.fxaa, overlay: { scene: cockpitScene, near: 0.02, far: 30 } });

// ---------- 차 ----------
loadMsg('차 만드는 중…');
await nextPaint();
const kit = new CarKit(renderer, { level: ARGS.get('lod') || Q.name });
let livery = { base: '#' + (ARGS.get('color') || 'a8121c'), number: ARGS.get('num') || '7', style: ARGS.get('style') || 'twotone' };
const car = kit.create({ livery });
car.position.copy(carPos);
car.rotation.y = carYaw;
scene.add(car);
const parkPos = carPos.clone();

// ---------- 1인칭 (v0.021) ----------
// 내 차 한 대를 운전석 장면에 따로 두고, 게임과 같은 차 물리로 코스를 스스로 달림 (핸들·기어·회전수가 진짜처럼 움직임)
let fpOn = false, fpCar = null, fp = null, fpKit = null, fpMats = null, fpPhys = null, fpPlan = null, fpSteer = 0, spinW = 0;
const look = { yaw: 0, pitch: -0.1, idle: 0 }, head = new THREE.Vector3();
const lap = { ms: 0, best: 0, lastS: 0, full: false };
// v0.022 운전석 후보 (핸들·룸미러): 바꾸면 1인칭 차만 다시 만듦 (달리던 물리는 그대로)
let cabin = { wheel: ARGS.get('wheel') || 'now', mirror: ARGS.get('mirror') || 'now' };
// 뒤따라오는 차 (파랑 23번): 내 차 13m 뒤를 지키며 좌우로 천천히 오감 — 거울·후방 화면 확인용 (미리보기 전용)
let fol = null, folPhys = null, folSpin = 0, folT = 0;
// 코스 속도 계획: 굽은 정도 → 그 자리에서 낼 수 있는 속도, 뒤에서부터 제동 거리만큼 낮춤
function planSpeeds() {
  const N = track.count, k = new Float64Array(N), v = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const j = (i + 4) % N;
    k[i] = Math.abs(track.tx[i] * track.ty[j] - track.ty[i] * track.tx[j]) / (4 * track.seg);
  }
  for (let i = 0; i < N; i++) {
    let m = 0;
    for (let o = -6; o <= 6; o++) m = Math.max(m, k[(i + o + N) % N]);
    v[i] = Math.min(70, Math.sqrt(12 / Math.max(m, 1e-5)));
  }
  for (let pass = 0; pass < 2; pass++) for (let i = N - 1; i >= 0; i--) { const nx = v[(i + 1) % N]; v[i] = Math.min(v[i], Math.sqrt(nx * nx + 2 * 8.5 * track.seg)); }
  return v;
}
// 1인칭 차 그물: 기본(지금) 핸들·거울이고 PC면 바깥 차와 같이 씀, 후보면 재질만 같이 쓰고 그물을 새로
function makeFpKit() {
  const level = Q.name === 'high' ? 'high' : 'fp';
  if (level === 'high' && cabin.wheel === 'now' && cabin.mirror === 'now') return kit;
  const k = new CarKit(renderer, { level, style: cabin, materials: level === 'high' ? kit.materials : fpMats });
  if (level !== 'high') fpMats = k.materials;
  return k;
}
function buildFpCar() {
  fpKit = makeFpKit();
  fpCar = fpKit.create({ livery, fp: true });
  fpCar.setLivery(livery);
  cockpitScene.add(fpCar);
  fp = new FirstPerson(fpCar, { displayMaterial: (tex, level) => post.displayMaterial(tex, level), tier: Q.name, post });
}
function paintCabinUi() {
  for (const b of document.querySelectorAll('[data-wheel]')) b.classList.toggle('on', b.dataset.wheel === cabin.wheel);
  for (const b of document.querySelectorAll('[data-mirror]')) b.classList.toggle('on', b.dataset.mirror === cabin.mirror);
}
function setCabin(next) {
  cabin = { ...cabin, ...next };
  paintCabinUi();
  if (!fpCar) return;
  const old = { car: fpCar, fp, kit: fpKit };
  buildFpCar();
  fpCar.position.copy(old.car.position);
  fpCar.quaternion.copy(old.car.quaternion);
  fpCar.visible = old.car.visible;
  fp.setEnabled(fpOn);
  cockpitScene.remove(old.car);
  old.fp.dispose();
  old.car.dispose();
  if (old.kit !== kit) old.kit.disposeGeos();
}
for (const b of document.querySelectorAll('[data-wheel]')) b.onclick = () => setCabin({ wheel: b.dataset.wheel });
for (const b of document.querySelectorAll('[data-mirror]')) b.onclick = () => setCabin({ mirror: b.dataset.mirror });
paintCabinUi();
// 코스 따라 달리기 (순수 추종 + 속도 계획): vK 속도 배율, off 옆으로 비킬 거리(m, + = 왼쪽)
function drive(c, dt, vK = 1, off = 0) {
  const N = track.count;
  let steer = 0;
  for (let acc = dt; acc > 1e-6;) {
    const st = Math.min(1 / 120, acc);
    acc -= st;
    const q = track.closest(c.x, c.y, c.hint, c.z), sp = Math.abs(c.u);
    const j = (q.i + Math.round((7 + 0.5 * sp) / track.seg)) % N;
    const tx = track.x[j] - track.ty[j] * off, ty = track.y[j] + track.tx[j] * off;
    let a = Math.atan2(ty - c.y, tx - c.x) - c.heading;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    steer = Math.max(-1, Math.min(1, -a * 2.4));
    const vT = fpPlan[(q.i + Math.round(4 / track.seg)) % N] * vK;
    c.step(st, { steer, gas: sp < vT - 0.5 ? 1 : sp < vT + 1 ? 0.35 : 0, brake: sp > vT + 1.5 ? Math.min(1, (sp - vT) / 5) : 0 }, track);
  }
  return steer;
}
function enterFP() {
  if (!fpCar) {
    buildFpCar();
    if (track) {
      fpPhys = new Car();
      fpPhys.reset(track.x[startI], track.y[startI], Math.atan2(track.ty[startI], track.tx[startI]), track.z[startI]);
      fpPhys.u = 24; fpPhys.gear = 3;
      fpPlan = planSpeeds();
      lap.lastS = track.s[startI];
      // 뒤차: 20m 뒤에서 출발
      const i0 = (startI - Math.round(20 / track.seg) + track.count) % track.count;
      folPhys = new Car();
      folPhys.reset(track.x[i0], track.y[i0], Math.atan2(track.ty[i0], track.tx[i0]), track.z[i0]);
      folPhys.u = 24; folPhys.gear = 3;
      fol = kit.create({ livery: { base: '#1f4fa6', number: '23', style: 'twotone' } });
      fol.setLivery({ base: '#1f4fa6', number: '23', style: 'twotone' });
      scene.add(fol);
    }
    // 운전석 그림자: 차 둘레만 촘촘하게 (지붕·기둥 그늘이 실내에 짐). 폰도 이것만은 켬
    renderer.shadowMap.enabled = true;
    cockpitSun.castShadow = true;
    const sh = cockpitSun.shadow, R = 2.6, size = Q.name === 'high' ? 2048 : 1024;
    sh.mapSize.set(size, size);
    Object.assign(sh.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.5, far: 30 });
    sh.camera.updateProjectionMatrix();
    sh.bias = -0.0003;
    sh.normalBias = 0.015;
  }
  fpOn = true;
  fp.setEnabled(true);
  fpCar.visible = true;
  if (fol) fol.visible = true;
  car.visible = false;
  document.body.classList.add('fp');
  post.meter.meterQuad.material.uniforms.uMinY.value = 0.3; // 화면 아래(운전석)는 밝기 재기에서 뺌 (게임과 같음)
  look.yaw = 0; look.pitch = -0.1; look.idle = 2;
}
function exitFP() {
  if (!fpOn) return;
  fpOn = false;
  fp.setEnabled(false);
  fpCar.visible = false;
  if (fol) fol.visible = false;
  car.visible = true;
  document.body.classList.remove('fp');
  post.meter.meterQuad.material.uniforms.uMinY.value = 0;
  carPos.copy(parkPos);
}
// 한 프레임: 물리로 달리고(작은 걸음 여러 번), 핸들·팔·화면·바퀴
function fpStep(dt) {
  let kmh = 0, rpm = CAR.idleRpm, gear = 'N', steerDeg = 0;
  if (fpPhys) {
    const c = fpPhys;
    fpSteer = drive(c, dt);
    // 랩 시간: 출발선(s = 0)을 지나면 새 바퀴 (처음 바퀴는 중간에서 시작해서 기록 안 함)
    lap.ms += dt * 1000;
    if (c.trackS < lap.lastS - track.length / 2) { if (lap.full) lap.best = lap.best ? Math.min(lap.best, lap.ms) : lap.ms; lap.full = true; lap.ms = 0; }
    lap.lastS = c.trackS;
    fpCar.position.set(c.x, c.z + 0.03, -c.y);
    fpCar.rotation.set(c.pitch, c.heading - Math.PI / 2, 0);
    carPos.copy(fpCar.position);
    kmh = c.kmh; rpm = c.rpm; gear = c.gearLabel; steerDeg = fpSteer * 90; // 폰을 90° 돌리면 끝까지 (게임과 같음)
    spinW += (c.u / CAR.wheelRadius) * dt;
    fpCar.setWheels(spinW, c.delta);
    // 몸이 쏠리는 느낌: 옆·앞뒤 가속도에 따라 머리가 살짝 (게임과 같은 값)
    const k = 1 - Math.exp(-dt * 6);
    head.x += (-Math.max(-14, Math.min(14, c.accLat)) * 0.0035 - head.x) * k;
    head.z += (Math.max(-14, Math.min(14, c.accLong)) * 0.0025 - head.z) * k;
    // 뒤차: 코스 거리로 13m 뒤를 지키고 (빠르면 늦추고 멀면 당김), 옆으로 ±1.8m를 천천히 오감
    if (folPhys) {
      folT += dt;
      const L = track.length, gap = (((c.trackS - folPhys.trackS) % L) + L) % L;
      const vK = Math.max(0.8, Math.min(1.15, 1 + (gap - 13) / 30));
      drive(folPhys, dt, vK, 1.8 * Math.sin(folT * 0.35));
      fol.position.set(folPhys.x, folPhys.z + 0.03, -folPhys.y);
      fol.rotation.set(folPhys.pitch, folPhys.heading - Math.PI / 2, 0);
      folSpin += (folPhys.u / CAR.wheelRadius) * dt;
      fol.setWheels(folSpin, folPhys.delta);
    }
  } else {
    fpCar.position.copy(parkPos);
    fpCar.rotation.set(0, carYaw, 0);
  }
  fp.update(dt, { steerDeg, kmh, rpm, gear, lapMs: lap.ms, bestMs: lap.best, others: fol ? [fol] : [] });
}
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion();
function placeCameraFP(dt) {
  // 손을 떼고 조금 지나면 고개가 앞으로 돌아옴
  look.idle += dt;
  // 시야: 가로 90° (게임과 같음), 세로는 42~68°. 세로가 좁은 폰은 조금 더 내려다봄 (핸들 화면이 화면 아래에 걸리지 않게)
  const v = look.fov || Math.min(68, Math.max(42, 2 * Math.atan(1 / camera.aspect) * (180 / Math.PI))); // look.fov: 확인용 확대
  const s0 = Math.min(1, Math.max(0, (58 - v) / 14)), pitch0 = -0.1 - 0.075 * s0 * s0 * (3 - 2 * s0);
  if (!drag && look.idle > 1.2) { const k = Math.min(1, dt * 1.6); look.yaw += -look.yaw * k; look.pitch += (pitch0 - look.pitch) * k; }
  fpCar.updateMatrixWorld();
  camera.position.copy(fp.eye).add(head).applyMatrix4(fpCar.matrixWorld);
  camera.quaternion.copy(fpCar.quaternion).multiply(_q.setFromEuler(_e.set(look.pitch, look.yaw, 0)));
  if (camera.fov !== v || camera.near !== 0.6) { camera.fov = v; camera.near = 0.6; camera.updateProjectionMatrix(); }
}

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
  if (name === 'fp') {
    enterFP();
    for (const b of document.querySelectorAll('[data-view]')) b.classList.toggle('on', b.dataset.view === name);
    post.snap();
    return;
  }
  exitFP();
  if (camera.near !== 0.05) { camera.near = 0.05; camera.updateProjectionMatrix(); }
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
  if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch, ly: look.yaw, lp: look.pitch, at: performance.now(), moved: false };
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
    if (d0 > 10 && !fpOn) view.dist = Math.max(2.2, Math.min(30, view.dist * (d0 / d1)));
    return;
  }
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 6) drag.moved = true;
  if (fpOn) { // 1인칭: 끌면 고개를 돌림 (옆 거울·뒤도 볼 수 있게)
    look.yaw = Math.max(-1.9, Math.min(1.9, drag.ly - dx * 0.005));
    look.pitch = Math.max(-0.9, Math.min(0.5, drag.lp - dy * 0.004));
    look.idle = 0;
    return;
  }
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
$('gl').addEventListener('wheel', (e) => { if (fpOn) return; view.dist = Math.max(2.2, Math.min(30, view.dist * Math.exp(e.deltaY * 0.001))); e.preventDefault(); }, { passive: false });

// ---------- 시간 (늦은 오후 ~ 노을) ----------
let t = +(ARGS.get('t') || 0.32);
const NAMES = [[0.2, '늦은 오후'], [0.4, '금빛'], [0.51, '노을']];
$('t').value = String(Math.round(t * 1000));
$('t').oninput = () => { t = +$('t').value / 1000; };

let time = 0, last = performance.now(), first = true, perfAt = 0, spin = false, paused = false;
const frameMs = [];
function frame(now) {
  const realMs = Math.max(1, now - last);
  last = now;
  const dt = Math.min(0.1, realMs / 1000);
  time += dt;
  if (!first) { dyn.frame(realMs); frameMs.push(realMs); if (frameMs.length > 120) frameMs.shift(); }
  if (spin && !fpOn) view.yaw += dt * 0.25;
  if (LIT) { // 단순 바닥: 해가 카메라 쪽에서 비추게 차를 돌려 둠 (모양 보기용)
    const L0 = lightAt(t), aSun = Math.atan2(L0.dir[2], L0.dir[0]);
    const aLoc = Math.atan2(-Math.cos(view.pitch) * Math.sin(view.yaw), Math.cos(view.pitch) * Math.cos(view.yaw));
    car.rotation.y = aLoc - aSun - LIT;
  }
  $('tlabel').textContent = (NAMES.find(([k]) => t < k) || NAMES[NAMES.length - 1])[1];
  partsK += ((partsOn ? 1 : 0) - partsK) * Math.min(1, dt * 4);
  car.explode(partsK < 0.002 ? 0 : partsK, partsOn || partsK > 0.02);
  if (fpOn) { fpStep(paused ? 0 : dt); placeCameraFP(dt); } else placeCamera();
  camera.updateMatrixWorld();
  const light = lightAt(t);
  // 등: 해가 지면 (게임과 같은 기준) 또는 '불' 버튼
  { const x = Math.min(1, Math.max(0, (1 - light.el) / 1.5)), a = lampsOn ? 1 : x * x * (3 - 2 * x); car.setLamps(a); if (fpCar) fpCar.setLamps(a); if (fol) fol.setLamps(a); }
  shared.uTime.value = time;
  sky.update(light, camera.position, time);
  scene.environment = sky.envMap;
  const [dx, dy, dz] = light.dir;
  sun.position.set(carPos.x + dx * 30, carPos.y + dy * 30, carPos.z + dz * 30);
  sun.target.position.copy(carPos);
  sun.target.updateMatrixWorld();
  sun.color.setRGB(...light.ground);
  sun.intensity = light.sun;
  if (fpOn) {
    cockpitScene.environment = sky.envMap;
    cockpitSun.position.set(carPos.x + dx * 12, carPos.y + dy * 12, carPos.z + dz * 12);
    cockpitSun.target.position.copy(carPos);
    cockpitSun.target.updateMatrixWorld();
    cockpitSun.color.copy(sun.color);
    cockpitSun.intensity = sun.intensity;
    cockpitFill.color.copy(sun.color);
    cockpitFill.intensity = 0.75 * sun.intensity;
  }
  if (ocean) ocean.update(time, camera, sky, light);
  if (fpOn) fp.renderMirror(renderer, scene, { cockpit: cockpitScene, camera }); // 거울: 바깥 장면을 뒤로 한 장 (후보 A·B는 내 차까지)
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
const applyLivery = () => { car.setLivery(livery); if (fpCar) fpCar.setLivery(livery); paintUi(); };
for (const b of document.querySelectorAll('[data-c]')) b.onclick = () => { livery = { ...livery, base: '#' + b.dataset.c, number: b.dataset.n }; applyLivery(); };
for (const b of document.querySelectorAll('[data-style]')) b.onclick = () => { livery = { ...livery, style: b.dataset.style }; applyLivery(); };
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
  setLivery: (lv) => { livery = { ...livery, ...lv }; applyLivery(); },
  get fp() { return fp; }, get fpCar() { return fpCar; }, get fpPhys() { return fpPhys; }, look, cockpitScene,
  setCabin, get cabin() { return cabin; }, get fol() { return fol; }, get folPhys() { return folPhys; }, setFolT: (v) => { folT = v; },
  parts: (on) => { partsOn = on; partsK = on ? 1 : 0; },
  lamps: (on) => { lampsOn = on; },
  setT: (v) => { t = v; $('t').value = String(Math.round(v * 1000)); post.snap(); },
  hideUi: (h) => $('ui').classList.toggle('hide', h),
  get view() { return view; },
  frames: () => frameMs.length,
  pause: (on) => { paused = on; }, // 확인용: 1인칭 달리기를 멈춤 (후보끼리 같은 자리에서 비교)
};
