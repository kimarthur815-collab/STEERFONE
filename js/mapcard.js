// 맵 고르기 칸 하나 (v0.170): 화면 높이를 다 쓰는 경치 사진 + 코스 모양 + 이름. 게임 화면(main.js)과 핸들 폰(phone.js)이 같이 씀
import { MAP_ART } from './mapart.js';
import { asset } from './assets.js';
import { ko } from './ko.js';
const BOX = {};
function box(id) {
  if (BOX[id]) return BOX[id];
  const n = MAP_ART[id].d.match(/-?[\d.]+/g).map(Number), x = n.filter((_, i) => i % 2 === 0), y = n.filter((_, i) => i % 2), p = 3, a = Math.min(...x) - p, b = Math.min(...y) - p;
  return (BOX[id] = `${a.toFixed(1)} ${b.toFixed(1)} ${(Math.max(...x) + p - a).toFixed(1)} ${(Math.max(...y) + p - b).toFixed(1)}`);
}
const art = (id) => { const a = MAP_ART[id]; return `<svg viewBox="${box(id)}" preserveAspectRatio="xMaxYMax meet" aria-hidden="true"><path class="mc-line" d="${a.d}"/><circle class="mc-dot" r="4"><animateMotion dur="${(a.km * 3.2).toFixed(1)}s" repeatCount="indefinite" path="${a.d}"/></circle></svg>`; };
// (v0.249 그랑프리) 고른 차례를 카드에 숫자로 · 아래 한 줄 안내 (게임 화면과 핸들 폰이 같이 씀)
export function gpDraw(box, sel) { for (const c of box.children) { const k = sel.indexOf(c.dataset.map) + 1, e = c.querySelector('.mc-no'); c.classList.toggle('sel', k > 0); c.setAttribute('aria-pressed', k > 0); if (e.textContent !== String(k || '')) e.textContent = k || ''; } }
export const gpHelp = (sel, n, name) => (!sel.length ? ko`달릴 차례대로 맵 ${n}개를 골라 주세요` : sel.length < n ? ko`맵을 ${n - sel.length}개 더 골라 주세요` : ko`${sel.map(name).join(', ')} 차례로 달려요`);
// m: { id, name, tag }, on: 지금 맵
export const mapCard = (m, on) => `<button class="mapcard${on ? ' on' : ''}" data-map="${m.id}" aria-label="${m.name}"><em class="mc-no"></em><img src="${asset(`img/ui/map-${m.id}.webp`)}" alt="" draggable="false"><span class="mc">${art(m.id)}<b>${m.name}</b><small>${MAP_ART[m.id].km}km, ${m.tag}</small></span></button>`;
