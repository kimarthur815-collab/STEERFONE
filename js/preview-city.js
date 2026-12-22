// 도시 맵 미리보기 (preview/city.html): 오토바이가 한 바퀴를 저절로 달림 (일곱 구역). 끌면 둘러보기
import * as THREE from 'three';
import { FullScreenQuad } from '../vendor/addons/postprocessing/Pass.js';
import { FXAAPass } from '../vendor/addons/postprocessing/FXAAPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { Track } from './track.js';
import { cityDef } from './city.js';
import { CityView, LOOK } from './env/cityview.js';
import { AIR } from './env/cityglass.js';
import { ZONES, zoneAt, airTo } from './env/cityzone.js';
import { loadBikeKit, BikeCar } from './bike/bike.js';
import { loadRiderKit } from './horse/rider.js';

const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search), STILL = q.has('still'), PHONE = Math.min(screen.width, screen.height) < 500;
const RIDE = { v: 36, lane: 1.0 }, NAME = { main: '큰길', market: '시장 골목', climb: '오르막 고가', deck: '유리 빌딩 고가', dusk: '노을 내리막', tunnel: '터널', exit: '네온 나무 거리' }; // 초속 m · 왼쪽으로 비킨 m · 구역 이름
const VIEWS = { back: { b: 3.7, d: -0.5, h: 1.02, la: 11, ld: -3.4, lh: 2.7, fov: 72 }, glass: { b: 3.1, d: 3.6, h: 1.5, la: 3.4, ld: -3.4, lh: 1.55, fov: 70 }, high: { b: 11, d: 3.4, h: 6.2, la: 16, ld: -2.0, lh: 1.2, fov: 66 } };

const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
const camera = new THREE.PerspectiveCamera(70, 1, 0.12, 3000), track = new Track(cityDef()), city = new CityView(track, renderer, PHONE ? { lod: [70, 230], life: { rain: 1400, fire: 70 } } : {}), U = city.U, scene = city.scene;

// ---------- 화면 마무리: 번짐 → 가장자리 속도 흐림 → 톤 ----------
const main = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: PHONE ? 2 : 4 }), mir = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 2 }), bloom = new UnrealBloomPass(new THREE.Vector2(8, 8), 0.13, 0.42, 1.3);
U.uMir.value = mir.texture; const ldr = new THREE.WebGLRenderTarget(8, 8), fxaa = new FXAAPass(); fxaa.renderToScreen = true;
const fin = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: main.texture }, uBlur: { value: 0 }, uAsp: { value: 1 }, uFade: { value: 1 }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uT: { value: 0 } },
  vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `uniform sampler2D t; uniform float uBlur, uAsp, uFade, uT; uniform vec2 uC; varying vec2 v;
vec3 aces(vec3 x) { x = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * x, 0., 1.); }
void main() { vec2 d = v - uC, w = d * vec2(uAsp, 1.); float e = smoothstep(.34, 1.0, length(w)) * uBlur, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec3 c = vec3(0.);
  if (e > .002) { for (int i = 0; i < 10; i++) c += min(texture2D(t, v - d * e * (float(i) + j) * .1).rgb, 24.); c *= .1; } else c = min(texture2D(t, v).rgb, 24.);
  c = aces(c * 1.6); c = pow(c, vec3(1. / 2.2)); c = mix(vec3(dot(c, vec3(.3, .55, .15))), c, 1.16); c = mix(c, c * c * (3. - 2. * c), .38); c *= 1. - .30 * pow(length((v - .5) * vec2(1.15, 1.)) * 1.25, 2.6); c += (fract(sin(dot(gl_FragCoord.xy + fract(uT) * 61., vec2(12.9898, 78.233))) * 43758.5) - .5) * .012; gl_FragColor = vec4(c * uFade, 1.); }` }));

// ---------- 오토바이 (유리에 비친 쪽은 뒤집은 한 대를 따로 그림) ----------
let bikes = null; const LV = { base: '#c4060c' }, mirS = new THREE.Scene(), lamps = [];
const flipG = new THREE.Group(); flipG.matrixAutoUpdate = false; mirS.add(flipG);
for (const [S, G] of [[scene, null], [mirS, flipG]]) { const set = [0, 1].map(() => new THREE.PointLight(0xf4eeff, 130, 26, 2)), side = new THREE.PointLight(0x5a4bff, 30, 14, 2); for (const l of [...set, side]) { (G || S).add(l); if (G) l.intensity *= 6; } lamps.push({ set, side }); }
function tail(b) { // 뒷불: 빛나는 육각 고리
  const s = new THREE.Shape(), h = new THREE.Path(), P = [[-0.115, 0.03], [-0.07, 0.062], [0.07, 0.062], [0.115, 0.03], [0.05, -0.012], [-0.05, -0.012]]; P.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); P.forEach(([x, y], i) => h[i ? 'lineTo' : 'moveTo'](x * 0.8, 0.024 + (y - 0.024) * 0.62)); s.holes.push(h);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: new THREE.Color(16, 0.35, 0.5), side: THREE.DoubleSide })); m.position.set(0, 0.835, 1.045); m.rotation.x = -0.25; b.tilt.add(m);
}
const state = { s: 20, d: RIDE.lane, spin: 0, view: 'back', yaw: 0, pitch: 0, on: true, fade: 1, t: 0 };
const sample = (s, d) => { const N = track.count, k = (((s / track.seg) % N) + N) % N, a = Math.floor(k), b = (a + 1) % N, f = k - a, L = (A) => A[a] + (A[b] - A[a]) * f, tx = L(track.tx), ty = L(track.ty); return { x: L(track.x) - ty * d, y: L(track.y) + tx * d, z: L(track.z), tx, ty, g: L(track.gz), h: Math.atan2(ty, tx) }; };
const curv = (s) => { const a = sample(s - 6, 0).h, b = sample(s + 6, 0).h; return Math.atan2(Math.sin(b - a), Math.cos(b - a)) / 12; };

function pose(dt) {
  const p = sample(state.s, state.d), k = curv(state.s), v = state.on ? RIDE.v : 0.01; state.spin += (v * dt) / 0.33;
  if (bikes) for (const b of bikes) { b.position.set(p.x, p.z + 0.006, -p.y); b.rotation.set(Math.atan(p.g), p.h - Math.PI / 2, 0); b.setWheels(state.spin, k * 1.3); b.drive({ u: RIDE.v, v: 0, accLat: k * RIDE.v * RIDE.v }, dt); }
  { const G = LOOK.ghost, k = G.k, z = -p.y; flipG.matrix.set(-k, 0, 0, city.heroX - G.behind + k * p.x, 0, k, 0, p.z + G.up - k * p.z, 0, 0, k, z + G.fwd * -p.ty - k * z, 0, 0, 0, 1); flipG.matrixWorldNeedsUpdate = true; }
  const near = Math.round((state.s - 14) / 34); lamps.forEach(({ set, side }) => { set.forEach((l, i) => { const s = 14 + (near + (i ? (state.s - 14) / 34 > near ? 1 : -1 : 0)) * 34, w = sample(s, 6 - 1.3); l.position.set(w.x, w.z + 6.6, -w.y); }); const w = sample(state.s - 2.5, -4.5); side.position.set(w.x, w.z + 1.4, -w.y); });
  U.uMirK.value = bikes ? Math.max(0, Math.min(1, (LOOK.hero.y0 + 14 - p.y) / 14, (p.y - LOOK.hero.y1 + 6) / 14)) : 0;
}
// 구역: 밤공기 색·둘레 비침·비 (js/env/cityworld.js와 같은 규칙)
let zones = null, zoneNow = -1;
function district(s) { const L = track.length; s = ((s % L) + L) % L; airTo(AIR, s); const k = zoneAt(s), tun = ZONES[k].id === 'tunnel'; U.uRain.value = tun ? 0 : Math.min(1, Math.max(0, (L * 0.42 - s) / 60)) || 0; if (!zones || k === zoneNow) return; zoneNow = k; U.uEnv.value = zones[k].cube; scene.environment = mirS.environment = zones[k].env; $('zone').textContent = NAME[ZONES[k].id]; }
let roll = 0;
const TALL = { back: { b: 5.0, d: -0.1, h: 1.5, la: 9, ld: 0.2, lh: 2.0, fov: 72 }, glass: { b: 4.6, d: 4.4, h: 1.7, la: 1.2, ld: -1.2, lh: 1.5, fov: 70 }, high: { b: 11, d: 1.4, h: 6.2, la: 12, ld: 0, lh: 1.2, fov: 66 } }; // 세로로 든 폰: 오토바이가 가운데 오게
function look(dt) {
  const V = (camera.aspect < 1 ? TALL : VIEWS)[state.view], a = sample(state.s - V.b, state.d + V.d), b = sample(state.s + V.la, state.d + V.ld), P = new THREE.Vector3(a.x, a.z + V.h, -a.y), T = new THREE.Vector3(b.x, b.z + V.lh, -b.y);
  if (state.yaw || state.pitch) { const c = sample(state.s, state.d), C = new THREE.Vector3(c.x, c.z + 1.0, -c.y), o = P.clone().sub(C).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.yaw), side = new THREE.Vector3(o.z, 0, -o.x).normalize(); o.applyAxisAngle(side, -state.pitch); P.copy(C).add(o); P.y = Math.max(P.y, a.z + 0.4); T.sub(C).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.yaw).add(C); }
  const k = curv(state.s) * RIDE.v * RIDE.v; roll += ((state.view === 'back' ? Math.max(-0.07, Math.min(0.07, k * 0.007)) : 0) - roll) * (dt ? 1 - Math.exp(-dt * 2.5) : 1);
  camera.position.copy(P); camera.up.set(0, 1, 0); camera.lookAt(T); camera.rotateZ(roll); const asp = camera.aspect; camera.fov = asp < 1 ? 82 : V.fov - (asp > 1.9 ? 6 : 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const c = sample(state.s + 60, 0), pr = new THREE.Vector3(c.x, c.z + 1.5, -c.y).project(camera); fin.material.uniforms.uC.value.set(pr.z < 1 ? pr.x * 0.5 + 0.5 : 0.5, pr.z < 1 ? pr.y * 0.5 + 0.5 : 0.5);
}
let pr = Math.min(devicePixelRatio || 1, PHONE ? 1.5 : 1.6), W = 0, H = 0;
function size() { W = innerWidth; H = innerHeight; renderer.setPixelRatio(pr); renderer.setSize(W, H, false); const w = Math.round(W * pr), h = Math.round(H * pr); main.setSize(w, h); ldr.setSize(w, h); fxaa.setSize(w, h); mir.setSize(w >> 1, h >> 1); bloom.setSize(w, h); city.mirror.setSize(w * 0.5, h * 0.5); U.uRes.value.set(w, h); camera.aspect = W / H; fin.material.uniforms.uAsp.value = W / H; }
function draw() {
  renderer.info.reset();
  if (U.uMirK.value) { renderer.setRenderTarget(mir); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(mirS, camera); }
  city.update(0, camera.position); city.reflect(camera, sample(state.s, 0));
  renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
  if (!state.raw) bloom.render(renderer, null, main, 0, false); // (번진 빛을 main 위에 더함)
  const u = fin.material.uniforms; u.uFade.value = state.fade; u.uT.value = state.t; u.uBlur.value = state.on ? (state.view === 'back' ? 0.032 : 0.02) : 0; renderer.setRenderTarget(ldr); fin.render(renderer); fxaa.render(renderer, null, ldr);
}
function step(dt) {
  state.t += dt; U.uTime.value = state.t;
  if (state.on) { state.s = (state.s + RIDE.v * dt) % track.length; state.d = RIDE.lane + 0.7 * Math.sin(state.s * 0.021); state.fade = Math.min(1, state.fade + dt * 2.5); }
  district(state.s); pose(dt); look(dt);
}
let last = 0, slow = 0, n = 0;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; step(dt); draw();
  slow += (dt * 1000 - slow) * 0.05; if (++n > 90 && slow > 25 && pr > 0.75) { pr = Math.max(0.7, pr * 0.85); n = 0; size(); } // 버거우면 해상도만 내림
}

async function start() {
  size(); addEventListener('resize', size);
  const gen = new THREE.PMREMGenerator(renderer), pm = { texture: null }; await city.ready; zones = ZONES.map((z) => { airTo(AIR, z.cap[0]); const cube = city.capture(PHONE ? 128 : 192, z.cap[0], PHONE ? 1 : 2, z.cap[1]); return { cube, env: gen.fromCubemap(cube).texture }; }); U.uEnvK.value = 1; district(state.s); pm.texture = zones[3].env; scene.environmentIntensity = 1.5; mirS.environmentIntensity = 5; // (유리 속 모습은 어두운 유리 위에서도 보이게 더 밝게)
  const [bk, rk] = await Promise.all([loadBikeKit(), loadRiderKit()]);
  bikes = [scene, flipG].map((S) => { const b = new BikeCar(bk); b.setLivery(LV); b.setRider(rk, LV); tail(b); S.add(b); return b; });
  { // 전광판에 나오는 오토바이: 옆모습을 한 번 찍음
    const rt = new THREE.WebGLRenderTarget(640, 640, { type: THREE.HalfFloatType, samples: 4 }), S = new THREE.Scene(), b = new BikeCar(bk), c = new THREE.PerspectiveCamera(26, 1, 0.1, 50), l = new THREE.DirectionalLight(0xff66dd, 6), l2 = new THREE.DirectionalLight(0x66aaff, 5), red = { base: '#e00c30' };
    b.setLivery(red); b.setRider(rk, red); tail(b); b.shade.visible = false; b.noShade = true; S.add(b, l, l2); S.environment = pm.texture; S.environmentIntensity = 2.5; l.position.set(4, 4, 1); l2.position.set(2, 1, 5);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 192; const g = cv.getContext('2d'); g.font = 'italic 900 150px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('STEERFONE', 512, 100, 980);
    const tx = new THREE.CanvasTexture(cv), ti = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.43), new THREE.MeshBasicMaterial({ map: tx, transparent: true, color: new THREE.Color(2.2, 2, 2.4) })); S.add(ti);
    for (let i = 0; i < 40; i++) b.drive({ u: 30, v: 0, accLat: 0 }, 0.05); c.position.set(5.6, 1.25, -1.2); c.lookAt(0, 1.05, 0.02); ti.position.set(0.1, 1.86, 0); ti.quaternion.copy(c.quaternion); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(S, c); renderer.setRenderTarget(null); U.uAd.value = rt.texture;
  }
  $('load').classList.add('done');
  if (STILL) { window.__city = { main, mir, bikes, flipG, state, city, renderer, U, LOOK, cam(p, t, fov = 60, o = {}) { Object.assign(state, { on: false }, o); camera.position.set(...p); camera.up.set(0, 1, 0); camera.lookAt(...t); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); if (o.s !== undefined) district(o.s); draw(); return renderer.info.render; }, still(s, view = 'back', o = {}) { Object.assign(state, { s, view, on: true, fade: 1 }, o); state.d = RIDE.lane + 0.7 * Math.sin(s * 0.021); state.t = s * 0.1; U.uTime.value = state.t; roll = 0; district(s); for (let i = 0; i < 40; i++) pose(0.05); look(0); draw(); return renderer.info.render; } }; return; }
  requestAnimationFrame(loop);
}
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => { state.view = b.dataset.view; state.yaw = state.pitch = 0; document.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('on', x === b)); };
$('next').onclick = () => { const k = (zoneAt(state.s) + 1) % ZONES.length; state.s = ZONES[k].s + 4; state.fade = 0; };
$('go').onclick = () => { state.on = !state.on; $('go').textContent = state.on ? '멈춤' : '달리기'; };
let grab = null; const el = $('gl'); el.addEventListener('pointerdown', (e) => { grab = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); }); el.addEventListener('pointermove', (e) => { if (!grab) return; state.yaw -= (e.clientX - grab[0]) * 0.006; state.pitch = Math.max(-0.5, Math.min(0.9, state.pitch + (e.clientY - grab[1]) * 0.004)); grab = [e.clientX, e.clientY]; }); for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, () => { grab = null; });
start().catch((e) => { console.error(e); $('load').classList.add('err'); $('loadMsg').textContent = '못 불러왔어요: ' + e.message; });
