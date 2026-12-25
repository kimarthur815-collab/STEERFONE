// 네모 세상: 네모(복셀)를 쌓아 물건을 만들고 그물로 바꿈 (순수 JS — 화면·시험이 같이 씀)
//   같은 색·같은 밝기의 이웃 면은 하나로 이어 붙이고, 구석은 어둡게(AO), 해가 비치는 면·그늘진 면을 미리 구워 둠 → 그릴 때는 빛 셈이 거의 없음 (약한 기기에서도 가볍게)
//   자리: x 오른쪽 · y 위 · z 앞(보는 쪽). 색 번호 0은 빈칸, 나머지는 PAL
const f8 = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
export const PAL = [null]; const NAME = new Map();
// 색 등록: col('이름', 0xRRGGBB, 빛 0~1) → 번호. glow: 밤에 스스로 빛나는 정도
export function col(name, hex, glow = 0) { if (NAME.has(name)) return NAME.get(name); const i = PAL.length; if (i > 255) throw new Error('too many colours'); PAL.push([...f8(hex), Math.round(glow * 255)]); NAME.set(name, i); return i; }

export class Vox {
  constructor(nx, ny, nz) { this.nx = nx; this.ny = ny; this.nz = nz; this.v = new Uint8Array(nx * ny * nz); }
  in(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.nx && y < this.ny && z < this.nz; }
  get(x, y, z) { return this.in(x, y, z) ? this.v[x + this.nx * (y + this.ny * z)] : 0; }
  set(x, y, z, c) { if (this.in(x, y, z)) this.v[x + this.nx * (y + this.ny * z)] = c; return this; }
  box(x0, y0, z0, x1, y1, z1, c) { for (let z = Math.max(0, z0); z <= Math.min(this.nz - 1, z1); z++) for (let y = Math.max(0, y0); y <= Math.min(this.ny - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(this.nx - 1, x1); x++) this.v[x + this.nx * (y + this.ny * z)] = typeof c === 'function' ? c(x, y, z) : c; return this; }
  // 네모난 공: 가운데·반지름 (칸). c(x, y, z)면 자리마다 색. rnd: 겉을 들쭉날쭉하게 깎는 정도
  ball(cx, cy, cz, rx, ry, rz, c, rnd = 0, seed = 1) { for (let z = Math.floor(cz - rz); z <= cz + rz; z++) for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 + (rnd ? (h3(x, y, z, seed) - 0.5) * rnd : 0); if (d <= 1) this.set(x, y, z, typeof c === 'function' ? c(x, y, z) : c); } return this; }
  // 글자: 5×7 점글자를 (x, y)부터 앞면 z에. 한 칸 = k 네모
  text(str, x, y, z, c, k = 1) { let X = x; for (const ch of str) { const g = FONT[ch] || FONT[' ']; for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (g[r] & (16 >> q)) this.box(X + q * k, y + (6 - r) * k, z, X + q * k + k - 1, y + (6 - r) * k + k - 1, z, c); X += (ch === ' ' ? 3 : 6) * k; } return this; }
  turn(n) { let a = this; for (let q = 0; q < ((n % 4) + 4) % 4; q++) { const b = new Vox(a.nz, a.ny, a.nx); for (let z = 0; z < a.nz; z++) for (let y = 0; y < a.ny; y++) for (let x = 0; x < a.nx; x++) b.v[z + b.nx * (y + b.ny * (a.nx - 1 - x))] = a.v[x + a.nx * (y + a.ny * z)]; a = b; } return a; }
  // 반으로 줄인 모양 (멀리서 씀): 2×2×2칸에서 가장 많은 색 (겉에 드러난 앞·위 색을 더 침)
  half(need = 3) { const o = new Vox(Math.ceil(this.nx / 2), Math.ceil(this.ny / 2), Math.ceil(this.nz / 2)), cnt = new Map(); for (let z = 0; z < o.nz; z++) for (let y = 0; y < o.ny; y++) for (let x = 0; x < o.nx; x++) { cnt.clear(); let n = 0; for (let q = 0; q < 8; q++) { const c = this.get(x * 2 + (q & 1), y * 2 + ((q >> 1) & 1), z * 2 + (q >> 2)); if (c) { n++; const X = x * 2 + (q & 1), Y = y * 2 + ((q >> 1) & 1), Z = z * 2 + (q >> 2); cnt.set(c, (cnt.get(c) || 0) + 1 + (this.get(X, Y, Z + 1) ? 0 : 0.9) + (this.get(X, Y + 1, Z) ? 0 : 0.5) + (this.get(X + 1, Y, Z) && this.get(X - 1, Y, Z) ? 0 : 0.3)); } } if (n < need) continue; let b = 0, m = 0; for (const [c, k] of cnt) if (k > m) { m = k; b = c; } o.v[x + o.nx * (y + o.ny * z)] = b; } return o; }
}
export const h3 = (x, y, z, s = 0) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1440662683) + Math.imul(s | 0, 974711)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// 5×7 점글자 (직접 찍음)
const FONT = {}; { const L = `A01110100011000111111100011000110001 B11110100011000111110100011000111110 C01110100011000010000100001000101110 D11110100011000110001100011000111110 E11111100001000011110100001000011111 F11111100001000011110100001000010000 G01110100011000010111100011000101110 H10001100011000111111100011000110001 I01110001000010000100001000010001110 J00111000100001000010000101001001100 K10001100101010011000101001001010001 L10000100001000010000100001000011111 M10001110111010110101100011000110001 N10001110011010110011100011000110001 O01110100011000110001100011000101110 P11110100011000111110100001000010000 Q01110100011000110001101011001001101 R11110100011000111110101001001010001 S01111100001000001110000010000111110 T11111001000010000100001000010000100 U10001100011000110001100011000101110 V10001100011000110001100010101000100 W10001100011000110101101011101110001 X10001100010101000100010101000110001 Y10001100010101000100001000010000100 Z11111000010001000100010001000011111`;
  for (const w of L.split(/\s+/)) if (/^[A-Z][01]{35}$/.test(w)) FONT[w[0]] = Array.from({ length: 7 }, (_, r) => parseInt(w.slice(1 + r * 5, 6 + r * 5), 2)); }
Object.assign(FONT, { ' ': [0, 0, 0, 0, 0, 0, 0], 0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [31, 2, 4, 2, 1, 17, 14], 4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12], '!': [4, 4, 4, 4, 4, 0, 4], '-': [0, 0, 0, 31, 0, 0, 0], '>': [8, 4, 2, 1, 2, 4, 8] });
export const textWidth = (str, k = 1) => { let w = 0; for (const ch of str) w += (ch === ' ' ? 3 : 6) * k; return w - k; };

// 면 여섯: 축 a 방향 s, 면 안의 두 축 u·w (u × w = 바깥쪽)
const DIR = [[0, 1, 1, 2], [0, -1, 2, 1], [1, 1, 2, 0], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 1, 0]], AO = [0.5, 0.68, 0.85, 1];
// 그물로: u 네모 한 변 (m) · sun 해 쪽 (모델 좌표, 길이 1 — 없으면 고르게) · org 모델의 어디가 (0,0,0)인가 (칸, 기본은 바닥 가운데) · floor 바닥에 닿은 아랫면은 뺌
// → { p 자리, c [r, g, b, 해 0~255], e [구석 밝기, 스스로 빛남, 위 255·옆 128·아래 0, 흔들림], ix }  (js/env/blockmat.js가 읽음)
export function meshVox(v, { u = 0.5, sun = null, org = null, floor = true, sway = null, ao = true } = {}) {
  const N = [v.nx, v.ny, v.nz], O = org || [v.nx / 2, 0, v.nz / 2], P = [], C = [], E = [], I = [], full = (a, b, c) => v.get(a, b, c) !== 0, q = [0, 0, 0], t = [0, 0, 0];
  const lit = (x, y, z) => { // 해 쪽으로 막힌 데가 없나 (반 칸씩)
    let X = x, Y = y, Z = z; for (let k = 0; k < 96; k++) { X += sun[0] * 0.5; Y += sun[1] * 0.5; Z += sun[2] * 0.5; const a = Math.floor(X), b = Math.floor(Y), c = Math.floor(Z); if (b >= v.ny || a < -1 || c < -1 || a > v.nx || c > v.nz || b < 0) return true; if (v.get(a, b, c)) return false; } return true; };
  for (let d = 0; d < 6; d++) {
    const [a, s, uu, ww] = DIR[d], nu = N[uu], nw = N[ww], mask = new Int32Array(nu * nw), nl = sun ? Math.max(0, (a === 0 ? sun[0] : a === 1 ? sun[1] : sun[2]) * s) : a === 1 ? (s > 0 ? 1 : 0) : 0.5, up = a === 1 ? (s > 0 ? 255 : 0) : 128;
    for (let k = 0; k < N[a]; k++) {
      let any = false; if (floor && d === 3 && k === 0) continue;
      for (let j = 0; j < nw; j++) for (let i = 0; i < nu; i++) {
        q[a] = k; q[uu] = i; q[ww] = j; const c0 = v.v[q[0] + v.nx * (q[1] + v.ny * q[2])]; let m = 0;
        if (c0) { t[0] = q[0]; t[1] = q[1]; t[2] = q[2]; t[a] += s; if (!full(t[0], t[1], t[2])) {
          let ap = 255; if (ao) { ap = 0; for (let n = 0; n < 4; n++) { const su = n === 1 || n === 2 ? 1 : -1, sw = n > 1 ? 1 : -1, e = (x, y) => { const r = [t[0], t[1], t[2]]; r[uu] += x; r[ww] += y; return full(r[0], r[1], r[2]) || (r[1] < 0 && floor) ? 1 : 0; }, s1 = e(su, 0), s2 = e(0, sw); ap |= (s1 && s2 ? 0 : 3 - s1 - s2 - e(su, sw)) << (n * 2); } }
          const vis = sun && nl > 0 ? (lit(t[0] + 0.5 - (a === 0 ? s * 0.45 : 0), t[1] + 0.5 - (a === 1 ? s * 0.45 : 0), t[2] + 0.5 - (a === 2 ? s * 0.45 : 0)) ? 1 : 0) : 1;
          m = c0 | (ap << 8) | (vis << 16) | (1 << 17); any = true; } }
        mask[j * nu + i] = m;
      }
      if (!any) continue;
      for (let j = 0; j < nw; j++) for (let i = 0; i < nu;) {
        const m = mask[j * nu + i]; if (!m) { i++; continue; } const A = [(m >> 8) & 3, (m >> 10) & 3, (m >> 12) & 3, (m >> 14) & 3], hu = A[0] === A[1] && A[3] === A[2], hw = A[0] === A[3] && A[1] === A[2];
        let w = 1, h = 1; if (hu) while (i + w < nu && mask[j * nu + i + w] === m) w++; if (hw) grow: while (j + h < nw) { for (let x = 0; x < w; x++) if (mask[(j + h) * nu + i + x] !== m) break grow; h++; }
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask[(j + y) * nu + i + x] = 0;
        const b = P.length / 3, col8 = PAL[m & 255], S = Math.round(255 * nl * ((m >> 16) & 1)); for (let n = 0; n < 4; n++) { q[a] = k + (s > 0 ? 1 : 0); q[uu] = i + (n === 1 || n === 2 ? w : 0); q[ww] = j + (n > 1 ? h : 0); P.push((q[0] - O[0]) * u, (q[1] - O[1]) * u, (q[2] - O[2]) * u); C.push(col8[0], col8[1], col8[2], S); E.push(Math.round(255 * AO[A[n]]), col8[3], up, sway ? Math.round(255 * sway(q[0], q[1], q[2])) : 0); }
        const fl = A[0] + A[2] < A[1] + A[3] ? 1 : 0; I.push(b + fl, b + 1 + fl, b + 2 + fl, b + fl, b + 2 + fl, b + ((3 + fl) & 3)); i += w;
      }
    }
  }
  return { p: new Float32Array(P), c: new Uint8Array(C), e: new Uint8Array(E), ix: P.length / 3 > 65535 ? new Uint32Array(I) : new Uint16Array(I) };
}
// 해가 비칠 때 바닥에 지는 그림자 (칸 k m): 모델 바닥 가운데 기준 → { x0, y0, w, h, a } (게임 좌표 x 동쪽 · y 북쪽 = −z). sun은 meshVox와 같은 모델 좌표
export function shadowOf(v, u, sun, k = 0.5, org = null) {
  const O = org || [v.nx / 2, 0, v.nz / 2], S = new Set(), sx = -sun[0] / Math.max(0.12, sun[1]), sz = -sun[2] / Math.max(0.12, sun[1]); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const n = Math.max(1, Math.round(u / k));
  for (let z = 0; z < v.nz; z++) for (let y = 0; y < v.ny; y++) for (let x = 0; x < v.nx; x++) if (v.v[x + v.nx * (y + v.ny * z)]) for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const Y = (y + 0.5 - O[1]) * u, X = Math.floor(((x + (a + 0.5) / n - O[0]) * u + sx * Y) / k), W = Math.floor(-((z + (b + 0.5) / n - O[2]) * u + sz * Y) / k); if (Math.abs(X) > 400 || Math.abs(W) > 400) continue; S.add((X + 512) * 1024 + W + 512); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, W); y1 = Math.max(y1, W); }
  const w = x1 - x0 + 1, h = y1 - y0 + 1; let a = new Uint8Array(Math.max(0, w * h)); for (const q of S) a[((q % 1024) - 512 - y0) * w + Math.floor(q / 1024) - 512 - x0] = 1;
  for (let r = 0; r < 3; r++) { const b = a.slice(), g = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : b[j * w + i]); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!b[j * w + i]) { const n = g(i - 1, j) + g(i + 1, j) + g(i, j - 1) + g(i, j + 1); if (n > 2 || (n === 2 && ((g(i - 1, j) && g(i + 1, j)) || (g(i, j - 1) && g(i, j + 1))))) a[j * w + i] = 1; } } // 자잘한 구멍은 메움 (바닥이 얼룩덜룩해 보이지 않게)
  return { x0, y0, w, h, a };
}
