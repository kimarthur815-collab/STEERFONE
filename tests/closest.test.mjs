// (v0.059 최적화) 가장 가까운 도로 찾기: 격자로 찾아도 전부 훑은 것과 같은 답
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { MAPS } from '../js/maps.js';

for (const m of Object.values(MAPS)) {
  const t = new Track(m.def()), N = t.count;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, t.x[i]); x1 = Math.max(x1, t.x[i]); y0 = Math.min(y0, t.y[i]); y1 = Math.max(y1, t.y[i]); }
  const brute = (x, y, z) => { // 예전 방식 (전부 훑기)
    let best = Infinity, bi = -1, bk = 0;
    for (let i = 0; i < N; i++) {
      const i2 = (i + 1) % N, ax = t.x[i], ay = t.y[i], ex = t.x[i2] - ax, ey = t.y[i2] - ay, L2 = ex * ex + ey * ey || 1;
      let k = ((x - ax) * ex + (y - ay) * ey) / L2; k = k < 0 ? 0 : k > 1 ? 1 : k;
      const px = ax + ex * k - x, py = ay + ey * k - y;
      let d2 = px * px + py * py;
      if (z !== null) { const dz = t.z[i] + (t.z[i2] - t.z[i]) * k - z; d2 += 4 * dz * dz; }
      if (d2 < best) { best = d2; bi = i; bk = k; }
    }
    return { i: bi, d2: best, k: bk };
  };
  let rnd = 12345;
  const R = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  let n = 0;
  const t0 = performance.now();
  for (let q = 0; q < 4000; q++) {
    const pad = q % 4 === 0 ? 900 : 120; // 가끔은 맵에서 아주 멀리
    const x = x0 - pad + R() * (x1 - x0 + 2 * pad), y = y0 - pad + R() * (y1 - y0 + 2 * pad), z = q % 3 ? null : R() * 60;
    const a = t.closest(x, y, -1, z, {}), b = brute(x, y, z);
    // 같은 구간 (거리가 똑같이 짧은 구간이 둘이면 어느 쪽이든)
    const da = (() => { const i = a.i, i2 = (i + 1) % N, k = (a.s - t.s[i]) / t.seg; const px = t.x[i] + (t.x[i2] - t.x[i]) * k - x, py = t.y[i] + (t.y[i2] - t.y[i]) * k - y; return px * px + py * py + (z !== null ? 4 * (t.z[i] + (t.z[i2] - t.z[i]) * k - z) ** 2 : 0); })();
    assert.ok(a.i === b.i || Math.abs(da - b.d2) < 1e-6 * Math.max(1, b.d2), `${m.id} (${x.toFixed(1)}, ${y.toFixed(1)}, ${z}) 격자 ${a.i} 전부 ${b.i}`);
    n++;
  }
  console.log(`closest ok ${m.id}: ${n}곳 같음 (${(performance.now() - t0).toFixed(0)}ms)`);
}
