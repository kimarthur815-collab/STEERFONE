// 회색 상자 지형: 도로 둘레는 도로 높이에 맞추고(성토·절토), 멀어질수록 기본 지형으로.
// 기본 지형 = 남서쪽 바다 → 해안 → 안쪽으로 올라가는 언덕. 다리 구간은 땅에 붙이지 않음 (아래 도로가 지나가게)
// 순수 JS: 화면(scene.js)과 테스트가 같이 씀. 높이 단위 m, 해수면 0

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// 해안선: 이 선보다 남쪽(작은 y)이 바다 (임시 지형)
export function coastY(x) {
  return -105 - 0.2 * (x + 300);
}

// 기본 지형 높이
export function baseHeight(x, y) {
  const c = y - coastY(x); // 해안에서 안쪽으로 얼마나 들어왔나
  if (c < 0) return Math.max(-25, c * 0.35); // 바닷속
  const hills = 16 * Math.exp(-((x - 250) ** 2 + (y - 40) ** 2) / (2 * 110 ** 2))
    + 10 * Math.exp(-((x + 220) ** 2 + (y - 40) ** 2) / (2 * 90 ** 2));
  const bumps = 3 * Math.sin(x * 0.013 + 1.3) * Math.sin(y * 0.011 + 0.7) + 1.5 * Math.sin(x * 0.031 + y * 0.027);
  const far = 0.0004 * Math.max(0, c - 300) ** 2; // 멀리 뒤쪽 산
  return 2.5 + c * 0.06 + hills + bumps * smooth(0, 60, c) + far;
}

export function buildTerrain(track, { cell = 6, margin = 500, reach = 32 } = {}) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < track.count; i++) {
    x0 = Math.min(x0, track.x[i]); x1 = Math.max(x1, track.x[i]);
    y0 = Math.min(y0, track.y[i]); y1 = Math.max(y1, track.y[i]);
  }
  x0 -= margin; y0 -= margin; x1 += margin; y1 += margin;
  const nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1;
  const near = new Float32Array(nx * ny).fill(Infinity); // 가장 가까운 도로까지 거리
  const roadZ = new Float32Array(nx * ny);
  const r = Math.ceil(reach / cell);
  for (let i = 0; i < track.count; i++) {
    if (track.bridge[i]) continue;
    const cx = Math.round((track.x[i] - x0) / cell), cy = Math.round((track.y[i] - y0) / cell);
    for (let gy = Math.max(0, cy - r); gy <= Math.min(ny - 1, cy + r); gy++) {
      for (let gx = Math.max(0, cx - r); gx <= Math.min(nx - 1, cx + r); gx++) {
        const d = Math.hypot(x0 + gx * cell - track.x[i], y0 + gy * cell - track.y[i]);
        const k = gy * nx + gx;
        if (d < near[k]) { near[k] = d; roadZ[k] = track.z[i]; }
      }
    }
  }
  const h = new Float32Array(nx * ny);
  const inner = track.wallHalf + 1.5;
  for (let gy = 0; gy < ny; gy++) {
    for (let gx = 0; gx < nx; gx++) {
      const k = gy * nx + gx;
      const b = baseHeight(x0 + gx * cell, y0 + gy * cell);
      if (near[k] < reach) {
        const w = smooth(inner, reach, near[k]);
        h[k] = (roadZ[k] - 0.3) * (1 - w) + b * w;
      } else h[k] = b;
    }
  }
  const heightAt = (x, y) => {
    const fx = Math.min(nx - 1.001, Math.max(0, (x - x0) / cell)), fy = Math.min(ny - 1.001, Math.max(0, (y - y0) / cell));
    const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const a = h[iy * nx + ix], b2 = h[iy * nx + ix + 1], c = h[(iy + 1) * nx + ix], d = h[(iy + 1) * nx + ix + 1];
    return (a * (1 - tx) + b2 * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };
  const roadDist = (x, y) => near[Math.round((y - y0) / cell) * nx + Math.round((x - x0) / cell)] ?? Infinity;
  return { x0, y0, cell, nx, ny, h, heightAt, roadDist };
}
