// 일꾼들에게 셈을 맡김 (js/work.js): ask('car', 'low') → 결과를 약속(Promise)으로. 맡길 수 없는 브라우저면 null을 줌 → 부른 쪽이 직접 셈
//   soon: 곧 쓸 것을 먼저 시켜 둠 (나중에 같은 것을 ask하면 그 결과)
import { asset } from './assets.js';

const MANY = 2, CREW = []; // (코어 두 개짜리에서도 화면이 안 밀리게 둘까지만)
let n = 0; const waits = new Map(), early = new Map();
const giveUp = () => { for (const f of waits.values()) f(null); waits.clear(); for (const w of CREW) w.terminate(); CREW.length = 0; CREW.bad = true; };
export const soon = (job, arg) => { early.set(job + arg, ask(job, arg)); };
export function ask(job, arg) {
  const got = early.get(job + arg); if (got) { early.delete(job + arg); return got; }
  if (CREW.bad || typeof Worker === 'undefined') return Promise.resolve(null);
  try {
    if (CREW.length < MANY) {
      const w = new Worker(asset('dist/work.js')); w.left = 0; w.onerror = giveUp; CREW.push(w);
      w.onmessage = (e) => { w.left--; const f = waits.get(e.data.n); waits.delete(e.data.n); if (f) f(e.data.r); };
    }
    const w = CREW.reduce((a, b) => (b.left < a.left ? b : a)); w.left++;
    return new Promise((f) => { waits.set(++n, f); w.postMessage({ n, job, arg }); });
  } catch (e) { giveUp(); return Promise.resolve(null); }
}
// 다 시켰으면 일꾼을 보냄 (메모리)
export function crewDone() { if (!waits.size && !CREW.bad) { for (const w of CREW) w.terminate(); CREW.length = 0; } }
