// 클래식 — 흰 4도어 세단 (실제 회사 디자인·로고 없이 직접 만든 평범한 요즘 세단): 차 모양 = 아래 몸통 + 유리 지붕(그린하우스)
// 좌표: x 앞, y 위, z 오른쪽 (m), 원점은 차 가운데 아래 바닥. 패널마다 따로 된 그물 — 변신할 때 저마다 움직임
// 아래 몸통: 길이 방향 u(0 뒤 끝 → 1 앞 끝)·둘레 v(0 바닥 가운데 → 1 윗면 가운데) 오른쪽 반 → 왼쪽은 거울상
import * as THREE from 'three';
import { patch, mirrorZ, spline, smooth, lerp, rbox, lathe, tube, merge, mat, slab, roundRect } from './geo.js';

// 크기 (임시값: 요즘 중형 세단 정도)
export const DIM = {
  xF: 2.43, xR: -2.42, // 앞·뒤 끝
  W: 0.925, // 몸통 반 폭 (차 폭 1.85m)
  nose: 0.56, tail: 0.46, pN: 2.5, pT: 2.7, // 위에서 본 앞·뒤 둥근 깊이·모양 (초타원 지수)
  wheel: { r: 0.34, rim: 0.243, w: 0.245, fx: 1.40, rx: -1.45, z: 0.79, y: 0.34 }, // 바퀴 반지름·휠 반지름·폭, 앞·뒤 차축, 바퀴 가운데 옆 거리
  arch: 0.405, // 바퀴집 반지름
  rb: 0.085, rs: 0.07, // 아래 모서리·어깨 둥근 반지름
  gap: 0.0045, // 패널 틈 (매개변수로 반)
};
const D = DIM;
// 높이 곡선 (x → y): 바닥 끝(옆면 아래), 어깨(옆면 위 = 허리선), 윗면 가운데
const yb = spline([[-2.42, 0.33], [-2.05, 0.27], [-1.7, 0.205], [-1.0, 0.185], [1.0, 0.185], [1.7, 0.2], [2.15, 0.235], [2.43, 0.3]]);
const ys = spline([[-2.42, 0.84], [-2.25, 0.94], [-1.95, 0.99], [-1.45, 0.995], [-0.6, 0.975], [0.4, 0.955], [0.9, 0.94], [1.4, 0.88], [1.95, 0.795], [2.3, 0.73], [2.43, 0.69]]);
const crown = spline([[-2.42, 0.01], [-2.0, 0.03], [-1.4, 0.035], [0.9, 0.035], [1.6, 0.045], [2.2, 0.03], [2.43, 0.012]]);
// 바퀴 둘레 볼록한 몸통 (옆면 가운데 높이에서)
const flare = (x) => 0.016 * Math.exp(-(((x - D.wheel.fx) / 0.5) ** 2)) + 0.024 * Math.exp(-(((x - D.wheel.rx) / 0.58) ** 2));

// ---------- 아래 몸통 ----------
const uR = 0.175, uF = 0.81; // 뒤 둥근 끝 [0, uR] · 가운데 · 앞 둥근 끝 [uF, 1]
const xT0 = D.xR + D.tail, xN0 = D.xF - D.nose;
// u → 위에서 본 자리 (x, 반 폭 w)
export function plan(u) {
  u = Math.min(1, Math.max(0, u));
  if (u < uR) { const th = ((uR - u) / uR) * (Math.PI / 2); return [xT0 - D.tail * Math.sin(th) ** (2 / D.pT), D.W * Math.cos(th) ** (2 / D.pT)]; }
  if (u > uF) { const th = ((u - uF) / (1 - uF)) * (Math.PI / 2); return [xN0 + D.nose * Math.sin(th) ** (2 / D.pN), D.W * Math.cos(th) ** (2 / D.pN)]; }
  return [lerp(xT0, xN0, (u - uR) / (uF - uR)), D.W];
}
// x → u (가운데 구간·둥근 끝 모두, 오른쪽 옆면 기준)
export function uAt(x) {
  if (x <= xT0) { let lo = 0, hi = uR; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (plan(m)[0] < x) lo = m; else hi = m; } return (lo + hi) / 2; }
  if (x >= xN0) { let lo = uF, hi = 1; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (plan(m)[0] < x) lo = m; else hi = m; } return (lo + hi) / 2; }
  return uR + ((x - xT0) / (xN0 - xT0)) * (uF - uR);
}
// 둘레 구간 경계 (v)
export const V = { bot: 0.16, corner: 0.24, side: 0.64, sh: 0.74 };
// 아래 몸통 점 (오른쪽 반)
export function body(u, v) {
  const [x, w] = plan(u);
  const k = Math.min(1, w / 0.45); // 끝으로 갈수록 볼록함을 줄임
  // 둥근 모서리: 세로 반지름은 그대로(높이 맞춤이 끝까지 같게), 가로 반지름만 폭에 맞춰 줄임 (타원)
  const rbv = D.rb, rbh = Math.min(D.rb, w * 0.42), rsv = D.rs, rsh = Math.min(D.rs, w * 0.42);
  const y0 = yb(x), y1 = ys(x), yt = y1 + crown(x);
  const off = (s) => k * (-0.045 * (1 - s) ** 3 - 0.034 * s * s + flare(x) * Math.exp(-(((s - 0.42) / 0.26) ** 2)) + 0.004 * smooth(0.6, 0.66, s));
  const sA = y0 + rbv, sB = y1 - rsv;
  let z, y;
  if (v <= V.bot) { const t = v / V.bot; z = t * (w + off(0) - rbh); y = y0; }
  else if (v <= V.corner) { const a = -Math.PI / 2 + ((v - V.bot) / (V.corner - V.bot)) * (Math.PI / 2); z = w + off(0) - rbh + rbh * Math.cos(a); y = y0 + rbv + rbv * Math.sin(a); }
  else if (v <= V.side) { const s = (v - V.corner) / (V.side - V.corner); y = lerp(sA, sB, s); z = w + off(s); }
  else {
    const zs = w + off(1) - rsh; // 어깨 둥근 가운데
    // 윗면 포물선과 기울기가 맞는 어깨 끝 각
    let phiE = 1.45;
    for (let it = 0; it < 4; it++) { const zd = zs + rsh * Math.cos(phiE), yd = sB + rsv * Math.sin(phiE); const need = 2 * Math.max(0.004, yt - yd) / Math.max(1e-4, zd); phiE = Math.atan2(rsv, need * rsh); }
    if (v <= V.sh) { const a = ((v - V.side) / (V.sh - V.side)) * phiE; z = zs + rsh * Math.cos(a); y = sB + rsv * Math.sin(a); }
    else {
      const zd = zs + rsh * Math.cos(phiE), yd = sB + rsv * Math.sin(phiE), t = (v - V.sh) / (1 - V.sh);
      z = zd * (1 - t); y = yt - (yt - yd) * (zd > 1e-6 ? (z / zd) ** 2 : 0);
    }
  }
  return [x, y, z];
}

// 바퀴집 구멍 (패널을 만들 때): 옆면 바깥쪽(z > 0.6)에서 바퀴집 원 안이면 원 둘레로 붙일 점
export function archCut(p, zMin = 0.6) {
  if (Math.abs(p[2]) < zMin) return null;
  for (const wx of [D.wheel.fx, D.wheel.rx]) {
    const dx = p[0] - wx, dy = p[1] - D.wheel.y, r = Math.hypot(dx, dy);
    if (r < D.arch) return r > 1e-6 ? [wx + (dx * D.arch) / r, D.wheel.y + (dy * D.arch) / r, p[2]] : [wx, D.wheel.y + D.arch, p[2]];
  }
  return null;
}

// ---------- 유리 지붕 (그린하우스): u 0 뒤 유리 아래 → 1 앞 유리 아래, v 0 허리선 → 1 지붕 가운데 ----------
export const G = { xa: 0.9, xc: -1.4, rf: -0.24, rr: -0.86, B: -0.25, C: -1.06 }; // 앞 유리 아래·뒤 유리 아래·지붕 앞·지붕 뒤·B필러·C필러(뒷문 창 끝)
const H = spline([[-1.4, 1.03], [-1.25, 1.15], [-1.08, 1.28], [-0.9, 1.385], [-0.7, 1.43], [-0.45, 1.445], [-0.2, 1.425], [0.05, 1.34], [0.35, 1.215], [0.65, 1.085], [0.9, 0.975]]);
export const GV = { side: 0.42, rail: 0.56 };
const gx = (u) => lerp(G.xc, G.xa, u);
export const guAt = (x) => (x - G.xc) / (G.xa - G.xc);
export function green(u, v) {
  const x = gx(u), ub = uAt(x);
  const pb = body(ub, V.sh); // 허리선 (문 윗선)
  const zb = pb[2] - 0.004, yb0 = pb[1] - 0.002;
  const top = H(x), hs = Math.max(0, top - 0.045 - yb0);
  const zr = zb - 0.5 * hs, rr = Math.min(0.065, hs * 0.5, zr * 0.3);
  let z, y;
  if (v <= GV.side) { const s = v / GV.side; z = lerp(zb, zr + rr * 0.3, s) + 0.012 * Math.sin(Math.PI * s) * Math.min(1, hs / 0.2); y = lerp(yb0, yb0 + hs - rr, s); }
  else if (v <= GV.rail) { const s = (v - GV.side) / (GV.rail - GV.side), a = s * (Math.PI / 2) * 0.85; const cz = zr + rr * 0.3 - rr, cy = yb0 + hs - rr; z = cz + rr * Math.cos(a); y = cy + rr * Math.sin(a); }
  else {
    const s = (v - GV.rail) / (1 - GV.rail), a = (Math.PI / 2) * 0.85, cz = zr + rr * 0.3 - rr, cy = yb0 + hs - rr;
    const z0 = cz + rr * Math.cos(a), y0 = cy + rr * Math.sin(a);
    z = z0 * (1 - s); y = lerp(y0, Math.max(top, y0), 1 - (1 - s) ** 2);
  }
  return [x, y, z];
}

// ---------- 재질 ----------
export function materials() {
  const M = {
    paint: new THREE.MeshPhysicalMaterial({ color: 0xf1f1ee, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }),
    inner: new THREE.MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.75, metalness: 0.35, side: THREE.DoubleSide }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a0c0f, roughness: 0.04, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02, side: THREE.DoubleSide }),
    gloss: new THREE.MeshPhysicalMaterial({ color: 0x0b0b0d, roughness: 0.22, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04 }),
    matte: new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.72, metalness: 0.05, side: THREE.DoubleSide }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe6e8ea, roughness: 0.1, metalness: 1 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.88, metalness: 0 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xc4c8ce, roughness: 0.26, metalness: 1 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x2c2f35, roughness: 0.38, metalness: 0.9 }),
    disc: new THREE.MeshStandardMaterial({ color: 0x8a8d92, roughness: 0.45, metalness: 1 }),
    caliper: new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.4, metalness: 0.6 }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0x14171c, roughness: 0.05, metalness: 0.6, clearcoat: 1 }),
    drl: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 3.2, roughness: 0.3 }),
    tail: new THREE.MeshPhysicalMaterial({ color: 0x4a0508, roughness: 0.08, metalness: 0.2, clearcoat: 1 }),
    tailOn: new THREE.MeshStandardMaterial({ color: 0xff2a1f, emissive: 0xff1a10, emissiveIntensity: 2.4, roughness: 0.4 }),
  };
  return M;
}

// 몸통 면에서 바깥(+)·안(−)으로 e m 민 점 (법선은 u·v 앞뒤 차이로, 코 끝처럼 모인 곳은 앞쪽으로)
export function bodyOff(u, v, e) {
  const p = body(u, v), du = u > 0.5 ? -1e-3 : 1e-3, dv = v > 0.5 ? -1e-3 : 1e-3;
  const a = body(u + du, v), b = body(u, v + dv);
  const n = new THREE.Vector3().crossVectors(new THREE.Vector3(a[0] - p[0], a[1] - p[1], a[2] - p[2]).multiplyScalar(Math.sign(du)), new THREE.Vector3(b[0] - p[0], b[1] - p[1], b[2] - p[2]).multiplyScalar(Math.sign(dv)));
  if (n.lengthSq() < 1e-14) n.set(p[0] > 0 ? 1 : -1, 0, 0); else n.normalize();
  return [p[0] + n.x * e, p[1] + n.y * e, p[2] + n.z * e];
}

// 한 패널 (오른쪽 반 → 필요하면 왼쪽 거울상까지 한 그물로)
function panelGeo(fn, ua, ub, va, vb, nu, nv, { th = 0.022, both = false, gap = D.gap, flip = false, gapU = true, gapV = true } = {}) {
  const gu = gap * 0.16, gv = gap * 0.45; // (틈 약 3mm: u 한 칸 ≈ 6.2m, v 한 칸 ≈ 2m)
  const tipA = fn === body && ua <= 0, tipB = fn === body && ub >= 1; // 몸통 앞·뒤 끝 = 가운데 선 → 틈 없음
  const g = patch(fn, ua + (gapU && !tipA ? gu : 0), ub - (gapU && !tipB ? gu : 0), va + (gapV ? gv : 0), vb - (gapV && vb < 1 ? gv : 0), nu, nv, { th, flip, cut: fn === body ? (va < 0.1 ? (p) => archCut(p, 0.48) : archCut) : null });
  if (!both) return g;
  return mergeGroups(g, mirrorZ(g));
}
// 무리(바깥·안쪽)를 지키며 두 그물 합치기
function mergeGroups(a, b) {
  const out = new THREE.BufferGeometry(), keys = ['position', 'normal', 'uv'];
  for (const k of keys) {
    const A = a.attributes[k].array, B = b.attributes[k].array, C = new Float32Array(A.length + B.length);
    C.set(A); C.set(B, A.length);
    out.setAttribute(k, new THREE.BufferAttribute(C, a.attributes[k].itemSize));
  }
  const na = a.attributes.position.count, ia = a.index.array, ib = b.index.array;
  // 무리 0끼리, 무리 1끼리 모으기
  const g0 = [], g1 = [];
  const take = (geo, ix, off) => { for (const gr of geo.groups) for (let i = gr.start; i < gr.start + gr.count; i++) (gr.materialIndex === 0 ? g0 : g1).push(ix[i] + off); };
  take(a, ia, 0); take(b, ib, na);
  out.setIndex([...g0, ...g1]);
  out.addGroup(0, g0.length, 0);
  if (g1.length) out.addGroup(g0.length, g1.length, 1);
  return out;
}

// 바퀴 (가운데 0, 축 z): 타이어 + 휠(두 갈래 살 5개) + 디스크·캘리퍼
function wheelMesh(M, side) {
  const W = D.wheel, g = new THREE.Group();
  const tw = W.w / 2, R = W.r, r = W.rim;
  const tp = [[r - 0.01, -tw + 0.012], [r + 0.012, -tw], [R - 0.045, -tw - 0.006], [R - 0.012, -tw + 0.03], [R, -tw + 0.07], [R + 0.002, 0], [R, tw - 0.07], [R - 0.012, tw - 0.03], [R - 0.045, tw + 0.006], [r + 0.012, tw], [r - 0.01, tw - 0.012]];
  const tire = new THREE.Mesh(lathe(tp, 48), M.tire);
  tire.rotation.x = Math.PI / 2;
  g.add(tire);
  // 휠 통 (안쪽 어두운)
  const barrel = new THREE.Mesh(lathe([[r + 0.002, -tw + 0.02], [r - 0.012, -tw + 0.03], [r - 0.02, tw - 0.03], [r + 0.002, tw - 0.012]], 40), M.rimDark);
  barrel.rotation.x = Math.PI / 2;
  g.add(barrel);
  // 휠 얼굴: 두 갈래 살 5개 (살마다 볼록한 사각 판 — 가운데 쪽은 모이고 바깥은 벌어짐, 바깥 끝이 뒤로 들어가 오목) + 가운데 허브 + 바깥 테
  const face = tw - 0.026, parts = [];
  const pol = (rr, a) => [rr * Math.cos(a), rr * Math.sin(a)];
  for (let k = 0; k < 5; k++) for (const sg of [-1, 1]) {
    const a = (k / 5) * Math.PI * 2, ai = a + sg * 0.16, ao = a + sg * 0.15, wi = 0.04, wo = 0.03; // 살 폭 (m): 가운데 쪽 4cm · 바깥 3cm
    const A = pol(0.072, ai), B = pol(r - 0.012, ao), dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
    const pts = [[A[0] - nx * wi / 2, A[1] - ny * wi / 2], [B[0] - nx * wo / 2, B[1] - ny * wo / 2], [B[0] + nx * wo / 2, B[1] + ny * wo / 2], [A[0] + nx * wi / 2, A[1] + ny * wi / 2]];
    const sg2 = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.022, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.005, bevelSegments: 2 });
    const sp = sg2.attributes.position;
    for (let i = 0; i < sp.count; i++) { const rr = Math.hypot(sp.getX(i), sp.getY(i)); sp.setZ(i, sp.getZ(i) - 0.05 * ((rr - 0.07) / (r - 0.08)) ** 1.4); }
    sg2.computeVertexNormals();
    parts.push([sg2, new THREE.Matrix4().makeTranslation(0, 0, face - 0.012)]);
  }
  parts.push([lathe([[0, face + 0.026], [0.05, face + 0.026], [0.075, face + 0.016], [0.088, face - 0.004], [0.09, face - 0.03]], 40), new THREE.Matrix4().makeRotationX(Math.PI / 2)]);
  parts.push([lathe([[r + 0.004, face + 0.002], [r - 0.006, face + 0.012], [r - 0.016, face + 0.008], [r - 0.02, face - 0.05]], 56), new THREE.Matrix4().makeRotationX(Math.PI / 2)]);
  const rim = new THREE.Mesh(merge(parts), M.rim);
  g.add(rim);
  const lip = rim;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.016, 24), M.rimDark);
  cap.rotation.x = Math.PI / 2; cap.position.z = face + 0.03;
  g.add(cap);
  // 디스크·캘리퍼
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.028, 40), M.disc);
  disc.rotation.x = Math.PI / 2; disc.position.z = face - 0.07;
  g.add(disc);
  const cal = new THREE.Mesh(rbox(0.075, 0.16, 0.06, 0.015), M.caliper);
  cal.position.set(-0.13, 0.04, face - 0.055); cal.rotation.z = 0.3;
  g.add(cal);
  if (side < 0) g.scale.z = -1; // 왼쪽: 휠 얼굴이 바깥(−z)
  g.userData.spin = [tire, barrel, rim, lip, cap, disc];
  return g;
}

// 육각 그물 무늬 (그릴)
function hexTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 148;
  const g = c.getContext('2d');
  g.fillStyle = '#060607'; g.fillRect(0, 0, c.width, c.height);
  const r = 16, w = Math.sqrt(3) * r;
  g.strokeStyle = '#3a3d42'; g.lineWidth = 4;
  for (let row = -1; row < 7; row++) for (let col = -1; col < 10; col++) {
    const cx = col * w + (row % 2 ? w / 2 : 0), cy = row * r * 1.5;
    g.beginPath();
    for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3; g[k ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a)); }
    g.closePath(); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 3); t.anisotropy = 4;
  return t;
}

// ---------- 차 만들기: 부품 목록 { name, obj(그룹, 차 좌표 자리 그대로) } ----------
export function buildSedan(M = materials()) {
  const parts = {}, U = (x) => uAt(x);
  const add = (name, geo, mats, opts = {}) => {
    const m = new THREE.Mesh(geo, mats);
    m.castShadow = true; m.receiveShadow = true;
    const g = new THREE.Group(); g.name = name; g.add(m);
    Object.assign(g.userData, opts);
    parts[name] = g;
    return g;
  };
  const PI = [M.paint, M.inner];
  const nU = (a, b) => Math.max(6, Math.round((b - a) * 260)), nV = (a, b) => Math.max(4, Math.round((b - a) * 90));
  const both = (name, fn, ua, ub, va, vb, mats, o = {}) => add(name, panelGeo(fn, ua, ub, va, vb, o.nu || nU(ua, ub), o.nv || nV(va, vb), { ...o, both: true }), mats);
  const side = (name, fn, ua, ub, va, vb, mats, o = {}) => {
    const g = panelGeo(fn, ua, ub, va, vb, o.nu || nU(ua, ub), o.nv || nV(va, vb), o);
    add(name + '_r', g, mats); add(name + '_l', mirrorZ2(g), mats);
  };
  const mirrorZ2 = (g) => { const m = mirrorZ(g); m.groups = g.groups.map((x) => ({ ...x })); return m; };
  // 앞
  const thC = Math.PI / 2 * 0.62; // 가운데 범퍼(그릴) ↔ 모서리 (앞 둥근 끝 각)
  const uC = uF + (thC / (Math.PI / 2)) * (1 - uF);
  both('hoodRear', body, U(0.9), U(1.72), V.sh, 1, PI, { gapV: false }); // (로봇: 가슴판)
  both('hoodFront', body, U(1.72), 1, V.sh, 1, PI, { gapV: false }); // (로봇: 등 뒤로)
  both('bumperF', body, uC, 1, 0.2, V.sh, PI, { gapV: false });
  side('cornerF', body, U(1.9), uC, 0.2, V.sh, PI);
  side('fenderF', body, U(0.9), U(1.9), 0.3, V.sh, PI);
  side('doorF', body, U(G.B), U(0.9), 0.3, V.sh, PI);
  side('doorR', body, U(G.C), U(G.B), 0.3, V.sh, PI);
  side('quarter', body, U(-1.98), U(G.C), 0.3, V.sh, PI);
  side('cornerR', body, 0.055, U(-1.98), 0.2, V.sh, PI);
  side('bumperR', body, 0, 0.055, 0.2, V.sh, PI);
  both('trunk', body, 0, U(G.xc), V.sh, 1, PI, { gapV: false });
  side('rockerF', body, U(G.B), U(0.9), 0.2, 0.3, [M.gloss, M.inner]);
  side('rockerR', body, U(G.C), U(G.B), 0.2, 0.3, [M.gloss, M.inner]);
  both('floorF', body, U(0.9), U(D.xF - 0.08), 0, 0.2, [M.matte, M.inner], { th: 0.01, gapV: false, nu: 40, nv: 10 });
  both('floorM', body, U(G.C), U(0.9), 0, 0.2, [M.matte, M.inner], { th: 0.01, gapV: false, nu: 50, nv: 10 });
  both('floorR', body, U(D.xR + 0.06), U(G.C), 0, 0.2, [M.matte, M.inner], { th: 0.01, gapV: false, nu: 40, nv: 10 });
  // 유리 지붕
  const gu = guAt;
  both('windshield', green, gu(G.rf), 1, GV.rail - 0.01, 1, [M.glass, M.inner], { th: 0.006, gapV: false, nu: 70, nv: 24 });
  side('apillar', green, gu(G.rf), 1, GV.side, GV.rail - 0.01, [M.gloss, M.inner], { th: 0.01, nu: 60, nv: 4, gapU: false });
  both('roof', green, gu(G.rr), gu(G.rf), GV.side, 1, [M.gloss, M.inner], { th: 0.012, gapV: false, nu: 40, nv: 30 });
  both('rearglass', green, 0, gu(G.rr), GV.rail - 0.01, 1, [M.glass, M.inner], { th: 0.006, gapV: false, nu: 40, nv: 24 });
  side('cpillar', green, 0, gu(G.C), 0, GV.rail - 0.01, PI, { th: 0.016, nu: 30, nv: 20 });
  side('winF', green, gu(G.B + 0.05), 1, 0.035, GV.side - 0.03, [M.glass, M.inner], { th: 0.006, nu: 60, nv: 16 });
  side('winR', green, gu(G.C), gu(G.B - 0.05), 0.035, GV.side - 0.03, [M.glass, M.inner], { th: 0.006, nu: 40, nv: 16 });
  side('bpillar', green, gu(G.B - 0.05), gu(G.B + 0.05), 0, GV.side, [M.gloss, M.inner], { th: 0.012, nu: 6, nv: 16 });
  // 창 둘레 크롬 (아래 턱·위 테)
  const trimLine = (u0, u1, v, n = 40) => { const pts = []; for (let i = 0; i <= n; i++) { const p = green(lerp(u0, u1, i / n), v); pts.push([p[0], p[1], p[2] + 0.004]); } return pts; };
  for (const [nm, u0, u1] of [['trimF', gu(G.B + 0.05), 0.985], ['trimR', gu(G.C), gu(G.B - 0.05)]]) {
    const geo = merge([[tube(trimLine(u0, u1, 0.018), 0.008, 6, 60)], [tube(trimLine(u0, u1, GV.side - 0.012), 0.006, 6, 60)]]);
    add(nm + '_r', geo, M.chrome); add(nm + '_l', mirrorZ(geo), M.chrome);
  }
  // 앞등: 모서리 위쪽 띠 (어두운 렌즈 + 하얀 주간등 선)
  {
    const u0 = U(1.98), u1 = uC + 0.012, va = V.side - 0.075, vb = V.sh - 0.012;
    const lens = panelGeo((u, v) => bodyOff(u, v, 0.006), u0, u1, va, vb, 50, 10, { th: 0.004 });
    const drlPts = []; for (let i = 0; i <= 40; i++) { const p = body(lerp(u0 + 0.004, u1 - 0.004, i / 40), vb - 0.012); drlPts.push([p[0] + 0.004, p[1], p[2] + 0.006]); }
    const proj = []; for (const t of [0.3, 0.55]) { const p = body(lerp(u0, u1, t), lerp(va, vb, 0.4)); proj.push(p); }
    const hl = new THREE.Group();
    hl.add(new THREE.Mesh(lens, [M.lens, M.inner]));
    hl.add(new THREE.Mesh(tube(drlPts, 0.0075, 6, 60), M.drl));
    for (const p of proj) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.038, 18, 12), M.chrome); c.position.set(p[0] - 0.01, p[1], p[2] - 0.005); c.scale.set(0.6, 1, 1); hl.add(c); }
    const hr = new THREE.Group(); hr.name = 'lightF_r'; hr.add(hl); parts.lightF_r = hr;
    const hlL = hl.clone(); hlL.scale.z = -1; const hlg = new THREE.Group(); hlg.name = 'lightF_l'; hlg.add(hlL); parts.lightF_l = hlg;
  }
  // 그릴 (가운데 범퍼 아래쪽): 검은 유광 판 + 육각 그물 무늬, 위에 가는 크롬 선
  {
    const gl = new THREE.Group(); gl.name = 'grille';
    const hex = hexTexture();
    const gm = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: hex, roughness: 0.3, metalness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    const g1 = panelGeo((u, v) => bodyOff(u, v, 0.003), uC - 0.03, 1, 0.215, 0.46, 40, 14, { th: 0.004, both: true, gapU: false, gapV: false });
    gl.add(new THREE.Mesh(g1, [gm, M.inner]));
    const line = []; for (let i = 0; i <= 30; i++) line.push(bodyOff(lerp(uC - 0.028, 1, i / 30), 0.466, 0.006));
    const full = [...line, ...line.slice(0, -1).reverse().map((p) => [p[0], p[1], -p[2]])];
    gl.add(new THREE.Mesh(tube(full, 0.0045, 5, 90), M.chrome));
    parts.grille = gl;
  }
  // 뒷등: 트렁크 뒤 끝 가로 빛 띠 (모서리까지)
  {
    const tl = new THREE.Group(); tl.name = 'lightR';
    const off = bodyOff;
    const va = V.side - 0.05, vb = V.sh - 0.012;
    const lg = panelGeo((u, v) => off(u, v, 0.004), 0.0, U(-1.98), va, vb, 50, 8, { th: 0.004, both: true, gapU: false });
    tl.add(new THREE.Mesh(lg, [M.tail, M.inner]));
    const pts = []; for (let i = 0; i <= 40; i++) { const p = off(lerp(U(-1.99), 0.0, i / 40), lerp(va, vb, 0.55), 0.008); pts.push(p); } for (let i = 39; i >= 0; i--) { const p = off(lerp(U(-1.99), 0.0, i / 40), lerp(va, vb, 0.55), 0.008); pts.push([p[0], p[1], -p[2]]); }
    tl.add(new THREE.Mesh(tube(pts.filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1], p[2] - a[i - 1][2]) > 1e-4), 0.007, 5, 120), M.tailOn));
    parts.lightR = tl;
    for (const zs of [1, -1]) {
      const df = new THREE.Group(); df.name = zs > 0 ? 'diffuser_r' : 'diffuser_l';
      const dg = panelGeo((u, v) => bodyOff(u, v, 0.003), 0, U(-2.05), 0.205, 0.3, 30, 6, { th: 0.004, gapU: false, gapV: false });
      df.add(new THREE.Mesh(zs > 0 ? dg : mirrorZ(dg), [M.gloss, M.inner]));
      const p = bodyOff(U(-2.2), 0.34, 0.004); const r = new THREE.Mesh(rbox(0.012, 0.03, 0.16, 0.006), M.tail); r.position.set(p[0] - 0.004, p[1], zs * Math.min(0.7, Math.abs(p[2]))); df.add(r);
      parts[df.name] = df;
    }
  }
  // 바퀴 4개
  for (const [nm, x, s] of [['wheelFR', D.wheel.fx, 1], ['wheelFL', D.wheel.fx, -1], ['wheelRR', D.wheel.rx, 1], ['wheelRL', D.wheel.rx, -1]]) {
    const w = wheelMesh(M, s); const g = new THREE.Group(); g.name = nm; g.add(w);
    g.position.set(x, D.wheel.y, s * D.wheel.z);
    g.userData.wheel = w;
    parts[nm] = g;
  }
  // 바퀴집 안쪽 (검정 반원통, 위쪽 넉넉히) + 바퀴집 테 (몸통색 둥근 턱 — 바퀴집 가장자리를 깔끔하게)
  for (const [nm, x, s] of [['linerFR', D.wheel.fx, 1], ['linerFL', D.wheel.fx, -1], ['linerRR', D.wheel.rx, 1], ['linerRL', D.wheel.rx, -1]]) {
    const geo = new THREE.CylinderGeometry(D.arch - 0.01, D.arch - 0.01, 0.34, 40, 1, true, -Math.PI * 0.62, Math.PI * 1.24);
    geo.rotateX(Math.PI / 2); geo.rotateZ(Math.PI / 2);
    const g = new THREE.Group(); g.name = nm;
    g.add(new THREE.Mesh(geo, M.matte));
    g.position.set(x, D.wheel.y, s * (D.W - 0.2));
    // 테: 바퀴집 원을 따라 몸통 겉면(구멍 내기 전) 자리에 — 납작한 몸통색 턱
    const pts = [];
    for (let i = 0; i <= 56; i++) {
      const a = Math.PI * (-0.1 + 1.2 * (i / 56)), px = x + D.arch * Math.cos(a), py = D.wheel.y + D.arch * Math.sin(a);
      const u = uAt(px);
      let lo = V.bot, hi = V.sh;
      for (let k = 0; k < 32; k++) { const m = (lo + hi) / 2; if (body(u, m)[1] < py) lo = m; else hi = m; }
      const q = body(u, (lo + hi) / 2);
      if (q[1] < py - 0.02 || Math.abs(q[2]) < 0.62) continue;
      pts.push([px, py, q[2] + 0.003]);
    }
    if (pts.length > 3) {
      const zc = pts.reduce((a, p) => a + p[2], 0) / pts.length;
      const lg = tube(pts.map((p) => [p[0] - x, p[1] - D.wheel.y, p[2] - zc]), 0.02, 10, 100);
      lg.scale(1, 1, 0.42);
      const lip = new THREE.Mesh(lg, M.paint); lip.castShadow = true;
      const lgp = new THREE.Group(); lgp.position.set(0, 0, s * zc - g.position.z); lgp.scale.z = s; lgp.add(lip);
      g.add(lgp);
    }
    parts[nm] = g;
  }
  // 거울 (앞문), 손잡이
  for (const s of [1, -1]) {
    const p = green(guAt(0.72), 0.02);
    // 거울 묶음의 원점 = 접히는 경첩 (줄기 뿌리) — 변신할 때 요즘 차처럼 뒤로 접힘 (classic.js)
    const mg = new THREE.Group(); mg.name = s > 0 ? 'mirror_r' : 'mirror_l';
    mg.position.set(p[0], p[1] + 0.03, s * (p[2] + 0.02));
    const housing = new THREE.Mesh(rbox(0.2, 0.12, 0.13, 0.04, 3), M.gloss);
    housing.position.set(-0.02, 0.04, s * 0.12);
    const glassM = new THREE.Mesh(rbox(0.012, 0.09, 0.105, 0.01), M.chrome);
    glassM.position.set(-0.12, 0.04, s * 0.12);
    const stalk = new THREE.Mesh(rbox(0.1, 0.03, 0.08, 0.012), M.gloss);
    stalk.position.set(0, 0, s * 0.04);
    mg.add(housing, glassM, stalk);
    mg.userData.fold = s;
    parts[mg.name] = mg;
    for (const [dn, x] of [['handleF', 0.05], ['handleR', -0.85]]) {
      const q = body(uAt(x), 0.56);
      const h = new THREE.Mesh(rbox(0.16, 0.022, 0.02, 0.008), M.chrome);
      h.position.set(q[0], q[1], s * (q[2] + 0.004));
      const hg = new THREE.Group(); hg.name = `${dn}_${s > 0 ? 'r' : 'l'}`; hg.add(h);
      parts[hg.name] = hg;
    }
  }
  const root = new THREE.Group(); root.name = 'sedan';
  for (const k of Object.keys(parts)) root.add(parts[k]);
  return { root, parts, M };
}
