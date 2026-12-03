// 회색 상자 화면: 산길·해안 코스(지형·바다·가드레일·다리·나무 상자) + 1인칭 운전석(핸들이 폰 따라 돎)
// 물리 평면 (X, Y, 높이 Z) → three.js (x = X, y = Z, z = -Y), 차 앞 = 로컬 -z, 오른쪽 = +x
import * as THREE from 'three';
import { buildTerrain, baseHeight } from './terrain.js';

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
export function farTerrainGeometry(T, { fine = 60, mid = 500, coarse = 3000, r1 = 5000, r2 = 35000, r3 = 150000 } = {}) {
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
  const xs = axis(cx), ys = axis(cy);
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

export class World {
  constructor(canvas, track, { phone = false } = {}) {
    this.track = track;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = r;

    const scene = new THREE.Scene();
    const sky = new THREE.Color(0xc9d3dc);
    scene.background = sky;
    scene.fog = new THREE.Fog(sky, 350, 2200);
    this.scene = scene;

    scene.add(new THREE.HemisphereLight(0xe8eef4, 0x5d6158, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-300, 500, 250);
    scene.add(sun);

    this.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 5000);
    this.hFov = 90; // 가로 시야각 (임시값)

    this.terrain = buildTerrain(track);
    this._buildLand();
    this._buildTrack();
    this._buildTrees();
    this._buildCar();
    this._buildNav();
    this.opponents = [];
    this.head = { x: 0, y: 0, z: 0, roll: 0, pitch: 0 };
    this.resize();
  }

  // AI 차 (회색 상자: 차체 + 지붕 + 바퀴, 색만 살짝 다르게 — 임시)
  setOpponents(n) {
    for (const g of this.opponents) this.scene.remove(g);
    this.opponents = [];
    const tints = [0x8a514b, 0x4d6189, 0x8a7f4b, 0x5c7d5a];
    const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14);
    wheelGeo.rotateZ(PI / 2);
    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x1d1f22 });
    for (let k = 0; k < n; k++) {
      const g = new THREE.Group();
      g.rotation.order = 'YXZ';
      const body = new THREE.MeshLambertMaterial({ color: tints[k % tints.length] });
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.62, 4.4), body);
      b.position.y = 0.6;
      g.add(b);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.5, 2.1), new THREE.MeshLambertMaterial({ color: 0x2f3338 }));
      cab.position.set(0, 1.15, 0.25);
      g.add(cab);
      for (const [x, z] of [[-0.82, -1.35], [0.82, -1.35], [-0.82, 1.35], [0.82, 1.35]]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(x, 0.33, z);
        g.add(w);
      }
      this.scene.add(g);
      this.opponents.push(g);
    }
  }

  // 차 안 내비게이션 화면 (대시보드 가운데, 운전자 쪽으로 돌려 둠)
  _buildNav() {
    const c = document.createElement('canvas');
    c.width = 384; c.height = 240;
    this.navCanvas = c;
    this.navTex = new THREE.CanvasTexture(c);
    this.navTex.colorSpace = THREE.SRGBColorSpace;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.175, 0.02), new THREE.MeshLambertMaterial({ color: 0x15171a }));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.156), new THREE.MeshBasicMaterial({ map: this.navTex, toneMapped: false }));
    screen.position.z = 0.0105;
    const g = new THREE.Group();
    g.add(frame, screen);
    g.position.set(0.02, 0.93, -0.66);
    g.rotation.order = 'YXZ';
    g.rotation.y = -0.38; // 운전석(왼쪽) 쪽으로
    g.rotation.x = -0.18; // 살짝 뒤로 젖힘
    this.car.add(g);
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

  // 지형 + 바다 (회색 상자)
  _buildLand() {
    this.scene.add(new THREE.Mesh(terrainGeometry(this.terrain), new THREE.MeshLambertMaterial({ vertexColors: true })));
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.MeshLambertMaterial({ color: 0x6f8ea3 }));
    sea.rotation.x = -PI / 2;
    sea.position.y = 0;
    this.scene.add(sea);
  }

  _buildTrack() {
    this.scene.add(buildRoad(this.track, this.terrain, (o) => new THREE.MeshLambertMaterial(o)));
  }

  // 나무 자리 상자 (원뿔): 도로에서 떨어진 땅에만
  _buildTrees() {
    const T = this.terrain, r = rng(11);
    const items = [];
    const w = T.nx * T.cell, h = T.ny * T.cell;
    for (let tries = 0; tries < 20000 && items.length < 1400; tries++) {
      const x = T.x0 + r() * w, y = T.y0 + r() * h;
      const z = T.heightAt(x, y);
      if (z < 1.5 || T.roadDist(x, y) < this.track.wallHalf + 7) continue;
      items.push([x, y, z, 0.7 + r() * 0.8, 0.55 + r() * 0.2]);
    }
    const cone = new THREE.ConeGeometry(2.2, 8, 7);
    cone.translate(0, 4, 0);
    const mesh = new THREE.InstancedMesh(cone, new THREE.MeshLambertMaterial(), items.length);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), c = new THREE.Color();
    items.forEach(([x, y, z, s, shade], i) => {
      mesh.setMatrixAt(i, M.compose(P.set(x, z - 0.3, -y), q, S.set(s, s * (0.8 + shade * 0.5), s)));
      mesh.setColorAt(i, c.setRGB(shade * 0.62, shade * 0.72, shade * 0.6));
    });
    this.scene.add(mesh);
  }

  _buildCar() {
    const car = new THREE.Group();
    car.rotation.order = 'YXZ'; // 방향(yaw) 다음 앞뒤 기울기(pitch)
    this.car = car;
    this.scene.add(car);
    const dark = new THREE.MeshLambertMaterial({ color: 0x2b2e33 });
    const mid = new THREE.MeshLambertMaterial({ color: 0x3c4046 });

    // 운전자 눈 위치 (왼쪽 운전석) — 임시값
    this.eye = new THREE.Vector3(-0.37, 1.1, 0.25);
    this.cam = new THREE.Group();
    this.cam.position.copy(this.eye);
    car.add(this.cam);
    this.cam.add(this.camera);

    // 대시보드·계기판 덮개
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.6), mid);
    dash.position.set(0, 0.69, -0.85);
    car.add(dash);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.22), dark);
    hood.position.set(-0.37, 0.84, -0.66);
    car.add(hood);
    // 보닛 (앞유리 밖)
    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 1.6), new THREE.MeshLambertMaterial({ color: 0x55595f }));
    bonnet.position.set(0, 0.8, -2.0);
    car.add(bonnet);
    // 기둥·지붕·창틀
    car.add(bar([-0.78, 0.82, -1.2], [-0.66, 1.38, -0.5], 0.06, dark));
    car.add(bar([0.78, 0.82, -1.2], [0.66, 1.38, -0.5], 0.06, dark));
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.3), dark);
    roof.position.set(0, 1.4, -0.35);
    car.add(roof);
    car.add(bar([-0.82, 0.93, -1.1], [-0.82, 0.93, 0.8], 0.08, dark));
    car.add(bar([0.82, 0.93, -1.1], [0.82, 0.93, 0.8], 0.08, dark));

    // 핸들: 운전자를 향해 기울어진 판 + 그 안에서 폰 따라 도는 부분
    const tilt = new THREE.Group();
    tilt.position.set(-0.37, 0.82, -0.3);
    tilt.rotation.x = -0.38;
    car.add(tilt);
    const spin = new THREE.Group();
    tilt.add(spin);
    this.wheel = spin;
    const wm = new THREE.MeshLambertMaterial({ color: 0x1c1e22 });
    spin.add(new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.021, 12, 56), wm));
    const top = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.023, 12, 8, 0.16), new THREE.MeshLambertMaterial({ color: 0xe8e8e4 }));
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
    const column = bar([-0.37, 0.74, -0.68], [-0.37, 0.8, -0.34], 0.06, dark);
    car.add(column);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    const v = 2 * Math.atan(Math.tan((this.hFov * PI) / 360) / aspect) * (180 / PI);
    this.camera.fov = Math.min(68, Math.max(42, v));
    this.camera.updateProjectionMatrix();
  }

  // wheelDeg: 폰을 돌린 각도 그대로 (+ = 오른쪽), others: AI 차들
  update(car, wheelDeg, dt, others = []) {
    this.car.position.set(car.x, car.z, -car.y);
    this.car.rotation.y = car.heading - PI / 2;
    this.car.rotation.x = car.pitch;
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
    this.cam.rotation.set(h.pitch, 0, h.roll);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
