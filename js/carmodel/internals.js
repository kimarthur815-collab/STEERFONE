// 부품이 떨어진 자리 속 (v0.038 사용자 요청 "부품이 떨어질 때 안에가 너무 비어보여" — 공들여서)
//   보닛 밑 엔진룸: 앞 엔진 V8 (오일 팬·블록·45° 두 줄 실린더·빨간 헤드 덮개·탄소 흡기 통·공기 관·에어박스·앞 풀리·발전기),
//     배기 다기관(→ 문턱 밑 관 → 뒷바퀴 앞 옆 배기구), 라디에이터·옆 쿨러·냉각 호스, 코일오버(서스펜션 탑), 바퀴집 안벽, 방화벽·바닥판, 배터리, 조향 랙
//   앞뒤 범퍼 뒤: 알루미늄 충격 빔·크래시 박스, 빨간 견인 띠
//   바퀴 자리: 허브·업라이트·위아래 A암·타이로드(앞)·드라이브 샤프트(뒤, 등속 조인트 고무)
//   트렁크 속: 뒤 격벽·바닥판·전자 장비 상자·기어 오일 쿨러와 팬 / 격벽 앞: 연료 탱크·트랜스액슬
//   문지방, 미러 받침(문), 윙 받침(트렁크). 문·보닛·트렁크·범퍼 둘레 벽과 등 자리 속은 features.js 주머니(pocket)로 몸통에 남김
// 부품이 붙어 있을 땐 몸통 안이라 안 보임: 몸통 겉면보다 안쪽 (tests/carmodel.test.mjs가 점마다 확인)
import { PART } from './partlist.js';
import { CAR_DIM as D } from './layout.js';
import { lathe, box, plate, tube, smoothPath } from './geom.js';
import { v3 } from './math.js';

// 색 (interior·rubber 재질은 정점 색)
const C = {
  block: [0.15, 0.155, 0.16], head: [0.5, 0.05, 0.045], dark: [0.045, 0.045, 0.05], carbon: [0.06, 0.06, 0.065],
  spring: [0.85, 0.6, 0.07], hose: [0.1, 0.28, 0.72], boot: [0.035, 0.035, 0.04], strap: [0.82, 0.08, 0.05], lid: [0.6, 0.06, 0.05],
};

// 등급별: rich 자세히(감긴 스프링·다기관 넷·점화 코일), rear 뒤쪽(트렁크·뒤 서스펜션·연료 탱크 — 1인칭 내 차는 안에서 안 보여서 뺌),
//   pipes 관(A암·배기·호스·드라이브 샤프트 — 멀리 보는 low는 뺌)
const LV = {
  high: { rich: true, rear: true, pipes: true }, mid: { rich: false, rear: true, pipes: true },
  low: { rich: false, rear: true, pipes: false }, fp: { rich: false, rear: false, pipes: true },
};
// 몸통 윗면 y (몸통 구간 z, 가로 x) — details.js topY와 같음 (서로 부르지 않게 따로)
function topY(S, z, x) {
  let lo = 0, hi = 4.5;
  const p = [0, 0];
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    S.sec(z, m, p);
    if (p[0] < x) lo = m; else hi = m;
  }
  S.sec(z, (lo + hi) / 2, p);
  return p[1];
}

// 기울어진 상자: 가운데 c, 크기 s, 위쪽 축을 z축 둘레로 a만큼 (+ = 바깥(+x)으로) 눕힘
function tiltBox(mb, mat, part, c, s, a, col) {
  const ca = Math.cos(a), sa = Math.sin(a);
  box(mb, mat, part, c, s, [[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]], col);
}

// 코일오버: 아래 a → 위 b (알루미늄 몸통 + 크롬 막대 + 노란 스프링 + 검은 위 받침)
function coilover(mb, a, b, rich) {
  const P = PART.body, ax = v3.norm(v3.sub(b, a)), L = v3.len(v3.sub(b, a));
  const at = (k) => v3.add(a, v3.scale(ax, L * k));
  tube(mb, 'alu', P, [a, at(0.58)], 0.022, rich ? 10 : 6);
  tube(mb, 'chrome', P, [at(0.55), b], 0.009, 6);
  lathe(mb, 'black', P, [[0.0, 0.0], [0.045, 0.0], [0.045, 0.018], [0.0, 0.018]], { c: v3.add(b, v3.scale(ax, -0.012)), ax, ...frameFor(ax) }, rich ? 14 : 8, { smooth: false });
  // 스프링 (6번 감김) — 자세히: 감긴 관, 아니면 통
  const fr = frameFor(ax);
  if (rich) {
    const pts = [], turns = 6, n = turns * 12;
    for (let i = 0; i <= n; i++) {
      const k = i / n, th = k * turns * Math.PI * 2, c = at(0.3 + 0.55 * k);
      pts.push(v3.add(c, v3.add(v3.scale(fr.u, Math.cos(th) * 0.052), v3.scale(fr.v, Math.sin(th) * 0.052))));
    }
    tube(mb, 'interior', P, pts, 0.008, 5, C.spring);
  } else lathe(mb, 'interior', P, [[0.056, L * 0.3], [0.056, L * 0.85]], { c: a, ax, ...fr }, 8, { col: C.spring });
}
function frameFor(ax) {
  const t = Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = v3.norm(v3.cross(t, ax));
  return { u, v: v3.cross(ax, u) };
}

// 바퀴집 안감: 몸통의 네모난 바퀴집(안벽 x 0.57·천장 약 0.71) 안에 둥근 검은 안감 (바퀴 쪽·바깥 쪽 두 면). prof = [[반지름, 바퀴 가운데에서 x 거리]...]
function wheelhouse(mb, zA, prof, rich, both = true) {
  const P = PART.body, c = [D.trackF, D.wheelR, zA];
  const fr = { c, ax: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] };
  const th0 = -0.4, th1 = Math.PI + 0.4, sg = rich ? 22 : 10;
  lathe(mb, 'black', P, prof, fr, sg, { th0, th1, flip: true });
  if (both) lathe(mb, 'black', P, prof, fr, sg, { th0, th1 }); // 바깥 면 (엔진룸·트렁크 쪽에서 보임)
}

// 바퀴 자리: 업라이트·허브(앞은 조향 뼈)·위아래 A암
function corner(mb, zA, front, rich, pipes) {
  const hub = front ? PART.hub_fr : PART.body, P = PART.body, y = D.wheelR, sg = rich ? 8 : 5;
  box(mb, 'housing', hub, [0.69, y, zA], [0.04, 0.34, 0.09]);
  const prof = rich ? [[0.0, 0.0], [0.078, 0.0], [0.078, 0.022], [0.046, 0.028], [0.032, 0.03], [0.03, 0.085], [0.0, 0.085]] : [[0.0, 0.0], [0.078, 0.0], [0.078, 0.025], [0.03, 0.03], [0.03, 0.085]];
  lathe(mb, 'housing', hub, prof, { c: [0.71, y, zA], ax: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] }, rich ? 20 : 8, { smooth: false });
  if (!pipes) return;
  const arm = (o, inA, inB) => { tube(mb, 'black', P, [o, inA], 0.012, sg); tube(mb, 'black', P, [o, inB], 0.012, sg); };
  arm([0.68, 0.17, zA], [0.3, 0.16, zA - 0.18], [0.3, 0.16, zA + 0.18]); // 아래 A암
  arm([0.66, 0.5, zA], [0.4, 0.5, zA - 0.14], [0.4, 0.5, zA + 0.14]); // 위 A암
}

// 오른쪽 절반 (거울로 왼쪽까지)
export function internalsHalf(mb, S, level) {
  const { rich, rear, pipes } = LV[level] || LV.mid, P = PART.body;
  // 바퀴집 안감: 안쪽 끝은 몸통 바퀴집 벽(x 0.57), 앞은 보닛·펜더 사이 골 밑으로 낮게
  wheelhouse(mb, D.axleF, [[0.32, -0.23], [0.32, -0.2], [0.39, -0.1], [0.405, 0.13]], rich);
  if (rear) wheelhouse(mb, D.axleR, [[0.36, -0.23], [0.4, -0.06], [0.405, 0.13]], rich, rich);
  corner(mb, D.axleF, true, rich, pipes);
  if (rear) corner(mb, D.axleR, false, rich, pipes);
  coilover(mb, [0.58, 0.2, D.axleF + 0.03], [0.5, 0.62, D.axleF - 0.02], rich);
  if (rear) coilover(mb, [0.58, 0.2, D.axleR + 0.04], [0.55, 0.64, D.axleR + 0.07], rich);
  // 앞 타이로드 (랙 → 업라이트), 뒤 드라이브 샤프트 (트랜스액슬 → 허브, 양 끝 고무 주름)
  if (pipes) tube(mb, 'alu', P, [[0.27, 0.155, D.axleF + 0.15], [0.67, 0.2, D.axleF + 0.12]], 0.01, 5);
  if (pipes && rear) {
    tube(mb, 'alu', P, [[0.15, 0.3, D.axleR], [0.69, D.wheelR, D.axleR]], 0.018, rich ? 10 : 6);
    if (rich) for (const x of [0.2, 0.62]) lathe(mb, 'rubber', P, [[0.026, -0.04], [0.04, -0.02], [0.03, 0.0], [0.04, 0.02], [0.026, 0.04]], { c: [x, 0.3 + (x - 0.15) * 0.0556, D.axleR], ax: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] }, 14, { col: C.boot });
  }
  // 크래시 박스 (충격 빔 → 몸통)
  box(mb, 'housing', P, [0.42, 0.32, -1.9], [0.09, 0.1, 0.24]);
  if (rear) box(mb, 'housing', P, [0.42, 0.42, 2.0], [0.09, 0.1, 0.24]);
  // 옆 쿨러 (앞 범퍼 옆 공기 구멍 뒤)
  box(mb, 'mesh', P, [0.56, 0.31, -1.8], [0.2, 0.2, 0.035], [[0.94, 0, -0.34], [0, 1, 0], [0.34, 0, 0.94]]);
  // 배기: 다기관(실린더 줄 옆에서 아래로 모임) → 바닥 밑 관 → 뒤 가운데 배기구 (details.js 배기구 안쪽 끝, v0.052)
  const nP = rich ? 4 : 2, col = [0.34, 0.16, -0.8];
  if (pipes) {
    for (let k = 0; k < nP; k++) {
      const z = -1.36 + (k + 0.5) * (0.5 / nP);
      tube(mb, 'exhaust', P, smoothPath([[0.22, 0.43, z], [0.3, 0.36, z + 0.02], [0.33, 0.24, z + 0.12], col], rich ? 3 : 2), 0.017, rich ? 7 : 5);
    }
    // (v0.052 배기구가 뒤 가운데로: 바닥 밑을 지나 디퓨저 위로 올라감)
    if (rear) tube(mb, 'exhaust', P, smoothPath([col, [0.5, 0.13, -0.5], [0.42, 0.12, 0.3], [0.3, 0.15, 1.25], [0.2, 0.3, 1.95], [0.17, 0.38, 2.12]], rich ? 4 : 2), 0.03, rich ? 12 : 6);
  }
  // 문지방 (실내 바닥 끝 → 문 자리 아래 벽, 배기관은 그 바깥 밑으로)
  box(mb, 'carbonMatte', P, [0.67, 0.14, 0.05], [0.1, 0.06, 1.28]);
  // 미러 받침 (문에 남음): 미러가 떨어지면 검은 받침과 볼트 자리
  {
    const mz = -0.17, base = [S.K.x4(mz) - 0.005, S.K.y4(mz) + 0.004, mz];
    box(mb, 'black', PART.door_r, base, [0.03, 0.022, 0.05]);
  }
  // 윙 받침 (트렁크 위, 거위목 받침 자리)
  if (rear) {
    const yt = topY(S, 1.99, 0.325);
    box(mb, 'alu', PART.trunk, [0.325, yt - 0.003, 1.99], [0.028, 0.018, 0.15]);
  }
}

// 가운데 하나뿐인 것
export function internalsCenter(mb, S, level) {
  const { rich, rear, pipes } = LV[level] || LV.mid, P = PART.body;
  const seg = rich ? 20 : 8;
  // 엔진룸 바닥판·방화벽 (몸통 바퀴집 벽 x ±0.57 사이, 대시보드 밑 선반 바로 앞)
  box(mb, 'carbonMatte', P, [0, 0.125, -1.355], [1.12, 0.012, 1.19]);
  box(mb, 'carbonMatte', P, [0, 0.125, 1.275], [0.9, 0.014, 0.65]); // (뒤쪽은 바닥이 좁아짐)
  box(mb, 'carbonMatte', P, [0, 0.405, -0.765], [1.12, 0.57, 0.012]);
  // 엔진 V8 (앞 차축 바로 뒤): 오일 팬·블록·두 줄 실린더(45°)·빨간 헤드 덮개
  const ez = -1.12;
  box(mb, 'interior', P, [0, 0.245, ez], [0.34, 0.12, 0.58], undefined, C.block);
  box(mb, 'interior', P, [0, 0.36, ez], [0.42, 0.13, 0.62], undefined, C.block);
  for (const s of [-1, 1]) {
    const a = (s * Math.PI) / 6, up = [Math.sin(a), Math.cos(a), 0];
    const c0 = [s * 0.12, 0.47, ez];
    tiltBox(mb, 'interior', P, c0, [0.16, 0.2, 0.6], a, C.block);
    tiltBox(mb, 'interior', P, v3.add(c0, v3.scale(up, 0.115)), [0.15, 0.035, 0.57], a, C.head);
    if (rich) for (let k = 0; k < 4; k++) { // 점화 코일 (덮개 위 검은 작은 통)
      const p = v3.add(v3.add(c0, v3.scale(up, 0.14)), [0, 0, ez - 0.2 + k * 0.135 - ez]);
      lathe(mb, 'interior', P, [[0.0, 0.0], [0.018, 0.0], [0.018, 0.03], [0.0, 0.03]], { c: p, ax: up, ...frameFor(up) }, 8, { smooth: false, col: C.dark });
    }
  }
  // 흡기: 탄소 흡기 통(두 줄 사이) → 스로틀 → 공기 관 → 에어박스 (라디에이터 위 뒤)
  box(mb, 'carbonMatte', P, [0, 0.59, ez + 0.02], [0.2, 0.07, 0.5]);
  tube(mb, 'carbon', P, smoothPath([[0, 0.59, ez - 0.24], [0, 0.585, -1.42], [0, 0.55, -1.56], [0, 0.5, -1.64]], rich ? 4 : 2), 0.048, rich ? 16 : 7);
  box(mb, 'carbonMatte', P, [0, 0.48, -1.69], [0.32, 0.1, 0.12]);
  // 앞: 타이밍 덮개 + 풀리 셋 + 발전기
  box(mb, 'interior', P, [0, 0.38, ez - 0.328], [0.36, 0.26, 0.035], undefined, C.dark);
  const pz = { ax: [0, 0, -1], u: [1, 0, 0], v: [0, 1, 0] };
  for (const [x, y, r] of [[0, 0.25, 0.07], [0.1, 0.34, 0.05], [-0.1, 0.42, 0.045]]) lathe(mb, 'alu', P, rich ? [[0.0, 0.0], [r, 0.0], [r, 0.03], [r * 0.4, 0.034], [0.0, 0.034]] : [[r, 0.0], [r, 0.03], [0.0, 0.032]], { c: [x, y, ez - 0.346], ...pz }, seg, { smooth: false });
  lathe(mb, 'alu', P, [[0.0, -0.06], [0.05, -0.06], [0.05, 0.05], [0.0, 0.05]], { c: [0.19, 0.5, ez - 0.24], ...pz }, seg, { smooth: false });
  // 라디에이터 (뒤로 20° 누움) + 양 끝 통 + 냉각 호스 (파란 실리콘)
  {
    const v = [0, Math.cos(0.35), Math.sin(0.35)], o = [0, 0.36, -1.86];
    plate(mb, 'mesh', P, [[-0.45, -0.17], [0.45, -0.17], [0.45, 0.17], [-0.45, 0.17]], { o, u: [1, 0, 0], v }, 0.05, { uvScale: 6 });
    for (const s of [-1, 1]) box(mb, 'alu', P, v3.add(o, [s * 0.47, 0, 0.02]), [0.04, 0.36, 0.06], [[1, 0, 0], v, v3.cross([1, 0, 0], v)]);
    if (pipes) {
      tube(mb, 'rubber', P, smoothPath([[0.38, 0.5, -1.76], [0.3, 0.52, -1.6], [0.12, 0.5, -1.47]], rich ? 4 : 2), 0.022, rich ? 10 : 5, C.hose);
      tube(mb, 'rubber', P, smoothPath([[-0.38, 0.22, -1.86], [-0.3, 0.2, -1.7], [-0.1, 0.25, -1.47]], rich ? 4 : 2), 0.022, rich ? 10 : 5, C.hose);
    }
  }
  // 배터리 (방화벽 앞 오른쪽): 검은 통 + 빨간 + 단자 덮개
  box(mb, 'interior', P, [0.36, 0.44, -0.86], [0.2, 0.15, 0.13], undefined, C.dark);
  box(mb, 'interior', P, [0.42, 0.525, -0.86], [0.04, 0.02, 0.04], undefined, C.lid);
  // 조향 랙
  if (pipes) tube(mb, 'alu', P, [[-0.27, 0.155, D.axleF + 0.15], [0.27, 0.155, D.axleF + 0.15]], 0.02, rich ? 12 : 6); // (오일 팬 밑)
  // 앞·뒤 충격 빔 + 빨간 견인 띠
  box(mb, 'housing', P, [0, 0.32, -2.03], [0.96, 0.1, 0.05]);
  box(mb, 'interior', P, [0.3, 0.25, -2.058], [0.035, 0.1, 0.008], undefined, C.strap);
  if (!rear) return;
  box(mb, 'housing', P, [0, 0.42, 2.11], [0.96, 0.1, 0.05]);
  // 격벽 앞: 연료 탱크(검은 통 + 알루미늄 띠) · 트랜스액슬 (뒤 차축 가운데)
  box(mb, 'interior', P, [0, 0.27, 1.08], [0.8, 0.32, 0.34], undefined, C.dark);
  for (const x of [-0.25, 0.25]) box(mb, 'alu', P, [x, 0.27, 1.08], [0.04, 0.33, 0.35]);
  box(mb, 'housing', P, [0, 0.3, D.axleR + 0.02], [0.3, 0.22, 0.26]);
  // 트렁크: 뒤 격벽(뒷유리 아래 끝 바로 뒤) · 바닥판 · 전자 장비 상자 · 기어 오일 쿨러 + 팬
  box(mb, 'carbonMatte', P, [0, 0.55, 1.6], [1.12, 0.7, 0.012]); // (양 끝은 몸통 뒤 바퀴집 벽 x 0.57에 닿음)
  box(mb, 'carbonMatte', P, [0, 0.36, 1.86], [1.12, 0.012, 0.52]);
  box(mb, 'interior', P, [-0.3, 0.43, 1.8], [0.28, 0.12, 0.2], undefined, C.dark);
  box(mb, 'interior', P, [-0.3, 0.495, 1.8], [0.2, 0.01, 0.14], undefined, C.lid);
  {
    const v = [0, Math.cos(0.6), -Math.sin(0.6)], o = [0.25, 0.52, 1.84];
    plate(mb, 'mesh', P, [[-0.15, -0.09], [0.15, -0.09], [0.15, 0.09], [-0.15, 0.09]], { o, u: [1, 0, 0], v }, 0.035, { uvScale: 6 });
    const n = v3.cross([1, 0, 0], v);
    lathe(mb, 'black', P, [[0.0, 0.0], [0.08, 0.0], [0.08, 0.025], [0.0, 0.025]], { c: v3.add(o, v3.scale(n, 0.035)), ax: n, ...frameFor(n) }, seg, { smooth: false });
  }
}

// 뚫려 보이던 자리 채우기 (v0.130 사용자 요청 "차 부서질 때 투명한 부분 안 나오게 … 부품이나 다른 거 좀 넣어서"): 다 몸통 안쪽이라 붙어 있을 땐 안 보임
//   실내 바닥·가운데 터널, 문 안쪽 충격 흡수판, 조수석 자리 장비 통, 앞 범퍼 옆 공기 통로, 뒤 범퍼 옆 소음기, 뒤 바닥 밑 덮개
// side: 오른쪽 절반(거울로 왼쪽까지) / 아니면 가운데 하나뿐인 것
export function internalsFill(mb, level, side) {
  const { rich, rear } = LV[level] || LV.mid, P = PART.body, sg = rich ? 16 : 8;
  if (!rear) return; // (1인칭 내 차는 안에서 봐서 뺌)
  if (side) {
    // 문 안쪽: 벌집 충격 흡수판 (검은 판 + 알루미늄 띠 둘)
    box(mb, 'carbonMatte', P, [0.665, 0.29, 0.05], [0.03, 0.25, 1.2]);
    for (const y of [0.235, 0.345]) box(mb, 'alu', P, [0.682, y, 0.05], [0.006, 0.018, 1.1]);
    for (const z of [-0.35, 0.05, 0.45]) box(mb, 'interior', P, [0.683, 0.29, z], [0.006, 0.07, 0.16], undefined, C.strap);
    // 앞 범퍼 옆: 브레이크 식히는 공기 통로
    box(mb, 'carbonMatte', P, [0.665, 0.34, -1.71], [0.2, 0.32, 0.2]);
    box(mb, 'mesh', P, [0.665, 0.34, -1.815], [0.15, 0.22, 0.01]);
    // 뒤 범퍼 옆: 검은 벽 + 소음기 통 + 띠
    box(mb, 'carbonMatte', P, [0.69, 0.5, 1.86], [0.26, 0.52, 0.05]);
    const fr = { c: [0.67, 0.42, 1.96], ax: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] };
    lathe(mb, 'housing', P, [[0.0, -0.13], [0.07, -0.12], [0.08, -0.1], [0.08, 0.2], [0.07, 0.22], [0.0, 0.23]], fr, sg, { smooth: false });
    for (const y of [-0.04, 0.13]) lathe(mb, 'black', P, [[0.084, y], [0.084, y + 0.025]], fr, sg);
    return;
  }
  // 실내: 바닥판 · 가운데 터널 · 조수석 자리 장비 통(뚜껑 + 손잡이 띠)
  box(mb, 'carbonMatte', P, [0, 0.125, 0.095], [1.3, 0.014, 1.71]);
  box(mb, 'carbonMatte', P, [0, 0.125, 1.275], [0.9, 0.014, 0.65]); // (뒤쪽은 바닥이 좁아짐)
  box(mb, 'carbonMatte', P, [0, 0.2, 0.1], [0.16, 0.15, 1.6]);
  box(mb, 'interior', P, [0.36, 0.29, 0.42], [0.42, 0.3, 0.5], undefined, C.dark);
  box(mb, 'alu', P, [0.36, 0.448, 0.42], [0.43, 0.016, 0.51]);
  for (const x of [0.24, 0.48]) box(mb, 'interior', P, [x, 0.3, 0.42], [0.03, 0.31, 0.52], undefined, C.strap);
  // 뒤 바닥 밑: 트렁크 바닥판과 길 사이
  box(mb, 'black', P, [0, 0.285, 1.83], [1.1, 0.13, 0.4]);
}
