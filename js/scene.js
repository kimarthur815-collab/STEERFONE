// 회색 상자 화면: 서킷·땅·벽·기둥·건물 상자 + 1인칭 운전석(핸들이 폰 따라 돎)
// 물리 평면 (X, Y) → three.js (x = X, z = -Y), 차 앞 = 로컬 -z, 오른쪽 = +x
import * as THREE from 'three';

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

// 중심선을 따라가는 띠: 옆으로 d0~d1 (+ = 왼쪽), 높이 y0~y1 (벽이면 d0 = d1)
function ribbon(track, d0, d1, y0, y1, vLen) {
  const N = track.count;
  const pos = new Float32Array((N + 1) * 2 * 3);
  const uv = new Float32Array((N + 1) * 2 * 2);
  for (let k = 0; k <= N; k++) {
    const i = k % N;
    const nx = -track.ty[i], ny = track.tx[i];
    const s = k === N ? track.length : track.s[i];
    const p = [[d0, y0], [d1, y1]];
    for (let e = 0; e < 2; e++) {
      const o = (k * 2 + e) * 3;
      pos[o] = track.x[i] + nx * p[e][0];
      pos[o + 1] = p[e][1];
      pos[o + 2] = -(track.y[i] + ny * p[e][0]);
      uv[(k * 2 + e) * 2] = e;
      uv[(k * 2 + e) * 2 + 1] = s / vLen;
    }
  }
  const idx = [];
  for (let k = 0; k < N; k++) {
    const a = k * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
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
    scene.fog = new THREE.Fog(sky, 250, 1700);
    this.scene = scene;

    scene.add(new THREE.HemisphereLight(0xe8eef4, 0x5d6158, 1.7));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(300, 600, 200);
    scene.add(sun);

    this.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 4000);
    this.hFov = 90; // 가로 시야각 (임시값)

    this._buildGround();
    this._buildTrack();
    this._buildCar();
    this.head = { x: 0, y: 0, z: 0, roll: 0, pitch: 0 };
    this.resize();
  }

  _buildGround() {
    const tex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#9a9d97'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#8a8d87'; g.lineWidth = 4;
      g.strokeRect(0, 0, w, h);
      g.strokeStyle = '#91948e'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    });
    tex.repeat.set(600, 600); // 한 칸 10m
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshLambertMaterial({ map: tex }));
    ground.rotation.x = -PI / 2;
    ground.position.set(260, -0.05, -280);
    this.scene.add(ground);
  }

  _buildTrack() {
    const tr = this.track, R = tr.roadHalf, W = tr.wallHalf;
    // 도로: 12m 폭 × 24m 길이 한 장 (가장자리 흰 실선, 가운데 점선)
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
      const lw = 0.22 * ppm, inset = 0.35 * ppm;
      g.fillRect(inset, 0, lw, h);
      g.fillRect(w - inset - lw, 0, lw, h);
      g.fillRect(w / 2 - lw / 2, 0, lw, 4 * ppm);
      g.fillRect(w / 2 - lw / 2, 12 * ppm, lw, 4 * ppm);
    });
    const mRoad = new THREE.MeshLambertMaterial({ map: road });
    this.scene.add(new THREE.Mesh(ribbon(tr, -R, R, 0.02, 0.02, 24), mRoad));

    // 도로 밖(벽 안쪽) 여유 공간: 10m마다 띠 무늬
    const run = canvasTex(64, 64, (g, w, h) => {
      g.fillStyle = '#7f847c'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#767b73'; g.fillRect(0, 0, w, h / 2);
    });
    const mRun = new THREE.MeshLambertMaterial({ map: run });
    this.scene.add(new THREE.Mesh(ribbon(tr, R, W, 0.01, 0.01, 10), mRun));
    this.scene.add(new THREE.Mesh(ribbon(tr, -W, -R, 0.01, 0.01, 10), mRun));

    // 벽: 높이 1.2m, 위쪽 어두운 띠 + 4m마다 이음매 (속도감). 캔버스 가로 = 높이, 세로 = 길이
    const wall = canvasTex(64, 128, (g, w, h) => {
      g.fillStyle = '#b9bcbf'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#5f6368'; g.fillRect(w * 0.82, 0, w * 0.18, h);
      g.fillStyle = '#7d8186'; g.fillRect(0, 0, w, 4);
    });
    const mWall = new THREE.MeshLambertMaterial({ map: wall, side: THREE.DoubleSide });
    this.scene.add(new THREE.Mesh(ribbon(tr, W, W, 0, 1.2, 4), mWall));
    this.scene.add(new THREE.Mesh(ribbon(tr, -W, -W, 0, 1.2, 4), mWall));

    // 출발선 (체크 무늬)
    const chk = canvasTex(128, 16, (g, w, h) => {
      for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) {
        g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f0';
        g.fillRect(i * 8, j * 8, 8, 8);
      }
    }, false);
    const sl = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 1.5), new THREE.MeshLambertMaterial({ map: chk }));
    sl.rotation.x = -PI / 2;
    sl.rotation.z = Math.atan2(tr.ty[0], tr.tx[0]) - PI / 2;
    sl.position.set(tr.x[0], 0.03, -tr.y[0]);
    this.scene.add(sl);

    // 기둥: 20m마다 양쪽 벽 바로 뒤, 검정/흰색 번갈아
    const n = Math.floor(tr.length / 20);
    const pole = new THREE.BoxGeometry(0.25, 3.2, 0.25);
    const poles = new THREE.InstancedMesh(pole, new THREE.MeshLambertMaterial(), n * 2);
    const M = new THREE.Matrix4(), col = new THREE.Color();
    let k = 0;
    for (let j = 0; j < n; j++) {
      const i = Math.round((j * 20) / tr.seg) % tr.count;
      const nx = -tr.ty[i], ny = tr.tx[i];
      for (const side of [-1, 1]) {
        const d = side * (W + 1.2);
        M.makeTranslation(tr.x[i] + nx * d, 1.6, -(tr.y[i] + ny * d));
        poles.setMatrixAt(k, M);
        poles.setColorAt(k, col.set(j % 2 ? 0x22252a : 0xf0f0ec));
        k++;
      }
    }
    this.scene.add(poles);

    // 멀리 있는 건물 상자 (지나가는 느낌용)
    const r = rng(42);
    const boxes = [];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < tr.count; i++) {
      minX = Math.min(minX, tr.x[i]); maxX = Math.max(maxX, tr.x[i]);
      minY = Math.min(minY, tr.y[i]); maxY = Math.max(maxY, tr.y[i]);
    }
    for (let tries = 0; tries < 4000 && boxes.length < 260; tries++) {
      const x = minX - 500 + r() * (maxX - minX + 1000), y = minY - 500 + r() * (maxY - minY + 1000);
      const q = tr.closest(x, y, -1);
      if (Math.abs(q.d) < W + 25) continue;
      boxes.push([x, y, 8 + r() * 22, 4 + r() * 38, r() * PI, 0.55 + r() * 0.3]);
    }
    const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), boxes.length);
    const q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    boxes.forEach(([x, y, w, h, rot, shade], i) => {
      M.compose(P.set(x, h / 2, -y), q.setFromAxisAngle(up, rot), S.set(w, h, w * (0.6 + 0.8 * shade)));
      bm.setMatrixAt(i, M);
      bm.setColorAt(i, col.setScalar(shade));
    });
    this.scene.add(bm);
  }

  _buildCar() {
    const car = new THREE.Group();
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

  // wheelDeg: 폰을 돌린 각도 그대로 (+ = 오른쪽)
  update(car, wheelDeg, dt) {
    this.car.position.set(car.x, 0, -car.y);
    this.car.rotation.y = car.heading - PI / 2;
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
