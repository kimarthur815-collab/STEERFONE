// 일꾼 (v0.202): 오래 걸리는 셈을 다른 CPU 코어에서 (dist/work.js로 따로 묶임 — js/crew.js가 부름)
import { carMeshSteps } from './carmodel/car.js';
import { DRIVER } from './carmodel/driver.js';
import { run } from './steps.js';
import { MAPS } from './maps.js';
import { makeTrack } from './maketrack.js';
import { racingLine, speedPlan } from './ai.js';
import { leafPixels } from './env/treetex.js';

DRIVER.on = false; // (js/scene.js와 같게: 사람은 따로 앉힘)
const JOB = {
  car: (level) => { const { groups, stats } = run(carMeshSteps({ level })); return { groups, stats }; }, // 차 그물
  leaf: (size) => { try { return leafPixels(size); } catch (e) { return null; } }, // 나뭇잎 그림 (일꾼에 그림판이 없는 브라우저면 null)
  ai: (id) => { const T = makeTrack(MAPS[id]), line = racingLine(T); return { line, plan: speedPlan(T, line) }; }, // AI가 달릴 길과 빠르기
};
onmessage = (e) => {
  const { n, job, arg } = e.data, r = JOB[job](arg), own = new Set();
  (function find(o) { if (ArrayBuffer.isView(o)) own.add(o.buffer); else if (o && typeof o === 'object') Object.values(o).forEach(find); })(r);
  postMessage({ n, r }, [...own]);
};
