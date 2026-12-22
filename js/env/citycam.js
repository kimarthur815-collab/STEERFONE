// 도시: 카메라가 건물 벽 속으로 들어가지 않게 (v0.197). 벽 = 부딪히는 자리 (js/env/citysolid.js가 세운 기둥). 순수 JS
//   예전엔 빌딩에 박으면 사고 카메라(차 옆 앞)가 빌딩 안에 놓여서, 깨진 창 대신 벽 뒤가 보였음
const PAD = 0.3; // 벽에서 이만큼 m 떨어짐

// a에서 b로 가는 길에 벽에 처음 닿는 비율 0~1, 안 막히면 1 (게임 좌표 [x, y, 높이])
export function reach(ob, a, b, buf = []) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy; let k = 1; if (!ob || L < 1e-6) return 1;
  for (const o of ob.near((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.sqrt(L) / 2 + PAD, buf)) {
    if (o.soft || (o.it ? o.it.k === 'lamp' : o.r < 0.5)) continue; const r = o.r + PAD, fx = a[0] - o.x, fy = a[1] - o.y, c = fx * fx + fy * fy - r * r, h = fx * dx + fy * dy, D = h * h - L * c; if (c < 0 || h >= 0 || D < 0) continue; // (가로등·출발 문 기둥은 가늘어서 봐줌 · c < 0: 벽에 딱 붙은 차)
    const t = (-h - Math.sqrt(D)) / L, z = a[2] + (b[2] - a[2]) * t; if (t < k && z > o.z && z < o.z + o.h) k = t;
  }
  return k;
}

// 사고 카메라 각 고르기 (0 = 차 바로 뒤, π = 앞): 원래 각(from → from + turn)이 트여 있으면 그대로, 벽에 막히면 뒤쪽 옆에서 → { from, turn }
//   see(각) → 그 자리가 얼마나 트였나 0~1
export function crashAngle(see, side, from, turn) {
  let best = null, top = -1;
  for (const [a, t] of [[from, turn], [1.2, 0.35], [0.8, 0.35], [0.45, 0.3]]) for (const s of [side, -side]) { const v = Math.min(see(s * a), see(s * (a + t / 2)), see(s * (a + t))); if (v > top + 0.02) { top = v; best = { from: s * a, turn: s * t }; } if (v >= 1) return best; }
  return best;
}
