// 클래식 게임용 모델 (v0.080): 미리보기 GLB(assets/classic/car.glb · robot.glb) → 게임에서 쓸 가까운·먼 모양
// 준비: tools/tripo-prep.mjs 와 같음 (npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp)
// 실행: node tools/tripo-game.mjs car   assets/classic/car.glb   assets/classic/game-car.glb   assets/classic/game-car-far.glb
//       node tools/tripo-game.mjs robot assets/classic/robot.glb assets/classic/game-robot.glb assets/classic/game-robot-far.glb
// 하는 일: 부품 텍스처를 한 장(아틀라스)에 모음 → 부품마다 같은 재질 (게임에선 부품을 뼈로 묶어 한 번에 그림, js/classic/game.js)
//          → 삼각형을 정한 수만큼 줄임 (부품마다 모양 오차 한도를 같은 배율로 키워 맞춤: 유리·큰 판은 덜) → 법선 다시 → 압축
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, dequantize, simplifyPrimitive, prune, dedup, quantize, meshopt, cloneDocument } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { smoothNormals, carFair, FAIR_PARTS } from './tripo-normals.mjs';

const [,, KIND, IN, OUT_NEAR, OUT_FAR] = process.argv;
// 삼각형 수 (가까운 · 먼), 아틀라스 크기, 덜 중요한 부품 텍스처 몫 (차 밑판 · 타이어). 먼 모양엔 텍스처를 안 넣음 (게임이 가까운 모양 아틀라스를 같이 씀)
const SET = {
  // (v0.084) 새 바퀴·그릴·등 (tools/classic-crisp.mjs, 70~83): 가까운 모양에선 안 줄임 (이미 가벼움), 텍스처 몫 — 타이어 70·벌집 79 반, 등 그림 80·82 그대로
  //   imp: 칸 한 변 배율 (v0.084부터 칸 크기는 겉넓이에 맞춤): 밑판 0 작게, 유리 작게(거의 한 색), 타이어 70(네 개가 한 장) 작게, 벌집 79·뒷등 그림 82·83은 크게 (자잘한 그림)
  car: { near: 80000, far: 12000, atlas: 2048, imp: { 0: 0.25, 14: 0.6, 17: 0.6, 32: 0.6, 41: 0.6, 42: 0.6, 47: 0.6, 48: 0.6, 56: 0.6, 67: 0.6, 70: 0.12, 79: 1.5, 82: 4, 83: 4 }, keep: 70 },
  robot: { near: 90000, far: 14000, atlas: 2048, imp: {} },
}[KIND];
if (!SET || !IN || !OUT_NEAR || !OUT_FAR) { console.log('node tools/tripo-game.mjs car|robot in.glb near.glb far.glb'); process.exit(1); }
const PAD = 4; // 아틀라스 칸 둘레 (가장자리 색을 늘려 채움: 멀리서 옆 칸 색이 번지지 않게)
// 부품마다 기본 오차 (tools/tripo-prep.mjs 와 같은 비율): 차 유리·큰 흰 판은 덜 줄임
const FINE = { car: { glass: [14, 17, 32, 41, 42, 47, 48, 56, 67], panel: [1, 7, 9, 10, 12, 13, 15, 21, 23, 24, 25, 26, 27, 30, 33, 46, 50, 55, 57] } }[KIND];
const num = (name) => +name.replace(/\D+/g, '');
// (v0.091) 뒤 — 늘 보이는 쪽: 뒤 범퍼·트렁크·뒷유리는 덜 줄임 (큰 삼각형에 걸친 반사가 별 모양으로 꺾이고, 뒷유리 아래로 속이 비쳐 보였음). 전체 삼각형 수는 그대로
const REAR = KIND === 'car' ? { 7: 0.1, 21: 0.12, 14: 0.04 } : {};
const baseErr = (n) => (REAR[n] ?? (FINE?.glass.includes(n) ? 0.15 : FINE?.panel.includes(n) || n >= (SET.keep ?? Infinity) ? 0.35 : KIND === 'car' ? 0.8 : 1)) * 1e-3;
// (v0.084) 유리는 오차를 이만큼(부품 크기 대비)까지만 — 많이 줄이면 섬 가장자리를 집어 흰 조각이 보였음
const GLASS_MAX = 0.8e-3;

await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(IN);
await doc.transform(dequantize());
// (v0.091) 칠한 큰 판은 줄인 뒤 고른 법선을 새로 넣음 (tools/tripo-normals.mjs) → 여기선 법선을 떼고 이어 붙임 (모서리에서 나눈 점이 줄이기를 막지 않게)
if (KIND === 'car') for (const n of doc.getRoot().listNodes()) if (n.getMesh() && FAIR_PARTS.includes(+n.getName().replace(/\D+/g, ''))) for (const p of n.getMesh().listPrimitives()) p.setAttribute('NORMAL', null);
await doc.transform(weld());
const prims = (d) => d.getRoot().listNodes().filter((n) => n.getMesh()).flatMap((n) => n.getMesh().listPrimitives().map((p) => ({ node: n, prim: p, n: num(n.getName()) })));
const trisOf = (d) => prims(d).reduce((s, { prim }) => s + prim.getIndices().getCount() / 3, 0);
console.log(KIND, '삼각형', trisOf(doc));

const FAIR = KIND === 'car' ? carFair(prims(doc), 4.5, process.env.FAIR ? JSON.parse(process.env.FAIR) : {}, (n) => n >= SET.keep && n < 80) : null; // (4.5m = CLASSIC.carLength)

// ---------- 아틀라스: 2의 거듭제곱 정사각형 칸을 큰 것부터 4분할 나무에 넣음 ----------
// (v0.084) 칸 크기 = 그 텍스처를 쓰는 겉넓이의 제곱근 × K × imp (화소 밀도가 고르게 — 예전엔 원래 텍스처 크기 순이라 큰 판 두 장이 반을 차지하고 나머지는 256),
//   원래 텍스처보다 크게는 안 함. K는 다 들어가게 반씩 찾고, 남은 자리는 바라는 크기에 가장 못 미친 칸부터 키움
const items = new Map(); // 텍스처 → { w, n, area, imp }
for (const { node, prim, n } of prims(doc)) {
  const tex = prim.getMaterial().getBaseColorTexture();
  if (!items.has(tex)) items.set(tex, { tex, w: tex.getSize()[0], n, area: 0, imp: SET.imp[n] ?? 1 });
  const it = items.get(tex), M = node.getWorldMatrix(), sc = Math.hypot(M[0], M[1], M[2]);
  const P = prim.getAttribute('POSITION').getArray(), I = prim.getIndices().getArray();
  let A = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    A += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  }
  it.area += A * sc * sc;
  if (SET.imp[n] !== undefined) it.imp = SET.imp[n]; // (여러 부품이 같이 쓰는 텍스처는 표에 있는 부품 값)
}
const pow2 = (x) => 2 ** Math.floor(Math.log2(Math.max(1, x)));
const want = (it, K) => Math.sqrt(it.area) * K * it.imp, cap = (it) => Math.min(1024, it.w);
const sizeAt = (K) => [...items.values()].map((it) => ({ ...it, s: Math.min(cap(it), Math.max(32, pow2(want(it, K)))) }));
let kLo = 1, kHi = 1e6;
for (let i = 0; i < 60; i++) { const mid = Math.sqrt(kLo * kHi); if (sizeAt(mid).reduce((a, c) => a + c.s * c.s, 0) <= SET.atlas * SET.atlas) kLo = mid; else kHi = mid; }
const f = kLo;
let cells = sizeAt(f);
// 남은 자리: 바라는 크기에 가장 못 미친 칸부터 한 단계씩 (2의 거듭제곱 칸은 넓이만 맞으면 늘 들어감)
let area = cells.reduce((a, c) => a + c.s * c.s, 0);
for (let grown = true; grown;) {
  grown = false;
  for (const c of [...cells].sort((a, b) => want(b, f) / b.s - want(a, f) / a.s)) {
    if (c.s < cap(c) && area + 3 * c.s * c.s <= SET.atlas * SET.atlas) { area += 3 * c.s * c.s; c.s *= 2; grown = true; break; }
  }
}
cells.sort((a, b) => b.s - a.s);
const free = [{ x: 0, y: 0, s: SET.atlas }];
for (const c of cells) {
  free.sort((a, b) => a.s - b.s);
  let k = free.findIndex((q) => q.s >= c.s);
  let q = free.splice(k, 1)[0];
  while (q.s > c.s) { const h = q.s / 2; free.push({ x: q.x + h, y: q.y, s: h }, { x: q.x, y: q.y + h, s: h }, { x: q.x + h, y: q.y + h, s: h }); q = { x: q.x, y: q.y, s: h }; }
  c.x = q.x; c.y = q.y;
}
const comp = [];
for (const c of cells) {
  const img = await sharp(Buffer.from(c.tex.getImage())).removeAlpha().resize(c.s - 2 * PAD, c.s - 2 * PAD).extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' }).png().toBuffer();
  comp.push({ input: img, left: c.x, top: c.y });
}
const atlasPng = await sharp({ create: { width: SET.atlas, height: SET.atlas, channels: 3, background: '#000' } }).composite(comp).png().toBuffer();
console.log('아틀라스', SET.atlas, '칸', cells.length, '채움', (area / SET.atlas / SET.atlas).toFixed(3), cells.map((c) => `${c.n}:${c.s}`).join(' '));
const cellOf = new Map(cells.map((c) => [c.tex, c]));
let bad = 0;
for (const { prim } of prims(doc)) {
  const c = cellOf.get(prim.getMaterial().getBaseColorTexture()), uv = prim.getAttribute('TEXCOORD_0'), a = uv.getArray(), S = SET.atlas, k = (c.s - 2 * PAD) / S;
  for (let i = 0; i < a.length; i += 2) {
    let u = a[i], v = a[i + 1];
    if (u < -1e-3 || u > 1.001 || v < -1e-3 || v > 1.001) bad++;
    u = Math.min(1, Math.max(0, u)); v = Math.min(1, Math.max(0, v));
    a[i] = (c.x + PAD) / S + u * k; a[i + 1] = (c.y + PAD) / S + v * k;
  }
  uv.setArray(a);
}
if (bad) console.log('  (주의) 0~1 밖 텍스처 좌표', bad, '개 → 잘라 맞춤');
const atlasTex = doc.createTexture('atlas').setMimeType('image/webp').setImage(new Uint8Array(await sharp(atlasPng).webp({ quality: 88 }).toBuffer()));
const mat = doc.createMaterial('classic').setBaseColorTexture(atlasTex).setMetallicFactor(0).setRoughnessFactor(0.4).setDoubleSided(true);
for (const { prim } of prims(doc)) prim.setMaterial(mat);
await doc.transform(prune());

// ---------- 줄이기: 오차 배율 g를 찾아 (로그로 반씩) 삼각형 수를 맞춤 ----------
function shrink(d, target, keepNew) {
  const list = prims(d).map((e) => ({ ...e, pos: e.prim.getAttribute('POSITION').getArray(), idx: Uint32Array.from(e.prim.getIndices().getArray()) }));
  const fixed = (e) => keepNew && e.n >= (SET.keep ?? Infinity); // 새로 만든 또렷한 부품: 그대로
  const errOf = (e, g) => (keepNew && FINE?.glass.includes(e.n) ? Math.min(GLASS_MAX, g * baseErr(e.n)) : g * baseErr(e.n)); // (가까운 모양만)
  const minIdx = (e) => Math.min(e.idx.length, Math.max(12, e.n >= (SET.keep ?? Infinity) ? Math.floor((e.idx.length * 0.08) / 3) * 3 : 0)); // (부품마다 삼각형 4개는 남김 — 다 없어지면 압축이 멈춤)
  const sloppy = (e) => !keepNew && e.n >= (SET.keep ?? Infinity);
  const count = (g) => list.reduce((s, e) => s + (fixed(e) ? e.idx.length : sloppy(e) ? Math.max(12, Math.floor((e.idx.length * 0.2) / 3) * 3) : Math.max(MeshoptSimplifier.simplify(e.idx, e.pos, 3, 0, errOf(e, g), [])[0].length, minIdx(e))) / 3, 0);
  let lo = Math.log(0.5), hi = Math.log(3000);
  for (let it = 0; it < 14; it++) { const mid = (lo + hi) / 2; if (count(Math.exp(mid)) > target) lo = mid; else hi = mid; }
  const g = Math.exp(hi);
  for (const e of list) {
    if (fixed(e)) continue;
    if (!keepNew && e.n >= (SET.keep ?? Infinity)) { // 먼 모양의 새 부품: 조각이 많아(스포크·너트) 보통 줄이기로는 안 줄어 → 모양 무시하고 20%로
      const [si] = MeshoptSimplifier.simplifySloppy(e.idx, e.pos, 3, null, Math.max(12, Math.floor((e.idx.length * 0.2) / 3) * 3), 1);
      e.prim.getIndices().setArray(si.length > 65535 ? si : Uint32Array.from(si));
      smoothNormals(e.prim);
      continue;
    }
    simplifyPrimitive(e.prim, { simplifier: MeshoptSimplifier, ratio: minIdx(e) / e.idx.length, error: errOf(e, g), lockBorder: false });
    if (FAIR && FAIR_PARTS.includes(e.n)) FAIR.apply(d, e); else smoothNormals(e.prim); // (v0.091 칠한 큰 판은 고른 법선)
  }
  return g;
}
async function save(d, out, target, tex = true) {
  const g = shrink(d, target, tex);
  if (!tex) for (const t of d.getRoot().listTextures()) t.dispose();
  // (keepAttributes: 먼 모양은 텍스처가 없어도 텍스처 좌표는 남김 — 게임이 가까운 모양 아틀라스를 씀)
  await d.transform(dedup(), prune({ keepAttributes: true }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  for (const e of d.getRoot().listExtensionsUsed()) if (e.extensionName === 'FB_ngon_encoding') e.dispose();
  await io.write(out, d);
  console.log('→', out, '삼각형', trisOf(d), '오차 배율', g.toFixed(1));
}
const far = cloneDocument(doc);
await save(doc, OUT_NEAR, SET.near);
await save(far, OUT_FAR, SET.far, false);
