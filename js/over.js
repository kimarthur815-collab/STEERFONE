// 머리 위에 있는 것 (v0.242 사용자 요청 **"신호등이나 터널 천장같은 거 말 점프나 썰매 같은 거 할 때 부딫히면 좋겠어 통과 안하고"**)
//   길 위를 가로지르는 것 — 출발 신호 문의 들보와 신호판, 도시의 터널 천장·입구·빛 문·시장 등불, 서킷 육교, 해안의 위 도로, 네모 세상 문 — 을 모아 두고,
//   떠 있는 탈것의 머리와 몸이 닿는지 셈. 닿으면 어떻게 되나는 js/tumble.js _over(뛰거나 튕겨 난 것) · js/car.js _ceil(나는 썰매) · js/sled/tow.js(끌려오는 썰매)
//   매달린 신호판은 무게가 있어 맞으면 앞으로 밀려나 흔들림 (그림은 js/env/gantry.js), 나머지는 안 움직임
// 순수 JS (물리·시험·그림이 같이 씀). 좌표는 게임 물리: X 동 · Y 북 · Z 위 (m), 코스 자리 s · 옆 d (왼쪽 +). 값은 임시값
import { CITY } from './city.js';
import { footbridge } from './circuit.js';
import { BLOCK } from './block.js';

// 출발 신호 문의 크기 (도로 위 m) — 그림(js/env/gantry.js)도 이 값을 씀
export const GATE = {
  chord: [5.7, 6.5], depth: 0.7, // 들보 아래·위 높이 · 앞뒤 폭
  units: [2.6, -1.8], unitW: 3.36, unitH: 1.63, hang: 0.08, // 신호판 가운데 자리(왼쪽 +) · 폭 · 높이 · 들보에서 내려온 틈
  face: [0.04, 0.55], // 신호판 앞뒤 (출발선에서 다가오는 차 쪽으로 m, 차양까지)
};
export const OVER = {
  lamp: 900, // 신호판 하나의 무게 kg (차 무게 1350에 견줌): 정면으로 박으면 빠르기의 4할쯤을 잃음
  swing: 11, // 젖혀지는 빠르기는 많아야 rad/s
  away: 0.9, // 맞은 신호판이 밀려나 있는 초 (그동안은 뒤따라온 것도 안 부딪힘)
  e: 0.12, mu: 0.35, // 튕김 · 마찰
  push: 0.6, // 박힌 깊이를 한 걸음에 빼내는 몫
  knock: 0.5, down: 2.2, // 머리나 윗몸만 걸렸을 때: 이만큼 초는 그 부분이 꺾여 지나감 · 아래로 눌리는 m/s
};
// 머리와 몸: [앞 m, 발밑에서 높이 m, 반지름 m, 몫] — 몫 1은 온몸이 막힘, 그보다 작으면 걸린 만큼만 빠르기를 잃고 꺾여 지나감
export const TOPS = {
  horse: [[1.3, 1.5, 0.3, 0.6], [0.06, 1.62, 0.34, 0.6], [-0.06, 2.08, 0.31, 0.3], [0.45, 1.15, 0.36, 1], [-0.9, 1.1, 0.36, 1]],
  sled: [[0.3, 1.45, 0.38, 1], [-0.6, 1.1, 0.4, 1], [0.6, 1.95, 0.34, 0.35]],
  runner: [[0, 1.1, 0.26, 1], [0, 0.6, 0.26, 1], [-0.05, 1.5, 0.2, 0.35]],
  bike: [[0.5, 0.6, 0.34, 1], [-0.1, 0.95, 0.3, 0.7], [-0.6, 0.6, 0.34, 1], [-0.25, 1.35, 0.24, 0.35]],
  flat: [[0, 0.55, 0.42, 1]], // 쓰러져 있는 동안
  robot: [[0, 3.75, 0.36, 1], [0, 2.9, 0.5, 1]], // 클래식 로봇 (신호판을 머리로 건드리고 지나감 — 그림만)
};

const PEEK = { nx: 0, ny: 0, nz: 0, pen: 0 }, cl = (x, a, b) => (x < a ? a : x > b ? b : x);

export class Over {
  constructor(track) { this.track = track; this.L = []; this._n = []; }
  // 코스 s 자리에서 길을 가로지르는 상자: 옆 d0~d1 · 길 위 높이 z0~z1 · 앞뒤 반 a. o: { kg 매달린 것의 무게, soft 스치면 숙이고 지나가는 것, id, turn 길에서 돌아간 각 }
  bar(s, d0, d1, z0, z1, a, o = {}) {
    const t = this.track, N = t.count, L = t.length, f = (((s % L) + L) % L) / t.seg, i = Math.floor(f) % N, j = (i + 1) % N, k = f - Math.floor(f), w = (A) => A[i] + (A[j] - A[i]) * k;
    let tx = w(t.tx), ty = w(t.ty); const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const z = w(t.z), b = { box: true, s: ((s % L) + L) % L, x: w(t.x), y: w(t.y), tx, ty, a, d0, d1, z0: z + z0, z1: z + z1, hz: z0, r: Math.hypot(a, Math.max(Math.abs(d0), Math.abs(d1))), kg: 0, soft: false, id: '', t: 9, ...o };
    this.L.push(b); return b;
  }
  // 둥근 천장 (터널 · 아치): s0~s1 · 반폭 W · 모양 |d/W|^p + |높이/H|^q = 1. o: { roof 꼭대기의 진짜 높이 (터널) | h 길 위 높이 (아치), b 바닥 밑으로 묻힌 만큼, thick 이만큼 두꺼움 (그 바깥은 안 부딪힘) }
  vault(s0, s1, W, p, q, o = {}) { const v = { box: false, s0, s1, W, p, q, roof: null, h: 0, b: 0, thick: 1e9, kg: 0, soft: false, id: '', t: 9, ...o }; this.L.push(v); return v; }
  // 그 자리(옆 d, 길 높이 zr)의 천장 높이
  top(o, d, zr) { if (o.box) return o.z0; const u = Math.abs(d) / o.W, H = (o.roof === null ? o.h : o.roof - zr) + o.b; return u >= 1 ? zr : zr + H * (1 - u ** o.p) ** (1 / o.q) - o.b; }
  // (x, y) 둘레 R m 안에 걸치는 것들 (다시 쓰는 배열, 없으면 null). q: 가까운 길 (track.closest + px·py 찾은 점)
  near(q, x, y, R) {
    const A = this._n; A.length = 0;
    for (const o of this.L) {
      if (o.box) { const dx = x - o.x, dy = y - o.y; if (dx * dx + dy * dy < (o.r + R) ** 2 && Math.abs(dx * o.tx + dy * o.ty) < o.a + R) A.push(o); }
      else if (q && q.s > o.s0 - R && q.s < o.s1 + R && Math.abs(q.d) < o.W + 3) A.push(o);
    }
    return A.length ? A : null;
  }
  // 공 하나 (x, y, z, 반지름 r)가 o에 닿았나 → out { nx, ny, nz 밀어내는 쪽, pen 깊이 }
  touch(o, q, x, y, z, r, out) {
    if (o.t < OVER.away) return false; // (밀려나 흔들리는 신호판)
    if (o.box) {
      const dx = x - o.x, dy = y - o.y, f = dx * o.tx + dy * o.ty, l = -dx * o.ty + dy * o.tx; let ef = f - cl(f, -o.a, o.a), el = l - cl(l, o.d0, o.d1), ez = z - cl(z, o.z0, o.z1), D = Math.hypot(ef, el, ez);
      if (D >= r) return false;
      if (D < 1e-6) { // 가운데가 상자 안: 가까운 앞뒤·아래 면으로
        const a = o.a - Math.abs(f), b = z - o.z0; if (a < b) { ef = Math.sign(f) || -1; el = ez = 0; out.pen = r + a; } else { ef = el = 0; ez = -1; out.pen = r + b; } D = 1;
      } else out.pen = r - D;
      out.nx = (ef * o.tx - el * o.ty) / D; out.ny = (ef * o.ty + el * o.tx) / D; out.nz = ez / D; return true;
    }
    const ox = x - q.px, oy = y - q.py, al = ox * q.tx + oy * q.ty, s = q.s + al, d = q.d + ox * q.nx + oy * q.ny, zr = q.z + q.gz * al, H = (o.roof === null ? o.h : o.roof - zr) + o.b, v = (z - zr + o.b) / H;
    if (v <= 0.15 || H <= 0.5 || (o.roof !== null && z - r > o.roof + 0.1)) return false; // (낮은 데는 벽·난간이 막음 · 터널 뚜껑 위)
    const u = Math.max(1e-4, Math.abs(d) / o.W), gd = (o.p * u ** (o.p - 1)) / o.W, gz = (o.q * v ** (o.q - 1)) / H, G = Math.hypot(gd, gz), e = (u ** o.p + v ** o.q - 1) / G; // e: 천장 속으로 들어간 깊이 (밑이면 −)
    if (e <= -r || e > o.thick + r) return false;
    const out0 = o.s0 - s, out1 = s - o.s1, a = Math.max(out0, out1), sg = out0 > out1 ? -1 : 1, id = (gd / G) * (d < 0 ? -1 : 1), iz = gz / G; // a: 굴 밖으로 나온 거리 · sg: 나가는 쪽 (길 방향 ±)
    if (a >= r) return false;
    let na, nr, D; // 길 방향 · 안쪽(밑) 방향
    if (a > 0) { if (e >= 0) { na = 1; nr = 0; D = a; } else { D = Math.hypot(a, e); if (D >= r) return false; na = a / D; nr = -e / D; } out.pen = r - D; } // 입구의 앞면 · 모서리
    else if (e > 0 && -a < e) { na = 1; nr = 0; out.pen = r - a; } else { na = 0; nr = 1; out.pen = r + e; }
    out.nx = na * sg * q.tx - nr * id * q.nx; out.ny = na * sg * q.ty - nr * id * q.ny; out.nz = -nr * iz; return true;
  }
  // 레그돌 (js/horse/verlet.js — 화면 좌표 x · 높이 y · −북쪽 z): 둘레의 단단한 것들 → { fix(점, 굵기) } 점을 밖으로 밀어냄. 없으면 null
  around(q, x, y) {
    const L = this.near(q, x, y, 4); if (!L) return null; const A = this._ar || (this._ar = { L: [], fix: (p, r) => { for (const o of A.L) if (this.touch(o, this._aq, p.x, -p.z, p.y, r, PEEK)) { p.x += PEEK.nx * PEEK.pen; p.y += PEEK.nz * PEEK.pen; p.z -= PEEK.ny * PEEK.pen; } } });
    A.L.length = 0; for (const o of L) if (!o.kg && !o.soft) A.L.push(o); this._aq = q; return A.L.length ? A : null;
  }
  // 카메라: 터널 천장 (js/scene.js _lidCam). 자리 q(track.closest)에서 카메라가 있어도 되는 가장 높은 데 — 들머리 앞에서는 그 앞으로 갈수록 낮아짐. 터널이 멀면 1e9
  lid(q, C) {
    const o = this.tun === undefined ? (this.tun = this.L.find((v) => !v.box && v.roof !== null) || null) : this.tun; if (!o || q.s < o.s0 - C.from || q.s > o.s1 + 3 || Math.abs(q.d) > o.W + 1) return 1e9;
    const e = o.s0 - q.s, t = this.track, z = e > 0 ? t.z[Math.round(o.s0 / t.seg) % t.count] : q.z; return this.top(o, Math.min(Math.abs(q.d), o.W * 0.8), z) - C.gap + Math.max(0, e) * C.rise + Math.max(0, q.s - o.s1) * 2;
  }
  // a에서 b까지(게임 좌표 [x, y, z]) 천장·들보에 안 막히고 간 몫 0~1 (사고 카메라 자리를 고를 때)
  free(a, b) {
    const D = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.ceil(D / 0.5)), q = this._fq || (this._fq = {});
    for (let i = 1; i <= n; i++) { const k = i / n, x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, z = a[2] + (b[2] - a[2]) * k; this.track.closest(x, y, -1, a[2], q); q.px = x; q.py = y; const L = this.near(q, x, y, 1); if (L) for (const o of L) if (!o.kg && !o.soft && this.touch(o, q, x, y, z, 0.35, PEEK)) return (i - 1) / n; }
    return 1;
  }
  // 앞 len m 안, 옆 d 둘레에 길 위 h m보다 낮은 것이 있나 (AI가 뛰거나 날기 전에 봄)
  low(s, len, d, h) {
    const t = this.track, L = t.length;
    for (const o of this.L) {
      if (o.soft) continue;
      if (o.box) { let a = o.s - s; a -= Math.round(a / L) * L; if (a > -2 && a < len && d > o.d0 - 0.8 && d < o.d1 + 0.8 && o.hz < h) return true; continue; }
      const at = (c) => { const z = t.z[Math.round(c / t.seg) % t.count]; return this.top(o, Math.abs(d) + 0.6, z) - z < h; }; let a = o.s0 - s; a -= Math.round(a / L) * L; if (a > -2 && a < len && at(o.s0)) return true; // (들머리 — 얇은 아치도)
      for (let x = 0; x <= len && o.s1 - o.s0 > 5; x += 5) { const c = (((s + x) % L) + L) % L; if (c >= o.s0 && c <= o.s1 && at(c)) return true; }
    }
    return false;
  }
  // 매달린 신호판이 세기 dv(m/s)로 맞음: 무게 m인 것이 밀친 만큼 젖혀지는 빠르기 w (rad/s, 길 앞쪽 +)를 남기고 away초 동안 비켜 있음
  shove(o, m, dv, nx, ny) { const w = -(nx * o.tx + ny * o.ty) * ((1 + OVER.e) * dv * m) / o.kg / 0.9; o.t = 0; o.n = (o.n || 0) + 1; o.w = cl(w, -OVER.swing, OVER.swing); }
  // 보이는 자리만 아는 탈것(온라인 남의 차 · 리플레이 · 달리는 로봇)이 신호판을 치고 지나감: 그림만 흔듦 → 친 신호판 (없으면 null). k: 전해지는 빠르기의 몫
  peek(v, kind, k = 0.4) {
    const T = TOPS[kind]; if (!T) return null; const ch = Math.cos(v.heading), sh = Math.sin(v.heading), vx = (v.u || 0) * ch - (v.v || 0) * sh, vy = (v.u || 0) * sh + (v.v || 0) * ch;
    for (const o of this.L) {
      if (!o.kg || o.t < OVER.away || (v.x - o.x) ** 2 + (v.y - o.y) ** 2 > 36) continue; const sp = vx * o.tx + vy * o.ty; if (Math.abs(sp) < 2) continue;
      for (const [f, u, r] of T) if (this.touch(o, null, v.x + f * ch, v.y + f * sh, v.z + u, r + 0.2, PEEK)) { this.shove(o, 1350, Math.abs(sp) * k, -o.tx * Math.sign(sp), -o.ty * Math.sign(sp)); return o; }
    }
    return null;
  }
  tick(dt) { for (const o of this.L) if (o.t < 9) o.t += dt; } // (화면 한 장마다 — js/main.js overTick)
}

// 그 코스에 있는 것 모두. span: 출발 신호 문 기둥 [왼쪽, 오른쪽] m
export function buildOver(track, span = null) {
  const O = new Over(track), W = track.wallHalf, G = GATE, [gl, gr] = span || [W + 1.3, W + 1.3], c = (G.face[0] + G.face[1]) / 2, h = (G.face[1] - G.face[0]) / 2;
  if (track.block) { // 네모 세상 (js/block/models.js에서 잰 높이): 꽃·고드름이 달린 문은 숙이고 지나감, 아치는 사막 들머리
    O.bar(0, -10.6, 10.6, 5.85, 13.5, 0.9, { soft: true, id: 'gate' });
    BLOCK.gates.forEach((s, k) => O.bar(s, -10, 10, [5.5, 7, 7, 5.5, 7][k], 13, 1.5, { soft: true, id: 'stage' }));
    O.vault(612 - 2.1, 612 + 2.1, 9.5, 2, 2, { h: 10.3, b: 1.24, thick: 4, id: 'arch' });
    return O;
  }
  G.units.forEach((d, k) => O.bar(-c, d - G.unitW / 2, d + G.unitW / 2, G.chord[0] - G.hang - G.unitH, G.chord[0] - G.hang, h, { kg: OVER.lamp, id: `lamp${k}` })); // (들보보다 먼저: 앞으로 더 나와 있음)
  O.bar(0, -gr, gl, G.chord[0] - 0.06, G.chord[1] + 0.06, G.depth / 2 + 0.06, { id: 'beam' });
  if (track.tunnel) { // 도시 (js/env/cityground.js 굴 · js/env/cityshape.js 문): 빛 고리가 안쪽으로 0.3m 튀어나온 만큼 좁게
    O.vault(track.tunnel[0] - 0.4, track.tunnel[1] + 0.4, CITY.tunnel.wall - 0.25, 3.4, 2.5, { roof: CITY.roof - 0.25, b: 0.35, id: 'tunnel' });
    for (const s of CITY.arches) O.vault(s - 0.3, s + 0.3, 10.15 * 0.95, 3, 2.5, { h: 8.3 * 0.95, thick: 1.2, id: 'arch' });
    for (const s of CITY.mgates) { O.bar(s, -10.6, 10.6, 6.5, 11, 0.4, { id: 'mgate' }); for (const e of [1, -1]) O.bar(s, e > 0 ? 2.1 : -8.3, e > 0 ? 8.3 : -2.1, 5.45, 6.5, 0.42, { soft: true, id: 'lantern' }); }
  }
  const F = track.edge ? footbridge(track) : null; if (F) O.bar(F.s, -F.right, F.left, F.z0, F.z1, F.half, { id: 'bridge' }); // 서킷 육교
  // 다른 길 위로 지나가는 다리 (해안): 상판 밑면. 위 도로를 달리는 것에는 안 닿게 윗면보다 낮게
  if (track.bridge && !track.city) for (let i = 0, k = 0; i < track.count; i++) {
    if (!track.bridge[i] || (track.inGap && track.inGap(track.s[i])) || k-- > 0) continue;
    let under = false; for (let j = 0; j < track.count && !under; j += 2) under = track.z[j] < track.z[i] - 5 && Math.hypot(track.x[j] - track.x[i], track.y[j] - track.y[i]) < W * 2; if (!under) continue;
    k = Math.round(4 / track.seg); O.bar(track.s[i] + 2, -W - 0.4, W + 0.4, -1.4, -0.5, 2.1, { id: 'deck' });
  }
  return O;
}
