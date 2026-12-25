// 두 자리 사이가 트였나 (v0.239 — 마라토너 '잔상'과 친구 이름이 같이 씀): 땅에도, 굵은 물건(나무·바위·건물 기둥)에도 안 걸리면 true
//   z는 눈높이까지 더한 값. 순수 JS
const NEAR = [];
export function clearLine(track, x0, y0, z0, x1, y1, z1, step = 7) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, n = Math.ceil(Math.hypot(dx, dy) / step), ob = track && track.obstacles, ground = track && track.groundAt;
  for (let i = 1; i < n; i++) {
    const k = i / n, x = x0 + dx * k, y = y0 + dy * k, h = z0 + dz * k;
    if (ground && ground(x, y) > h + 0.4) return false;
    if (ob) for (const o of ob.near(x, y, 0.3, NEAR)) if (!o.soft && o.r > 0.9 && o.z + o.h > h) return false;
  }
  return true;
}
