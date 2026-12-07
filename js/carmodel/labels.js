// 핸들 글씨·눈금 그림판 (v0.022 핸들 후보): 1024×512, 8×4칸 (칸 하나 128×128). 흰 글씨 + 투명 바탕
// cabin.js는 칸 번호로 uv만 씀 (순수 JS), materials.js가 그림을 그림
export const LABELS = [
  'PIT', 'RADIO', 'DRINK', 'FLASH', 'LIGHT', 'WIPER', 'N', 'OK',
  'TC', 'ABS', 'MAP', 'BB', 'MENU', 'BOX', 'PL', 'IGN',
  '@dial12', '@dial8', '@up', '@down', '+', '−', '@roll', 'START',
  'ENG', 'PAGE', 'MARK', 'ACK', '@dot', '', '', '',
];
export const ATLAS = { w: 1024, h: 512, cols: 8, rows: 4 };

// 칸 이름 → uv 네모 [u0, v0, u1, v1] (v는 아래가 0)
export function labelUV(name) {
  const i = LABELS.indexOf(name);
  if (i < 0) throw new Error(`label ${name}`);
  const c = i % ATLAS.cols, r = Math.floor(i / ATLAS.cols);
  const du = 1 / ATLAS.cols, dv = 1 / ATLAS.rows;
  return [c * du, 1 - (r + 1) * dv, (c + 1) * du, 1 - r * dv];
}

// 그리기 (캔버스 2D): 글씨는 칸 가운데, 크기 = 칸의 약 40%
export function drawLabels(g) {
  const { w, h, cols, rows } = ATLAS, cw = w / cols, ch = h / rows;
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#f4f4f2';
  g.strokeStyle = '#f4f4f2';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  LABELS.forEach((name, i) => {
    if (!name) return;
    const cx = (i % cols) * cw + cw / 2, cy = Math.floor(i / cols) * ch + ch / 2;
    g.save();
    g.translate(cx, cy);
    if (name === '@dial12' || name === '@dial8') {
      // 다이얼 둘레 눈금 (위 = 1번, 시계 방향) + 큰 눈금마다 숫자
      const n = name === '@dial12' ? 12 : 8, a0 = -Math.PI * 0.75, a1 = Math.PI * 0.75;
      g.lineCap = 'round';
      for (let k = 0; k < n; k++) {
        const a = a0 + ((a1 - a0) * k) / (n - 1), big = k % (n === 12 ? 3 : 7) === 0;
        g.lineWidth = big ? 5 : 3.5;
        g.beginPath();
        g.moveTo(Math.sin(a) * 41, -Math.cos(a) * 41);
        g.lineTo(Math.sin(a) * (big ? 50 : 47), -Math.cos(a) * (big ? 50 : 47));
        g.stroke();
        if (big || n === 8) {
          g.font = '700 13px Arial, Helvetica, sans-serif';
          g.fillText(String(k + 1), Math.sin(a) * 58, -Math.cos(a) * 58);
        }
      }
    } else if (name === '@up' || name === '@down') {
      g.beginPath();
      const s = name === '@up' ? -1 : 1;
      g.moveTo(-22, -s * 12); g.lineTo(22, -s * 12); g.lineTo(0, s * 16); g.closePath();
      g.fill();
    } else if (name === '@roll') {
      // 엄지 휠 옆 위·아래 화살표
      g.beginPath(); g.moveTo(-14, -20); g.lineTo(14, -20); g.lineTo(0, -40); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(-14, 20); g.lineTo(14, 20); g.lineTo(0, 40); g.closePath(); g.fill();
    } else if (name === '@dot') {
      g.beginPath(); g.arc(0, 0, 18, 0, Math.PI * 2); g.fill();
    } else {
      const px = name.length <= 2 ? 50 : name.length <= 4 ? 42 : 34;
      g.font = `800 ${px}px "Arial Narrow", Arial, Helvetica, sans-serif`;
      g.scale(name.length >= 5 ? 0.86 : 1, 1);
      g.fillText(name, 0, 2);
    }
    g.restore();
  });
}
