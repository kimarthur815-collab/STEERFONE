// 도시: 길 자리마다 앞 건물에 안 가리고 보이는 것 (v0.212 사용자 "그리고 도시 맵 최적화해 너무 헥걸려"). 미리 셈해 둔 표(tools/city-vis.py)를 읽음. 순수 JS
//   화면 안에 들어오는 건물·물건은 600개쯤인데 정말 보이는 건 100개쯤 → 나머지는 그래픽 칩에 안 보냄 (젖은 길에 비친 그림도 같은 표로)
import { CITY, alleyAt } from '../city.js';

const HIGH = 4.6, TOP = 10; // 길에서 이보다 높으면 높이 뜬 자리의 표, 이보다 더 높으면 표가 없음 (m)
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export class CityVis {
  // J: { n 물건 수, cell 칸 길이 m, cells 코스 칸 수, alley 골목 칸 수, low·high 칸마다 물건 하나가 한 비트 (바로 앞 칸과 다른 데만 1 — 압축이 잘 되게) }
  constructor(J, track) {
    Object.assign(this, { track, cell: J.cell, cells: J.cells, alley: J.alley, h: -1, q: {} }); const b = Math.ceil(J.n / 8), N = J.cells + J.alley, un = (s) => { const a = bytes(s); for (let i = b; i < a.length; i++) a[i] ^= a[i - b]; return a; }, lo = un(J.low), hi = un(J.high);
    // 칸이 바뀔 때 갑자기 나타나지 않게 앞뒤 칸에서 보이는 것까지
    const wide = (up) => Array.from({ length: N }, (_, c) => { const o = new Uint8Array(b), ring = c < J.cells; for (const d of [-1, 0, 1]) { const k = ring ? (c + d + J.cells) % J.cells : c + d; if (!ring && (k < J.cells || k >= N)) continue; for (let i = 0; i < b; i++) o[i] |= lo[k * b + i] | (up ? hi[k * b + i] : 0); } return o; });
    this.low = wide(false); this.high = wide(true);
  }
  // 카메라 자리 (게임 좌표) → 보이는 것의 비트. 표가 없는 자리(길 밖·고가 밑·아주 높은 데)면 null = 다 그림
  at(x, y, z) {
    const t = this.track, q = t.closest(x, y, this.h, z, this.q), up = z - q.z; this.h = q.i; let c = -1, a = up;
    if (Math.abs(q.d) < t.wallHalf + 0.5) c = Math.floor(q.s / this.cell) % this.cells;
    if (c < 0 || a < -0.3 || a > TOP) { a = z - CITY.street; const A = a > -0.3 && a < TOP ? alleyAt(x, y) : null; if (!A || A.d > CITY.alley.half + 0.5) return null; c = this.cells + Math.min(this.alley - 1, Math.floor(A.s / this.cell)); }
    return (a < HIGH ? this.low : this.high)[c];
  }
}
// tools/city-vis.json(칸마다 base64) → 위 모양
export function packVis(V) {
  const b = Math.ceil(V.n / 8), join = (L) => { const a = new Uint8Array(L.length * b); L.forEach((s, i) => a.set(bytes(s), i * b)); return a; }, lo = join(V.see), hi = join(V.high).map((x, i) => x & ~lo[i]);
  const pack = (a) => { const d = a.slice(); for (let i = a.length - 1; i >= b; i--) d[i] ^= a[i - b]; let s = ''; for (const x of d) s += String.fromCharCode(x); return btoa(s); };
  return { n: V.n, cell: V.cell, cells: V.cells, alley: V.alley, low: pack(lo), high: pack(hi) };
}
