// 몸통 위 구멍·유리·등·패널 (2D 거리 함수, 안 = 음수). 오른쪽 절반 기준 — 왼쪽은 거울
// kind: 'hole' 구멍 | 'mat' 다른 재질로 | 'panel' 같은 페인트지만 다른 부품 (line: 틈 선을 그림)
// gate(q): 이 기능이 해당하는 곳 (경계로 쓰지 않음), pocket: 구멍·렌즈 뒤 벽·바닥, edge: 테두리까지 거리를 정점에 (유리 가장자리 검은 띠)
// 앞에 있는 것이 먼저 (겹치면 앞 것). q = { x, y, z, t, w }
import { sdPoly, roundPoly, smax, smooth } from './math.js';
import { CAR_DIM as D } from './layout.js';

// 앞범퍼·뒷범퍼 경계 z (위쪽 가운데는 보닛·트렁크 앞뒤 끝, 옆은 바퀴 구멍 바로 앞·뒤)
export const bumperFz = (x) => -1.84 + 0.25 * smooth(0.3, 0.97, x);
export const bumperRz = (x) => 2.14 - 0.3 * smooth(0.3, 0.97, x);
export const doorFz = (y) => D.doorF + 0.03 * (y - 0.2);
export const doorRz = (y) => D.doorR - 0.06 * (y - 0.2);

const poly = (pts, r, seg = 4) => roundPoly(pts, r, seg);

export function makeFeatures(S) {
  const K = S.K;
  const mid = (q) => q.w > 2 && q.w < 3; // 몸통 구간 (코·꼬리 말고)
  const xHood = (z) => (K.x2(z) + K.x3(z)) / 2 + 0.005;

  // 앞모양 (앞에서 본 x, y)
  const GRILLE = poly([[-0.05, 0.36], [0.35, 0.36], [0.42, 0.3], [0.44, 0.165], [-0.05, 0.165]], 0.035);
  const INTAKE = poly([[0.53, 0.33], [0.69, 0.31], [0.8, 0.245], [0.81, 0.15], [0.53, 0.15]], 0.025);
  const HEAD = poly([[0.4, 0.57], [0.55, 0.62], [0.72, 0.618], [0.83, 0.565], [0.8, 0.515], [0.62, 0.527], [0.43, 0.537]], 0.025);
  // 위에서 본 (x, z)
  const HOODVENT = poly([[-0.05, -1.71], [0.33, -1.69], [0.37, -1.45], [-0.05, -1.47]], 0.03);
  const FENDERVENT = poly([[0.715, -1.42], [0.89, -1.4], [0.9, -1.03], [0.725, -1.01]], 0.03);
  // 옆에서 본 (z, y)
  const GILL = poly([[-0.79, 0.615], [-0.705, 0.615], [-0.665, 0.3], [-0.75, 0.3]], 0.02);
  // 뒤에서 본 (x, y)
  const TAIL = poly([[0.05, 0.868], [0.8, 0.868], [0.876, 0.82], [0.882, 0.64], [0.8, 0.62], [0.735, 0.785], [0.05, 0.792]], 0.018);
  const REARLOW = poly([[-0.05, 0.33], [0.62, 0.33], [0.665, 0.29], [0.665, 0.0], [-0.05, 0.0]], 0.03);
  const REARCORNER = poly([[0.71, 0.45], [1.05, 0.47], [1.05, 0.0], [0.71, 0.0]], 0.04);
  const REARBLACK = poly([[-0.05, 0.5], [0.64, 0.5], [0.69, 0.47], [0.69, 0.0], [-0.05, 0.0]], 0.03);

  return [
    // ---------- 구멍 ----------
    { name: 'grille', kind: 'hole', gate: (q) => q.w < 1.7 && q.z < -1.8, sd: (q) => sdPoly(GRILLE, q.x, q.y),
      pocket: { depth: 0.075, wall: 'black', back: 'mesh', uv: 'front', part: 'bumperF' } },
    { name: 'intake', kind: 'hole', gate: (q) => q.w < 1.95 && q.z < -1.75 && q.x > 0.45, sd: (q) => sdPoly(INTAKE, q.x, q.y),
      pocket: { depth: 0.07, wall: 'black', back: 'mesh', uv: 'front', part: 'bumperF' } },
    { name: 'hoodvent', kind: 'hole', gate: (q) => q.y > 0.55 && q.w > 1.5 && q.t < 3, sd: (q) => sdPoly(HOODVENT, q.x, q.z),
      pocket: { depth: 0.07, wall: 'black', back: 'black', uv: 'top', part: 'hood', slats: { axis: 'z', n: 7, tilt: 0.55, mat: 'black' } } },
    { name: 'fendervent', kind: 'hole', gate: (q) => q.y > 0.7 && q.x > 0.55 && q.t > 2.5 && q.t < 6, sd: (q) => sdPoly(FENDERVENT, q.x, q.z),
      pocket: { depth: 0.034, wall: 'black', back: 'black', uv: 'top', slats: { axis: 'z', n: 8, tilt: 0.6, mat: 'black' } } },
    { name: 'gill', kind: 'hole', gate: (q) => q.x > 0.8 && mid(q) && q.t > 4.5 && q.t < 8, sd: (q) => sdPoly(GILL, q.z, q.y),
      pocket: { depth: 0.05, wall: 'black', back: 'black', uv: 'side', slats: { axis: 'y', n: 4, tilt: 0.5 } } },
    { name: 'rearlow', kind: 'hole', gate: (q) => q.w > 3.3 && q.z > 1.95, sd: (q) => sdPoly(REARLOW, q.x, q.y),
      pocket: { depth: 0.12, wall: 'black', back: null, uv: 'front', part: 'bumperR' } },
    { name: 'rearcorner', kind: 'hole', gate: (q) => q.w > 3.0 && q.z > 1.9 && q.t > 5.5, sd: (q) => sdPoly(REARCORNER, q.x, q.y),
      pocket: { depth: 0.05, wall: 'black', back: 'meshCut', back2: { mat: 'black', depth: 0.1 }, uv: 'front', part: 'bumperR' } },

    // ---------- 유리 ----------
    { name: 'windshield', kind: 'mat', mat: 'glass', part: 'windshield', edge: true,
      gate: (q) => q.w > 1.8 && q.w < 3 && q.t < 2.6 && q.y > 0.6,
      sd: (q) => smax(smax(D.cowlZ + 0.035 - q.z, q.z - (D.headerZ - 0.035), 0.05), q.x - (K.x2(q.z) - 0.07), 0.05) },
    { name: 'win', kind: 'mat', mat: 'glass', part: 'win_r', edge: true,
      gate: (q) => mid(q) && q.t > 1.9 && q.t < 3.1,
      sd: (q) => smax(smax(q.y - (K.y2(q.z) - 0.045), K.y3(q.z) + 0.016 - q.y, 0.03), q.z - 0.6, 0.04) },
    { name: 'qwin', kind: 'mat', mat: 'glass', part: 'qwin_r', edge: true,
      gate: (q) => mid(q) && q.t > 1.9 && q.t < 3.1,
      sd: (q) => smax(smax(smax(q.y - (K.y2(q.z) - 0.05), K.y3(q.z) + 0.03 - q.y, 0.03), 0.79 - q.z, 0.03), q.z - 1.28, 0.05) },
    { name: 'rearwin', kind: 'mat', mat: 'glass', part: 'rearwin', edge: true,
      gate: (q) => mid(q) && q.t < 2.6 && q.y > 0.85,
      sd: (q) => smax(smax(D.roofRearZ + 0.04 - q.z, q.z - (D.deckZ - 0.08), 0.05), q.x - (K.x2(q.z) - 0.085), 0.05) },

    { name: 'cowl', kind: 'mat', mat: 'black', part: 'body',
      gate: (q) => q.w > 1.8 && q.w < 3 && q.t < 2.6 && q.y > 0.6,
      sd: (q) => smax(smax(D.cowlZ - 0.05 - q.z, q.z - (D.cowlZ + 0.035), 0.0), q.x - (K.x2(q.z) - 0.07), 0.02) },
    // 뒤 아래 범퍼: 탄소 (디퓨저 칸 둘레)
    { name: 'rearblack', kind: 'mat', mat: 'graphite', part: 'bumperR', gate: (q) => q.w > 3.3 && q.z > 1.95, sd: (q) => sdPoly(REARBLACK, q.x, q.y) },

    // ---------- 등 ----------
    { name: 'head', kind: 'mat', mat: 'lens', part: 'head_r', edge: true,
      gate: (q) => q.w < 2.06 && q.z < -1.7 && q.y > 0.45 && q.x > 0.3, sd: (q) => sdPoly(HEAD, q.x, q.y),
      pocket: { depth: 0.09, wall: 'housing', back: 'housing', uv: 'front', part: 'body' } }, // (v0.038 등 속 통은 몸통에 남음 — 등이 떨어지면 빈 등 자리)
    { name: 'tail', kind: 'mat', mat: 'lampTail', part: 'tail_r', edge: true,
      gate: (q) => q.w > 3.4 && q.z > 1.98, sd: (q) => sdPoly(TAIL, q.x, q.y),
      pocket: { depth: 0.06, wall: 'housing', back: 'housing', uv: 'front', part: 'body' } },

    // ---------- 패널 (부품) ----------
    // (v0.038) 판이 떨어지면 남는 둘레 안쪽 벽 (문틀·보닛 자리 테두리…): pocket.keep = 같이 떨어지는 것 (그쪽 둘레엔 벽 없음)
    { name: 'hood', kind: 'panel', part: 'hood', line: true, pocket: { depth: 0.06, wall: 'carbonMatte', back: null, part: 'body', keep: ['hood'] },
      gate: (q) => q.y > 0.5 && q.w > 1.4 && q.w < 2.5 && q.t < 4.2,
      sd: (q) => smax(smax(bumperFz(q.x) - q.z, q.z - (D.cowlZ - 0.05), 0.02), q.x - xHood(q.z), 0.03) },
    { name: 'bumperF', kind: 'panel', part: 'bumperF', line: true, gate: (q) => q.w < 2.6, sd: (q) => q.z - bumperFz(q.x), pocket: { depth: 0.05, wall: 'black', back: null, part: 'body', keep: ['bumperF'] } },
    { name: 'door', kind: 'panel', part: 'door_r', line: true, pocket: { depth: 0.11, wall: 'carbonMatte', back: null, part: 'body', keep: ['door_r', 'win_r'] },
      gate: (q) => q.x > 0.55 && mid(q) && q.t > 1.9 && q.t < 8,
      sd: (q) => smax(smax(doorFz(q.y) - q.z, q.z - doorRz(q.y), 0.01), smax(0.17 - q.y, q.y - (K.y2(q.z) - 0.045), 0.02), 0.01) }, // 문 위 끝 = 창 위 끝 (경계 하나로)
    { name: 'trunk', kind: 'panel', part: 'trunk', line: true, pocket: { depth: 0.07, wall: 'carbonMatte', back: null, part: 'body', keep: ['trunk'] },
      gate: (q) => q.y > 0.8 && q.w > 2.5 && q.t < 4,
      sd: (q) => smax(smax(D.deckZ + 0.035 - q.z, q.z - 2.16, 0.02), q.x - 0.6, 0.03) },
    { name: 'bumperR', kind: 'panel', part: 'bumperR', line: true, gate: (q) => q.w > 2.4, sd: (q) => bumperRz(q.x) - q.z, pocket: { depth: 0.05, wall: 'black', back: null, part: 'body', keep: ['bumperR'] } },
  ];
}
