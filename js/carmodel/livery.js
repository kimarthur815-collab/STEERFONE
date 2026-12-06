// 도색 그림 (캔버스 한 장 = 판 다섯 개: 오른쪽 옆, 왼쪽 옆, 위, 앞, 뒤). 차 좌표(m)로 그림
// livery = { base: '#b5121b', second: '#111214', stripe: '#f3f1ea', number: '7', style: 'solid' | 'stripes' | 'twotone' }
// 이름·로고는 게임 이름(STEERFONE)만 씀 (실제 회사·스폰서 없음)

// 판 자리 (uv: x, y, 너비, 높이 — 아래가 v 0)
export const TILES = [
  [0, 0.75, 1, 0.25], // 0 오른쪽 옆: u = 앞쪽으로 갈수록 커짐, v = 높이/1.25
  [0, 0.5, 1, 0.25], // 1 왼쪽 옆: u = 뒤쪽으로 갈수록 커짐
  [0, 0, 0.5, 0.5], // 2 위: u = (x+1)/2, v = (z+2.3)/4.6
  [0.5, 0.25, 0.5, 0.25], // 3 앞: u = (1−x)/2 (앞에서 보면 글씨가 바로)
  [0.5, 0, 0.5, 0.25], // 4 뒤: u = (x+1)/2
  [0, 0, 0, 0],
];

export function drawLivery(livery = {}, { size = 2048 } = {}) {
  const L = { base: '#a8121c', second: '#121315', stripe: '#f2f0ea', number: '7', style: 'solid', ...livery };
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const S = size;
  g.fillStyle = L.base;
  g.fillRect(0, 0, S, S);

  // 판 안 좌표 (u, v 0~1) → 캔버스 픽셀
  const tileXY = (ti, u, v) => {
    const t = TILES[ti];
    return [(t[0] + u * t[2]) * S, (1 - (t[1] + v * t[3])) * S];
  };
  // 옆 판: 차 좌표 (z, y) → 캔버스 (오른쪽 옆은 앞이 오른쪽)
  const side = (ti, z, y) => tileXY(ti, ti === 0 ? 1 - (z + 2.3) / 4.6 : (z + 2.3) / 4.6, y / 1.25);
  const pxPerM = S / 4.6;
  const withTile = (ti, fn) => {
    const t = TILES[ti];
    g.save();
    g.beginPath();
    g.rect(t[0] * S, (1 - t[1] - t[3]) * S, t[2] * S, t[3] * S);
    g.clip();
    fn();
    g.restore();
  };
  const sidePoly = (ti, pts, fill) => {
    g.beginPath();
    pts.forEach(([z, y], i) => { const [x, yy] = side(ti, z, y); if (i) g.lineTo(x, yy); else g.moveTo(x, yy); });
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };

  for (const ti of [0, 1]) {
    withTile(ti, () => {
      if (L.style === 'twotone') {
        // 아래는 어둡게, 앞바퀴 뒤에서 뒤로 갈수록 올라가는 경계 + 흰 줄
        const edge = [[-2.4, 0.36], [-0.85, 0.36], [0.2, 0.42], [1.2, 0.56], [2.4, 0.66]];
        sidePoly(ti, [...edge, [2.4, -0.1], [-2.4, -0.1]], L.second);
        g.lineWidth = 0.022 * pxPerM; g.strokeStyle = L.stripe;
        g.beginPath(); edge.forEach(([z, y], i) => { const [x, yy] = side(ti, z, y + 0.018); if (i) g.lineTo(x, yy); else g.moveTo(x, yy); }); g.stroke();
      }
      if (L.style === 'stripes') {
        // 옆 아래 가는 줄 두 개
        for (const [y, w] of [[0.235, 0.03], [0.285, 0.012]]) sidePoly(ti, [[-2.4, y], [2.4, y], [2.4, y + w], [-2.4, y + w]], L.stripe);
      }
      // 번호판: 문 가운데 흰 둥근 사각형 + 큰 번호
      const [cx, cy] = side(ti, 0.04, 0.56);
      const bw = 0.42 * pxPerM, bh = 0.34 * (S * 0.25 / 1.25) * 1.0;
      g.fillStyle = '#e6e4de';
      roundRect(g, cx - bw / 2, cy - bh / 2, bw, bh, 0.05 * pxPerM);
      g.fill();
      g.fillStyle = '#101113';
      g.font = `900 ${Math.round(bh * 0.92)}px "Arial Black", Arial, Helvetica, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.save();
      g.translate(cx, cy + bh * 0.04);
      g.scale(1, 1);
      g.fillText(L.number, 0, 0);
      g.restore();
      // 안전 표시 (국제 규정 모양): 빨간 원 + 흰 E (소화기), 파란 삼각형 + 흰 번개 (전원 차단)
      {
        const pz = (S * 0.25) / 1.25, r = 0.035 * pz;
        const [ex, ey] = side(ti, -0.52, 0.735), [bx, by] = side(ti, -0.43, 0.745);
        g.fillStyle = '#f2f2ee'; g.beginPath(); g.arc(ex, ey, r * 1.12, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#c4161c'; g.beginPath(); g.arc(ex, ey, r, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffffff'; g.font = `900 ${Math.round(r * 1.3)}px Arial, Helvetica, sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('E', ex, ey + r * 0.05);
        const tr = r * 1.25;
        g.fillStyle = '#f2f2ee'; g.beginPath(); g.moveTo(bx, by - tr * 1.12); g.lineTo(bx + tr * 1.1, by + tr * 0.7); g.lineTo(bx - tr * 1.1, by + tr * 0.7); g.closePath(); g.fill();
        g.fillStyle = '#1554a8'; g.beginPath(); g.moveTo(bx, by - tr); g.lineTo(bx + tr * 0.95, by + tr * 0.6); g.lineTo(bx - tr * 0.95, by + tr * 0.6); g.closePath(); g.fill();
        g.fillStyle = '#ffffff'; g.beginPath();
        g.moveTo(bx + tr * 0.12, by - tr * 0.6); g.lineTo(bx - tr * 0.22, by + tr * 0.08); g.lineTo(bx + tr * 0.02, by + tr * 0.08);
        g.lineTo(bx - tr * 0.12, by + tr * 0.5); g.lineTo(bx + tr * 0.24, by - tr * 0.12); g.lineTo(bx, by - tr * 0.12); g.closePath(); g.fill();
      }
      // 뒤펜더에 작은 이름
      const [nx, ny] = side(ti, 1.55, 0.47);
      g.fillStyle = L.style === 'twotone' ? L.stripe : 'rgba(255,255,255,0.92)';
      g.font = `800 ${Math.round(0.07 * (S * 0.25 / 1.25))}px Arial, Helvetica, sans-serif`;
      g.fillText('STEERFONE', nx, ny);
    });
  }
  // 위 판: 줄무늬면 가운데 두 줄 + 지붕 번호 (위에서 보면 앞쪽이 글자 위)
  withTile(2, () => {
    if (L.style === 'stripes') {
      for (const x0 of [-0.2, 0.06]) {
        const [a] = tileXY(2, (x0 + 1) / 2, 0), [b] = tileXY(2, (x0 + 0.14 + 1) / 2, 0);
        g.fillStyle = L.stripe;
        g.fillRect(a, 0, b - a, S);
      }
    }
    const [cx, cy] = tileXY(2, 0.5, (0.56 + 2.3) / 4.6);
    const pxX = (TILES[2][2] * S) / 2, pxZ = (TILES[2][3] * S) / 4.6; // 1m당 픽셀 (가로 x, 세로 z)
    const bw = 0.4 * pxX, bh = 0.3 * pxZ;
    g.save();
    g.translate(cx, cy);
    g.scale(1, -1); // 위 판은 위아래가 뒤집혀 붙음
    g.fillStyle = '#e6e4de';
    roundRect(g, -bw / 2, -bh / 2, bw, bh, 0.04 * pxX);
    g.fill();
    g.fillStyle = '#101113';
    g.font = `900 ${Math.round(bh * 0.95)}px "Arial Black", Arial, Helvetica, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.scale((pxX / pxZ) * 0.85, 1); // 판 픽셀이 x·z로 크기가 달라서 글자 폭을 맞춤
    g.fillText(L.number, 0, bh * 0.04);
    g.restore();
  });
  // 앞 판: 코 가운데 작은 SF
  withTile(3, () => {
    const [x, y] = tileXY(3, 0.5, 0.39 / 1.25);
    if (L.style === 'stripes') {
      for (const x0 of [-0.2, 0.06]) {
        const [a] = tileXY(3, (1 - x0) / 2, 0), [b] = tileXY(3, (1 - (x0 + 0.14)) / 2, 0);
        g.fillStyle = L.stripe;
        g.fillRect(b, 0, a - b, S);
      }
    }
    g.fillStyle = L.style === 'twotone' ? L.stripe : '#f4f3ee';
    g.font = `900 ${Math.round(S * 0.012)}px Arial, Helvetica, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('SF', x, y);
  });
  // 뒤 판: 이름
  withTile(4, () => {
    if (L.style === 'stripes') {
      for (const x0 of [-0.2, 0.06]) {
        const [a] = tileXY(4, (x0 + 1) / 2, 0), [b] = tileXY(4, (x0 + 0.14 + 1) / 2, 0);
        g.fillStyle = L.stripe;
        g.fillRect(a, 0, b - a, S);
      }
    }
    const [x, y] = tileXY(4, 0.5, 0.62 / 1.25);
    g.fillStyle = L.style === 'twotone' ? L.stripe : '#f4f3ee';
    g.font = `900 ${Math.round(S * 0.016)}px Arial, Helvetica, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('S T E E R F O N E', x, y);
  });
  return { canvas: c, tiles: TILES, livery: L };
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// 앞유리 위 띠 글씨 (흰 글자, 투명 바탕)
export function drawBanner(size = 512) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size / 8;
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = '#f1f0ea';
  g.font = `900 ${Math.round(c.height * 0.62)}px Arial, Helvetica, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('STEERFONE', c.width / 2, c.height * 0.54);
  return c;
}
