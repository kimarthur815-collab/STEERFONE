// (v0.067) 맵 고르기 그림의 코스 모양: 트랙을 위에서 본 선을 js/mapart.js로 (맵이 바뀌면 다시 실행: node tools/mapart.mjs)
import { writeFileSync } from 'node:fs';
import { Track } from '../js/track.js';
import { MAPS } from '../js/maps.js';

const W = 160, H = 90, PAD = 9, out = {};
for (const m of Object.values(MAPS)) {
  const t = new Track(m.def()), N = t.count, step = Math.max(1, Math.round(N / 220));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, t.x[i]); x1 = Math.max(x1, t.x[i]); y0 = Math.min(y0, t.y[i]); y1 = Math.max(y1, t.y[i]); }
  const k = Math.min((W - 2 * PAD) / (x1 - x0), (H - 2 * PAD) / (y1 - y0));
  const ox = (W - (x1 - x0) * k) / 2, oy = (H - (y1 - y0) * k) / 2;
  const P = (i) => [ox + (t.x[i] - x0) * k, H - (oy + (t.y[i] - y0) * k)]; // 위가 북쪽
  const pts = [];
  for (let i = 0; i < N; i += step) pts.push(P(i).map((v) => v.toFixed(1)).join(' '));
  const [sx, sy] = P(0), [nx, ny] = P(Math.min(N - 1, 3 * step));
  out[m.id] = { d: `M${pts.join('L')}Z`, start: [+sx.toFixed(1), +sy.toFixed(1)], dir: +(Math.atan2(ny - sy, nx - sx) * 180 / Math.PI).toFixed(1), km: +(t.length / 1000).toFixed(1) };
}
writeFileSync(new URL('../js/mapart.js', import.meta.url), `// (v0.067) 맵 고르기 그림: 코스를 위에서 본 선 (160×90 안), 출발선 자리·방향 — tools/mapart.mjs가 만듦 (손으로 고치지 말 것)\nexport const MAP_ART = ${JSON.stringify(out)};\n`);
console.log(Object.entries(out).map(([k, v]) => `${k} ${v.d.length}자 ${v.km}km`).join(' · '));
