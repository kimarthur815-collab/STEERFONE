// 트리포(Tripo AI)로 만든 GLB를 미리보기·게임에 쓰게 가볍게 (v0.077)
// 준비(한 번): npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp
// 실행: node tools/tripo-prep.mjs car  원본.glb assets/classic/car.glb
//       node tools/tripo-prep.mjs robot 원본.glb assets/classic/robot.glb
// 하는 일: 점 합치기 → 모양 오차 한도 안에서 삼각형 줄이기(약 500만 → 30만) → 접선 버림 → 텍스처 webp·1024 이하
//          → 좌표 압축 + meshopt 압축 (GLTFLoader + MeshoptDecoder로 읽음)
// 차만: 트렁크(part_21) 텍스처의 실제 회사 로고 비슷한 둥근 엠블럼과 모델명 글자를 주변 흰 페인트로 메움
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplifyPrimitive, textureCompress, prune, dedup, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [,, KIND, IN, OUT] = process.argv;
const ERROR = { car: 0.0008, robot: 0.001 }[KIND]; // 모양 오차 한도 (부품 크기 대비)
// 차: 유리는 덜 줄임 (크게 줄이면 텍스처 경계 밖 흰색이 유리 아래에 톱니처럼 비침), 큰 흰 판도 덜 (클리어코트 반사에 각이 보임)
const FINE = { car: { glass: [14, 17, 32, 41, 42, 47, 48, 56, 67], panel: [1, 7, 9, 10, 12, 13, 15, 21, 23, 24, 25, 26, 27, 30, 33, 46, 50, 55, 57] } }[KIND];
const errorOf = (name) => { const n = +name.replace(/\D+/g, ''); return FINE?.glass.includes(n) ? 0.00015 : FINE?.panel.includes(n) ? 0.00035 : ERROR; };
if (!ERROR || !IN || !OUT) { console.log('node tools/tripo-prep.mjs car|robot in.glb out.glb'); process.exit(1); }
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(IN);
const tris = () => { let t = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(); t += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; } return t; };
console.log('삼각형', tris());

// ---------- 차 트렁크 엠블럼·글자 지우기 ----------
// 파란 화소 무리(엠블럼 사분면) → 둘레 검은 테까지 원으로, 글자는 손으로 잰 선 (1024 텍스처 좌표)
const BADGE_TEXT = { tripo_part_21: [[[865, 80], [900, 122]], [[597, 870], [598, 937]]] };
async function scrubBadges(node) {
  const tex = node.getMesh().listPrimitives()[0].getMaterial().getBaseColorTexture();
  const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, mask = new Uint8Array(W * H);
  const isBlue = (i) => data[i * 3 + 2] - data[i * 3] > 35 && data[i * 3 + 2] > 70;
  // 파란 화소를 40px 안끼리 묶기
  const seen = new Uint8Array(W * H), groups = [];
  for (let i = 0; i < W * H; i++) {
    if (seen[i] || !isBlue(i)) continue;
    const g = [], st = [i]; seen[i] = 1;
    while (st.length) {
      const k = st.pop(), x = k % W, y = (k / W) | 0; g.push([x, y]);
      for (let dy = -40; dy <= 40; dy += 4) for (let dx = -40; dx <= 40; dx += 4) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx; if (!seen[n] && isBlue(n)) { seen[n] = 1; st.push(n); }
      }
    }
    if (g.length > 15) groups.push(g);
  }
  for (const g of groups) {
    const cx = g.reduce((s, p) => s + p[0], 0) / g.length, cy = g.reduce((s, p) => s + p[1], 0) / g.length;
    const r = Math.max(...g.map(([x, y]) => Math.hypot(x - cx, y - cy))), R = 1.45 * r + 5;
    for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++)
      if (x >= 0 && y >= 0 && x < W && y < H && Math.hypot(x - cx, y - cy) <= R) mask[y * W + x] = 1;
    console.log(' 엠블럼', cx.toFixed(0), cy.toFixed(0), 'r', R.toFixed(0));
  }
  for (const [[x0, y0], [x1, y1]] of BADGE_TEXT[node.getName()] || []) {
    const s = W / 1024, L = Math.hypot(x1 - x0, y1 - y0);
    for (let k = 0; k <= L; k++) {
      const px = (x0 + ((x1 - x0) * k) / L) * s, py = (y0 + ((y1 - y0) * k) / L) * s;
      for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) if (dx * dx + dy * dy <= 81) { const x = Math.round(px + dx), y = Math.round(py + dy); if (x >= 0 && y >= 0 && x < W && y < H) mask[y * W + x] = 1; }
    }
  }
  // 메우기: 가장자리부터 안쪽으로, 칠해진 이웃(배경 검정 빼고)의 평균
  const bg = (i) => data[i * 3] + data[i * 3 + 1] + data[i * 3 + 2] < 24;
  const ok = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) ok[i] = !mask[i] && !bg(i) ? 1 : 0;
  for (let it = 0; it < 400; it++) {
    const fill = [];
    for (let i = 0; i < W * H; i++) {
      if (!mask[i] || ok[i]) continue;
      const x = i % W, y = (i / W) | 0; let r = 0, g2 = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const k = ny * W + nx; if (ok[k]) { r += data[k * 3]; g2 += data[k * 3 + 1]; b += data[k * 3 + 2]; n++; } }
      if (n >= 2) fill.push([i, r / n, g2 / n, b / n]);
    }
    if (!fill.length) break;
    for (const [i, r, g2, b] of fill) { data[i * 3] = r; data[i * 3 + 1] = g2; data[i * 3 + 2] = b; ok[i] = 1; }
  }
  tex.setImage(new Uint8Array(await sharp(data, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer())).setMimeType('image/png');
}
if (KIND === 'car') for (const n of doc.getRoot().listNodes()) if (n.getName() === 'tripo_part_21') await scrubBadges(n);

// 매끈한 법선: 줄인 뒤 남은 점의 원래 법선은 울퉁불퉁해서 반사가 각져 보임 → 줄인 모양에서 다시 계산
// (텍스처 이음매로 갈라진 같은 자리 점끼리 평균, 원래 법선과 60° 넘게 다른 면은 빼서 모서리는 살림)
function smoothNormals(prim) {
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), I = prim.getIndices();
  if (!P || !N || !I) return;
  const n = P.getCount(), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), acc = new Float32Array(n * 3);
  const a = [], b = [];
  for (let i = 0; i < n; i++) { P.getElement(i, a); N.getElement(i, b); pos.set(a, i * 3); nor.set(b, i * 3); }
  const key = (i) => `${Math.round(pos[i * 3] * 1e5)},${Math.round(pos[i * 3 + 1] * 1e5)},${Math.round(pos[i * 3 + 2] * 1e5)}`;
  const groups = new Map(), gid = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = key(i); let g = groups.get(k); if (!g) { g = []; groups.set(k, g); } gid[i] = groups.size; g.push(i); }
  const lists = [...groups.values()], idx = I.getArray();
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]];
    const ax = pos[v[1] * 3] - pos[v[0] * 3], ay = pos[v[1] * 3 + 1] - pos[v[0] * 3 + 1], az = pos[v[1] * 3 + 2] - pos[v[0] * 3 + 2];
    const bx = pos[v[2] * 3] - pos[v[0] * 3], by = pos[v[2] * 3 + 1] - pos[v[0] * 3 + 1], bz = pos[v[2] * 3 + 2] - pos[v[0] * 3 + 2];
    const fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx, fl = Math.hypot(fx, fy, fz);
    if (fl < 1e-20) continue;
    for (const c of v) for (const w of lists[gid[c] - 1]) {
      if ((fx * nor[w * 3] + fy * nor[w * 3 + 1] + fz * nor[w * 3 + 2]) / fl < 0.5) continue;
      acc[w * 3] += fx; acc[w * 3 + 1] += fy; acc[w * 3 + 2] += fz;
    }
  }
  for (let i = 0; i < n; i++) {
    const x = acc[i * 3], y = acc[i * 3 + 1], z = acc[i * 3 + 2], l = Math.hypot(x, y, z);
    if (l > 1e-20) N.setElement(i, [x / l, y / l, z / l]);
  }
}
await doc.transform(
  weld(),
  (d) => { for (const node of d.getRoot().listNodes()) { const m = node.getMesh(); if (!m) continue; for (const p of m.listPrimitives()) { simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: 0, error: errorOf(node.getName()), lockBorder: false }); smoothNormals(p); } } },
  (d) => { for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('TANGENT'); if (a) { p.setAttribute('TANGENT', null); a.dispose(); } } },
  dedup(), prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 86 }),
  quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'FB_ngon_encoding') e.dispose();
console.log('→ 삼각형', tris());
await io.write(OUT, doc);
