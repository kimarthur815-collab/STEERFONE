// RC카 게임용 모델 (v0.131): 사용자가 트리포로 만든 빨간 버기 (470만 삼각형, 부품 34개) → 가까운·먼 GLB
// 준비: npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp
// 실행: node --max-old-space-size=6000 tools/tripo-rc.mjs red_racing_car_3d_model.glb assets/rc/rc.glb assets/rc/rc-far.glb
// 하는 일: 부품을 게임 부품(아래 GROUP)으로 묶음 · 바퀴에 붙어 나온 축은 차체로 떼어 냄 → 원래 그물에서 고른 법선 → 줄이기 →
//          텍스처를 아틀라스 한 장에 (알파 = 빨간 칠인 정도: 게임에서 자리 색으로 물들임, 색은 회색으로) → 앞 −z · 오른쪽 +x로 돌림 → 압축
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, prune, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
const [,, IN, NEAR, FAR] = process.argv;
// 게임 부품 → 트리포 부품 번호 (나머지는 body)
const GROUP = { wheel_rl: [0], wheel_fl: [1], wheel_fr: [2], wheel_rr: [3], hood: [7], door_l: [4], door_r: [18], trunk: [13, 11], wing: [8, 29, 20, 21], bumperF: [9], bumperR: [10], mirror_l: [16] };
const CUT = 0.226, ATLAS = 2048, PAD = 3, TRIS = { near: 42000, far: 5200 }; // CUT: |x|가 이보다 안쪽인 바퀴 삼각형 = 축 (차체로)
const IMP = { 5: 0.35, 12: 0.5, 14: 0.5, 25: 0.5, 28: 0.5, 27: 0.5, 23: 0.6, 24: 0.6, 1: 0.8, 0: 0.8, 2: 0.8, 3: 0.8 }; // 텍스처 칸 배율 (밑판·축은 작게)
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(IN), list = [];
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { p.setAttribute('TANGENT', null); p.setAttribute('NORMAL', null); }
await doc.transform(weld());
for (const nd of doc.getRoot().listNodes()) {
  const mesh = nd.getMesh(); if (!mesh) continue;
  const n = +nd.getName().replace(/\D+/g, ''), p = mesh.listPrimitives()[0];
  const P = Float32Array.from(p.getAttribute('POSITION').getArray()), U = Float32Array.from(p.getAttribute('TEXCOORD_0').getArray()), I = Uint32Array.from(p.getIndices().getArray()), N = P.length / 3;
  for (let i = 0; i < N; i++) { P[i * 3] *= -1; P[i * 3 + 2] *= -1; } // 반 바퀴 돌림
  // 법선: 같은 자리 점끼리 면 넓이로 더함
  const at = new Map(), id = new Uint32Array(N);
  for (let i = 0; i < N; i++) { const k = `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`; let j = at.get(k); if (j === undefined) at.set(k, (j = at.size)); id[i] = j; }
  const S = new Float64Array(at.size * 3); let area = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
    const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; area += Math.hypot(...x) / 2;
    for (const q of [I[t], I[t + 1], I[t + 2]]) for (let k = 0; k < 3; k++) S[id[q] * 3 + k] += x[k];
  }
  const Nn = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const o = id[i] * 3, l = Math.hypot(S[o], S[o + 1], S[o + 2]) || 1; for (let k = 0; k < 3; k++) Nn[i * 3 + k] = S[o + k] / l; }
  const part = Object.keys(GROUP).find((g) => GROUP[g].includes(n)) || 'body';
  const add = (name, idx) => { if (idx.length) list.push({ n, part: name, P, U, N: Nn, I: Uint32Array.from(idx) }); };
  if (part.startsWith('wheel')) {
    const w = [], ax = [];
    for (let t = 0; t < I.length; t += 3) (Math.abs(P[I[t] * 3] + P[I[t + 1] * 3] + P[I[t + 2] * 3]) / 3 > CUT ? w : ax).push(I[t], I[t + 1], I[t + 2]);
    add(part, w); add('body', ax);
  } else add(part, I);
  list[list.length - 1].tex = null; for (const e of list) if (e.n === n) { e.area = area; e.tex = p.getMaterial().getBaseColorTexture(); }
}
// ---------- 아틀라스 (2의 거듭제곱 칸을 큰 것부터) ----------
const tx = [...new Map(list.map((e) => [e.n, e])).values()].map((e) => ({ n: e.n, w: e.tex.getSize()[0], img: e.tex.getImage(), a: Math.sqrt(e.area) * (IMP[e.n] ?? 1) }));
const size = (c, K) => Math.min(1024, c.w, Math.max(16, 2 ** Math.round(Math.log2(c.a * K))));
let K = 1e5; while (tx.reduce((s, c) => s + size(c, K) ** 2, 0) > ATLAS * ATLAS) K *= 0.97;
tx.forEach((c) => { c.s = size(c, K); }); tx.sort((a, b) => b.s - a.s);
const free = [{ x: 0, y: 0, s: ATLAS }], px = Buffer.alloc(ATLAS * ATLAS * 4);
for (const c of tx) {
  free.sort((a, b) => a.s - b.s); let q = free.splice(free.findIndex((f) => f.s >= c.s), 1)[0];
  while (q.s > c.s) { const h = q.s / 2; free.push({ x: q.x + h, y: q.y, s: h }, { x: q.x, y: q.y + h, s: h }, { x: q.x + h, y: q.y + h, s: h }); q = { x: q.x, y: q.y, s: h }; }
  c.x = q.x; c.y = q.y;
  const d = await sharp(Buffer.from(c.img)).removeAlpha().resize(c.s - 2 * PAD, c.s - 2 * PAD).extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' }).raw().toBuffer();
  for (let y = 0; y < c.s; y++) for (let x = 0; x < c.s; x++) {
    const i = (y * c.s + x) * 3, o = ((c.y + y) * ATLAS + c.x + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2], mn = Math.min(g, b);
    const sat = r > 24 ? (r - Math.max(g, b)) / r : 0, m = Math.min(1, Math.max(0, (sat - 0.12) / 0.45)) * Math.min(1, r / 70); // 빨간 정도
    const gray = Math.min(255, r * 1.05); // 칠한 곳: 밝기만
    px[o] = r + (gray - r) * m; px[o + 1] = g + (gray - g) * m; px[o + 2] = b + (gray - b) * m; px[o + 3] = 40 + 215 * m; // (알파 0이면 압축이 색을 버려서 40부터)
    void mn;
  }
}
const webp = new Uint8Array(await sharp(px, { raw: { width: ATLAS, height: ATLAS, channels: 4 } }).webp({ quality: 88, alphaQuality: 90, exact: true }).toBuffer());
console.log('아틀라스', tx.map((c) => `${c.n}:${c.s}`).join(' '), (webp.length / 1024 | 0) + 'KB');
const cell = new Map(tx.map((c) => [c.n, c]));
// ---------- 줄이기 + 저장 ----------
async function save(out, target, tex) {
  const errOf = (e, g) => g * (e.part.startsWith('wheel') ? 1.6 : e.part === 'body' ? 1.3 : 0.7) * 1e-4; // (모양 오차, m)
  const run = (g) => list.map((e) => MeshoptSimplifier.simplify(e.I, e.P, 3, 12, errOf(e, g), ['ErrorAbsolute', 'Prune'])[0]);
  let lo = Math.log(0.5), hi = Math.log(600);
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (run(Math.exp(m)).reduce((s, q) => s + q.length / 3, 0) > target) lo = m; else hi = m; }
  const idx = run(Math.exp(hi)), o = new Document(), buf = o.createBuffer(), sc = o.createScene(), mat = o.createMaterial('rc').setDoubleSided(true);
  if (tex) mat.setBaseColorTexture(o.createTexture('atlas').setMimeType('image/webp').setImage(webp));
  let nt = 0;
  for (const part of ['body', ...Object.keys(GROUP)]) {
    const P = [], N = [], U = [], I = [];
    list.forEach((e, k) => {
      if (e.part !== part) return;
      const c = cell.get(e.n), s = (c.s - 2 * PAD) / ATLAS, map = new Map();
      for (const v of idx[k]) {
        if (!map.has(v)) { map.set(v, P.length / 3); P.push(...e.P.subarray(v * 3, v * 3 + 3)); N.push(...e.N.subarray(v * 3, v * 3 + 3)); U.push((c.x + PAD) / ATLAS + Math.min(1, Math.max(0, e.U[v * 2])) * s, (c.y + PAD) / ATLAS + Math.min(1, Math.max(0, e.U[v * 2 + 1])) * s); }
        I.push(map.get(v));
      }
    });
    nt += I.length / 3;
    const A = (type, a) => o.createAccessor().setType(type).setArray(a).setBuffer(buf);
    const pr = o.createPrimitive().setMaterial(mat).setIndices(A('SCALAR', Uint32Array.from(I))).setAttribute('POSITION', A('VEC3', Float32Array.from(P))).setAttribute('NORMAL', A('VEC3', Float32Array.from(N))).setAttribute('TEXCOORD_0', A('VEC2', Float32Array.from(U)));
    sc.addChild(o.createNode(part).setMesh(o.createMesh(part).addPrimitive(pr)));
  }
  await o.transform(prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene' }));
  await io.write(out, o);
  console.log(out, '삼각형', nt, '오차 배율', Math.exp(hi).toFixed(1));
}
await save(NEAR, TRIS.near, true); await save(FAR, TRIS.far, false);
