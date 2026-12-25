// 출발 신호 문 (v0.035, 사용자 결정: 화면 UI 대신 실제 3D · F1처럼 출발선 위를 가로지르는 문 · 빨간 불이 1초마다 한 줄씩 켜지고
// 다 꺼지면 출발 · 숫자는 없음). 철골 트러스 들보 + 양쪽 기둥(가드레일 바깥) + 차선마다 신호판(5줄 × 2개, 불마다 차양)
// 모양 값은 임시값 (README '임의로 정한 것')
import * as THREE from 'three';
import { GATE } from '../over.js';

export const GANTRY = {
  post: 1.3, // 기둥: 가드레일에서 바깥으로 (m)
  postW: 0.42, // 기둥 단면 (m)
  chord: GATE.chord, // 들보(트러스) 아래·위 줄 높이 (도로 위 m) — (v0.242) 부딪히는 자리와 같게 js/over.js에
  depth: GATE.depth, // 들보 앞뒤 폭 (m)
  bay: 0.8, // 트러스 칸 길이 (m)
  units: GATE.units, // 신호판 가운데 자리 (도로 가운데에서 왼쪽 +, m): 차선 가운데보다 0.4m 왼쪽 — 운전석 오른쪽 위 후방 카메라 화면에 안 가리게
  // (v0.051 사용자 요청 "f1 스타팅 라이트 좀 더 크게": 신호판·불을 1.6배 — 예전 2.1 × 1.02m, 불 반지름 12.5cm)
  unitW: GATE.unitW, unitH: GATE.unitH, // 신호판 크기 (m)
  pitch: 0.64, // 불 줄 사이 (m)
  lampR: 0.2, // 불 반지름 (m): 맨 뒤 자리(28m)에서도 알아보게
  row: 0.344, // 위·아래 불이 가운데에서 떨어진 거리 (m)
  visor: 0.21, // 불 위 차양 길이 (m)
  on: [4.2, 0.09, 0.05], // 켜진 불 색 (빛 번짐이 생길 만큼 밝되, 너무 밝으면 주황·흰색으로 보여서 이 정도)
  off: [0.09, 0.012, 0.01], // 꺼진 불 (어두운 빨간 LED)
  sway: { g: 9.5, drag: 1.1, max: 1.62, back: 0.3, flick: 0.75 }, // (v0.242) 부딪혔을 때: 제자리로 돌아오는 힘 1/s² · 멎는 정도 1/s · 많아야 이만큼 젖혀짐 rad (들보에 닿음) · 닿아서 되튀는 몫 · 불이 지직거리는 초
};
const G = GANTRY;

// LED 알갱이 무늬: 검은 바탕에 벌집처럼 놓인 둥근 알 (가운데 밝게)
function ledTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
  const sp = 12.5, r = 4.6;
  for (let row = -6; row <= 6; row++) for (let col = -6; col <= 6; col++) {
    const x = 64 + (col + (row & 1 ? 0.5 : 0)) * sp, y = 64 + row * sp * 0.866;
    if (Math.hypot(x - 64, y - 64) > 58) continue;
    const gr = g.createRadialGradient(x - 0.8, y - 0.8, 0, x, y, r);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.55, '#d8d8d8'); gr.addColorStop(1, '#3a3a3a');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// 여러 그물 → 한 그물 (위치·법선·uv)
function merge(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const size = parts[0].attributes[name].itemSize;
    const arr = new Float32Array(parts.reduce((n, g) => n + g.attributes[name].array.length, 0));
    let o = 0;
    for (const g of parts) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  for (const g of [...list, ...parts]) g.dispose();
  out.computeBoundingSphere();
  return out;
}

// a → b 관 (반지름 r)
const _y = new THREE.Vector3(0, 1, 0);
function tube(a, b, r, seg = 8) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length();
  const g = new THREE.CylinderGeometry(r, r, L, seg, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_y, d.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}
function box(w, h, d, x, y, z) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; }
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// 문 한 채. 자기 좌표: 도로 가운데 출발선 = 0, x = 진행 방향 오른쪽, y = 위, +z = 다가오는 차 쪽 (신호판 앞면)
// track: 코스, terrain: 땅 높이, mat(o) → 재질 (게임은 헤드라이트 빛 웅덩이를 받는 재질)
// span(옵션, v0.044 서킷): [왼쪽, 오른쪽] 기둥 자리 (도로 가운데에서 m) — 없으면 양쪽 가드레일 바깥 1.3m
export function buildGantry(track, terrain, mat, span = null) {
  const i = 0, R = track.wallHalf + G.post, z0 = track.z[i], [L, Rr] = span || [R, R];
  const tx = track.tx[i], ty = track.ty[i];
  // 기둥 밑 땅 높이 (자기 좌표 y): 오른쪽(+x)은 도로 왼쪽 노멀의 반대
  const groundAt = (x) => terrain.heightAt(track.x[i] + ty * x, track.y[i] - tx * x) - z0;
  const [yLo, yHi] = G.chord, hd = G.depth / 2;
  const steel = [], concrete = [];
  // 기둥 (땅속 40cm부터 들보 위까지) + 받침 콘크리트 + 위 뚜껑
  for (const sx of [-1, 1]) {
    const x = sx < 0 ? -L : Rr, g = groundAt(x);
    steel.push(box(G.postW, yHi + 0.15 - (g - 0.4), G.postW, x, (yHi + 0.15 + g - 0.4) / 2, 0));
    concrete.push(box(0.95, 0.75, 0.95, x, g - 0.05, 0));
    steel.push(box(G.postW + 0.12, 0.05, G.postW + 0.12, x, yHi + 0.17, 0));
    // 기둥과 들보 잇는 버팀 (아래 모서리 대각)
    steel.push(tube(V(x, yLo - 0.9, 0), V(x - sx * 0.9, yLo, 0), 0.04));
  }
  // 트러스 들보: 네 모서리 줄 + 네 면 지그재그 + 칸마다 세로 줄
  const x0 = -L + G.postW / 2, x1 = Rr - G.postW / 2;
  for (const [y, z] of [[yLo, -hd], [yLo, hd], [yHi, -hd], [yHi, hd]]) steel.push(tube(V(x0, y, z), V(x1, y, z), 0.06, 10));
  const n = Math.max(2, Math.round((x1 - x0) / G.bay)), step = (x1 - x0) / n;
  for (let k = 0; k <= n; k++) {
    const x = x0 + k * step;
    for (const z of [-hd, hd]) steel.push(tube(V(x, yLo, z), V(x, yHi, z), 0.032, 6)); // 세로
    steel.push(tube(V(x, yLo, -hd), V(x, yLo, hd), 0.03, 6), tube(V(x, yHi, -hd), V(x, yHi, hd), 0.03, 6)); // 가로 (아래·위)
    if (k === n) break;
    const xa = x, xb = x + step, up = k % 2 === 0;
    for (const z of [-hd, hd]) steel.push(tube(V(xa, up ? yLo : yHi, z), V(xb, up ? yHi : yLo, z), 0.028, 6)); // 앞뒤 면 지그재그
    steel.push(tube(V(xa, yHi, up ? -hd : hd), V(xb, yHi, up ? hd : -hd), 0.026, 6)); // 위 면
    steel.push(tube(V(xa, yLo, up ? hd : -hd), V(xb, yLo, up ? -hd : hd), 0.026, 6)); // 아래 면
  }
  // 신호판: 들보 아래에 매달림. 불 5줄은 운전자 왼쪽(−x)부터 1~5번. (v0.242) 판마다 따로 — 들보에 매단 자리를 축으로 흔들림 (자기 좌표: 매단 자리 = 0)
  const units = G.units.map((d) => ({ x: -d /* 왼쪽 + → 자기 좌표는 오른쪽 + */, dark: [], steel: [], lamps: [] }));
  const cy = -GATE.hang - G.unitH / 2, front = 0.24;
  for (const { dark, steel, lamps } of units) {
    dark.push(box(G.unitW, G.unitH, 0.2, 0, cy, front - 0.1)); // 몸통
    for (const sx of [-1, 1]) steel.push(tube(V(sx * (G.unitW / 2 - 0.2), cy + G.unitH / 2, front - 0.1), V(sx * (G.unitW / 2 - 0.2), 0, 0), 0.025, 6)); // 매달개
    for (let c = 0; c < 5; c++) {
      const px = (c - 2) * G.pitch;
      dark.push(box(G.pitch - 0.06, G.unitH - 0.1, 0.1, px, cy, front + 0.05)); // 불 기둥 (튀어나온 칸)
      for (const ry of [G.row, -G.row]) {
        const ly = cy + ry;
        // 차양: 불 위쪽 반 원통 (앞으로 13cm)
        const hood = new THREE.CylinderGeometry(G.lampR + 0.03, G.lampR + 0.03, G.visor, 14, 1, true, Math.PI / 2, Math.PI); // 뒤쪽 반 → 세우면 위쪽 반
        hood.rotateX(Math.PI / 2);
        hood.translate(px, ly, front + 0.1 + G.visor / 2);
        dark.push(hood);
        lamps.push({ c, x: px, y: ly, z: front + 0.104 });
      }
    }
  }
  const group = new THREE.Group();
  const mSteel = mat({ color: 0xc9cdd3, metalness: 0.55, roughness: 0.42 });
  const mDark = mat({ color: 0x050506, metalness: 0, roughness: 0.78, envMapIntensity: 0.3, side: THREE.DoubleSide }); // 하늘이 덜 비쳐 검게
  const mConc = mat({ color: 0x8f8f8a, metalness: 0, roughness: 0.9 });
  const put = (to, list, m) => { const mesh = new THREE.Mesh(merge(list), m); mesh.castShadow = true; mesh.receiveShadow = true; to.add(mesh); };
  put(group, steel, mSteel); put(group, concrete, mConc);
  // 불: 판마다 한 번에 그리는 원판 10개, 켜짐·꺼짐은 원판마다 색으로. 원판엔 LED 알갱이 무늬 (F1 신호처럼)
  const disc = new THREE.CircleGeometry(G.lampR, 24);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff, map: ledTex() });
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  for (const u of units) {
    const g = (u.g = new THREE.Group()); g.position.set(u.x, yLo, 0); put(g, u.dark, mDark); put(g, u.steel, mSteel);
    const M = (u.mesh = new THREE.InstancedMesh(disc, lampMat, u.lamps.length));
    u.lamps.forEach((l, k) => { M.setMatrixAt(k, m4.makeTranslation(l.x, l.y, l.z)); M.setColorAt(k, col.setRGB(...G.off)); });
    M.computeBoundingSphere(); g.add(M); group.add(g); u.a = u.w = 0; u.n = 0; u.fl = 0; // a 젖혀진 각 (+ 진행 방향) · w 도는 빠르기 · n 맞은 횟수 · fl 불이 깜빡이는 남은 초
  }
  // 자리: 출발선 가운데, 진행 방향으로 돌림 (길가 판과 같은 돌림: +z가 다가오는 차 쪽)
  group.userData.span = [L, Rr]; // (v0.055 꽃가루·폭죽 자리)
  group.position.set(track.x[i], z0, -track.y[i]);
  group.rotation.y = Math.atan2(ty, tx) - Math.PI / 2;
  let lit = -1;
  // 켜진 줄 수 (0~5)
  const paint = (u, on) => { u.lamps.forEach((l, k) => u.mesh.setColorAt(k, col.setRGB(...(on(l, k) ? G.on : G.off)))); u.mesh.instanceColor.needsUpdate = true; };
  group.userData.setLights = (count) => {
    if (count === lit) return;
    lit = group.userData.lit = count;
    for (const u of units) { u.fl = 0; paint(u, (l) => l.c < count); }
  };
  // (v0.242) 부딪힌 신호판이 흔들림: boxes = 매달린 것들 (js/over.js — n 맞은 횟수, w 젖혀지는 빠르기). 들보에 매달린 추처럼 앞뒤로 흔들리다 멎고, 맞은 뒤 잠깐 불이 지직거림
  group.userData.swing = (dt, boxes) => {
    units.forEach((u, k) => {
      const o = boxes.find((b) => b.id === `lamp${k}`); if (!o) return; const S = G.sway, n = o.n || 0;
      if (n !== u.n) { if (n > u.n) { u.w += o.w; if (Math.abs(o.w) > 4) u.fl = lit > 0 ? 0 : S.flick; } u.n = n; }
      if (u.fl > 0) { u.fl -= dt; if (u.fl <= 0) paint(u, () => false); else { u.ft = (u.ft || 0) - dt; if (u.ft <= 0) { u.ft = 0.03 + Math.random() * 0.06; const p = 0.55 * (u.fl / S.flick); paint(u, () => Math.random() < p); } } }
      if (!u.a && !u.w) return;
      for (let t = Math.min(dt, 0.1); t > 1e-6; t -= 1 / 120) { const h = Math.min(t, 1 / 120); u.w += (-S.g * Math.sin(u.a) - S.drag * u.w) * h; u.a += u.w * h; if (u.a > S.max) { u.a = S.max; u.w *= -S.back; } else if (u.a < -S.max) { u.a = -S.max; u.w *= -S.back; } }
      if (Math.abs(u.a) < 0.004 && Math.abs(u.w) < 0.02) u.a = u.w = 0; u.g.rotation.x = u.a;
    });
  };
  return group;
}
