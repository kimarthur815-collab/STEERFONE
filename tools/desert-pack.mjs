// 사막 모델 묶기 (v0.117)
// 준비: tools/tripo-desert.mjs 와 같음 (npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp)
// 1) 바위 (tools/desert-rock.py가 만든 이름-hi.glb + 이름-lo.glb → 이름.glb):  node tools/desert-pack.mjs 폴더 assets/desert arch mitten spires
// 2) 트리포 모델 하나에 먼 모양을 덧붙임 (그림은 같이 씀):  node tools/desert-pack.mjs --lod 받은.glb assets/desert/gas.glb 1900 1024
//    (쓴 값: gas 1900·1024, saguaro 420·512, hoodoo 620·512)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { quantize, meshopt, weld, dequantize, simplifyPrimitive, mergeDocuments, unpartition, prune, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { statSync } from 'node:fs';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const tris = (n) => n.getMesh().listPrimitives()[0].getIndices().getCount() / 3;
const done = async (d, out) => { await io.write(out, d); console.log(out, statSync(out).size >> 10, 'KB', d.getRoot().listNodes().filter((n) => n.getMesh()).map((n) => `${n.getName()}:${tris(n)}`).join(' ')); };
const args = process.argv.slice(2);
if (args[0] === '--lod') {
  const [, IN, OUT, T, TEX = 1024] = args, d = await io.read(IN), r = d.getRoot();
  await d.transform(dequantize(), weld());
  const sc = r.listScenes()[0], hi = r.listNodes().find((n) => n.getMesh()), src = hi.getMesh().listPrimitives()[0];
  hi.setName('hi');
  const p = d.createPrimitive().setMaterial(src.getMaterial()).setIndices(src.getIndices().clone());
  for (const s of src.listSemantics()) p.setAttribute(s, src.getAttribute(s).clone());
  simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: +T / (src.getIndices().getCount() / 3), error: 0.08, lockBorder: false });
  const lo = d.createNode('lo').setMesh(d.createMesh('lo').addPrimitive(p)).setTranslation(hi.getTranslation()).setRotation(hi.getRotation()).setScale(hi.getScale());
  (hi.getParentNode() || sc).addChild(lo);
  await d.transform(unpartition(), prune(), textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [+TEX, +TEX], quality: 80 }), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await done(d, OUT);
} else {
  const [DIR, OUT, ...names] = args;
  for (const n of names) {
    const d = await io.read(`${DIR}/${n}-hi.glb`), l = await io.read(`${DIR}/${n}-lo.glb`);
    mergeDocuments(d, l);
    const sc = d.getRoot().listScenes();
    d.getRoot().listNodes().forEach((x, i) => { x.setName(i ? 'lo' : 'hi'); sc[0].addChild(x); });
    sc.slice(1).forEach((x) => x.dispose());
    await d.transform(unpartition(), quantize({ quantizePosition: 13, quantizeNormal: 8 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    await done(d, `${OUT}/${n}.glb`);
  }
}
