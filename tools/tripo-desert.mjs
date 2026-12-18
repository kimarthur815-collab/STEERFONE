// 사막 협곡 소품 (v0.116): 트리포에서 받은 GLB → 게임용 assets/desert/*.glb
// 준비: tools/tripo-prep.mjs 와 같음 (npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp)
// 실행: node tools/tripo-desert.mjs 받은.glb assets/desert/butte.glb 3200 512
//   (쓴 값: butte 3200·512, mesa 2600·512, hoodoo 2200·512, rocks 1200·512, saguaro 1400·512)
// 하는 일: 노드를 한 덩어리로 → 금속·거칠기 텍스처 뺌 (바위·선인장은 무광) → 삼각형을 정한 수로 줄임 → 텍스처 JPEG 512 → 압축(meshopt)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, dequantize, simplify, prune, dedup, quantize, meshopt, textureCompress, flatten, join } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const [IN, OUT, TRIS, TEX = 512] = process.argv.slice(2);
if (!IN || !OUT || !TRIS) { console.log('node tools/tripo-desert.mjs in.glb out.glb 삼각형수 [텍스처크기]'); process.exit(1); }
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(IN);
await doc.transform(dequantize(), flatten(), join());
const r = doc.getRoot();
for (const m of r.listMaterials()) { m.setMetallicRoughnessTexture(null); m.setMetallicFactor(0); m.setRoughnessFactor(0.92); }
const tris = () => r.listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
const t0 = tris();
await doc.transform(weld());
if (t0 > +TRIS) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: +TRIS / t0, error: 0.02, lockBorder: false })); // 오차 한도 2% (모양 크기 대비)
const t1 = tris();
await doc.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [+TEX, +TEX], quality: 82 }), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(OUT, doc);
console.log(OUT, t0, '->', t1);
