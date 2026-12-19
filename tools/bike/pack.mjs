// 오토바이 게임용 모델 (prep.py 다음): low = 모양 줄이기 / glb = bake.py가 만든 그림·UV와 묶어 가까운·먼 GLB
// 준비: npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp · pip install xatlas scipy
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const [,, MODE, DIR, OUT] = process.argv;
const PARTS = ['body', 'steer', 'splitter', 'door_l', 'door_r', 'hood', 'mirror_l', 'mirror_r', 'skirt_r', 'bumperR', 'wheel_f', 'wheel_r'];
const FINE = { body: 1, steer: 0.8, splitter: 0.7, door_l: 0.6, door_r: 0.6, hood: 0.6, mirror_l: 0.6, mirror_r: 0.6, skirt_r: 0.7, bumperR: 1, wheel_f: 0.7, wheel_r: 0.7 }; // 작을수록 곱게
const NEAR = 42000, FAR = 5500;
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const rd = (n, k, T) => { const b = readFileSync(`${DIR}/${n}.${k}`); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const bin = (run, target, lo0 = 0.3, hi0 = 3000) => { let lo = Math.log(lo0), hi = Math.log(hi0); for (let i = 0; i < 11; i++) { const m = (lo + hi) / 2; if (run(Math.exp(m)).reduce((s, q) => s + q.length / 3, 0) > target) lo = m; else hi = m; } return Math.exp(hi); };
if (MODE === 'low') {
  const L = PARTS.map((part) => ({ part, P: rd(part, 'P', Float32Array), N: rd(part, 'N', Float32Array), I: rd(part, 'I', Uint32Array) }));
  for (const e of L) e.I = MeshoptSimplifier.simplify(e.I, e.P, 3, 12, 0.0004, ['ErrorAbsolute'])[0];
  const run = (g) => L.map((e) => MeshoptSimplifier.simplifyWithAttributes(e.I, e.P, 3, e.N, 3, [0.003, 0.003, 0.003], null, 12, FINE[e.part] * g * 1e-4, ['ErrorAbsolute', 'Prune'])[0]);
  const g = bin(run, NEAR), idx = run(g);
  L.forEach((e, k) => { const map = new Map(), P = [], N = [], I = []; for (const v of idx[k]) { if (!map.has(v)) { map.set(v, P.length / 3); P.push(...e.P.subarray(v * 3, v * 3 + 3)); N.push(...e.N.subarray(v * 3, v * 3 + 3)); } I.push(map.get(v)); }
    writeFileSync(`${DIR}/${e.part}.lP`, new Uint8Array(Float32Array.from(P).buffer)); writeFileSync(`${DIR}/${e.part}.lN`, new Uint8Array(Float32Array.from(N).buffer)); writeFileSync(`${DIR}/${e.part}.lI`, new Uint8Array(Uint32Array.from(I).buffer)); });
  console.log('삼각형', idx.reduce((s, q) => s + q.length / 3, 0), '오차', (g / 10).toFixed(2) + 'mm', idx.map((q, i) => `${PARTS[i]} ${q.length / 3 | 0}`).join(' '));
} else {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const L = PARTS.map((part) => ({ part, P: rd(part, 'uP', Float32Array), N: rd(part, 'uN', Float32Array), U: rd(part, 'uU', Float32Array), I: rd(part, 'uI', Uint32Array) }));
  const col = new Uint8Array(await sharp(`${DIR}/color.png`).webp({ quality: 86, alphaQuality: 90, exact: true }).toBuffer()), nor = new Uint8Array(await sharp(`${DIR}/normal.png`).webp({ quality: 88 }).toBuffer());
  console.log('그림', col.length / 1024 | 0, nor.length / 1024 | 0, 'KB');
  mkdirSync(OUT, { recursive: true });
  const far = (g) => L.map((e) => MeshoptSimplifier.simplifyWithAttributes(e.I, e.P, 3, e.U, 2, [0.02, 0.02], null, 12, g * 1e-4, ['ErrorAbsolute', 'Permissive', 'Prune'])[0]);
  for (const [out, idx, tex] of [[`${OUT}/bike.glb`, L.map((e) => e.I), true], [`${OUT}/bike-far.glb`, far(bin(far, FAR)), false]]) {
    const o = new Document(), buf = o.createBuffer(), sc = o.createScene(), mat = o.createMaterial('bike').setDoubleSided(true); let nt = 0;
    if (tex) mat.setBaseColorTexture(o.createTexture('color').setMimeType('image/webp').setImage(col)).setNormalTexture(o.createTexture('normal').setMimeType('image/webp').setImage(nor));
    L.forEach((e, k) => {
      if (!idx[k].length) return;
      const P = [], N = [], U = [], I = [], map = new Map();
      for (const v of idx[k]) { if (!map.has(v)) { map.set(v, P.length / 3); P.push(...e.P.subarray(v * 3, v * 3 + 3)); N.push(...e.N.subarray(v * 3, v * 3 + 3)); U.push(e.U[v * 2], e.U[v * 2 + 1]); } I.push(map.get(v)); }
      nt += I.length / 3; const A = (type, a) => o.createAccessor().setType(type).setArray(a).setBuffer(buf);
      sc.addChild(o.createNode(e.part).setMesh(o.createMesh(e.part).addPrimitive(o.createPrimitive().setMaterial(mat).setIndices(A('SCALAR', Uint32Array.from(I))).setAttribute('POSITION', A('VEC3', Float32Array.from(P))).setAttribute('NORMAL', A('VEC3', Float32Array.from(N))).setAttribute('TEXCOORD_0', A('VEC2', Float32Array.from(U))))));
    });
    await o.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene' }));
    await io.write(out, o); console.log(out, '삼각형', nt);
  }
}
