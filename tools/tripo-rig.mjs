// 클래식 로봇 달리기 (v0.080): 사용자가 트리포에서 리깅한 로봇 GLB(부품 69개 + 믹사모식 뼈 66개 + 'run')
//   → 게임에서 쓸 뼈·움직임만 (그물·텍스처 없이) + 부품마다 붙을 뼈 + 리깅 모델 → 원래 로봇 좌표 맞춤
// 실행: node tools/tripo-rig.mjs 리깅.glb assets/classic/robot.glb assets/classic/robot-run.glb
// 하는 일: ① 부품마다 가장 무게가 큰 뼈 (게임에선 부품이 그 뼈에 통째로 붙어 움직임 — 갑옷이 휘지 않게)
//          ② 리깅 모델이 원래 로봇보다 조금 작고(약 97%) 축마다 조금 달라서, 부품 가운데들로 축마다 배율·이동을 맞춤 (리깅 = s × 원래 + t)
//          ③ 'run'의 엉덩이 앞뒤·좌우 이동(제자리 달리기가 아님)을 빼서 제자리에서 뜀 — 한 바퀴에 간 거리는 stride로 (게임이 속도에 맞춰 빠르기를 정함)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';

const [,, RIG, REF, OUT] = process.argv;
if (!RIG || !REF || !OUT) { console.log('node tools/tripo-rig.mjs 리깅.glb 원래로봇.glb 출력.glb'); process.exit(1); }
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const rig = await io.read(RIG), ref = await io.read(REF);
const mul = (W, a) => [W[0] * a[0] + W[4] * a[1] + W[8] * a[2] + W[12], W[1] * a[0] + W[5] * a[1] + W[9] * a[2] + W[13], W[2] * a[0] + W[6] * a[1] + W[10] * a[2] + W[14]];
const centers = (doc) => {
  const out = {};
  for (const n of doc.getRoot().listNodes()) {
    const m = n.getMesh(); if (!m) continue;
    const P = m.listPrimitives()[0].getAttribute('POSITION'), W = n.getWorldMatrix(), a = [];
    if (!P || P.getCount() < 3) continue;
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < P.getCount(); i++) { const v = mul(W, P.getElement(i, a)); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); } }
    out[n.getName()] = { c: mn.map((v, i) => (v + mx[i]) / 2), s: mn.map((v, i) => mx[i] - v) };
  }
  return out;
};
const A = centers(rig), B = centers(ref);
// ② 축마다 맞춤 (크기가 거의 같은 부품만 — 리토폴로지로 망가진 부품은 뺌)
const keys = Object.keys(A).filter((k) => B[k] && A[k].s.every((v, i) => Math.abs(v - 0.97 * B[k].s[i]) < 0.05 + 0.2 * B[k].s[i]));
const s = [0, 0, 0], t = [0, 0, 0];
for (let i = 0; i < 3; i++) {
  const n = keys.length, ma = keys.reduce((a, k) => a + A[k].c[i], 0) / n, mb = keys.reduce((a, k) => a + B[k].c[i], 0) / n;
  let num = 0, den = 0;
  for (const k of keys) { num += (A[k].c[i] - ma) * (B[k].c[i] - mb); den += (B[k].c[i] - mb) ** 2; }
  s[i] = num / den; t[i] = ma - s[i] * mb;
}
const res = keys.map((k) => Math.hypot(...A[k].c.map((v, i) => v - (s[i] * B[k].c[i] + t[i]))));
console.log('맞춤 배율', s.map((v) => v.toFixed(4)), '이동', t.map((v) => v.toFixed(4)), '부품', keys.length, '/', Object.keys(B).length, '남은 어긋남 최대', Math.max(...res).toFixed(4));
// ① 부품마다 가장 무게가 큰 뼈 (그물이 망가졌으면: 원래 부품 가운데에서 가장 가까운 뼈)
const skin = rig.getRoot().listSkins()[0], joints = skin.listJoints();
const jpos = joints.map((j) => j.getWorldTranslation());
const map = {};
for (const n of rig.getRoot().listNodes()) {
  const m = n.getMesh(); if (!m || !B[n.getName()]) continue;
  const p = m.listPrimitives()[0], J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0');
  const sum = new Float64Array(joints.length), a = [], b = [];
  if (J && keys.includes(n.getName())) for (let i = 0; i < J.getCount(); i++) { J.getElement(i, a); W.getElement(i, b); for (let k = 0; k < 4; k++) sum[a[k]] += b[k]; }
  let best = sum.indexOf(Math.max(...sum));
  if (!(sum[best] > 0)) { // 가장 가까운 뼈
    const c = B[n.getName()].c.map((v, i) => s[i] * v + t[i]);
    best = jpos.reduce((bi, q, i) => (Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) < Math.hypot(jpos[bi][0] - c[0], jpos[bi][1] - c[1], jpos[bi][2] - c[2]) ? i : bi), 0);
    console.log(' 그물 없음 →', n.getName(), '가장 가까운 뼈', joints[best].getName());
  }
  map[n.getName()] = joints[best].getName();
}
const used = new Set(Object.values(map));
console.log('붙는 뼈', used.size, [...used].map((v) => v.replace('mixamorig:', '')).join(' '));
// ③ 제자리 달리기: 엉덩이 앞뒤(z)·좌우(x) 이동에서 한 바퀴 동안 곧게 나아간 만큼을 뺌 (출렁임은 남김)
const anim = rig.getRoot().listAnimations()[0];
const hips = joints.find((j) => /Hips$/.test(j.getName()));
let stride = 0, dur = 0;
for (const ch of anim.listChannels()) {
  const smp = ch.getSampler(), tin = smp.getInput().getArray();
  dur = Math.max(dur, tin[tin.length - 1]);
  if (ch.getTargetNode() !== hips || ch.getTargetPath() !== 'translation') continue;
  const out = smp.getOutput(), arr = out.getArray().slice(), n = tin.length, T = tin[n - 1], rest = hips.getTranslation();
  const d0 = [arr[0], arr[2]], d1 = [arr[(n - 1) * 3], arr[(n - 1) * 3 + 2]];
  stride = Math.hypot(d1[0] - d0[0], d1[1] - d0[1]);
  for (let i = 0; i < n; i++) { const f = tin[i] / T; arr[i * 3] += rest[0] - (d0[0] + (d1[0] - d0[0]) * f); arr[i * 3 + 2] += rest[2] - (d0[1] + (d1[1] - d0[1]) * f); }
  out.setArray(arr);
}
console.log('한 바퀴', dur.toFixed(3), '초, 나아간 거리', stride.toFixed(3), '(리깅 단위)');
// 뼈·움직임만 남김
for (const n of rig.getRoot().listNodes()) if (n.getMesh()) { n.getMesh().dispose(); n.setSkin(null); }
for (const sk of rig.getRoot().listSkins()) sk.dispose();
for (const x of [...rig.getRoot().listMaterials(), ...rig.getRoot().listTextures()]) x.dispose();
rig.getRoot().listScenes()[0].setExtras({ classicRig: { map, fit: { s, t }, stride, dur } });
await rig.transform(prune({ keepLeaves: true }));
await io.write(OUT, rig);
console.log('→', OUT);
