// 맵 밖에서 부딪히는 것 (v0.040 사용자 요청 "맵 나가도 어디 부딫히는거만 아니면 관찮게"): 세운 원기둥 + 덤불(지나가면 느려짐)
// 나무 줄기 · 큰 바위 · 다리 기둥 · 출발 신호 문 기둥. 칸(8m) 격자로 가까운 것만 찾음. 순수 JS (물리·테스트가 같이 씀)
// 좌표: 게임 물리 (X 동, Y 북, Z 위). 원기둥 = { x, y, r 반지름, z 밑동 높이, h 높이, soft 덤불이면 true }

export const OBST = {
  cell: 8,
  trunk: { pine: 0.35, cypress: 0.6, palm: 0.3 }, // 줄기 밑동 반지름 (m, 나무 크기 배율 곱함)
  rockMin: 0.7, rockR: 0.85, rockUp: 0.5, // 바위: 크기 0.7 넘는 것만 (작은 건 밟고 지나감), 반지름·땅 위 높이 = 크기 × 이 값
  bushR: 0.8, // 덤불 반지름 (× 크기)
  pillar: 0.9, // 다리 기둥 (1.6m 네모 → 원기둥)
  gantry: 0.5, gantryOut: 1.3, // 출발 문 기둥 (콘크리트 받침 0.95m) — 가드레일 바깥 1.3m
};
const SPECIES_ORDER = ['pine', 'cypress', 'palm']; // (js/env/treegen.js SPECIES 순서)

export class Obstacles {
  constructor() { this.list = []; this.grid = new Map(); }
  _key(ix, iy) { return ix * 73856093 ^ iy * 19349663; }
  add(x, y, r, z, h, soft = false) {
    const o = { x, y, r, z, h, soft };
    this.list.push(o);
    const C = OBST.cell, x0 = Math.floor((x - r) / C), x1 = Math.floor((x + r) / C), y0 = Math.floor((y - r) / C), y1 = Math.floor((y + r) / C);
    for (let ix = x0; ix <= x1; ix++) for (let iy = y0; iy <= y1; iy++) {
      const k = this._key(ix, iy);
      let a = this.grid.get(k);
      if (!a) this.grid.set(k, (a = []));
      a.push(o);
    }
    return o;
  }
  // (x, y)에서 rad m 안에 걸칠 수 있는 것 (out 배열에 담아 줌, 겹치는 것 없이)
  near(x, y, rad, out = []) {
    out.length = 0;
    const C = OBST.cell, x0 = Math.floor((x - rad) / C), x1 = Math.floor((x + rad) / C), y0 = Math.floor((y - rad) / C), y1 = Math.floor((y + rad) / C);
    for (let ix = x0; ix <= x1; ix++) for (let iy = y0; iy <= y1; iy++) {
      const a = this.grid.get(this._key(ix, iy));
      if (!a) continue;
      for (const o of a) if (!out.includes(o) && Math.hypot(o.x - x, o.y - y) < rad + o.r) out.push(o);
    }
    return out;
  }
}

// 게임 세상에서 모음: trees = 심은 나무 { n, x, y, z, s, v } (v = 종류 × variants + 모양), rocks·bushes = { n, x, y, z, s }
export function buildObstacles(track, terrain, { trees = null, treeVariants = 5, rocks = null, bushes = null, gantry = null } = {}) {
  const ob = new Obstacles(), O = OBST;
  if (trees) for (let i = 0; i < trees.n; i++) {
    const sp = SPECIES_ORDER[Math.floor(trees.v[i] / treeVariants)] || 'pine', s = trees.s[i];
    ob.add(trees.x[i], trees.y[i], O.trunk[sp] * s, trees.z[i] - 0.5, 12 * s);
  }
  if (rocks) for (let i = 0; i < rocks.n; i++) {
    const s = rocks.s[i];
    if (s < O.rockMin) continue;
    const g = terrain.heightAt(rocks.x[i], rocks.y[i]);
    ob.add(rocks.x[i], rocks.y[i], O.rockR * s, g - 0.3, 0.3 + O.rockUp * s);
  }
  if (bushes) for (let i = 0; i < bushes.n; i++) ob.add(bushes.x[i], bushes.y[i], O.bushR * bushes.s[i], bushes.z[i], 1.5, true);
  // 다리 기둥 (js/scene.js buildRoad와 같은 자리: 다리 구간 14m마다, 아래 도로를 막지 않는 곳)
  const W = track.wallHalf;
  let last = -1e9;
  for (let i = 0; i < track.count && !track.city; i++) { // (도시: 고가 기둥은 js/env/cityplan.js 'pier' — 보이는 자리 그대로)
    if (!track.bridge[i] || track.s[i] - last < 14 || (track.inGap && track.inGap(track.s[i]))) continue; // (v0.074 틈엔 기둥 없음 — 그림과 같게)
    let clear = true;
    for (let j = 0; j < track.count && clear; j++) if (track.z[j] < track.z[i] - 4 && Math.hypot(track.x[j] - track.x[i], track.y[j] - track.y[i]) < W + 2.5) clear = false;
    if (!clear) continue;
    last = track.s[i];
    const g = terrain.heightAt(track.x[i], track.y[i]), top = track.z[i] - 1.4;
    if (top - g < 1) continue;
    ob.add(track.x[i], track.y[i], O.pillar, g - 1, top - g + 1);
  }
  // 출발 신호 문 기둥 (가드레일 바깥 1.3m, 양쪽)
  const tx = track.tx[0], ty = track.ty[0], Rg = W + O.gantryOut, [gL, gR] = gantry || [Rg, Rg]; // (v0.044 서킷: 벽 바깥 자리)
  for (const sx of [-1, 1]) {
    const Rs = sx < 0 ? gL : gR, x = track.x[0] + ty * sx * Rs, y = track.y[0] - tx * sx * Rs;
    ob.add(x, y, O.gantry, terrain.heightAt(x, y) - 0.5, 8);
  }
  return ob;
}
