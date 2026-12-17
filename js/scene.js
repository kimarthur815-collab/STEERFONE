// 게임 화면: 하늘·노을·바다·모래사장 배경(js/env) + 산길·해안 코스 + 1인칭 운전석(핸들이 폰 따라 돎)
// 아직 회색 상자: 가드레일·나무 자리·차·운전석 (다음 단계들에서 하나씩 바꿈)
// 물리 평면 (X, Y, 높이 Z) → three.js (x = X, y = Z, z = -Y), 차 앞 = 로컬 -z, 오른쪽 = +x
import * as THREE from 'three';
import { GROUND, buildTerrain, baseHeight } from './terrain.js';
import { buildCircuitTerrain } from './circuit.js';
import { buildCircuit, gantrySpan } from './env/circuitview.js';
import { Sky } from './env/sky.js';
import { Ocean } from './env/ocean.js';
import { makeGroundMaterial } from './env/ground.js';
import { Post } from './env/post.js';
import { lightAt, exposureFor, nightFor, fixSun } from './env/daytime.js';
import { pickQuality, DynRes } from './env/quality.js';
import { makeLampUniforms, addLampPools, MAX_LAMPS } from './env/lamps.js';
import { TreeKit } from './env/trees.js';
import { Forest, plant, forestDensityTexture, FOREST } from './env/forest.js';
import { Grass } from './env/grass.js';
import { Props } from './env/props.js';
import { CarKit } from './carmodel/kit.js';
import { LEVELS as CAR_LEVELS } from './carmodel/car.js';
import { FirstPerson } from './carmodel/fp.js';
import { COCKPIT, NAV_SCREEN } from './carmodel/layout.js';
import { RailView } from './env/railview.js';
import { buildGantry } from './env/gantry.js';
import { Wreck, DamageLook, flatScale } from './env/wreck.js';
import { loadClassicKit, ClassicCar } from './classic/game.js';
import { PART } from './carmodel/partlist.js';
import { OFF } from './damage.js';

// 차 색·번호 (사용자 결정 v0.018~: 모두 같은 차, 색만 다르게, 투톤): 0 = 내 차, 1~ = AI 차
export const LIVERIES = [
  { base: '#a8121c', number: '7' }, { base: '#1f4fa6', number: '23' }, { base: '#f0b20c', number: '14' },
  { base: '#ecebe6', number: '1' }, { base: '#16171a', number: '8' }, { base: '#0f5b3e', number: '5' },
].map((l) => ({ ...l, style: 'twotone' }));

const PI = Math.PI;
// 3인칭 (v0.036, 완주·리타이어 뒤): 차 뒤 6.6m · 위 2.3m에서 살짝 내려다봄 (임시값)
// (v0.044 서킷, 사용자 결정 '낮 고정') 해 높이·방향 (도, 북쪽에서 시계 방향), 숲 종류를 고를 때 쓰는 '해안에서 거리' (늘 내륙)
const SUN_FIXED = { el: 52, az: 200 }, CIRCUIT_INLAND = 600;
// (v0.050 사용자 요청 "사이드 브레이크 할 때 카메라 진짜 조금만 빠르게 차 보는 쪽으로"): 3인칭 카메라가 차 방향을 따라가는 빠르기(1/s)와
//   드리프트 때 가는 쪽을 섞는 몫 — 사이드를 당기는 동안(hbIn초에 걸쳐) rate → hbRate, mix → hbMix (차가 도는 만큼 약 4° 덜 늦게 따라감)
const CAM_YAW = { rate: 7, mix: 0.55, hbRate: 9.5, hbMix: 0.45, hbIn: 0.15, fast: [60, 200, 0.3] }; // (v0.054 사용자 요청 "빠르게 달릴 때 카메라가 살짝 더 빨리 좌우로 쫓아가게": 시속 fast[0] → fast[1]km에 빠르기 +fast[2]배까지, 메뉴 감도 world.camK를 곱함)
const CHASE = { back: 5.8, up: 2.8, pitch: -0.27 };
// (v0.055 사용자 요청 "우승 차 둘레 카메라") 점수 발표가 끝나면 우승 차 둘레를 천천히 돎: 반지름·높이(m)·1초에 도는 각(rad)·처음 각(0 = 바로 뒤)·보는 높이(m, 폭죽이 보이게 차보다 조금 위)
// 처음 화면 (v0.071 사용자 결정 '차는 왼쪽에 가만히 멋진 각도로, 배경 노을'): 해 쪽을 보는 낮은 카메라 — 차까지 r m, 높이 h m,
//   차는 보는 쪽에서 shift rad만큼 왼쪽 (화면 왼쪽에 서고 노을은 가운데·오른쪽), pitch = 살짝 올려 봄
//   (사용자 요청 "꼭 도로 아니어도 되니 노을이 가드레일에 안 가리게, 차는 왼쪽에서 대각선으로 카메라 쪽을 보게": 해안은 모래사장 위 — js/main.js lobbyPlace)
//   (사용자 요청 "카메라 좀 더 가까이, 차 앞 라이트 꺼줘": 6.4 → 5.0m, 처음 화면에선 헤드라이트 끔 — World.lampsOff)
//   (사용자 요청 "'조금만' 밝게": 노출 ×1.2 — 약 ¼스톱)
export const SHOW = { r: 5.0, h: 1.1, shift: 0.34, pitch: 0.02, turn: 0.25, bright: 1.2 };
const WIN_ORBIT = { r: 7.6, h: 2.1, speed: 0.22, from: 0.6, look: 1.5 }; // (v0.040: 가까운 남의 차는 카메라가 그 차 안에 들어갈 때만 숨김 — 예전 clear 3.2m 반경은 없앰)
// 3인칭 속도감 (v0.046 사용자 결정: 카메라가 따라오게 · 시야 넓히기 · 속도선): 시속 kmh[0]→kmh[1]에 s = 0→1
//   빠를수록 낮게(up)·조금 멀리(back) (차는 화면 같은 자리에 오게 내려다보는 각을 맞춤), 시야 가로 +fov°까지(세로 최대 vMax°), 가장자리 흐림 blur배·안쪽 맑은 반경 blurIn
//   스프링: 가속하면 뒤로 밀리고(앞뒤 가속도 1m/s²마다 long m, 최대 longMax) 브레이크면 다가감, 코너에선 바깥으로(옆 가속도 1m/s²마다 lat m) — 진동수 w(1/s)·감쇠 z
// 부스트 느낌 (v0.048, 세기 '중간'): 켜면 시야 가로 +fov°(세로 한도도 +vMax°), 가장자리 흐림 +blur
const BOOST_FEEL = { fov: 7, vMax: 4, blur: 0.55 };
// 사고 연출 (v0.049, 세기 '중간'): 초속 flash[0]m 넘게 부딪히면 번쩍 (1m/s마다 flash[1], 최대 flash[2]) · 초속 ca[0]m부터 색 갈라짐 (ca[1]m에 최대)
//   줄어드는 빠르기 (1/s) · 사고 카메라 (슬로모션 동안: 차 옆 앞에서 반지름 r m · 높이 h m · 이만큼 돌며 봄)
// (v0.074 해안 맵 점프대 첫 점프) 틈 가운데에서 해 반대쪽(수평)으로 r m, 높이 h m에 멈춰 선 카메라가 차를 봄 → 날아가는 차 뒤로 노을.
//   해가 도로 방향과 가까우면 옆(도로와 직각)에서 maxAng rad까지만 돌림. 차 가운데보다 look m 위를 봄 (해가 높으면 차와 해 사이 쪽으로 lookMax m까지 더),
//   시야 가로 fov° (속도감 흐림·넓힘 없이) (전부 임시값)
export const JUMP_CAM = { r: 18, h: 5.5, maxAng: 0.6, look: 0.5, lookMax: 2.5, fov: 65 }; // (v0.081 점프대가 커져서 18m 떨어져서, v0.086 사용자 "카메라 좀 더 위로 해서 노을 역광 받게" → 건너편 도로보다 5.5m 위 (솟은 끝 높이쯤))
// (v0.081 점프대를 다리 건너 곧은 길로 옮김) 점프대 고가·틈 둘레엔 나무를 안 심음 — 틈 앞 before m ~ 틈 뒤 after m, 중심선에서 side m 안
//   (고가 밑 나무가 상판을 뚫고 나오거나 옆 카메라가 나무에 가리지 않게)
const JUMP_CLEAR = { before: 50, after: 90, side: 22 };
const CRASH_FEEL = { flash: [9, 0.04, 0.5], ca: [6, 18], flashFade: 9, caFade: 4.5, cam: { r: 7.2, h: 2.0, from: 1.9, turn: 0.75 } }; // (cam 각: 0 = 차 뒤, π = 차 앞)
const CHASE_FEEL = { kmh: [40, 230], back: 0.6, up: -0.65, fov: 18, vMax: 78, blur: 1.8, blurIn: 0.27, long: 0.09, longMax: [-0.7, 1.1], lat: 0.055, latMax: 0.75, w: 5, z: 0.55 };
// (v0.042 한 화면 2인용) 사람마다 따로인 것: 카메라·운전석 차·1인칭(팔·화면)·부서진 모습·내비·카메라 흔들림 상태
const RIG_KEYS = ['car', 'cam', 'camera', 'fpCar', 'cockpit', 'fp', 'myLook', 'dashGlow', '_fpLv', '_chaseT', '_camYaw', '_hbCam', '_camX', '_camY', '_camLift', 'head', '_hj',
  '_look', '_spd', '_spd3', '_cs', '_bst', '_flash', '_ca', '_fovKick', '_hbWas', '_hNow', '_vMax', '_kick', 'navOn', 'pitch0', 'navCanvas', 'navTex', '_navI', '_navR', '_navLast', '_navBg', '_navHalo'];
// 차 안 내비 (v0.037): 캔버스 크기, 보이는 앞쪽 거리 (멈춤 near → 시속 farKmh 이상 far m), 커브로 칠 반지름·합칠 거리, 급커브 반지름, 판 여백·작은 지도 크기, 글꼴
const NAV = { w: 512, h: 288, near: 170, far: 320, farKmh: 220, curveR: 110, merge: 40, hairpinR: 50, pad: 12, mini: 116,
  num: "'Saira Condensed', 'Arial Narrow', sans-serif", ui: "'Pretendard Variable', Pretendard, 'Apple SD Gothic Neo', sans-serif" };
// 내비 판: 게임 글자판처럼 왼쪽 위·오른쪽 아래가 비스듬히 잘린 판
function navPanel(g, x, y, w, h, cut = 12) {
  g.beginPath();
  g.moveTo(x + cut, y); g.lineTo(x + w, y); g.lineTo(x + w - cut, y + h); g.lineTo(x, y + h); g.closePath();
}
// 커브 화살표 (dir +1 왼쪽, −1 오른쪽): 커브는 위로 가다 옆으로 꺾임, 급커브는 U자
function navTurn(g, x, y, s, dir, hairpin, col) {
  g.save(); g.translate(x, y); if (dir > 0) g.scale(-1, 1); // 오른쪽으로 그리고 왼쪽이면 뒤집음
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = col; g.fillStyle = col; g.lineWidth = s * 0.15;
  g.beginPath();
  let hx, hy, ha; // 화살촉 자리·방향
  if (hairpin) { g.moveTo(-s * 0.22, s * 0.42); g.lineTo(-s * 0.22, -s * 0.06); g.arc(0, -s * 0.06, s * 0.22, PI, 0); g.lineTo(s * 0.22, s * 0.1); hx = s * 0.22; hy = s * 0.3; ha = PI / 2; } else { g.moveTo(-s * 0.16, s * 0.42); g.lineTo(-s * 0.16, s * 0.02); g.quadraticCurveTo(-s * 0.16, -s * 0.26, s * 0.14, -s * 0.26); hx = s * 0.36; hy = -s * 0.26; ha = 0; }
  g.stroke();
  g.translate(hx, hy); g.rotate(ha);
  g.beginPath(); g.moveTo(s * 0.04, 0); g.lineTo(-s * 0.2, -s * 0.2); g.lineTo(-s * 0.2, s * 0.2); g.closePath(); g.fill();
  g.restore();
}

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// 중심선을 따라가는 띠: 옆으로 d0~d1 (+ = 왼쪽), 도로 높이에서 y0~y1 위 (벽이면 d0 = d1)
// only(i): 이 표본을 넣을지 (다리 구간만 등)
function ribbon(track, d0, d1, y0, y1, vLen, only = null) {
  const N = track.count;
  const pos = [], uv = [], idx = [];
  let prev = false;
  for (let k = 0; k <= N; k++) {
    const i = k % N;
    const use = !only || only(i) || only((i + 1) % N);
    if (use) {
      const nx = -track.ty[i], ny = track.tx[i];
      const s = k === N ? track.length : track.s[i];
      const base = pos.length / 3;
      for (const [d, y, e] of [[d0, y0, 0], [d1, y1, 1]]) {
        pos.push(track.x[i] + nx * d, track.z[i] + y, -(track.y[i] + ny * d));
        uv.push(e, s / vLen);
      }
      if (prev) idx.push(base - 2, base, base - 1, base - 1, base, base + 1);
    }
    prev = use;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 갓길 비탈 (v0.040): 갓길 끝(가드레일 0.3m 바깥, 도로 높이 +0.02)에서 GROUND.verge m 바깥 땅까지 (조금 땅 속으로), 다리는 빼고
function vergeGeometry(track, terrain) {
  const N = track.count, W = track.wallHalf, a = W + 0.3, b = a + GROUND.verge, M = 4; // 비탈을 가로로 4칸 (땅 높이 따라)
  const pos = [], idx = [];
  for (const side of [1, -1]) {
    let prev = -1;
    for (let k = 0; k <= N; k++) {
      const i = k % N, use = !track.bridge[i] && !track.bridge[(i + 1) % N] && !track.bridge[(i - 1 + N) % N];
      if (!use) { prev = -1; continue; }
      const nx = -track.ty[i], ny = track.tx[i], base = pos.length / 3;
      for (let j = 0; j <= M; j++) {
        const t = j / M, d = side * (a + (b - a) * t), x = track.x[i] + nx * d, y = track.y[i] + ny * d;
        const th = terrain.heightAt(x, y), top = track.z[i] + 0.02;
        const h = th < top ? top + (th - top) * t - (j === M ? 0.06 : 0) : top - 0.05 * t; // (땅이 더 높으면 거의 평평하게 땅 속으로)
        pos.push(x, h, -y);
      }
      if (prev >= 0) for (let j = 0; j < M; j++) {
        const p0 = prev + j, p1 = base + j;
        if (side > 0) idx.push(p0, p1, p0 + 1, p0 + 1, p1, p1 + 1); else idx.push(p0, p0 + 1, p1, p0 + 1, p1 + 1, p1);
      }
      prev = base;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 두 점 사이 막대 (운전석 기둥용)
function bar(a, b, r, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const m = new THREE.Mesh(new THREE.BoxGeometry(r, len, r), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}

// 결정적 난수 (매번 같은 배치)
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// 지형 격자 → 형상 (높이별 회색조 정점 색 포함, 회색 상자용)
export function terrainGeometry(T) {
  const pos = new Float32Array(T.nx * T.ny * 3), col = new Float32Array(T.nx * T.ny * 3);
  const c = new THREE.Color();
  for (let gy = 0; gy < T.ny; gy++) {
    for (let gx = 0; gx < T.nx; gx++) {
      const k = gy * T.nx + gx, h = T.h[k];
      pos[k * 3] = T.x0 + gx * T.cell;
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = -(T.y0 + gy * T.cell);
      // 높이별 회색조: 물가는 모래빛, 땅은 회녹색, 높은 곳은 바위빛 (임시)
      if (h < 1.2) c.setRGB(0.66, 0.64, 0.58);
      else if (h < 30) c.setRGB(0.52, 0.56, 0.5);
      else c.setRGB(0.58, 0.58, 0.56);
      col.set([c.r, c.g, c.b], k * 3);
    }
  }
  const idx = [];
  for (let gy = 0; gy < T.ny - 1; gy++) {
    for (let gx = 0; gx < T.nx - 1; gx++) {
      const a = gy * T.nx + gx, b = a + 1, d = a + T.nx, e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 큰 땅 그물을 덩어리로 나눔 (v0.029): keyOf(가운데 x, z) → 덩어리 번호. 점·법선·색은 같이 쓰고(한 번만 올림) 삼각형 목록만 따로.
// 덩어리마다 상자(지구가 둥근 만큼 내려가는 높이까지 넉넉히)를 둬서 화면·거울 시야에 드는지 직접 판단 (넓고 납작한 땅은 구보다 상자가 정확)
// 삼각형·점은 그대로라 모습도 그대로. center: 코스 가운데 (화면 x, z) — 카메라는 늘 이 둘레 1.5km 안
function splitGeometry(g, keyOf, center) {
  const src = g.index.array, P = g.attributes.position.array, lists = new Map();
  for (let t = 0; t < src.length; t += 3) {
    const a = src[t] * 3, b = src[t + 1] * 3, c = src[t + 2] * 3;
    const key = keyOf((P[a] + P[b] + P[c]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3);
    let l = lists.get(key);
    if (!l) lists.set(key, (l = []));
    l.push(src[t], src[t + 1], src[t + 2]);
  }
  const big = P.length / 3 > 65535;
  return [...lists.values()].map((l) => {
    const t = new THREE.BufferGeometry();
    for (const name of Object.keys(g.attributes)) t.setAttribute(name, g.attributes[name]);
    t.setIndex(new THREE.BufferAttribute(big ? new Uint32Array(l) : new Uint16Array(l), 1));
    const bb = new THREE.Box3(), v = new THREE.Vector3();
    let far = 0;
    for (const i of l) { bb.expandByPoint(v.fromArray(P, i * 3)); far = Math.max(far, Math.hypot(v.x - center[0], v.z - center[1])); }
    bb.min.y -= (far + 1500) ** 2 / 12720000 + 1; // 땅 재질이 멀리 있는 점을 (거리² / 2R)만큼 내림
    t.boundingBox = bb;
    t.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
    return t;
  });
}

// 땅 덩어리 묶음: 그릴 때마다 시야(들)와 상자로 보일 덩어리만 켬 (cull)
class TileGroup extends THREE.Group {
  addTiles(geos, mat) {
    for (const g of geos) {
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      m.frustumCulled = false; // 아래 cull이 상자로 정함
      this.add(m);
    }
    return this;
  }
  cull(frustums) {
    for (const m of this.children) {
      const box = m.geometry.boundingBox;
      let on = false;
      for (const f of frustums) if (f.intersectsBox(box)) { on = true; break; }
      m.visible = on;
    }
  }
}

// 먼 땅: 자세한 지형 밖을 둘러싸는 큰 격자 (가까이 60m → 500m → 3km 간격). 자세한 지형과 겹치는 곳은 살짝 아래로
function farAxes(T, { fine = 60, mid = 500, coarse = 3000, r1 = 5000, r2 = 35000, r3 = 150000 } = {}) {
  const cx = T.x0 + ((T.nx - 1) * T.cell) / 2, cy = T.y0 + ((T.ny - 1) * T.cell) / 2;
  const axis = (c) => {
    const v = [];
    for (let d = -r3; d < -r2; d += coarse) v.push(c + d);
    for (let d = -r2; d < -r1; d += mid) v.push(c + d);
    for (let d = -r1; d < r1; d += fine) v.push(c + d);
    for (let d = r1; d < r2; d += mid) v.push(c + d);
    for (let d = r2; d <= r3; d += coarse) v.push(c + d);
    return v;
  };
  return [axis(cx), axis(cy)];
}

// 먼 땅 그물에서 (x, y) 높이: 그물과 똑같이 삼각형으로 보간 (나무를 먼 땅에 딱 붙여 심으려고)
export function farHeight(T, opts) {
  const [xs, ys] = farAxes(T, opts);
  const find = (a, v) => { let lo = 0, hi = a.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= v) lo = m; else hi = m - 1; } return lo; };
  return (x, y) => {
    const i = find(xs, x), j = find(ys, y);
    const u = (x - xs[i]) / (xs[i + 1] - xs[i]), v = (y - ys[j]) / (ys[j + 1] - ys[j]);
    const bh = T.base || baseHeight, A = bh(xs[i], ys[j]), B = bh(xs[i + 1], ys[j]), Dd = bh(xs[i], ys[j + 1]);
    if (u + v <= 1) return A + (B - A) * u + (Dd - A) * v;
    const E = bh(xs[i + 1], ys[j + 1]);
    return E + (Dd - E) * (1 - u) + (B - E) * (1 - v);
  };
}

export function farTerrainGeometry(T, opts = {}) {
  const [xs, ys] = farAxes(T, opts);
  const fine = opts.fine ?? 60;
  const X1 = T.x0 + (T.nx - 1) * T.cell, Y1 = T.y0 + (T.ny - 1) * T.cell;
  const inside = (x, y, m) => x > T.x0 + m && x < X1 - m && y > T.y0 + m && y < Y1 - m;
  const nx = xs.length, ny = ys.length;
  const pos = new Float32Array(nx * ny * 3);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = xs[i], y = ys[j], k = (j * nx + i) * 3;
      pos[k] = x;
      pos[k + 1] = (T.base || baseHeight)(x, y) - (inside(x, y, 0) ? 1.5 : 0);
      pos[k + 2] = -y;
    }
  }
  const idx = [];
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      // 자세한 지형 안쪽(한 칸 여유)에 완전히 들어가는 칸은 뺌
      if (inside(xs[i], ys[j], fine) && inside(xs[i + 1], ys[j + 1], fine)) continue;
      const a = j * nx + i, b = a + 1, d = a + nx, e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 도로·갓길·가드레일·다리·출발선 묶음. mat(옵션) → 재질 (게임은 Lambert, 미리보기는 Standard)
export function buildRoad(tr, terrain, mat) {
  const group = new THREE.Group();
  const R = tr.roadHalf, W = tr.wallHalf;
  // 도로: 9m 폭 × 24m 길이 한 장 (가장자리 흰 실선, 가운데 노란 실선) — 회색 상자용
  const ppm = 256 / (2 * R);
  const road = canvasTex(256, Math.round(24 * ppm), (g, w, h) => {
    g.fillStyle = '#4a4d52'; g.fillRect(0, 0, w, h);
    const r = rng(7);
    for (let i = 0; i < 2500; i++) { // 살짝 얼룩 (속도감용)
      const v = 60 + r() * 30 | 0;
      g.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      g.fillRect(r() * w, r() * h, 2, 2);
    }
    g.fillStyle = '#e8e8e4';
    const lw = 0.18 * ppm, inset = 0.3 * ppm;
    g.fillRect(inset, 0, lw, h);
    g.fillRect(w - inset - lw, 0, lw, h);
    g.fillStyle = '#d9b84a';
    g.fillRect(w / 2 - lw * 0.6, 0, lw * 1.2, h);
  });
  // (v0.074 점프대) 끊긴 자리엔 도로가 없음: 앞뒤 점이 다 도로인 칸만 (ribbon은 점이나 다음 점이 맞으면 그 점을 쓰니 틈 가장자리에서 딱 끝나게)
  const N0 = tr.count, solid = (i) => !tr.inGap || !tr.inGap(tr.s[i]);
  const paved = tr.gap ? (i) => solid(i) && solid((i - 1 + N0) % N0) : null;
  group.add(new THREE.Mesh(ribbon(tr, -R, R, 0.03, 0.03, 24, paved), mat({ map: road })));

  // 갓길 (도로 끝 ~ 가드레일)
  const mShoulder = mat({ color: 0x77786f });
  group.add(new THREE.Mesh(ribbon(tr, R, W + 0.3, 0.02, 0.02, 10, paved), mShoulder));
  group.add(new THREE.Mesh(ribbon(tr, -W - 0.3, -R, 0.02, 0.02, 10, paved), mShoulder));

  // 갓길 끝 → 땅 비탈 (v0.040 맵 밖 운전): 도로 판이 땅보다 33cm 높아 맵 밖에서 보면 떠 있고 턱이 졌음 → 2.5m 비탈로 이음
  // (모양은 물리 js/terrain.js makeGround와 같음, 재질은 땅 재질이 있으면 그것 — 땅과 이어져 보이게)
  if (terrain && terrain.heightAt) group.userData.verge = vergeGeometry(tr, terrain);

  // 가드레일 (v0.027): 철제 W자 판 + 둥근 강관 기둥 — 찌그러지고 뚫림 (tr.rails 상태가 있을 때, env/railview.js)
  const rails = new RailView(tr, mat, tr.rails || null);
  group.add(rails.group);
  group.userData.railView = rails;

  // 다리: 상판 두께 1.4m (옆면 + 밑면) + 기둥
  const isBridge = tr.gap ? (i) => tr.bridge[i] === 1 && paved(i) : (i) => tr.bridge[i] === 1;
  const mDeck = mat({ color: 0x9a9b97, side: THREE.DoubleSide });
  const B = W + 0.4;
  group.add(new THREE.Mesh(ribbon(tr, B, B, -1.4, 0.02, 10, isBridge), mDeck));
  group.add(new THREE.Mesh(ribbon(tr, -B, -B, -1.4, 0.02, 10, isBridge), mDeck));
  group.add(new THREE.Mesh(ribbon(tr, -B, B, -1.4, -1.4, 10, isBridge), mDeck));
  // (v0.074) 끊긴 상판 끝: 두께가 보이는 끝면 (깨진 콘크리트 결은 없이 판판하게) — 틈 앞 마지막 점·틈 뒤 첫 점
  if (tr.gap) {
    const pos = [], idx = [];
    for (let i = 0; i < N0; i++) {
      const prevGap = !solid((i - 1 + N0) % N0), nextGap = !solid((i + 1) % N0);
      if (!solid(i) || (!prevGap && !nextGap)) continue;
      const nx = -tr.ty[i], ny = tr.tx[i], b = pos.length / 3;
      for (const [d, y] of [[-B, -1.4], [B, -1.4], [B, 0.03], [-B, 0.03]]) pos.push(tr.x[i] + nx * d, tr.z[i] + y, -(tr.y[i] + ny * d));
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, mDeck));
  }
  const pillar = new THREE.BoxGeometry(1.6, 1, 1.6);
  const mPillar = mat({ color: 0x8a8b87 });
  let lastPillar = -1e9;
  for (let i = 0; i < tr.count; i++) {
    if (!tr.bridge[i] || tr.s[i] - lastPillar < 14 || (tr.gap && !solid(i))) continue; // (v0.074 틈엔 기둥 없음)
    // 아래 도로를 막지 않는 곳에만
    let clear = true;
    for (let j = 0; j < tr.count && clear; j++) {
      if (tr.z[j] < tr.z[i] - 4 && Math.hypot(tr.x[j] - tr.x[i], tr.y[j] - tr.y[i]) < W + 2.5) clear = false;
    }
    if (!clear) continue;
    lastPillar = tr.s[i];
    const ground = terrain.heightAt(tr.x[i], tr.y[i]);
    const top = tr.z[i] - 1.4;
    if (top - ground < 1) continue;
    const m = new THREE.Mesh(pillar, mPillar);
    m.scale.y = top - ground + 1;
    m.position.set(tr.x[i], (top + ground - 1) / 2, -tr.y[i]);
    group.add(m);
  }

  // 출발선 (체크 무늬)
  const chk = canvasTex(128, 16, (g) => {
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) {
      g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f0';
      g.fillRect(i * 8, j * 8, 8, 8);
    }
  }, false);
  const sl = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 1.5), mat({ map: chk }));
  sl.rotation.order = 'YXZ';
  sl.rotation.x = -PI / 2;
  sl.rotation.y = Math.atan2(tr.ty[0], tr.tx[0]) - PI / 2;
  sl.position.set(tr.x[0], tr.z[0] + 0.05, -tr.y[0]);
  group.add(sl);
    return group;
}

// 헤드라이트 (전부 임시값): 해가 +1°에서 −0.5°로 내려가는 동안 켜짐.
// 길·땅은 빛 웅덩이(env/lamps.js)로 고르게, 앞차 같은 물체는 내 차의 약한 스포트라이트로
export const LAMPS = {
  on: [1, -0.5], // 해 높이(도): 켜지기 시작 → 다 켜짐
  spot: 4, // 내 차 스포트라이트 세기 (해 세기 22 기준 단위)
  angle: 0.6, // 비추는 폭 (rad, 반각)
  range: 90, // 닿는 거리 (m)
  head: 1.6, // AI 차 앞등 자체 밝기
  tail: 0.5, // AI 차 뒷등 자체 밝기
  dash: 0.05, // 밤에 계기판 불빛이 핸들·대시보드를 은은하게
};

// AI 차 한 대 = 등급별 모양 (v0.029): three.js LOD가 그릴 때마다(앞 화면·거울·후방 카메라 따로) 카메라 거리로 하나만 보이게 함
class CarLOD extends THREE.LOD {
  constructor(models, levels) {
    super();
    this.rotation.order = 'YXZ'; // 방향(yaw) 다음 앞뒤 기울기(pitch)
    this.models = models;
    this.levelNames = levels;
    models.forEach((m) => this.addLevel(m, 0, 0.06));
  }
  setDistances(ds) { this.levels.forEach((l, i) => { l.distance = ds[i]; }); }
  setLivery(lv) { this.models[0].setLivery(lv); } // 칠·유리·헬멧은 같이 씀
  setWheels(spin, steer) { for (const m of this.models) m.setWheels(spin, steer); }
  setLamps(a) { this.models[0].setLamps(a); } // 등 재질도 같이 씀
}

export class World {
  constructor(canvas, track, { phone = false } = {}) {
    this.track = track;
    this.Q = pickQuality();
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.baseDpr = Math.min(window.devicePixelRatio || 1, this.Q.dpr);
    r.setPixelRatio(this.baseDpr);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1; // 노출은 후처리(번짐 전)에서
    this.renderer = r;

    const scene = new THREE.Scene();
    this.scene = scene;
    // 먼 산·바다까지 보이게 멀리, 대신 가까운 운전석은 따로 그림 (깊이 정밀도)
    this.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.8, 160000);
    this.hFov = 90; // 가로 시야각 (임시값)

    // 하늘·해·구름 (조명용 큐브맵 포함)
    const Q = this.Q;
    this.shared = { uTime: { value: 0 } };
    this.sky = new Sky(r, { envSize: Q.envSize, skySteps: Q.skySteps, cloudShadow: Q.cloudShadow, envStep: Q.envStep, pmremSize: Q.pmremSize });
    scene.add(this.sky.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    scene.add(this.sun, this.sun.target);
    // 해 그림자: 카메라 앞쪽 range m 사각형 (폰은 끔). 셰이더가 다시 만들어지지 않게 켠 채로 두고 밤엔 세기만 0
    if (Q.shadow) {
      r.shadowMap.enabled = true;
      r.shadowMap.type = THREE.PCFShadowMap;
      const s = this.sun.shadow, R = Q.shadow.range;
      this.sun.castShadow = true;
      s.mapSize.set(Q.shadow.size, Q.shadow.size);
      Object.assign(s.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 1600 });
      s.camera.updateProjectionMatrix();
      s.bias = -0.0003;
      s.normalBias = 0.06;
      s.radius = 2.5;
    }

    // (v0.044) 서킷: 바다 없는 들판 + 벽 안쪽 평평 (js/circuit.js), 해는 낮에 고정 (사용자 결정 '낮 고정')
    this.circuit = !!track.edge;
    fixSun(this.circuit ? SUN_FIXED : null);
    this.terrain = this.circuit ? buildCircuitTerrain(track, track.edge) : buildTerrain(track);
    this._buildLand();
    this._buildTrack();
    this._buildTrees();
    // 운전석은 따로 된 장면 (같은 해·하늘빛)
    this.cockpitScene = new THREE.Scene();
    this.cockpitSun = new THREE.DirectionalLight(0xffffff, 1);
    this.cockpitScene.add(this.cockpitSun, this.cockpitSun.target);
    this._buildCar();
    this.post = new Post(r, scene, this.camera, this.sky, {
      samples: Q.samples, fxaa: Q.fxaa, overlay: { scene: this.cockpitScene, near: 0.03, far: 30 }, meterMinY: 0.3,
    });
    // 1인칭 (v0.023): 핸들 화면·움직이는 팔·옆 거울·후방 카메라 화면 (차 미리보기와 같은 것)
    this.fp = new FirstPerson(this.fpCar, { displayMaterial: (tex, level) => this.post.displayMaterial(tex, level), tier: Q.name, post: this.post });
    this.fp.setEnabled(true);
    this._buildNav();
    this.rigs = [{}]; this.rigIdx = 0; this.split = false; // (v0.042) 카메라·운전석 묶음: 0 = 1P, 1 = 2P (한 화면 2인용)
    this.dyn = new DynRes(Q, () => this.resize());
    this.opponents = [];
    this.head = { x: 0, y: 0, z: 0, roll: 0, pitch: 0 };
    this.viewRoll = 0; // 폰 한 대 모드: 폰을 돌린 만큼 카메라를 같이 돌림 (rad)
    this.time = 0;
    this.tod = 0.47; // 하루 중 때 (0 늦은 오후 ~ 0.5 해가 수평선 ~ 1 푸른 저녁)
    this.lampAmt = 0;
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    // 부서짐 (v0.034): 조각·연기·불꽃 (조각 그물은 지금 등급의 차에서 잘라 옴)
    this.wreck = new Wreck({ main: this.scene, cockpit: this.cockpitScene, kit: this.kit, track: this.track });
    setTimeout(() => this.wreck.warm(this.fpCar.paint), 1500); // 첫 화면이 뜬 뒤
    setTimeout(() => this._loadClassic(), 1000); // (v0.080) 클래식 차·로봇 모양 — 첫 화면이 뜬 뒤 미리 (레이스 시작 때 멈칫하지 않게)
    this.resize();
  }

  // 새 판: 길에 떨어진 조각·연기 치움 (차 모습은 각 차 손상이 처음으로 돌아갈 때 같이)
  clearWreck() { this.wreck.clear(); }

  // (v0.071 처음 화면은 노을) 서킷은 '낮 고정'이라 처음 화면 동안만 해를 풀어 노을로, 나가면 다시 낮
  lobbySun(on) {
    this.lampsOff = on; // (처음 화면은 헤드라이트도 끔)
    if (!this.circuit || this._lobbySun === on) return;
    this._lobbySun = on;
    fixSun(on ? null : SUN_FIXED);
    this.post.snap();
  }

  // 하루 중 때 (0~1). jump: 크게 바뀌었으면 노출을 바로 맞춤
  setTime(t, jump = false) {
    if (this.debugTod != null) t = this.debugTod; // 자동 테스트·스크린샷용
    this.tod = Math.max(0, Math.min(1, t));
    if (jump) this.post.snap();
  }

  // AI 차 (v0.023: 새 차, 색·번호만 다르게 — LIVERIES 1번부터). 한 번 만들어 두고 n대만 보임
  // v0.029: 차마다 등급별 모양을 두고 그릴 때마다 카메라 거리로 하나만 그림 (CarLOD) — 그물 한 칸이 1.5픽셀 밑일 때만 단순하게
  // (v0.080) kinds: 차마다 'sport' | 'classic' — 클래식 모양을 아직 못 불러왔으면 스포츠카로 그렸다가, 불러오면 바꿈 (_classicReady)
  setOpponents(n, liveries = null, kinds = null) {
    this._oppPool = this._oppPool || [];
    this._clsPool = this._clsPool || [];
    this._opp = { n, liveries, kinds };
    while (this._oppPool.length < n) {
      const k = this._oppPool.length;
      this._oppPool.push(this._carOutside(LIVERIES[1 + (k % (LIVERIES.length - 1))]));
    }
    this._meOutside(); // 내 차 바깥 모습 (v0.036: 완주·리타이어 뒤 3인칭, 관전할 때) — 레이스 시작할 때 미리
    const kit = this.classicKit;
    this.opponents = [];
    for (let k = 0; k < n; k++) {
      const cls = !!kit && !!kinds && kinds[k] === 'classic';
      if (cls && !this._clsPool[k]) this._clsPool[k] = this._classicOutside(kit, LIVERIES[1 + (k % (LIVERIES.length - 1))]);
      this.opponents.push(cls ? this._clsPool[k] : this._oppPool[k]);
    }
    for (const g of [...this._oppPool, ...this._clsPool]) if (g) g.visible = this.opponents.includes(g);
    // 색·번호 (v0.033 온라인: 사람·AI마다 자리 색) — 주면 그걸로, 안 주면 처음 정한 대로
    if (liveries) this.opponents.forEach((g, k) => { if (liveries[k] && g.userData.lv !== liveries[k]) { g.setLivery(liveries[k]); g.userData.lv = liveries[k]; g.userData.look.color = new THREE.Color(liveries[k].base).toArray(); } });
  }

  // 바깥에서 보는 차 한 대 (AI 차·내 차 바깥 모습): 등급별 모양 + 부서진 모습
  _carOutside(lv) {
    const kits = this._lodKits || (this._lodKits = this._makeLodKits());
    const models = [];
    for (const kit of kits) models.push(kit.create({ livery: lv, share: models[0] || null }));
    const g = new CarLOD(models, kits.map((kt) => kt.level));
    g.setLivery(lv); g.userData.lv = lv;
    // v0.034: 부서진 모습 (보닛 등이 떨어지면 몸통 안쪽이 보이니 칠은 양면)
    models[0].paint.side = THREE.DoubleSide;
    g.userData.look = new DamageLook(models);
    g.userData.look.color = new THREE.Color(lv.base).toArray();
    g.setDistances(this._lodDists());
    g.userData.spin = 0;
    g.visible = false;
    this.scene.add(g);
    return g;
  }

  // (v0.080) 클래식 한 대: 스포츠카 바깥 모습과 같은 자리 (CarLOD처럼 씀 + drive()로 변신)
  _classicOutside(kit, lv) {
    const g = new ClassicCar(kit);
    g.setLivery(lv); g.userData.lv = lv;
    g.setLodK(this._lodK || 1000);
    g.userData.spin = 0;
    g.visible = false;
    this.scene.add(g);
    return g;
  }
  _loadClassic() {
    return this._clsP || (this._clsP = loadClassicKit().then((kit) => { this.classicKit = kit; this._classicReady(); return kit; }).catch((e) => console.warn('클래식 모양을 못 불러옴', e)));
  }
  // 클래식 모양을 다 불러옴: 지금 레이스의 클래식 차를 바꿔 그림
  _classicReady() {
    if (this._opp) this.setOpponents(this._opp.n, this._opp.liveries, this._opp.kinds);
    if (this.meOut) this._meOutside();
  }

  // 내 차 바깥 모습 (3인칭·관전할 때만 보임) — (v0.080) 내 차 종류에 따라 스포츠카·클래식
  _meOutside() {
    const cls = this._myKind === 'classic' && !!this.classicKit;
    if (cls && !this._meCls) this._meCls = this._classicOutside(this.classicKit, this._myLv);
    if (!cls && !this._meSport) this._meSport = this._carOutside(this._myLv);
    const m = cls ? this._meCls : this._meSport;
    if (this.meOut && this.meOut !== m) this.meOut.visible = false;
    this.meOut = m;
    if (m.userData.lv !== this._myLv) { m.setLivery(this._myLv); m.userData.lv = this._myLv; m.userData.look.color = new THREE.Color(this._myLv.base).toArray(); }
    return m;
  }
  // (v0.081) 클래식 로봇에게 밟힌 차: 납작하게 (끝에 다시 펴짐)
  _flat(g) {
    const s = flatScale(g.userData.look, this._fs || (this._fs = new THREE.Vector2()));
    g.scale.set(s.y, s.x, s.y);
  }
  setPlayerKind(kind) {
    this._myKind = kind;
    if (this.meOut) this._meOutside();
  }

  // 내 차 색·번호 (v0.033 온라인: 방 자리마다 다른 색). 운전석 색은 update에서 (관전하면 그 차 색)
  setPlayerLivery(lv) {
    if (!lv || lv === this._myLv) return;
    this._myLv = lv;
    if (this.meOut) this._meOutside();
  }

  // 부서진 모습이 어느 차 손상을 따르는지 (바뀌면 처음부터 다시 맞춤)
  _bind(look, dmg) {
    if (look.dmg === dmg) return;
    look.dmg = dmg;
    look.reset();
  }

  // 이 등급 아래 단계 모양들 (재질은 같이 씀): 높음 → 중간·낮음·먼, 중간 → 낮음·먼, 낮음 → 먼
  _makeLodKits() {
    const order = ['high', 'mid', 'low', 'far'], from = order.indexOf(this.kit.level);
    const kits = [this.kit];
    for (const lv of order.slice(from + 1)) kits.push(new CarKit(this.renderer, { level: lv, materials: this.kit.materials }));
    return kits;
  }

  // 등급마다 바뀌는 거리 (m): 그물 한 칸(LEVELS h)이 화면에서 1.5픽셀 밑이 되는 거리, '먼' 모양은 차 길이가 40픽셀 밑일 때
  // (화면 세로 픽셀·기본 시야로 계산 — 빨라서 시야가 넓어지면 더 작게 보이니 늘 이 거리보다 덜 자세해 보일 일은 없음)
  _lodDists() {
    const k = this._lodK || 1000;
    return (this._lodKits || [this.kit]).map((kt, i) => (i === 0 ? 0 : kt.level === 'far' ? (k * 4.5) / 40 : (k * CAR_LEVELS[kt.level].h) / 1.5));
  }

  // ---------- 한 화면 2인용 (v0.042): 카메라·운전석 묶음(rig)을 바꿔 끼우며 화면 반쪽씩 그림 ----------
  _saveRig() { const r = this.rigs[this.rigIdx]; for (const k of RIG_KEYS) r[k] = this[k]; }
  useRig(i) {
    if (i !== this.rigIdx) {
      this._saveRig();
      const r = this.rigs[i];
      for (const k of RIG_KEYS) this[k] = r[k];
      this.rigIdx = i;
      this.post.setCamera(this.camera);
    }
    for (let j = 0; j < this.rigs.length; j++) if (j !== i && this.rigs[j].fpCar) this.rigs[j].fpCar.visible = false; // 다른 사람 운전석은 안 보이게
  }
  // 2P 카메라·운전석 (처음 2인용을 시작할 때 한 번)
  _addRig() {
    if (this.rigs.length > 1) return;
    const car = new THREE.Group(); car.rotation.order = 'YXZ'; this.scene.add(car);
    const cam = new THREE.Group(); cam.rotation.order = 'YXZ'; cam.position.copy(this.eye); car.add(cam);
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.8, 160000); cam.add(camera);
    const me = this._fpKit.create({ livery: LIVERIES[1], fp: true });
    me.setLivery(LIVERIES[1]); me.visible = false;
    this.cockpitScene.add(me);
    const look = new DamageLook([me]);
    look.color = new THREE.Color(LIVERIES[1].base).toArray();
    const fp = new FirstPerson(me, { displayMaterial: (tex, level) => this.post.displayMaterial(tex, level), tier: this.Q.name, post: this.post });
    fp.setEnabled(true); fp.slow = 4; fp.frame = 2; // (거울은 4배 드물게, 1P와 다른 프레임에)
    const nav = this._navScreen(me);
    this.rigs.push({ car, cam, camera, fpCar: me, cockpit: me, fp, myLook: look, dashGlow: { intensity: 0 }, // (계기판 불빛은 1P만 — 빛 수가 바뀌면 셰이더를 다시 만듦)
      _fpLv: LIVERIES[1], _chaseT: 0, _camYaw: undefined, _hbCam: 0, _camX: 0, _camY: 0, _camLift: 0, head: { x: 0, y: 0, z: 0, roll: 0, pitch: 0 }, _hj: null,
      _look: 0, _spd: 0, _fovKick: 0, _hbWas: false, _hNow: 0, _kick: 0, navOn: true, pitch0: this.pitch0,
      navCanvas: nav.canvas, navTex: nav.tex, _navI: -1, _navR: NAV.near, _navLast: 0, _navBg: null, _navHalo: null });
  }
  // 2인용 켜고 끔: 화면 좌우 반반 (1P 왼쪽 · 2P 오른쪽), 거울은 안 그림
  setSplit(on) {
    if (on) this._addRig();
    this.useRig(0);
    this.split = !!on;
    this.fp.slow = on ? 4 : 1; // (2인용: 거울·후방 카메라는 4배 드물게)
    this._buf = null; // (그림판 크기 다시)
    this.resize();
  }
  // 2P 운전석 차 색
  setRigLivery(i, lv) {
    const r = this.rigs[i];
    if (!r || !r.fpCar || r._fpLv === lv) return;
    r.fpCar.setLivery(lv); r._fpLv = lv; r.myLook.color = new THREE.Color(lv.base).toArray();
  }
  // 그릴 자리: i = 0 왼쪽 반 (1P) · 1 오른쪽 반 (2P) · −1 화면 전체 (다 그린 뒤 되돌림)
  splitView(i) {
    const r = this.renderer, sz = r.getSize(this._sz || (this._sz = new THREE.Vector2())), W = sz.x, H = sz.y, hw = Math.floor(W / 2);
    if (i < 0) { r.setScissorTest(false); r.setViewport(0, 0, W, H); return; }
    const x = i === 0 ? 0 : W - hw;
    r.setViewport(x, 0, hw, H); r.setScissor(x, 0, hw, H); r.setScissorTest(true);
  }

  _spot() {
    const sp = new THREE.SpotLight(0xfff3e2, 0, LAMPS.range, LAMPS.angle, 0.65, 2);
    return sp;
  }

  // 차 안 내비게이션 화면 (대시보드 뒤 끝에 세운 화면, 운전자 쪽으로 돌려 둠): 늘 같은 밝기
  // v0.037 사용자 요청 "네비게이션은 너무 작고 밋밋하고": 화면 1.6배 (layout NAV_SCREEN) + 새로 그림 (drawNav)
  // 내비 화면 하나 (운전석 차마다): 그림판 + 대시보드 화면
  _navScreen(cockpit) {
    const c = document.createElement('canvas');
    c.width = NAV.w; c.height = NAV.h;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    // 대시보드 화면 자리 (layout NAV_SCREEN = cabin.js dash의 테·유리와 같은 곳, 운전석 쪽으로 돌림)
    const N = NAV_SCREEN;
    const n = new THREE.Vector3(...N.n).normalize(), u = new THREE.Vector3(0, 1, 0).cross(n).normalize(), v = n.clone().cross(u);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(N.size[0], N.size[1]), this.post.displayMaterial(tex, 0.8));
    screen.matrixAutoUpdate = false;
    screen.matrix.makeBasis(u, v, n).setPosition(new THREE.Vector3(...N.c).addScaledVector(n, 0.0012));
    screen.frustumCulled = false;
    cockpit.add(screen);
    return { canvas: c, tex };
  }

  _buildNav() {
    const ns = this._navScreen(this.cockpit);
    this.navCanvas = ns.canvas;
    this.navTex = ns.tex;
    const tr = this.track, NP = tr.count;
    // 다리 (다른 길 위로 지나가는 곳): 이어진 구간 [처음, 끝]
    this.navBridges = [];
    for (let i = 0; i < NP; i++) {
      if (!tr.bridge[i] || tr.bridge[(i - 1 + NP) % NP]) continue;
      let e = i;
      while (tr.bridge[(e + 1) % NP] && e - i < NP) e++;
      this.navBridges.push([i, e]);
    }
    // 커브: 16m 사이에 꺾인 정도로 반지름 → NAV.curveR 아래가 이어지는 곳 (같은 쪽으로 NAV.merge m 안에 또 있으면 하나로)
    const ang = (i) => Math.atan2(tr.ty[(i + NP) % NP], tr.tx[(i + NP) % NP]);
    const w = Math.max(1, Math.round(8 / tr.seg)), cs = [];
    for (let i = 0; i < NP; i++) {
      let d = ang(i + w) - ang(i - w);
      d -= Math.round(d / (2 * PI)) * 2 * PI;
      const k = d / (2 * w * tr.seg), dir = Math.sign(k), R = 1 / Math.abs(k);
      if (R > NAV.curveR) continue;
      const last = cs[cs.length - 1];
      if (last && last.dir === dir && (i - last.b) * tr.seg < NAV.merge) { last.b = i; last.minR = Math.min(last.minR, R); } else cs.push({ a: i, b: i, dir, minR: R });
    }
    if (cs.length > 1) { // 0번 점을 넘어 이어진 커브
      const f = cs[0], l = cs[cs.length - 1];
      if (f.dir === l.dir && (f.a + NP - l.b) * tr.seg < NAV.merge) { l.b = f.b + NP; l.minR = Math.min(l.minR, f.minR); cs.shift(); }
    }
    this.navCorners = cs;
    // 오른쪽 위 코스 전체 (북쪽이 위): 한 번만 만들어 둠
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < NP; i++) { x0 = Math.min(x0, tr.x[i]); x1 = Math.max(x1, tr.x[i]); y0 = Math.min(y0, tr.y[i]); y1 = Math.max(y1, tr.y[i]); }
    const S = NAV.mini, sc = (S - 22) / Math.max(x1 - x0, y1 - y0), bx = NAV.w - S - NAV.pad, by = NAV.pad;
    this.navMini = { mx: (x) => bx + S / 2 + (x - (x0 + x1) / 2) * sc, my: (y) => by + S / 2 - (y - (y0 + y1) / 2) * sc, x: bx, y: by };
    const mp = new Path2D();
    for (let i = 0; i < NP; i += 6) i ? mp.lineTo(this.navMini.mx(tr.x[i]), this.navMini.my(tr.y[i])) : mp.moveTo(this.navMini.mx(tr.x[i]), this.navMini.my(tr.y[i]));
    mp.closePath();
    this.navMini.path = mp;
    this._navI = -1; this._navR = NAV.near; this._navLast = 0; this.navOn = true;
  }

  // 다음 커브 (지금 커브 안이면 그다음): { dist m, dir +1 왼쪽·−1 오른쪽, minR }
  _nextCorner(i) {
    const NP = this.track.count, seg = this.track.seg;
    let best = null, bd = Infinity;
    for (const c of this.navCorners) {
      if ((i - c.a + NP) % NP <= c.b - c.a) continue; // 지금 이 커브 안
      const d = ((c.a - i + NP) % NP) * seg;
      if (d < bd) { bd = d; best = c; }
    }
    return best && { dist: bd, dir: best.dir, minR: best.minR };
  }

  // 내비 다시 그리기 (v0.037): 진행 방향이 위, 내 차는 아래쪽 가운데, 빠를수록 멀리. others = [{x, y, color}]
  //   검은 탄소 바탕 + 50m 격자 · 길 (다리는 위로 지나가게) · 앞으로 갈 길은 빨간 빛줄 · 결승선 체크무늬 · 다른 차 점 · 내 차 화살표
  //   왼쪽 위: 다음 커브 (방향 화살표·남은 거리, 급커브 빨강·커브 노랑), 오른쪽 위: 코스 전체 작은 지도
  drawNav(car, others = []) {
    const c = this.navCanvas, g = c.getContext('2d'), W = c.width, H = c.height, tr = this.track, NP = tr.count;
    const now = performance.now(), dt = Math.min(0.25, (now - (this._navLast || now)) / 1000);
    this._navLast = now;
    const i0 = (this._navI = tr.closest(car.x, car.y, this._navI, car.z).i);
    const want = NAV.near + (NAV.far - NAV.near) * Math.min(1, (car.kmh || 0) / NAV.farKmh);
    this._navR += (want - this._navR) * (1 - Math.exp(-dt * 1.2));
    const R = this._navR, cx = W / 2, cy = H * 0.77, scale = (cy - 10) / R;
    const ch = Math.cos(car.heading), sh = Math.sin(car.heading);
    const X = (x, y) => cx - (-(x - car.x) * sh + (y - car.y) * ch) * scale; // 차 기준 왼쪽 → 화면 왼쪽
    const Y = (x, y) => cy - ((x - car.x) * ch + (y - car.y) * sh) * scale; // 앞 → 화면 위
    // 바탕 + 지도 격자 (지도와 같이 돌아서 움직이는 게 느껴지게)
    if (!this._navBg) {
      this._navBg = g.createLinearGradient(0, 0, 0, H);
      this._navBg.addColorStop(0, '#0f1115'); this._navBg.addColorStop(1, '#191c22');
    }
    g.fillStyle = this._navBg;
    g.fillRect(0, 0, W, H);
    const GS = 50, span = R * 1.7;
    g.beginPath();
    for (let k = Math.floor((car.x - span) / GS); k <= Math.ceil((car.x + span) / GS); k++) {
      const x = k * GS;
      g.moveTo(X(x, car.y - span), Y(x, car.y - span)); g.lineTo(X(x, car.y + span), Y(x, car.y + span));
    }
    for (let k = Math.floor((car.y - span) / GS); k <= Math.ceil((car.y + span) / GS); k++) {
      const y = k * GS;
      g.moveTo(X(car.x - span, y), Y(car.x - span, y)); g.lineTo(X(car.x + span, y), Y(car.x + span, y));
    }
    g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 1.5; g.stroke();
    // 길: a..b번 점 (b는 한 바퀴 넘어도 됨), 2m마다
    g.lineCap = g.lineJoin = 'round';
    const path = (a, b) => {
      g.beginPath();
      for (let j = a; ; j = Math.min(b, j + 2)) {
        const k = j % NP, x = X(tr.x[k], tr.y[k]), y = Y(tr.x[k], tr.y[k]);
        if (j === a) g.moveTo(x, y); else g.lineTo(x, y);
        if (j >= b) break;
      }
    };
    const road = () => { g.strokeStyle = '#2b2f37'; g.lineWidth = 24; g.stroke(); g.strokeStyle = '#4a505b'; g.lineWidth = 15; g.stroke(); };
    const route = (glow) => {
      if (glow) { g.strokeStyle = 'rgba(255,40,52,0.26)'; g.lineWidth = 26; g.stroke(); }
      g.strokeStyle = '#ff3341'; g.lineWidth = 8; g.stroke();
      g.strokeStyle = 'rgba(255,226,228,0.9)'; g.lineWidth = 2; g.stroke();
    };
    path(0, NP); road();
    const r0 = i0, r1 = i0 + Math.round((R * 1.8) / tr.seg);
    path(r0, r1); route(true);
    g.lineCap = 'butt'; // 다리: 끝을 곧게 잘라 틈을 두고 위에 다시 (지나갈 길이면 빨간 줄도)
    for (const [a, b] of this.navBridges) {
      path(a, b);
      g.strokeStyle = '#121418'; g.lineWidth = 32; g.stroke();
      road();
      for (const o of [0, NP]) {
        const s0 = Math.max(a + o, r0), s1 = Math.min(b + o, r1);
        if (s1 > s0) { path(s0, s1); route(true); }
      }
    }
    g.lineCap = 'round';
    // 결승선: 길을 가로지르는 체크무늬
    {
      const x = X(tr.x[0], tr.y[0]), y = Y(tr.x[0], tr.y[0]);
      const ax = X(tr.x[0] + tr.tx[0], tr.y[0] + tr.ty[0]) - x, ay = Y(tr.x[0] + tr.tx[0], tr.y[0] + tr.ty[0]) - y;
      g.save(); g.translate(x, y); g.rotate(Math.atan2(ay, ax));
      for (let r = 0; r < 6; r++) for (let q = 0; q < 2; q++) { g.fillStyle = (r + q) % 2 ? '#15171b' : '#f4f5f7'; g.fillRect(-3.5 + q * 3.5, -10.5 + r * 3.5, 3.5, 3.5); }
      g.restore();
    }
    // 다른 차: 차 색 점 + 흰 테
    for (const o of others) {
      const x = X(o.x, o.y), y = Y(o.x, o.y);
      if (x < -12 || x > W + 12 || y < -12 || y > H + 12) continue;
      g.beginPath(); g.arc(x, y, 8, 0, PI * 2);
      g.fillStyle = o.color; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#f4f6f9'; g.stroke();
    }
    // 내 차: 빨간 빛 + 흰 화살표 (검은 테)
    if (!this._navHalo) {
      this._navHalo = g.createRadialGradient(0, 0, 0, 0, 0, 30);
      this._navHalo.addColorStop(0, 'rgba(255,51,65,0.5)'); this._navHalo.addColorStop(1, 'rgba(255,51,65,0)');
    }
    g.save(); g.translate(cx, cy);
    g.fillStyle = this._navHalo; g.fillRect(-30, -30, 60, 60);
    g.beginPath(); g.moveTo(0, -16); g.lineTo(11.5, 11); g.lineTo(0, 4.5); g.lineTo(-11.5, 11); g.closePath();
    g.lineWidth = 4.5; g.strokeStyle = '#0f1115'; g.stroke();
    g.fillStyle = '#ffffff'; g.fill();
    g.restore();
    // 왼쪽 위: 다음 커브
    const nc = this._nextCorner(i0);
    if (nc) {
      const hp = nc.minR < NAV.hairpinR, col = hp ? '#ff4a3d' : '#ffcf1a';
      const px = NAV.pad, py = NAV.pad, pw = 196, ph = 84;
      navPanel(g, px, py, pw, ph, 14); g.fillStyle = 'rgba(10,11,14,0.88)'; g.fill();
      g.fillStyle = col; g.fillRect(px + 12, py, 5, ph); // 왼쪽 색 띠 (기울어진 판 안쪽)
      navTurn(g, px + 52, py + ph / 2 + 2, 56, nc.dir, hp, col);
      const far = nc.dist >= 995, num = far ? (nc.dist / 1000).toFixed(1) : String(Math.max(10, Math.round(nc.dist / 10) * 10));
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.font = `800 50px ${NAV.num}`; g.fillStyle = '#ffffff';
      g.fillText(num, px + 94, py + 48);
      const nw = g.measureText(num).width;
      g.font = `700 24px ${NAV.num}`; g.fillStyle = '#a3a8b0';
      g.fillText(far ? 'km' : 'm', px + 97 + nw, py + 48);
      g.font = `800 19px ${NAV.ui}`; g.fillStyle = col;
      g.fillText(hp ? '급커브' : '커브', px + 94, py + 73);
    }
    // 오른쪽 위: 코스 전체 (북쪽이 위)
    const M = this.navMini;
    navPanel(g, M.x, M.y, NAV.mini, NAV.mini); g.fillStyle = 'rgba(10,11,14,0.86)'; g.fill();
    g.lineWidth = 4; g.strokeStyle = '#5c636f'; g.stroke(M.path);
    for (const o of others) { g.beginPath(); g.arc(M.mx(o.x), M.my(o.y), 3.5, 0, PI * 2); g.fillStyle = o.color; g.fill(); }
    g.beginPath(); g.arc(M.mx(car.x), M.my(car.y), 6, 0, PI * 2);
    g.fillStyle = '#ff3341'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#ffffff'; g.stroke();
    this.navTex.needsUpdate = true;
  }

  // 땅(모래사장·덤불·바위 재질) + 먼 땅·산 + 바다
  _buildLand() {
    const Q = this.Q;
    this.lampU = makeLampUniforms();
    // 먼 숲 색 지도 (코스 가운데 기준)
    const tr = this.track;
    let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
    for (let i = 0; i < tr.count; i++) { bx0 = Math.min(bx0, tr.x[i]); bx1 = Math.max(bx1, tr.x[i]); by0 = Math.min(by0, tr.y[i]); by1 = Math.max(by1, tr.y[i]); }
    this.bbox = [bx0, bx1, by0, by1];
    FOREST.texSize = Q.trees.forestTex;
    const fcx = (bx0 + bx1) / 2, fcy = (by0 + by1) / 2;
    this.coastDist = this.circuit ? () => CIRCUIT_INLAND : undefined; // (서킷: 늘 내륙 — 해송·사이프러스)
    const forestTex = forestDensityTexture(fcx, fcy, this.coastDist);
    this.forestInfo = { tex: forestTex, cx: fcx, cy: fcy, span: FOREST.texSpan, fade: [Q.trees.far * 0.75, Q.trees.far] };
    const circ = this.circuit ? { cx: fcx, cy: fcy, r: Math.max(bx1 - bx0, by1 - by0) * 0.62 } : null;
    this.groundMat = addLampPools(makeGroundMaterial(this.shared, { bump: Q.bump, forest: this.forestInfo, circuit: circ }), this.lampU);
    // 땅 (v0.029: 덩어리로 나눠 화면·거울 밖 덩어리는 안 그림 — 점·법선은 같이 써서 모습은 그대로)
    //   자세한 땅(코스 둘레): 4×4 칸, 먼 땅: 코스 가운데 3km 안은 3×3 칸 + 그 밖은 방향별 8조각(폰은 4조각)
    const T = this.terrain, X1 = T.x0 + (T.nx - 1) * T.cell, Y1 = T.y0 + (T.ny - 1) * T.cell;
    const center = [(T.x0 + X1) / 2, -(T.y0 + Y1) / 2];
    const grid = (x0, z0, x1, z1, k) => (x, z) => Math.min(k - 1, Math.max(0, Math.floor(((x - x0) / (x1 - x0)) * k))) + k * Math.min(k - 1, Math.max(0, Math.floor(((z - z0) / (z1 - z0)) * k)));
    this.ground = new TileGroup().addTiles(splitGeometry(terrainGeometry(T), grid(T.x0, -Y1, X1, -T.y0, 4), center), this.groundMat);
    this.scene.add(this.ground);
    const [fine, mid, coarse] = Q.far;
    const R0 = 3000, nS = Q.name === 'low' ? 4 : 8, inner = grid(center[0] - R0, center[1] - R0, center[0] + R0, center[1] + R0, 3);
    const farKey = (x, z) => {
      const dx = x - center[0], dz = z - center[1];
      if (Math.abs(dx) < R0 && Math.abs(dz) < R0) return inner(x, z);
      return 100 + (Math.floor(((Math.atan2(dz, dx) + PI) / (2 * PI)) * nS) % nS);
    };
    this.farGround = new TileGroup().addTiles(splitGeometry(farTerrainGeometry(T, { fine, mid, coarse }), farKey, center), this.groundMat);
    this.scene.add(this.farGround);
    if (this.circuit) { this.ocean = null; return; } // (서킷: 바다 없음)
    this.ocean = new Ocean(this.renderer, {
      detailSize: Q.oceanDet, detailWaves: Q.oceanWaves, every: Q.oceanEvery, lace: Q.lace, fragWaves: Q.fragWaves, nearDeriv: Q.nearDeriv,
    });
    this.scene.add(this.ocean.mesh);
  }

  _buildTrack() {
    if (this.circuit) { // (v0.044) 서킷: 아스팔트·연석·탈출로·자갈·벽·철망·관중석·피트·육교 (js/env/circuitview.js)
      const c = buildCircuit(this.track, this.terrain, (o) => addLampPools(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o }), this.lampU), { fence: this.Q.name !== 'low' });
      this.scene.add(c);
      this.circuitView = c;
      this.railView = null;
      this.gantry = buildGantry(this.track, this.terrain, (o) => addLampPools(new THREE.MeshStandardMaterial(o), this.lampU), gantrySpan(this.track));
      this.scene.add(this.gantry);
      return;
    }
    const road = buildRoad(this.track, this.terrain, (o) => addLampPools(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o }), this.lampU));
    road.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.scene.add(road);
    if (road.userData.verge) { const m = new THREE.Mesh(road.userData.verge, this.groundMat); m.receiveShadow = true; m.name = 'verge'; this.scene.add(m); } // (v0.040) 갓길 → 땅 비탈
    this.railView = road.userData.railView;
    this._buildRoadside();
    // 출발 신호 문 (v0.035): 출발선 위 F1식 철골 문 + 빨간 불
    this.gantry = buildGantry(this.track, this.terrain, (o) => addLampPools(new THREE.MeshStandardMaterial(o), this.lampU));
    this.scene.add(this.gantry);
  }

  // 출발 신호: 켜진 빨간 불 줄 수 (0 = 다 꺼짐)
  setStartLights(n) { this.gantry.userData.setLights(n); }
  // (v0.055) 축하: 'line' = 결승선 꽃가루·폭죽 ({ win }), 'ring' = 우승 차({ v: 보기 }) 둘레 폭죽 한 발
  celebrate(kind, o) {
    this.wreck.finishLine = { g: this.gantry, span: this.gantry.userData.span };
    if (kind === 'ring') this.camera.getWorldDirection(o.dir || (o.dir = new THREE.Vector3())); // 카메라가 보는 쪽에서 터지게
    this.wreck.party(kind, o);
  }

  // 길가 (v0.025, 속도감: 가까이 휙휙 지나가는 것): 가드레일 바로 바깥 시선 유도봉(흰 기둥 + 검은 띠 + 빛 반사판) 20m마다 양쪽,
  // 급한 굽이(반지름 150m 밑) 바깥쪽엔 빨강·흰 화살표 판 12m마다 (돌아가는 쪽을 가리킴). 다리 위는 뺌
  _buildRoadside() {
    const tr = this.track, N = tr.count, W = tr.wallHalf, step = Math.max(1, Math.round(20 / tr.seg));
    const lamp = (m) => addLampPools(m, this.lampU);
    const post = new THREE.BoxGeometry(0.1, 1.45, 0.08); post.translate(0, 0.325, 0); // 땅이 갓길보다 30cm 낮아서 아래로 길게
    const band = new THREE.BoxGeometry(0.104, 0.18, 0.084); band.translate(0, 0.83, 0);
    const refl = new THREE.BoxGeometry(0.06, 0.1, 0.09); refl.translate(0, 0.83, 0);
    const mPost = lamp(new THREE.MeshStandardMaterial({ color: 0xe9e8e2, roughness: 0.55 }));
    const mBand = lamp(new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.6 }));
    const mRefl = new THREE.MeshStandardMaterial({ color: 0x3a1a04, emissive: 0xff7a10, emissiveIntensity: 0.6, roughness: 0.3 });
    const spots = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
    const place = (i, d, yawExtra = 0) => {
      const tx = tr.tx[i], ty = tr.ty[i], nx = -ty, ny = tx; // 왼쪽 (+d)
      pos.set(tr.x[i] + nx * d, tr.z[i], -(tr.y[i] + ny * d));
      q.setFromAxisAngle(up, Math.atan2(ty, tx) - PI / 2 + yawExtra);
      return m4.compose(pos, q, one).clone();
    };
    const spotAt = []; // 가드레일이 뚫리면 그 자리 것도 치움 { side 0 왼쪽·1 오른쪽, s }
    for (let i = 0; i < N; i += step) {
      if (tr.bridge[i]) continue;
      for (const side of [1, -1]) { spots.push(place(i, side * (W + 0.55))); spotAt.push({ side: side > 0 ? 0 : 1, s: tr.s[i] }); } // 가드레일 기둥 바깥 (v0.027)
    }
    const inst = (geo, mat, list) => {
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((x, k) => m.setMatrixAt(k, x));
      m.castShadow = true; m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    const dl = [inst(post, mPost, spots), inst(band, mBand, spots), inst(refl, mRefl, spots)];
    this.roadside = { refl: mRefl, groups: [{ meshes: dl, at: spotAt, mats: spots }] };
    // 굽이 화살표 판: 굽은 정도 = 앞뒤 접선 각 변화 / 거리
    const k = (i) => { const a = (i - 3 + N) % N, b = (i + 3) % N; return (tr.tx[a] * tr.ty[b] - tr.ty[a] * tr.tx[b]) / (6 * tr.seg); };
    const tex = canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#c4141a'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f4f2ec';
      g.beginPath(); g.moveTo(34, 14); g.lineTo(96, 64); g.lineTo(34, 114); g.lineTo(54, 114); g.lineTo(18 + 98, 64); g.lineTo(54, 14); g.closePath(); g.fill();
      g.strokeStyle = '#f4f2ec'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    }, false);
    const board = new THREE.PlaneGeometry(0.7, 0.7); board.translate(0, 1.15, 0);
    const back = new THREE.BoxGeometry(0.72, 0.72, 0.02); back.translate(0, 1.15, -0.012);
    const pole = new THREE.BoxGeometry(0.07, 1.9, 0.07); pole.translate(0, 0.55, -0.04);
    const mBoard = lamp(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.08 }));
    const mDark = lamp(new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.6, metalness: 0.3 }));
    const right = [], left = [], poles = [], atR = [], atL = [], atP = [];
    const st2 = Math.max(1, Math.round(12 / tr.seg));
    for (let i = 0; i < N; i += st2) {
      const c = k(i);
      if (Math.abs(c) < 1 / 150 || tr.bridge[i]) continue;
      // 왼쪽으로 굽으면(c > 0) 바깥 = 오른쪽. 판 앞면(+z)은 진행 방향 뒤쪽 = 다가오는 차를 봄
      const d = c > 0 ? -(W + 1.0) : W + 1.0; // 가드레일 기둥 바깥 (v0.027)
      const mtx = place(i, d), at = { side: d > 0 ? 0 : 1, s: tr.s[i] };
      (c > 0 ? left : right).push(mtx);
      (c > 0 ? atL : atR).push(at);
      poles.push(mtx); atP.push(at);
    }
    if (poles.length) {
      // 화살표는 오른쪽(>)을 그림: 오른쪽으로 굽는 곳은 그대로, 왼쪽으로 굽는 곳은 판을 좌우로 뒤집음
      const flip = new THREE.Matrix4().makeScale(-1, 1, 1);
      const mR = inst(board, mBoard, right);
      const leftM = left.map((x) => x.clone().multiply(flip));
      const mL = inst(board.clone(), mBoard, leftM);
      mL.material = mBoard.clone(); mL.material.side = THREE.DoubleSide;
      const pm = [inst(back, mDark, poles), inst(pole, mDark, poles)];
      this.roadside.groups.push({ meshes: [mR], at: atR, mats: right }, { meshes: [mL], at: atL, mats: leftM }, { meshes: pm, at: atP, mats: poles });
    }
  }

  // 가드레일 상태 바뀜 → 판 모양·날아가는 조각, 뚫린 자리 길가 물건(유도봉·화살표 판)은 치우고 새 판이면 되돌림
  _rails(dt) {
    const R = this.track.rails, V = this.railView;
    if (!R || !V) return;
    while (R.events.length) {
      const e = R.events.shift();
      V.apply(e);
      if (!this.roadside) continue;
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      for (const gr of this.roadside.groups) {
        let dirty = false;
        gr.at.forEach((a, i) => {
          if (e.t === 'reset') { for (const m of gr.meshes) m.setMatrixAt(i, gr.mats[i]); dirty = true; return; }
          if (e.t !== 'break' || a.side !== e.side) return;
          let ds = Math.abs(a.s - (e.k + 0.5) * R.len); ds = Math.min(ds, this.track.length - ds);
          if (ds < R.len * 0.9) { for (const m of gr.meshes) m.setMatrixAt(i, zero); dirty = true; }
        });
        if (dirty) for (const m of gr.meshes) m.instanceMatrix.needsUpdate = true;
      }
    }
    V.update(dt, (x, y) => this.terrain.heightAt(x, y));
  }

  // 나무 자리 상자 (원뿔): 도로에서 떨어진 땅에만 — 나무 단계에서 바꿈
  // (v0.081) 점프대 둘레 나무 빼기 (JUMP_CLEAR) — 점프대가 없으면 null
  _jumpClear() {
    const tr = this.track, J = JUMP_CLEAR;
    if (!tr.gap) return null;
    const pts = [], len = tr.gap[1] - tr.gap[0];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < tr.count; i++) {
      const d = (((tr.s[i] - tr.gap[0]) % tr.length) + tr.length) % tr.length, k = d > tr.length / 2 ? d - tr.length : d;
      if (k < -J.before || k > len + J.after) continue;
      pts.push(i);
      x0 = Math.min(x0, tr.x[i]); x1 = Math.max(x1, tr.x[i]); y0 = Math.min(y0, tr.y[i]); y1 = Math.max(y1, tr.y[i]);
    }
    x0 -= J.side; x1 += J.side; y0 -= J.side; y1 += J.side;
    const r2 = J.side * J.side;
    return (x, y) => {
      if (x < x0 || x > x1 || y < y0 || y > y1) return true;
      for (const i of pts) if ((x - tr.x[i]) ** 2 + (y - tr.y[i]) ** 2 < r2) return false;
      return true;
    };
  }

  _buildTrees() {
    const Q = this.Q, QT = Q.trees, T = this.terrain;
    const kit = (this.treeKit = new TreeKit(this.renderer, { leafTex: QT.leafTex, impCell: QT.impCell, a2c: Q.samples > 0, impBlend: QT.impBlend !== false, leafDensity: QT.leafDensity || 1, midDensity: QT.midDensity }));
    for (const m of [...Object.values(kit.bark), ...Object.values(kit.leaf), ...Object.values(kit.bark1), ...Object.values(kit.leaf1)]) addLampPools(m, this.lampU);
    const [fine, mid, coarse] = Q.far;
    const fh = farHeight(T, { fine, mid, coarse });
    const X1 = T.x0 + (T.nx - 1) * T.cell, Y1 = T.y0 + (T.ny - 1) * T.cell;
    const inside = (x, y) => x >= T.x0 && x <= X1 && y >= T.y0 && y <= Y1;
    const heightAt = (x, y) => (inside(x, y) ? T.heightAt(x, y) : fh(x, y));
    const roadDist = (x, y) => (inside(x, y) ? T.roadDist(x, y) : Infinity);
    const [bx0, bx1, by0, by1] = this.bbox, R = QT.far;
    const data = plant({ x0: bx0 - R, x1: bx1 + R, y0: by0 - R, y1: by1 + R }, heightAt, roadDist, this.track.wallHalf, this.coastDist, this._jumpClear());
    this.forest = new Forest(kit, data, QT);
    addLampPools(this.forest.impMat, this.lampU, 'lamp-imp');
    // 그림자: 가까운 나무 = 진짜 모양, 그림 나무 = 해 쪽을 보는 판 (둘 다 같은 바람·거리 섞임)
    this.forest.nearMeshes.forEach((m, k) => {
      const v = kit.variants[k];
      m.bark.castShadow = m.leaf.castShadow = true;
      m.bark.receiveShadow = m.leaf.receiveShadow = true;
      m.bark.customDepthMaterial = v.barkDepth;
      m.leaf.customDepthMaterial = v.leafDepth;
    });
    // 중간 모양·그림 나무는 그림자 상자(최대 75m)보다 멀어서 그림자를 안 그림
    for (const m of this.forest.midMeshes) { m.bark.receiveShadow = m.leaf.receiveShadow = true; }
    this.scene.add(this.forest.group);
    this._frustum = new THREE.Frustum();
    this._pv = new THREE.Matrix4();
    this._pv2 = new THREE.Matrix4();
    if (this.circuit) { this.grass = null; this.props = null; return; } // (서킷: 깎은 잔디는 땅 색으로, 덤불·바위 없음)
    // 가까운 풀 (가드레일 바깥부터)
    this.grass = new Grass(T, { roadClear: this.track.wallHalf + 0.4, grid: Q.grass.grid, cell: Q.grass.cell, forest: this.forestInfo, shared: this.shared });
    addLampPools(this.grass.material, this.lampU, 'lamp-grass');
    this.grass.mesh.receiveShadow = true;
    this.scene.add(this.grass.mesh);
    // 3D 덤불·바위 (가까운 것만)
    this.props = new Props(kit, T, this.track.wallHalf, { ...Q.props, leafDensity: QT.leafDensity || 1, a2c: Q.samples > 0, shadows: !!Q.shadow });
    for (const m of this.props.materials) addLampPools(m, this.lampU, 'lamp-prop');
    this.scene.add(this.props.group);
    this._frustum = new THREE.Frustum();
    this._pv = new THREE.Matrix4();
    this._pv2 = new THREE.Matrix4();
  }


  _buildCar() {
    // 바깥 세상 쪽: 카메라·내 헤드라이트만 (차 위치를 따라감)
    const car = new THREE.Group();
    car.rotation.order = 'YXZ'; // 방향(yaw) 다음 앞뒤 기울기(pitch)
    this.car = car;
    this.scene.add(car);
    this.eye = new THREE.Vector3(...COCKPIT.eye); // 운전자 눈 (헬멧 안, 차 미리보기 1인칭과 같음)
    this.cam = new THREE.Group();
    this.cam.rotation.order = 'YXZ'; // 고개(좌우) → 내려다봄 → 기울기
    this.cam.position.copy(this.eye);
    car.add(this.cam);
    this.cam.add(this.camera);
    this.headlight = this._spot();
    this.headlight.position.set(0, 0.75, -2.2);
    this.headlight.target.position.set(0, -1.1, -26);
    car.add(this.headlight, this.headlight.target);

    // 운전석 = 새 차 (v0.023, 따로 된 장면에 가까운 범위로 그림): AI 차 그물·재질은 kit, 내 차는 PC면 같이·폰은 1인칭 단계
    const Q = this.Q, r = this.renderer;
    this.kit = new CarKit(r, { level: Q.name });
    this._lodKits = this._makeLodKits(); // AI 차 먼 모양들 (불러올 때 미리 — 레이스 시작할 때 멈칫하지 않게)
    const fk = Q.name === 'high' ? this.kit : new CarKit(r, { level: 'fp' });
    this._fpKit = fk; // (v0.042 2인용: 2P 운전석 차도 같은 것으로)
    const me = fk.create({ livery: LIVERIES[0], fp: true });
    me.setLivery(LIVERIES[0]);
    this.cockpitScene.add(me);
    this.fpCar = me;
    this.cockpit = me;
    this._myLv = LIVERIES[0];
    this._fpLv = LIVERIES[0]; // 운전석 차 색 (관전하면 그 차 색)
    this._chaseT = 0; // 3인칭으로 빠지는 중 (0 운전석 → 1 차 뒤 위)
    this._hbCam = 0; // (v0.050) 사이드 당기는 중 0→1 (3인칭 카메라가 차 방향을 조금 빨리 따라감)
    this.myLook = new DamageLook([me]); // v0.034 내 차 부서진 모습
    this.myLook.color = new THREE.Color(LIVERIES[0].base).toArray();
    // 실내 채움 빛 (햇빛의 75%, 실내가 새까맣게 뭉개지지 않게) + 차 둘레만 촘촘한 해 그림자 (폰도 켬)
    this.cockpitFill = new THREE.AmbientLight(0xffffff, 0);
    this.cockpitScene.add(this.cockpitFill);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.cockpitSun.castShadow = true;
    const sh = this.cockpitSun.shadow, R = 2.6, size = Q.name === 'high' ? 2048 : 1024;
    sh.mapSize.set(size, size);
    Object.assign(sh.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.5, far: 30 });
    sh.camera.updateProjectionMatrix();
    sh.bias = -0.0003;
    sh.normalBias = 0.015;
    // 계기판 불빛 (해가 지면 켜짐)
    this.dashGlow = new THREE.PointLight(0xffd9b0, 0, 2.5, 2);
    this.dashGlow.position.set(-0.25, 0.86, -0.12);
    me.add(this.dashGlow);
  }

  // 화면 크기·방향 + 해상도 자동 조절 단계
  resize() {
    // (v0.038 폰 한 대 모드에서 페이지를 돌려 세우면 body 크기가 화면 크기)
    const w = document.body.clientWidth || window.innerWidth, h = document.body.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(this.baseDpr * (this.dyn ? this.dyn.scale : 1));
    this.renderer.setSize(w, h, false);
    const aspect = (this.split ? Math.floor(w / 2) : w) / h; // (v0.042 2인용: 반쪽 화면)
    const cur = this.rigIdx || 0;
    for (let i = (this.rigs || [0]).length - 1; i >= 0; i--) {
      if (this.rigs) this.useRig(i);
      this.camera.aspect = aspect;
      this._applyFov(this.hFov);
      this._hNow = -1; // (다음 프레임에 속도만큼 다시 넓힘)
      const s0 = Math.min(1, Math.max(0, (58 - this.camera.fov) / 14));
      this.pitch0 = -0.1 - 0.075 * s0 * s0 * (3 - 2 * s0);
    }
    if (this.rigs) this.useRig(cur);
    // 1m 앞 1m가 화면 몇 픽셀인지 (해상도 자동 조절 전 원래 크기 기준): 멀리 단순한 모양으로 바꾸는 거리에 씀 (v0.029)
    this._lodK = (h * this.baseDpr) / (2 * Math.tan((this.camera.fov * PI) / 360));
    this._postCull = (this._lodK * 0.14) / 0.5; // 가드레일 기둥(지름 14cm)이 0.5픽셀 밑이 되는 거리
    for (const g of this._oppPool || []) g.setDistances(this._lodDists());
    for (const g of [...(this._clsPool || []), this._meCls]) if (g) g.setLodK(this._lodK);
    this.post.haze.uniforms.uAspect.value = aspect;
    // (앞을 볼 때 살짝 내려다봄: 세로가 좁은 폰은 조금 더 — 위에서 사람마다 pitch0)
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this.split) s.x = Math.floor(s.x / 2);
    if (this._buf && this._buf.x === s.x && this._buf.y === s.y) return; // 크기가 그대로면 다시 만들지 않음
    this._buf = s;
    this.post.setSize(s.x, s.y);
  }

  // 가로 시야각 h(도) → 세로 시야각 (42~vMax°, 보통 70°)
  _applyFov(h, vMax = 70) {
    const v = 2 * Math.atan(Math.tan((h * PI) / 360) / this.camera.aspect) * (180 / PI);
    this.camera.fov = Math.min(vMax, Math.max(42, v));
    this.camera.updateProjectionMatrix();
  }

  // 3인칭 카메라 자리 (v0.046 사용자 결정 "카메라가 따라오게"): 빠를수록 낮고 조금 멀리 + 앞뒤·옆 가속도에 끌려 늦게 따라오는 스프링
  //   → 가속하면 차가 앞으로 튀어 나가고, 브레이크면 다가오고, 코너에선 카메라가 바깥으로 밀려 차가 안쪽으로 보임
  _chaseFeel(dt, car, dash) {
    const C = CHASE, CF = CHASE_FEEL, s = this._spd3 || 0, on = !!(dash && dash.driving) && (!car.out || !!car.out.upright); // (맵 밖도 바퀴로 달리는 동안은, 구르는 중엔 가라앉힘)
    const cs = this._cs || (this._cs = { z: 0, zv: 0, x: 0, xv: 0 });
    const tz = on ? Math.max(CF.longMax[0], Math.min(CF.longMax[1], (car.accLong || 0) * CF.long)) : 0;
    const tx = on ? Math.max(-CF.latMax, Math.min(CF.latMax, (car.accLat || 0) * CF.lat)) : 0; // 왼쪽으로 돌면(옆 가속도 +) 카메라는 오른쪽(+x) 바깥으로
    for (let t = Math.min(dt, 0.1); t > 1e-6; t -= 1 / 120) {
      const h = Math.min(t, 1 / 120), w = CF.w, z = CF.z;
      cs.zv += (-w * w * (cs.z - tz) - 2 * z * w * cs.zv) * h; cs.z += cs.zv * h;
      cs.xv += (-w * w * (cs.x - tx) - 2 * z * w * cs.xv) * h; cs.x += cs.xv * h;
    }
    const back = C.back + CF.back * s, up = C.up + CF.up * s;
    const aim = Math.atan2(C.up - 0.6, C.back) + C.pitch; // 차 가운데(높이 0.6m)가 화면 가운데에서 이만큼 아래 (처음 자리 그대로)
    return { back: back + cs.z, up, x: cs.x, pitch: aim - Math.atan2(up - 0.6, back) };
  }

  // 속도감 (v0.025, 사용자 요청 "속도감·몰입감"): 시속 80km부터 250km까지 s = 0→1
  //   시야: 가로 90° → 98° (서서히), 떨림: 빠를수록 잘게 + 길 밖(갓길·흙)에선 덜컹 + 벽에 부딪히면 한 번 크게, 화면 가장자리 바깥 세상 흐림
  //   (v0.046) tp = 3인칭으로 빠진 정도 0~1: 3인칭은 더 낮은 속도부터, 시야 더 넓게, 가장자리 흐림 더 길게 (CHASE_FEEL)
  _speedFeel(dt, dash, tp = 0, calm = false) {
    const kmh = dash ? dash.kmh : 0, on = dash && dash.driving && !calm, CF = CHASE_FEEL;
    if (calm) { this._spd = 0; this._spd3 = 0; this._bst = 0; this._fovKick = 0; } // (v0.074 점프 장면: 멈춰 선 카메라라 속도감 없음)
    const target = on ? Math.min(1, Math.max(0, (kmh - 80) / 170)) : 0;
    this._spd = (this._spd || 0) + (target - (this._spd || 0)) * (1 - Math.exp(-dt * 2.5));
    const t3 = on ? Math.min(1, Math.max(0, (kmh - CF.kmh[0]) / (CF.kmh[1] - CF.kmh[0]))) : 0;
    this._spd3 = (this._spd3 || 0) + (t3 * t3 * (3 - 2 * t3) - (this._spd3 || 0)) * (1 - Math.exp(-dt * 2.5));
    // 사이드브레이크를 당기면 잠깐 화면이 넓어졌다 돌아옴 (v0.039)
    if (dash && dash.hb && !this._hbWas) this._fovKick = 1;
    this._hbWas = !!(dash && dash.hb);
    this._fovKick = (this._fovKick || 0) * Math.exp(-dt * 3.5);
    // (v0.048) 부스트: 켜면 시야가 확 넓어지고 가장자리가 더 흐름 (켜질 때 빨리, 꺼지면 천천히)
    const bTo = dash && dash.boost && on ? 1 : 0;
    this._bst = (this._bst || 0) + (bTo - (this._bst || 0)) * (1 - Math.exp(-dt * (bTo ? 6 : 2.2)));
    const h = calm ? JUMP_CAM.fov : this.hFov + 8 * this._spd * (1 - tp) + CF.fov * this._spd3 * tp + 6 * this._fovKick + BOOST_FEEL.fov * this._bst, vMax = 70 + (CF.vMax - 70) * tp + BOOST_FEEL.vMax * this._bst;
    if (Math.abs(h - (this._hNow || 0)) > 0.04 || vMax !== this._vMax) { this._hNow = h; this._vMax = vMax; this._applyFov(h, vMax); }
    const hz = this.post.haze.uniforms;
    hz.uBlur.value = on ? Math.pow(this._spd, 1.3) * (1 - tp) + CF.blur * Math.pow(this._spd3, 1.2) * tp + BOOST_FEEL.blur * this._bst : 0;
    hz.uBlurIn.value = 0.18 + (CF.blurIn - 0.18) * tp;
    if (dash && dash.hit > 1) this._kick = Math.max(this._kick || 0, Math.min(0.05, dash.hit * 0.006)); // (v0.038 세게 부딪히면 더 크게)
    // (v0.049) 세게 부딪힘: 번쩍 + 가장자리 색 갈라짐 (그 화면만 — 2인용은 반쪽마다)
    const CF2 = CRASH_FEEL, hitV = dash && dash.hit ? dash.hit : 0;
    if (hitV > CF2.flash[0]) this._flash = Math.max(this._flash || 0, Math.min(CF2.flash[2], (hitV - CF2.flash[0]) * CF2.flash[1]));
    if (hitV > CF2.ca[0]) this._ca = Math.max(this._ca || 0, Math.min(1, (hitV - CF2.ca[0]) / (CF2.ca[1] - CF2.ca[0])));
    const fdt = dash && dash.rdt !== undefined ? dash.rdt : dt; // (슬로모션이어도 진짜 시간으로 사라짐)
    this._flash = (this._flash || 0) * Math.exp(-fdt * CF2.flashFade);
    this._ca = (this._ca || 0) * Math.exp(-fdt * CF2.caFade);
    const gu = this.post.grade.uniforms;
    gu.uFlash.value = this._flash > 0.003 ? this._flash : 0;
    gu.uCA.value = this._ca > 0.003 ? this._ca : 0;
    this._kick = (this._kick || 0) * Math.exp(-dt * 9);
    const ride = on ? Math.min(1, kmh / 40) * (0.00035 + 0.0013 * this._spd) : 0;
    const rough = on && (dash.offroad || dash.kerb) ? (dash.offroad ? 0.0055 : 0.003) * Math.min(1, kmh / 50) : 0; // (v0.044 서킷 연석: 잘게)
    const a = ride + rough + this._kick, t = this.time;
    const n1 = Math.sin(t * 37.3) * 0.6 + Math.sin(t * 71.9 + 1.3) * 0.4, n2 = Math.sin(t * 43.1 + 2.1) * 0.6 + Math.sin(t * 89.7) * 0.4;
    const n3 = Math.sin(t * 29.7 + 0.7) * 0.5 + Math.sin(t * 57.3 + 2.9) * 0.5;
    return { y: a * n1, x: a * 0.6 * n2, pitch: a * 1.4 * n3, roll: a * 0.9 * n2 };
  }

  // wheelDeg: 폰을 돌린 각도 그대로 (+ = 오른쪽), others: AI 차들 (보이는 모습: x, y, z, heading, pitch, u, delta)
  // dash: 핸들 화면 { kmh, rpm, gear, lapMs, bestMs }
  // opt (v0.036): chase = 카메라가 차 뒤 위로 빠짐(3인칭), watch = 관전하는 차 (others 번호, 그 차 운전석에 탐), me = 관전할 때 내 차
  // (v0.042 2인용) opt.split: 2P 화면 — watch = 2P 차 번호(운전석이면 그 차는 숨김, 3인칭이면 보임), me = 1P 차 (늘 바깥 모습)
  //   opt.shared === false: 같은 프레임 두 번째 화면 — 부스러기·연기·가드레일 조각·바퀴 돌림은 한 번만
  update(car, wheelDeg, dt, others = [], dash = null, opt = {}) {
    const watch = opt.watch ?? -1, shared = opt.shared !== false, split = !!opt.split;
    // 3인칭: 빠질 땐 1.8초에 걸쳐 (처음엔 빠르게 차 밖으로), 돌아올 땐 바로. snap = 3인칭 모드 (v0.037: 처음부터 3인칭)
    this._chaseT = opt.chase ? (opt.snap ? 1 : Math.min(1, this._chaseT + dt / 1.8)) : 0;
    const e = 1 - (1 - this._chaseT) ** 3, outside = e > 0.2;
    this.navOn = !outside; // 운전석이 보일 때만 내비를 그림 (main.js)
    this.car.position.set(car.x, car.z + 0.03, -car.y); // 차 그림과 같은 높이 (눈이 3cm 낮아지지 않게)
    // 3인칭 카메라는 차 방향을 살짝 늦게 따라감 (미끄러질 때 차 옆모습이 조금 보이게, 덜 휙휙 돌게)
    if (outside && this._camYaw !== undefined && Math.abs(car.x - this._camX) + Math.abs(car.y - this._camY) < 8) {
      // (v0.038 맵 밖으로 굴러가는 중엔 차 방향 대신 날아가는 쪽을 봄 — 구르며 방향이 휙휙 바뀌어도 카메라는 덜 돎)
      let want = car.heading;
      const Y = CAM_YAW, hbK = (this._hbCam += ((dash && dash.hb ? 1 : 0) - this._hbCam) * (1 - Math.exp(-dt / Y.hbIn)));
      // (v0.039 드리프트: 차 방향과 가는 쪽 사이를 봄 → 차가 옆으로 선 게 보임)
      const sp3 = Math.hypot(car.u || 0, car.v || 0);
      if (!car.out && sp3 > 5) want += Math.max(-0.6, Math.min(0.6, Math.atan2(car.v || 0, Math.abs(car.u || 0)))) * (Y.mix + (Y.hbMix - Y.mix) * hbK);
      if (car.out) {
        const ch = Math.cos(car.heading), sh = Math.sin(car.heading), vx = (car.u || 0) * ch - (car.v || 0) * sh, vy = (car.u || 0) * sh + (car.v || 0) * ch;
        if (Math.hypot(vx, vy) > 2) want = Math.atan2(vy, vx); else want = this._camYaw;
      }
      let d = want - this._camYaw;
      d -= Math.round(d / (2 * PI)) * 2 * PI;
      const fastK = 1 + Y.fast[2] * Math.min(1, Math.max(0, (sp3 * 3.6 - Y.fast[0]) / (Y.fast[1] - Y.fast[0])));
      this._camYaw += d * (1 - Math.exp(-dt * (Y.rate + (Y.hbRate - Y.rate) * hbK) * fastK * (this.camK || 1)));
    } else { this._camYaw = car.heading; this._hbCam = 0; }
    this._camX = car.x; this._camY = car.y;
    this.car.rotation.y = this._camYaw - PI / 2;
    if (this.rigIdx === 0) { // 헤드라이트는 1P 차에만
      const hd = car.heading - this._camYaw; // (카메라가 늦게 따라가도 헤드라이트는 차 방향 그대로)
      this.headlight.position.set(-2.2 * Math.sin(hd), 0.75, -2.2 * Math.cos(hd));
      this.headlight.target.position.set(-26 * Math.sin(hd), -1.1, -26 * Math.cos(hd));
    }
    this.car.rotation.x = car.pitch * (1 - e);
    this.car.rotation.z = (car.roll || 0) * (1 - e); // 맵 밖으로 날아가며 구름 (3인칭은 수평 유지)
    this.fpCar.position.set(car.x, car.z + 0.03, -car.y);
    this.fpCar.rotation.set(car.pitch, car.heading - PI / 2, car.roll || 0, 'YXZ');
    // 운전석에 탄 차의 색 (관전하면 그 차)
    const fpLv = watch >= 0 && this.opponents[watch] ? this.opponents[watch].userData.lv : this._myLv;
    if (fpLv !== this._fpLv) { this._fpLv = fpLv; this.fpCar.setLivery(fpLv); this.myLook.color = new THREE.Color(fpLv.base).toArray(); }
    if (this.fp.enabled === outside) this.fp.setEnabled(!outside); // 밖으로 나가면 운전자 머리·팔이 보이게, 거울·화면은 끔
    this.fpCar.visible = !outside;
    this.wreck.inside = !outside && !this.split; // (2인용: 연기·부스러기는 다 바깥 장면에)
    this.wreck.split = this.split;
    const fno = this._frameNo || 0, spin = (g, u) => { if (g.userData.spinF !== fno) { g.userData.spinF = fno; g.userData.spin += ((u || 0) / 0.33) * dt; } }; // (바퀴 돌림: 한 프레임에 한 번)
    // (v0.055 우승 차 둘레) 한 화면에서 남의 차를 바깥에서 보면(watchOut): 그 차는 제 모습 그대로, 내 차는 내 자리에
    const watchOut = !split && watch >= 0 && outside;
    const hideK = split ? (outside ? -1 : watch) : watchOut ? -1 : watch;
    others.forEach((o, k) => {
      const g = this.opponents[k];
      if (!g) return;
      g.visible = k !== hideK; // 관전하는 차(2인용이면 운전석에 탄 2P 차)는 운전석으로 보임
      g.position.set(o.x, o.z + 0.03, -o.y);
      g.rotation.set(o.pitch, o.heading - PI / 2, o.roll || 0);
      spin(g, o.u);
      g.setWheels(g.userData.spin, o.delta || 0);
      if (g.classic) { g.drive(o, g.userData.driveF === fno ? 0 : dt, this.time); g.userData.driveF = fno; } // (v0.080 부스트 = 로봇 변신, 한 프레임에 한 번)
      this._flat(g);
    });
    // 내 차 바깥 모습: 3인칭이면 지금 차, 관전 중이면 내 차 (2인용 2P 화면이면 늘 1P 차)
    const meV = split || watchOut ? opt.me : outside ? car : watch >= 0 ? opt.me : null, mo = meV ? this._meOutside() : this.meOut;
    if (mo) {
      mo.visible = !!meV;
      if (meV) {
        mo.position.set(meV.x, meV.z + 0.03, -meV.y);
        mo.rotation.set(meV.pitch, meV.heading - PI / 2, meV.roll || 0);
        spin(mo, meV.u);
        mo.setWheels(mo.userData.spin, meV.delta || 0);
        if (mo.classic) { mo.drive(meV, mo.userData.driveF === fno ? 0 : dt, this.time); mo.userData.driveF = fno; }
        this._flat(mo);
      }
    }
    // (v0.080) 3인칭 카메라가 따라가는 차가 클래식 로봇이면 카메라를 위·뒤로 (키 4.6m)
    const fm = split || watchOut ? this.opponents[watch] : mo;
    this._tall = outside && fm && fm.classic ? this.classicKit.tf.robotK(fm.k) : 0;
    // 부서짐 (v0.034): 운전석 차 먼저 (가까운 건 운전석 장면에 그리는 기준), 그다음 남의 차
    if (shared) {
      if (outside && !watchOut) { this._bind(mo.userData.look, car.dmg); this.wreck.car(mo.userData.look, mo.models[0], car, dt, false, true); }
      else if (!outside) { this._bind(this.myLook, car.dmg); this.wreck.car(this.myLook, this.fpCar, car, dt, true); }
      others.forEach((o, k) => { const g = this.opponents[k]; if (g && (k !== watch || watchOut)) this.wreck.car(g.userData.look, g.models[0], o, dt, false); });
      if (watch >= 0 && opt.me && mo) { this._bind(mo.userData.look, opt.me.dmg); this.wreck.car(mo.userData.look, mo.models[0], opt.me, dt, false); }
      this.wreck.update(dt);
    } else {
      // 두 번째 화면: 이 사람 운전석 차 부서진 모습만 맞춤 (조각·연기는 첫 화면에서 이미)
      this._bind(this.myLook, car.dmg); this.myLook.sync(car.dmg); this.myLook.animate(dt, Math.hypot(car.u || 0, car.v || 0) * 3.6, this.wreck.t);
      if (split && mo && opt.me) { this._bind(mo.userData.look, opt.me.dmg); mo.userData.look.sync(opt.me.dmg); }
    }
    // 옆 거울이 둘 다 떨어지면 거울 그림은 안 그림
    this.fp.skipSide = this.myLook.state[PART.mirror_l] === OFF && this.myLook.state[PART.mirror_r] === OFF;
    if (shared) this._rails(dt);
    this.fp.update(dt, { steerDeg: Math.max(-180, Math.min(180, wheelDeg)), ...(dash || {}), others: this.opponents });
    // 몸이 쏠리는 느낌: 옆·앞뒤 가속도에 따라 머리가 살짝 움직임 (임시값)
    const k = 1 - Math.exp(-dt * 6);
    const lat = Math.max(-14, Math.min(14, car.accLat)), lon = Math.max(-14, Math.min(14, car.accLong));
    const h = this.head;
    h.x += (-lat * 0.0035 - h.x) * k; // 왼쪽으로 돌면(lat +) 머리는 오른쪽으로
    h.z += (lon * 0.0025 - h.z) * k; // 가속하면 뒤로
    h.roll += (lat * 0.0016 - h.roll) * k;
    h.pitch += (-lon * 0.0009 - h.pitch) * k;
    // 부딪힘에 머리가 쏠렸다 돌아옴 (v0.038): 왼쪽으로 밀리면 머리는 오른쪽으로, 앞이 막히면 앞으로 (받은 속도 변화 car.kL·kT)
    const J = this._hj || (this._hj = { x: 0, xv: 0, z: 0, zv: 0 });
    J.xv += (car.kT || 0) * 0.035; J.zv += (car.kL || 0) * 0.03; // (초속 10m 받으면 머리가 약 3cm)
    for (let t = dt; t > 1e-6; t -= 1 / 120) {
      const s = Math.min(t, 1 / 120), w = 12, z = 0.45;
      J.xv += (-w * w * J.x - 2 * z * w * J.xv) * s; J.x = Math.max(-0.09, Math.min(0.09, J.x + J.xv * s));
      J.zv += (-w * w * J.z - 2 * z * w * J.zv) * s; J.z = Math.max(-0.09, Math.min(0.09, J.z + J.zv * s));
    }
    const sh = this._speedFeel(dt, dash, e, !!opt.jump);
    this.cam.position.set(this.eye.x + h.x + sh.x + J.x, this.eye.y + sh.y, this.eye.z + h.z + J.z);
    // 드리프트 때 가는 쪽을 봄 (v0.039): 옆으로 미끄러진 각의 40%, 최대 20°
    const spd = Math.hypot(car.u || 0, car.v || 0), beta = spd > 5 && !car.out ? Math.atan2(car.v || 0, Math.abs(car.u || 0)) : 0;
    this._look = (this._look || 0) + (Math.max(-0.35, Math.min(0.35, beta * 0.4)) - (this._look || 0)) * (1 - Math.exp(-dt * 5));
    this.cam.rotation.set(h.pitch + (this.pitch0 || -0.1) + sh.pitch, COCKPIT.yaw + this._look, h.roll + this.viewRoll + sh.roll);
    // 3인칭 (v0.036): 운전자 눈 → 차 뒤 위 (떨림 없이)
    if (e > 0) {
      const C = CHASE, p0 = this.pitch0 || -0.1, k3 = this._chaseFeel(dt, car, dash);
      const up = k3.up + 2.4 * (this._tall || 0), back = k3.back + 3.2 * (this._tall || 0); // (v0.080 클래식 로봇: 위·뒤로)
      this.cam.position.set(this.eye.x * (1 - e) + k3.x * e, this.eye.y + (up - this.eye.y) * e, this.eye.z + (back - this.eye.z) * e);
      this.cam.rotation.set(p0 + (k3.pitch - p0) * e, COCKPIT.yaw * (1 - e), this.viewRoll); // (폰 한 대 모드: 폰을 돌려도 세상은 수평)
      if (opt.orbit) { // (v0.055) 우승 차 둘레를 천천히 돎
        const O = { ...WIN_ORBIT, ...(opt.orbit.cam || {}) }, th = O.from + (O.turn ?? O.speed) * opt.orbit.t; // (v0.057 리플레이는 항목마다 카메라를 바꿈)
        this.cam.position.set(O.r * Math.sin(th), O.h, O.r * Math.cos(th));
        this.cam.rotation.set(-Math.atan2(O.h - O.look, O.r), th, 0);
      }
      if (opt.show) { // (v0.071 처음 화면) 해 쪽(수평)을 보고, 차는 그 왼쪽 shift만큼 — 맵·출발 방향이 달라도 노을이 차 뒤로
        const S = SHOW, sd = this.sky.uniforms.uSunDir.value;
        const q = this.car.getWorldQuaternion(this._shQ || (this._shQ = new THREE.Quaternion())).invert();
        const ld = (this._shV || (this._shV = new THREE.Vector3())).set(sd.x, 0, sd.z).applyQuaternion(q);
        const face = Math.atan2(-ld.x, -ld.z), to = face + S.shift, r = S.r * Math.max(1, this.camera.aspect / (16 / 9)); // (폰처럼 넓은 화면은 위아래가 좁아서 조금 멀리)
        this.cam.position.set(r * Math.sin(to), S.h, r * Math.cos(to));
        this.cam.rotation.set(S.pitch, face, 0);
      }
      if (opt.jump) { // (v0.074 점프대 첫 점프) 세상에 멈춰 선 옆 카메라 (차에 붙은 카메라 자리로 바꿔 넣음)
        const J = JUMP_CAM, a = opt.jump, sd = this.sky.uniforms.uSunDir.value;
        let sx = sd.x, sy = -sd.z; // 해 수평 방향 (코스 좌표: x 동쪽, y 북쪽)
        const sl = Math.hypot(sx, sy) || 1; sx /= sl; sy /= sl;
        const nx = -a.ty, ny = a.tx, ux = -sx, uy = -sy; // 도로 왼쪽, 해 반대쪽
        const lat = ux * nx + uy * ny, side = lat >= 0 ? 1 : -1;
        const th = Math.max(-J.maxAng, Math.min(J.maxAng, Math.atan2(ux * a.tx + uy * a.ty, Math.abs(lat))));
        const dx = (nx * side * Math.cos(th) + a.tx * Math.sin(th)) * J.r, dy = (ny * side * Math.cos(th) + a.ty * Math.sin(th)) * J.r;
        const wx = a.x + dx, wy = a.y + dy, wz = Math.max(a.z + J.h, this.terrain.heightAt(wx, wy) + 1.2);
        const wp = (this._jcP || (this._jcP = new THREE.Vector3())).set(wx, wz, -wy);
        const tg = (this._jcT || (this._jcT = new THREE.Vector3())).copy(this.car.position);
        tg.y += J.look + Math.min(J.lookMax, J.r * Math.tan(Math.max(0, Math.asin(Math.min(1, sd.y))) * 0.5)); // 해가 높으면 차와 해 사이를 봄
        const m4 = (this._jcM || (this._jcM = new THREE.Matrix4())).lookAt(wp, tg, this.cam.up);
        const qw = (this._jcQ || (this._jcQ = new THREE.Quaternion())).setFromRotationMatrix(m4);
        this.car.updateMatrixWorld(true);
        const qc = this.car.getWorldQuaternion(this._jcQ2 || (this._jcQ2 = new THREE.Quaternion())).invert();
        this.cam.quaternion.copy(qc.multiply(qw));
        this.cam.position.copy(this.car.worldToLocal(wp));
        this._camLift = 0;
      } else if (opt.crash) { // (v0.049 큰 사고 슬로모션) 차 옆 앞에서 차를 보며 천천히 돎 — 왼쪽·오른쪽은 사고마다
        const CC = CRASH_FEEL.cam, th = opt.crash.side * (CC.from + CC.turn * opt.crash.k);
        this.cam.position.set(CC.r * Math.sin(th), CC.h, CC.r * Math.cos(th)); // (차 기준: 각 0 = 바로 뒤)
        this.cam.rotation.set(-Math.atan2(CC.h - 0.6, CC.r), th, 0); // 차 가운데를 봄
      }
      if (outside && !opt.jump) {
        this.car.updateMatrixWorld(true);
        let cp = this.cam.getWorldPosition(this._chaseP || (this._chaseP = new THREE.Vector3()));
        // (v0.040 맵 밖) 비탈을 내려갈 때 카메라가 뒤쪽 땅 속으로 들어가지 않게: 땅보다 1m 위로 올리고 그만큼 더 내려다봄
        const gh = this.terrain.heightAt(cp.x, -cp.z), need = gh + 1.0 - cp.y;
        const lift0 = this._camLift || 0, want = Math.max(0, need);
        this._camLift = want > lift0 ? want : lift0 + (want - lift0) * (1 - Math.exp(-dt * 4)); // 올릴 땐 바로, 내릴 땐 천천히
        if (this._camLift > 0.01) {
          this.cam.position.y += this._camLift;
          this.cam.rotation.x -= Math.atan2(this._camLift, C.back) * 0.8;
          this.car.updateMatrixWorld(true);
          cp = this.cam.getWorldPosition(cp);
        }
        // (v0.040 사용자 요청 "다른차가 화면 가장자리에 있을 때 갑자기 생기는 일 없게": 예전엔 카메라 4.4m 안의 차를 다 숨겨서
        //  옆으로 지나가는 차가 화면 아래 귀퉁이에서 갑자기 나타났음 → 카메라가 그 차 몸통(+ 가까이 잘리는 0.8m) 안에 들어갈 때만 숨김)
        const lp = this._chaseL || (this._chaseL = new THREE.Vector3());
        for (const g of this.opponents) {
          if (!g.visible) continue;
          g.updateMatrixWorld(); g.worldToLocal(lp.copy(cp));
          if (Math.abs(lp.x) < 1.0 + 0.8 && lp.y < 1.25 + 0.8 && lp.y > -0.8 && Math.abs(lp.z) < 2.35 + 0.8) g.visible = false;
        }
      }
    }
  }

  // 그림자 상자: 카메라 조금 앞을 가운데로, 그림자 지도 한 칸 단위로 맞춰서 (움직일 때 그림자 가장자리가 떨리지 않게)
  _placeShadow(camPos, light) {
    const s = this.sun.shadow, R = this.Q.shadow.range, S = this.Q.shadow.size;
    const L = (this._sL || (this._sL = new THREE.Vector3())).set(...light.dir);
    const fwd = this.camera.getWorldDirection(this._sF || (this._sF = new THREE.Vector3()));
    fwd.y = 0;
    if (fwd.lengthSq() > 1e-6) fwd.normalize();
    const c = (this._sC || (this._sC = new THREE.Vector3())).copy(camPos).addScaledVector(fwd, R * 0.45);
    const right = (this._sR || (this._sR = new THREE.Vector3())).crossVectors(new THREE.Vector3(0, 1, 0), L);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const up = (this._sU || (this._sU = new THREE.Vector3())).crossVectors(L, right).normalize();
    const texel = (2 * R) / S;
    const cr = c.dot(right), cu = c.dot(up);
    c.addScaledVector(right, Math.floor(cr / texel) * texel - cr).addScaledVector(up, Math.floor(cu / texel) * texel - cu);
    this.sun.position.copy(c).addScaledVector(L, 800);
    this.sun.target.position.copy(c);
    this.sun.target.updateMatrixWorld();
    // 해가 지면 그림자 세기 0 + 그림자 지도 갱신 멈춤
    const k = Math.min(1, Math.max(0, (light.el + 1) / 3));
    s.intensity = k;
    this.renderer.shadowMap.autoUpdate = k > 0;
  }

  // 하늘·해·바다·노출·헤드라이트를 지금 때에 맞추고 그림. ms: 실제 프레임 간격
  // second: 같은 프레임 두 번째 화면 (2인용 2P) — 시간·해상도 조절은 첫 화면에서만
  render(dt = 1 / 60, ms = 16.7, second = false) {
    if (!second) { this.time += dt; this.dyn.frame(ms); this._frameNo = (this._frameNo || 0) + 1; }
    const light = lightAt(this.tod);
    this.scene.updateMatrixWorld();
    const camPos = this.camera.getWorldPosition(this._v3 || (this._v3 = new THREE.Vector3()));
    this.shared.uTime.value = this.time;
    this.sky.update(light, camPos, this.time);
    this.scene.environment = this.sky.envMap;
    this.cockpitScene.environment = this.sky.envMap;
    const [dx, dy, dz] = light.dir;
    for (const s of [this.sun, this.cockpitSun]) {
      s.position.set(camPos.x + dx * 1000, camPos.y + dy * 1000, camPos.z + dz * 1000);
      s.target.position.copy(camPos);
      s.color.setRGB(...light.ground);
      s.intensity = light.sun;
    }
    // 운전석 해: 그림자 상자(±2.6m)가 차 둘레에 오게 가까이
    const cp = this.car.position, cs = this.cockpitSun;
    cs.position.set(cp.x + dx * 12, cp.y + dy * 12, cp.z + dz * 12);
    cs.target.position.copy(cp);
    cs.target.updateMatrixWorld();
    this.cockpitFill.color.setRGB(...light.ground);
    this.cockpitFill.intensity = 0.75 * light.sun;
    // 연기·부스러기 빛: 햇빛 + 하늘빛 (대략)
    const W = this._wl || (this._wl = { sun: new THREE.Vector3(), amb: new THREE.Vector3(), dir: new THREE.Vector3() });
    W.sun.set(...light.ground).multiplyScalar(light.sun);
    W.amb.set(0.62, 0.72, 0.95).multiplyScalar(0.3 * light.sun).lerp(W.sun.clone().multiplyScalar(0.3), 0.5); // 하늘빛 ≈ 햇빛의 30%, 푸르게
    W.dir.set(dx, dy, dz);
    this.wreck.setLight(W.sun, W.amb, W.dir, this.camera);
    if (this.Q.shadow) this._placeShadow(camPos, light);
    // 헤드라이트: 해가 지면 서서히
    const [e0, e1] = LAMPS.on;
    const x = Math.min(1, Math.max(0, (e0 - light.el) / (e0 - e1)));
    const amt = (this.lampAmt = this.lampsOff ? 0 : x * x * (3 - 2 * x)); // (v0.071 처음 화면은 끔 — 사용자 요청)
    this.headlight.intensity = LAMPS.spot * amt;
    this.dashGlow.intensity = LAMPS.dash * amt;
    // 빛 웅덩이: 내 차 + AI 차 (차 앞 끝 위치, 앞 방향)
    const P = this.lampU.uLampP.value, D = this.lampU.uLampD.value;
    const cars = [this.rigs && this.rigs.length > 1 && this.rigIdx !== 0 ? this.rigs[0].car : this.car, ...this.opponents]; // (2인용: 헤드라이트 웅덩이는 1P 차)
    for (let i = 0; i < MAX_LAMPS; i++) {
      const g = cars[i];
      if (!g) { P[i].w = 0; continue; }
      const front = this._v1.set(0, 0.7, -2.2).applyMatrix4(g.matrixWorld);
      const fwd = this._v2.set(0, 0, -1).transformDirection(g.matrixWorld);
      fwd.y = 0;
      fwd.normalize();
      P[i].set(front.x, front.y, front.z, amt);
      D[i].set(fwd.x, 0, fwd.z, 0);
    }
    for (const g of this.opponents) g.setLamps(amt);
    if (this.classicKit) this.classicKit.setLamps(amt); // (v0.080 클래식 등은 모든 클래식이 같이)
    this.fpCar.setLamps(amt);
    if (this.ocean) this.ocean.update(this.time, this.camera, this.sky, light);
    // 나무: 바람 시간 + 가까운 나무 고르기 (화면 안만)
    this.treeKit.uniforms.uTime.value = this.time;
    this.treeKit.uniforms.uViewPos.value.copy(camPos);
    this._pv.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._pv);
    // 거울·후방 카메라에도 나무·덤불이 보이게: 앞 화면 + 뒤 두 카메라 시야 중 하나에 들면 그림
    this.fpCar.updateMatrixWorld(true);
    const rear = this._rearF || (this._rearF = [new THREE.Frustum(), new THREE.Frustum()]);
    [this.fp.rearCam, this.fp.camB].forEach((c, i) => rear[i].setFromProjectionMatrix(this._pv2.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)));
    const F = this._anyF || (this._anyF = { intersectsSphere: (sp) => this._frustum.intersectsSphere(sp) || rear[0].intersectsSphere(sp) || rear[1].intersectsSphere(sp) });
    const RF = this._rearAny || (this._rearAny = { intersectsSphere: (sp) => rear[0].intersectsSphere(sp) || rear[1].intersectsSphere(sp) });
    // 나무 (v0.029): 한 번 고르고, 거울을 그리는 프레임엔 거울에 보이는 것만 담아 거울을 그린 뒤, 앞 화면용으로 다시 담음
    this.forest.select(camPos, this._frustum, RF);
    if (this.fp.willRender()) this.forest.layout('rear');
    if (this.props) this.props.update(camPos, F);
    if (this.railView) this.railView.cull(camPos, this._postCull || Infinity); // 아주 먼 가드레일 기둥 (0.5픽셀 밑)
    const mir = this._mirF || (this._mirF = [rear[0], rear[1]]), mainF = this._mainF || (this._mainF = [this._frustum]);
    this.ground.cull(mir); this.farGround.cull(mir); // 땅 덩어리: 거울에 보이는 것만
    this.fp.renderMirror(this.renderer, this.scene, { cockpit: this.cockpitScene }); // 옆 거울·후방 카메라
    this.ground.cull(mainF); this.farGround.cull(mainF); // 앞 화면에 보이는 것만
    this.forest.layout('main');
    this.post.exposure = exposureFor(this.sky.illuminance(light.el), light.el);
    this.post.grade.uniforms.uLift.value = this.lampsOff ? SHOW.bright : 1; // (v0.071 처음 화면은 '조금만' 밝게 — 사용자 요청, 자동 노출 뒤에 곱함)
    this.post.night = nightFor(light.el);
    this.post.render(dt);
  }
}
