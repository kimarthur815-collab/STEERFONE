// 네모 세상 맵 미리보기 (preview/block.html, 만들 때만 씀): 주소 ?s=자리&v=보기 — 게임 없이 풍경만 그려 봄
import * as THREE from 'three';
import { Track } from './track.js';
import { blockDef, stageAt } from './block.js';
import { buildTerrain } from './terrain.js';
import { airAt } from './block/air.js';
import { AIR, setAir } from './env/blockmat.js';
import { landSteps, landMesh, landTextures, seaMesh } from './env/blockland.js';
import { roadMesh } from './env/blockroad.js';
import { skyDome, setSky, clouds } from './env/blocksky.js';
import { makeLampUniforms } from './env/lamps.js';
import { Post } from './env/post.js';
import { run } from './steps.js';

const r = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: false }); r.toneMapping = THREE.ACESFilmicToneMapping; r.setPixelRatio(1); r.setSize(innerWidth, innerHeight, false);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 9000), track = new Track(blockDef()), T = buildTerrain(track, blockDef().terrain), lamps = makeLampUniforms(); scene.add(cam);
const D = run(landSteps(track, T)), PV = (window.__pv = { track, T, D, scene, cam, r, THREE, AIR }); let stuff = null;
try { const m = await import('./env/blockstuff.js'); stuff = PV.stuff = run(m.stuffSteps(track, T, D, { K: 1.5, far: 1.5, dens: 1.5 })); scene.add(stuff.group); } catch (e) { console.warn('물건 없이', e.message); }
const U = landTextures(D); scene.add(landMesh(D, U, lamps), seaMesh(U), roadMesh(track, U, lamps), skyDome()); const cl = clouds(); scene.add(cl);
const post = new Post(r, scene, cam, { uniforms: { uSunDir: { value: new THREE.Vector3(0, 1, 0) } }, lut: { texture: null } }, { samples: 4, fxaa: false, flat: true, look: 'BLOCK' }); post.setSize(innerWidth, innerHeight); PV.post = post; const pu = post.grade.uniforms; pu.uRange.value.set(0, 0); post.exposure = 1; post.night = 0; pu.uLift.value = 1; post.bloom.strength = 0.16; post.bloom.radius = 0.4; post.bloom.threshold = 1.02;
const at = (s, d) => { const N = track.count, k = (((s / track.seg) % N) + N) % N, a = Math.floor(k), b = (a + 1) % N, f = k - a, l = (A) => A[a] + (A[b] - A[a]) * f, tx = l(track.tx), ty = l(track.ty); return [l(track.x) - ty * d, l(track.z), -(l(track.y) + tx * d)]; };
const VIEW = { car: [7.5, 0, 2.9, 14, 0, 1.6, 66], low: [6, 1.5, 1.3, 14, 0, 1.6, 74], high: [30, 0, 22, 40, 0, 0, 62], left: [2, 0, 3, 2, 12, 3, 80], right: [2, 0, 3, 2, -12, 3, 80] };
PV.go = (s, view = 'car', time = 3) => {
  const V = Array.isArray(view) ? view : VIEW[view], a = airAt(s, track.length, PV.air || (PV.air = {})), G = stageAt(s, track.length); setAir(a); setSky(a, G, G, 0); AIR.uTime.value = time; const p = at(s - V[0], V[1]), q = at(s + V[3], V[4]); cam.position.set(p[0], p[1] + V[2], p[2]); cam.up.set(0, 1, 0); cam.lookAt(q[0], q[1] + V[5], q[2]); cam.fov = V[6]; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); cl.userData.at(cam.position); if (stuff) stuff.update(1 / 60, cam); post.snap(); r.info.autoReset = false; r.info.reset(); post.render(1 / 60); return { call: r.info.render.calls, tri: r.info.render.triangles };
};
PV.free = (pos, to, s, fov = 60, time = 3) => { const a = airAt(s, track.length, {}), G = stageAt(s, track.length); setAir(a); setSky(a, G, G, 0); AIR.uTime.value = time; cam.position.set(...pos); cam.lookAt(...to); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); cl.userData.at(cam.position); if (stuff) stuff.update(1 / 60, cam); post.render(1 / 60); post.render(1 / 60); };
PV.ready = true;
