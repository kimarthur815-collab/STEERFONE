// 겨울 산장 길 그림 (v0.143): 눈이 다져진 아스팔트(바퀴 자국 둘은 검게 드러남) · 눈 쌓인 갓길 · 호수 위 얼음길
import * as THREE from 'three';

export function* winterRoad(R, canvasTex, rng) {
  const ppm = 40, len = 48, W = Math.round(2 * R * ppm), H = len * ppm;
  const wrap = (g, h, f) => { for (const o of [-h, 0, h]) { g.save(); g.translate(0, o); f(); g.restore(); } };
  const blob = (g, x, y, rr, c, a, sx = 1) => { g.save(); g.translate(x, y); g.scale(sx, 1); const q = g.createRadialGradient(0, 0, 0, 0, 0, rr); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(-rr, -rr, 2 * rr, 2 * rr); g.restore(); };
  const road = canvasTex(W, H, (g, w, h) => {
    const r = rng(143); g.fillStyle = '#4b5058'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 24000; i++) { const v = 52 + r() * 56 | 0; g.fillStyle = `rgba(${v},${v + 3},${v + 9},0.5)`; g.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6); }
    const lw = 0.18 * ppm, inset = 0.42 * ppm; g.fillStyle = '#e4e8ee'; g.fillRect(inset, 0, lw, h); g.fillRect(w - inset - lw, 0, lw, h);
    for (const c of [0.25, 0.75]) for (let k = 0; k < 4; k++) g.fillRect(c * w - lw / 2, (k + 0.3) * 12 * ppm, lw, 4 * ppm); // (v0.212) 차로 사이 점선: 다른 맵과 같게 4m 긋고 8m 띄움 (위에 눈이 살짝 덮임)
    g.fillStyle = '#d9a93c'; g.fillRect(w / 2 - lw * 0.62, 0, lw * 1.24, h);
    // 다져진 눈: 가장자리·가운데는 하얗게, 바퀴가 다닌 네 줄은 드러남
    const snow = (c, half, a) => { const q = g.createLinearGradient((c - half) * w, 0, (c + half) * w, 0); q.addColorStop(0, 'rgba(206,217,233,0)'); q.addColorStop(0.5, `rgba(206,217,233,${a})`); q.addColorStop(1, 'rgba(206,217,233,0)'); g.fillStyle = q; g.fillRect((c - half) * w, 0, 2 * half * w, h); };
    snow(0, 0.17, 0.96); snow(1, 0.17, 0.96); snow(0.5, 0.11, 0.5); snow(0.25, 0.07, 0.32); snow(0.75, 0.07, 0.32);
    for (let i = 0; i < 260; i++) { const side = r(), edge = r() * r(), x = side < 0.4 ? edge * w * 0.3 : side < 0.8 ? w - edge * w * 0.3 : w * (0.4 + 0.2 * r()), y = r() * h, rr = 12 + r() * 46, a = 0.22 + r() * 0.4, sx = 0.35 + r() * 0.5; wrap(g, h, () => blob(g, x, y, rr, '212,222,237', a, sx)); }
    for (let i = 0; i < 9000; i++) { const e = r() * r() * 0.5, x = (r() < 0.5 ? e : 1 - e) * w; g.fillStyle = `rgba(${222 + r() * 30 | 0},${230 + r() * 24 | 0},245,${0.25 + r() * 0.5})`; const z = 1 + r() * 2; g.fillRect(x, r() * h, z, z); }
  });
  yield; const side = (flip) => canvasTex(96, 480, (g, w, h) => {
    const r = rng(77); if (flip) { g.translate(w, 0); g.scale(-1, 1); } g.fillStyle = '#d3dcea'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i++) { const x = r() * w, y = r() * h, rr = 8 + r() * 26, c = r() < 0.5 ? '240,246,255' : '168,182,206'; wrap(g, h, () => blob(g, x, y, rr, c, 0.35)); }
    for (let i = 0; i < 2600; i++) { const v = 196 + r() * 56 | 0; g.fillStyle = `rgba(${v},${v + 4 > 255 ? 255 : v + 4},255,0.55)`; g.fillRect(r() * w, r() * h, 1.6, 1.6); }
  });
  // 얼음: 짙은 청록 + 굵고 가는 하얀 금 + 기포 + 쓸린 눈
  const iceLen = 40, ice = canvasTex(1024, 2048, (g, w, h) => {
    const r = rng(9); g.fillStyle = '#2d4f66'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h, rr = 70 + r() * 220, c = r() < 0.55 ? '70,118,146' : '18,42,62'; wrap(g, h, () => blob(g, x, y, rr, c, 0.4)); }
    const crack = (x, y, a, n, wd, al) => { const pts = [[x, y]]; for (let i = 0; i < n; i++) { a += (r() - 0.5) * 0.75; x += Math.cos(a) * 26; y += Math.sin(a) * 26; pts.push([x, y]); if (r() < 0.1 && wd > 1.2) crack(x, y, a + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6), n * 0.45 | 0, wd * 0.55, al * 0.8); }
      wrap(g, h, () => { g.lineJoin = 'round'; for (const [k, q] of [[4.5, 0.12], [1, 1]]) { g.strokeStyle = `rgba(208,232,246,${al * q})`; g.lineWidth = wd * k; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); } }); };
    for (let i = 0; i < 16; i++) crack(r() * w, r() * h, r() * 6.28, 24 + r() * 30 | 0, 2.2 + r() * 1.6, 0.55); for (let i = 0; i < 46; i++) crack(r() * w, r() * h, r() * 6.28, 8 + r() * 14 | 0, 1, 0.4);
    for (let i = 0; i < 500; i++) { g.strokeStyle = `rgba(220,238,248,${0.08 + r() * 0.16})`; g.lineWidth = 1; g.beginPath(); g.arc(r() * w, r() * h, 1.5 + r() * 6, 0, 6.3); g.stroke(); }
    for (let i = 0; i < 130; i++) { const e = r(), x = e < 0.6 ? (r() < 0.5 ? r() * r() * 0.22 : 1 - r() * r() * 0.22) * w : r() * w, y = r() * h, rr = 24 + r() * 90, a = e < 0.6 ? 0.5 : 0.2; wrap(g, h, () => blob(g, x, y, rr, '214,226,240', a, 0.3 + r() * 0.5)); }
  });
  ice.colorSpace = THREE.SRGBColorSpace;
  yield; return { road, len, left: side(false), right: side(true), ice, iceLen };
}
