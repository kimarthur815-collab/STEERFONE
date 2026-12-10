// 서킷 모습 (v0.044, js/circuit.js 둘레 값 그대로): 아스팔트 + 흰 가장자리 선, 빨강·흰 연석, 초록 칠 + 아스팔트 탈출로, 자갈밭,
// 타이어 벽(벨트 덮개)·콘크리트 벽(광고판) + 철망, 관중석, 피트 건물·피트 길, 육교 광고판, 제동 거리 판, 출발선·그리드 칸
// 물리 평면 (X, Y, 높이 Z) → three.js (x = X, y = Z, z = -Y). 값은 임시값 (README '임의로 정한 것')
import * as THREE from 'three';
import { EDGE } from '../circuit.js';

export const CV = {
  wallH: 1.0, tireDepth: 1.15, concreteDepth: 0.55, pitWallH: 1.15, // 벽 높이·두께 (m)
  fenceTop: 4.2, fenceBack: 0.25, postGap: 4, // 철망 꼭대기 높이, 벽 면 뒤로, 기둥 간격
  stand: { back: 7, rows: 14, rowD: 0.95, rowH: 0.48, roof: 3.4 }, // 관중석: 벽 뒤 거리, 줄 수, 줄 깊이·높이, 지붕 높이(맨 뒷줄 위)
  sponsors: ['STEERFONE', 'APEX FUEL', 'KORU TYRES', 'NOVA TIME', 'SLIPSTREAM', 'GRIDLINE', 'REDLINE ENERGY', 'HALCYON'],
};
const PI = Math.PI;

function canvasTex(w, h, draw, repeat = true, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function speckle(g, w, h, n, base, spread, seed, size = 2) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const v = base + (r() - 0.5) * spread;
    g.fillStyle = `rgb(${v | 0},${(v + 1) | 0},${(v + 3) | 0})`;
    g.fillRect(r() * w, r() * h, size, size);
  }
}

// 중심선을 따라가는 띠 (표본마다 옆 거리가 다름): d0(i)~d1(i) (+ 왼쪽), 높이 y(i), 이 표본을 넣을지 only(i), 앞뒤 무늬 길이 vLen
function band(track, d0, d1, y, vLen, only = null) {
  const N = track.count, pos = [], uv = [], idx = [];
  let prev = false;
  for (let k = 0; k <= N; k++) {
    const i = k % N, use = !only || only(i);
    if (use) {
      const nx = -track.ty[i], ny = track.tx[i], s = k === N ? track.length : track.s[i], base = pos.length / 3;
      const a = d0(i), b = d1(i), h = track.z[i] + y(i);
      pos.push(track.x[i] + nx * a, h, -(track.y[i] + ny * a), track.x[i] + nx * b, h, -(track.y[i] + ny * b));
      uv.push(0, s / vLen, 1, s / vLen);
      if (prev) idx.push(base - 2, base, base - 1, base - 1, base, base + 1);
    }
    prev = use;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // 위를 보는 면 (왼쪽 → 오른쪽 순서가 표본 방향에 따라 바뀌면 뒤집힘 — 아래에서 고침)
  fixUp(g);
  g.computeVertexNormals();
  return g;
}
// 삼각형이 아래를 보면 뒤집음 (띠의 d0 < d1 순서와 상관없이 위를 보게)
function fixUp(g) {
  const p = g.attributes.position.array, ix = g.index.array;
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    const ux = p[b] - p[a], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vz = p[c + 2] - p[a + 2];
    if (uz * vx - ux * vz < 0) { const tmp = ix[t + 1]; ix[t + 1] = ix[t + 2]; ix[t + 2] = tmp; } // (y = 위: 법선 y = uz·vx − ux·vz)
  }
}

// 여러 BufferGeometry를 하나로 (position·normal·uv 있는 것끼리)
function merge(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, ov * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, ov * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, ov * 2);
    if (g.index) { const a = g.index.array; for (let k = 0; k < a.length; k++) idx[oi + k] = a[k] + ov; oi += a.length; } else { for (let k = 0; k < n; k++) idx[oi + k] = ov + k; oi += n; }
    ov += n;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  m.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  m.setIndex(new THREE.BufferAttribute(idx, 1));
  return m;
}

// 네 점 판 (a·b 아래, 위로 h): 벽 앞면·철망 등. 점은 three 좌표 Vector3, u0·u1 가로 무늬, v 0~1
function quadStrip(pts, h, u, flip = false, y0 = 0) {
  const pos = [], uv = [], idx = [];
  pts.forEach((p, k) => { pos.push(p.x, p.y + y0, p.z, p.x, p.y + y0 + h, p.z); uv.push(u[k], 0, u[k], 1); });
  for (let k = 0; k + 1 < pts.length; k++) { const a = k * 2; if (flip) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- 무늬 ----------
function textures() {
  const T = {};
  // 서킷 아스팔트: 짙은 회색 + 잔 알갱이, 가장자리 흰 선 (도로 폭 전체 = 가로 0~1)
  T.road = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#3c3e42'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 26000, 61, 18, 3, 1);
    speckle(g, w, h, 1200, 44, 10, 5, 2);
    const lw = (0.22 / 13) * w;
    g.fillStyle = '#ecebe6';
    g.fillRect(0, 0, lw, h); g.fillRect(w - lw, 0, lw, h);
  });
  // 연석: 빨강·흰 1m씩 (앞뒤 무늬 2m), 바깥쪽으로 조금 어둡게
  T.kerb = canvasTex(64, 256, (g, w, h) => {
    for (let k = 0; k < 2; k++) { g.fillStyle = k ? '#efeee9' : '#c8141c'; g.fillRect(0, (k * h) / 2, w, h / 2); }
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 500, 120, 60, 9, 1);
    g.globalAlpha = 0.25; g.fillStyle = '#000'; for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 1.5); g.globalAlpha = 1; // 홈
  });
  // 초록 칠 (연석 뒤 아스팔트 위)
  T.green = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#2d6e35'; g.fillRect(0, 0, w, h); speckle(g, w, h, 1500, 90, 40, 11, 1); });
  // 탈출로 아스팔트 (도로보다 조금 밝고 거침)
  T.runoff = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#4e5054'; g.fillRect(0, 0, w, h); speckle(g, w, h, 6000, 82, 40, 13, 2); speckle(g, w, h, 900, 55, 20, 17, 4); });
  // 자갈밭: 베이지 회색 자갈
  T.gravel = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#7d7466'; g.fillRect(0, 0, w, h);
    const r = rng(21);
    for (let i = 0; i < 9000; i++) {
      const v = 108 + r() * 60, x = r() * w, y = r() * h, s = 0.7 + r() * 1.4;
      g.fillStyle = `rgb(${v | 0},${(v * 0.94) | 0},${(v * 0.82) | 0})`;
      g.beginPath(); g.ellipse(x, y, s, s * (0.6 + r() * 0.4), r() * PI, 0, PI * 2); g.fill();
    }
  });
  // 타이어 벽 앞면: 벨트 덮개 (3m마다 빨강·흰 판, 검은 이음매·볼트), 위 = 타이어 윗면
  T.tire = canvasTex(512, 64, (g, w, h) => {
    const cols = ['#c8141c', '#efeee9'];
    for (let k = 0; k < 2; k++) { g.fillStyle = cols[k]; g.fillRect((k * w) / 2, 0, w / 2, h); }
    g.fillStyle = '#111'; g.fillRect(0, 0, 4, h); g.fillRect(w / 2 - 2, 0, 4, h);
    g.fillStyle = 'rgba(0,0,0,0.35)'; for (let y = 6; y < h; y += 26) for (let x = 12; x < w; x += 22) { g.beginPath(); g.arc(x, y, 1.6, 0, PI * 2); g.fill(); }
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  T.tireTop = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#141416'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { const cx = (x + 0.5) * 64, cy = (y + 0.5) * 64; g.strokeStyle = '#2a2b2e'; g.lineWidth = 9; g.beginPath(); g.arc(cx, cy, 22, 0, PI * 2); g.stroke(); g.fillStyle = '#0b0b0c'; g.beginPath(); g.arc(cx, cy, 13, 0, PI * 2); g.fill(); }
  });
  // 콘크리트 벽 (4m마다 이음매)
  T.concrete = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#b9b8b2'; g.fillRect(0, 0, w, h); speckle(g, w, h, 1500, 180, 40, 31, 1); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 0, 2, h); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, h - 6, w, 6); });
  // 광고판 묶음 (가로 8칸): 지어낸 이름들 (실제 상표 없음)
  T.ads = canvasTex(2048, 128, (g, w, h) => {
    const n = CV.sponsors.length, cw = w / n;
    const pal = [['#c8141c', '#ffffff'], ['#101215', '#ffcf1a'], ['#1d4fa3', '#ffffff'], ['#f2f2ee', '#101215'], ['#0f5b3e', '#f2f2ee'], ['#ffcf1a', '#101215'], ['#16171a', '#ff3341'], ['#e8e4da', '#1d4fa3']];
    CV.sponsors.forEach((name, k) => {
      const [bg, fg] = pal[k % pal.length];
      g.fillStyle = bg; g.fillRect(k * cw, 0, cw, h);
      g.fillStyle = fg; g.font = `italic 900 ${name.length > 10 ? 50 : 62}px 'Arial Black', 'Arial', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(name, k * cw + cw / 2, h / 2 + 3, cw - 24);
    });
  }, false);
  T.ads.wrapS = THREE.ClampToEdgeWrapping;
  // 철망 (알파): 마름모 철사
  T.fence = canvasTex(128, 128, (g, w, h) => { // 마름모 4×4 (1m 칸 → 25cm 눈)
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(205,208,212,1)'; g.lineWidth = 2.4;
    const c = w / 4;
    for (let a = -4; a <= 8; a++) { g.beginPath(); g.moveTo(a * c, 0); g.lineTo(a * c + h, h); g.stroke(); g.beginPath(); g.moveTo(a * c, 0); g.lineTo(a * c - h, h); g.stroke(); }
  });
  T.fence.repeat.set(1, CV.fenceTop - CV.wallH);
  // 관중: 줄마다 앉은 사람 (여러 색 머리·옷), 빈 의자 조금
  T.crowd = canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = '#3a3d44'; g.fillRect(0, 0, w, h);
    const r = rng(77), shirts = ['#d33a2c', '#2f5fb8', '#f2f2ee', '#f0b20c', '#1f8a4c', '#e6702e', '#7b3fa0', '#16171a', '#e94e77', '#5bc0eb'];
    for (let x = 2; x < w; x += 9 + r() * 3) {
      if (r() < 0.12) { g.fillStyle = '#c4c7cc'; g.fillRect(x, 30, 7, 22); continue; } // 빈 의자
      g.fillStyle = shirts[Math.floor(r() * shirts.length)]; g.fillRect(x, 26, 8, 28);
      g.fillStyle = r() < 0.5 ? '#e7b48f' : r() < 0.5 ? '#9a6a4a' : '#5a3a28'; g.beginPath(); g.arc(x + 4, 20, 4.2, 0, PI * 2); g.fill();
      if (r() < 0.3) { g.fillStyle = shirts[Math.floor(r() * shirts.length)]; g.fillRect(x - 1, 13, 10, 4); } // 모자
    }
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 56, w, 8);
  });
  // 피트 차고 문 (12m 한 칸: 문 + 팀 띠), 위층 유리
  T.garage = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#d9dade'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2b2e34'; g.fillRect(w * 0.08, h * 0.28, w * 0.84, h * 0.72); // 문 (열린 차고 안쪽 어둡게)
    g.fillStyle = '#4a4f58'; for (let y = h * 0.3; y < h; y += 10) g.fillRect(w * 0.08, y, w * 0.84, 2);
    g.fillStyle = '#c8141c'; g.fillRect(0, h * 0.06, w, h * 0.12);
    g.fillStyle = '#fff'; g.font = "800 22px 'Arial', sans-serif"; g.textAlign = 'center'; g.fillText('PIT', w / 2, h * 0.15);
  });
  T.glass = canvasTex(256, 64, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9fb3c4'); gr.addColorStop(1, '#3d4f60'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#262a30'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 3, h); g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3);
  });
  // 출발선 체크무늬 · 그리드 칸 흰색
  T.checker = canvasTex(128, 16, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#101215' : '#f4f5f7'; g.fillRect(x * 8, y * 8, 8, 8); } });
  // 제동 거리 판 (150 · 100 · 50)
  T.board = (m) => canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); g.strokeStyle = '#16171a'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#16171a'; g.font = "900 58px 'Arial Black', 'Arial', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(m), w / 2, h / 2 + 3);
  }, false);
  // 육교 현수막
  T.banner = canvasTex(1024, 128, (g, w, h) => {
    g.fillStyle = '#c8141c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff'; g.font = "italic 900 84px 'Arial Black', 'Arial', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('STEERFONE', w / 2, h / 2 + 4);
    g.fillStyle = '#16171a'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
  }, false);
  return T;
}

// ---------- 모두 만들기 ----------
// track (edge 포함), terrain (땅 높이), mat(o) → 재질 (게임: 헤드라이트 빛 웅덩이 받는 MeshStandardMaterial)
export function buildCircuit(track, terrain, mat, { fence = true } = {}) {
  const group = new THREE.Group();
  group.name = 'circuit';
  const E = track.edge, R = track.roadHalf, N = track.count, T = textures();
  const P = (i, d, up = 0) => new THREE.Vector3(track.x[i] - track.ty[i] * d, track.z[i] + up, -(track.y[i] + track.tx[i] * d));
  const add = (geo, m, name, shadow = true) => { const o = new THREE.Mesh(geo, m); o.name = name; o.receiveShadow = true; o.castShadow = shadow; group.add(o); return o; };
  const flat = (o) => mat({ roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...o });

  // 1) 도로
  add(band(track, () => -R, () => R, () => 0.03, 13), mat({ map: T.road, roughness: 0.82 }), 'road', false);
  // 2) 연석·초록 칠·탈출로·자갈 (양쪽)
  const kerbG = [], greenG = [], runG = [], gravG = [];
  for (const side of [0, 1]) {
    const sg = side === 0 ? 1 : -1, K = E.kerb[side], A = E.asph[side], Gv = E.grav[side];
    const kOn = (i) => K[i] > 0 || K[(i + 1) % N] > 0;
    kerbG.push(band(track, () => sg * R, (i) => sg * (R + Math.max(K[i], 0.01)), () => 0.045, 2, kOn));
    const paint = (i) => A[i] > K[i] + 3.5;
    const kIn = (i) => R + Math.max(K[i], 0.3);
    greenG.push(band(track, (i) => sg * kIn(i), (i) => sg * (kIn(i) + 2), () => 0.026, 6, (i) => paint(i) || paint((i + 1) % N)));
    runG.push(band(track, (i) => sg * (paint(i) ? kIn(i) + 2 : kIn(i)), (i) => sg * (R + Math.max(A[i], Math.max(K[i], 0.3) + 0.05)), () => 0.022, 9, (i) => A[i] > 0.5 || A[(i + 1) % N] > 0.5));
    gravG.push(band(track, (i) => sg * (R + Math.max(A[i], K[i])), (i) => sg * (R + Math.max(A[i], K[i]) + Math.max(Gv[i], 0.01)), () => 0.016, 7, (i) => Gv[i] > 0.3 || Gv[(i + 1) % N] > 0.3));
  }
  add(merge(kerbG), flat({ map: T.kerb, roughness: 0.6 }), 'kerbs', false);
  add(merge(greenG), flat({ map: T.green, roughness: 0.85 }), 'paint', false);
  add(merge(runG), flat({ map: T.runoff, roughness: 0.9 }), 'runoff', false);
  add(merge(gravG), flat({ map: T.gravel, roughness: 1 }), 'gravel', false);
  // 3) 피트 길 (메인 직선 왼쪽 벽 뒤)
  const pit = E.pit, inPit = (i) => { let s = track.s[i]; if (s > track.length / 2) s -= track.length; return s >= pit.s0 - 4 && s <= pit.s1 + 4; };
  add(band(track, () => R + pit.lane[0], () => R + pit.lane[1], () => 0.02, 13, inPit), flat({ map: T.runoff, roughness: 0.85 }), 'pitlane', false);
  add(band(track, () => R + 9.6, () => R + 9.8, () => 0.03, 13, inPit), flat({ color: 0xecebe6 }), 'pitline', false);

  // 4) 벽 (타이어 벽·콘크리트 벽) + 철망: 벽 줄을 같은 종류끼리 나눠 앞면·윗면·뒷면
  const tireF = [], tireT = [], conF = [], conT = [], fenceG = [], posts = [], adQ = [];
  let adK = 0;
  for (const L of E.lines) {
    const sg = L.side === 0 ? 1 : -1;
    // 같은 종류로 이어진 조각
    let run = [L.pts[0]];
    const flush = () => {
      if (run.length < 2) { run = [run[run.length - 1]]; return; }
      const kind = run[0].kind, tire = kind === 0, H = kind === 2 ? CV.pitWallH : CV.wallH, D = tire ? CV.tireDepth : CV.concreteDepth;
      // 벽 면 점 (three 좌표) + 뒤쪽 점 (도로 반대로 D)
      const front = [], back = [], u = [];
      let acc = 0;
      run.forEach((p, k) => {
        const q = run[Math.min(run.length - 1, k + 1)], o = run[Math.max(0, k - 1)];
        let tx = q.x - o.x, ty = q.y - o.y; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        const ox = ty * sg * -1, oy = -tx * sg * -1; // 도로 반대쪽 (벽 뒤)
        if (k > 0) acc += Math.hypot(p.x - run[k - 1].x, p.y - run[k - 1].y);
        const g = terrainZ(p);
        front.push(new THREE.Vector3(p.x, g, -p.y)); back.push(new THREE.Vector3(p.x + ox * D, g, -(p.y + oy * D))); u.push(acc);
      });
      const uF = u.map((a) => a / (tire ? 6 : 4));
      (tire ? tireF : conF).push(quadStrip(front, H, uF, sg > 0), quadStrip(back, H, uF, sg < 0)); // 앞면은 도로 쪽
      // 윗면
      const top = [], tuv = [], ti = [];
      front.forEach((f, k) => { const b = back[k]; top.push(f.x, f.y + H, f.z, b.x, b.y + H, b.z); tuv.push(uF[k] * (tire ? 4 : 1), 0, uF[k] * (tire ? 4 : 1), tire ? 2 : 0.2); });
      for (let k = 0; k + 1 < front.length; k++) { const a = k * 2; ti.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(tuv, 2)); tg.setIndex(ti); fixUp(tg); tg.computeVertexNormals();
      (tire ? tireT : conT).push(tg);
      // 철망: 벽 위, 면에서 조금 뒤 + 기둥
      if (fence) {
        const fp = front.map((f, k) => f.clone().lerp(back[k], Math.min(1, CV.fenceBack / D)));
        fenceG.push(quadStrip(fp, CV.fenceTop - H, u, false, H));
        let next = 0;
        fp.forEach((f, k) => { if (u[k] >= next) { posts.push(f); next = u[k] + CV.postGap; } });
      }
      // 광고판: 콘크리트 벽 앞면에 32m마다 6m
      if (!tire) {
        for (let a = 10; a + 6 < acc; a += 32) {
          const k0 = u.findIndex((x) => x >= a), k1 = u.findIndex((x) => x >= a + 6);
          if (k0 < 0 || k1 < 0 || k1 <= k0) continue;
          const pts = front.slice(k0, k1 + 1).map((f, j) => { const k = k0 + j, b = back[k]; return f.clone().addScaledVector(b.clone().sub(f).normalize(), -0.03); });
          const slot = adK++ % CV.sponsors.length, us = pts.map((_, j) => { const f = (u[k0 + j] - u[k0]) / (u[k1] - u[k0]); return (slot + (sg > 0 ? f : 1 - f)) / CV.sponsors.length; }); // (오른쪽 벽은 거꾸로 — 도로에서 읽히게)
          adQ.push(quadStrip(pts, H * 0.8, us, sg > 0, H * 0.1));
        }
      }
      run = [run[run.length - 1]];
    };
    for (let k = 1; k < L.pts.length; k++) { run.push(L.pts[k]); if (L.pts[k].kind !== run[0].kind) flush(); }
    flush();
  }
  function terrainZ(p) { return Math.max(track.z[p.i] - 0.02, Math.min(track.z[p.i] + 0.05, terrain.heightAt(p.x, p.y))); }
  if (tireF.length) { add(merge(tireF), mat({ map: T.tire, roughness: 0.75 }), 'tirewall'); add(merge(tireT), mat({ map: T.tireTop, roughness: 0.95 }), 'tiretop'); }
  if (conF.length) { add(merge(conF), mat({ map: T.concrete, roughness: 0.85 }), 'wall'); add(merge(conT), mat({ map: T.concrete, roughness: 0.85 }), 'walltop'); }
  if (adQ.length) add(merge(adQ), mat({ map: T.ads, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 'ads', false);
  if (fence && fenceG.length) {
    const fm = mat({ map: T.fence, transparent: false, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 });
    const f = add(merge(fenceG), fm, 'fence', false);
    f.castShadow = false;
    const pg = new THREE.CylinderGeometry(0.06, 0.06, CV.fenceTop, 6); pg.translate(0, CV.fenceTop / 2, 0);
    const pm = new THREE.InstancedMesh(pg, mat({ color: 0x8a8f96, roughness: 0.45, metalness: 0.7 }), posts.length);
    const m4 = new THREE.Matrix4();
    posts.forEach((p, k) => pm.setMatrixAt(k, m4.makeTranslation(p.x, p.y, p.z)));
    pm.name = 'fenceposts'; pm.castShadow = true; group.add(pm);
  }

  // 5) 관중석: 벽 뒤 7m부터 줄마다 뒤로·위로 (벽 따라 휘어짐), 지붕
  const S = CV.stand, stepsG = [], riserG = [], roofG = [], backG = [], colPos = [];
  for (const st of E.stands) {
    const sg = st.side === 0 ? 1 : -1, ids = [];
    for (let i = st.from; ; i = (i + 1) % N) { ids.push(i); if (i === st.to) break; }
    const sel = ids.filter((_, k) => k % 4 === 0);
    if (sel.length < 3) continue;
    const base = (i, k) => { const d = sg * (E.bar[st.side][i] + S.back + k * S.rowD); return P(i, d, 0); };
    const gz = (i) => track.z[i] + 0.1;
    for (let k = 0; k < S.rows; k++) {
      const front = sel.map((i) => { const v = base(i, k); v.y = gz(i) + 0.4 + k * S.rowH; return v; });
      const backP = sel.map((i) => { const v = base(i, k + 1); v.y = gz(i) + 0.4 + k * S.rowH; return v; });
      // 디딤 (가로 판): 사람 무늬
      const pos = [], uv = [], idx = [];
      sel.forEach((_, j) => { const a = front[j], b = backP[j]; pos.push(a.x, a.y, a.z, b.x, b.y, b.z); uv.push(j * 0.35, 0, j * 0.35, 1); });
      for (let j = 0; j + 1 < sel.length; j++) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); fixUp(g); g.computeVertexNormals();
      stepsG.push(g);
      // 앞 (세로 판): 앉은 사람 (줄 위로)
      riserG.push(quadStrip(front.map((v) => v.clone().setY(v.y - S.rowH)), S.rowH, sel.map((_, j) => j * 0.35), sg > 0));
    }
    // 뒷벽 + 지붕 (맨 뒷줄 위) + 기둥
    const backTop = sel.map((i) => { const v = base(i, S.rows); v.y = gz(i); return v; });
    const hTop = 0.4 + S.rows * S.rowH;
    backG.push(quadStrip(backTop, hTop + S.roof, sel.map((_, j) => j * 0.5), sg < 0));
    const rf = [], ruv = [], ri = [];
    sel.forEach((i, j) => {
      const a = base(i, S.rows); a.y = gz(i) + hTop + S.roof; const b = base(i, -1.5); b.y = gz(i) + hTop + S.roof - 1.2;
      rf.push(a.x, a.y, a.z, b.x, b.y, b.z); ruv.push(j, 0, j, 1);
      if (j % 3 === 0) colPos.push(base(i, S.rows - 0.3).setY(gz(i)));
    });
    for (let j = 0; j + 1 < sel.length; j++) { const a = j * 2; ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rf, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(ruv, 2)); rg.setIndex(ri); fixUp(rg); rg.computeVertexNormals();
    roofG.push(rg);
  }
  if (stepsG.length) {
    const crowd = mat({ map: T.crowd, roughness: 0.9 });
    add(merge(stepsG), mat({ color: 0x7c8088, roughness: 0.9, side: THREE.DoubleSide }), 'standsteps');
    add(merge(riserG), crowd, 'crowd');
    add(merge(backG), mat({ color: 0xd8d9dc, roughness: 0.7, side: THREE.DoubleSide }), 'standback');
    add(merge(roofG), mat({ color: 0xf1f2f4, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }), 'standroof');
    const cg = new THREE.CylinderGeometry(0.18, 0.18, 1, 8); cg.translate(0, 0.5, 0);
    const cm = new THREE.InstancedMesh(cg, mat({ color: 0xcfd2d6, roughness: 0.4, metalness: 0.6 }), colPos.length), m4 = new THREE.Matrix4();
    const hCol = 0.4 + S.rows * S.rowH + S.roof;
    colPos.forEach((p, k) => cm.setMatrixAt(k, m4.compose(p, new THREE.Quaternion(), new THREE.Vector3(1, hCol, 1))));
    cm.castShadow = true; group.add(cm);
  }

  // 6) 피트 건물 (메인 직선 왼쪽): 차고 1층 + 유리 2층 + 지붕 테라스, 가운데 관제탑
  {
    const i0 = idxAt(track, pit.s0 + 10), i1 = idxAt(track, pit.s1 - 10), [g0, g1] = pit.garage;
    const a = P(i0, R + g0), b = P(i1, R + g0), c = P(i0, R + g1);
    const len = a.distanceTo(b), depth = a.distanceTo(c), mid = a.clone().add(b).multiplyScalar(0.5).add(c.clone().sub(a).multiplyScalar(0.5));
    const yaw = Math.atan2(-(b.z - a.z), b.x - a.x), z0 = Math.min(track.z[i0], track.z[i1]);
    const bld = new THREE.Group(); bld.position.set(mid.x, z0, mid.z); bld.rotation.y = yaw;
    // 몸통 (회색), 앞면 차고 문 (12m마다), 2층 유리 띠, 지붕 판
    const body = new THREE.Mesh(new THREE.BoxGeometry(len, 9, depth), mat({ color: 0xcdd0d4, roughness: 0.7 }));
    body.position.y = 4.5; body.castShadow = body.receiveShadow = true; bld.add(body);
    const gTex = T.garage.clone(); gTex.needsUpdate = true; gTex.repeat.set(len / 12, 1);
    const doors = new THREE.Mesh(new THREE.PlaneGeometry(len, 4.6), mat({ map: gTex, roughness: 0.6 }));
    doors.position.set(0, 2.3, depth / 2 + 0.02); bld.add(doors);
    const glTex = T.glass.clone(); glTex.needsUpdate = true; glTex.repeat.set(len / 8, 1);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(len, 3.2), mat({ map: glTex, roughness: 0.15, metalness: 0.6 }));
    glass.position.set(0, 6.4, depth / 2 + 0.03); bld.add(glass);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 2, 0.4, depth + 4), mat({ color: 0xf2f3f5, roughness: 0.5 }));
    roof.position.set(0, 9.2, 1.2); roof.castShadow = true; bld.add(roof);
    // 관제탑 (출발선 근처, 5층 유리)
    const tower = new THREE.Mesh(new THREE.BoxGeometry(14, 22, 12), mat({ map: (() => { const t = T.glass.clone(); t.needsUpdate = true; t.repeat.set(2, 5); return t; })(), roughness: 0.2, metalness: 0.5 }));
    const towerX = -len / 2 + (len * (0 - pit.s0 - 10)) / (pit.s1 - pit.s0 - 20) - 18;
    tower.position.set(towerX, 11 + 9.4, -2); tower.castShadow = true; bld.add(tower);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.2), mat({ map: T.banner, roughness: 0.5, emissive: 0xffffff, emissiveMap: T.banner, emissiveIntensity: 0.15 }));
    sign.position.set(towerX, 30.6, 4.05); bld.add(sign);
    group.add(bld);
  }

  // 7) 육교 (뒷직선 가운데): 길 위 7m, 양쪽 벽 바깥 탑, 앞뒤 현수막
  {
    const c = E.corners.find((k) => k.item === 19) || E.corners[Math.floor(E.corners.length / 2)];
    const i = idxAt(track, (c.s0 + c.s1) / 2 - 120), L = E.bar[0][i] + 2, Rr = E.bar[1][i] + 2;
    const a = P(i, L), b = P(i, -Rr), len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5);
    const br = new THREE.Group(); br.position.set(mid.x, track.z[i], mid.z); br.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 1.6, 3), mat({ color: 0x9aa0a8, roughness: 0.5, metalness: 0.4 }));
    deck.position.y = 7.8; deck.castShadow = true; br.add(deck);
    for (const sz of [-1, 1]) { const bn = new THREE.Mesh(new THREE.PlaneGeometry(len * 0.62, 1.5), mat({ map: T.banner, roughness: 0.5 })); bn.position.set(0, 7.8, sz * 1.52); bn.rotation.y = sz > 0 ? 0 : PI; br.add(bn); }
    for (const sx of [-1, 1]) { const tw = new THREE.Mesh(new THREE.BoxGeometry(2.6, 9, 3.4), mat({ color: 0x80868e, roughness: 0.6 })); tw.position.set((sx * len) / 2, 4.5 - 0.5, 0); tw.castShadow = true; br.add(tw); }
    group.add(br);
  }

  // 8) 제동 거리 판 (벽 앞 풀밭, 다가오는 차를 봄)
  for (const bd of E.boards) {
    const i = idxAt(track, bd.s), sg = bd.side === 0 ? 1 : -1, d = sg * Math.min(R + 4.2, E.bar[bd.side][i] - 1.5);
    const p = P(i, d), yaw = Math.atan2(track.ty[i], track.tx[i]);
    const g = new THREE.Group(); g.position.copy(p); g.rotation.y = yaw; // (자기 x = 진행 방향)
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), mat({ map: T.board(bd.m), roughness: 0.5 })); face.position.y = 1.45; face.rotation.y = -PI / 2; g.add(face); // 다가오는 차를 봄
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2, 0.08), mat({ color: 0x2a2c30 })); pole.position.set(-0.05, 0.9, 0); g.add(pole);
    group.add(g);
  }

  // 9) 출발선 체크무늬 + 그리드 칸 (흰 ㄷ자)
  {
    add(band(track, () => -R, () => R, () => 0.034, 1, (i) => i === 0 || i === N - 1 || i === 1), flat({ map: T.checker, roughness: 0.6 }), 'startline', false);
    const lines = [], white = flat({ color: 0xf0efea, roughness: 0.6 });
    const g = track.grid || { back: 14, gap: 8, side: 2.9 };
    for (let slot = 0; slot < 8; slot++) {
      const back = g.back + slot * g.gap - 2.4, i = idxAt(track, track.length - back), d = (slot % 2 === 0 ? 1 : -1) * g.side;
      lines.push(band(track, () => d - 1.1, () => d + 1.1, () => 0.034, 1, (j) => j === i || j === (i + 1) % N));
      for (const e of [-1.05, 1.05]) lines.push(band(track, () => d + e - 0.08, () => d + e + 0.08, () => 0.034, 1, (j) => (i - j + N) % N <= 2)); // 앞 줄에서 뒤로 2m
    }
    add(merge(lines), white, 'grid', false);
  }
  group.userData.textures = T;
  return group;
}

function idxAt(track, s) { const N = track.count; return ((Math.round(s / track.seg) % N) + N) % N; }

// 출발 신호 문 기둥 자리 (벽 바깥 1.4m, 왼쪽·오른쪽): js/env/gantry.js·js/obstacles.js가 씀
export function gantrySpan(track) {
  const E = track.edge;
  return E ? [E.bar[0][0] + 1.4, E.bar[1][0] + 1.4] : null;
}
export { EDGE };
