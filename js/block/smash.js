// 네모 세상: 부딪히면 네모로 흩어지는 작은 물건 · 차를 피해 비키는 사람과 동물 (순수 JS — 게임·시험이 같이 씀)
//   기기마다 따로 셈 (온라인 남의 차도 부숨). 달리기에 주는 것은 부딪힌 만큼 아주 조금 느려지는 것뿐
// 부서지는 것: [반지름 m, 부딪힌 뒤 남는 속도, 흩어질 네모 수, 소리 크기]. 전부 임시값
export const BREAK = {
  hay: [1.3, 0.94, 40, 1], sunflower: [0.55, 0.997, 9, 0.35], flowers: [1.2, 1, 8, 0.2], bush: [1.5, 0.975, 24, 0.5], reeds: [1, 0.99, 10, 0.3], cactus0: [0.9, 0.93, 40, 0.9], cactus1: [0.7, 0.95, 24, 0.8], bones: [0.8, 0.98, 14, 0.6],
  arrowL: [1.15, 0.97, 30, 0.85], arrowR: [1.15, 0.97, 30, 0.85], slalomR: [0.8, 0.985, 16, 0.6], slalomB: [0.8, 0.985, 16, 0.6], snowman: [0.8, 0.96, 34, 0.9], post: [0.3, 0.97, 18, 0.7], brolly0: [1.2, 0.98, 28, 0.7], brolly1: [1.2, 0.98, 28, 0.7], brolly2: [1.2, 0.98, 28, 0.7], boards: [0.9, 0.97, 24, 0.7],
  vend0: [0.85, 0.87, 44, 1], vend1: [0.85, 0.87, 44, 1], vend2: [0.85, 0.87, 44, 1],
};
export const DODGE = { cow: 1, sheep: 1, camel: 1 }; // (사람은 man0~5 모두)
const CELL = 8, key = (gx, gy) => (gx + 2048) * 4096 + gy + 2048, BACK = 18, FAR = 70; // 부서진 것은 BACK초 뒤, FAR m 안에 차가 없을 때 다시 생김

export class Smash {
  constructor(items, W = 8.25) {
    this.W = W; this.map = new Map(); this.act = []; this.broken = []; this.out = []; this.t = 0; this.next = 0; this.n = 0;
    for (const it of items) { const b = BREAK[it.m], d = !b && (it.hop || DODGE[it.m] || it.m.startsWith('man')); if (!b && !d) continue; it.br = b || null; it.ox = it.oy = it.oz = 0; it.gone = 0; it.ft = 0; const k = key(Math.floor(it.x / CELL), Math.floor(it.y / CELL)); if (!this.map.has(k)) this.map.set(k, []); this.map.get(k).push(it); this.n++; }
  }
  reset() { for (const it of this.broken) it.gone = 0; this.broken.length = 0; for (const it of this.act) { it.ox = it.oy = it.oz = 0; it.ft = 0; it.on = false; it.face = null; } const a = this.act; this.act = []; this.out.length = 0; return a; }
  // 돌려주는 것: 이번에 부서진 것 [{ it, c }]. moved: 자리를 다시 적을 것
  tick(dt, cars) {
    this.t += dt; const out = this.out; out.length = 0;
    for (const c of cars) {
      if (!c || c.gone || !c.p || Math.abs(c.trackD) + c.p.halfLength < this.W - 0.7) continue; const ch = Math.cos(c.heading), sh = Math.sin(c.heading), vx = c.u * ch - c.v * sh, vy = c.u * sh + c.v * ch, sp = Math.hypot(vx, vy); if (sp < 0.8) continue;
      const ux = vx / sp, uy = vy / sp, hl = c.p.halfLength, hw = c.p.halfWidth, gx = Math.floor(c.x / CELL), gy = Math.floor(c.y / CELL), R = sp > 24 ? 3 : 2;
      for (let i = gx - R; i <= gx + R; i++) for (let j = gy - R; j <= gy + R; j++) { const L = this.map.get(key(i, j)); if (!L) continue;
        for (const it of L) {
          if (it.gone || Math.abs(it.z + (it.oz || 0) - c.z) > 2.6) continue; const dx = it.x + it.ox - c.x, dy = it.y + it.oy - c.y;
          if (it.br) { const r = it.br[0] * it.s, f = dx * ch + dy * sh, l = dy * ch - dx * sh; if (Math.abs(f) > hl + r * 0.8 || Math.abs(l) > hw + r * 0.8 || sp < 1.5) continue; it.gone = this.t || 1e-6; this.broken.push(it); out.push({ it, c, vx, vy, sp }); continue; }
          const f = dx * ux + dy * uy, l = dy * ux - dx * uy, al = Math.abs(l); if (f < -hl - 0.6 || f > hl + 3 + sp * 0.42 || al > hw + 1.5) continue; // 다가오는 길목에 있으면 옆으로 비킴
          const e = al > 0.12 ? Math.sign(l) : it.w > 0.5 ? 1 : -1, v = Math.min(26, Math.max(5.5, (hw + 1.7 - al) / Math.max(0.06, (f - hl) / sp))); it.fx = -uy * e * v; it.fy = ux * e * v; it.ft = Math.max(it.ft, Math.min(0.5, (hw + 2.1 - al) / v)); it.wait = 2 + it.w * 1.5; if (Math.abs(f) < hl + 0.35 && al < hw + 0.4) { const m = hw + 0.42 - al; it.ox += -uy * e * m; it.oy += ux * e * m; } if (!it.on) { it.on = true; this.act.push(it); }
        } } }
    for (let k = this.act.length - 1; k >= 0; k--) { const it = this.act[k];
      if (it.ft > 0) { it.ft -= dt; it.ox += it.fx * dt; it.oy += it.fy * dt; it.hopT = (it.hopT || 0) + dt; it.oz = 0.42 * Math.abs(Math.sin(it.hopT * 11)); it.face = Math.atan2(it.fy, it.fx); }
      else { it.oz = Math.max(0, it.oz - dt * 3); if (it.wait > 0) { it.wait -= dt; it.face = null; } else { const d = Math.hypot(it.ox, it.oy), m = dt * 2.2; if (d <= m + 0.02) { it.ox = it.oy = it.oz = 0; it.face = null; it.on = false; it.home = true; this.act[k] = this.act[this.act.length - 1]; this.act.pop(); (this.back || (this.back = [])).push(it); continue; } it.ox -= (it.ox / d) * m; it.oy -= (it.oy / d) * m; it.face = Math.atan2(-it.oy, -it.ox); it.hopT = (it.hopT || 0) + dt; it.oz = 0.1 * Math.abs(Math.sin(it.hopT * 9)); } } }
    if (this.t > this.next && this.broken.length) { this.next = this.t + 1; this.broken = this.broken.filter((it) => { if (this.t - it.gone < BACK) return true; for (const c of cars) if (c && !c.gone && Math.hypot(c.x - it.x, c.y - it.y) < FAR) return true; it.gone = 0; return false; }); }
    return out;
  }
  takeBack() { const b = this.back; this.back = null; return b; }
}
