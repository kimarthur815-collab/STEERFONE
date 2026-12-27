// 게임 화면: 하늘·노을·바다·모래사장 배경(js/env) + 산길·해안 코스 + 차 + 3인칭 카메라 (1인칭은 v0.080에 빼고 v0.092에 코드도 지움 — 차 미리보기에만 남음)
// 물리 평면 (X, Y, 높이 Z) → three.js (x = X, y = Z, z = -Y), 차 앞 = 로컬 -z, 오른쪽 = +x
import * as THREE from 'three';
import { GROUND, terrainSteps, baseHeight } from './terrain.js';
import { buildCircuitTerrain } from './circuit.js';
import { buildCircuit, gantrySpan } from './env/circuitview.js';
import { Sky } from './env/sky.js';
import { Ocean } from './env/ocean.js';
import { makeGroundMaterial } from './env/ground.js';
import { bakeNoise, noiseTex, rigidSkin, fillLight, FILL, RIM } from './env/fast.js';
import { Post } from './env/post.js';
import { lightAt, exposureFor, nightFor, fixSun, setDay } from './env/daytime.js';
import { DESERT, desertProps, desertSide } from './desert.js';
import { buildDesertProps } from './env/desertview.js';
import { desertTextures } from './env/deserttex.js';
import { DesertPlants } from './env/desertplants.js';
import { DesertLife, sandOnRoad } from './env/desertlife.js';
import { buildDesertSide } from './env/desertside.js';
import { WINTER, winterProps, bakeGlow, lakeDist } from './winter.js';
import { makeSnowGround, NIGHT, SOFT_GLSL } from './env/winterground.js';
import { WinterView } from './env/winterview.js';
import { winterRoad } from './env/winterroad.js';
import { CityWorld } from './env/cityworld.js';
import { BlockWorld, blockGantry } from './env/blockworld.js';
import { Verlet } from './horse/verlet.js';
import { reach, push, around, crashAngle } from './env/citycam.js';
import { dprFor, pickQuality, DynRes } from './env/quality.js';
import { GLQ, rebake } from './warm.js';
import { makeLampUniforms, addLampPools, setCheapLight, setGlow, MAX_LAMPS } from './env/lamps.js';
import { TreeKit } from './env/trees.js';
import { Forest, plant, forestDensityTexture, FOREST } from './env/forest.js';
import { Grass } from './env/grass.js';
import { makeGhostMaterials, ghostify, GHOST_LOOK } from './env/ghostview.js';
import { Props } from './env/props.js';
import { CarKit } from './carmodel/kit.js';
import { LEVELS as CAR_LEVELS, carMeshSteps } from './carmodel/car.js';
import { run } from './steps.js';
import { ask, soon } from './crew.js';
import { RailView } from './env/railview.js';
import { buildGantry } from './env/gantry.js';
import { Wreck, DamageLook, flatScale } from './env/wreck.js';
import { UltView, ULT_VIEW } from './ult/view.js'; // (필살기)
import { ArmView } from './classic/armview.js'; // (v0.245 클래식 '로봇 팔')
import { SKY } from './ult/ship.js';
import { loadClassicKit, ClassicCar } from './classic/game.js';
import { loadHorseKit, HorseCar } from './horse/horse.js';
import { loadRiderKit, Rider, CAR_SEAT } from './horse/rider.js';
import { loadRcKit, RcCar, RcWave } from './rc/rc.js';
import { Operator } from './rc/operator.js';
import { ownerSpot } from './rc/owner.js';
import { loadRunnerKit, RunnerCar } from './runner/runner.js';
const SWA = { leap: 0.55, crouch: 0.18, out: 0.4, hop: 0.3, arc: 0.7, seat: 0.45, near: 9, back: 24, beside: 2.1, slide: 0.8, warn: 1.7 }; // (v0.153·v0.154 자리 뺏기 움직임: 뛰어드는 초(처음 crouch 몫은 웅크림)·끌려 나오는 초, 높이 m, 운전석 높이, 뛰어오르는 거리 m · v0.176 새 탈것: 뒤 back m에서 달려와 도로 가운데 쪽 beside m 옆에 붙음, 탄 뒤 slide초에 걸쳐 제자리로 · 뺏은 탈것은 부서지기 warn초 전부터 연기)
const mix3 = (a, b, k) => a + (b - a) * k, ss3 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
import { loadSledKit, SledCar } from './sled/sled.js';
import { TOW } from './sled/tow.js';
import { STEAL } from './car.js';
// (v0.161 사용자 "오토바이 기울때 화면도 좀 기울게" · "사람 날아갈 때 사람 쪽으로 시점 가게") tilt: 오토바이가 누운 각의 이만큼 화면도 기욺 ·
//   튕겨 나간 레이서 뒤 back m·위 up m에서 따라 봄, in초에 걸쳐 갔다가 다시 탈 때 out초에 걸쳐 돌아옴
// (v0.162 사용자 "오토바이 좀 기운대로 화면 딱 각도 맞게 돌아가게" — tilt 0.3 → 1: 카메라가 오토바이에 붙은 것처럼 똑같은 각도로, 오토바이를 축으로 같이 누움 ·
//   "빠르면 좀 더 카메라 가까워지는 거" — 사용자 결정 '가까이 + 시야 넓게': 빠를수록(CHASE_FEEL.kmh) near m 가까이·low m 낮게, 시야 fov° 더 넓게. air: 공중에서 도는 동안 뒤로 물러나는 m · jump: 점프 장면 카메라 거리 배)
// (v0.175 사용자 "오토바이 너무 화면 전환이 확확 되는 것 같아 멀미나") 기우는 건 js/bike/tilt.js로(덜·천천히). 윌리할 때 넓어지는 시야도 절반·천천히(calm), 튕겨 나간 레이서를 보러 갔다 오는 것도 천천히(in·out)
import { bikeTilt } from './bike/tilt.js';
const BIKE_CAM = { calm: 0.5, back: 3.2, up: 1.4, in: 0.65, out: 1, near: 1.5, low: 0.35, fov: 6, air: 1.3, jump: 0.62 };
const OWN_CAM = { near: 5.2, side: 1.2, h: 1.4, follow: 1.8 }; // (v0.160 치인 조종자를 보는 카메라) 앞쪽 m · 길 쪽 m · 높이 m · 따라가는 빠르기
const SPOT = { dark: 0.45, t: 0.7 }; // (v0.160 튜토리얼 신호등) 둘레를 어둡게 하는 정도 · 어두워지는 초
import { loadBikeKit, BikeCar } from './bike/bike.js'; // (오토바이)
import { loadBitKit, BitCar } from './bit/bit.js'; // (v0.163 8비트)
import { DRIVER } from './carmodel/driver.js';
DRIVER.on = false; // (v0.095) 운전석의 단순한 사람 대신 새 사람 모델 (CarLOD.setRider)

// 차 색·번호 (사용자 결정 v0.018~: 모두 같은 차, 색만 다르게, 투톤): 0 = 내 차, 1~ = AI 차
export const LIVERIES = [
  { base: '#a8121c', number: '7' }, { base: '#1f4fa6', number: '23' }, { base: '#f0b20c', number: '14' },
  { base: '#ecebe6', number: '1' }, { base: '#16171a', number: '8' }, { base: '#0f5b3e', number: '5' },
].map((l) => ({ ...l, style: 'twotone' }));

const PI = Math.PI;
// 3인칭 (v0.036): 차 뒤 6.6m · 위 2.3m에서 살짝 내려다봄 (임시값)
// (v0.044 서킷, 사용자 결정 '낮 고정') 해 높이·방향 (도, 북쪽에서 시계 방향), 숲 종류를 고를 때 쓰는 '해안에서 거리' (늘 내륙)
const SUN_FIXED = { el: 52, az: 200 }, CIRCUIT_INLAND = 600;
// (v0.050 사용자 요청 "사이드 브레이크 할 때 카메라 진짜 조금만 빠르게 차 보는 쪽으로"): 3인칭 카메라가 차 방향을 따라가는 빠르기(1/s)와
//   드리프트 때 가는 쪽을 섞는 몫 — 사이드를 당기는 동안(hbIn초에 걸쳐) rate → hbRate, mix → hbMix (차가 도는 만큼 약 4° 덜 늦게 따라감)
const CAM_YAW = { rate: 7, mix: 0.55, hbRate: 9.5, hbMix: 0.7, hbIn: 0.15, fast: [60, 200, 0.3] }; // (v0.209 hbMix 0.45 → 0.7: 드리프트를 길게 하니 차 앞보다 가는 길이 화면 가운데에 오게) (v0.054 사용자 요청 "빠르게 달릴 때 카메라가 살짝 더 빨리 좌우로 쫓아가게": 시속 fast[0] → fast[1]km에 빠르기 +fast[2]배까지, 메뉴 감도 world.camK를 곱함)
const RC_CAM = { back: 3.0, up: 1.35, pitch: 0.06 };
const NEON_CAM = { back: 0.7, up: 1.0, pitch: -0.11, side: 1.8, yaw: 0.065, blur: 0.4, near: 1.0, low: 0.35, look: 0.05 }; // (마라토너 필살기 '잔상') side·yaw: 잔상이 줄지어 보이게 옆으로 비켜섬 m · 돌아봄 rad
const SLED_CAM = { back: 4.6, up: 1.1, pitch: 0.02 }; // (v0.149 사용자 "루돌프가 폰체고 시점이 가게": 카메라는 루돌프를 따라가고, 줄 끝 썰매(약 5m 뒤)를 넘겨 보게 더 뒤·위로) // (v0.131) RC카를 따라가는 카메라 (CHASE와 같은 뜻, pitch는 더함)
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
// (v0.210) 출발 전 카메라: 신호판 둘의 가운데(d: 길 가운데에서 왼쪽 m, look: 높이)를 up 높이에서 봄 · 신호판 둘이 화면에 다 들게 wide m가 보이는 만큼 떨어짐(적어도 near) · 물러날 때 차들 위로 hop m 솟음
//   차 뒤에서는 신호판 위 끝(high m)이 화면 위에서 top(화면 높이의 몫)만큼 아래로 오게 고개를 듦 (폰 맨 앞줄에서는 화면 꼭대기에 붙었음). top2: 2인용 — 위쪽에 글쇠 안내가 있어서 더 아래로
const START_CAM = { d: 0.4, up: 3.3, look: 4.8, near: 4.4, wide: 10, hop: 1.7, high: 5.62, top: 0.12, top2: 0.26 };
export const JUMP_CAM = { r: 18, h: 5.5, maxAng: 0.6, look: 0.5, lookMax: 2.5, fov: 65 }; // (v0.081 점프대가 커져서 18m 떨어져서, v0.086 사용자 "카메라 좀 더 위로 해서 노을 역광 받게" → 건너편 도로보다 5.5m 위 (솟은 끝 높이쯤))
const JUMP_BIKE = { ...JUMP_CAM, r: JUMP_CAM.r * BIKE_CAM.jump, h: 3.6, look: 0.9, lookMax: 1.6 }; // (v0.162 오토바이: 작아서 더 가까이·낮게)
// (v0.081 점프대를 다리 건너 곧은 길로 옮김) 점프대 고가·틈 둘레엔 나무를 안 심음 — 틈 앞 before m ~ 틈 뒤 after m, 중심선에서 side m 안
//   (고가 밑 나무가 상판을 뚫고 나오거나 옆 카메라가 나무에 가리지 않게)
const JUMP_CLEAR = { before: 50, after: 90, side: 22 };
const CRASH_FEEL = { flash: [9, 0.04, 0.5], ca: [6, 18], flashFade: 9, caFade: 4.5, cam: { r: 7.2, h: 2.0, from: 1.9, turn: 0.75 } }; // (cam 각: 0 = 차 뒤, π = 차 앞)
// (필살기 '던지기') 던지는 로봇을 따라가는 화면: 낮게 물러나 조금 옆에서 올려다봄 → 들린 차가 머리 위로 넘어와 카메라 위로 지나감 (임시값: 옆·높이·뒤 m, 위아래 각 rad, 로봇 쪽으로 돌리는 몫, 바뀌는 빠르기 [들어갈 때, 나올 때])
//   HELD: 붙잡혀 날아가는 차를 모는 사람 화면 — 옆에서 로봇과 차를 같이 봄 (각: 0 = 뒤, π = 앞)
export const THROW_CAM = { x: 2.6, up: 1.25, back: 9.2, pitch: 0.17, aim: 0.85, rate: [9, 3.2] }, HELD_CAM = { r: 10.5, h: 1.6, from: 1.5, turn: 0.95 };
const OVQ = {}, FLG = {};
const LID = { from: 26, rise: 0.22, gap: 0.55, back: 3, look: 0.6 }; // (v0.242 터널 천장 밑 카메라) 들머리 몇 m 앞부터 · 그 앞 1m마다 이만큼 더 높아도 됨 · 천장에서 m · 돌아오는 빠르기 1/s · 낮아진 만큼 고개를 드는 몫
const CHASE_FEEL = { kmh: [40, 230], back: 0.6, up: -0.65, fov: 18, vMax: 78, blur: 1.8, blurIn: 0.27, long: 0.09, longMax: [-0.7, 1.1], lat: 0.055, latMax: 0.75, w: 5, z: 0.55 };
// (v0.042 한 화면 2인용) 사람마다 따로인 것: 카메라·미니맵·카메라 흔들림 상태
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const RIG_KEYS = ['_armC', 'car', 'cam', 'camera', '_camYaw', '_hbCam', '_camX', '_camY', '_camLift', '_spd3', '_bkK', '_flK', '_cs', '_bst', '_flash', '_ca', '_fovKick', '_hbWas', '_glWas', '_hNow', '_vMax',
  'navCanvas', '_navI', '_cwK', '_cwA', '_lidK', '_small', '_rdK', '_rdT', '_rdD', '_rdL', '_rdA', '_ln', '_lnV', '_lpWas', '_thK', '_thP', '_qk', '_qt', '_thS', '_fp', '_nk', '_nf', '_ns', '_flm', '_sky', '_sky1', '_vlt'];
// 코스 지도 (v0.170 사용자가 고른 새 화면: 판 없이 코스 전체를 선으로): 캔버스 크기, 커브로 칠 반지름·합칠 거리, 급커브 반지름, 선 굵기
const NAV = { w: 480, h: 360, curveR: 110, merge: 40, hairpinR: 50, pad: 20, line: 9 };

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
function ribbon(track, d0, d1, y0, y1, vLen, only = null) { // (v0.143) d0·d1은 표본마다 다른 값(함수)도 됨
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
      for (const [dd, y, e] of [[d0, y0, 0], [d1, y1, 1]]) {
        const d = typeof dd === 'function' ? dd(i) : dd;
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

// (v0.143) 얼음길 양옆으로 밀어 놓은 눈 둔덕 (둥근 단면, 높이가 조금씩 들쭉날쭉)
function bankGeometry(tr, side, W, on) {
  const N = tr.count, prof = [[-0.1, 0.0], [0.15, 0.22], [0.55, 0.42], [1.0, 0.4], [1.5, 0.2], [2.2, -0.32]], M = prof.length, pos = [], idx = []; let prev = -1;
  for (let k = 0; k <= N; k++) {
    const i = k % N; if (!on(i)) { prev = -1; continue; }
    const base = pos.length / 3, hk = 0.75 + 0.35 * Math.sin(i * 0.21) * Math.sin(i * 0.083 + side) + 0.15 * Math.sin(i * 0.71), nx = -tr.ty[i], ny = tr.tx[i], e = Math.min(1, tr.wide[i] / 2);
    for (const [d, y] of prof) { const q = side * (W + tr.wide[i] + d); pos.push(tr.x[i] + nx * q, tr.z[i] + 0.02 + (y > 0 ? y * hk * e : y), -(tr.y[i] + ny * q)); }
    if (prev >= 0) for (let j = 0; j < M - 1; j++) { const a = prev + j, b = base + j; if (side > 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); }
    prev = base;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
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
      const nx = -track.ty[i], ny = track.tx[i], base = pos.length / 3, wd = track.wide ? track.wide[i] : 0;
      for (let j = 0; j <= M; j++) {
        const t = j / M, d = side * (a + wd + (b - a) * t), x = track.x[i] + nx * d, y = track.y[i] + ny * d;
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
  if (terrain.near) g.setAttribute('aRoad', new THREE.BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1)); // (v0.117 사막)
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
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
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    }
  }
  const nI = (T.nx - 1) * (T.ny - 1) * 6, idx = T.nx * T.ny > 65535 ? new Uint32Array(nI) : new Uint16Array(nI); let q = 0;
  for (let gy = 0; gy < T.ny - 1; gy++) {
    for (let gx = 0; gx < T.nx - 1; gx++) {
      const a = gy * T.nx + gx, b = a + 1, d = a + T.nx, e = d + 1;
      idx[q++] = a; idx[q++] = b; idx[q++] = d; idx[q++] = b; idx[q++] = e; idx[q++] = d;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (T.near) { // (v0.117 사막) 길에 가까운 정도 1 ~ 0 (길 옆 자갈·흙먼지)
    const near = new Float32Array(T.near.length);
    for (let k = 0; k < near.length; k++) { const t = Math.min(1, Math.max(0, (T.near[k] - 10.25) / 20)); near[k] = 1 - t * t * (3 - 2 * t); }
    g.setAttribute('aRoad', new THREE.BufferAttribute(near, 1));
  }
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

// 큰 땅 그물을 덩어리로 나눔 (v0.029): keyOf(가운데 x, z) → 덩어리 번호. 점·법선·색은 같이 쓰고(한 번만 올림) 삼각형 목록만 따로.
// 덩어리마다 상자(지구가 둥근 만큼 내려가는 높이까지 넉넉히)를 둬서 화면에 드는지 직접 판단 (넓고 납작한 땅은 구보다 상자가 정확)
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
    const bb = new THREE.Box3(), a = bb.min, b = bb.max;
    let far = 0;
    for (const i of l) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], dx = x - center[0], dz = z - center[1];
      if (x < a.x) a.x = x; if (x > b.x) b.x = x; if (y < a.y) a.y = y; if (y > b.y) b.y = y; if (z < a.z) a.z = z; if (z > b.z) b.z = z;
      far = Math.max(far, dx * dx + dz * dz);
    }
    far = Math.sqrt(far);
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

// (v0.117) 사막 길: 햇볕에 바랜 아스팔트 + 바퀴 자국 + 때운 금 + 가장자리로 밀려온 모래, 낡은 차선. 갓길은 자갈 섞인 모래 (왼쪽·오른쪽은 좌우만 뒤집음)
function* desertRoadTextures(R) {
  const ppm = 40, len = 48, W = Math.round(2 * R * ppm), H = len * ppm;
  const road = canvasTex(W, H, (g, w, h) => {
    const r = rng(117);
    g.fillStyle = '#57534f'; g.fillRect(0, 0, w, h);
    const wrapY = (f) => { for (const o of [-h, 0, h]) { g.save(); g.translate(0, o); f(); g.restore(); } };
    for (let i = 0; i < 195; i++) { // 바랜 얼룩
      const x = r() * w, y = r() * h, rr = 20 + r() * 90, v = r() < 0.5 ? '110,102,94' : '58,54,52';
      wrapY(() => { const q = g.createRadialGradient(x, y, 0, x, y, rr); q.addColorStop(0, `rgba(${v},0.22)`); q.addColorStop(1, `rgba(${v},0)`); g.fillStyle = q; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); });
    }
    for (let i = 0; i < 39000; i++) { const v = 62 + r() * 62 | 0; g.fillStyle = `rgba(${v + 4},${v},${v - 5},0.55)`; g.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6); } // 돌 알갱이
    for (const c of [0.07, 0.18, 0.32, 0.43, 0.57, 0.68, 0.82, 0.93]) { // 바퀴가 다닌 자리 (살짝 짙음)
      const q = g.createLinearGradient((c - 0.037) * w, 0, (c + 0.037) * w, 0); q.addColorStop(0, 'rgba(40,37,36,0)'); q.addColorStop(0.5, 'rgba(40,37,36,0.26)'); q.addColorStop(1, 'rgba(40,37,36,0)');
      g.fillStyle = q; g.fillRect((c - 0.037) * w, 0, 0.074 * w, h);
    }
    // 차선 (모래에 갈려 군데군데 벗겨짐)
    const lw = 0.18 * ppm, inset = 0.42 * ppm;
    g.fillStyle = '#dcd8cc'; g.fillRect(inset, 0, lw, h); g.fillRect(w - inset - lw, 0, lw, h);
    for (const c of [0.25, 0.75]) for (let k = 0; k < 4; k++) g.fillRect(c * w - lw / 2, (k + 0.3) * 12 * ppm, lw, 4 * ppm); // (v0.210) 차로 사이 점선: 4m 긋고 8m 띄움
    g.fillStyle = '#d3a53a'; g.fillRect(w / 2 - lw * 0.62, 0, lw * 1.24, h);
    for (const x of [inset, w - inset - lw, w / 2 - lw * 0.62, w * 0.25 - lw / 2, w * 0.75 - lw / 2]) for (let i = 0; i < 900; i++) { const v = 78 + r() * 22 | 0; g.fillStyle = `rgba(${v},${v - 4},${v - 8},${0.35 + r() * 0.5})`; g.fillRect(x - 2 + r() * (lw + 5), r() * h, 1 + r() * 2.5, 1 + r() * 4); }
    // 때운 금 (검은 타르): 가로·세로로 구불구불
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let k = 0; k < 19; k++) {
      const cross = r() < 0.65; let x = cross ? -4 : w * (0.1 + 0.8 * r()), y = r() * h; const pts = [[x, y]], n = cross ? 34 : 46;
      let v = 0;
      for (let i = 0; i < n; i++) { v = v * 0.72 + (r() - 0.5) * 7; if (cross) { x += (w + 8) / n; y += v; } else { x += v; y += 8 + r() * 4; } pts.push([x, y]); }
      wrapY(() => { g.strokeStyle = 'rgba(34,32,31,0.48)'; g.lineWidth = 1.0 + r() * 0.9; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); });
    }
    // 가장자리로 밀려온 모래
    for (const side of [0, 1]) {
      const q = g.createLinearGradient(side ? w : 0, 0, side ? w - 1.5 * ppm : 1.5 * ppm, 0); q.addColorStop(0, 'rgba(178,132,96,0.9)'); q.addColorStop(0.22, 'rgba(174,128,92,0.45)'); q.addColorStop(1, 'rgba(170,124,88,0)');
      g.fillStyle = q; g.fillRect(side ? w - 1.5 * ppm : 0, 0, 1.5 * ppm, h);
      for (let i = 0; i < 70; i++) { // 들쭉날쭉한 모래 혀
        const y = r() * h, d = (0.2 + r() * r() * 1.5) * ppm, rr = 10 + r() * 34, x = side ? w - d * 0.3 : d * 0.3;
        wrapY(() => { g.save(); g.translate(x, y); g.scale(d / rr, 1); const c = g.createRadialGradient(0, 0, 0, 0, 0, rr); c.addColorStop(0, 'rgba(180,134,98,0.6)'); c.addColorStop(1, 'rgba(180,134,98,0)'); g.fillStyle = c; g.fillRect(-rr, -rr, rr * 2, rr * 2); g.restore(); });
      }
      for (let i = 0; i < 2600; i++) { const d = r() * r() * 1.6 * ppm, v = r() * 30 - 12; g.fillStyle = `rgba(${178 + v | 0},${132 + v | 0},${97 + v | 0},0.7)`; g.fillRect(side ? w - d : d, r() * h, 1.3, 1.3); }
    }
  });
  const sh = (flip) => canvasTex(96, 480, (g, w, h) => {
    const r = rng(55);
    if (flip) { g.translate(w, 0); g.scale(-1, 1); }
    const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, '#a37a58'); q.addColorStop(0.35, '#a87d5a'); q.addColorStop(1, '#b08460'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) { // 잔돌 (그늘 + 밝은 윗면)
      const x = r() * w, y = r() * h, s = 0.8 + r() * r() * 3.4, v = r() * 70 - 35;
      g.fillStyle = 'rgba(70,42,28,0.35)'; g.fillRect(x + s * 0.3, y + s * 0.4, s, s * 0.8);
      g.fillStyle = `rgb(${166 + v | 0},${124 + v * 0.9 | 0},${92 + v * 0.8 | 0})`; g.fillRect(x, y, s, s * 0.8);
    }
  });
  yield; const left = sh(false); yield; return { road, len, left, right: sh(true) };
}

// 도로·갓길·가드레일·다리·출발선 묶음. mat(옵션) → 재질 (게임은 Lambert, 미리보기는 Standard)
export const buildRoad = (...a) => run(roadSteps(...a));
export function* roadSteps(tr, terrain, mat) {
  const group = new THREE.Group();
  const R = tr.roadHalf, W = tr.wallHalf;
  // 도로: 폭 × 24m 길이 한 장 (가장자리 흰 실선, 가운데 노란 실선, 차로 사이 흰 점선)
  const ppm = 384 / (2 * R);
  const road = canvasTex(384, Math.round(24 * ppm), (g, w, h) => {
    g.fillStyle = '#4a4d52'; g.fillRect(0, 0, w, h);
    const r = rng(7);
    for (let i = 0; i < 3750; i++) { // 살짝 얼룩 (속도감용)
      const v = 60 + r() * 30 | 0;
      g.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      g.fillRect(r() * w, r() * h, 2, 2);
    }
    g.fillStyle = '#e8e8e4';
    const lw = 0.18 * ppm, inset = 0.3 * ppm;
    g.fillRect(inset, 0, lw, h);
    g.fillRect(w - inset - lw, 0, lw, h);
    for (const c of [0.25, 0.75]) for (const y of [0, 0.5]) g.fillRect(c * w - lw / 2, (y + 0.08) * h, lw, h / 6); // (v0.210) 4m 긋고 8m 띄움
    g.fillStyle = '#d9b84a';
    g.fillRect(w / 2 - lw * 0.6, 0, lw * 1.2, h);
  });
  yield; const desertRoad = tr.desert ? yield* desertRoadTextures(R) : tr.winter ? yield* winterRoad(R, canvasTex, rng) : null; yield; // (v0.117 사막) 햇볕에 바랜 길 + 갓길 모래·자갈
  // (v0.074 점프대) 끊긴 자리엔 도로가 없음: 앞뒤 점이 다 도로인 칸만 (ribbon은 점이나 다음 점이 맞으면 그 점을 쓰니 틈 가장자리에서 딱 끝나게)
  const N0 = tr.count, solid = (i) => !tr.inGap || !tr.inGap(tr.s[i]);
  const paved = tr.gap ? (i) => solid(i) && solid((i - 1 + N0) % N0) : null;
  group.add(new THREE.Mesh(ribbon(tr, -R, R, 0.03, 0.03, desertRoad ? desertRoad.len : 24, paved), mat({ map: desertRoad ? desertRoad.road : road })));

  yield; // 갓길 (도로 끝 ~ 가드레일)
  const mShoulder = desertRoad ? mat({ map: desertRoad.left }) : mat({ color: 0x77786f }), mShoulderR = desertRoad ? mat({ map: desertRoad.right }) : mShoulder;
  const wd = tr.wide || null, sh0 = wd ? (i) => R + wd[i] : R, sh1 = wd ? (i) => W + 0.3 + wd[i] : W + 0.3;
  group.add(new THREE.Mesh(ribbon(tr, sh0, sh1, 0.02, 0.02, 10, paved), mShoulder));
  group.add(new THREE.Mesh(ribbon(tr, wd ? (i) => -sh1(i) : -W - 0.3, wd ? (i) => -sh0(i) : -R, 0.02, 0.02, 10, paved), mShoulderR));
  if (wd) { // (v0.143 얼음길) 넓은 얼음 판 + 양옆 눈 둔덕
    const on = (i) => tr.ice[i] > 0, iceMat = mat({ map: desertRoad.ice, roughness: 0.34 }); iceMat.envMapIntensity = 1.1;
    group.add(new THREE.Mesh(ribbon(tr, (i) => -R - wd[i], (i) => R + wd[i], 0.036, 0.036, desertRoad.iceLen, on), iceMat));
    { const f = iceMat.onBeforeCompile; iceMat.onBeforeCompile = (sh, r) => { f.call(iceMat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${SOFT_GLSL}`).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular = softSpec(reflectedLight.directSpecular);'); }; const k = iceMat.customProgramCacheKey.bind(iceMat); iceMat.customProgramCacheKey = () => `${k()}-ice`; }
    for (const s of [1, -1]) group.add(new THREE.Mesh(bankGeometry(tr, s, W, on), mat({ color: 0xd9e4f2, roughness: 0.9, side: THREE.DoubleSide })));
  }

  yield; // 갓길 끝 → 땅 비탈 (v0.040 맵 밖 운전): 도로 판이 땅보다 33cm 높아 맵 밖에서 보면 떠 있고 턱이 졌음 → 2.5m 비탈로 이음
  // (모양은 물리 js/terrain.js makeGround와 같음, 재질은 땅 재질이 있으면 그것 — 땅과 이어져 보이게)
  if (terrain && terrain.heightAt) group.userData.verge = vergeGeometry(tr, terrain);

  // 가드레일 (v0.027): 철제 W자 판 + 둥근 강관 기둥 — 찌그러지고 뚫림 (tr.rails 상태가 있을 때, env/railview.js)
  yield; const rails = new RailView(tr, mat, tr.rails || null, true); yield* rails.steps;
  group.add(rails.group);
  group.userData.railView = rails;

  yield; // 다리: 상판 두께 1.4m (옆면 + 밑면) + 기둥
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
  yield; const pillar = new THREE.BoxGeometry(1.6, 1, 1.6);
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
};

// AI 차 한 대 = 등급별 모양 (v0.029): three.js LOD가 그릴 때마다 카메라 거리로 하나만 보이게 함
class CarLOD extends THREE.LOD {
  constructor(models, levels) {
    super();
    this.rotation.order = 'YXZ'; // 방향(yaw) 다음 앞뒤 기울기(pitch)
    this.models = models;
    this.levelNames = levels;
    models.forEach((m) => this.addLevel(m, 0, 0.06));
  }
  setDistances(ds) { this.levels.forEach((l, i) => { l.distance = ds[i]; }); }
  setLivery(lv) { this.models[0].setLivery(lv); this.lv = lv; if (this.rider) this.rider.setColor(lv); } // 칠·유리·헬멧은 같이 씀
  setWheels(spin, steer) { for (const m of this.models) m.setWheels(spin, steer); if (this.rider && this.rider.visible) this.rider.inCar(steer || 0); }
  // (v0.095) 운전석 사람: 지붕에 맞게 조금 작게, 운전석 바닥 기준으로 줄임
  setRider(kit, lv) { if (!this.rider) { const r = this.rider = new Rider(kit); r.seat(CAR_SEAT.scale); this.add(r); } this.rider.setColor(lv || this.lv); }
  setLamps(a) { this.models[0].setLamps(a); } // 등 재질도 같이 씀
}

// 맵을 바꿔도 이어 쓰는 탈것 그물들
const KITS = { classic: ['classicKit', '_loadClassic', '_clsP'], horse: ['horseKit', '_loadHorse', '_hrsP'], bike: ['bikeKit', '_loadBike', '_bkP'], bit: ['bitKit', '_loadBit', '_btP'], rc: ['rcKit', '_loadRc', '_rcP'], runner: ['runKit', '_loadRunner', '_rnP'], sled: ['sledKit', '_loadSled', '_slP'] }; // 탈것 → 모양이 든 곳 · 받는 일 · 받는 중인 약속 (스포츠카는 세상과 같이 만듦)
const KEEP = ['riderKit', ...Object.values(KITS).map((k) => k[0])];
// root에 딸린 것을 모두 찾아 fn(것): 그물·재질·그림·그림판 (seen에 든 것은 안 들여다봄)
function eachGpu(root, seen, fn) {
  const st = [root];
  while (st.length) {
    const o = st.pop();
    if (!o || typeof o !== 'object' || seen.has(o) || ArrayBuffer.isView(o) || o.nodeType) continue;
    seen.add(o);
    if (o.isBufferGeometry || o.isMaterial || o.isTexture || o.isRenderTarget || o.isInstancedMesh) fn(o);
    if (o instanceof Map) st.push(...o.keys(), ...o.values()); else if (o instanceof Set) st.push(...o); else for (const k in o) st.push(o[k]);
  }
}

let CUR = null; // 지금 모듈 값들이 맞춰져 있는 세상 (World.use)
const UP_Y = new THREE.Vector3(0, 1, 0); // (성능 피드백) 매 프레임 새로 만들지 않게 — 바꾸지 말 것

const CAR_ORDER = ['high', 'mid', 'low', 'far'];
export const carLevels = (Q) => CAR_ORDER.slice(CAR_ORDER.indexOf(Q.base || Q.name)); // 이 등급에서 쓰는 차 모양들 (자세한 것부터)
export class World {
  // 세상 만들기: 한꺼번에(new World — 시험용) 또는 World.make로 잘게 나눠서 (화면이 멈추지 않게 단계마다 쉼)
  //   from: 이미 있는 세상 — 그림판(renderer)과 차·탈것 그물, 하늘 표는 나눠 씀. quiet: 화면에는 아직 안 나옴 (다른 맵을 보는 동안 뒤에서 만듦 → wake로 켬)
  constructor(canvas, track, o = {}) { if (!o.later) run(this._build(canvas, track, o)); }
  static async make(canvas, track, o, rest) {
    const w = new World(canvas, track, { ...o, later: true }), it = w._build(canvas, track, { ...o, later: true }); w.jobs = [];
    try {
      for (let got; ;) {
        if (w.renderer) w.use(); // (쉬는 동안 다른 세상이 그려졌을 수 있음)
        GLQ.on = true; GLQ.list = w.jobs; let r; try { r = it.next(got); } finally { GLQ.on = false; }
        if (r.done) { w.baked = w.jobs.slice(); return w; } got = null; if (r.value instanceof Promise) got = await r.value; else await rest(r.value); // (약속을 내놓으면 = 일꾼에게 맡긴 것 — 다 될 때까지 기다렸다가 돌려줌)
      }
    } catch (e) { w.dispose(); throw e; }
  }
  *_build(canvas, track, { from = null, quiet = false, later = false } = {}) {
    this.track = track; this._off = quiet; this._later = later; this.opponents = [];
    this.Q = pickQuality(); if (track.city) this.Q = CityWorld.tier(this.Q); if (track.block) this.Q = BlockWorld.tier(this.Q); // (도시: 해 그림자 없음 · 가는 네온이 안 깜빡이게 가장자리 다듬기)
    // (v0.044) 서킷: 바다 없는 들판 + 벽 안쪽 평평 (js/circuit.js), 해는 낮에 고정 (사용자 결정 '낮 고정')
    this.circuit = !!track.edge;
    this.desert = !!track.desert; // (v0.116) 사막 협곡: 바다·숲·풀 없음, 땅은 js/desert.js, 해는 한낮 → 노을 (사용자 결정)
    this.winter = !!track.winter; // (v0.143) 겨울 산장: 밝은 밤 (달을 해 자리에 고정)
    this.city = !!track.city; // 도시: 비 오는 밤 — 땅·길·건물·하늘 모두 js/env/cityworld.js
    this.block = !!track.block; // 네모 세상: 하늘·땅·길·물건 모두 js/env/blockworld.js
    if (later) { if (this.city) CityWorld.early(this.Q); else if (!this.desert && !this.winter && !this.block) soon('leaf', this.Q.trees.leafTex); }
    this._fix = this.circuit ? SUN_FIXED : this.winter ? WINTER.moon : this.city ? CityWorld.SUN : this.block ? BlockWorld.SUN : null; this._glow = null;
    const r = from ? from.renderer : new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.baseDpr = dprFor(this.Q, window.devicePixelRatio || 1, window.innerWidth, window.innerHeight); // (v0.175 픽셀 수 한계)
    if (!quiet) r.setPixelRatio(this.baseDpr);
    r.debug.checkShaderErrors = typeof navigator !== 'undefined' && !!navigator.webdriver; // (셰이더가 잘 만들어졌나 물어보면 그래픽 카드가 다 만들 때까지 멈춤 — 시험할 때만)
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1; // 노출은 후처리(번짐 전)에서
    this.renderer = r; this.use();

    const scene = new THREE.Scene();
    this.scene = scene;
    // (v0.202 빠르게) 차고에 있는 탈것들(감춰 두고 이번 판엔 안 쓰는 것, 물체의 3분의 2)은 뼈·바퀴 자리를 안 셈
    scene.updateMatrixWorld = () => { for (const o of scene.children) if (o.visible || o === this.meOut || this.opponents.includes(o)) o.updateMatrixWorld(true); };
    // 먼 산·바다까지 보이게 멀리 (가까운 쪽은 0.8m부터 — 깊이 정밀도)
    this.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.8, 160000);
    this.hFov = 90; // 가로 시야각 (임시값)

    // 하늘·해·구름 (조명용 큐브맵 포함)
    const Q = this.Q;
    this.shared = { uTime: { value: 0 } };
    yield 0.06;
    this.sky = new Sky(r, { envSize: Q.envSize, skySteps: Q.skySteps, cloudShadow: Q.cloudShadow, envStep: Q.envStep, pmremSize: Q.pmremSize, night: track.winter ? { ...NIGHT, aur: Q.name === 'min' ? 4 : Q.name === 'low' ? 6 : 10 } : null, share: from && from.sky });
    if (track.winter) { this.sky.uniforms.uGround.value.set(0.06, 0.09, 0.165); this.sky.uniforms.uSunR.value = 0.055; } // (v0.143 겨울: 눈밭에서 튀는 푸른 빛, 큰 보름달)
    scene.add(this.sky.dome);
    if (track.desert) { this.sky.uniforms.uGround.value.set(0.27, 0.125, 0.06); this.sky.uniforms.uLit.value = 1; } // (v0.116 사막: 차·그늘진 절벽에 비치는 땅도 붉은 모래빛, v0.117 조금 밝게 + 한낮 흰 구름)
    if (track.open) this.sky.uniforms.uGround.value.set(0.075, 0.105, 0.05); // (v0.104 서킷: 차에 비치는 땅이 해안의 누런 풀빛이라 차 가장자리에 노란 테가 보이던 것)
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    scene.add(this.sun, this.sun.target);
    // 해 그림자: 카메라 앞쪽 range m 사각형 (폰은 끔). 셰이더가 다시 만들어지지 않게 켠 채로 두고 밤엔 세기만 0
    if (Q.shadow) {
      const s = this.sun.shadow, R = Q.shadow.range;
      this.sun.castShadow = true;
      s.mapSize.set(Q.shadow.size, Q.shadow.size);
      Object.assign(s.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 1600 });
      s.camera.updateProjectionMatrix();
      s.bias = -0.0003;
      s.normalBias = 0.06;
      s.radius = 2.5;
    }

    yield 0.14;
    this.terrain = this.circuit ? buildCircuitTerrain(track, track.edge) : yield* terrainSteps(track, track.terrainOpts || {});
    yield 0.2;
    yield* this._buildLand();
    yield 0.32;
    yield* this._buildTrack();
    yield 0.5;
    yield* this._buildTrees();
    yield 0.66;
    yield* this._buildCar(from);
    yield 0.86;
    this.post = new Post(r, scene, this.camera, this.sky, {
      samples: Q.samples, fxaa: Q.fxaa, flat: true, meterMinY: 0.3, bloomDiv: Q.bloomDiv || 1, look: this.city ? 'CITY' : this.block ? 'BLOCK' : '', quick: !!Q.quick,
    });
    yield 0.9;
    this._buildNav();
    this.rigs = [{}]; this.rigIdx = 0; this.split = false; // (v0.042) 카메라·미니맵 묶음: 0 = 1P, 1 = 2P (한 화면 2인용)
    this.dyn = new DynRes(Q, () => this.resize(true), true, track.city ? 'city' : track.block ? 'block' : track.winter ? 'winter' : track.desert ? 'desert' : track.edge ? 'circuit' : 'coast');
    this.viewRoll = 0; // 폰 한 대 모드: 폰을 돌린 만큼 카메라를 같이 돌림 (rad)
    this.time = 0;
    this.tod = 0.47; // 하루 중 때 (0 늦은 오후 ~ 0.5 해가 수평선 ~ 1 푸른 저녁)
    this.lampAmt = 0;
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    // 부서짐 (v0.034): 조각·연기·불꽃 (조각 그물은 지금 등급의 차에서 잘라 옴)
    yield 0.94;
    const film = this.desert ? sandOnRoad(this.track) : null;
    this.wreck = new Wreck({ main: this.scene, kit: this.kit, track: this.track, sand: { k: Q.sand, wind: this.treeKit.uniforms.uWindDir.value, film: film && ((i) => film[i] || 0) } }); // (v0.118 모래 튐)
    this.armV = new ArmView(this.scene, Q.name); // (v0.245)
    this.ultV = ULT_VIEW.on ? new UltView(this.scene, Q) : null; if (this.ultV) this.wreck.icy = (i) => this.ultV.ice.at(i); // (필살기)
    yield 0.98;
    this.resize();
  }
  // 탈것 모양을 다 받고, 내가 탈 것을 종류마다 한 대씩 만들어 둠 (고르기 화면에서 넘기거나 출발할 때 멈칫하지 않게). first(지금 고른 것 · 다음 판에 나올 AI)부터, 하나마다 rest()로 쉼
  async loadKits(first, rest) {
    const at = (k) => (first.includes(k) ? first.indexOf(k) : first.length), L = Object.keys(KITS).sort((a, b) => at(a) - at(b));
    await this._loadRider(); for (const k of L) { await rest(); if (this.gone) return; await this[KITS[k][1]](); await rest(); if (this.gone) return; this._spare(k); }
  }
  _spare(kind) { const k = this._myKind, m = this.meOut; this._myKind = kind; this._meOutside(); this._myKind = k; if (m) this._meOutside(); else { this.meOut.visible = false; this.meOut = null; } }
  // ---- 그릴 준비를 조금씩 (js/warm.js prepare가 부름) ----
  meshes(roots) { const L = []; this.scene.updateMatrixWorld(); for (const g of roots) g.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine) && o.geometry) L.push(o); }); return L; }
  // (v0.212) 늦게 받아 오는 맵 소품(도시의 빛 그림 용·간판, 주유소 …)이 든 덩어리 · 그것들을 다음 한 장에서만 화면 밖이어도 그림 (그래픽 카드가 처음 그릴 때 걸리는 시간을 미리 치름)
  lateParts() { return [this.cityW && this.cityW.view.group, this.winterView && this.winterView.group, this.desertProps].filter(Boolean); }
  showOnce(roots) { this._once = this.meshes(roots).filter((o) => o.frustumCulled); }
  // 장면의 덩어리 하나(만들어 둔 탈것처럼 감춘 것이면 보이게 해서)만 그리는 시늉. 등이 든 덩어리는 늘 켜 둠 — 등 수가 바뀌면 다른 셰이더가 됨. 하늘·후처리는 안 건드림 (다른 화면을 그리는 중일 수 있어서)
  dryOnly(one) {
    const S = this.scene, L = S.children, v = L.map((o) => o.visible), r = this.renderer, lit = this._lit || (this._lit = new Map()), rt = r.getRenderTarget(), auto = S.matrixWorldAutoUpdate;
    for (const o of L) { if (!lit.has(o)) { let k = false; o.traverse((c) => { if (c.isLight) k = true; }); lit.set(o, k); } if (!lit.get(o)) o.visible = o === one; }
    if (one.userData.lv) one.visible = true; else if (!v[L.indexOf(one)]) one.visible = false;
    S.matrixWorldAutoUpdate = false;
    try { if (one.visible) { r.setRenderTarget(this.post.composer.readBuffer); r.render(S, this.camera); } } finally { r.setRenderTarget(rt); S.matrixWorldAutoUpdate = auto; L.forEach((o, i) => { o.visible = v[i]; }); }
  }
  // 그리는 시늉(js/warm.js dry)만 한 뒤: 하늘·눈 밝기를 처음부터 다시 (시늉이라 실제로는 안 그려졌으므로)
  fresh() { Object.assign(this.sky._env, { el: -999, time: -999, stage: -1 }); this.sky._view.h = -1; this._envJump = true; this.post.snap(); }

  // 그래픽이 꺼졌다 돌아온 뒤: 그물·그림은 three가 다시 올리지만 구워 둔 것(하늘 표·먼 나무·도시 둘레 비침)은 사라져서 다시 구움 — 안 하면 하늘과 그늘이 까맣게 됨
  async revive(draw) { CUR = null; this.use(); await rebake(this, draw); this.fresh(); }

  // 다른 맵으로 갈 때: 이 세상이 만든 그물·그림·그림판을 그래픽 카드에서 내림. 이어 쓸 것(그림판·탈것 그물·늘 같은 표 = _keep)은 남김
  dispose() {
    this.gone = true; if (!this.renderer) return; this.renderer.setRenderTarget(null); if (CUR === this) CUR = null;
    const skip = [this.renderer, this.track, window], kept = new Set(skip);
    for (const k of ['kit', '_lodKits', ...KEEP]) eachGpu(this[k], kept, () => {});
    eachGpu(this, kept, (o) => { if (!o._keep) o.dispose(); });
  }

  // 모듈에 하나씩만 있는 값들(해 자리·빛 셈·그림자 켜기 …)을 이 세상 것으로. 맵을 여러 개 만들어 두고 오가므로, 만드는 단계마다·그릴 때마다 확인
  use() {
    if (CUR === this) return; CUR = this;
    const Q = this.Q, tr = this.track, sm = this.renderer.shadowMap, draw = sm._draw || (sm._draw = sm.render.bind(sm));
    setGlow(this._glow); setCheapLight(!!Q.cheap, !!Q.cheapNature); // (v0.102 아주 낮음: 길·땅·나무의 빛을 간단히 — 재질을 만들기 전에)
    fixSun(this._fix); setDay(this.desert ? DESERT.sun : null); FOREST.texSize = Q.trees.forestTex;
    Verlet.over = (x, z, y) => { const O = tr.over; if (!O) return null; const q = tr.closest(x, -z, -1, y, OVQ); q.px = x; q.py = -z; return O.around(q, x, -z); };
    Verlet.floor = (x, z, y) => { const G = tr.ground; if (!G) return tr.groundAt ? tr.groundAt(x, -z) : tr.closest(x, -z, -1, y, OVQ).z; const q = G.near(x, -z, y, -1, OVQ); return Math.max(-0.9, G.at(x, -z, q, FLG, y).h); }; // (v0.249 튕겨 나간 사람의 바닥: 도로 · 갓길 · 땅, 바다는 조금 잠김)
    Verlet.walls = this.city ? (x, z, r, out) => (tr.obstacles ? tr.obstacles.near(x, -z, r, out) : out) : null;
    sm.enabled = !!Q.shadow; sm.type = THREE.PCFShadowMap;
    // (v0.177 빠르게, 모습 그대로) 그림자 지도엔 차를 그림자 한 칸(높음 7cm)보다 잔 데가 없는 단계(그물 5.5cm)로 그림. 화면에 보이는 차는 그대로 자세히
    //   (사용자 PC 인텔 HD 4600 1080p: 내 차 그림자만 1.9ms였음 — 삼각형 18만 3천 → 6만 2천)
    sm.render = !Q.shadow ? draw : (lights, sc, cam) => { const sw = this._shadowCars(); try { draw(lights, sc, cam); } finally { for (let i = 0; i < sw.length; i += 2) { sw[i].visible = true; sw[i + 1].visible = false; } sw.length = 0; } };
  }
  // 화면에 나옴 (from: 지금까지 보던 세상) · 쉼: 화면 크기만 한 그림판을 비움
  wake(from) {
    this._off = false; if (from && from !== this && !from.gone) { for (const k of KEEP) this[k] = this[k] || from[k]; if (!this.dyn.age) this.dyn.begin(from.dyn.i); }
    this.use(); this._buf = null; this.resize(); this.fresh();
  }
  sleep() { this._off = true; this._buf = null; this.post.setSize(4, 4); if (this.cityW) this.cityW.setSize(16, 16); const s = this.sun.shadow; if (s.map) { s.map.dispose(); s.map = null; } }

  // 새 판: 길에 떨어진 조각·연기 치움 (차 모습은 각 차 손상이 처음으로 돌아갈 때 같이)
  clearWreck() { this.wreck.clear(); this.armV.clear(); if (this.ultV) this.ultV.clear(); }

  // (v0.071 처음 화면은 노을) 서킷은 '낮 고정'이라 처음 화면 동안만 해를 풀어 노을로, 나가면 다시 낮
  lobbySun(on) {
    this.lampsOff = on; // (처음 화면은 헤드라이트도 끔)
    if (!this.circuit || this._lobbySun === on) return;
    this._lobbySun = on;
    fixSun(this._fix = on ? null : SUN_FIXED);
    this.post.snap();
  }

  // 하루 중 때 (0~1). jump: 크게 바뀌었으면 노출을 바로 맞춤
  setTime(t, jump = false) {
    if (this.debugTod != null) t = this.debugTod; // 자동 테스트·스크린샷용
    this.tod = Math.max(0, Math.min(1, t));
    if (jump) { this.post.snap(); this._envJump = true; } // (하늘 반사 그림도 다음 프레임에 바로 — 예전엔 몇 프레임 동안 앞 장면의 노을빛이 바다에 남았음)
  }

  // AI 차 (v0.023: 새 차, 색·번호만 다르게 — LIVERIES 1번부터). 한 번 만들어 두고 n대만 보임
  // v0.029: 차마다 등급별 모양을 두고 그릴 때마다 카메라 거리로 하나만 그림 (CarLOD) — 그물 한 칸이 1.5픽셀 밑일 때만 단순하게
  // (v0.080) kinds: 차마다 'sport' | 'classic' — 클래식 모양을 아직 못 불러왔으면 스포츠카로 그렸다가, 불러오면 바꿈 (_classicReady)
  setOpponents(n, liveries = null, kinds = null) {
    this._oppPool = this._oppPool || [];
    this._clsPool = this._clsPool || [];
    this._hrsPool = this._hrsPool || []; // (v0.095 말)
    this._rcPool = this._rcPool || []; // (v0.131 RC카)
    this._rnPool = this._rnPool || []; // (v0.133 마라토너)
    this._slPool = this._slPool || []; // (v0.142 썰매)
    this._bkPool = this._bkPool || []; // (오토바이)
    this._btPool = this._btPool || []; // (v0.163 8비트)
    this._opp = { n, liveries, kinds };
    if (this._swA) for (const x of this._swA) if (x && x.g) x.g.scale.setScalar(1); // (v0.153 자리 뺏기 움직임은 새 판에서 지움)
    this._swA = []; this._swPrev = [];
    while (this._oppPool.length < n) {
      const k = this._oppPool.length;
      this._oppPool.push(this._carOutside(LIVERIES[1 + (k % (LIVERIES.length - 1))]));
    }
    this._meOutside(); // 내 차 — 레이스 시작할 때 미리
    const kit = this.classicKit;
    this.opponents = [];
    for (let k = 0; k < n; k++) {
      const cls = !!kit && !!kinds && kinds[k] === 'classic';
      if (cls && !this._clsPool[k]) this._clsPool[k] = this._classicOutside(kit, LIVERIES[1 + (k % (LIVERIES.length - 1))]);
      const hrs = !!this.horseKit && !!kinds && kinds[k] === 'horse';
      if (hrs && !this._hrsPool[k]) this._hrsPool[k] = this._horseOutside(this.horseKit, LIVERIES[1 + (k % (LIVERIES.length - 1))]);
      const rc = !!this.rcKit && !!kinds && kinds[k] === 'rc';
      if (rc && !this._rcPool[k]) this._rcPool[k] = this._classicOutside(this.rcKit, LIVERIES[1 + (k % (LIVERIES.length - 1))], RcCar);
      const rn = !!this.runKit && !!kinds && kinds[k] === 'runner';
      if (rn && !this._rnPool[k]) this._rnPool[k] = this._classicOutside(this.runKit, LIVERIES[1 + (k % (LIVERIES.length - 1))], RunnerCar);
      const sl = !!this.sledKit && !!kinds && kinds[k] === 'sled';
      if (sl && !this._slPool[k]) this._slPool[k] = this._classicOutside(this.sledKit, LIVERIES[1 + (k % (LIVERIES.length - 1))], SledCar);
      const bk = !!this.bikeKit && !!kinds && kinds[k] === 'bike';
      if (bk && !this._bkPool[k]) this._bkPool[k] = this._classicOutside(this.bikeKit, LIVERIES[1 + (k % (LIVERIES.length - 1))], BikeCar);
      const bt = !!this.bitKit && !!kinds && kinds[k] === 'bit';
      if (bt && !this._btPool[k]) this._btPool[k] = this._classicOutside(this.bitKit, LIVERIES[1 + (k % (LIVERIES.length - 1))], BitCar);
      this.opponents.push(bt ? this._btPool[k] : bk ? this._bkPool[k] : sl ? this._slPool[k] : rn ? this._rnPool[k] : rc ? this._rcPool[k] : hrs ? this._hrsPool[k] : cls ? this._clsPool[k] : this._oppPool[k]);
    }
    for (const g of [...this._oppPool, ...this._clsPool, ...this._hrsPool, ...this._rcPool, ...this._rnPool, ...this._slPool, ...this._bkPool, ...this._btPool]) if (g) g.visible = this.opponents.includes(g);
    // 색·번호 (v0.033 온라인: 사람·AI마다 자리 색) — 주면 그걸로, 안 주면 처음 정한 대로
    if (liveries) this.opponents.forEach((g, k) => { if (liveries[k] && g.userData.lv !== liveries[k]) { g.setLivery(liveries[k]); g.userData.lv = liveries[k]; g.userData.look.color = new THREE.Color(liveries[k].base).toArray(); } });
    if (kinds) for (const k of this.missing(kinds)) this[KITS[k][1]](); // (v0.215 아직 없는 모양은 바로 받기 시작 — 오면 _classicReady가 이 함수를 다시 부름)
  }

  // 바깥에서 보는 차 한 대 (AI 차·내 차 바깥 모습): 등급별 모양 + 부서진 모습
  _carOutside(lv) {
    const kits = this._lodKits || (this._lodKits = run(this._makeLodKits()));
    const models = [];
    for (const kit of kits) models.push(kit.create({ livery: lv, share: models[0] || null }));
    const g = new CarLOD(models, kits.map((kt) => kt.level));
    rigidSkin(g); // (v0.139 사람을 태우기 전에)
    g.setLivery(lv); g.userData.lv = lv;
    if (this.riderKit) g.setRider(this.riderKit, lv); // (v0.095)
    fillLight(g); // (v0.251)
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
  _horseOutside(kit, lv) { return this._classicOutside(kit, lv, HorseCar); } // (v0.095) 말 한 마리
  _classicOutside(kit, lv, Kind = ClassicCar) {
    const g = new Kind(kit); rigidSkin(g);
    g.setLivery(lv); g.userData.lv = lv;
    if (this.riderKit && g.setRider) g.setRider(this.riderKit, lv);
    fillLight(g, Kind === BitCar ? 0.3 : 1); // (v0.251 8비트는 원래 밝음)
    g.setLodK(this._lodK || 1000);
    g.userData.spin = 0;
    g.visible = false;
    this.scene.add(g);
    return g;
  }
  _warm() { if (this._warmed) return; this._warmed = true; this.wreck.warm((this._meSport || (this._meSport = this._carOutside(this._myLv))).models[0].paint); if (this.cityW) this.cityW.view.life.brk.warm(); if (this.ultV) this.ultV.warm(); }
  // (v0.161 사용자 "맵 바꾸고 시작할 때 … 좀 늦게 불러와지는 버그") 맵을 바꿔 바로 출발할 때: 이번 판에 나올 탈것(kinds)·사람·맵 소품을 바로 받고, 다 오면 끝나는 약속
  //   (예전엔 첫 화면 뒤 1~4초에 하나씩 받아서, 출발하고도 오토바이·썰매가 늦게 나타났음)
  readyFor(kinds) {
    this._warm();
    return Promise.all([this._loadRider(), ...this.missing(kinds).map((k) => this[KITS[k][1]]()), this.propsReady()]);
  }
  missing(kinds) { return [...new Set(kinds)].filter((k) => KITS[k] && !this[KITS[k][0]]); } // 아직 모양이 없는 탈것
  coming(kind) { const K = KITS[kind]; return !!K && !this[K[0]] && !!this[K[2]]; } // 지금 받는 중 (못 받으면 약속이 지워짐)
  propsReady() { return Promise.all([this.desertTex && this.desertTex.ready, this.desertProps && this.desertProps.userData.ready, this.winterView && this.winterView.ready, this.ultV && this.ultV.ready, this.cityW && this.cityW.ready]); } // 맵 소품 (주유소·선인장 / 집·교회)
  _loadRider() { return this._rdrP || this._loadHorse() && this._rdrP; }
  _loadHorse() {
    if (!this._rdrP) this._rdrP = loadRiderKit().then((kit) => { this.riderKit = kit; for (const g of [...(this._oppPool || []), ...(this._hrsPool || []), ...(this._rcPool || []), ...(this._slPool || []), ...(this._bkPool || []), this._meSport, this._meHrs, this._meRc, this._meSl, this._meBk]) if (g) g.setRider(kit, g.userData.lv); }).catch((e) => { this._rdrP = null; console.warn('사람 모양을 못 불러옴', e); });
    return this._hrsP || (this._hrsP = loadHorseKit().then((kit) => { this.horseKit = kit; this._classicReady(); return kit; }).catch((e) => { this._hrsP = null; console.warn('말 모양을 못 불러옴', e); }));
  }
  _loadClassic() {
    return this._clsP || (this._clsP = loadClassicKit().then((kit) => { this.classicKit = kit; this._classicReady(); return kit; }).catch((e) => { this._clsP = null; console.warn('클래식 모양을 못 불러옴', e); }));
  }
  _loadRc() {
    return this._rcP || (this._rcP = loadRcKit().then((kit) => { this.rcKit = kit; this._classicReady(); return kit; }).catch((e) => { this._rcP = null; console.warn('RC카 모양을 못 불러옴', e); }));
  }
  _loadSled() {
    return this._slP || (this._slP = loadSledKit().then((kit) => { this.sledKit = kit; this._classicReady(); return kit; }).catch((e) => { this._slP = null; console.warn('썰매 모양을 못 불러옴', e); }));
  }
  _loadBike() {
    return this._bkP || (this._bkP = loadBikeKit().then((kit) => { this.bikeKit = kit; this._classicReady(); return kit; }).catch((e) => { this._bkP = null; console.warn('오토바이 모양을 못 불러옴', e); }));
  }
  _loadBit() {
    return this._btP || (this._btP = loadBitKit().then((kit) => { this.bitKit = kit; this._classicReady(); return kit; }).catch((e) => console.warn('8비트 모양을 못 만듦', e)));
  }
  _loadRunner() {
    return this._rnP || (this._rnP = loadRunnerKit().then((kit) => { this.runKit = kit; this._classicReady(); return kit; }).catch((e) => { this._rnP = null; console.warn('마라토너 모양을 못 불러옴', e); }));
  }
  // (v0.131) RC카를 조종하는 레이서: 출발선 조금 앞 길가에 서서 제 RC카를 봄. cars: 이번 프레임의 [그림, 보이는 상태] (내 차 먼저)
  // (v0.160 사용자 요청 "칠 수 있게" · 결정 '도로 안쪽 길가') 가드레일 안쪽 (js/rc/owner.js). 치이면(v.own) 튕겨 나갔다 일어나 조종기를 주움 (js/rc/operator.js FALL)
  _operators(cars, dt, show) {
    const L = this._ops || (this._ops = []), tr = this.track, on = !this.pick && !show && !!this.riderKit, used = this._opU || (this._opU = new Set());
    let n = 0; used.clear();
    if (on) for (const [g, v] of cars) {
      if (!g || !g.rc || !v) continue;
      const slot = v.ownS ?? n; n++; used.add(slot);
      let o = L[slot];
      if (!o) { o = L[slot] = new Operator(this.riderKit); this.scene.add(o); }
      if (o.lv !== g.userData.lv) { o.lv = g.userData.lv; o.setColor(o.lv); }
      const p = ownerSpot(tr, slot, this._opP || (this._opP = {}));
      if (o.at !== p.i || o.tr !== tr) {
        o.at = p.i; o.tr = tr; o.gx = p.x; o.gy = p.y; o.home.set(p.x, p.z, -p.y); o.position.copy(o.home); o.fall = null;
        (o.tan || (o.tan = new THREE.Vector3())).set(tr.tx[p.i], 0, -tr.ty[p.i]); (o.road || (o.road = new THREE.Vector3())).set(tr.ty[p.i] * p.side, 0, tr.tx[p.i] * p.side); o.slope = tr.gz ? tr.gz[p.i] : 0; // tan 길을 따라 앞 · road 길 쪽
      }
      if (v.own && !o.ownWas) { // 치임: 친 차가 가던 쪽(길을 따라)으로 날아감
        const V = v.ownV || [tr.tx[p.i] * 14, tr.ty[p.i] * 14], sp = Math.hypot(V[0], V[1]), sg = V[0] * tr.tx[p.i] + V[1] * tr.ty[p.i] < 0 ? -1 : 1, sm = this.wreck.fx.main.smoke;
        o.knock((this._opD || (this._opD = new THREE.Vector3())).copy(o.tan).multiplyScalar(sg), sp, o.slope * sg); o.camS = o.fall.L + OWN_CAM.near;
        for (let i = 0; i < 12; i++) { const a = Math.random() * 2 * PI, q = 0.5 + Math.random() * 1.6; sm.emit(o.home.x, o.home.y + 0.2 + Math.random() * 0.8, o.home.z, o.fall.dir.x * 3 + Math.cos(a) * q, 0.5 + Math.random(), o.fall.dir.z * 3 + Math.sin(a) * q, 0.5 + Math.random() * 0.5, 0.35, 1.6 + Math.random(), 0.5, 0.48, 0.44, 0.35); }
      }
      o.ownWas = !!v.own;
      const c = this.camera.getWorldPosition(this._opC || (this._opC = new THREE.Vector3()));
      let far = v.ownCam ? 0 : c.distanceToSquared(o.position);
      if (this.split && far > 0) for (const R of this.rigs) if (R && R.camera && R.camera !== this.camera) far = Math.min(far, R.camera.getWorldPosition(this._opC2 || (this._opC2 = new THREE.Vector3())).distanceToSquared(o.position)); // (v0.191 2인용: 2P 카메라 가까이도 보이게 — 예전엔 1P 카메라로만 정해서 2P 화면에선 사라짐)
      o.visible = far < 220 * 220;
      if (!o.visible && !o.fall) continue;
      o.far(far > 900);
      // 게임 좌표 각 → 그림 (앞 = −z): 몸은 차 쪽으로 천천히, 고개는 바로
      const dx = v.x - o.gx, dy = v.y - o.gy, want = Math.atan2(dy, dx) - PI / 2, wr = (a) => a - Math.round(a / (2 * PI)) * 2 * PI;
      const D = Math.hypot(dx, dy), near = Math.max(0, 1 - D / 14), act = { steer: v.delta || 0, gas: v.inGas || 0, look: 0, down: 0.08 + 0.75 * near, press: v.big ? 1 : 0 };
      if (o.fall && o.fallTick(dt, act)) continue;
      if (o.yaw === undefined) o.yaw = want; o.yaw += wr(want - o.yaw) * (1 - Math.exp(-dt * 2.5));
      o.rotation.y = o.yaw; act.look = wr(want - o.yaw);
      o.tick(dt, act);
    }
    L.forEach((o, k) => { if (!used.has(k)) { o.visible = false; o.fall = null; o.ownWas = false; o.position.copy(o.home); } });
  }
  // (v0.160 사용자 결정 "조종자 시점으로 잠깐 감, 5초동안 일어나는 거 봐야함") 치인 사람 앞쪽 길가에서 그 사람을 따라 봄 (차에 붙은 카메라 자리로 바꿔 넣음)
  _ownCam(slot, dt) {
    const o = this._ops && this._ops[slot], f = o && o.fall, C = OWN_CAM;
    if (!o || !o.dirC && !f) return false;
    const dir = o.dirC || (o.dirC = new THREE.Vector3()); if (f) dir.copy(f.dir);
    const fa = (o.focus.x - o.home.x) * dir.x + (o.focus.z - o.home.z) * dir.z;
    o.camS += (Math.max(fa + C.near, C.near) - o.camS) * (1 - Math.exp(-dt * C.follow));
    const wp = (this._jcP || (this._jcP = new THREE.Vector3())).copy(o.home).addScaledVector(dir, o.camS).addScaledVector(o.road, C.side); wp.y = Math.max(o.home.y + o.camS * dir.dot(o.tan) * o.slope, this.terrain.heightAt(wp.x, -wp.z)) + C.h;
    const qw = (this._jcQ || (this._jcQ = new THREE.Quaternion())).setFromRotationMatrix((this._jcM || (this._jcM = new THREE.Matrix4())).lookAt(wp, o.focus, this.cam.up));
    this.car.updateMatrixWorld(true);
    this.cam.quaternion.copy(this.car.getWorldQuaternion(this._jcQ2 || (this._jcQ2 = new THREE.Quaternion())).invert().multiply(qw));
    this.cam.position.copy(this.car.worldToLocal(wp)); this._camLift = 0;
    return true;
  }
  // (v0.242) 머리 위 것에 부딪힘 (js/over.js): 신호판이면 전기 불꽃과 깨진 조각, 천장·문이면 돌가루와 먼지. a = { o 부딪힌 것, dv 세기 m/s, x, y, z }, c 부딪힌 탈것
  overHit(a, c) {
    const F = this.wreck.fx.main, R = Math.random, k = Math.min(1, a.dv / 12), lamp = a.o.kg > 0, vx = (c.u || 0) * Math.cos(c.heading) * 0.3, vy = (c.u || 0) * Math.sin(c.heading) * 0.3, x = a.x, y = a.z, z = -a.y, G = -1e9;
    if (lamp) for (let i = 0; i < 10 + 26 * k; i++) { const t = 2 * PI * R(), o = 1.5 + 5 * R(), hot = R(); F.spark.emit(x, y + 0.2 * R(), z, vx + Math.cos(t) * o, 0.5 + 4 * R(), -vy + Math.sin(t) * o, 0.35 + 0.6 * R(), 0.05 + 0.03 * R(), 0.015, 5 + 3 * hot, 2.4 + 2 * hot, 0.7 + 1.6 * hot, 1, 1, G); }
    const n = lamp ? 6 + 12 * k : 10 + 22 * k, C = lamp ? [0.02, 0.02, 0.024] : a.o.id === 'tunnel' ? [0.32, 0.34, 0.42] : [0.6, 0.6, 0.58];
    for (let i = 0; i < n; i++) { const t = 2 * PI * R(), o = 0.6 + 2.6 * R(), q = 0.8 + 0.4 * R(); F.dirt.emit(x + (R() - 0.5) * 0.8, y, z + (R() - 0.5) * 0.8, vx * (0.6 + R()) + Math.cos(t) * o, R() * 2 - 0.4, -vy * (0.6 + R()) + Math.sin(t) * o, 0.8 + 0.7 * R(), 0.035 + 0.06 * R(), 0.03, C[0] * q, C[1] * q, C[2] * q, 1, 1, c.z); }
    if (!lamp) for (let i = 0; i < 5 + 9 * k; i++) { const t = 2 * PI * R(), o = 0.5 + 1.8 * R(); F.smoke.emit(x, y - 0.15, z, vx * 0.7 + Math.cos(t) * o, -0.4 - 0.8 * R(), -vy * 0.7 + Math.sin(t) * o, 0.6 + 0.6 * R(), 0.3, 1.5 + R(), C[0] * 1.3, C[1] * 1.3, C[2] * 1.3, 0.28, 0.03); }
  }
  // (v0.143) 눈사람이 부서짐: 눈덩이와 눈가루가 차가 가던 쪽으로 튐 + 모자·목도리·당근 조각
  snowPuff(s, c) {
    const sm = this.wreck.fx.main.smoke, d = this.wreck.fx.main.dirt, vx = (c.u || 0) * Math.cos(c.heading), vy = (c.u || 0) * Math.sin(c.heading), R = Math.random, H = s.h;
    for (let i = 0; i < 46; i++) { const a = R() * 2 * PI, o = 1 + R() * 3.4, h = R() * H, r = 0.3 * R(); d.emit(s.x + Math.cos(a) * r, s.z + h, -(s.y + Math.sin(a) * r), vx * (0.35 + 0.5 * R()) + Math.cos(a) * o, 1.5 + R() * 4.2, -(vy * (0.35 + 0.5 * R()) + Math.sin(a) * o), 0.7 + R() * 0.8, 0.05 + 0.13 * R(), 0.04, 0.82, 0.88, 0.97, 1, 1, s.z); }
    for (const [col, n] of [[[0.45, 0.02, 0.03], 9], [[0.02, 0.02, 0.025], 8], [[0.75, 0.22, 0.02], 3]]) for (let i = 0; i < n; i++) { const a = R() * 2 * PI, o = 1 + R() * 2.5; d.emit(s.x, s.z + H * (0.65 + 0.3 * R()), -s.y, vx * 0.6 + Math.cos(a) * o, 3 + R() * 4, -(vy * 0.6 + Math.sin(a) * o), 0.9 + R() * 0.8, 0.07 + 0.06 * R(), 0.06, ...col, 1, 1, s.z); }
    for (let i = 0; i < 16; i++) { const a = R() * 2 * PI, o = 0.6 + R() * 2; sm.emit(s.x + Math.cos(a) * 0.3, s.z + R() * H, -(s.y + Math.sin(a) * 0.3), vx * 0.3 + Math.cos(a) * o, 0.4 + R() * 1.2, -(vy * 0.3 + Math.sin(a) * o), 0.7 + R() * 0.7, 0.5, 2 + R() * 1.2, 0.86, 0.91, 0.98, 0.5, 0); }
  }
  oppLv(lv) { const i = LIVERIES.indexOf(lv); return LIVERIES[(i + 1) % LIVERIES.length]; } // (고르기 무대: 다른 색 하나)
  zap(x, y, z, color, max) { (this.rcWave || (this.rcWave = new RcWave(this.scene))).add(x, y, z, color, max, 0.9); } // (고르기 무대)
  // (v0.135) 거대화: 커지는 순간 고리와 흙먼지 · (v0.133) 러너스 하이 불티
  _skillFx(list, dt) {
    const W = this.rcWave || (this.rcWave = new RcWave(this.scene)), sp = this.wreck.fx.main.spark;
    for (const [g, v] of list) {
      if (!g || !v) continue;
      const u = g.userData;
      if (g.rc && !!v.big !== !!u.bigWas) {
        u.bigWas = !!v.big; if (v.big) W.add(v.x, v.z, -v.y, u.lv ? u.lv.base : '#ffffff', 11);
        const sm = this.wreck.fx.main.smoke, c = Math.cos(v.heading) * v.u, s = Math.sin(v.heading) * v.u;
        for (let i = 0; i < 26; i++) { const a = Math.random() * 2 * PI, o = 3 + Math.random() * 4, r = v.big ? 0.5 : 1.8, j = 0.72 + Math.random() * 0.2; sm.emit(v.x + Math.cos(a) * r, v.z + 0.25, -(v.y + Math.sin(a) * r), c * 0.8 + Math.cos(a) * o, 0.4 + Math.random() * 1.4, -(s * 0.8 + Math.sin(a) * o), 0.7 + Math.random() * 0.6, 0.5, 2 + Math.random(), j, j, j, 0.22, -0.02); }
      }
      if (g.sled && !v.gone) { // (v0.142) 하늘을 나는 썰매: 날 밑으로 금빛·하얀 별가루, 떠오를 때 고리
        const on = v.sky > 0.02; if (on && !u.skyWas) W.add(v.x, v.z, -v.y, '#ffe9a8', 9); u.skyWas = on;
        u.skA = (u.skA || 0) + (v.sky || 0) * ((this.Q.base || this.Q.name) === 'high' ? 110 : 60) * dt; const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
        while (u.skA >= 1) { u.skA -= 1; const sl = Math.random() < 0.65, f = sl ? (v.tdx ?? -3.3) + 1.5 - Math.random() * 3 : 1.1 - Math.random() * 2.2, s = (sl ? v.tdy || 0 : 0) + (Math.random() - 0.5) * 1.5, w = Math.random() < 0.45; // (v0.149 썰매는 줄 끝에서 따로)
          sp.emit(v.x + ch * f - sh * s, v.z + 0.1 + Math.random() * 0.5, -(v.y + sh * f + ch * s), (v.u || 0) * ch * 0.35 + (Math.random() - 0.5), -0.4 + Math.random(), -(v.u || 0) * sh * 0.35 + (Math.random() - 0.5), 0.6 + Math.random() * 0.7, 0.06, 0.015, ...(w ? [4, 4.4, 5] : [6, 4, 1.2]), 1, 0.12); }
      }
      if (v.high > 0.15 && g.runner && !v.down && !v.ride && Math.abs(v.u) > 12 && !v.gone) { // (v0.133) 러너스 하이: 발 뒤로 금빛 불티 (찰수록 많이)
        u.hiA = (u.hiA || 0) + 42 * v.high * v.high * dt; const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
        while (u.hiA >= 1) { u.hiA -= 1; const k = 0.7 + Math.random() * 0.6, s = (Math.random() - 0.5) * 0.3, o = Math.random();
          sp.emit(v.x - sh * s - ch * 0.3 * o, v.z + 0.1 + Math.random() * 0.35, -(v.y + ch * s - sh * 0.3 * o), v.u * ch * 0.72 + (Math.random() - 0.5), 0.5 + Math.random() * 1.4, -v.u * sh * 0.72 + (Math.random() - 0.5), 0.3 + Math.random() * 0.3, 0.05, 0.012, 5 * k, 3.2 * k, 0.7 * k, 1, 0.25, v.z); }
      }
    }
    W.update(dt);
  }
  // 클래식 모양을 다 불러옴: 지금 레이스의 클래식 차를 바꿔 그림
  _classicReady() {
    if (this.gone) return;
    this.armV.warm = 4;
    if (this._opp) this.setOpponents(this._opp.n, this._opp.liveries, this._opp.kinds);
    if (this.meOut) this._meOutside();
    if (this._ghKind && !this.ghost) this.setGhost(this._ghKind);
  }

  // (v0.103) 유령 차: 내 가장 빠른 바퀴를 그대로 달리는 반투명한 탈것 (kind 없으면 뺌). 탈것마다 하나씩 만들어 두고 다시 씀
  setGhost(kind) {
    if (this.ghost) this.ghost.visible = false;
    this.ghost = null; this._ghKind = kind || null;
    if (!kind || (kind === 'classic' && !this.classicKit) || (kind === 'horse' && !this.horseKit) || (kind === 'rc' && !this.rcKit) || (kind === 'runner' && !this.runKit) || (kind === 'sled' && !this.sledKit) || (kind === 'bike' && !this.bikeKit) || (kind === 'bit' && !this.bitKit)) return; // (모양을 다 불러오면 _classicReady가 다시 부름)
    const P = this._ghPool || (this._ghPool = {}), M = this._ghMat || (this._ghMat = makeGhostMaterials(this.post));
    this.ghost = P[kind] || (P[kind] = ghostify(kind === 'bit' ? this._classicOutside(this.bitKit, LIVERIES[0], BitCar) : kind === 'bike' ? this._classicOutside(this.bikeKit, LIVERIES[0], BikeCar) : kind === 'sled' ? this._classicOutside(this.sledKit, LIVERIES[0], SledCar) : kind === 'runner' ? this._classicOutside(this.runKit, LIVERIES[0], RunnerCar) : kind === 'rc' ? this._classicOutside(this.rcKit, LIVERIES[0], RcCar) : kind === 'horse' ? this._horseOutside(this.horseKit, LIVERIES[0]) : kind === 'classic' ? this._classicOutside(this.classicKit, LIVERIES[0]) : this._carOutside(LIVERIES[0]), M));
  }
  // v: 유령의 지금 모습 (없으면 숨김), near: 내 차 자리
  _ghost(v, dt, near) {
    const g = this.ghost;
    if (!g) return;
    let a = 0;
    if (v) {
      const F = GHOST_LOOK.fade, c = this.camera.getWorldPosition(this._ghC || (this._ghC = new THREE.Vector3()));
      const d = Math.min(Math.hypot(v.x - near.x, v.y - near.y, v.z - near.z), Math.hypot(v.x - c.x, v.z + 1 - c.y, -v.y - c.z)), k = Math.min(1, Math.max(0, (d - F[0]) / (F[1] - F[0])));
      a = k * k * (3 - 2 * k);
    }
    g.visible = a > 0.02;
    if (!v) return;
    this._ghMat.uniforms.uA.value = a;
    g.position.set(v.x, v.z + (g.rc || g.bike || g.bit ? 0.006 : 0.03), -v.y);
    g.rotation.set(v.pitch, v.heading - PI / 2, v.roll || 0);
    g.userData.spin += ((v.u || 0) / 0.33) * dt;
    g.setWheels(g.userData.spin, v.delta || 0);
    if (g.classic || g.horse || g.rc || g.runner || g.sled || g.bike || g.bit) g.drive(v, dt, this.time);
    if (g.userData.look.steps) g.userData.look.steps.length = 0; // (먼지·발굽 소리는 안 냄)
  }

  // (v0.150 자리 뺏기) 이번 프레임에 그릴 모습: [내 자리, 남의 차들…] — 뺏은 쪽은 뺏긴 차 모습(sw−1 자리 것), 끌려난 쪽(sw −1)은 제 색 레이서.
  //   바뀐 게 없고 움직임(_swA)도 없으면 null (그대로). 안 쓰는 모습은 숨김
  // (v0.153 사용자 요청 "애니매이션 같은 거도 넣고 당하는 사람 마라톤 복장 말고 레이서 복장으로") 바뀌는 순간 움직임:
  //   뺏을 때 — 마라토너가 제자리에서 탈것 운전석으로 뛰어듦(SWA.leap초) · 레이서는 운전석에서 옆으로 끌려 나와 나뒹굶 · 운전석 사람은 마라토너 색
  //   끝날 때 — 레이서가 제 탈것으로 뛰어오름 · 둘 다 고리와 먼지
  // (v0.176 사용자 결정 '새 차가 와서 태움') 시간이 다 되면 뺏어 간 탈것은 그 자리에서 부서지고(말·루돌프는 먼지를 일으키며 달아남), sw −2 동안 새 탈것이 뒤에서 달려와 옆에 붙음 → 레이서가 뛰어오름
  _swapDraw(mo, meV, others, dt = 0, shared = true) {
    const base = [mo, ...this.opponents], V = [meV, ...others], n = V.length;
    const P = this._swPrev || (this._swPrev = []), An = this._swA || (this._swA = []), A = this._swRn || (this._swRn = []), Cm = this._swC || (this._swC = []), Sd = this._swS || (this._swS = []), Ht = this._swH || (this._swH = []);
    let any = false, ch = null;
    for (let j = 0; j < n; j++) {
      const s = V[j] ? Math.round(V[j].sw || 0) : 0, was = P[j] || 0;
      if (s) any = true;
      if (shared && s !== was) (ch || (ch = [])).push([j, was, s]);
      if (shared) { P[j] = s; if (s > 0 && was === s) { Ht[j] = (Ht[j] || 0) + dt; if (Ht[j] > STEAL.dur - SWA.warn && base[s - 1]) this._swSmoke(base[s - 1], V[j], dt, (Ht[j] - STEAL.dur + SWA.warn) / SWA.warn); } else Ht[j] = 0; }
    }
    if (ch) { ch.sort((a, b) => (b[1] > 0) - (a[1] > 0)); for (const [j, was, s] of ch) this._swChange(j, was, s, base, V); } // (뺏은 쪽 끝을 먼저: 탈것이 아직 그 자리에 있을 때 부서지게)
    if (shared) { for (let j = 0; j < Sd.length; j++) if (Sd[j] && (Sd[j].t += dt) > SWA.slide) Sd[j] = null; for (let j = 0; j < Cm.length; j++) if (Cm[j]) { if (Math.round((V[j] && V[j].sw) || 0) !== -2) Cm[j] = null; else Cm[j].t += dt; } }
    if (shared) P.length = n; // (자리 수가 줄면 남은 기록은 버림 — 다음 판에 '끝남'으로 보이지 않게)
    if (shared) for (let j = 0; j < An.length; j++) { const a = An[j]; if (a) { a.t += dt; if (a.t > SWA.leap + 0.05) { An[j] = null; if (a.k !== 'out') this._swLand(a); } } }
    const anim = An.some((a) => a) || Cm.some((a) => a) || Sd.some((a) => a);
    if (!any && !anim) { if (this._swOn) { this._swOn = false; for (const g of A) if (g) g.visible = false; } return null; }
    this._swOn = true;
    const D = base.slice();
    for (let j = 0; j < n; j++) {
      const s = V[j] ? Math.round(V[j].sw || 0) : 0;
      if (s > 0 && base[s - 1]) D[j] = base[s - 1];
      else if (s < 0) D[j] = this._swRunner(j, base[j]);
    }
    for (const g of base) if (g && !D.includes(g)) g.visible = false;
    this._swV = V; this._swB = base;
    for (const g of A) if (g && !D.includes(g)) g.visible = false;
    return D;
  }
  // 바뀐 순간 (j 자리: was → s)
  // (v0.154 사용자 요청 "좀 더 자연스럽게좀") 고리 대신 먼지만 · 줄어들며 사라지지 않고 운전석 사람과 바뀜 · 넘어지는 쪽은 끌려 나온 쪽 · 탈것은 그 자리에서 돌려줌
  _swChange(j, was, s, base, V) {
    const An = this._swA, v = V[j], old = An[j];
    if (old) { if (old.k !== 'out') this._swLand(old, false); An[j] = null; } // (움직임 도중에 또 바뀌면 바로 끝냄 — 모습은 숨기지 않음)
    if (s > 0 && !was) { // 뺏음: 제 마라토너 모습이 서 있던 데서 살짝 웅크렸다 운전석으로 뛰어듦 → 내려앉는 순간 운전석 사람(내 색)과 바뀜
      const R = base[j], car = base[s - 1], lv = R && R.userData.lv;
      if (R && R.runner && car) { An[j] = { k: 'in', t: 0, g: R, from: R.position.clone(), vel: this._swVel(v), yaw: R.rotation.y, to: car }; car.userData.swHide = true; if (car.rider) car.rider.visible = false; }
      if (car && car.rider && lv) car.rider.setColor(lv);
      if (v) this._swDust(v, 8);
    } else if (s < 0 && !was) { // 뺏김: 운전석에서 끌려 나와 끌려 나온 쪽으로 나뒹굶
      const g = this._swRunner(j, base[j]), c = base[j];
      if (g && c) {
        g.down = false; g._hist.length = 0;
        const h = v ? v.heading : 0, dx = (v ? v.x : c.position.x) - c.position.x, dz = (v ? -v.y : c.position.z) - c.position.z; // 끌려 나온 쪽 (세상 좌표, 몸 오른쪽 = (sin h, 0, cos h))
        g.fallSide = dx * Math.sin(h) + dz * Math.cos(h) > 0 ? -1 : 1;
        An[j] = { k: 'out', t: 0, g, off: c.position.clone().sub(g.position.set(v ? v.x : c.position.x, v ? v.z + 0.03 : c.position.y, v ? -v.y : c.position.z)) }; // (운전석 자리 − 레이서 자리: 같이 달리며 줄어듦)
      }
    } else if (s < 0 && was < 0) { // (v0.176) 새 탈것이 오기 시작: 멀쩡한 모습 · 빈 자리로
      const car = base[j];
      if (s === -2 && car) { this._swC[j] = { t: 0, ox: 0, oz: 0, v: {} }; car.userData.look.reset(); car.userData.swHide = true; if (car.rider) { car.rider.setColor(car.userData.lv); car.rider.visible = false; } }
    } else if (!s && was > 0) { // 뺏은 쪽 끝: 운전석 사람 색을 돌려놓고 탈것은 부서짐 (마라토너는 운전석 옆으로 뛰어내림 — 물리)
      const car = base[was - 1]; if (car && car.rider) car.rider.setColor(car.userData.lv);
      if (car && v) this._swScrap(car, v); else if (v) this._swDust(v, 6);
    } else if (!s && was < 0) { // 뺏긴 쪽 끝: 옆에 붙은 새 탈것 운전석으로 뛰어오름 (안 보이는 데서 끝났으면 먼지)
      const g = (this._swRn || [])[j], car = base[j], q = this._swC[j]; this._swC[j] = null;
      if (car && q) this._swS[j] = { t: 0, g: car, x: q.ox, z: q.oz }; // (옆에 붙은 자리에서 slide초에 걸쳐 제자리로)
      if (g && g.visible && car && g.position.distanceTo(car.position) < SWA.near) { An[j] = { k: 'back', t: 0, g, from: g.position.clone(), vel: this._swVel(v), yaw: g.rotation.y, to: car }; car.userData.swHide = true; if (car.rider) car.rider.visible = false; }
      else if (g && g.visible) this._swDust({ x: g.position.x, y: -g.position.z, z: g.position.y, heading: 0, u: 0 }, 8);
      if (v) this._swDust(v, 6);
    }
  }
  _swVel(v) { const u = v ? v.u || 0 : 0, h = v ? v.heading || 0 : 0; return { x: Math.cos(h) * u, z: -Math.sin(h) * u }; } // (세상 좌표 빠르기)
  _swDust(v, n) {
    const sm = this.wreck.fx.main.smoke, c = Math.cos(v.heading) * (v.u || 0), s = Math.sin(v.heading) * (v.u || 0);
    for (let i = 0; i < n; i++) { const a = Math.random() * 2 * PI, o = 0.6 + Math.random() * 1.6, j = 0.7 + Math.random() * 0.2; sm.emit(v.x + Math.cos(a) * 0.8, v.z + 0.15, -(v.y + Math.sin(a) * 0.8), c * 0.8 + Math.cos(a) * o, 0.2 + Math.random() * 0.7, -(s * 0.8 + Math.sin(a) * o), 0.45 + Math.random() * 0.4, 0.35, 1.2 + Math.random() * 0.8, j, j, j, 0.14, -0.02); }
  }
  // 이펙트(불꽃·자국·빛 꼬리)도 옆에 붙었다 제자리로 오는 동안엔 그린 자리에서
  _fxCar(g, v, j, dt, focus = false) {
    const q = this._swS && this._swS[j], L = g.userData.look; if (!q || q.g !== g) { this.wreck.car(L, g.models[0], v, dt, focus); return; }
    const k = 1 - ss3(0, 1, q.t / SWA.slide), x = v.x, y = v.y; v.x += q.x * k; v.y -= q.z * k; this.wreck.car(L, g.models[0], v, dt, focus); v.x = x; v.y = y;
  }
  // 그린 자리에 바뀌는 움직임을 덧댐 (차 그리기에서 자리를 넣은 뒤, drive 전에): 끌려 나오는 레이서는 운전석 높이에서 옆으로 (처음엔 빨리, 끝엔 천천히)
  _swPos(g, j) {
    const a = this._swA && this._swA[j], q = this._swS && this._swS[j];
    if (q && q.g === g) { const k = 1 - ss3(0, 1, q.t / SWA.slide); g.position.x += q.x * k; g.position.z += q.z * k; }
    if (!a || a.k !== 'out' || a.g !== g) return;
    const k = Math.min(1, a.t / SWA.out), w = (1 - k) * (1 - k) * (1 - k); // (처음엔 빨리 끌려 나오고 끝엔 천천히)
    g.position.set(g.position.x + a.off.x * w, g.position.y + (a.off.y + SWA.seat) * w + SWA.hop * Math.sin(PI * k) * (1 - k), g.position.z + a.off.z * w);
  }
  // 따로 그리는 사람 (뛰어드는 마라토너 · 운전석으로 뛰어오르는 레이서) — 차들을 다 놓은 뒤
  //   처음 SWA.crouch 몫은 제자리에서 웅크림(준비), 그다음 포물선으로 운전석 위까지, 내려앉으면 운전석 사람이 나타나고 탈것이 살짝 출렁임
  _swExtra(dt) {
    const An = this._swA; if (!An) return;
    if (this._swC) this._swC.forEach((a, j) => { if (a) this._swCome(a, this._swB[j], this._swV[j], dt); });
    for (const a of An) {
      if (!a || a.k === 'out') continue;
      const g = a.g, to = a.to, k = Math.min(1, a.t / SWA.leap), pre = SWA.crouch;
      if (k >= 1) { this._swLand(a); continue; }
      const f = Math.max(0, (k - pre) / (1 - pre)), e = f * f * (3 - 2 * f), seat = to.position.y + SWA.seat, fx = a.from.x + a.vel.x * a.t, fz = a.from.z + a.vel.z * a.t; // (뛰기 시작한 자리도 같이 달림)
      g.visible = true;
      g.position.set(mix3(fx, to.position.x, e), mix3(a.from.y, seat, e) + SWA.arc * Math.sin(PI * f) - 0.12 * Math.sin(PI * Math.min(1, k / pre)), mix3(fz, to.position.z, e));
      let dy = to.rotation.y - a.yaw; dy -= Math.round(dy / (2 * PI)) * 2 * PI;
      g.rotation.set(0, a.yaw + dy * ss3(0, 0.7, f), 0);
      g.drive(k < pre ? { u: Math.min(12, Math.hypot(a.vel.x, a.vel.z)) } : { u: 6, air: true }, dt, this.time); // (달리던 걸음으로 웅크렸다 뛰어오름)
      if (to.rider) to.rider.visible = false;
      if (f > 0.85) to.position.y -= 0.05 * Math.sin(PI * (f - 0.85) / 0.15); // (내려앉는 무게로 탈것이 살짝 출렁)
    }
  }
  // (v0.176) 새 탈것이 코스를 따라 뒤에서 달려와 레이서 옆에 붙음 (빨리 왔다가 끝에서 빠르기를 맞춤)
  _swCome(a, g, v, dt) {
    if (!g || !v) return;
    const T = this.track, N = T.count, k = Math.min(1, a.t / STEAL.come), h = ((v.hint | 0) % N + N) % N, sg = (v.d || 0) > 0 ? -1 : 1;
    const along = (v.x - T.x[h]) * T.tx[h] + (v.y - T.y[h]) * T.ty[h], lat = -(v.x - T.x[h]) * T.ty[h] + (v.y - T.y[h]) * T.tx[h] + sg * SWA.beside, s = h + (along - SWA.back * (1 - k) * (1 - k)) / T.seg;
    const at = (q, o) => { const f = Math.floor(q), i = ((f % N) + N) % N, j = (i + 1) % N, e = q - f, tx = mix3(T.tx[i], T.tx[j], e), ty = mix3(T.ty[i], T.ty[j], e); o[0] = mix3(T.x[i], T.x[j], e) - ty * lat; o[1] = mix3(T.y[i], T.y[j], e) + tx * lat; o[2] = mix3(T.z[i], T.z[j], e); o[3] = Math.atan2(ty, tx); return o; };
    const p = at(s, this._cmP || (this._cmP = [0, 0, 0, 0])), q = at(s + 2 / T.seg, this._cmQ || (this._cmQ = [0, 0, 0, 0])), z0 = mix3(T.z[h], T.z[(h + 1) % N], Math.min(1, Math.max(0, along / T.seg)));
    const u = Math.max(0, v.u || 0) + (2 * SWA.back * (1 - k)) / STEAL.come, pitch = Math.atan2(q[2] - p[2], 2);
    a.ox = p[0] - v.x; a.oz = v.y - p[1]; g.visible = !v.hide; g.position.set(p[0], (v.z || 0) + p[2] - z0 + (g.rc || g.bike || g.bit ? 0.006 : 0.03), -p[1]); g.rotation.set(pitch, p[3] - PI / 2, 0);
    g.userData.spin += (u / 0.33) * dt; g.setWheels(g.userData.spin, 0);
    if (g.drive) g.drive(Object.assign(a.v, { u, v: 0, delta: 0, pitch, heading: p[3], gear: 4, rpm: 5200, inGas: 1, inBrk: 0, accLat: 0, accLong: 0, dmg: null, sky: 0, x: p[0], y: p[1], z: v.z, tdx: -(TOW.deer + TOW.rest + TOW.hook), tdy: 0, tdz: 0, tdh: 0 }), dt, this.time);
    if (g.rider) g.rider.visible = false;
  }
  // 뺏어 간 탈것이 부서짐 (그림만): 작은 폭발과 흩어지는 부품 · 말과 루돌프는 부서지지 않고 먼지를 일으키며 달아남
  _swScrap(g, v) { if (g.horse || g.sled) this._swDust(v, 16); else this.wreck.scrap(g.userData.look, g.models[0], v); }
  // 부서지기 전 엔진에서 나는 연기 (k 0~1로 짙어짐)
  _swSmoke(g, v, dt, k) {
    if (!v || g.horse || g.sled) return;
    this._swK = (this._swK || 0) + dt * (18 + 46 * k); const c = Math.cos(v.heading), s = Math.sin(v.heading), u = v.u || 0, f = g.rc || g.bike ? 0.1 : 1.3, z = g.rc || g.bike ? 0.6 : 1, j = 0.24 - 0.21 * k;
    while (this._swK >= 1) { this._swK -= 1; const r = Math.random; this.wreck.fx.main.smoke.emit(v.x + c * f + (r() - 0.5) * 0.4, v.z + (g.rc ? 0.3 : 0.85), -(v.y + s * f + (r() - 0.5) * 0.4), c * u * 0.62, 0.9 + r() * 1, -s * u * 0.62, 0.9 + r() * 0.8, 0.35 * z, (1.6 + r() * 1.1) * z, j, j, j, 0.3 + 0.34 * k, 0); }
  }
  _swLand(a, hide = true) {
    if (a.done) return; a.done = true;
    const to = a.to; to.userData.swHide = false; if (to.rider) to.rider.visible = true;
    if (hide) a.g.visible = false; a.g.scale.setScalar(1);
  }
  _swRunner(j, b) {
    const kit = this.riderKit || this.runKit; // (v0.153 레이서 옷 — 기수·운전석 사람과 같은 모양. 아직 못 불러왔으면 마라토너 모양)
    if (!kit) { this._loadRunner(); return null; }
    const A = this._swRn || (this._swRn = []), lv = (b && b.userData.lv) || LIVERIES[j % LIVERIES.length];
    if (A[j] && A[j].kit !== kit) { A[j].visible = false; this.scene.remove(A[j]); A[j] = null; }
    const g = A[j] || (A[j] = this._classicOutside(kit, lv, RunnerCar));
    g.scale.setScalar(1);
    if (g.userData.lv !== lv) { g.setLivery(lv); g.userData.lv = lv; g.userData.look.color = new THREE.Color(lv.base).toArray(); }
    return g;
  }

  // 내 차 모습 — (v0.080) 내 차 종류에 따라 스포츠카·클래식
  _meOutside() {
    const cls = this._myKind === 'classic' && !!this.classicKit, hrs = this._myKind === 'horse' && !!this.horseKit, rc = this._myKind === 'rc' && !!this.rcKit;
    const rn = this._myKind === 'runner' && !!this.runKit;
    const sl = this._myKind === 'sled' && !!this.sledKit, bk = this._myKind === 'bike' && !!this.bikeKit;
    const bt = this._myKind === 'bit' && !!this.bitKit; if (bt && !this._meBt) this._meBt = this._classicOutside(this.bitKit, this._myLv, BitCar); // (v0.163)
    if (bk && !this._meBk) this._meBk = this._classicOutside(this.bikeKit, this._myLv, BikeCar);
    if (sl && !this._meSl) this._meSl = this._classicOutside(this.sledKit, this._myLv, SledCar);
    if (rn && !this._meRn) this._meRn = this._classicOutside(this.runKit, this._myLv, RunnerCar);
    if (rc && !this._meRc) this._meRc = this._classicOutside(this.rcKit, this._myLv, RcCar);
    if (hrs && !this._meHrs) this._meHrs = this._horseOutside(this.horseKit, this._myLv);
    if (cls && !this._meCls) this._meCls = this._classicOutside(this.classicKit, this._myLv);
    if (!cls && !hrs && !rc && !rn && !sl && !bk && !bt && !this._meSport) this._meSport = this._carOutside(this._myLv);
    const m = bt ? this._meBt : bk ? this._meBk : sl ? this._meSl : rn ? this._meRn : rc ? this._meRc : hrs ? this._meHrs : cls ? this._meCls : this._meSport;
    if (this.meOut && this.meOut !== m) this.meOut.visible = false;
    this.meOut = m;
    if (m.userData.lv !== this._myLv) { m.setLivery(this._myLv); m.userData.lv = this._myLv; m.userData.look.color = new THREE.Color(this._myLv.base).toArray(); }
    return m;
  }
  // (v0.081) 클래식 로봇에게 밟힌 차: 납작하게 (끝에 다시 펴짐)
  _flat(g) {
    if (g.horse || g.runner || g.sled || g.bike || g.bit) return; // (v0.095 말은 납작해지는 대신 쓰러짐 · v0.163 8비트는 네모로 흩어짐)
    const s = flatScale(g.userData.look, this._fs || (this._fs = new THREE.Vector2()));
    { const b = g.rc ? g.big : 1; g.scale.set(s.y * b, s.x * b, s.y * b); }
  }
  setPlayerKind(kind) {
    this._myKind = kind;
    for (const k of this.missing([kind])) this[KITS[k][1]](); // (v0.216 고른 탈것부터 바로 받음 — 느린 인터넷에서 차례가 올 때까지 스포츠카가 서 있었음)
    if (this.meOut) this._meOutside();
  }

  // 내 차 색·번호 (v0.033 온라인: 방 자리마다 다른 색). 2P 차 색은 setOpponents에서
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
  *_makeLodKits() {
    const kits = [this.kit];
    for (const lv of carLevels(this.Q).slice(1)) { kits.push(new CarKit(this.renderer, { level: lv, materials: this.kit.materials, mesh: yield* this._carMesh(lv) })); yield; }
    return kits;
  }
  // 차 그물 셈: 일꾼에게 맡기고, 못 맡기면 여기서
  *_carMesh(level) { return (this._later && (yield ask('car', level))) || (yield* carMeshSteps({ level })); }

  // (v0.177) 그림자를 그리는 동안만 차 모양 단계를 바꿈: 그림자 한 칸보다 그물이 잔 단계 중 가장 거친 것 ('먼' 모양은 빼고).
  //   반환 [원래 보이던 것, 대신 보이는 것, …] — 그림자를 그린 뒤 되돌림. 화면에 그릴 목록은 그 전에 이미 정해져서 그대로
  _shadowCars() {
    const out = this._swL || (this._swL = []), tex = (2 * this.Q.shadow.range) / this.Q.shadow.size;
    for (const g of [this._meSport, ...(this._oppPool || [])]) {
      if (!g || !g.visible || !g.levelNames) continue;
      const L = g.levels, N = g.levelNames;
      let cur = -1;
      for (let i = 0; i < L.length; i++) if (L[i].object.visible) { cur = i; break; }
      if (cur < 0) continue;
      let k = cur;
      for (let i = cur + 1; i < L.length; i++) if (N[i] !== 'far' && CAR_LEVELS[N[i]] && CAR_LEVELS[N[i]].h <= tex) k = i;
      if (k === cur) continue;
      const a = L[cur].object, b = L[k].object;
      a.visible = false; b.visible = true;
      if (b.skeleton) b.skeleton.update(); // (안 보이던 단계는 이번 장의 뼈 행렬을 아직 안 셈)
      out.push(a, b);
    }
    return out;
  }

  // 등급마다 바뀌는 거리 (m): 그물 한 칸(LEVELS h)이 화면에서 1.5픽셀 밑이 되는 거리, '먼' 모양은 차 길이가 40픽셀 밑일 때
  // (화면 세로 픽셀·기본 시야로 계산 — 빨라서 시야가 넓어지면 더 작게 보이니 늘 이 거리보다 덜 자세해 보일 일은 없음)
  _lodDists() {
    const k = this._lodK || 1000;
    return (this._lodKits || [this.kit]).map((kt, i) => (i === 0 ? 0 : kt.level === 'far' ? (k * 4.5) / 40 : (k * CAR_LEVELS[kt.level].h) / 1.5));
  }

  // ---------- 한 화면 2인용 (v0.042): 카메라·미니맵 묶음(rig)을 바꿔 끼우며 화면 반쪽씩 그림 ----------
  _saveRig() { const r = this.rigs[this.rigIdx]; for (const k of RIG_KEYS) r[k] = this[k]; }
  useRig(i) {
    if (i !== this.rigIdx) {
      this._saveRig();
      const r = this.rigs[i];
      for (const k of RIG_KEYS) this[k] = r[k];
      this.rigIdx = i;
      this.post.setCamera(this.camera);
      if (this.post.meter && this.post.meter.useSet) this.post.meter.useSet(i);
    }
  }
  // 2P 카메라·미니맵 (처음 2인용을 시작할 때 한 번)
  _addRig() {
    if (this.rigs.length > 1) return;
    const car = new THREE.Group(); car.rotation.order = 'YXZ'; this.scene.add(car);
    const cam = new THREE.Group(); cam.rotation.order = 'YXZ'; car.add(cam);
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.8, 160000); cam.add(camera);
    this.rigs.push({ car, cam, camera, _camYaw: undefined, _hbCam: 0, _camX: 0, _camY: 0, _camLift: 0, _fovKick: 0, _hbWas: false, _hNow: 0,
      navCanvas: this._navCanvas(), _navI: -1 });
  }
  // 2인용 켜고 끔: 화면 좌우 반반 (1P 왼쪽 · 2P 오른쪽)
  setSplit(on) {
    if (on) this._addRig();
    this.useRig(0);
    this.split = !!on;
    this._buf = null; // (그림판 크기 다시)
    this.resize();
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

  // 미니맵 그림판 (사람마다): drawNav가 그리고 main.js가 화면 미니맵으로 베낌
  _navCanvas() {
    const c = document.createElement('canvas');
    c.width = NAV.w; c.height = NAV.h;
    return c;
  }

  _buildNav() {
    this.navCanvas = this._navCanvas();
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
    // 코스 전체 (북쪽이 위): 한 번만 만들어 둠. 납작한 코스는 위(폰) 또는 아래(PC)에 붙임 — navTop
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < NP; i++) { x0 = Math.min(x0, tr.x[i]); x1 = Math.max(x1, tr.x[i]); y0 = Math.min(y0, tr.y[i]); y1 = Math.max(y1, tr.y[i]); }
    const P = NAV.pad, sc = Math.min((NAV.w - 2 * P) / (x1 - x0), (NAV.h - 2 * P) / (y1 - y0)), hh = (y1 - y0) * sc + 2 * P;
    this.navMap = { mx: (x) => P + (x - x0) * sc, my: (y) => P + (y1 - y) * sc, h: hh };
    const mp = new Path2D();
    for (let i = 0; i < NP; i += 4) i ? mp.lineTo(this.navMap.mx(tr.x[i]), this.navMap.my(tr.y[i])) : mp.moveTo(this.navMap.mx(tr.x[i]), this.navMap.my(tr.y[i]));
    mp.closePath();
    this.navMap.path = mp;
    this._navI = -1;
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

  // 코스 지도 다시 그리기 (v0.170): 코스 전체는 옅은 선, 이번 바퀴에 지나온 만큼은 흰 선, 다른 차는 흰 점, 나는 노란 점. others = [{x, y}]. 다음 커브를 돌려줌
  // gone: 이번 바퀴에 달려온 길을 밝게 (출발선을 넘기 전이면 false)
  drawNav(car, others = [], gone = true) {
    const c = this.navCanvas, g = c.getContext('2d'), tr = this.track, NP = tr.count, M = this.navMap;
    const i0 = (this._navI = tr.closest(car.x, car.y, this._navI, car.z).i);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    if (!this.navTop) g.translate(0, c.height - M.h);
    g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = NAV.line + 6; g.stroke(M.path);
    g.strokeStyle = 'rgba(255,255,255,.58)'; g.lineWidth = NAV.line; g.stroke(M.path);
    g.strokeStyle = '#fff';
    if (gone) { g.beginPath(); g.moveTo(M.mx(tr.x[0]), M.my(tr.y[0])); for (let i = 4; i < i0; i += 4) g.lineTo(M.mx(tr.x[i]), M.my(tr.y[i])); g.lineTo(M.mx(car.x), M.my(car.y)); g.stroke(); }
    { // 출발선: 길을 가로지르는 짧은 금
      const x = M.mx(tr.x[0]), y = M.my(tr.y[0]), nx = tr.ty[0], ny = tr.tx[0]; // (그림에선 위아래가 뒤집힘)
      g.beginPath(); g.moveTo(x - nx * 14, y - ny * 14); g.lineTo(x + nx * 14, y + ny * 14); g.lineWidth = 5; g.lineCap = 'butt'; g.stroke();
    }
    for (const o of others) { g.beginPath(); g.arc(M.mx(o.x), M.my(o.y), 9, 0, PI * 2); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.55)'; g.stroke(); }
    g.beginPath(); g.arc(M.mx(car.x), M.my(car.y), 13, 0, PI * 2); g.fillStyle = '#ffc400'; g.fill(); g.lineWidth = 4.5; g.strokeStyle = '#0d0d0d'; g.stroke();
    const nc = this._nextCorner(i0); if (nc) nc.hairpin = nc.minR < NAV.hairpinR;
    return nc;
  }

  // 땅(모래사장·덤불·바위 재질) + 먼 땅·산 + 바다
  *_buildLand() {
    const Q = this.Q;
    this.lampU = makeLampUniforms();
    // 먼 숲 색 지도 (코스 가운데 기준)
    const tr = this.track;
    let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
    for (let i = 0; i < tr.count; i++) { bx0 = Math.min(bx0, tr.x[i]); bx1 = Math.max(bx1, tr.x[i]); by0 = Math.min(by0, tr.y[i]); by1 = Math.max(by1, tr.y[i]); }
    this.bbox = [bx0, bx1, by0, by1];
    if (this.city || this.block) { this.coastDist = () => 0; this.forestInfo = null; this.groundMat = null; this.ocean = null; this.ground = this.farGround = { cull() {}, children: [] }; return; }
    const fcx = (bx0 + bx1) / 2, fcy = (by0 + by1) / 2;
    this.coastDist = this.circuit ? () => CIRCUIT_INLAND : this.desert || this.winter ? () => 0 : undefined; // (서킷: 늘 내륙 — 해송·사이프러스, 사막: 나무 없음)
    const forestTex = forestDensityTexture(fcx, fcy, this.coastDist); yield;
    this.forestInfo = { tex: forestTex, cx: fcx, cy: fcy, span: FOREST.texSpan, fade: [Q.trees.far * 0.75, Q.trees.far] };
    if (this.desert) this.desertTex = desertTextures(Math.min((Q.base || Q.name) === 'high' ? 8 : (Q.base || Q.name) === 'low' ? 2 : 4, this.renderer.capabilities.getMaxAnisotropy())); // (v0.117)
    const circ = this.circuit ? { cx: fcx, cy: fcy, r: Math.max(bx1 - bx0, by1 - by0) * 0.62 } : null;
    if (this.desert) yield; if (this.winter) { yield* this._winterLand(); yield; }
    else this.groundMat = addLampPools(makeGroundMaterial(this.shared, { bump: Q.bump, forest: this.desert ? null : this.forestInfo, circuit: circ, desert: this.desert ? { floor: DESERT.floor, wash: DESERT.wash, tex: this.desertTex.uni, noise: this.sky.noise.texture, fine: (Q.base || Q.name) !== 'low' } : null }), this.lampU, 'lamp-ground'); if (Q.noiseTex && !this.winter) { bakeNoise(this.renderer); noiseTex(this.groundMat); }
    // 땅 (v0.029: 덩어리로 나눠 화면 밖 덩어리는 안 그림 — 점·법선은 같이 써서 모습은 그대로)
    //   자세한 땅(코스 둘레): 4×4 칸, 먼 땅: 코스 가운데 3km 안은 3×3 칸 + 그 밖은 방향별 8조각(폰은 4조각)
    const T = this.terrain, X1 = T.x0 + (T.nx - 1) * T.cell, Y1 = T.y0 + (T.ny - 1) * T.cell;
    const center = [(T.x0 + X1) / 2, -(T.y0 + Y1) / 2];
    const grid = (x0, z0, x1, z1, k) => (x, z) => Math.min(k - 1, Math.max(0, Math.floor(((x - x0) / (x1 - x0)) * k))) + k * Math.min(k - 1, Math.max(0, Math.floor(((z - z0) / (z1 - z0)) * k)));
    this._tiles = (g, order) => { const t = new TileGroup().addTiles(splitGeometry(g, grid(T.x0, -Y1, X1, -T.y0, 4), center), this.groundMat); for (const m of t.children) m.renderOrder = order; return t; };
    const tg = terrainGeometry(T); if (this.winter) this._iceAttr(tg); yield;
    this.ground = this._tiles(tg, 5);
    this.scene.add(this.ground); yield;
    const [fine, mid, coarse] = Q.far;
    const R0 = 3000, nS = (Q.base || Q.name) === 'low' ? 4 : 8, inner = grid(center[0] - R0, center[1] - R0, center[0] + R0, center[1] + R0, 3);
    const farKey = (x, z) => {
      const dx = x - center[0], dz = z - center[1];
      if (Math.abs(dx) < R0 && Math.abs(dz) < R0) return inner(x, z);
      return 100 + (Math.floor(((Math.atan2(dz, dx) + PI) / (2 * PI)) * nS) % nS);
    };
    const fg = farTerrainGeometry(T, { fine, mid, coarse }); yield;
    this.farGround = new TileGroup().addTiles(splitGeometry(fg, farKey, center), this.groundMat);
    this.scene.add(this.farGround);
    // (v0.101 빠르게, 모습 그대로) 넓고 무거운 땅은 차·길·나무 다음에 — 가려진 픽셀을 안 칠하게 (불투명한 것끼리라 순서가 바뀌어도 그림은 같음)
    for (const m of this.farGround.children) m.renderOrder = 6;
    if (this.circuit || this.desert || this.winter) { this.ocean = null; return; } // (서킷·사막: 바다 없음)
    yield; this.ocean = new Ocean(this.renderer, {
      detailSize: Q.oceanDet, detailWaves: Q.oceanWaves, every: Q.oceanEvery, lace: Q.lace, fragWaves: Q.fragWaves, nearDeriv: Q.nearDeriv,
    });
    this.scene.add(this.ocean.mesh);
  }

  *_buildTrack() {
    if (this.city) { // 도시: 길·난간·건물·터널 (js/env/cityview.js)
      this.cityW = new CityWorld(this); yield* this.cityW.build(); this.railView = this.cityW.view.rails;
      this.gantry = buildGantry(this.track, this.terrain, (o) => addLampPools(new THREE.MeshStandardMaterial(o), this.lampU)); this.scene.add(this.gantry); return;
    }
    if (this.block) { this.blockW = new BlockWorld(this); yield* this.blockW.build(); this.railView = this.blockW.rails; this.gantry = blockGantry(this.track); this.scene.add(this.gantry); return; } // 네모 세상
    if (this.circuit) { // (v0.044) 서킷: 아스팔트·연석·탈출로·자갈·벽·철망·관중석·피트·육교 (js/env/circuitview.js)
      const c = buildCircuit(this.track, this.terrain, (o) => addLampPools(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o }), this.lampU), { fence: (this.Q.base || this.Q.name) !== 'low' });
      this.scene.add(c);
      this.circuitView = c;
      this.railView = null;
      this.gantry = buildGantry(this.track, this.terrain, (o) => addLampPools(new THREE.MeshStandardMaterial(o), this.lampU), gantrySpan(this.track));
      this.scene.add(this.gantry);
      return;
    }
    const road = yield* roadSteps(this.track, this.terrain, (o) => addLampPools(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o }), this.lampU));
    yield; road.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.scene.add(road);
    road.children.slice(0, 3).forEach((m) => { m.renderOrder = 1; }); // (길 바닥·갓길: 차 다음에 — 차에 가린 픽셀을 안 칠하게)
    if (road.userData.verge) { this.verge = this._tiles(road.userData.verge, 5); this.verge.name = 'verge'; this.scene.add(this.verge); } // (v0.040) 갓길 → 땅 비탈
    this.railView = road.userData.railView; yield;
    this._buildRoadside(); yield;
    // 출발 신호 문 (v0.035): 출발선 위 F1식 철골 문 + 빨간 불
    this.gantry = buildGantry(this.track, this.terrain, (o) => addLampPools(new THREE.MeshStandardMaterial(o), this.lampU));
    this.scene.add(this.gantry);
  }

  // 출발 신호: 켜진 빨간 불 줄 수 (0 = 다 꺼짐)
  setStartLights(n) { this.gantry.userData.setLights(n); }
  // (v0.160 사용자 요청 "신호등 3D모델링 그거만 빼고 주변 다 살짝 어두워지게") 출발 문만 밝게: 다 그린 위에 옅은 검은 막을 씌우고 문은 그 위에 다시 그림
  //   on: 켤까 · 막은 천천히 짙어졌다 걷힘. 어두워진 만큼 눈(노출)이 밝아지지 않게 잡아 둠
  spotGantry(on, dt) {
    if (!on && !this._spK) return;
    const G = this.gantry, was = this._spK || 0, k = this._spK = Math.max(0, Math.min(1, was + (on ? dt : -dt) / SPOT.t));
    if (!this._spM) {
      const m = this._spM = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uA: { value: 0 } }, vertexShader: 'void main(){ gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: 'uniform float uA; void main(){ gl_FragColor = vec4( 0.0, 0.0, 0.0, uA ); }' }));
      m.frustumCulled = false; m.renderOrder = 900; this.scene.add(m);
    }
    this._spM.visible = k > 0; this._spM.material.uniforms.uA.value = SPOT.dark * k * k * (3 - 2 * k); this.post.meter.hold = k > 0;
    if (!was !== !k) G.traverse((o) => { if (o.isMesh) { o.renderOrder = k ? 901 : 0; o.material.transparent = !!k; o.material.needsUpdate = true; } });
  }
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
      for (const side of [1, -1]) { if (tr.railGone && tr.railGone(side > 0 ? 0 : 1, tr.s[i])) continue; spots.push(place(i, side * (W + 0.55))); spotAt.push({ side: side > 0 ? 0 : 1, s: tr.s[i] }); } // 가드레일 기둥 바깥 (v0.027)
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
      if (tr.railGone && tr.railGone(d > 0 ? 0 : 1, tr.s[i])) continue; // (v0.207 지름길 입구 한가운데 서 있던 화살표 판)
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

  *_buildTrees() {
    // (v0.161 사용자 "좀 늦게 불러와지는 버그") 사막·겨울 맵엔 숲 나무가 한 그루도 없는데 나무 모양·먼 나무 그림을 매번 다 만들고 있었음 → 안 만듦 (불러오기 약 40% 짧아짐)
    const Q = this.Q, QT = Q.trees, T = this.terrain, bare = !!(this.desert || this.winter || this.city || this.block);
    const kit = (this.treeKit = new TreeKit(this.renderer, { bare, leafTex: QT.leafTex, impCell: QT.impCell, a2c: Q.samples > 0, impBlend: QT.impBlend !== false, leafDensity: QT.leafDensity || 1, midDensity: QT.midDensity, later: true })); yield* kit.steps;
    if (!bare) for (const m of [...Object.values(kit.bark), ...Object.values(kit.leaf), ...Object.values(kit.bark1), ...Object.values(kit.leaf1)]) addLampPools(m, this.lampU, 'lamp-tree');
    yield; const [fine, mid, coarse] = Q.far;
    const fh = farHeight(T, { fine, mid, coarse });
    const X1 = T.x0 + (T.nx - 1) * T.cell, Y1 = T.y0 + (T.ny - 1) * T.cell;
    const inside = (x, y) => x >= T.x0 && x <= X1 && y >= T.y0 && y <= Y1;
    const heightAt = (x, y) => (inside(x, y) ? T.heightAt(x, y) : fh(x, y));
    const roadDist = (x, y) => (inside(x, y) ? T.roadDist(x, y) : Infinity);
    this.forest = null;
    if (!bare) {
    const [bx0, bx1, by0, by1] = this.bbox, R = QT.far;
    const data = plant({ x0: bx0 - R, x1: bx1 + R, y0: by0 - R, y1: by1 + R }, heightAt, roadDist, this.track.wallHalf, this.coastDist, this._jumpClear());
    yield; this.forest = new Forest(kit, data, QT); yield;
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
    }
    this._frustum = new THREE.Frustum();
    this._pv = new THREE.Matrix4();
    this._pv2 = new THREE.Matrix4();
    if (this.circuit || this.city || this.block) { this.grass = null; this.props = null; return; } // (서킷: 깎은 잔디는 땅 색으로, 덤불·바위 없음)
    if (this.winter) { // (v0.143) 겨울 산장: 집·등불·전나무·눈사람·큰 트리·눈송이·산타 썰매
      this.grass = null; this.props = null;
      this.winterView = new WinterView(this.winterP, heightAt, (m) => addLampPools(m, this.lampU, 'lamp-winter'), { Q, renderer: this.renderer, time: this.shared.uTime }); this.scene.add(this.winterView.group);
      return;
    }
    if (this.desert) { // (v0.116) 사막: 소품 (바위 아치·뷰트·바위 기둥·선인장) + 마른 덤불·풀
      this.grass = null;
      this.props = new DesertPlants(kit, T, this.track.wallHalf, { ...Q.desert, a2c: Q.samples > 0, shadows: !!Q.shadow, later: true }); yield* this.props.steps; // (v0.117) 마른 덤불·풀
      for (const m of this.props.materials) addLampPools(m, this.lampU, 'lamp-prop');
      this.scene.add(this.props.group); yield;
      this.desertList = desertProps(this.track, roadDist, heightAt); yield;
      this.desertProps = buildDesertProps(this.desertList, heightAt, (m) => addLampPools(m, this.lampU, 'lamp-desert'), { shadows: !!Q.shadow, track: this.track, tex: this.desertTex.uni, noise: this.sky.noise.texture, fine: (Q.base || Q.name) !== 'low' });
      this.scene.add(this.desertProps); yield;
      const lamp = (m) => addLampPools(m, this.lampU, 'lamp-desert');
      this.scene.add(buildDesertSide(desertSide(this.track, heightAt), lamp, { shadows: !!Q.shadow })); yield; // (v0.117) 전봇대·표지판
      this.life = new DesertLife({ track: this.track, terrain: T, kit, lamp, noise: this.sky.noise.texture, low: (Q.base || Q.name) === 'low', min: Q.name === 'min' }); // (v0.117) 회전초·독수리·모래바람
      this.scene.add(this.life.group);
      return;
    }
    // 가까운 풀 (가드레일 바깥부터)
    yield; if (Q.grass) this.grass = new Grass(T, { roadClear: this.track.wallHalf + 0.4, grid: Q.grass.grid, cell: Q.grass.cell, forest: this.forestInfo, shared: this.shared });
    if (this.grass) {
      { const m = addLampPools(this.grass.material, this.lampU, 'lamp-grass'); if (Q.noiseTex) noiseTex(m); }
      this.grass.mesh.receiveShadow = true; this.grass.mesh.renderOrder = 2;
      this.scene.add(this.grass.mesh);
    }
    yield; // 3D 덤불·바위 (가까운 것만)
    const tr = this.track; this.props = new Props(kit, T, tr.wallHalf, { ...Q.props, leafDensity: QT.leafDensity || 1, a2c: Q.samples > 0, shadows: !!Q.shadow, over: [...tr.x.keys()].filter((i) => tr.bridge[i]).map((i) => [tr.x[i], tr.y[i], tr.z[i]]) });
    for (const m of this.props.materials) addLampPools(m, this.lampU, 'lamp-prop');
    this.scene.add(this.props.group);
    this._frustum = new THREE.Frustum();
    this._pv = new THREE.Matrix4();
    this._pv2 = new THREE.Matrix4();
  }


  // (v0.143) 겨울 땅 재질 + 소품 자리 + 등불이 번진 빛 그림
  *_winterLand() {
    const T = this.terrain, Q = this.Q, P = (this.winterP = winterProps(this.track, (x, y) => T.roadDist(x, y), T.heightAt)), n = (Q.base || Q.name) === 'low' ? 384 : 640, G = { x0: -640, y0: -300, size: 1010, n };
    const glow = yield* bakeGlow(P, T.heightAt, G);
    const t = new THREE.DataTexture(THREE.DataUtils ? Uint16Array.from(glow, (v) => THREE.DataUtils.toHalfFloat(v)) : null, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    setGlow(this._glow = { tex: t, ...G });
    this.groundMat = addLampPools(makeSnowGround(this.shared, this.sky.noise.texture, { fine: (Q.base || Q.name) !== 'low' }), this.lampU, 'lamp-ground');
  }
  _iceAttr(g) { const P = g.attributes.position, a = new Float32Array(P.count); for (let i = 0; i < P.count; i++) { const d = lakeDist(P.getX(i), -P.getZ(i)); a[i] = Math.min(1, Math.max(0, 0.5 - d / 12)); } g.setAttribute('aIce', new THREE.BufferAttribute(a, 1)); }

  *_buildCar(from) {
    // 바깥 세상 쪽: 카메라·내 헤드라이트만 (차 위치를 따라감)
    const car = new THREE.Group();
    car.rotation.order = 'YXZ'; // 방향(yaw) 다음 앞뒤 기울기(pitch)
    this.car = car;
    this.scene.add(car);
    this.cam = new THREE.Group();
    this.cam.rotation.order = 'YXZ'; // 좌우 → 내려다봄 → 기울기
    car.add(this.cam);
    this.cam.add(this.camera);
    this.headlight = this._spot();
    this.headlight.position.set(0, 0.75, -2.2);
    this.headlight.target.position.set(0, -1.1, -26);
    car.add(this.headlight, this.headlight.target);

    // 차 그물·재질 (모든 스포츠카가 같이 씀) + 먼 모양들 (불러올 때 미리 — 레이스 시작할 때 멈칫하지 않게)
    const lv = this.Q.base || this.Q.name; if (from) for (const k of KEEP) this[k] = from[k];
    if (from && from.kit.level === lv) { this.kit = from.kit; this._lodKits = from._lodKits; }
    else { if (from) eachGpu([from.kit, from._lodKits], new Set([this.renderer]), (o) => o.dispose()); this.kit = new CarKit(this.renderer, { level: lv, mesh: yield* this._carMesh(lv) }); yield 0.78; this._lodKits = yield* this._makeLodKits(); }
    this._myLv = LIVERIES[0];
    this._hbCam = 0; // (v0.050) 사이드 당기는 중 0→1 (3인칭 카메라가 차 방향을 조금 빨리 따라감)
    // 차 뒤쪽 시야: 화면 밖 뒤에 있는 나무·덤불도 이 안이면 그림자를 드리움 (해가 뒤에 있을 때 길 위 나무 그림자)
    if (this.Q.shadow) {
      this.back = new THREE.Group(); this.back.rotation.order = 'YXZ';
      this.backCam = new THREE.PerspectiveCamera(30, 24 / 7, 0.5, 6000);
      this.backCam.rotation.order = 'YXZ';
      this.backCam.position.set(0, 1.1, 0.5); this.backCam.rotation.set(-0.045, PI, 0);
      this.back.add(this.backCam);
      this._backF = new THREE.Frustum();
    }
  }

  // 화면 크기·방향 + 해상도 자동 조절 단계. keep: 해상도만 바뀜 → 시야는 그대로 둠 (v0.248 — 예전엔 자동 해상도가 바뀔 때마다 한 장이 보통 시야로 그려져서, 빨리 달리거나 필살기 컷신 중이면 화면이 한 번 튀었음)
  resize(keep = false) {
    if (this._off) return; // (쉬는 세상 — 나올 때 wake가 맞춤)
    // (v0.038 폰 한 대 모드에서 페이지를 돌려 세우면 body 크기가 화면 크기)
    // (v0.166) 안 돌려 세웠으면 창 크기 그대로 (아이폰 사파리는 주소창이 보일 때 body 높이가 실제보다 클 수 있음)
    const sr = document.body.classList.contains('solo-rot'), w = (sr && document.body.clientWidth) || window.innerWidth, h = (sr && document.body.clientHeight) || window.innerHeight;
    this.baseDpr = dprFor(this.Q, window.devicePixelRatio || 1, w, h);
    // (v0.212 사용자 "가끔 뚝 멈춰요") 화면(캔버스)은 그 크기 그대로 두고, 자동 해상도는 안쪽 그림판만 줄였다 늘림. 작게 그린 그림은 마지막에 늘려 그림 (js/env/post.js)
    //   예전엔 해상도가 바뀔 때마다 캔버스를 다시 만드느라 한 번에 70~220ms씩 멈췄음 (사용자 PC에서 잰 것)
    const R = this.renderer, k = this.dyn ? this.dyn.scale : 1, key = `${w} ${h} ${this.baseDpr}`; if (R._cv !== key) { R._cv = key; R.setPixelRatio(this.baseDpr); R.setSize(w, h, false); }
    const aspect = (this.split ? Math.floor(w / 2) : w) / h; // (v0.042 2인용: 반쪽 화면)
    const cur = this.rigIdx || 0;
    for (let i = (this.rigs || [0]).length - 1; i >= 0; i--) {
      if (this.rigs) this.useRig(i);
      if (keep && Math.abs(this.camera.aspect - aspect) < 1e-6) continue;
      this.camera.aspect = aspect;
      this._applyFov(this.hFov);
      this._hNow = -1; // (다음 프레임에 속도만큼 다시 넓힘)
    }
    if (this.rigs) this.useRig(cur);
    // 1m 앞 1m가 몇 픽셀로 그려지는지: 멀리 단순한 모양으로 바꾸는 거리에 씀 (v0.029). (v0.104 빠르게) 자동으로 낮춘 해상도까지 넣음 —
    //   예전엔 원래 화면 크기로 셈해서, 큰 화면(3440×1440)에선 절반 크기로 그리면서도 190m 앞 AI 차까지 자세한 모양이었음
    this._lodFor((h * this.baseDpr * this.dyn.scale * (this.Q.lod || 1)) / (2 * Math.tan((this._fovOf(this.hFov) * PI) / 360)));
    this._postCull = (this._lodK * 0.14) / 0.5; // 가드레일 기둥(지름 14cm)이 0.5픽셀 밑이 되는 거리
    this.post.haze.uniforms.uAspect.value = aspect;
    const s = R.getDrawingBufferSize(new THREE.Vector2()); s.set(Math.max(4, Math.floor(s.x * k)), Math.max(4, Math.floor(s.y * k))); R.viewH = s.y; // (viewH: 지금 그리는 그림의 세로 픽셀)
    if (this.split) s.x = Math.floor(s.x / 2);
    if (this._buf && this._buf.x === s.x && this._buf.y === s.y) return; // 크기가 그대로면 다시 만들지 않음
    this._buf = s;
    this.post.setSize(s.x, s.y, k < 1); if (this.cityW) this.cityW.setSize(s.x, s.y);
  }

  // 멀리 단순한 모양으로 바꾸는 거리 (k = 1m 앞 1m가 몇 픽셀인지)
  _lodFor(k) {
    this._lodK = k;
    for (const g of [...(this._oppPool || []), this._meSport]) if (g) g.setDistances(this._lodDists());
    for (const g of [...(this._clsPool || []), this._meCls, ...(this._hrsPool || []), this._meHrs, ...(this._rcPool || []), ...(this._slPool || []), this._meSl, this._meRc]) if (g) g.setLodK(k);
    for (const g of Object.values(this._ghPool || {})) if (g.setLodK) g.setLodK(k); else g.setDistances(this._lodDists());
  }
  // 가로 시야각 h(도) → 세로 시야각 (42~vMax°, 보통 70°)
  _fovOf(h, vMax = 70) { return Math.min(vMax, Math.max(42, 2 * Math.atan(Math.tan((h * PI) / 360) / this.camera.aspect) * (180 / PI))); }
  _applyFov(h, vMax = 70) {
    this.camera.fov = this._fovOf(h, vMax);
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
    const B = BIKE_CAM, bk = this._bkK || 0, back = C.back + CF.back * s + bk * (B.air * (this._flK || 0) - (CF.back + B.near) * s), up = C.up + CF.up * s + bk * (0.35 * (this._flK || 0) - B.low * s); // (v0.162 오토바이: 빠를수록 가까이)
    const aim = Math.atan2(C.up - 0.6, C.back) + C.pitch; // 차 가운데(높이 0.6m)가 화면 가운데에서 이만큼 아래 (처음 자리 그대로)
    return { back: back + cs.z, up, x: cs.x, pitch: aim - Math.atan2(up - 0.6, back) };
  }

  // 속도감 (v0.025, v0.046 3인칭): 빠를수록 시야를 넓히고 화면 가장자리를 길게 흐림 (CHASE_FEEL), 부스트·사이드·부딪힘
  _speedFeel(dt, dash, calm = false) {
    const kmh = dash ? dash.kmh : 0, on = dash && dash.driving && !calm, CF = CHASE_FEEL;
    if (calm) { this._spd3 = 0; this._bst = 0; this._fovKick = 0; } // (v0.074 점프 장면: 멈춰 선 카메라라 속도감 없음)
    const t3 = on ? Math.min(1, Math.max(0, (kmh - CF.kmh[0]) / (CF.kmh[1] - CF.kmh[0]))) : 0;
    this._spd3 = (this._spd3 || 0) + (t3 * t3 * (3 - 2 * t3) - (this._spd3 || 0)) * (1 - Math.exp(-dt * 2.5));
    // 사이드브레이크를 당기면 잠깐 화면이 넓어졌다 돌아옴 (v0.039)
    if (dash && dash.hb && !this._hbWas) this._fovKick = 1;
    this._hbWas = !!(dash && dash.hb);
    if (dash && dash.gl && !this._glWas && !calm) { this._fovKick = 1.6; this._ca = Math.max(this._ca || 0, 0.85); } this._glWas = !!(dash && dash.gl); // (v0.163 8비트 글리치: 확 넓어지며 색이 갈라짐)
    if (dash && dash.leap && !this._lpWas && !calm) this._fovKick = 1.5; this._lpWas = !!(dash && dash.leap); // (필살기: 앞차로 뛰어듦)
    this._fovKick = (this._fovKick || 0) * Math.exp(-dt * 3.5);
    // (v0.048) 부스트: 켜면 시야가 확 넓어지고 가장자리가 더 흐름 (켜질 때 빨리, 꺼지면 천천히)
    const bTo = dash && dash.boost && on && kmh > 5 ? 1 : 0; // (v0.093 멈춰 선 로봇은 화면이 안 흐르게)
    const bk = this._bkK || 0, gentle = 1 - (1 - BIKE_CAM.calm) * bk; // (v0.175 오토바이는 확 넓어지지 않게)
    this._bst = (this._bst || 0) + (bTo - (this._bst || 0)) * (1 - Math.exp(-dt * (bTo ? 6 - 3 * bk : 2.2 - 0.8 * bk)));
    const h = calm ? JUMP_CAM.fov : this.hFov + (CF.fov + BIKE_CAM.fov * bk) * this._spd3 + (6 * this._fovKick + BOOST_FEEL.fov * this._bst) * gentle, vMax = CF.vMax + BOOST_FEEL.vMax * this._bst;
    if (!this.pick && (Math.abs(h - (this._hNow || 0)) > 0.04 || vMax !== this._vMax)) { this._hNow = h; this._vMax = vMax; this._applyFov(h, vMax); }
    const hz = this.post.haze.uniforms;
    hz.uBlur.value = on ? (CF.blur * Math.pow(this._spd3, 1.2) + BOOST_FEEL.blur * this._bst) * (this.block ? 0.22 : 1) /* 네모 세상은 네모가 또렷하게 보이는 게 멋이라 조금만 */ : 0;
    hz.uBlurIn.value = CF.blurIn;
    // (v0.049) 세게 부딪힘: 번쩍 + 가장자리 색 갈라짐 (그 화면만 — 2인용은 반쪽마다)
    const CF2 = CRASH_FEEL, hitV = dash && dash.hit ? dash.hit : 0;
    if (hitV > CF2.flash[0]) this._flash = Math.max(this._flash || 0, Math.min(CF2.flash[2], (hitV - CF2.flash[0]) * CF2.flash[1]));
    if (hitV > CF2.ca[0]) this._ca = Math.max(this._ca || 0, Math.min(1, (hitV - CF2.ca[0]) / (CF2.ca[1] - CF2.ca[0])));
    const fdt = dash && dash.rdt !== undefined ? dash.rdt : dt; // (슬로모션이어도 진짜 시간으로 사라짐)
    this._flash = (this._flash || 0) * Math.exp(-fdt * CF2.flashFade);
    this._ca = (this._ca || 0) * Math.exp(-fdt * CF2.caFade);
    const gu = this.post.grade.uniforms;
    gu.uFlash.value = this._flash > 0.003 && !(this.city || this.winter || this.block) ? this._flash : 0; // (도시는 어두워서 번쩍이 화면을 뿌옇게 만들어 끔 · v0.251 겨울과 네모 세상도: 밝기 40이던 화면이 한 장에 200까지 하얘졌음)
    gu.uCA.value = this._ca > 0.003 ? this._ca : 0;
  }

  // others: AI 차들 (보이는 모습: x, y, z, heading, pitch, u, delta)
  // dash: { kmh, driving, hit, hb, boost, rdt } (속도감·부딪힘·부스트)
  // opt: watch = 카메라가 따라가는 남의 차 (others 번호 — 관전·우승 차·2P), me = 그때 내 차 모습, show·orbit·jump·crash = 카메라
  // (v0.042 2인용) opt.split: 2P 화면 — watch = 2P 차 번호, me = 1P 차
  //   opt.shared === false: 같은 프레임 두 번째 화면 — 부스러기·연기·가드레일 조각·바퀴 돌림은 한 번만
  update(car, dt, others = [], dash = null, opt = {}) {
    this.use();
    const dc = opt.dc ?? dt, tO = (o) => (opt.dc === undefined ? dt : dc * ((o && o.slow) ?? 1)); // (필살기 '잔상': dt는 느려진 세상의 시간, dc는 카메라와 마라토너의 시간, tO는 그 탈것의 시간)
    const watch = opt.watch ?? -1, shared = opt.shared !== false, split = !!opt.split;
    this.car.position.set(car.x, car.z + 0.03, -car.y); // 차 그림과 같은 높이
    // 3인칭 카메라는 차 방향을 살짝 늦게 따라감 (미끄러질 때 차 옆모습이 조금 보이게, 덜 휙휙 돌게)
    if (this._camYaw !== undefined && Math.abs(car.x - this._camX) + Math.abs(car.y - this._camY) < 8) {
      // (v0.038 맵 밖으로 굴러가는 중엔 차 방향 대신 날아가는 쪽을 봄 — 구르며 방향이 휙휙 바뀌어도 카메라는 덜 돎)
      let want = car.heading;
      const Y = CAM_YAW, hbK = (this._hbCam += ((dash && dash.hb ? 1 : 0) - this._hbCam) * (1 - Math.exp(-dc / Y.hbIn)));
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
      this._camYaw += d * (1 - Math.exp(-dc * (Y.rate + (Y.hbRate - Y.rate) * hbK) * fastK * (this.camK || 1)));
    } else { this._camYaw = car.heading; this._hbCam = 0; }
    this._camX = car.x; this._camY = car.y;
    this.car.rotation.y = this._camYaw - PI / 2;
    if (this.rigIdx === 0) { // 헤드라이트는 1P 차에만
      const hd = car.heading - this._camYaw; // (카메라가 늦게 따라가도 헤드라이트는 차 방향 그대로)
      this.headlight.position.set(-2.2 * Math.sin(hd), 0.75, -2.2 * Math.cos(hd));
      this.headlight.target.position.set(-26 * Math.sin(hd), -1.1, -26 * Math.cos(hd));
    }
    if (this.back) { this.back.position.set(car.x, car.z + 0.03, -car.y); this.back.rotation.set(car.pitch, car.heading - PI / 2, car.roll || 0); }
    this.wreck.split = this.split;
    const fno = this._frameNo || 0, spin = (g, u, o) => { if (g.userData.spinF !== fno) { g.userData.spinF = fno; g.userData.spin += ((u || 0) / 0.33) * tO(o); } }; // (바퀴 돌림: 한 프레임에 한 번)
    const watchOut = !split && watch >= 0; // (한 화면에서 남의 차를 따라감: 관전·우승 차·리플레이)
    const blinkOff = (this.time * 7) % 1 < 0.4; // (v0.110 부서졌다 막 다시 나온 차: 깜빡깜빡)
    // 내 차 모습: 남의 차를 따라가는 화면이면 내 자리에 (2인용 2P 화면이면 1P 차)
    const meV = split || watchOut ? opt.me : car, mo0 = meV ? this._meOutside() : this.meOut;
    const D = this._swapDraw(mo0, meV, others, dt, shared), mo = D ? D[0] : mo0, opp = D ? D.slice(1) : this.opponents; // (v0.150 자리 뺏기: 바뀐 모습)
    others.forEach((o, k) => {
      const g = opp[k];
      if (!g) return;
      g.visible = !o.hide && !(o.blink && blinkOff); // (hide: v0.115 시상대에 안 선 차)
      g.position.set(o.x, o.z + (g.rc || g.bike || g.bit ? 0.006 : 0.03), -o.y);
      if (D) this._swPos(g, k + 1);
      g.rotation.set(o.pitch, o.heading - PI / 2, o.roll || 0);
      spin(g, o.u, o);
      g.setWheels(g.userData.spin, o.delta || 0);
      if (g.bike || g.bit) g.noShade = !!(this.pick && this.pick.noShade);
      if (g.classic || g.horse || g.rc || g.runner || g.sled || g.bike || g.bit) { g.drive(o, g.userData.driveF === fno ? 0 : tO(o), this.time); g.userData.driveF = fno; } // (v0.080 부스트 = 로봇 변신, 한 프레임에 한 번)
      this._flat(g);
    });
    if (mo) {
      mo.visible = !!meV && !meV.hide && !(meV.blink && blinkOff); // (hide: v0.161 선택창 자리 뺏기 시범 — 남의 차 안에 앉은 동안)
      if (meV) {
        mo.position.set(meV.x, meV.z + (mo.rc || mo.bike || mo.bit ? 0.006 : 0.03), -meV.y);
        if (D) this._swPos(mo, 0);
        mo.rotation.set(meV.pitch, meV.heading - PI / 2, meV.roll || 0);
        spin(mo, meV.wu ?? meV.u, meV); // (wu: v0.098 선택창 무대에서 제자리로 도는 바퀴)
        mo.setWheels(mo.userData.spin, meV.delta || 0);
        if (mo.bike || mo.bit) mo.noShade = !!(this.pick && this.pick.noShade);
        if (mo.classic || mo.horse || mo.rc || mo.runner || mo.sled || mo.bike || mo.bit) { mo.drive(meV, mo.userData.driveF === fno ? 0 : tO(meV), this.time); mo.userData.driveF = fno; }
        this._flat(mo);
      }
    }
    if (D) this._swExtra(shared ? dt : 0); // (v0.153 자리 뺏기 움직임)
    if (shared) this._ghost(opt.ghost || null, dt, car); // (v0.103)
    if (shared) { const L = [[mo, meV], ...others.map((o, k) => [opp[k], o && !o.hide ? o : null])]; this._operators(L, dt, !!opt.show); this.armV.update(L, dt, this.wreck, this.pick ? null : this.wreck.track); if (!this.pick) { this._skillFx(L, dt); if (this.ultV) { this.ultV.dc = dc; this.ultV.update(L, dt, this.wreck, this.post.exposure * (this.cityW ? 1.25 : 1)); } } else if (this.rcWave) this.rcWave.update(dt); for (const [g] of L) if (g && g.rc) g.showOp = !!(this.pick || opt.show); } // (v0.131)
    // (v0.080) 3인칭 카메라가 따라가는 차가 클래식 로봇이면 카메라를 위·뒤로 (키 4.6m)
    const fm = split || watchOut ? opp[watch] : mo; if (fm && fm.bike) fm.userData.look.eyeT = this.wreck.t; // (eyeT: 이 오토바이를 바로 뒤에서 보는 화면이 있음 — 2P·관전에서도 뒷불 빛 꼬리를 짧게, js/bike/fx.js)
    this._tall = fm && fm.classic ? this.classicKit.tf.robotK(fm.k) : fm && fm.horse ? 0.16 : fm && fm.sled ? 0 : fm && fm.rc ? 0.1 * (fm.big - 1) : 0; this._small = (this._small || 0) + ((fm && fm.rc ? 1 - Math.min(1, (fm.big - 1) / 5) : fm && fm.runner ? 0.3 : fm && fm.bike ? 0.15 : 0) - (this._small || 0)) * (1 - Math.exp(-dc * 8)); // (v0.095 말: 차보다 커서 카메라를 조금 위로)
    // 부서짐 (v0.034): 카메라가 따라가는 내 차 먼저, 그다음 남의 차
    if (shared) {
      if (!watchOut) { this._bind(mo.userData.look, car.dmg); this._fxCar(mo, car, 0, tO(car), true); }
      if (watchOut) this.wreck.view.set(car.x, car.z, -car.y); // (v0.094 관전·리플레이: 보는 차 둘레의 연기·먼지·조각이 나오게 — 예전엔 내 차가 선 자리 기준이라 멀면 안 나왔음)
      others.forEach((o, k) => { const g = opp[k]; if (g) this._fxCar(g, o, k + 1, tO(o)); });
      if (watchOut && opt.me && mo) { this._bind(mo.userData.look, opt.me.dmg); this._fxCar(mo, opt.me, 0, dt); }
      this.wreck.update(dt);
    } else if (split && mo && opt.me) { this._bind(mo.userData.look, opt.me.dmg); mo.userData.look.sync(opt.me.dmg); } // (두 번째 화면: 조각·연기는 첫 화면에서 이미)
    if (shared) this._rails(dt);
    { // (v0.162) 오토바이를 따라가는 화면인가 0~1 · 공중에서 도는 중인가 0~1
      const b = fm && fm.bike && !fm.down ? 1 : 0, e = 1 - Math.exp(-dc * 6); this._bkK = (this._bkK || 0) + (b - (this._bkK || 0)) * e; this._flK = (this._flK || 0) + ((b && fm.flK ? Math.min(1, fm.flK * 1.6) : 0) - (this._flK || 0)) * e;
    }
    this._speedFeel(dc, dash, !!(opt.jump || opt.pick || opt.own));
    // 3인칭 (v0.036): 차 뒤 위
    const k3 = this._chaseFeel(dc, car, dash);
    this.cam.position.set(k3.x, k3.up + 2.4 * (this._tall || 0), k3.back + 3.2 * (this._tall || 0)); // (v0.080 클래식 로봇: 위·뒤로)
    if (fm && fm.sled) { this.cam.position.z += SLED_CAM.back; this.cam.position.y += SLED_CAM.up; k3.pitch += SLED_CAM.pitch; }
    if (this._small > 0.01) { const C = RC_CAM, k = this._small, back = this.cam.position.z; this.cam.position.set(k3.x * (1 - 0.4 * k), k3.up + (C.up + (k3.up - CHASE.up) * 0.4 - k3.up) * k, back + (C.back + (back - CHASE.back) * 0.5 - back) * k); k3.pitch += C.pitch * k; } // (v0.131 RC카: 낮고 가까이)
    let neonYaw = 0;
    { // (필살기 '잔상') 켜는 순간 등 뒤로 살짝 다가갔다가, 잔상이 보이게 뒤로 물러남
      if (!(this._nk > 0.003) && fm && fm.runner) this._ns = this._outside(split || watchOut ? others[watch] : meV);
      const on = fm && fm.runner && fm.rush > 0 ? fm.rush : 0, hold = on && fm.userData.th < 0.055 ? 1 : 0, r = dash && dash.rdt !== undefined ? dash.rdt : dc; this._nk = (this._nk || 0) + ((hold ? 0 : on) - (this._nk || 0)) * (1 - Math.exp(-dc * (on ? 4.5 : 2.6))); this._nf = (this._nf || 0) + (hold - (this._nf || 0)) * (1 - Math.exp(-r * (hold ? 9 : 7)));
      if (this._nk > 0.003) this.post.haze.uniforms.uBlur.value *= 1 - (1 - NEON_CAM.blur) * this._nk; // (느려진 세상은 또렷하게)
      if (this._nk + this._nf > 0.003) { const k = this._nk, f = this._nf, p = this.cam.position; p.z += NEON_CAM.back * k - NEON_CAM.near * f; p.y += NEON_CAM.up * k - NEON_CAM.low * f; k3.pitch += NEON_CAM.pitch * k + NEON_CAM.look * f; neonYaw = NEON_CAM.yaw * k * this._ns; p.x += NEON_CAM.side * k * this._ns; }
    }
    const thYaw = this._throwCam(fm && fm.classic ? (split || watchOut ? others[watch] : meV) : null, k3, dc); // (필살기 '던지기')
    const armYaw = this.armV.cam(opt.jump || opt.pick || opt.show || opt.crash || opt.own ? null : fm, this._armC || (this._armC = {}), this.cam.position, dc); // (v0.245 '로봇 팔')
    this.cam.rotation.set(k3.pitch + (this._armC.p || 0), thYaw + neonYaw + armYaw, this.viewRoll); // (폰 한 대 모드: 폰을 돌려도 세상은 수평)
    const ln = bikeTilt(this, fm && fm.bike ? fm.lean * (1 - fm.fall) : 0, dc, this.camK || 1);
    if (ln) { // (v0.162) 바퀴가 땅에 닿은 앞뒤 축을 중심으로 카메라 자리와 방향을 같이 돌림
      const c = Math.cos(ln), s = Math.sin(ln), p = this.cam.position, x = p.x, y = p.y; p.x = x * c - y * s; p.y = x * s + y * c;
      this.cam.quaternion.premultiply((this._lnQ || (this._lnQ = new THREE.Quaternion())).setFromAxisAngle(AXIS_Z, ln));
    }
    if (opt.orbit) { // (v0.055) 우승 차 둘레를 천천히 돎
      const O = { ...WIN_ORBIT, ...(opt.orbit.cam || {}) }, th = O.from + (O.turn ?? O.speed) * opt.orbit.t; // (v0.057 리플레이는 항목마다 카메라를 바꿈)
      this.cam.position.set(O.r * Math.sin(th), O.h, O.r * Math.cos(th));
      const yaw = O.shift ? Math.atan(O.shift * Math.tan((this.camera.fov * PI) / 360) * this.camera.aspect) : 0; // (v0.112 왼쪽 순위판에 안 가리게 차를 화면 오른쪽으로 shift만큼, 반 화면 = 1)
      this.cam.rotation.set(-Math.atan2(O.h - O.look, O.r), th + yaw, 0);
    }
    if (opt.show) { // (v0.071 처음 화면) 해 쪽(수평)을 보고, 차는 그 왼쪽 shift만큼 — 맵·출발 방향이 달라도 노을이 차 뒤로
      const S = SHOW, sd = this.sky.uniforms.uSunDir.value;
      const q = this.car.getWorldQuaternion(this._shQ || (this._shQ = new THREE.Quaternion())).invert();
      const ld = (this._shV || (this._shV = new THREE.Vector3())).set(sd.x, 0, sd.z).applyQuaternion(q);
      const rc = !!(mo && mo.rc), face = Math.atan2(-ld.x, -ld.z), to = face + S.shift, r = (rc ? 3.3 : mo && mo.runner ? 3.4 : S.r) * Math.max(1, this.camera.aspect / (16 / 9)); // (폰처럼 넓은 화면은 위아래가 좁아서 조금 멀리)
      this.cam.position.set(r * Math.sin(to), rc ? 1.0 : S.h, r * Math.cos(to));
      this.cam.rotation.set(rc ? 0 : S.pitch, face, 0);
    }
    if (opt.jump) { // (v0.074 점프대 첫 점프) 세상에 멈춰 선 옆 카메라 (차에 붙은 카메라 자리로 바꿔 넣음)
      const J = fm && fm.bike ? JUMP_BIKE : JUMP_CAM, a = opt.jump, sd = this.sky.uniforms.uSunDir.value;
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
    } else if (opt.crash && !(fm && fm.bike && fm.down)) { // (v0.049 큰 사고 슬로모션) 차 옆 앞에서 차를 보며 천천히 돎 — 왼쪽·오른쪽은 사고마다
      const CC = opt.crash.held ? HELD_CAM : CRASH_FEEL.cam; if ((this.city || this.block) && !(this._cwA && this._cwA.k <= opt.crash.k)) this._cwA = this._crashAngle(CC, opt.crash.side); if (this._cwA) this._cwA.k = opt.crash.k; // (도시: 빌딩 밖에서 깨진 창이 보이게)
      const th = this._cwA ? this._cwA.from + this._cwA.turn * opt.crash.k : opt.crash.side * (CC.from + CC.turn * opt.crash.k);
      const rg = fm && fm.horse && fm.down ? fm.rag : null; let dy = 0; if (rg) { for (let i = 0; i < rg.core; i++) dy += rg.x[i].y; dy = Math.max(0, Math.min(4, dy / rg.core - this.car.position.y - 0.9)); } this._cwY = dy; // (v0.242 공중에서 부딪혀 떨어지는 말: 물리보다 늦게 떨어지는 몸을 봄 — 예전엔 말이 화면 위로 벗어났음)
      this.cam.position.set(CC.r * Math.sin(th), CC.h + dy, CC.r * Math.cos(th)); // (차 기준: 각 0 = 바로 뒤)
      this.cam.rotation.set(-Math.atan2(CC.h - 0.6, CC.r), th, 0); // 차 가운데를 봄
    }
    if (!opt.crash) this._cwA = null;
    if (this.city && !opt.jump && !opt.show && !opt.pick) { this._wallCam(dc); this._lidCam(dc, !!opt.crash); }
    const own = !opt.pick && opt.own && this._ownCam(opt.own.slot, dc); // (v0.160)
    if (!own && !opt.pick && !opt.jump && !opt.orbit && !opt.show) this._riderCam(fm && fm.bike ? fm : null, dc); else this._rdK = 0; // (v0.161)
    if (this.ultV) { const v = split || watchOut ? others[watch] : meV, ok = fm && fm.bike && !own && !opt.pick && !opt.jump && !opt.orbit && !opt.show && !opt.crash; this.ultV.eye(this, ok ? fm : null, ok ? v : null, dc); const bt = fm && fm.bit && !own && !opt.pick && !opt.jump && !opt.orbit && !opt.show && !opt.crash; this._sky1 = this.ultV.sky(this, bt ? fm : null, bt ? v : null, dc); const rt = fm && fm.rc && !own && !opt.pick && !opt.jump && !opt.orbit && !opt.show && !opt.crash; this.ultV.volt(this, rt ? fm : null, rt ? v : null, dc); } // (필살기 '오토바이 날리기': 레이서의 눈으로 · '슈팅 모드': 위에서 내려다봄 · '배터리 과충전': 낮고 넓게, 끝에는 앞에서)
    if (opt.start < 2) this._startCam(opt.start); // (v0.210)
    if (opt.pick) this._pickCam(opt.pick); // (v0.098 탈것 고르기 무대)
    this._fmK = 0; const DF = this.post.dofU; if (DF) DF.uDof.value.x = 0; const film = this.film && this.film(this, fm, dc); if (film) { this._filmT = 3; this._filmCam(film); if (film.near) this._filmHide(film, fm, opp, mo); } else if (this._fmN) this._filmNear(0); // (v0.163 시험·촬영용: 밖에서 정한 카메라 · v0.248 필살기 컷신)
    if (own) { const cp = this.cam.getWorldPosition(this._chaseP || (this._chaseP = new THREE.Vector3())); for (const g of opp) if (g && g.visible && g.position.distanceToSquared(cp) < 6) g.visible = false; } // (카메라를 뚫고 지나가는 차)
    if (!opt.jump && !opt.pick && !own && !film) {
      this.car.updateMatrixWorld(true);
      let cp = this.cam.getWorldPosition(this._chaseP || (this._chaseP = new THREE.Vector3()));
      // (v0.040 맵 밖) 비탈을 내려갈 때 카메라가 뒤쪽 땅 속으로 들어가지 않게: 땅보다 1m 위로 올리고 그만큼 더 내려다봄
      const gh = this.terrain.heightAt(cp.x, -cp.z), need = gh + 1.0 - 0.45 * (this._small || 0) - cp.y;
      const lift0 = this._camLift || 0, want = Math.max(0, need);
      this._camLift = want > lift0 ? want : lift0 + (want - lift0) * (1 - Math.exp(-dt * 4)); // 올릴 땐 바로, 내릴 땐 천천히
      if (this._camLift > 0.01) {
        this.cam.position.y += this._camLift;
        this.cam.rotation.x -= Math.atan2(this._camLift, CHASE.back) * 0.8;
        this.car.updateMatrixWorld(true);
        cp = this.cam.getWorldPosition(cp);
      }
      // (v0.040 사용자 요청 "다른차가 화면 가장자리에 있을 때 갑자기 생기는 일 없게": 예전엔 카메라 4.4m 안의 차를 다 숨겨서
      //  옆으로 지나가는 차가 화면 아래 귀퉁이에서 갑자기 나타났음 → 카메라가 그 차 몸통(+ 가까이 잘리는 0.8m) 안에 들어갈 때만 숨김)
      const lp = this._chaseL || (this._chaseL = new THREE.Vector3());
      // (v0.095) 사람: 말 위 25m 넘으면 단순한 모양, 차 안은 30m 넘으면 안 그림
      for (const g of [...opp, mo]) if (g && g.runner) g.far(g.position.distanceToSquared(cp) > 625); else if (g && g.rider) { const d2 = g.position.distanceToSquared(cp); if (g.horse) g.rider.far(d2 > 625); else if (g.sled || g.bike) g.rider.far(d2 > 625); else g.rider.visible = d2 < 900 && !g.userData.swHide; }
      for (const g of opp) {
        if (!g || !g.visible) continue;
        g.updateMatrixWorld(); g.worldToLocal(lp.copy(cp));
        if (g.runner || g.bike ? Math.abs(lp.x) < 0.6 && lp.y < 2 && lp.y > -0.4 && Math.abs(lp.z) < 0.7 : g.rc ? Math.abs(lp.x) < 0.7 && lp.y < 0.8 && lp.y > -0.4 && Math.abs(lp.z) < 0.9 : Math.abs(lp.x) < 1.0 + 0.8 && lp.y < 1.25 + 0.8 && lp.y > -0.8 && Math.abs(lp.z) < 2.35 + 0.8) g.visible = false;
      }
    }
    if (this.ultV) { this.car.updateMatrixWorld(true); const O = this.ultV.neon.look(this, fm, opt.pick || opt.show ? null : split || watchOut ? others[watch] : meV), u = this.post.grade && this.post.grade.uniforms.uNeo; if (u) u.value.set(O.k, O.r, O.x, O.y); const fv = opt.pick || opt.show ? null : split || watchOut ? others[watch] : meV, F = this.post.grade && this.post.grade.uniforms.uFilm; this._flm = (this._flm || 0) + ((fv && fv.ult ? 1 : 0) - (this._flm || 0)) * (1 - Math.exp(-dc * 5)); if (F) F.value = this._flm < 0.004 ? 0 : this._flm; const X = this.post.grade && this.post.grade.uniforms.uPix; if (X) { const h = this.post.uRes ? this.post.uRes.value.y : 720, n = Math.max(1, Math.round(h / SKY.pix)), k = this.cutOut && this.cutOut[this.rigIdx || 0] ? 0 : this._sky1 || 0; X.value = k > 0.03 && n > 1 ? h / (1 + (n - 1) * Math.min(1, k * 1.25)) : 0; } } // (필살기 '잔상': 이 화면의 색)
  }

  // (v0.210) 출발 전: 신호등을 크게 비추다가(k 0) 물러나 차들 위를 넘어 차 뒤로(k 1) — 늘 앞을 봐서 신호등이 화면에서 안 나감. 출발하면(k 1~2) 들었던 고개를 내림
  _startCam(k) {
    const C = START_CAM, t = this.track, c = this.cam, half = Math.tan((this.camera.fov * PI) / 360), sm = (v) => v * v * (3 - 2 * v), V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), o = this._stO || (this._stO = { p: V(), l: V(), w: V(), a: Q(), b: Q(), q: Q(), z: Q(), m: new THREE.Matrix4() });
    this.car.updateMatrixWorld(true); this.car.localToWorld(o.w.copy(c.position));
    const away = -((o.w.x - t.x[0]) * t.tx[0] - (o.w.z + t.y[0]) * t.ty[0]); // 출발선까지 (m)
    if (away > 1) c.rotation.x += Math.max(0, Math.atan2(t.z[0] + C.high - o.w.y, away) - c.rotation.x - Math.atan(half * (1 - 2 * (this.split ? C.top2 : C.top)))) * (1 - sm(Math.max(0, k - 1)));
    if (k >= 1) return;
    // 길 가운데에서 d만큼 왼쪽, 출발선 back m 앞
    const back = Math.max(C.near, C.wide / (2 * half * this.camera.aspect)), i = (t.count - Math.round(back / t.seg)) % t.count, at = (v, n, up) => v.set(t.x[n] - t.ty[n] * C.d, t.z[0] + up, -(t.y[n] + t.tx[n] * C.d)), e = sm(k);
    this.car.getWorldQuaternion(o.a); o.b.copy(o.a).multiply(c.quaternion); at(o.p, i, C.up); at(o.l, 0, C.look);
    o.q.setFromRotationMatrix(o.m.lookAt(o.p, o.l, c.up)).multiply(o.z.setFromAxisAngle(AXIS_Z, this.viewRoll)).slerp(o.b, e); // (폰 한 대: 폰을 돌려도 세상은 수평)
    o.p.lerp(o.w, e); o.p.y += C.hop * Math.sin(PI * e);
    c.position.copy(this.car.worldToLocal(o.p)); c.quaternion.copy(o.a.invert().multiply(o.q));
  }

  // (도시) 차에서 카메라 자리(차 기준)까지 벽에 안 막힌 비율 0~1. fix: 벽에 살짝 묻힌 자리는 v를 옆으로 밀어냄
  _wallFree(v, fix = false) {
    const B = this._cwB || (this._cwB = []), a = this.car.position, p = (this._cwW || (this._cwW = new THREE.Vector3())).copy(v), ob = this.track.obstacles; this.car.updateMatrixWorld(true); this.car.localToWorld(p); const b = [p.x, -p.z, p.y];
    if (fix) { push(ob, b, B); v.copy(this.car.worldToLocal(p.set(b[0], b[2], -b[1]))); } return reach(ob, [a.x, -a.z, a.y + 1], b, B);
  }
  // (도시) 사고 카메라: 방금 깬 벽이 있으면 그 벽을 마주 보는 쪽에서
  _crashAngle(CC, side) {
    const v = this._cwV || (this._cwV = new THREE.Vector3()); if (this.block) { this.car.updateMatrixWorld(true); return crashAngle((a) => this.blockW.camFree(this.car.localToWorld(v.set(CC.r * Math.sin(a), CC.h, CC.r * Math.cos(a))), this.car.position), side, CC.from, CC.turn); } // (네모 세상: 난간과 구경꾼에 안 가리게)
    const h = this.cityW.view.life.brk.last; let wall = null; this.car.updateMatrixWorld(true);
    if (h && this.cityW.U.uTime.value - h.t < 1.5 && h.p.distanceTo(this.car.position) < 9) { v.copy(h.n).transformDirection(new THREE.Matrix4().copy(this.car.matrixWorld).invert()); wall = Math.atan2(v.x, v.z); }
    const O = this.track.over, A = this.car.position; return crashAngle((a) => { const k = this._wallFree(v.set(CC.r * Math.sin(a), CC.h, CC.r * Math.cos(a))); if (!O) return k; const p = this.car.localToWorld(v.set(CC.r * Math.sin(a), CC.h, CC.r * Math.cos(a))); return Math.min(k, O.free([A.x, -A.z, A.y + 1], [p.x, -p.z, p.y])); }, side, CC.from, CC.turn, wall); // (v0.242 터널 천장 속에서 안 보게)
  }
  // (도시) 카메라와 차 사이에 건물 벽이 있으면 벽 앞까지 당기고, 가까운 만큼 위에서 내려다봄. 당길 땐 바로, 풀 땐 천천히
  // (필살기 '던지기') v = 따라가는 클래식의 보기. 카메라 자리(this.cam)와 k3.pitch를 바꾸고 옆으로 돌릴 각을 돌려줌
  // (필살기 '잔상') 카메라가 비켜설 쪽: 앞길이 굽는 바깥쪽 (곧으면 길 가운데 쪽). 1 오른쪽 · −1 왼쪽
  _outside(v) { const T = this.track, N = T && T.count; if (!v || !N) return 1; const j = (((v.hint | 0) % N) + N) % N, q = (j + Math.round(130 / T.seg)) % N, c = T.tx[j] * T.ty[q] - T.ty[j] * T.tx[q]; return Math.abs(c) > 0.15 ? Math.sign(c) : (v.d || 0) < -0.5 ? -1 : 1; }
  _throwCam(v, k3, dt) {
    const C = THROW_CAM, tp = v ? v.th || 0 : 0, on = tp > 0.5 && tp < 3.55 ? 1 : 0, was = this._thP || 0, p = this.cam.position; this._thP = tp;
    if (tp >= 1 && was < 1 && was > 0) { this._qk = 1; this._qt = 0; } if (tp >= 3 && was < 3 && was > 1) { this._qk = Math.max(this._qk || 0, 0.55); this._qt = 0; } // 쿵: 내려앉을 때 · 놓을 때
    if (on && !(this._thK > 0.02)) this._thS = (v.d || 0) > 0 ? 1 : -1; // (길 가운데 쪽으로 비켜서 봄: + = 오른쪽)
    this._thK = (this._thK || 0) + (on - (this._thK || 0)) * (1 - Math.exp(-dt * C.rate[on ? 0 : 1])); const k0 = this._thK, k = k0 * k0 * (3 - 2 * k0); let yaw = 0;
    if (k > 0.002) { const x = C.x * this._thS; p.x += (x - p.x) * k; p.y += (C.up - p.y) * k; p.z += (C.back - p.z) * k; k3.pitch += (C.pitch - k3.pitch) * k; yaw = Math.atan2(x, C.back) * C.aim * k; }
    const hs = this.ultV ? this.ultV.shake : 0; if (hs > 0.02) { const t = this.time, w = hs * hs; p.y += 0.055 * w * (Math.sin(t * 71) * 0.6 + Math.sin(t * 47 + 1.3) * 0.6); p.x += 0.03 * w * Math.sin(t * 58 + 0.4); } // (필살기 '말 떼': 땅울림)
    if (this._qk > 0.01) { this._qt += dt; this._qk *= Math.exp(-dt * 6.5); p.y -= 0.24 * this._qk * Math.cos(this._qt * 34); p.x += 0.07 * this._qk * Math.sin(this._qt * 41); }
    return yaw;
  }
  // (v0.242) 터널 천장: 날거나 뛰면서 터널에 들어가도 카메라가 천장을 뚫지 않게 들머리 앞에서부터 낮춤 (예전엔 화면이 천장 속과 지붕 위를 지나갔음)
  _lidCam(dt, aim = false) {
    const O = this.track.over, c = this.car.position; if (!O || c.y > (this.track.roof || 0) - 0.6) { this._lidK = 0; return; }
    this.car.updateMatrixWorld(true); const p = this.cam.getWorldPosition(this._lidP || (this._lidP = new THREE.Vector3())), q = this.track.closest(p.x, -p.z, -1, c.y, this._lidQ || (this._lidQ = {})), want = Math.max(0, p.y - O.lid(q, LID)), was = this._lidK || 0, k = (this._lidK = want > was ? want : was + (want - was) * (1 - Math.exp(-dt * LID.back)));
    if (k > 0.01) { const m = this.cam.position; m.y -= k; if (aim) this.cam.rotation.x = -Math.atan2(m.y - 0.6 - (this._cwY || 0), Math.hypot(m.x, m.z)); else this.cam.rotation.x += Math.atan2(k, CHASE.back) * LID.look; } // (aim: 사고 카메라는 낮아져도 차 가운데를 봄)
  }
  _wallCam(dt) {
    const p = this.cam.position, d = Math.hypot(p.x, p.z), y = p.y, a = Math.atan2(p.x, p.z), k = Math.max(0.06, this._wallFree(p, true)), was = this._cwK ?? 1; this.cam.rotation.y += Math.atan2(p.x, p.z) - a; // (옆으로 밀린 만큼 차 쪽으로 돌아봄)
    this._cwK = k < was ? k : was + (k - was) * (1 - Math.exp(-dt * 3)); if (this._cwK > 0.995) return;
    const e = this._cwK; p.set(p.x * e, 1 + (y - 1) * e + (1 - e) * 1.7, p.z * e); this.cam.rotation.x += 0.75 * (Math.atan2(y - 0.6, d) - Math.atan2(p.y - 0.6, d * e));
  }

  // (v0.161 사용자 "오토바이 사람 날아갈 때 사람 쪽으로 시점 가게") 넘어진 오토바이 대신 튕겨 나가 구르는 레이서를 뒤에서 따라 봄 → 다시 올라타면 오토바이 뒤로
  _riderCam(g, dt) {
    const C = BIKE_CAM, rag = g && g.down && g.rider ? g.rider.rag : null, was = this._rdK || 0, k = (this._rdK = g ? Math.max(0, Math.min(1, was + (rag ? dt / C.in : -dt / C.out))) : 0);
    if (k <= 0) return;
    const T = this._rdT || (this._rdT = new THREE.Vector3()), D = this._rdD || (this._rdD = new THREE.Vector3()), w = this._rdW || (this._rdW = new THREE.Vector3()), p = this._rdP || (this._rdP = new THREE.Vector3());
    if (rag) { w.set(0, 0, 0); for (let i = 0; i < 4; i++) w.addScaledVector(rag.x[i], 0.25); } else w.copy(g.position).y += 1.0; // 몸 가운데 (어깨·엉덩이)
    const W0 = this._rdL || (this._rdL = new THREE.Vector3()); // (지난 프레임 자리: 사람이 움직인 만큼은 바로 따라가고 남은 차이만 부드럽게 — 빠를 때 멀어지지 않게)
    if (was <= 0 || T.distanceToSquared(w) > 900) { T.copy(w); D.set(0, 0, 0); } else { // (30m 넘게 멀면 복귀로 옮겨진 것 — 예전엔 카메라가 옛 자리에서 날아왔음)
      if (W0.distanceToSquared(w) < 9) T.add(w).sub(W0); T.lerp(w, 1 - Math.exp(-dt * (rag ? 12 : 6))); } W0.copy(w);
    if (rag) { p.set(0, 0, 0); for (let i = 0; i < 4; i++) p.add(rag.x[i]).sub(rag.o[i]); p.y = 0; const L = p.length(); if (L > 0.06) D.lerp(p.divideScalar(L), D.lengthSq() ? 1 - Math.exp(-dt * 3) : 1); } // 날아가는 쪽 (거의 멈추면 그대로)
    this.car.updateMatrixWorld(true);
    if (D.lengthSq() < 0.01) D.set(0, 0, -1).transformDirection(this.car.matrixWorld); D.y = 0; D.normalize();
    const cp = this.cam.getWorldPosition(this._rdC || (this._rdC = new THREE.Vector3())), cq = this.cam.getWorldQuaternion(this._rdQ || (this._rdQ = new THREE.Quaternion())), e = k * k * (3 - 2 * k);
    p.copy(T).addScaledVector(D, -C.back); p.y = Math.max(T.y + C.up, this.terrain.heightAt(p.x, -p.z) + 1.0);
    if (this.city) { // (도시) 벽에 부딪혀 튕겨 나온 사람: 카메라 자리가 빌딩 안이면 트인 쪽으로 돌아가서 봄
      const ob = this.track.obstacles, B = this._cwB || (this._cwB = []), a = [T.x, -T.z, T.y + 0.3], ox = p.x - T.x, oy = T.z - p.z, w = around(ob, a, ox, oy, p.y, was > 0 ? this._rdA || 0 : 0, B), g = Math.atan2(Math.sin(w - (this._rdA || 0)), Math.cos(w - (this._rdA || 0)));
      this._rdA = was > 0 ? this._rdA + g * (1 - Math.exp(-dt * 7)) : w; const c = Math.cos(this._rdA), s = Math.sin(this._rdA), b = push(ob, [a[0] + ox * c - oy * s, a[1] + ox * s + oy * c, p.y], B), f = Math.max(0.12, reach(ob, a, b, B)); p.set(T.x + (b[0] - T.x) * f, p.y + (1 - f) * 0.9, T.z - (b[1] + T.z) * f);
    }
    cp.lerp(p, e);
    const qw = (this._jcQ || (this._jcQ = new THREE.Quaternion())).setFromRotationMatrix((this._jcM || (this._jcM = new THREE.Matrix4())).lookAt(cp, w.copy(T).setY(T.y + 0.15), UP_Y));
    cq.slerp(qw, e);
    this.cam.quaternion.copy(this.car.getWorldQuaternion(this._jcQ2 || (this._jcQ2 = new THREE.Quaternion())).invert().multiply(cq)); this.cam.position.copy(this.car.worldToLocal(cp));
  }

  // (v0.163) 밖에서 정한 카메라 (시험 사진·홍보영상 촬영 — 게임에선 안 씀): world.film = (world, 보는 차) => ({ pos, look: [x, y, z] 화면 좌표, fov, roll })
  _filmCam(F) {
    const p = this._fmP || (this._fmP = new THREE.Vector3()), t = this._fmT || (this._fmT = new THREE.Vector3()), q = (this._fmQ || (this._fmQ = new THREE.Quaternion())).setFromRotationMatrix((this._fmM || (this._fmM = new THREE.Matrix4())).lookAt(p.set(...F.pos), t.set(...F.look), UP_Y));
    if (F.roll) q.multiply((this._fmR || (this._fmR = new THREE.Quaternion())).setFromAxisAngle(AXIS_Z, F.roll));
    this.car.updateMatrixWorld(true); this.cam.quaternion.copy(this.car.getWorldQuaternion(this._fmR2 || (this._fmR2 = new THREE.Quaternion())).invert().multiply(q)); this.cam.position.copy(this.car.worldToLocal(p)); this._camLift = 0;
    if (F.fov && this.camera.fov !== F.fov) { this.camera.fov = F.fov; this.camera.updateProjectionMatrix(); } this._hNow = -1; // (다음 장에 보통 카메라로 돌아가면 시야를 다시 맞춤)
    if (F.near) this._filmNear(F.near); if (F.dof && this.post.dofU && !this.Q.cheap) { this.post.dofU.uDof.value.set(F.dof[0], F.dof[1], F.dof[2], 0); this.post.dofU.uWhip.value.set(F.whip ? F.whip[0] : 0, F.whip ? F.whip[1] : 0); }
    if (F.key) { const k = F.key.k ?? 1, a = this.headlight.position, b = this.headlight.target.position; p.set(...F.key.pos); t.set(...F.key.to); this.car.worldToLocal(p); this.car.worldToLocal(t); if (k < 1) { a.lerp(p, k); b.lerp(t, k); } else { a.copy(p); b.copy(t); } this._fmK = F.key.i; this._fmQk = k; } // (v0.243 카메라 어깨 위에서 비추는 등: 밤 맵에서 주인공이 보이게 · k: 헤드라이트로 돌아가는 동안)
  }
  // (v0.248 필살기 컷신) 카메라가 탈것 바로 앞까지 가므로 가까운 것도 그림. n 0이면 원래대로 (전투기·1인칭 카메라가 정한 값은 그대로)
  _filmNear(n) { const c = this.camera, S = this._fmN; if (n) { if (!S) this._fmN = { was: c.near, set: n }; else if (c.near !== S.set) S.was = c.near; const to = Math.min(n, this._fmN.was); this._fmN.set = to; if (c.near !== to) { c.near = to; c.updateProjectionMatrix(); } } else { this._fmN = null; if (c.near === S.set && c.near !== S.was) { c.near = S.was; c.updateProjectionMatrix(); } } }
  // 스포트라이트 하나의 세기: 평소에는 헤드라이트(base), 무대나 컷신에서는 주인공을 비추는 등
  spotI(base) { return this.pick ? this.pick.keyI : this._fmK ? base + (this._fmK - base) * (this._fmQk ?? 1) : base; }
  // 컷신 카메라에 바짝 붙었거나 카메라와 주인공 사이를 막은 남의 차는 안 그림
  _filmHide(F, fm, opp, mo) { const p = this._fmP, h = F.hero, hx = h ? h[0] - p.x : 0, hz = h ? h[2] - p.z : 0, D = Math.hypot(hx, hz) || 1; [mo, ...opp].forEach((g, i) => { if (!g || g === fm || i === F.keep || !g.visible || !g.position) return; const small = g.runner || g.bike || g.rc, x = g.position.x - p.x, z = g.position.z - p.z, d = Math.hypot(x, z), t = (x * hx + z * hz) / D, w = Math.abs(x * hz - z * hx) / D; if (p.y - g.position.y < 2.6 && (d < (small ? 0.9 : 2.7) || (h && t > 0 && t < D - 2.6 && w < (small ? 0.7 : 2.0)))) g.visible = false; }); }
  // 지금 카메라의 자리와 방향 (코스 좌표: x 동쪽, y 북쪽, z 위 · yaw 보는 쪽, pitch 위로 +, f 세로 시야) — 컷신이 여기로 돌아옴
  pose(o) { this.car.updateMatrixWorld(true); const p = this.cam.getWorldPosition(this._psP || (this._psP = new THREE.Vector3())), e = (this._psE || (this._psE = new THREE.Euler())).setFromQuaternion(this.cam.getWorldQuaternion(this._psQ || (this._psQ = new THREE.Quaternion())), 'YXZ'); o.x = p.x; o.y = -p.z; o.z = p.y; o.yaw = e.y + PI / 2; o.pitch = e.x; o.roll = e.z; o.f = this.camera.fov; o.view = this.viewRoll || 0; return o; }

  // (v0.098) 탈것 고르기 무대 (js/pick/stage.js): 세상 좌표로 정한 카메라·조명을 차에 붙은 자리로 바꿔 넣음
  _pickCam(P) {
    this.car.updateMatrixWorld(true);
    const qc = this.car.getWorldQuaternion(this._pkQ || (this._pkQ = new THREE.Quaternion())).invert();
    this.cam.quaternion.copy(qc.multiply(P.quat));
    this.cam.position.copy(this.car.worldToLocal((this._pkV || (this._pkV = new THREE.Vector3())).copy(P.pos)));
    this.headlight.position.copy(this.car.worldToLocal(this._pkV.copy(P.keyPos)));
    this.headlight.target.position.copy(this.car.worldToLocal(this._pkV.copy(P.keyTo)));
    this._camLift = 0;
    const v = this.camera.view, a = this.camera.aspect, ox = (-P.nx / 2) * a, oy = P.ny / 2; // (탈것을 화면 빈자리로 미는 렌즈 이동)
    if (!v || !v.enabled || v.fullWidth !== a || v.offsetX !== ox || v.offsetY !== oy) this.camera.setViewOffset(a, 1, ox, oy, a, 1);
    if (this.camera.fov !== P.fov) { this.camera.fov = P.fov; this.camera.updateProjectionMatrix(); this._lodFor(((document.body.clientHeight || window.innerHeight) * this.baseDpr) / (2 * Math.tan((P.fov * PI) / 360))); }
    const mo = this.meOut;
    for (const g of P.podium ? [mo, ...this.opponents] : [mo]) { if (g && g.rider) { g.rider.visible = true; if (g.horse || g.sled || g.bike) g.rider.far(false); } if (g && g.op) g.op.far(false); if (g && g.runner) g.far(false); }
  }

  // 그림자 상자: 카메라 조금 앞을 가운데로, 그림자 지도 한 칸 단위로 맞춰서 (움직일 때 그림자 가장자리가 떨리지 않게)
  _placeShadow(camPos, light) {
    const s = this.sun.shadow, R = this.Q.shadow.range, S = this.Q.shadow.size;
    const L = (this._sL || (this._sL = new THREE.Vector3())).set(...light.dir);
    const fwd = this.camera.getWorldDirection(this._sF || (this._sF = new THREE.Vector3()));
    fwd.y = 0;
    if (fwd.lengthSq() > 1e-6) fwd.normalize();
    const c = (this._sC || (this._sC = new THREE.Vector3())).copy(camPos).addScaledVector(fwd, R * 0.45);
    const right = (this._sR || (this._sR = new THREE.Vector3())).crossVectors(UP_Y, L);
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
    this.use(); if (this._once && !this.renderer.warm) { const L = this._once; this._once = null; for (const o of L) o.frustumCulled = false; this.render(dt, ms, second); for (const o of L) o.frustumCulled = true; return; }
    if (!second) { this.time += dt; if (this._filmT > 0) { this._filmT--; this.dyn.pause(); } else this.dyn.frame(ms); this._frameNo = (this._frameNo || 0) + 1; }
    if (this.cityW) { this.cityW.render(dt, second); return; } // 도시는 하늘·빛·젖은 길 거울을 따로
    if (this.blockW) { this.blockW.render(dt, second); return; } // 네모 세상도
    let light = lightAt(this.tod); if (this.winter) light = this._moonL || (this._moonL = { ...light, ground: NIGHT.moon, sun: NIGHT.sun }); // (v0.143 달빛)
    this.scene.updateMatrixWorld();
    const camPos = this.camera.getWorldPosition(this._v3 || (this._v3 = new THREE.Vector3()));
    this.shared.uTime.value = this.time;
    this.sky.update(light, camPos, this.time, !!this._envJump && Math.abs(light.el - this.sky._env.el) > 2); this._envJump = false;
    this.scene.environment = this.sky.envMap;
    const [dx, dy, dz] = light.dir;
    this.sun.position.set(camPos.x + dx * 1000, camPos.y + dy * 1000, camPos.z + dz * 1000);
    this.sun.target.position.copy(camPos);
    this.sun.color.setRGB(...light.ground);
    this.sun.intensity = light.sun;
    // 연기·부스러기 빛: 햇빛 + 하늘빛 (대략)
    const W = this._wl || (this._wl = { sun: new THREE.Vector3(), amb: new THREE.Vector3(), dir: new THREE.Vector3() });
    W.sun.set(...light.ground).multiplyScalar(light.sun);
    W.amb.set(0.62, 0.72, 0.95).multiplyScalar(0.3 * light.sun).lerp((W.tmp || (W.tmp = new THREE.Vector3())).copy(W.sun).multiplyScalar(0.3), 0.5); // 하늘빛 ≈ 햇빛의 30%, 푸르게
    W.dir.set(dx, dy, dz);
    this.wreck.setLight(W.sun, W.amb, W.dir, this.camera, this.winter ? 1.1 : this.sky.illuminance(light.el));
    if (this.Q.shadow) this._placeShadow(camPos, light);
    // 헤드라이트: 해가 지면 서서히
    const [e0, e1] = LAMPS.on;
    const x = Math.min(1, Math.max(0, (e0 - light.el) / (e0 - e1)));
    const amt = (this.lampAmt = this.lampsOff ? 0 : this.winter ? 1 : x * x * (3 - 2 * x)); // (v0.071 처음 화면은 끔 — 사용자 요청)
    this.headlight.intensity = this.spotI(LAMPS.spot * amt); // (v0.098 탈것 고르기: 이 등 하나를 무대 조명으로 — 등을 더 만들면 셰이더를 다시 만들어야 해서)
    if (this.winter && !this.pick) { FILL.value.fromArray(NIGHT.fill.body); RIM.value.fromArray(NIGHT.fill.rim); } else { FILL.value.setScalar(0); RIM.value.setScalar(0); } // (v0.251 겨울밤엔 탈것에만 은은한 빛)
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
    if (this.meOut && !this.meOut.classic) this.meOut.setLamps(amt);
    if (this.ocean) this.ocean.update(this.time, this.camera, this.sky, light);
    // 나무: 바람 시간 + 가까운 나무 고르기 (화면 안만)
    this.treeKit.uniforms.uTime.value = this.time;
    this.treeKit.uniforms.uViewPos.value.copy(camPos);
    this._pv.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._pv);
    // 화면 안 나무·덤불 + (그림자를 켠 기기는) 차 뒤쪽 것도 그림자만
    let back = null, F = this._frustum;
    if (this.back) {
      this.back.updateMatrixWorld(true);
      back = this._backF.setFromProjectionMatrix(this._pv2.multiplyMatrices(this.backCam.projectionMatrix, this.backCam.matrixWorldInverse));
      F = this._anyF || (this._anyF = { any: [this._frustum, this._backF] });
    }
    if (this.forest) { this.forest.select(camPos, this._frustum, back); this.forest.layout('main'); }
    if (this.props) this.props.update(camPos, F);
    if (this.life) { this.desertProps.userData.update(camPos, F); if (!second) this.life.update(dt, this.camera, cars, light, this.sky.illuminance(light.el)); }
    if (this.winterView) this.winterView.update(dt, camPos, F, second);
    if (this.railView) this.railView.cull(camPos, this._postCull || Infinity); // 아주 먼 가드레일 기둥 (0.5픽셀 밑)
    const mainF = this._mainF || (this._mainF = [this._frustum]);
    this.ground.cull(mainF); this.farGround.cull(mainF); if (this.verge) this.verge.cull(mainF);
    let E = this.sky.illuminance(light.el);
    if (this.desert && light.el > 36) E *= (Math.sin((light.el * PI) / 180) / 0.588) * (1 + 0.009 * (light.el - 36)); // (v0.117 사막 한낮) 밝기 표가 해 높이 36°까지라 더 높은 해에선 화면이 허옇게 뜨던 것
    this.post.exposure = this.winter ? NIGHT.exposure : exposureFor(E, light.el);
    this.post.grade.uniforms.uLift.value = this.lampsOff ? SHOW.bright : 1; // (v0.071 처음 화면은 '조금만' 밝게 — 사용자 요청, 자동 노출 뒤에 곱함)
    this.post.night = this.winter ? 0 : nightFor(light.el);
    this.post.render(dt);
  }
}
