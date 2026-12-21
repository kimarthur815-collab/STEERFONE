// 도시 맵 모델 (트리포 GLB → 게임용): 가까운 모양 hi + 먼 모양 lo, 그림 webp 한 장 → assets/city/이름.glb
// 준비: 저장소 밖 폴더에서 npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp 뒤 그 폴더에서 실행
// 실행: node city-pack.mjs 받은.glb 나갈.glb 가까운삼각형 먼삼각형 그림크기 [돌림 0~3 (90°씩)]
// 하는 일: 한 덩어리로 → 바닥 가운데를 원점, 폭(x)을 1로 → 삼각형 줄임 → 법선 다시 → 압축(meshopt)
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, flatten, join, weld, quantize, meshopt, textureCompress, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
const [IN, OUT, HI, LO, TEX, ROT = 0] = process.argv.slice(2);
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const src = await io.read(IN); await src.transform(dequantize(), flatten(), join(), weld());
const prims = src.getRoot().listMeshes().flatMap((m) => m.listPrimitives()), prim = prims.sort((a, b) => b.getIndices().getCount() - a.getIndices().getCount())[0];
if (prims.length > 1) console.log('주의: 덩어리', prims.length);
const P = Float32Array.from(prim.getAttribute('POSITION').getArray()), U = Float32Array.from(prim.getAttribute('TEXCOORD_0').getArray()), I = Uint32Array.from(prim.getIndices().getArray()), n = P.length / 3;
for (let k = 0; k < +ROT; k++) for (let i = 0; i < n; i++) { const x = P[i * 3], z = P[i * 3 + 2]; P[i * 3] = z; P[i * 3 + 2] = -x; }
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
const k = 1 / (hi[0] - lo[0]); for (let i = 0; i < n; i++) { P[i * 3] = (P[i * 3] - (lo[0] + hi[0]) / 2) * k; P[i * 3 + 1] = (P[i * 3 + 1] - lo[1]) * k; P[i * 3 + 2] = (P[i * 3 + 2] - (lo[2] + hi[2]) / 2) * k; }
const size = [1, (hi[1] - lo[1]) * k, (hi[2] - lo[2]) * k];
// 면마다 법선 → 점 법선 (넓이로 무게)
const normals = (idx) => { const N = new Float32Array(P.length); for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } } for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N; };
const full = normals(I); // 원본의 자세한 법선을 남은 점에 그대로 씀
const cut = (target) => { let [r, e] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, U, 2, [0.4, 0.4], null, target * 3, 0.06, []); if (r.length > target * 3 * 1.3) [r, e] = MeshoptSimplifier.simplifySloppy(I, P, 3, null, target * 3, 0.08); return [r, e]; };
const doc = new Document(), buf = doc.createBuffer(), sc = doc.createScene(), tex = prim.getMaterial().getBaseColorTexture(), T = doc.createTexture('c').setImage(tex.getImage()).setMimeType(tex.getMimeType()), mat = doc.createMaterial('m').setBaseColorTexture(T).setMetallicFactor(0).setRoughnessFactor(0.85);
const put = (name, target) => { const [r, e] = cut(target), map = new Int32Array(n).fill(-1), idx = new Uint32Array(r.length), keep = []; for (let i = 0; i < r.length; i++) { if (map[r[i]] < 0) { map[r[i]] = keep.length; keep.push(r[i]); } idx[i] = map[r[i]]; }
  const pick = (A, w) => { const o = new Float32Array(keep.length * w); keep.forEach((v, i) => { for (let q = 0; q < w; q++) o[i * w + q] = A[v * w + q]; }); return o; }, acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
  const pr = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', pick(P, 3))).setAttribute('NORMAL', acc('VEC3', pick(full, 3))).setAttribute('TEXCOORD_0', acc('VEC2', pick(U, 2))).setIndices(acc('SCALAR', idx)).setMaterial(mat); sc.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(pr))); return [r.length / 3, e.toFixed(4)]; };
const a = put('hi', +HI), b = put('lo', +LO);
await doc.transform(dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+TEX, +TEX], quality: 82 }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(OUT, doc); console.log(OUT, 'size', size.map((v) => +v.toFixed(3)), 'tris', I.length / 3, '->', a, b);
