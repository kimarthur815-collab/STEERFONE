// 맵 (v0.044 사용자 요청 "F1 느낌에 레이스장 맵도 하나"): 메뉴 '맵'에서 고름 → 이 기기에 기억하고 다시 불러옴
// coast = 해안 8자 고가 (처음 코스), circuit = 서킷 (오리지널 F1 느낌, js/circuit.js)
import { TRACK } from './track.js';
import { circuitDef } from './circuit.js';

export const MAPS = {
  coast: { id: 'coast', name: '해안 고가', title: '8자 고가 · 산길·해안', desc: '산길과 해안을 지나는 8자 고가, 1.9km', def: () => TRACK },
  circuit: { id: 'circuit', name: '서킷', title: '서킷 · 3.3km · 16코너', desc: 'F1 느낌 서킷, 3.3km에 코너 16개', def: circuitDef },
};
export const MAP_KEY = 'steerfone.map';

// 지금 맵: 주소 ?map= (테스트) → 이 기기에 기억한 것 → 처음은 해안
export function mapChoice() {
  const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '').get('map');
  if (q && MAPS[q]) return q;
  try { const v = localStorage.getItem(MAP_KEY); if (v && MAPS[v]) return v; } catch (e) { /* 저장 안 되는 브라우저 */ }
  return 'coast';
}
