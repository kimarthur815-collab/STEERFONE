// 사막 길가 소품 (v0.117 사용자 결정 "길가 소품"): 나무 전봇대 줄과 늘어진 전선 · 낡은 표지판. 자리는 js/desert.js desertSide (전봇대는 부딪힘)
import * as THREE from 'three';
import { ko, LANG } from '../ko.js';

const SIGN = { jump: 0, rocks: 1, view: 2, gas: 3, cut: 4 }; // (그림 한 장에 두 칸씩 세 줄)
function signTexture() {
  const S = 512, H = S / 2, c = document.createElement('canvas'); c.width = S; c.height = 3 * H;
  const g = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  drawSigns(g, S, H);
  // 글씨체가 늦게 오면 다시 그림
  if (document.fonts && document.fonts.load) document.fonts.load("900 50px 'Pretendard Variable'", '협곡').then(() => { g.clearRect(0, 0, S, 3 * H); drawSigns(g, S, H); t.needsUpdate = true; }).catch(() => {});
  return t;
}
function drawSigns(g, S, H) {
  let a = 7; const r = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  const cell = (i, f) => { g.save(); g.translate((i % 2) * H, (i >> 1) * H); g.beginPath(); g.rect(0, 0, H, H); g.clip(); f(); g.restore(); };
  // 바램·녹·긁힘·총알 자국 (그려진 자리에만)
  const worn = (n, x0, y0, w, h) => {
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < n; i++) { const x = x0 + r() * w, y = y0 + r() * h, q = 3 + r() * 15, e = g.createRadialGradient(x, y, 0, x, y, q); e.addColorStop(0, `rgba(${108 + r() * 40 | 0},${52 + r() * 20 | 0},22,${0.35 + r() * 0.5})`); e.addColorStop(1, 'rgba(110,55,24,0)'); g.fillStyle = e; g.fillRect(x - q, y - q, q * 2, q * 2); }
    g.strokeStyle = 'rgba(90,60,40,0.35)'; for (let i = 0; i < 16; i++) { g.lineWidth = 0.6 + r(); const x = x0 + r() * w, y = y0 + r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 24); g.stroke(); }
    for (let i = 0; i < 4; i++) { const x = x0 + w * (0.15 + 0.7 * r()), y = y0 + h * (0.15 + 0.7 * r()); g.fillStyle = 'rgba(96,48,24,0.9)'; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); g.fillStyle = '#1a1310'; g.beginPath(); g.arc(x, y, 2.8, 0, 7); g.fill(); }
    g.globalCompositeOperation = 'source-over';
  };
  const diamond = (draw) => {
    g.save(); g.translate(H / 2, H / 2); g.rotate(Math.PI / 4); const d = H * 0.335; g.fillStyle = '#c9982a'; g.beginPath(); g.roundRect(-d, -d, 2 * d, 2 * d, 14); g.fill(); g.strokeStyle = '#221c14'; g.lineWidth = 6; g.beginPath(); g.roundRect(-d + 9, -d + 9, 2 * d - 18, 2 * d - 18, 9); g.stroke(); g.restore();
    g.save(); g.fillStyle = g.strokeStyle = '#221c14'; draw(); g.restore(); worn(26, 10, 10, H - 20, H - 20);
  };
  cell(SIGN.jump, () => diamond(() => { // 끊긴 길을 뛰어넘는 차
    g.fillRect(62, 158, 50, 12); g.fillRect(158, 158, 40, 12); g.beginPath(); g.moveTo(112, 158); g.lineTo(112, 148); g.lineTo(84, 158); g.fill();
    g.lineWidth = 7; g.setLineDash([11, 9]); g.beginPath(); g.moveTo(112, 138); g.quadraticCurveTo(138, 96, 168, 136); g.stroke(); g.setLineDash([]);
    g.save(); g.translate(139, 92); g.rotate(-0.08); g.beginPath(); g.roundRect(-25, -8, 50, 14, 5); g.fill(); g.beginPath(); g.roundRect(-13, -18, 25, 14, 5); g.fill(); g.beginPath(); g.arc(-14, 8, 6.5, 0, 7); g.arc(14, 8, 6.5, 0, 7); g.fill(); g.restore();
  }));
  cell(SIGN.rocks, () => diamond(() => { // 낙석
    g.beginPath(); g.moveTo(70, 182); g.lineTo(70, 98); g.lineTo(92, 88); g.lineTo(100, 112); g.lineTo(116, 124); g.lineTo(122, 150); g.lineTo(138, 182); g.fill();
    for (const [x, y, q] of [[126, 92, 12], [150, 120, 14], [164, 156, 10], [142, 154, 7], [112, 76, 7]]) { g.beginPath(); for (let k = 0; k < 6; k++) { const t = k * 1.05 + x; g.lineTo(x + Math.cos(t) * q * (0.8 + 0.3 * (k % 2)), y + Math.sin(t) * q); } g.fill(); }
  }));
  const EW = LANG === 'en' ? 222 : undefined; // (영어는 길어서 판 너비에 맞게 좁힘)
  const font = (px) => `900 ${px}px 'Pretendard Variable', 'Noto Sans KR', sans-serif`;
  const planks = (col, txt, dark) => { // 나무 널빤지 세 장
    for (let k = 0; k < 3; k++) { const y = 52 + k * 51; g.fillStyle = col[k]; g.fillRect(8 + (k % 2) * 4, y, H - 18, 48); g.strokeStyle = dark; g.globalAlpha = 0.35; for (let i = 0; i < 9; i++) { g.lineWidth = 0.6 + r(); const yy = y + 4 + r() * 40; g.beginPath(); g.moveTo(12, yy); g.bezierCurveTo(80, yy + (r() - 0.5) * 8, 170, yy + (r() - 0.5) * 8, H - 14, yy + (r() - 0.5) * 5); g.stroke(); } g.globalAlpha = 1; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#e9dcc0'; txt(); worn(10, 8, 52, H - 18, 150);
  };
  cell(SIGN.view, () => planks(['#6e4c30', '#7a5636', '#65452b'], () => { g.font = font(50); g.fillText(ko('협곡 전망길'), H / 2, 104, EW); g.lineWidth = 9; g.strokeStyle = '#e9dcc0'; g.beginPath(); g.moveTo(76, 172); g.lineTo(172, 172); g.moveTo(150, 152); g.lineTo(174, 172); g.lineTo(150, 192); g.stroke(); }, '#2c1c10'));
  // (v0.207 사용자 "6.해": 지름길에 표지판) 왼쪽 화살표
  cell(SIGN.cut, () => planks(['#6e4c30', '#7a5636', '#65452b'], () => { g.fillStyle = g.strokeStyle = '#ffd23d'; g.font = font(62); g.fillText(ko('지름길'), H / 2, 98, EW); g.lineWidth = 17; g.beginPath(); g.moveTo(214, 166); g.lineTo(54, 166); g.moveTo(86, 138); g.lineTo(54, 166); g.lineTo(86, 194); g.stroke(); }, '#24160c'));
  cell(SIGN.gas, () => planks(['#8e9a92', '#94a097', '#87938b'], () => { g.fillStyle = '#a32a1c'; g.font = font(48); g.fillText(ko('마지막 주유소'), H / 2, 100, EW); g.font = font(44); g.fillText('200 m', H / 2, 170); }, '#3c4440'));
}

// side: desertSide 결과 { runs: [[{ x, y, z, a, lean, tip }...]...], signs: [{ x, y, z, a, kind }] }
export function buildDesertSide(side, lamp, { shadows = true } = {}) {
  const group = new THREE.Group(); group.name = 'desert-side';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), one = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
  const merge = (list) => { // 여러 모양을 한 그물로 (위치·법선·색)
    const pos = [], nor = [], col = [], idx = [];
    for (const [g, c] of list) { const b = pos.length / 3, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); const k = c.length === 2 ? c[0].map((v, j) => v + (c[1][j] - v) * Math.min(1, Math.max(0, p.getY(i) / 8))) : c[0]; col.push(...k); } for (const i of g.index.array) idx.push(b + i); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
  };
  const inst = (geo, mat, ms, cast = true) => { const m = new THREE.InstancedMesh(geo, mat, ms.length); ms.forEach((x, k) => m.setMatrixAt(k, x)); m.computeBoundingSphere(); m.castShadow = shadows && cast; m.receiveShadow = true; m.renderOrder = 3; group.add(m); return m; };
  // 전봇대: 햇볕에 바랜 통나무 기둥 + 가로대 + 받침 + 애자 셋
  const wood = [[0.12, 0.08, 0.055], [0.25, 0.19, 0.14]];
  const pole = new THREE.CylinderGeometry(0.11, 0.17, 9.6, 7); pole.translate(0, 3.9, 0);
  const arm = new THREE.BoxGeometry(2.3, 0.14, 0.11); arm.translate(0, 8.05, 0.12);
  const br = [1, -1].map((s) => { const b = new THREE.BoxGeometry(0.05, 0.85, 0.04); b.rotateZ(s * 0.85); b.translate(s * 0.34, 7.72, 0.15); return b; });
  const cap = [-1.05, 0, 1.05].map((x) => { const b = new THREE.CylinderGeometry(0.035, 0.06, 0.2, 6); b.translate(x, x ? 8.22 : 8.78, x ? 0.12 : 0); return b; });
  const geo = merge([[pole, wood], [arm, [wood[1]]], ...br.map((b) => [b, [wood[0]]]), ...cap.map((b) => [b, [[0.12, 0.2, 0.17]]])]);
  const mats = [], wires = [], top = (o, x, out) => out.set(x, x ? 8.33 : 8.9, x ? 0.12 : 0).applyMatrix4(o);
  for (const run of side.runs) {
    const ms = run.map((p) => { e.set(p.lean, p.a, p.tip); return m4.compose(P.set(p.x, p.z, -p.y), q.setFromEuler(e), one).clone(); });
    mats.push(...ms);
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3();
    for (let i = 0; i + 1 < ms.length; i++) for (const x of [-1.05, 0, 1.05]) {
      top(ms[i], x, A); top(ms[i + 1], x, B); C.copy(A);
      const sag = 0.75 + 0.35 * ((i * 7 + x * 3 + 20) % 1.7), n = 9;
      for (let k = 1; k <= n; k++) { const t = k / n; D.lerpVectors(A, B, t); D.y -= sag * 4 * t * (1 - t); wires.push(C.x, C.y, C.z, D.x, D.y, D.z); C.copy(D); }
    }
  }
  if (mats.length) {
    inst(geo, lamp(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })), mats);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    const lm = new THREE.LineBasicMaterial({ color: 0x1a1613, transparent: true });
    lm.onBeforeCompile = (sh) => { // 멀면 흐려짐 (1픽셀 선이 멀리서 굵은 검은 줄로 보이지 않게)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWD;').replace('#include <project_vertex>', '#include <project_vertex>\nvWD = length(mvPosition.xyz);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWD;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 0.9 * (1.0 - smoothstep(45.0, 210.0, vWD));');
    };
    const wm = new THREE.LineSegments(g, lm); wm.renderOrder = 22;
    group.add(wm);
  }
  // 표지판
  const tex = signTexture(), face = lamp(new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.75, side: THREE.DoubleSide })), post = lamp(new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.95 })), lit = lamp(new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.75, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55 })); // lit: 노을을 등져도 지름길 판은 읽히게
  for (const s of side.signs) {
    const cut = s.kind === 'cut', board = cut || s.kind === 'view' || s.kind === 'gas', i = SIGN[s.kind], W = cut ? 4.4 : board ? 2.9 : 1.75;
    const g = new THREE.PlaneGeometry(W, W), uv = g.attributes.uv, u0 = (i % 2) * 0.5, v0 = (2 - (i >> 1)) / 3;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + 0.004 + uv.getX(k) * 0.492, v0 + 0.003 + uv.getY(k) * 0.328);
    g.translate(0, cut ? 2.9 : board ? 2.35 : 2.3, 0.07);
    const o = new THREE.Group(); o.position.set(s.x, s.z, -s.y); o.rotation.set(s.lean, s.a, s.tip, 'YXZ'); o.scale.setScalar(s.k);
    const f = new THREE.Mesh(g, cut ? lit : face); f.castShadow = shadows; f.receiveShadow = true; o.add(f);
    for (const x of cut ? [-1.45, 1.45] : board ? [-0.95, 0.95] : [0]) { const p = new THREE.Mesh(new THREE.BoxGeometry(cut ? 0.19 : board ? 0.13 : 0.09, cut ? 5.4 : board ? 4.2 : 3.6, 0.09), post); p.position.set(x, cut ? 1.4 : board ? 1.1 : 1.0, 0); p.castShadow = shadows; o.add(p); }
    group.add(o);
  }
  return group;
}
