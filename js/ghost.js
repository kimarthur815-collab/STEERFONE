// 가장 빠른 바퀴 저장 + 유령 차 (v0.103 사용자 요청, 사용자 결정 '맵·탈것마다 따로')
// 자유 주행에서 결승선을 지날 때마다 새 테이프에 내 모습을 적고, 가장 빠르면 그 바퀴를 통째로 기기에 저장 → 다음 바퀴부터 유령이 그 길을 그대로 달림.
// 순수 JS (게임·시험이 같이 씀). 그림은 js/env/ghostview.js
export const GHOST = { hz: 20, max: 600 }; // 1초에 몇 번 적나, 이보다 긴 바퀴(초)는 안 적음

// 적는 것: 자리(mm), 각도·속도(작은 단위로 반올림) + 표시
const POS = ['x', 'y', 'z'];
const VAL = [['heading', 5000], ['pitch', 8000], ['roll', 5000], ['u', 100], ['v', 100], ['delta', 8000], ['accLat', 100], ['accLong', 100]];
const FLAGS = ['boost', 'robot', 'air', 'down', 'out', 'drift'];
const ANG = new Set(['heading', 'roll']);
const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

export class LapTape {
  constructor() { this.reset(); }
  reset() { this.n = 0; this.t = []; this.p = []; this.a = []; this.f = []; }
  // t = 이 바퀴 시각, v = 보이는 모습 (main.js viewOf 모양)
  add(t, v) {
    if (t > GHOST.max || (this.n && t - this.t[this.n - 1] < 1 / GHOST.hz - 1e-6)) return;
    for (const k of POS) this.p.push(v[k]);
    for (const [k] of VAL) this.a.push(ANG.has(k) ? wrap(+v[k] || 0) : +v[k] || 0);
    let fl = 0;
    FLAGS.forEach((k, j) => { if (v[k]) fl |= 1 << j; });
    this.f.push(fl); this.t.push(t); this.n++;
  }
  get end() { return this.n ? this.t[this.n - 1] : 0; }
  // 시각 t의 모습을 out에 (두 기록 사이를 섞음). 테이프가 끝났으면 null
  pose(t, out) {
    if (this.n < 2 || t < this.t[0] - 0.3 || t > this.end + 0.1) return null;
    let lo = 0, hi = this.n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.t[m] <= t) lo = m; else hi = m; }
    const A = this.p, B = this.a, K = VAL.length, ta = this.t[lo], tb = this.t[hi], k = tb > ta ? Math.min(1.5, Math.max(0, (t - ta) / (tb - ta))) : 0;
    const hop = Math.abs(A[hi * 3] - A[lo * 3]) + Math.abs(A[hi * 3 + 1] - A[lo * 3 + 1]) > 9, s = k < 0.5 ? lo : hi; // 복귀로 옮겨진 데는 섞지 않음
    POS.forEach((n, j) => { const a = A[lo * 3 + j], b = A[hi * 3 + j]; out[n] = hop ? A[s * 3 + j] : a + (b - a) * k; });
    VAL.forEach(([n], j) => { const a = B[lo * K + j], b = B[hi * K + j], d = ANG.has(n) ? wrap(b - a) : b - a; out[n] = hop || Math.abs(d) > 1.5 && ANG.has(n) ? B[s * K + j] : a + d * k; });
    FLAGS.forEach((n, j) => { out[n] = !!(this.f[s] & (1 << j)); });
    return out;
  }
  // 글자로 줄여 담기 (한 바퀴 50초 = 약 40KB)
  pack() {
    const n = this.n, K = VAL.length, i32 = new Int32Array(n * 3), i16 = new Int16Array(n * K + n), u8 = new Uint8Array(n);
    for (let i = 0; i < n * 3; i++) i32[i] = Math.round(this.p[i] * 1000);
    const c16 = (v) => Math.max(-32767, Math.min(32767, Math.round(v)));
    for (let i = 0; i < n; i++) { for (let j = 0; j < K; j++) i16[i * K + j] = c16(this.a[i * K + j] * VAL[j][1]); i16[n * K + i] = c16((i ? this.t[i] - this.t[i - 1] : this.t[0]) * 10000); u8[i] = this.f[i]; }
    const b = new Uint8Array(i32.byteLength + i16.byteLength + n);
    b.set(new Uint8Array(i32.buffer), 0); b.set(new Uint8Array(i16.buffer), i32.byteLength); b.set(u8, i32.byteLength + i16.byteLength);
    let s = '';
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
    return { n, d: btoa(s) };
  }
  static unpack({ n, d }) {
    const K = VAL.length, s = atob(d), b = new Uint8Array(s.length), T = new LapTape();
    if (!(n > 1) || b.length !== n * 12 + n * (K + 1) * 2 + n) return null;
    for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i);
    const i32 = new Int32Array(b.buffer, 0, n * 3), i16 = new Int16Array(b.buffer, n * 12, n * (K + 1));
    let t = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < 3; j++) T.p.push(i32[i * 3 + j] / 1000);
      for (let j = 0; j < K; j++) T.a.push(i16[i * K + j] / VAL[j][1]);
      T.t.push((t += i16[n * K + i] / 10000)); T.f.push(b[n * 12 + n * (K + 1) * 2 + i]);
    }
    T.n = n;
    return T;
  }
}

// ---------- 기기에 저장 (맵·탈것마다 하나) ----------
// len: 코스 길이 — 나중에 코스가 바뀌면 옛 기록은 안 씀
const key = (map, kind) => `steerfone.best.${map}.${kind}`;
export function loadBest(map, kind, len) {
  try {
    const o = JSON.parse(localStorage.getItem(key(map, kind)) || 'null');
    if (!o || o.v !== 1 || !(o.t > 0) || Math.abs(o.len - len) > 1) return null;
    const tape = LapTape.unpack(o);
    return tape ? { t: o.t, tape } : null;
  } catch (e) { return null; }
}
export function saveBest(map, kind, len, t, tape) {
  try { localStorage.setItem(key(map, kind), JSON.stringify({ v: 1, t: +t.toFixed(3), len: +len.toFixed(1), ...tape.pack() })); return true; } catch (e) { return false; } // (저장 안 되는 브라우저: 이번 판에서만)
}
