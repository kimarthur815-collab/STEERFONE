// 기다리지 않게 준비하기 (v0.202)
// 1) 셰이더: 그래픽 카드가 셰이더를 만드는 데 하나에 수십 ms가 걸리는데, 예전엔 그릴 때마다 하나씩 만들고 다 될 때까지 화면이 멈춰서 기다렸음
//    → 한 화면을 '그리는 시늉'만 해서(dry) 나올 셰이더를 한꺼번에 시켜 두고, 나란히 만들어지는 동안 화면은 그대로 움직임 → 다 되면 진짜로 그림
//    (three를 조금 고쳐 둠: tools/three-patch.py — renderer.warm이 있으면 그리기를 부를 때 셰이더만 시키고 넘어감)
// 2) 만들면서 미리 구워 두는 그림들(하늘 표·나무 그림·도시 둘레 비침): 셰이더가 다 된 뒤에 몰아서 (GLQ)
// 3) nap: 일을 잘게 나눠서 사이사이 쉼 — 만드는 동안에도 단추를 누르면 바로 반응하게
import { Frustum } from 'three';

const isTex = (v) => !!v && v.isTexture && !v.isRenderTargetTexture && !v.isFramebufferTexture;
// P: 나올 셰이더, T: 나올 그림 (모아 담음)
export function dry(r, fn, P = new Set(), T = new Set()) {
  const seen = new Set(), see = Frustum.prototype.intersectsObject;
  r.warm = (program, m) => { P.add(program); if (seen.has(m)) return; seen.add(m);
    for (const k in m) if (isTex(m[k])) T.add(m[k]);
    for (const k in m.uniforms || {}) { const v = m.uniforms[k] && m.uniforms[k].value; if (isTex(v)) T.add(v); else if (Array.isArray(v)) for (const t of v) if (isTex(t)) T.add(t); } };
  Frustum.prototype.intersectsObject = () => true; // (화면 밖에 있는 것도)
  try { fn(); } finally { r.warm = null; Frustum.prototype.intersectsObject = see; }
  return { P, T };
}
export const GLQ = { on: false, list: null, keep: [] }; // (js/scene.js World.make가 만드는 단계마다 켬 → 그 세상의 jobs에 모임. keep: 맵이 바뀌어도 이어 쓰는 것을 굽는 일)
// 굽기 (그림판을 바꿔 가며 그리는 일). 잘게 나눠 만드는 중이면 모아 두고, 아니면 바로. fn은 시늉(dry)과 진짜로 두 번 불릴 수 있음
export const bake = (fn, keep = false) => { if (keep) GLQ.keep.push(fn); if (GLQ.on) GLQ.list.push(fn); else fn(); };
// 그래픽이 꺼졌다 돌아온 뒤 (폰에서 다른 앱에 갔다 왔을 때 등): 구운 그림은 그래픽 카드에만 있어서 사라졌음 → 세상 w가 만들 때 구운 것(w.baked)을 다시 구움
export const rebake = (w, draw) => { w.jobs = [...new Set([...GLQ.keep, ...w.baked])]; return prepare(w, draw); };

const CH = new MessageChannel(), Q = []; let napT = 0;
CH.port1.onmessage = () => { napT = performance.now(); for (const f of Q.splice(0)) f(); };
const later = (f) => { Q.push(f); CH.port2.postMessage(0); };
// 쉰 지 ms가 안 됐으면 그냥 이어서, 넘었으면 한 번 쉼 (0: 꼭 쉼)
export const nap = (ms = 9) => (performance.now() - napT < ms ? null : new Promise(later));

// 셰이더가 다 만들어질 때까지. 못 물어보는 브라우저(KHR_parallel_shader_compile 없음)면 바로 끝남
async function ready(P, limit = 9000) {
  const left = new Set(P), t0 = performance.now();
  while (left.size && performance.now() - t0 < limit) { for (const p of left) if (p.isReady()) left.delete(p); if (left.size) await new Promise((f) => setTimeout(f, 8)); }
}
// 세상 w가 draw()를 그릴 준비: 셰이더를 나란히 만들고 · 자리 이름을 받아 두고 · 그림을 올리고 · 모아 둔 굽기(w.jobs)를 함. 사이사이 rest()로 쉼
//   parts: 한꺼번에 시키면 길게 멈추니 그물을 하나씩 올리고, 셰이더도 장면의 덩어리마다 나눠서 시킴 (처음 만들 때. 배열이면 그 덩어리만 — 늦게 온 맵 소품)
export async function prepare(w, draw, rest = nap, parts = false) {
  const r = w.renderer, jobs = w.jobs || [], roots = parts === true ? w.scene.children.slice() : parts || [], P = new Set(), T = new Set(), try1 = (f) => { w.use(); dry(r, f, P, T); }; w.jobs = [];
  mark('upload'); for (const o of w.meshes(roots)) { r.upload(o); await rest(); }
  mark('dry'); for (const o of roots) { try1(() => w.dryOnly(o)); await rest(); }
  for (const f of jobs) { try1(f); await rest(); } try1(draw);
  mark('link'); await nap(0); await ready(P);
  mark('names'); for (const p of P) { p.getUniforms(); p.getAttributes(); await rest(); }
  mark('tex'); for (const t of T) if (t.image && t.version > 0) { r.initTexture(t); await rest(); }
  mark('bake'); for (const f of jobs) { w.use(); f(); await rest(); }
  mark('done');
}
// 얼마나 걸리는지 재기 (개발자 도구의 '성능'에서 보임)
export const mark = (n) => performance.mark(n);
