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
import { smoothNormals } from './tripo-normals.mjs';

const [,, KIND, IN, OUT_NEAR, OUT_FAR] = process.argv;
// 삼각형 수 (가까운 · 먼), 아틀라스 크기, 덜 중요한 부품 텍스처 몫 (차 밑판 · 타이어). 먼 모양엔 텍스처를 안 넣음 (게임이 가까운 모양 아틀라스를 같이 씀)
const SET = {
  car: { near: 80000, far: 12000, atlas: 2048, imp: { 0: 0.25, 2: 0.5, 3: 0.5, 4: 0.5, 5: 0.5 } },
  robot: { near: 90000, far: 14000, atlas: 2048, imp: {} },
}[KIND];
if (!SET || !IN || !OUT_NEAR || !OUT_FAR) { console.log('node tools/tripo-game.mjs car|robot in.glb near.glb far.glb'); process.exit(1); }
const PAD = 4; // 아틀라스 칸 둘레 (가장자리 색을 늘려 채움: 멀리서 옆 칸 색이 번지지 않게)
// 부품마다 기본 오차 (tools/tripo-prep.mjs 와 같은 비율): 차 유리·큰 흰 판은 덜 줄임
const FINE = { car: { glass: [14, 17, 32, 41, 42, 47, 48, 56, 67], panel: [1, 7, 9, 10, 12, 13, 15, 21, 23, 24, 25, 26, 27, 30, 33, 46, 50, 55, 57] } }[KIND];
const num = (name) => +name.replace(/\D+/g, '');
const baseErr = (n) => (FINE?.glass.includes(n) ? 0.15 : FINE?.panel.includes(n) ? 0.35 : KIND === 'car' ? 0.8 : 1) * 1e-3;

await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(IN);
await doc.transform(dequantize(), weld());
const prims = (d) => d.getRoot().listNodes().filter((n) => n.getMesh()).flatMap((n) => n.getMesh().listPrimitives().map((p) => ({ node: n, prim: p, n: num(n.getName()) })));
const trisOf = (d) => prims(d).reduce((s, { prim }) => s + prim.getIndices().getCount() / 3, 0);
console.log(KIND, '삼각형', trisOf(doc));

// ---------- 아틀라스: 2의 거듭제곱 정사각형 칸을 큰 것부터 4분할 나무에 넣음 ----------
const items = new Map(); // 텍스처 → { w, n }
for (const { prim, n } of prims(doc)) {
  const tex = prim.getMaterial().getBaseColorTexture();
  if (!items.has(tex)) items.set(tex, { tex, w: tex.getSize()[0], n });
}
const pow2 = (x) => 2 ** Math.floor(Math.log2(Math.max(1, x)));
let f = 1, cells;
for (;;) {
  cells = [...items.values()].map((it) => ({ ...it, s: Math.min(1024, Math.max(32, pow2(it.w * (SET.imp[it.n] ?? 1) * f))) }));
  if (cells.reduce((a, c) => a + c.s * c.s, 0) <= SET.atlas * SET.atlas) break;
  f *= 0.92;
}
// 남은 자리: 원래 텍스처가 큰 부품부터 한 단계씩 키움 (2의 거듭제곱 칸은 넓이만 맞으면 늘 들어감)
let area = cells.reduce((a, c) => a + c.s * c.s, 0);
for (const c of [...cells].sort((a, b) => b.w * (SET.imp[b.n] ?? 1) - a.w * (SET.imp[a.n] ?? 1))) {
  if (c.s < Math.min(1024, c.w) && area + 3 * c.s * c.s <= SET.atlas * SET.atlas) { area += 3 * c.s * c.s; c.s *= 2; }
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
console.log('아틀라스', SET.atlas, '칸', cells.length, '배율', f.toFixed(3), cells.map((c) => `${c.n}:${c.s}`).join(' '));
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
function shrink(d, target) {
  const list = prims(d).map((e) => ({ ...e, pos: e.prim.getAttribute('POSITION').getArray(), idx: Uint32Array.from(e.prim.getIndices().getArray()) }));
  const count = (g) => list.reduce((s, e) => s + MeshoptSimplifier.simplify(e.idx, e.pos, 3, 0, g * baseErr(e.n), [])[0].length / 3, 0);
  let lo = Math.log(0.5), hi = Math.log(3000);
  for (let it = 0; it < 14; it++) { const mid = (lo + hi) / 2; if (count(Math.exp(mid)) > target) lo = mid; else hi = mid; }
  const g = Math.exp(hi);
  for (const e of list) { simplifyPrimitive(e.prim, { simplifier: MeshoptSimplifier, ratio: 0, error: g * baseErr(e.n), lockBorder: false }); smoothNormals(e.prim); }
  return g;
}
async function save(d, out, target, tex = true) {
  const g = shrink(d, target);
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
