// 게임 화면: 하늘·노을·바다·모래사장 배경(js/env) + 산길·해안 코스 + 1인칭 운전석(핸들이 폰 따라 돎)
// 아직 회색 상자: 가드레일·나무 자리·차·운전석 (다음 단계들에서 하나씩 바꿈)
// 물리 평면 (X, Y, 높이 Z) → three.js (x = X, y = Z, z = -Y), 차 앞 = 로컬 -z, 오른쪽 = +x
import * as THREE from 'three';
import { buildTerrain, baseHeight } from './terrain.js';
import { Sky } from './env/sky.js';
import { Ocean } from './env/ocean.js';
import { makeGroundMaterial } from './env/ground.js';
import { Post } from './env/post.js';
import { lightAt, exposureFor, nightFor } from './env/daytime.js';
import { pickQuality, DynRes } from './env/quality.js';
import { makeLampUniforms, addLampPools, MAX_LAMPS } from './env/lamps.js';
import { TreeKit } from './env/trees.js';
import { Forest, plant, forestDensityTexture, FOREST } from './env/forest.js';
import { Grass } from './env/grass.js';
import { Props } from './env/props.js';

const PI = Math.PI;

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
    const A = baseHeight(xs[i], ys[j]), B = baseHeight(xs[i + 1], ys[j]), Dd = baseHeight(xs[i], ys[j + 1]);
    if (u + v <= 1) return A + (B - A) * u + (Dd - A) * v;
    const E = baseHeight(xs[i + 1], ys[j + 1]);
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
      pos[k + 1] = baseHeight(x, y) - (inside(x, y, 0) ? 1.5 : 0);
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
  group.add(new THREE.Mesh(ribbon(tr, -R, R, 0.03, 0.03, 24), mat({ map: road })));

  // 갓길 (도로 끝 ~ 가드레일)
  const mShoulder = mat({ color: 0x77786f });
  group.add(new THREE.Mesh(ribbon(tr, R, W + 0.3, 0.02, 0.02, 10), mShoulder));
  group.add(new THREE.Mesh(ribbon(tr, -W - 0.3, -R, 0.02, 0.02, 10), mShoulder));

  // 가드레일: 높이 0.75m, 위쪽 띠 + 4m마다 기둥 (속도감). 캔버스 가로 = 높이, 세로 = 길이
  const rail = canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = '#8f9399'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c4c7cb'; g.fillRect(w * 0.45, 0, w * 0.5, h);
    g.fillStyle = '#5c6066'; g.fillRect(0, 0, w, 6);
  });
  const mRail = mat({ map: rail, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(ribbon(tr, W, W, 0, 0.75, 4), mRail));
  group.add(new THREE.Mesh(ribbon(tr, -W, -W, 0, 0.75, 4), mRail));

  // 다리: 상판 두께 1.4m (옆면 + 밑면) + 기둥
  const isBridge = (i) => tr.bridge[i] === 1;
  const mDeck = mat({ color: 0x9a9b97, side: THREE.DoubleSide });
  const B = W + 0.4;
  group.add(new THREE.Mesh(ribbon(tr, B, B, -1.4, 0.02, 10, isBridge), mDeck));
  group.add(new THREE.Mesh(ribbon(tr, -B, -B, -1.4, 0.02, 10, isBridge), mDeck));
  group.add(new THREE.Mesh(ribbon(tr, -B, B, -1.4, -1.4, 10, isBridge), mDeck));
  const pillar = new THREE.BoxGeometry(1.6, 1, 1.6);
  const mPillar = mat({ color: 0x8a8b87 });
  let lastPillar = -1e9;
  for (let i = 0; i < tr.count; i++) {
    if (!tr.bridge[i] || tr.s[i] - lastPillar < 14) continue;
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

    this.terrain = buildTerrain(track);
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
    this._buildNav();
    this.dyn = new DynRes(Q, () => this.resize());
    this.opponents = [];
    this.head = { x: 0, y: 0, z: 0, roll: 0, pitch: 0 };
    this.viewRoll = 0; // 폰 한 대 모드: 폰을 돌린 만큼 카메라를 같이 돌림 (rad)
    this.time = 0;
    this.tod = 0.47; // 하루 중 때 (0 늦은 오후 ~ 0.5 해가 수평선 ~ 1 푸른 저녁)
    this.lampAmt = 0;
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this.resize();
  }

  // 하루 중 때 (0~1). jump: 크게 바뀌었으면 노출을 바로 맞춤
  setTime(t, jump = false) {
    if (this.debugTod != null) t = this.debugTod; // 자동 테스트·스크린샷용
    this.tod = Math.max(0, Math.min(1, t));
    if (jump) this.post.snap();
  }

  // AI 차 (회색 상자: 차체 + 지붕 + 바퀴, 색만 살짝 다르게 — 임시) + 앞등·뒷등
  setOpponents(n) {
    for (const g of this.opponents) this.scene.remove(g);
    this.opponents = [];
    const tints = [0x8a514b, 0x4d6189, 0x8a7f4b, 0x5c7d5a];
    const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14);
    wheelGeo.rotateZ(PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.8 });
    const lampGeo = new THREE.BoxGeometry(0.34, 0.12, 0.05);
    for (let k = 0; k < n; k++) {
      const g = new THREE.Group();
      g.rotation.order = 'YXZ';
      const body = new THREE.MeshStandardMaterial({ color: tints[k % tints.length], roughness: 0.45, metalness: 0.1 });
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.62, 4.4), body);
      b.position.y = 0.6;
      g.add(b);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.5, 2.1), new THREE.MeshStandardMaterial({ color: 0x2f3338, roughness: 0.3 }));
      cab.position.set(0, 1.15, 0.25);
      g.add(cab);
      for (const [x, z] of [[-0.82, -1.35], [0.82, -1.35], [-0.82, 1.35], [0.82, 1.35]]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(x, 0.33, z);
        g.add(w);
      }
      // 앞등(흰빛)·뒷등(빨강): 해가 지면 빛남
      const head = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff1dc, emissiveIntensity: 0 });
      const tail = new THREE.MeshStandardMaterial({ color: 0x220606, emissive: 0xff1a0a, emissiveIntensity: 0 });
      for (const x of [-0.62, 0.62]) {
        const h = new THREE.Mesh(lampGeo, head);
        h.position.set(x, 0.66, -2.21);
        const tl = new THREE.Mesh(lampGeo, tail);
        tl.position.set(x, 0.72, 2.21);
        g.add(h, tl);
      }
      g.userData.lamps = { head, tail };
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.scene.add(g);
      this.opponents.push(g);
    }
  }

  _spot() {
    const sp = new THREE.SpotLight(0xfff3e2, 0, LAMPS.range, LAMPS.angle, 0.65, 2);
    return sp;
  }

  // 차 안 내비게이션 화면 (대시보드 가운데, 운전자 쪽으로 돌려 둠): 늘 같은 밝기
  _buildNav() {
    const c = document.createElement('canvas');
    c.width = 384; c.height = 240;
    this.navCanvas = c;
    this.navTex = new THREE.CanvasTexture(c);
    this.navTex.colorSpace = THREE.SRGBColorSpace;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.175, 0.02), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.5 }));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.156), this.post.displayMaterial(this.navTex, 0.8));
    screen.position.z = 0.0105;
    const g = new THREE.Group();
    g.add(frame, screen);
    g.position.set(0.02, 0.93, -0.66);
    g.rotation.order = 'YXZ';
    g.rotation.y = -0.38; // 운전석(왼쪽) 쪽으로
    g.rotation.x = -0.18; // 살짝 뒤로 젖힘
    this.cockpit.add(g);
    // 코스 선 (4m마다), 다리 구간은 따로 (위에 그려서 위로 지나가는 게 보이게)
    const tr = this.track;
    this.navPts = [];
    this.navBridge = [];
    for (let i = 0; i < tr.count; i += 4) {
      this.navPts.push([tr.x[i], tr.y[i]]);
      if (tr.bridge[i]) this.navBridge.push([tr.x[i], tr.y[i]]);
    }
  }

  // 내비 다시 그리기: 진행 방향이 위, 내 차는 아래쪽 가운데. others = [{x, y, color}]
  drawNav(car, others = []) {
    const c = this.navCanvas, g = c.getContext('2d'), W = c.width, H = c.height;
    const cx = W / 2, cy = H * 0.7, scale = (H * 0.7) / 230; // 앞쪽 약 230m가 보임
    const ch = Math.cos(car.heading), sh = Math.sin(car.heading);
    const P = (x, y) => {
      const dx = x - car.x, dy = y - car.y;
      const f = dx * ch + dy * sh, l = -dx * sh + dy * ch;
      return [cx - l * scale, cy - f * scale];
    };
    g.fillStyle = '#10141a';
    g.fillRect(0, 0, W, H);
    g.lineCap = g.lineJoin = 'round';
    const path = (pts, close) => {
      g.beginPath();
      pts.forEach(([x, y], k) => { const [sx, sy] = P(x, y); if (k) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
      if (close) g.closePath();
    };
    path(this.navPts, true);
    g.strokeStyle = '#3d4652'; g.lineWidth = 16; g.stroke();
    g.strokeStyle = '#8c96a3'; g.lineWidth = 7; g.stroke();
    if (this.navBridge.length) {
      path(this.navBridge, false);
      g.strokeStyle = '#10141a'; g.lineWidth = 13; g.stroke();
      g.strokeStyle = '#c9d0d8'; g.lineWidth = 7; g.stroke();
    }
    for (const o of others) {
      const [sx, sy] = P(o.x, o.y);
      g.fillStyle = o.color;
      g.beginPath(); g.arc(sx, sy, 7, 0, PI * 2); g.fill();
    }
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(cx, cy - 13); g.lineTo(cx + 9, cy + 9); g.lineTo(cx, cy + 4); g.lineTo(cx - 9, cy + 9); g.closePath(); g.fill();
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
    const forestTex = forestDensityTexture(fcx, fcy);
    this.forestInfo = { tex: forestTex, cx: fcx, cy: fcy, span: FOREST.texSpan, fade: [Q.trees.far * 0.75, Q.trees.far] };
    this.groundMat = addLampPools(makeGroundMaterial(this.shared, { bump: Q.bump, forest: this.forestInfo }), this.lampU);
    const ground = new THREE.Mesh(terrainGeometry(this.terrain), this.groundMat);
    ground.receiveShadow = true;
    this.scene.add(ground);
    const [fine, mid, coarse] = Q.far;
    const far = new THREE.Mesh(farTerrainGeometry(this.terrain, { fine, mid, coarse }), this.groundMat);
    far.frustumCulled = false;
    far.receiveShadow = true;
    this.scene.add(far);
    this.ocean = new Ocean(this.renderer, {
      detailSize: Q.oceanDet, detailWaves: Q.oceanWaves, every: Q.oceanEvery, lace: Q.lace, fragWaves: Q.fragWaves, nearDeriv: Q.nearDeriv,
    });
    this.scene.add(this.ocean.mesh);
  }

  _buildTrack() {
    const road = buildRoad(this.track, this.terrain, (o) => addLampPools(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o }), this.lampU));
    road.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.scene.add(road);
  }

  // 나무 자리 상자 (원뿔): 도로에서 떨어진 땅에만 — 나무 단계에서 바꿈
  _buildTrees() {
    const Q = this.Q, QT = Q.trees, T = this.terrain;
    const kit = (this.treeKit = new TreeKit(this.renderer, { leafTex: QT.leafTex, impCell: QT.impCell, a2c: Q.samples > 0, impBlend: QT.impBlend !== false, leafDensity: QT.leafDensity || 1 }));
    for (const m of [...Object.values(kit.bark), ...Object.values(kit.leaf)]) addLampPools(m, this.lampU);
    const [fine, mid, coarse] = Q.far;
    const fh = farHeight(T, { fine, mid, coarse });
    const X1 = T.x0 + (T.nx - 1) * T.cell, Y1 = T.y0 + (T.ny - 1) * T.cell;
    const inside = (x, y) => x >= T.x0 && x <= X1 && y >= T.y0 && y <= Y1;
    const heightAt = (x, y) => (inside(x, y) ? T.heightAt(x, y) : fh(x, y));
    const roadDist = (x, y) => (inside(x, y) ? T.roadDist(x, y) : Infinity);
    const [bx0, bx1, by0, by1] = this.bbox, R = QT.far;
    const data = plant({ x0: bx0 - R, x1: bx1 + R, y0: by0 - R, y1: by1 + R }, heightAt, roadDist, this.track.wallHalf);
    this.forest = new Forest(kit, data, { near: QT.near, band: QT.band, far: QT.far, farBand: QT.farBand, nearMax: QT.nearMax });
    addLampPools(this.forest.impMat, this.lampU, 'lamp-imp');
    // 그림자: 가까운 나무 = 진짜 모양, 그림 나무 = 해 쪽을 보는 판 (둘 다 같은 바람·거리 섞임)
    this.forest.nearMeshes.forEach((m, k) => {
      const v = kit.variants[k];
      m.bark.castShadow = m.leaf.castShadow = true;
      m.bark.receiveShadow = m.leaf.receiveShadow = true;
      m.bark.customDepthMaterial = v.barkDepth;
      m.leaf.customDepthMaterial = v.leafDepth;
    });
    const impDepth = kit.impostorDepthMaterial(kit.uniforms, this.forest.impLod);
    for (const m of this.forest.impMeshes) { m.castShadow = true; m.customDepthMaterial = impDepth; }
    this.scene.add(this.forest.group);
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
  }


  _buildCar() {
    // 바깥 세상 쪽: 카메라·내 헤드라이트만 (차 위치를 따라감)
    const car = new THREE.Group();
    car.rotation.order = 'YXZ'; // 방향(yaw) 다음 앞뒤 기울기(pitch)
    this.car = car;
    this.scene.add(car);
    this.eye = new THREE.Vector3(-0.37, 1.1, 0.25); // 운전자 눈 위치 (왼쪽 운전석) — 임시값
    this.cam = new THREE.Group();
    this.cam.position.copy(this.eye);
    car.add(this.cam);
    this.cam.add(this.camera);
    this.headlight = this._spot();
    this.headlight.position.set(0, 0.75, -2.2);
    this.headlight.target.position.set(0, -1.1, -26);
    car.add(this.headlight, this.headlight.target);

    // 운전석 (따로 된 장면, 차와 같은 위치·방향)
    const ck = new THREE.Group();
    ck.rotation.order = 'YXZ';
    this.cockpit = ck;
    this.cockpitScene.add(ck);
    const dark = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.7 });
    const mid = new THREE.MeshStandardMaterial({ color: 0x3c4046, roughness: 0.6 });

    // 대시보드·계기판 덮개
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.6), mid);
    dash.position.set(0, 0.69, -0.85);
    ck.add(dash);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.22), dark);
    hood.position.set(-0.37, 0.84, -0.66);
    ck.add(hood);
    // 보닛 (앞유리 밖)
    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 1.6), new THREE.MeshStandardMaterial({ color: 0x55595f, roughness: 0.35, metalness: 0.2 }));
    bonnet.position.set(0, 0.8, -2.0);
    ck.add(bonnet);
    // 기둥·지붕·창틀
    ck.add(bar([-0.78, 0.82, -1.2], [-0.66, 1.38, -0.5], 0.06, dark));
    ck.add(bar([0.78, 0.82, -1.2], [0.66, 1.38, -0.5], 0.06, dark));
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.3), dark);
    roof.position.set(0, 1.4, -0.35);
    ck.add(roof);
    ck.add(bar([-0.82, 0.93, -1.1], [-0.82, 0.93, 0.8], 0.08, dark));
    ck.add(bar([0.82, 0.93, -1.1], [0.82, 0.93, 0.8], 0.08, dark));

    // 핸들: 운전자를 향해 기울어진 판 + 그 안에서 폰 따라 도는 부분
    const tilt = new THREE.Group();
    tilt.position.set(-0.37, 0.82, -0.3);
    tilt.rotation.x = -0.38;
    ck.add(tilt);
    const spin = new THREE.Group();
    tilt.add(spin);
    this.wheel = spin;
    const wm = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.55 });
    spin.add(new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.021, 12, 56), wm));
    const top = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.023, 12, 8, 0.16), new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.5 }));
    top.rotation.z = PI / 2 - 0.08; // 12시 표시
    spin.add(top);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 20), mid);
    hub.rotation.x = PI / 2;
    spin.add(hub);
    for (const a of [0, PI, -PI / 2]) { // 3시·9시·6시 살
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.02), wm);
      sp.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0);
      sp.rotation.z = a;
      spin.add(sp);
    }
    ck.add(bar([-0.37, 0.74, -0.68], [-0.37, 0.8, -0.34], 0.06, dark));
    // 계기판 불빛 (해가 지면 켜짐)
    this.dashGlow = new THREE.PointLight(0xffd9b0, 0, 2.5, 2);
    this.dashGlow.position.set(-0.3, 0.92, -0.62);
    ck.add(this.dashGlow);
  }

  // 화면 크기·방향 + 해상도 자동 조절 단계
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(this.baseDpr * (this.dyn ? this.dyn.scale : 1));
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    const v = 2 * Math.atan(Math.tan((this.hFov * PI) / 360) / aspect) * (180 / PI);
    this.camera.fov = Math.min(68, Math.max(42, v));
    this.camera.updateProjectionMatrix();
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this._buf && this._buf.x === s.x && this._buf.y === s.y) return; // 크기가 그대로면 다시 만들지 않음
    this._buf = s;
    this.post.setSize(s.x, s.y);
  }

  // wheelDeg: 폰을 돌린 각도 그대로 (+ = 오른쪽), others: AI 차들
  update(car, wheelDeg, dt, others = []) {
    this.car.position.set(car.x, car.z, -car.y);
    this.car.rotation.y = car.heading - PI / 2;
    this.car.rotation.x = car.pitch;
    this.cockpit.position.copy(this.car.position);
    this.cockpit.rotation.copy(this.car.rotation);
    others.forEach((o, k) => {
      const g = this.opponents[k];
      if (!g) return;
      g.position.set(o.x, o.z, -o.y);
      g.rotation.y = o.heading - PI / 2;
      g.rotation.x = o.pitch;
    });
    this.wheel.rotation.z = -THREE.MathUtils.degToRad(Math.max(-180, Math.min(180, wheelDeg)));
    // 몸이 쏠리는 느낌: 옆·앞뒤 가속도에 따라 머리가 살짝 움직임 (임시값)
    const k = 1 - Math.exp(-dt * 6);
    const lat = Math.max(-14, Math.min(14, car.accLat)), lon = Math.max(-14, Math.min(14, car.accLong));
    const h = this.head;
    h.x += (-lat * 0.0035 - h.x) * k; // 왼쪽으로 돌면(lat +) 머리는 오른쪽으로
    h.z += (lon * 0.0025 - h.z) * k; // 가속하면 뒤로
    h.roll += (lat * 0.0016 - h.roll) * k;
    h.pitch += (-lon * 0.0009 - h.pitch) * k;
    this.cam.position.set(this.eye.x + h.x, this.eye.y, this.eye.z + h.z);
    this.cam.rotation.set(h.pitch, 0, h.roll + this.viewRoll);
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
  render(dt = 1 / 60, ms = 16.7) {
    this.time += dt;
    this.dyn.frame(ms);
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
    if (this.Q.shadow) this._placeShadow(camPos, light);
    // 헤드라이트: 해가 지면 서서히
    const [e0, e1] = LAMPS.on;
    const x = Math.min(1, Math.max(0, (e0 - light.el) / (e0 - e1)));
    const amt = (this.lampAmt = x * x * (3 - 2 * x));
    this.headlight.intensity = LAMPS.spot * amt;
    this.dashGlow.intensity = LAMPS.dash * amt;
    // 빛 웅덩이: 내 차 + AI 차 (차 앞 끝 위치, 앞 방향)
    const P = this.lampU.uLampP.value, D = this.lampU.uLampD.value;
    const cars = [this.car, ...this.opponents];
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
    for (const g of this.opponents) {
      const L = g.userData;
      L.lamps.head.emissiveIntensity = LAMPS.head * amt;
      L.lamps.tail.emissiveIntensity = LAMPS.tail * amt;
    }
    this.ocean.update(this.time, this.camera, this.sky, light);
    // 나무: 바람 시간 + 가까운 나무 고르기 (화면 안만)
    this.treeKit.uniforms.uTime.value = this.time;
    this.treeKit.uniforms.uViewPos.value.copy(camPos);
    this._pv.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._pv);
    this.forest.update(camPos, this._frustum);
    this.props.update(camPos, this._frustum);
    this.post.exposure = exposureFor(this.sky.illuminance(light.el), light.el);
    this.post.night = nightFor(light.el);
    this.post.render(dt);
  }
}
