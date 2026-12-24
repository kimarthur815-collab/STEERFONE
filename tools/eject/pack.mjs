// 쓰는 법 (tools/eject 에서): gcc -O3 -march=native -ffast-math -fopenmp fp.c -o fp -lm && ./fp arm 0.9 arm && ./fp cock 0.9 cock && ./fp bomb 0.7 bomb && GLTF=<gltf-transform·meshoptimizer를 깐 폴더>/x.js node pack.mjs ../../assets/fp/fp.glb 17000 19000 5200
// 1인칭 팔·앞머리·시한폭탄: 촘촘한 그물 → 줄여서 GLB 하나 (그물 이름 arm · cock · bomb). 정점: 자리·법선·색(rgb + 거칠기)·속성(그늘·금속·물들임·무늬) · 팔은 뼈·무게
import { createRequire } from 'node:module'; import { readFileSync, writeFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
const req = createRequire(process.env.GLTF || '/home/claude/work/gltf/x.js'), imp = (n) => import(pathToFileURL(req.resolve(n)).href);
const { NodeIO, Document } = await imp('@gltf-transform/core'), { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions'), { meshopt } = await imp('@gltf-transform/functions'), { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = await imp('meshoptimizer');
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const [,, OUT, NA = '15000', NC = '19000', NB = '5200'] = process.argv, rd = (n, k, T) => { const b = readFileSync(`${n}.${k}`); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const o = new Document(), buf = o.createBuffer(), sc = o.createScene(); let info = [];
for (const [name, target, skin] of [['arm', +NA, true], ['cock', +NC, false], ['bomb', +NB, false]]) {
  const P = rd(name, 'P', Float32Array), N = rd(name, 'N', Float32Array), C = rd(name, 'C', Float32Array), A = rd(name, 'A', Float32Array), T = rd(name, 'T', Uint8Array), I = rd(name, 'I', Uint32Array), J = skin && rd(name, 'J', Uint8Array), W = skin && rd(name, 'W', Float32Array), nv = P.length / 3;
  const at = new Float32Array(nv * 9); for (let i = 0; i < nv; i++) { at.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], Math.sqrt(C[i * 6]), Math.sqrt(C[i * 6 + 1]), Math.sqrt(C[i * 6 + 2]), C[i * 6 + 3], C[i * 6 + 4], A[i]], i * 9); }
  const w = [0.5, 0.5, 0.5, 0.9, 0.9, 0.9, 0.9, 0.25, 0.12].map((x) => x * (skin ? 0.0045 : name === 'bomb' ? 0.0028 : 0.0050)); let lo = Math.log(1e-6), hi = Math.log(2e-2), best = null;
  for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2, r = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, at, 9, w, null, 12, Math.exp(m), ['ErrorAbsolute', 'Prune'])[0]; if (r.length / 3 > target) lo = m; else { hi = m; best = r; } }
  const map = new Map(), id = [], src = []; for (const v of best) { if (!map.has(v)) { map.set(v, src.length); src.push(v); } id.push(map.get(v)); } const n = src.length, a = (k, q, f) => { const x = new q(n * k); src.forEach((v, i) => { for (let e = 0; e < k; e++) x[i * k + e] = f(v, e); }); return x; };
  const u8 = (x) => Math.max(0, Math.min(255, Math.round(x * 255))), ac = (t, x, nm = false) => o.createAccessor().setType(t).setArray(x).setBuffer(buf).setNormalized(nm);
  const pr = o.createPrimitive().setIndices(ac('SCALAR', Uint32Array.from(id))).setAttribute('POSITION', ac('VEC3', a(3, Float32Array, (v, e) => P[v * 3 + e]))).setAttribute('NORMAL', ac('VEC3', a(3, Float32Array, (v, e) => N[v * 3 + e])))
    .setAttribute('COLOR_0', ac('VEC4', a(4, Uint8Array, (v, e) => u8(e < 3 ? Math.sqrt(C[v * 6 + e]) : C[v * 6 + 4])), true)).setAttribute('_ATT', ac('VEC4', a(4, Uint8Array, (v, e) => (e === 0 ? u8(A[v]) : e === 1 ? u8(C[v * 6 + 5]) : e === 2 ? u8(C[v * 6 + 3]) : T[v] * 50)), true));
  if (skin) pr.setAttribute('JOINTS_0', ac('VEC4', a(4, Uint8Array, (v, e) => J[v * 4 + e]))).setAttribute('WEIGHTS_0', ac('VEC4', a(4, Float32Array, (v, e) => W[v * 4 + e])));
  sc.addChild(o.createNode(name).setMesh(o.createMesh(name).addPrimitive(pr))); info.push(`${name} 삼각형 ${best.length / 3} 점 ${n} 오차 ${(Math.exp(hi) * 1000).toFixed(2)}mm`);
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await o.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10 })); await io.write(OUT, o); console.log(info.join(' · '), (readFileSync(OUT).length / 1024 | 0) + 'KB');
