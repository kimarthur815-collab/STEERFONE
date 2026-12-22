// 도시: 카메라가 건물 벽 속으로 들어가지 않게 (v0.197). 벽 = 부딪히는 자리 (js/env/citysolid.js가 세운 기둥). 순수 JS
//   예전엔 빌딩에 박으면 사고 카메라(차 옆 앞)가 빌딩 안에 놓여서, 깨진 창 대신 벽 뒤가 보였음
const PAD = 0.3; // 벽에서 이만큼 m 떨어짐
const DEEP = 1.2; // 벽에 이만큼 m까지 묻힌 건 옆으로 밀어냄 (벽을 스치며 달릴 때), 더 깊으면 차 쪽으로 당김
const thin = (o) => o.soft || (o.it ? o.it.k === 'lamp' : o.r < 0.5); // 가로등·출발 문 기둥은 가늘어서 봐줌

// a에서 b로 가는 길에 벽에 막히기 전까지 갈 수 있는 비율 0~1, 안 막히면 1 (게임 좌표 [x, y, 높이])
export function reach(ob, a, b, buf = []) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, l = Math.sqrt(L); let k = 1; if (!ob || l < 1e-3) return 1;
  for (const o of ob.near((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, l / 2, buf)) {
    const fx = a[0] - o.x, fy = a[1] - o.y, c = fx * fx + fy * fy - o.r * o.r, h = fx * dx + fy * dy, D = h * h - L * c; if (thin(o) || c < 0 || h >= 0 || D < 0) continue;
    const t = (-h - Math.sqrt(D)) / L, z = a[2] + (b[2] - a[2]) * t; if (t < 1 && z > o.z && z < o.z + o.h) k = Math.min(k, Math.max(0, t - PAD / l));
  }
  return k;
}
// 카메라 자리 b가 벽에 살짝 묻혔으면 옆으로 밀어냄 (b를 고쳐 씀)
export function push(ob, b, buf = []) {
  if (ob) for (let n = 0; n < 2; n++) for (const o of ob.near(b[0], b[1], PAD, buf)) {
    const dx = b[0] - o.x, dy = b[1] - o.y, d = Math.hypot(dx, dy) || 1e-6, e = o.r + PAD - d; if (thin(o) || e <= 0 || e > DEEP || b[2] < o.z || b[2] > o.z + o.h) continue;
    b[0] += (dx / d) * e; b[1] += (dy / d) * e;
  }
  return b;
}
// 사람을 보는 카메라: a에서 옆으로 (ox, oy) 자리가 막혔으면 a 둘레로 돌려서 트인 각을 고름 (now: 지금 각 — 트여 있으면 그대로)
export function around(ob, a, ox, oy, z, now, buf = []) {
  let best = now, top = -1;
  for (const w of [now, 0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, Math.PI]) { const c = Math.cos(w), s = Math.sin(w), k = reach(ob, a, [a[0] + ox * c - oy * s, a[1] + ox * s + oy * c, z], buf); if (k > top + 0.02) { top = k; best = w; } if (k > 0.98) break; }
  return best;
}

// 사고 카메라 각 고르기 (0 = 차 바로 뒤, π = 앞) → { from, turn }. see(각) → 그 자리가 얼마나 트였나 0~1
//   wall: 방금 깨진 벽에서 나오는 쪽의 각 (없으면 null) → 그 벽을 비스듬히 마주 보며 차와 깨진 창을 같이 봄. 벽이 없거나 막히면 원래 각(from → from + turn), 뒤쪽 옆
export function crashAngle(see, side, from, turn, wall = null) {
  let best = null, top = -1; const L = [];
  if (wall !== null) for (const [a, t] of [[1.0, -0.4], [0.6, -0.3], [0.15, 0.3]]) for (const s of [side, -side]) L.push([wall + s * a, s * t]);
  for (const [a, t] of [[from, turn], [1.2, 0.35], [0.8, 0.35], [0.45, 0.3]]) for (const s of [side, -side]) L.push([s * a, s * t]);
  for (const [a, t] of L) { const v = Math.min(see(a), see(a + t / 2), see(a + t)); if (v > top + 0.02) { top = v; best = { from: a, turn: t }; } if (v >= 1) break; }
  return best;
}
