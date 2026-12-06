// 운전석 앞쪽 (v0.021, 1인칭용으로 공들임): GT3 느낌 핸들(탄소 판·스웨이드 손잡이·화면·변속 불빛·버튼·다이얼·패들)
// + 핸들을 쥔 장갑(손가락이 손잡이를 감쌈) + 대시보드(탄소 무광, 운전석 앞 덮개) + 스위치 줄 + 기둥 + 실내 백미러
// 핸들·장갑은 PART.steer (기둥 축으로 같이 돎), 나머지는 실내(PART.interior). 실제 회사 핸들을 베끼지 않음
import { PART } from './partlist.js';
import { COCKPIT as CK } from './layout.js';
import { lathe, basisFor, box, plate, tube, emitGrid, emitFan, emitQuad, smoothPath } from './geom.js';
import { v3, roundPoly } from './math.js';
import { driverRig, ellPatch, limb } from './driver.js';

// 정점 색 (선형)
const SUEDE = [0.036, 0.036, 0.039];
const BLACK = [0.014, 0.014, 0.016];
const GLOVE = [0.016, 0.016, 0.018];
const CUFF = [0.045, 0.045, 0.05];
const ACCENT = [0.55, 0.03, 0.025];
const BTN = { red: [0.6, 0.03, 0.02], yellow: [0.75, 0.5, 0.02], blue: [0.03, 0.15, 0.6], green: [0.04, 0.4, 0.06], white: [0.75, 0.75, 0.72], orange: [0.8, 0.22, 0.02] };

// 핸들 면 좌표 (a 오른쪽, b 위, c 운전자 쪽) → 차 좌표
const X = [1, 0, 0];
const Wu = v3.norm(CK.wheelUp), Wb = v3.norm(CK.wheelBack);
export const wheelPoint = (a, b, c) => v3.add(v3.add(v3.add(CK.wheel, v3.scale(X, a)), v3.scale(Wu, b)), v3.scale(Wb, c));
const frameAt = (c) => ({ o: wheelPoint(0, 0, c), u: X, v: Wu });
// 둥근 사각형 (가운데 a, b, 폭 w, 높이 h, 모서리 r)
const rrect = (a, b, w, h, r, seg = 4) => roundPoly([[a - w / 2, b - h / 2], [a + w / 2, b - h / 2], [a + w / 2, b + h / 2], [a - w / 2, b + h / 2]], r, seg);
// 작은 둥근 단추 (핸들 면 c0에서 운전자 쪽으로 솟음)
const knob = (mb, mat, part, a, b, c0, prof, seg, col) => lathe(mb, mat, part, prof, { c: wheelPoint(a, b, c0), ...basisFor(Wb) }, seg, { col, flip: true });

function steeringWheel(mb, hi) {
  const P = PART.steer;
  // 탄소 판: 위는 살짝 좁고 아래 모서리를 깎은 넓은 판 (두께 1.2cm)
  plate(mb, 'carbon', P, roundPoly([[-0.128, 0.072], [0.128, 0.072], [0.148, 0.048], [0.148, -0.056], [0.118, -0.082], [-0.118, -0.082], [-0.148, -0.056], [-0.148, 0.048]], 0.012, hi ? 4 : 2), frameAt(-0.006), 0.012, { uvScale: 4 });
  // 손잡이 (스웨이드): 바깥으로 살짝 휜 굵은 막대 + 양 끝 둥글게
  for (const s of [-1, 1]) {
    const path = smoothPath([[s * 0.124, 0.064, 0.008], [s * 0.136, 0.03, 0.016], [s * 0.139, -0.008, 0.018], [s * 0.136, -0.048, 0.016], [s * 0.122, -0.078, 0.008]].map(([a, b, c]) => wheelPoint(a, b, c)), hi ? 4 : 2);
    tube(mb, 'interior', P, path, 0.019, hi ? 12 : 8, SUEDE);
    for (const q of [path[0], path[path.length - 1]]) ellPatch(mb, 'interior', P, q, [X, Wu, Wb], [0.019, 0.019, 0.019], { nu: hi ? 10 : 6, nv: hi ? 5 : 3, col: SUEDE });
  }
  // 화면 테두리 + 화면 유리 (1인칭에선 그 위에 글자 화면을 띄움) + 변속 불빛 줄
  const { screen: sc, leds } = CK;
  plate(mb, 'interior', P, rrect(sc.c[0], sc.c[1], sc.w + 0.016, sc.h + 0.014, 0.007), frameAt(0.006), 0.004, { col: BLACK });
  plate(mb, 'projector', P, rrect(sc.c[0], sc.c[1], sc.w, sc.h, 0.004), frameAt(0.0101), 0.0006, { sides: false });
  plate(mb, 'interior', P, rrect(leds.c[0], leds.c[1], leds.w + 0.008, leds.h + 0.006, 0.004), frameAt(0.006), 0.004, { col: BLACK });
  if (hi) {
    for (let k = 0; k < 15; k++) {
      const a = leds.c[0] + (k - 7) * (leds.w / 15);
      knob(mb, 'projector', P, a, leds.c[1], 0.0099, [[0, 0.0012], [0.0028, 0.0009], [0.0034, 0]], 8, null);
    }
  }
  // 단추 6개 (화면 양옆) + 아래 작은 단추 4개 + 다이얼 2개
  const cap = [[0, 0.0048], [0.0058, 0.0046], [0.0074, 0.0032], [0.0078, 0]];
  const buttons = [[-0.095, 0.036, 'red'], [-0.095, 0.012, 'yellow'], [-0.095, -0.012, 'blue'], [0.095, 0.036, 'green'], [0.095, 0.012, 'white'], [0.095, -0.012, 'orange']];
  for (const [a, b, c] of buttons) {
    knob(mb, 'interior', P, a, b, 0.006, [[0.0086, 0.0014], [0.0098, 0.0012], [0.0098, 0]], hi ? 14 : 8, BLACK); // 테
    knob(mb, 'interior', P, a, b, 0.006, cap, hi ? 14 : 8, BTN[c]);
  }
  for (const [a, c] of [[-0.044, 'white'], [-0.015, 'white'], [0.015, 'red'], [0.044, 'white']]) knob(mb, 'interior', P, a, -0.056, 0.006, [[0, 0.0036], [0.0048, 0.0034], [0.006, 0]], hi ? 12 : 6, BTN[c]);
  for (const s of [-1, 1]) {
    // 다이얼: 금속 원통 + 위 흰 눈금
    knob(mb, 'rim', P, s * 0.088, -0.054, 0.006, [[0, 0.011], [0.0105, 0.011], [0.0115, 0.0095], [0.0115, 0]], hi ? 18 : 10, null);
    box(mb, 'interior', P, wheelPoint(s * 0.088, -0.048, 0.0175), [0.0018, 0.008, 0.0012], [X, Wu, Wb], BTN.white);
  }
  // 패들 (핸들 뒤, 끝이 손잡이 밖으로 보임)
  for (const s of [-1, 1]) {
    const poly = [[0.07, 0.006], [0.164, -0.004], [0.174, 0.012], [0.168, 0.04], [0.07, 0.036]].map(([a, b]) => [s * a, b]);
    plate(mb, 'carbon', P, roundPoly(s > 0 ? poly : poly.reverse(), 0.006, 2), frameAt(-0.024), 0.004, { uvScale: 4 });
  }
  // 가운데 뒤 탈착 허브 (금속)
  lathe(mb, 'rim', P, [[0.038, 0], [0.038, 0.012], [0.03, 0.017], [0.03, 0.034]], { c: wheelPoint(0, 0, -0.006), ...basisFor(v3.scale(Wb, -1)) }, hi ? 20 : 10);
}

// 장갑: 손잡이를 감싼 주먹 (손바닥은 바깥·운전자 쪽, 손가락 네 개가 앞을 돌아 안쪽에서 끝남, 엄지는 판 앞쪽 위)
// 손등에 짙은 회색 덧댐(역광에서도 모양이 보이게), 손가락은 마디 셋, 손목엔 1.2cm 빨간 띠
const GLOVE_BACK = [0.075, 0.08, 0.088];
function hands(mb, hi) {
  const P = PART.steer;
  const R = driverRig();
  for (const { s, g, wr } of R.arms) {
    const out = v3.scale(X, s), front = v3.scale(Wb, -1);
    const at = (o, u, b) => v3.add(v3.add(v3.add(g, v3.scale(out, o)), v3.scale(Wu, u)), v3.scale(Wb, b));
    // 손목 (장갑 목): 팔 쪽에서 주먹 쪽으로 살짝 가늘어짐 + 얇은 빨간 띠
    const c0 = v3.add(wr, v3.scale(v3.sub(wr, g), 0.35)), c1 = v3.lerp(wr, g, 0.5);
    limb(mb, P, c0, c1, 0.036, 0.031, hi ? 16 : 8, hi ? 2 : 1, GLOVE);
    if (hi) {
      const a0 = v3.lerp(c0, c1, 0.22), a1 = v3.add(a0, v3.scale(v3.norm(v3.sub(c1, c0)), 0.012));
      lathe(mb, 'interior', P, [[0.0352, 0], [0.0372, 0.0015], [0.0372, 0.0105], [0.0352, 0.012]], { c: a0, ...basisFor(v3.sub(a1, a0)) }, 18, { col: ACCENT });
    }
    // 손바닥·손등 (손잡이 바깥·운전자 쪽을 덮음)
    ellPatch(mb, 'interior', P, at(0.014, -0.002, 0.016), [out, Wu, Wb], [0.03, 0.05, 0.036], { nu: hi ? 20 : 8, nv: hi ? 10 : 5, col: GLOVE });
    if (!hi) continue;
    // 손등 덧댐: 바깥·운전자 쪽 반쪽만 살짝 띄워서
    ellPatch(mb, 'interior', P, at(0.014, -0.002, 0.016), [out, Wu, Wb], [0.03, 0.05, 0.036], { nu: 12, nv: 6, th0: -2.1, th1: -0.35, phi: () => [0.55, 2.45], off: 0.0018, col: GLOVE_BACK });
    // 손가락 4개: 마디 셋 (손잡이 둘레를 앞으로 돌아 안쪽까지, 검지가 위)
    const Rf = 0.019 + 0.0092;
    for (const [h, r] of [[0.031, 0.0097], [0.011, 0.0099], [-0.009, 0.0094], [-0.027, 0.0085]]) {
      const pt = (th, k) => v3.add(at(0, h, 0), v3.scale(v3.add(v3.scale(out, Math.cos(th)), v3.scale(front, Math.sin(th))), Rf * (1 - 0.05 * k)));
      const joints = [-0.12, 0.95, 1.85, 2.6];
      for (let j = 0; j < 3; j++) {
        const pts = [];
        for (let k = 0; k <= 4; k++) { const th = joints[j] + ((joints[j + 1] - joints[j]) * k) / 4; pts.push(pt(th, j + k / 4)); }
        const rr = r * (1 - 0.08 * j);
        tube(mb, 'interior', P, pts, rr, 10, GLOVE);
        ellPatch(mb, 'interior', P, pts[4], [out, Wu, Wb], [rr * 1.04, rr * 1.04, rr * 1.04], { nu: 10, nv: 5, col: j === 2 ? GLOVE : GLOVE_BACK }); // 마디 (끝은 검정)
      }
    }
    // 엄지: 두 마디 — 손바닥 위 안쪽에서 판 앞쪽으로
    const t0 = at(0.004, 0.026, 0.03), t1 = at(-0.016, 0.03, 0.03), t2 = at(-0.031, 0.026, 0.026);
    limb(mb, P, t0, t1, 0.0125, 0.011, 10, 2, GLOVE);
    limb(mb, P, t1, t2, 0.0108, 0.0098, 10, 2, GLOVE);
  }
}

// 대시보드: 앞유리 밑에서 운전석 쪽으로 오는 탄소 무광 판 (운전석 앞은 살짝 솟은 덮개), 아래 면에 스위치 줄
function dash(mb, hi) {
  const P = PART.interior;
  const nx = hi ? 24 : 12;
  // 단면 (z, y): 앞유리 밑 → 윗면 → 둥근 뒤 끝 → 아래로 (x에 따라 운전석 앞이 2cm 솟음)
  // 앞 끝은 앞유리 아랫단 밑(z −0.48)까지 와서 보닛 쪽 틈을 막음 (앞유리 안쪽에서 1cm 이상 아래)
  const prof = [[-0.48, 0.728], [-0.42, 0.737], [-0.35, 0.744], [-0.28, 0.75], [-0.235, 0.752], [-0.214, 0.742], [-0.206, 0.722], [-0.2, 0.66], [-0.19, 0.58]];
  const hump = (x) => 0.022 * Math.exp(-(((x - CK.x) / 0.16) ** 2)) * 1;
  const rows = [], nrm = [];
  for (let i = 0; i <= nx; i++) {
    const x = -0.62 + (1.24 * i) / nx;
    rows.push(prof.map(([z, y], k) => [x, y + (z > -0.31 && k < 7 ? hump(x) * Math.min(1, (z + 0.31) / 0.05) : 0), z]));
  }
  for (let i = 0; i <= nx; i++) {
    nrm.push(rows[i].map((p, k) => {
      const a = rows[i][Math.max(0, k - 1)], b = rows[i][Math.min(prof.length - 1, k + 1)];
      const t = v3.norm(v3.sub(b, a));
      const ax = v3.norm(v3.sub(rows[Math.min(nx, i + 1)][k], rows[Math.max(0, i - 1)][k]));
      let n = v3.norm(v3.cross(ax, t));
      if (n[1] < 0 && k < 6) n = v3.scale(n, -1);
      if (k >= 6 && n[2] < 0) n = v3.scale(n, -1);
      return n;
    }));
  }
  emitGrid(mb, 'carbonMatte', P, rows, nrm);
  // 양 끝 막음 (문 쪽)
  for (const i of [0, nx]) emitFan(mb, 'carbonMatte', P, rows[i], [i ? 1 : -1, 0, 0]);
  // 스위치 줄 (대시보드 아래 면, 가운데 오른쪽): 검은 판 + 토글 스위치 6개 (끝 색)
  const panelC = [0.06, 0.632, -0.196];
  box(mb, 'interior', P, panelC, [0.26, 0.05, 0.01], undefined, BLACK);
  if (hi) {
    const caps = ['red', 'white', 'white', 'yellow', 'white', 'blue'];
    caps.forEach((c, k) => {
      const x = panelC[0] - 0.1 + k * 0.04;
      tube(mb, 'chrome', P, [[x, 0.632, -0.19], [x, 0.638, -0.172]], 0.0025, 6);
      box(mb, 'interior', P, [x, 0.639, -0.169], [0.007, 0.007, 0.008], undefined, BTN[c]);
    });
  }
  // 가운데 작은 화면 자리 (나중에 게임 내비를 띄울 곳): 운전석 쪽으로 돌린 검은 테 + 유리
  {
    const c = [0.03, 0.748, -0.24], n = v3.norm([-0.3, 0.55, 1]);
    const u = v3.norm(v3.cross([0, 1, 0], n)), v = v3.cross(n, u);
    box(mb, 'interior', P, v3.add(c, v3.scale(n, -0.013)), [0.165, 0.098, 0.026], [u, v, n], BLACK);
    plate(mb, 'projector', P, rrect(0, 0, 0.148, 0.082, 0.005), { o: c, u, v }, 0.0006, { sides: false });
  }
  // 핸들 기둥 (대시보드 속으로)
  lathe(mb, 'interior', P, [[0.028, 0], [0.028, 0.29]], { c: wheelPoint(0, 0, -0.04), ...basisFor(v3.scale(Wb, -1)) }, hi ? 16 : 8, { col: [0.03, 0.031, 0.034] });
}

// 실내 백미러: 앞유리 위쪽에 붙인 넓은 거울. 눈에서 보면 뒤(+z, 살짝 아래)가 비치게 기울임
export function rearMirrorFrame() {
  const C = CK.rearMirror;
  const d = v3.norm(v3.sub(C, CK.eye)), r = v3.norm([0, -0.03, 1]);
  const n = v3.norm(v3.sub(r, d));
  const u = v3.norm(v3.cross([0, 1, 0], n)), v = v3.cross(n, u);
  return { C, n, u, v };
}
function rearMirror(mb) {
  const P = PART.interior;
  const { C, n, u, v } = rearMirrorFrame();
  const [W, H] = CK.rearMirrorSize;
  box(mb, 'interior', P, v3.add(C, v3.scale(n, -0.012)), [W + 0.016, H + 0.016, 0.022], [u, v, n], BLACK);
  const q = (a, b) => v3.add(v3.add(v3.add(C, v3.scale(u, a)), v3.scale(v, b)), v3.scale(n, 0.0004));
  emitQuad(mb, 'mirror', P, q(-W / 2, -H / 2), q(W / 2, -H / 2), q(W / 2, H / 2), q(-W / 2, H / 2), n);
  tube(mb, 'interior', P, [v3.add(v3.add(C, v3.scale(v, H / 2 + 0.004)), v3.scale(n, -0.012)), CK.rearMirrorMount], 0.008, 8, BLACK);
  ellPatch(mb, 'interior', P, CK.rearMirrorMount, [X, [0, 1, 0], [0, 0, 1]], [0.018, 0.006, 0.018], { nu: 10, nv: 4, col: BLACK }); // 유리에 붙는 받침
}

// 운전석 쪽 옆 창 그물 (레이스카 안전 그물): 유리 안쪽 4.5cm, 거울을 보는 선보다 뒤 (z 0.22~0.46)
function windowNet(mb) {
  const P = PART.interior;
  const xg = (y) => -(0.69 - (y - 0.88) * 0.5625 - 0.045); // 유리 안쪽을 따라 (위로 갈수록 안으로)
  const z0 = 0.22, z1 = 0.46, y0 = 0.9, y1 = 1.03, step = 0.05;
  const inside = (z, y) => z >= z0 - 1e-6 && z <= z1 + 1e-6 && y >= y0 - 1e-6 && y <= y1 + 1e-6;
  for (const dir of [1, -1]) {
    for (let c = -0.3; c <= 0.6; c += step) {
      // 선: y − y0 = dir·(z − c)
      const pts = [];
      for (let k = 0; k <= 12; k++) {
        const z = z0 + ((z1 - z0) * k) / 12, y = y0 + dir * (z - c);
        if (inside(z, y)) pts.push([xg(y), y, z]);
      }
      if (pts.length >= 2) tube(mb, 'interior', P, pts, 0.0032, 5, BLACK);
    }
  }
  // 테두리 (위·아래·앞·뒤)
  const frame = [[z0, y0], [z1, y0], [z1, y1], [z0, y1], [z0, y0]].map(([z, y]) => [xg(y), y, z]);
  tube(mb, 'interior', P, smoothPath(frame, 1), 0.006, 6, BLACK);
}

export function addCabin(mb, lod) {
  if (lod < 1) return;
  const hi = lod >= 2;
  steeringWheel(mb, hi);
  hands(mb, hi);
  dash(mb, hi);
  if (hi) { rearMirror(mb); windowNet(mb); }
}
