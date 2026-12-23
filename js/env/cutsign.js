// 도시 지름길 간판 (v0.207 사용자 "6.해": "표지판을 세우고"): 뒷골목 입구 위에 매달린 초록 네온. 사막은 나무판 (js/env/desertside.js)
import * as THREE from 'three';
import { ko } from '../ko.js';

const W = 1024, H = 288, GREEN = '#3dff8f';
function draw(g) {
  g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(6,12,12,0.94)'; g.beginPath(); g.roundRect(6, 6, W - 12, H - 12, 34); g.fill();
  const tube = (w, f) => { for (const [c, k, b] of [[GREEN, w * 1.5, 34], [GREEN, w, 12], ['#eafff2', w * 0.42, 0]]) { g.strokeStyle = g.fillStyle = c; g.shadowColor = GREEN; g.shadowBlur = b; g.lineWidth = k; f(c); } g.shadowBlur = 0; }; // (번짐 → 관 → 하얀 속)
  g.lineJoin = g.lineCap = 'round'; tube(9, () => { g.beginPath(); g.roundRect(24, 24, W - 48, H - 48, 24); g.stroke(); });
  for (const x of [122, W - 122]) for (const y of [96, 152]) tube(17, () => { g.beginPath(); g.moveTo(x - 50, y + 44); g.lineTo(x, y); g.lineTo(x + 50, y + 44); g.stroke(); }); // 앞으로 ︿︿
  // 글은 관으로 안 그림: 번짐이 겹치면 멀리서 한 덩어리로 보임
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "800 172px 'Pretendard Variable', 'Noto Sans KR', sans-serif"; if ('letterSpacing' in g) g.letterSpacing = '16px'; g.fillStyle = '#c2f5d4'; g.shadowColor = GREEN; g.shadowBlur = 8; g.fillText(ko('지름길'), W / 2 + 8, H / 2 + 8, 590); g.shadowBlur = 0;
}
// (x, y): 게임 좌표, z: 간판 가운데 높이, a: 보는 쪽, w: 너비 m
export function cutSign({ x, y, z, a, w }) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; draw(g);
  if (document.fonts && document.fonts.load) document.fonts.load("900 50px 'Pretendard Variable'", '지름길').then(() => { draw(g); t.needsUpdate = true; }).catch(() => {}); // (글씨체가 늦게 오면 다시 그림)
  const h = (w * H) / W, o = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.2 }), dark = new THREE.MeshBasicMaterial({ color: 0x07090c });
  o.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow)); const back = new THREE.Mesh(new THREE.BoxGeometry(w * 0.97, h * 0.9, 0.18), dark); back.position.z = -0.12; o.add(back);
  for (const e of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.2, 0.05), dark); r.position.set(e * w * 0.42, h / 2 + 1.5, -0.1); r.rotation.z = -e * 0.5; o.add(r); } // 매단 줄
  o.position.set(x, z, -y); o.rotation.y = a + Math.PI / 2; o.name = 'cut-sign'; o.userData.pulse = (time) => glow.color.setScalar(1.45 + 0.25 * Math.sin(time * 3.2)); o.userData.pulse(0); return o;
}
