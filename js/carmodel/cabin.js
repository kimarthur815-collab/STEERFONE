// 운전석 앞쪽 (v0.021, 1인칭용으로 공들임): GT3 느낌 핸들(탄소 판·스웨이드 손잡이·화면·변속 불빛·버튼·다이얼·패들)
// + 핸들을 쥔 장갑(손가락이 손잡이를 감쌈) + 대시보드(탄소 무광, 운전석 앞 덮개) + 스위치 줄 + 기둥 + 실내 백미러
// v0.022 후보 (layout.js WHEELS·MIRRORS): 핸들 A 사각 GT3 · B 둥근 테, 룸미러 A 넓은 진짜 거울 · B 후방 카메라 화면
// 핸들·장갑은 PART.steer (기둥 축으로 같이 돎), 나머지는 실내(PART.interior). 실제 회사 핸들을 베끼지 않음
import { PART } from './partlist.js';
import { COCKPIT as CK, WHEELS, MIRRORS, cabinStyle } from './layout.js';
import { lathe, basisFor, box, plate, tube, emitGrid, emitFan, emitQuad, smoothPath } from './geom.js';
import { v3, roundPoly } from './math.js';
import { driverRig, ellPatch, limb } from './driver.js';
import { slab, loft, knurl, decalQuad, bezel } from './shapes.js';
import { labelUV } from './labels.js';

// 정점 색 (선형)
const SUEDE = [0.036, 0.036, 0.039];
const BLACK = [0.014, 0.014, 0.016];
const GLOVE = [0.016, 0.016, 0.018];
const CUFF = [0.045, 0.045, 0.05];
const ACCENT = [0.55, 0.03, 0.025];
const BTN = { red: [0.6, 0.03, 0.02], yellow: [0.75, 0.5, 0.02], blue: [0.03, 0.15, 0.6], green: [0.04, 0.4, 0.06], white: [0.75, 0.75, 0.72], orange: [0.8, 0.22, 0.02] };
const GLOSS = [0.012, 0.012, 0.014]; // 광택 검정 플라스틱 (단추 테·화면 테)
const RUBBER = [0.014, 0.014, 0.015];
const SUEDE_B = [0.02, 0.02, 0.022], RED_MARK = [0.55, 0.018, 0.016], STITCH = [0.16, 0.16, 0.17];
const WHITE = [0.8, 0.8, 0.78];

// 핸들 면 좌표 (a 오른쪽, b 위, c 운전자 쪽) → 차 좌표
const X = [1, 0, 0];
const Wu = v3.norm(CK.wheelUp), Wb = v3.norm(CK.wheelBack);
export const wheelPoint = (a, b, c) => v3.add(v3.add(v3.add(CK.wheel, v3.scale(X, a)), v3.scale(Wu, b)), v3.scale(Wb, c));
const frameAt = (c) => ({ o: wheelPoint(0, 0, c), u: X, v: Wu });
const F0 = { o: CK.wheel, u: X, v: Wu }; // 핸들 면 (slab 깊이 = c)
// 오른쪽 반 외곽선 (위 가운데 → 아래 가운데) → 전체
const sym = (half) => [...half, ...half.slice(1, -1).reverse().map(([a, b]) => [-a, b])];
const symR = (r) => [...r, ...r.slice(1, -1).reverse()];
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
const THUMB = [[0.004, 0.026, 0.03], [-0.016, 0.03, 0.03], [-0.031, 0.026, 0.026]]; // 엄지 세 점 (바깥·위·운전자 쪽, 손잡이 가운데 기준)
// W: 핸들 후보 (손잡이 자리·굵기). 손바닥·손가락은 손잡이 굵기에 맞춰 가까이/멀리
function hands(mb, hi, W = WHEELS.now) {
  const P = PART.steer;
  const R = driverRig(W);
  const Rf = W.gripR + 0.0092, k = Rf / (0.019 + 0.0092);
  const TH = W.thumb || THUMB;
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
    const pc = at(0.014 * k, -0.002, 0.016 * k);
    ellPatch(mb, 'interior', P, pc, [out, Wu, Wb], [0.03, 0.05, 0.036], { nu: hi ? 20 : 8, nv: hi ? 10 : 5, col: GLOVE });
    if (!hi) continue;
    // 손등 덧댐: 바깥·운전자 쪽 반쪽만 살짝 띄워서
    ellPatch(mb, 'interior', P, pc, [out, Wu, Wb], [0.03, 0.05, 0.036], { nu: 12, nv: 6, th0: -2.1, th1: -0.35, phi: () => [0.55, 2.45], off: 0.0018, col: GLOVE_BACK });
    // 손가락 4개: 마디 셋 (손잡이 둘레를 앞으로 돌아 안쪽까지, 검지가 위)
    for (const [h, r] of [[0.031, 0.0097], [0.011, 0.0099], [-0.009, 0.0094], [-0.027, 0.0085]]) {
      const pt = (th, kk) => v3.add(at(0, h, 0), v3.scale(v3.add(v3.scale(out, Math.cos(th)), v3.scale(front, Math.sin(th))), Rf * (1 - 0.05 * kk)));
      const joints = [-0.12, 0.95, 1.85, 2.6];
      for (let j = 0; j < 3; j++) {
        const pts = [];
        for (let q = 0; q <= 4; q++) { const th = joints[j] + ((joints[j + 1] - joints[j]) * q) / 4; pts.push(pt(th, j + q / 4)); }
        const rr = r * (1 - 0.08 * j);
        tube(mb, 'interior', P, pts, rr, 10, GLOVE);
        ellPatch(mb, 'interior', P, pts[4], [out, Wu, Wb], [rr * 1.04, rr * 1.04, rr * 1.04], { nu: 10, nv: 5, col: j === 2 ? GLOVE : GLOVE_BACK }); // 마디 (끝은 검정)
      }
    }
    // 엄지: 두 마디 — 손바닥 위 안쪽에서 판 앞쪽으로
    const t0 = at(...TH[0]), t1 = at(...TH[1]), t2 = at(...TH[2]);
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
// M.aim: 가운데가 비출 방향 (기본: 바로 뒤 살짝 아래), 'eye' = 화면처럼 눈을 바로 봄
export function rearMirrorFrame(M = MIRRORS.now) {
  const C = M.c;
  const d = v3.norm(v3.sub(C, CK.eye)), r = v3.norm(Array.isArray(M.aim) ? M.aim : [0, -0.03, 1]);
  const n = M.aim === 'eye' ? v3.scale(d, -1) : v3.norm(v3.sub(r, d));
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

// ================= v0.022 핸들 후보 =================
// 단추: 검은 광택 테 + 둥근 색 윗면 (면 c0에서 운전자 쪽으로 솟음)
function btn(mb, P, a, b, c0, r, color, hi) {
  knob(mb, 'btn', P, a, b, c0, [[r * 0.9, 0.0019], [r * 1.17, 0.0019], [r * 1.2, 0]], hi ? 20 : 10, GLOSS);
  knob(mb, 'btn', P, a, b, c0, [[0, 0.0052], [r * 0.72, 0.005], [r * 0.94, 0.0036], [r, 0]], hi ? 20 : 10, BTN[color]);
}
// 핸들 면 글씨 (흰 인쇄): 칸 크기 size (글씨는 칸의 약 40%)
const label = (mb, P, name, a, b, c, size) => decalQuad(mb, P, wheelPoint(a, b, c), X, Wu, size, size, labelUV(name), Wb);
// 다이얼: 짙은 받침 + 톱니 알루미늄 손잡이 + 위 흰 눈금 + 둘레 숫자 눈금(인쇄)
function rotary(mb, P, a, b, cF, r, dial, hi) {
  knob(mb, 'rim', P, a, b, cF - 0.0005, [[r * 1.18, 0.003], [r * 1.18, 0]], hi ? 20 : 10, null);
  knurl(mb, 'alu', P, wheelPoint(a, b, cF + 0.0024), Wb, r, 0.0105, hi ? 28 : 14, { u: X, v: Wu });
  box(mb, 'interior', P, wheelPoint(a, b + r * 0.45, cF + 0.0024 + 0.0108), [0.0017, r * 0.7, 0.0006], [X, Wu, Wb], WHITE);
  decalQuad(mb, P, wheelPoint(a, b, cF + 0.0003), X, Wu, r * 3.7, r * 3.7, labelUV(dial), Wb);
}
const screw = (mb, P, a, b, c0, hi) => knob(mb, 'alu', P, a, b, c0, [[0, 0.0011], [0.0015, 0.001], [0.0021, 0]], hi ? 10 : 6, null);
// 7방향 작은 막대 (메뉴): 알루미늄 고리 + 고무 막대
function funky(mb, P, a, b, cF, hi) {
  knob(mb, 'alu', P, a, b, cF - 0.0005, [[0.0058, 0.0028], [0.0088, 0.0026], [0.0093, 0]], hi ? 18 : 8, null);
  knob(mb, 'rubber', P, a, b, cF, [[0, 0.0098], [0.0044, 0.0096], [0.0054, 0.0072], [0.005, 0]], hi ? 16 : 8, RUBBER);
}
// 화면 테 + 화면 유리 + 변속 불빛 줄 (1인칭에선 fp.js가 face 높이에 글자 화면을 띄움)
function screenAndLeds(mb, P, W, cF, hi) {
  const sc = W.screen, L = W.leds;
  bezel(mb, 'btn', P, rrect(sc.c[0], sc.c[1], sc.w + 0.013, sc.h + 0.013, 0.0065), rrect(sc.c[0], sc.c[1], sc.w + 0.001, sc.h + 0.001, 0.003), F0, cF - 0.001, W.face + 0.0005, { r: 0.0011, col: GLOSS });
  plate(mb, 'projector', P, rrect(sc.c[0], sc.c[1], sc.w + 0.002, sc.h + 0.002, 0.003), frameAt(W.face - 0.0007), 0.0005, { sides: false });
  slab(mb, 'projector', P, rrect(L.c[0], L.c[1], L.w + 0.008, L.h + 0.006, 0.0045, 3), F0, cF - 0.002, W.face - 0.0005, { bf: 0.001, bb: 0.0005, seg: 1 });
  if (hi) for (let k = 0; k < 15; k++) knob(mb, 'projector', P, L.c[0] + (k - 7) * (L.w / 15), L.c[1], W.face - 0.0006, [[0, 0.0005], [0.0026, 0.0004], [0.0031, 0]], 8, null);
}
// 패들 (핸들 뒤): 위 변속(탄소, 손잡이 밖으로 나옴) + 아래 클러치(알루미늄) + 받침
function paddles(mb, P, shift, clutch, cs, cc, hi) {
  for (const s of [-1, 1]) {
    const sh = shift.map(([a, b]) => [s * a, b]), cl = clutch.map(([a, b]) => [s * a, b]);
    slab(mb, 'carbon', P, roundPoly(sh, 0.006, 2), F0, cs, cs + 0.0042, { bf: 0.0012, bb: 0.0012, seg: hi ? 2 : 1 });
    slab(mb, 'alu', P, roundPoly(cl, 0.006, 2), F0, cc, cc + 0.003, { bf: 0.001, bb: 0.001, seg: 1 });
    box(mb, 'rim', P, wheelPoint(s * (shift[0][0] + 0.006), (shift[0][1] + shift[shift.length - 1][1]) / 2, cs + 0.006), [0.012, 0.03, 0.012], [X, Wu, Wb]);
    box(mb, 'rim', P, wheelPoint(s * (clutch[0][0] + 0.006), (clutch[0][1] + clutch[clutch.length - 1][1]) / 2, cc + 0.008), [0.012, 0.026, 0.016], [X, Wu, Wb]);
  }
}
// 탈착 허브 (뒤 가운데): 알루미늄 + 빨간 고리
function hub(mb, c0, hi) {
  const P = PART.steer, fr = { c: wheelPoint(0, 0, c0), ...basisFor(v3.scale(Wb, -1)) };
  lathe(mb, 'alu', P, [[0.036, 0], [0.036, 0.008], [0.03, 0.012], [0.03, 0.034]], fr, hi ? 24 : 12);
  lathe(mb, 'nut', P, [[0.0315, 0.014], [0.0325, 0.016], [0.0325, 0.024], [0.0315, 0.026]], fr, hi ? 24 : 12);
}

// 핸들 A — 사각 GT3: 탄소 몸체(앞 모서리 3.5mm 깎음) 위·아래 귀가 고무 손잡이로 이어지고 그 사이가 손가락 틈
// 큰 화면 위 햇빛 가림, 위 변속 불빛 줄, 양옆 단추 3개씩, 아래 다이얼 4 · 작은 단추 2 · 메뉴 막대, 엄지 휠 2, 패들 4, 나사
function wheelA(mb, hi, W) {
  const P = PART.steer, sg = hi ? 4 : 2, cF = 0.0072;
  const half = [[0, 0.087], [0.088, 0.087], [0.124, 0.083], [0.142, 0.073], [0.148, 0.06], [0.147, 0.05], [0.12, 0.046], [0.107, 0.038], [0.107, -0.056], [0.12, -0.064], [0.147, -0.067], [0.148, -0.08], [0.136, -0.094], [0.1, -0.101], [0, -0.101]];
  const rad = [0, 0.02, 0.012, 0.01, 0.006, 0.004, 0.006, 0.008, 0.008, 0.006, 0.004, 0.006, 0.012, 0.02, 0];
  slab(mb, 'carbon', P, roundPoly(sym(half), symR(rad), sg), F0, -0.009, cF, { bf: 0.0035, bb: 0.002, seg: hi ? 3 : 1 });
  slab(mb, 'carbonMatte', P, rrect(0, -0.008, 0.17, 0.12, 0.016, sg), F0, -0.027, -0.0085, { bf: 0.003, bb: 0.004, seg: hi ? 2 : 1 }); // 뒤 전자 상자
  // 손잡이 (고무): 아래 → 위, 가운데가 살짝 굵고 위가 바깥으로 살짝 기욺
  for (const s of [-1, 1]) {
    const K = hi ? 14 : 6, path = [];
    for (let k = 0; k <= K; k++) { const t = k / K; path.push(wheelPoint(s * (W.grip + 0.004 * (t - 0.5)), -0.09 + 0.17 * t, W.gripC)); }
    loft(mb, 'rubber', P, path, Wb, (t, th) => { const sw = 1 + 0.07 * Math.sin(Math.PI * t) ** 2; return [0.0178 * sw * Math.cos(th), W.gripR * 1.08 * sw * Math.sin(th)]; }, { nTh: hi ? 18 : 10, col: () => RUBBER, capSeg: hi ? 4 : 2 });
  }
  screenAndLeds(mb, P, W, cF, hi);
  // 화면 위 햇빛 가림 (탄소 차양 1.2cm)
  slab(mb, 'carbon', P, roundPoly([[-0.07, 0.0566], [0.07, 0.0566], [0.068, 0.0604], [-0.068, 0.0604]], 0.0015, 1), F0, cF - 0.001, 0.02, { bf: 0.0012, bb: 0.0008, seg: 1 });
  // 단추: 왼쪽 PIT·RADIO·DRINK, 오른쪽 FLASH·LIGHT·WIPER (글씨는 단추 밑)
  const cols = [[-0.083, [['PIT', 'red'], ['RADIO', 'blue'], ['DRINK', 'green']]], [0.083, [['FLASH', 'yellow'], ['LIGHT', 'white'], ['WIPER', 'orange']]]];
  for (const [a, list] of cols) list.forEach(([name, color], i) => {
    const b = 0.044 - i * 0.025;
    btn(mb, P, a, b, cF - 0.0005, 0.0085, color, hi);
    if (hi) label(mb, P, name, a, b - 0.0128, cF + 0.0003, 0.0125);
  });
  // 아래: 다이얼 4 (바깥 TC·BB, 안 ABS·MAP), 작은 단추 N·OK, 가운데 메뉴 막대
  rotary(mb, P, -0.074, -0.062, cF, 0.0115, '@dial12', hi);
  rotary(mb, P, 0.074, -0.062, cF, 0.0115, '@dial12', hi);
  rotary(mb, P, -0.026, -0.073, cF, 0.0102, '@dial8', hi);
  rotary(mb, P, 0.026, -0.073, cF, 0.0102, '@dial8', hi);
  btn(mb, P, -0.034, -0.031, cF - 0.0005, 0.006, 'white', hi);
  btn(mb, P, 0.034, -0.031, cF - 0.0005, 0.006, 'white', hi);
  funky(mb, P, 0, -0.04, cF, hi);
  if (hi) {
    for (const [n, a, b] of [['TC', -0.074, -0.0335], ['BB', 0.074, -0.0335], ['ABS', -0.026, -0.0465], ['MAP', 0.026, -0.0465], ['N', -0.034, -0.0205], ['OK', 0.034, -0.0205], ['MENU', 0, -0.0565]]) label(mb, P, n, a, b, cF + 0.0003, 0.0125);
    // 엄지 휠 (위 안쪽 모서리, 판 앞으로 반쯤 나옴)
    for (const s of [-1, 1]) knurl(mb, 'alu', P, wheelPoint(s * 0.1 - 0.0033, 0.061, cF - 0.0015), X, 0.0085, 0.0066, 20, { u: Wu, v: Wb });
    for (const [a, b] of [[-0.094, 0.079], [0.094, 0.079], [-0.094, -0.091], [0.094, -0.091], [-0.05, -0.094], [0.05, -0.094], [-0.056, -0.006], [0.056, -0.006]]) screw(mb, P, a, b, cF - 0.0003, hi);
  }
  paddles(mb, P, [[0.07, 0.008], [0.168, 0.002], [0.188, 0.014], [0.19, 0.044], [0.178, 0.056], [0.07, 0.052]], [[0.06, -0.03], [0.158, -0.036], [0.172, -0.05], [0.168, -0.07], [0.06, -0.066]], -0.031, -0.0385, hi);
  hub(mb, -0.027, hi);
}

// 핸들 B — 둥근 테: 지름 약 33cm, 아래가 납작한 D자 스웨이드 테(12시 빨간 띠, 안쪽 바느질 선) + 탄소 살 3개 + 가운데 상자
function wheelB(mb, hi, W) {
  const P = PART.steer, sg = hi ? 4 : 2, R = W.rimR, cF = 0.0118;
  const smin = (x, m, k) => { const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (m - x)) / k)); return m + (x - m) * h - k * h * (1 - h); };
  const N = hi ? 120 : 48, path = [];
  for (let i = 0; i < N; i++) {
    const f = (i / N) * Math.PI * 2;
    const a = R * Math.cos(f);
    let b = R * Math.sin(f);
    if (b < 0) b = -smin(-b, 0.118, 0.03);
    else b = smin(b, 0.147, 0.012);
    path.push(wheelPoint(a, b, W.gripC));
  }
  const col = (t, th) => {
    const f = t * Math.PI * 2;
    if (Math.abs(f - Math.PI / 2) < 0.075) return RED_MARK;
    if (Math.abs(th - Math.PI / 4) < 0.1) return STITCH;
    return SUEDE_B;
  };
  loft(mb, 'suede', P, path, Wb, (t, th) => [0.0152 * Math.cos(th), 0.0136 * Math.sin(th)], { nTh: hi ? 24 : 12, closed: true, col });
  // 살: 양옆(3·9시, 손 밑) + 아래(6시). 테 가운데 높이까지
  for (const s of [-1, 1]) slab(mb, 'carbon', P, roundPoly([[0.086, 0.012], [0.142, 0.007], [0.142, -0.019], [0.086, -0.034]].map(([a, b]) => [s * a, b]), 0.005, 2), F0, 0.0, 0.0112, { bf: 0.0025, bb: 0.0015, seg: hi ? 2 : 1 });
  slab(mb, 'carbon', P, roundPoly([[-0.028, -0.07], [0.028, -0.07], [0.02, -0.122], [-0.02, -0.122]], 0.005, 2), F0, 0.0, 0.0112, { bf: 0.0025, bb: 0.0015, seg: hi ? 2 : 1 });
  // 가운데 상자
  const boxP = [[-0.09, 0.048], [-0.072, 0.06], [0.072, 0.06], [0.09, 0.048], [0.09, -0.05], [0.07, -0.08], [-0.07, -0.08], [-0.09, -0.05]];
  slab(mb, 'carbon', P, roundPoly(boxP, 0.012, sg), F0, -0.012, cF, { bf: 0.0035, bb: 0.003, seg: hi ? 3 : 1 });
  slab(mb, 'carbonMatte', P, rrect(0, -0.01, 0.15, 0.11, 0.015, sg), F0, -0.026, -0.0115, { bf: 0.003, bb: 0.004, seg: hi ? 2 : 1 }); // 뒤 전자 상자
  screenAndLeds(mb, P, W, cF, hi);
  // 단추 (화면 양옆 둘씩): 왼쪽 PIT·RADIO, 오른쪽 FLASH·LIGHT
  for (const [a, b, n, c] of [[-0.072, 0.026, 'PIT', 'red'], [-0.072, 0.0, 'RADIO', 'blue'], [0.072, 0.026, 'FLASH', 'yellow'], [0.072, 0.0, 'LIGHT', 'white']]) {
    btn(mb, P, a, b, cF - 0.0005, 0.0076, c, hi);
    if (hi) label(mb, P, n, a, b - 0.0118, cF + 0.0003, 0.0115);
  }
  rotary(mb, P, -0.05, -0.055, cF, 0.0102, '@dial12', hi);
  rotary(mb, P, 0.05, -0.055, cF, 0.0102, '@dial12', hi);
  btn(mb, P, -0.017, -0.062, cF - 0.0005, 0.0055, 'white', hi);
  btn(mb, P, 0.017, -0.062, cF - 0.0005, 0.0055, 'white', hi);
  funky(mb, P, 0, -0.038, cF, hi);
  if (hi) {
    for (const [n, a, b] of [['TC', -0.05, -0.0312], ['BB', 0.05, -0.0312], ['N', -0.017, -0.0718], ['OK', 0.017, -0.0718]]) label(mb, P, n, a, b, cF + 0.0003, 0.0115);
    for (const [a, b] of [[-0.079, 0.048], [0.079, 0.048], [-0.079, -0.046], [0.079, -0.046], [-0.058, -0.071], [0.058, -0.071]]) screw(mb, P, a, b, cF - 0.0003, hi);
  }
  paddles(mb, P, [[0.08, 0.004], [0.175, 0.0], [0.196, 0.014], [0.198, 0.048], [0.186, 0.06], [0.08, 0.05]], [[0.07, -0.03], [0.16, -0.034], [0.172, -0.048], [0.166, -0.066], [0.07, -0.062]], -0.03, -0.037, hi);
  hub(mb, -0.026, hi);
}

// ================= v0.022 룸미러 후보 =================
// 거울·화면 면: 눈에서 보면 뒤(+z, 살짝 아래)가 비치게 기울임 (가운데 C, 법선 n = 운전자 쪽, u 오른쪽, v 위)
export const mirrorFrame = (M) => rearMirrorFrame(M);
export const pill = (w, h, seg) => rrect(0, 0, w, h, h * 0.48, seg);
// 받침: 거울 위 뒤쪽 공 이음(알루미늄) → 짧은 대 + 빨간 고리 → 앞유리에 붙은 받침
function mirrorStalk(mb, P, C, n, u, v, H, mount, hi) {
  const top = v3.add(v3.add(C, v3.scale(v, H / 2 + 0.003)), v3.scale(n, -0.014));
  ellPatch(mb, 'alu', P, top, [u, v, n], [0.0085, 0.0085, 0.0085], { nu: hi ? 14 : 8, nv: hi ? 7 : 4 });
  tube(mb, 'carbonMatte', P, [top, mount], 0.0062, 10);
  const mid = v3.lerp(top, mount, 0.45), d = v3.norm(v3.sub(mount, top));
  lathe(mb, 'nut', P, [[0.0072, 0], [0.0076, 0.001], [0.0076, 0.007], [0.0072, 0.008]], { c: mid, ...basisFor(d) }, 14);
  ellPatch(mb, 'interior', P, mount, [X, [0, 1, 0], [0, 0, 1]], [0.022, 0.006, 0.026], { nu: 12, nv: 4, col: BLACK });
}
// A: 넓은 볼록 거울 — 끝이 둥근 탄소 몸통 + 검은 테 + 거울 면 (1인칭에선 fp.js 반사 면이 덮음)
function mirrorA(mb, M, hi) {
  const P = PART.interior, { C, n, u, v } = mirrorFrame(M), [Wd, H] = M.size, Fm = { o: C, u, v };
  slab(mb, 'carbon', P, pill(Wd + 0.014, H + 0.014, 6), Fm, -0.026, -0.0008, { bf: 0.001, bb: 0.011, seg: hi ? 3 : 2 });
  bezel(mb, 'btn', P, pill(Wd + 0.012, H + 0.012, 6), pill(Wd + 0.0005, H + 0.0005, 6), Fm, -0.003, 0.0024, { r: 0.0012, col: GLOSS });
  plate(mb, 'mirror', P, pill(Wd + 0.002, H + 0.002, 6), { o: v3.add(C, v3.scale(n, -0.0006)), u, v }, 0.0006, { sides: false });
  mirrorStalk(mb, P, C, n, u, v, H, M.mount, hi);
}
// B: 후방 카메라 화면 — 무광 몸통 + 광택 테 + 어두운 화면 유리 + 위 햇빛 가림 + 양 끝 알림 불빛 자리
function mirrorB(mb, M, hi) {
  const P = PART.interior, { C, n, u, v } = mirrorFrame(M), [Wd, H] = M.size, Fm = { o: C, u, v };
  slab(mb, 'carbonMatte', P, rrect(0, 0, Wd + 0.02, H + 0.02, 0.009, 4), Fm, -0.024, -0.0008, { bf: 0.001, bb: 0.007, seg: hi ? 3 : 2 });
  bezel(mb, 'btn', P, rrect(0, 0, Wd + 0.018, H + 0.018, 0.008, 4), rrect(0, 0, Wd + 0.0005, H + 0.0005, 0.0025, 4), Fm, -0.003, 0.0026, { r: 0.0012, col: GLOSS });
  plate(mb, 'projector', P, rrect(0, 0, Wd + 0.002, H + 0.002, 0.0025), { o: v3.add(C, v3.scale(n, -0.0006)), u, v }, 0.0006, { sides: false });
  const hood = { o: v3.add(C, v3.scale(v, H / 2 + 0.0106)), u, v: n }; // 판 법선 = u × n = 아래
  slab(mb, 'carbonMatte', P, roundPoly([[-Wd / 2 - 0.01, -0.004], [Wd / 2 + 0.01, -0.004], [Wd / 2 + 0.005, 0.018], [-Wd / 2 - 0.005, 0.018]], 0.004, 2), hood, 0, 0.0022, { bf: 0.0008, bb: 0.0008, seg: 1 });
  mirrorStalk(mb, P, C, n, u, v, H, M.mount, hi);
}
// B 카메라: 뒤 데크(날개 밑) 가운데 작은 통 + 뒤를 보는 렌즈 (트렁크 부품)
function camPod(mb, M, hi) {
  const P = PART.trunk, [, y, z] = M.cam.pos;
  const prof = roundPoly([[z - 0.135, 0.9], [z - 0.07, 0.95], [z - 0.02, y + 0.022], [z + 0.002, y + 0.022], [z + 0.004, 0.9]], [0.02, 0.03, 0.012, 0.006, 0.004], 3);
  slab(mb, 'carbonMatte', P, prof, { o: [0.032, 0, 0], u: [0, 0, 1], v: [0, 1, 0] }, 0, 0.064, { bf: 0.006, bb: 0.006, seg: hi ? 2 : 1 });
  const fr = { c: [0, y, z + 0.003], ...basisFor([0, 0, 1]) };
  lathe(mb, 'alu', P, [[0.0125, 0], [0.0125, 0.003], [0.011, 0.004]], fr, 16);
  lathe(mb, 'projector', P, [[0, 0.0042], [0.0072, 0.004], [0.011, 0.0032]], fr, 16);
}

// style: layout.js cabinStyle() 결과 (없으면 v0.021 그대로)
export function addCabin(mb, lod, style = null) {
  if (lod < 1) return;
  const st = style || cabinStyle();
  const hi = lod >= 2;
  if (st.wheel === 'a') wheelA(mb, hi, st.W);
  else if (st.wheel === 'b') wheelB(mb, hi, st.W);
  else steeringWheel(mb, hi);
  hands(mb, hi, st.W);
  dash(mb, hi);
  if (st.mirror === 'b') camPod(mb, st.M, hi);
  if (hi) {
    if (st.mirror === 'a') mirrorA(mb, st.M, hi);
    else if (st.mirror === 'b') mirrorB(mb, st.M, hi);
    else rearMirror(mb);
    windowNet(mb);
  }
}
