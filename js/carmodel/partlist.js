// 부품 목록: 나중에 부서짐(찌그러짐·떨어짐·유리 깨짐)을 넣을 때 따로 움직일 단위. 번호 = 뼈 번호
// 이름 끝 _r / _l (또는 바퀴 _fr·_fl·_rr·_rl): 오른쪽·왼쪽 짝 (거울로 만들 때 서로 바뀜)
// pivot: 돌거나 떨어질 때 기준점 (차 좌표, 오른쪽 것만 — 왼쪽은 x를 뒤집음), parent: 바퀴 돌림·조향용 뼈 계층
import { COCKPIT } from './layout.js';

export const PART_DEFS = [
  { name: 'body', pivot: [0, 0.5, 0] }, // 몸통 (찌그러짐만)
  { name: 'bumperF', pivot: [0, 0.35, -2.0], detach: true },
  { name: 'hood', pivot: [0, 0.77, -0.44], detach: true }, // 경첩: 앞유리 아래
  { name: 'fender_r', pivot: [0.85, 0.6, -1.2] },
  { name: 'door_r', pivot: [0.9, 0.6, -0.6], detach: true }, // 경첩: 문 앞
  { name: 'bumperR', pivot: [0, 0.5, 2.1], detach: true },
  { name: 'trunk', pivot: [0, 0.9, 1.6], detach: true },
  { name: 'windshield', pivot: [0, 0.95, -0.05], glass: true },
  { name: 'rearwin', pivot: [0, 1.04, 1.2], glass: true },
  { name: 'win_r', pivot: [0.8, 1.0, 0.2], glass: true },
  { name: 'qwin_r', pivot: [0.75, 1.0, 1.0], glass: true },
  { name: 'head_r', pivot: [0.65, 0.55, -2.0], detach: true },
  { name: 'tail_r', pivot: [0.6, 0.8, 2.15], detach: true },
  { name: 'mirror_r', pivot: [0.93, 0.93, -0.38], detach: true },
  { name: 'wing', pivot: [0, 1.15, 1.95], detach: true },
  { name: 'splitter', pivot: [0, 0.07, -2.1], detach: true },
  { name: 'diffuser', pivot: [0, 0.2, 2.0], detach: true },
  { name: 'skirt_r', pivot: [0.92, 0.1, 0.2], detach: true },
  { name: 'interior', pivot: [0, 0.5, 0.1] },
  // 운전석 (v0.021): 핸들은 기둥 축으로 돎(장갑도 같이), 1인칭에선 운전자 머리·팔을 숨기고 움직이는 팔로 바꿈
  { name: 'steer', pivot: COCKPIT.wheel, parent: 'interior' },
  { name: 'driver_head', pivot: [COCKPIT.x, 0.9, 0.56], parent: 'interior' },
  { name: 'driver_arms', pivot: [COCKPIT.x, 0.74, 0.48], parent: 'interior' },
  { name: 'hub_fr', pivot: [0.8, 0.33, -1.2] }, // 조향 (바퀴 돌림은 안 받음: 브레이크 캘리퍼)
  { name: 'wheel_fr', pivot: [0.8, 0.33, -1.2], parent: 'hub_fr', detach: true },
  { name: 'wheel_rr', pivot: [0.8, 0.33, 1.4], detach: true },
];

// 왼쪽 짝 자동으로
function mirrorName(n) {
  if (/_r$/.test(n)) return n.replace(/_r$/, '_l');
  if (/_l$/.test(n)) return n.replace(/_l$/, '_r');
  if (/_(f|r)r$/.test(n)) return n.replace(/r$/, 'l');
  if (/_(f|r)l$/.test(n)) return n.replace(/l$/, 'r');
  return n;
}
const all = [];
for (const d of PART_DEFS) {
  all.push(d);
  const m = mirrorName(d.name);
  if (m !== d.name) all.push({ ...d, name: m, pivot: [-d.pivot[0], d.pivot[1], d.pivot[2]], parent: d.parent ? mirrorName(d.parent) : undefined });
}
export const PARTS = all;
export const PART = Object.fromEntries(all.map((d, i) => [d.name, i]));
const MIRROR = all.map((d) => PART[mirrorName(d.name)]);
export function mirrorPartId(i) { return MIRROR[i]; }
