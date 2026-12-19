// 맵 (v0.044 사용자 요청 "F1 느낌에 레이스장 맵도 하나"): 메뉴 '맵'에서 고름 → 이 기기에 기억하고 다시 불러옴
// coast = 해안 8자 고가 (처음 코스), circuit = 서킷 (오리지널 F1 느낌, js/circuit.js), desert = 사막 협곡 (v0.116 그랜드 캐년 느낌, js/desert.js)
import { TRACK } from './track.js';
import { circuitDef } from './circuit.js';
import { desertDef } from './desert.js';
import { winterDef } from './winter.js';

export const MAPS = {
  coast: { id: 'coast', name: '해안 고가', title: '8자 고가 · 산길·해안', desc: '산길과 해안을 지나는 8자 고가, 1.9km', def: () => TRACK },
  circuit: { id: 'circuit', name: '서킷', title: '서킷 · 3.3km · 16코너', desc: 'F1 느낌 서킷, 3.3km에 코너 16개', def: circuitDef },
  desert: { id: 'desert', name: '사막 협곡', title: '사막 협곡 · 2.8km · 점프·지름길', desc: '협곡 바닥에서 절벽 위로, 골짜기를 뛰어넘고 내려오는 2.8km. 마른 강바닥 지름길', def: desertDef },
  winter: { id: 'winter', name: '겨울 산장', title: '겨울 산장 · 2.2km · 얼음길', desc: '눈 내리는 밤의 산골 마을. 큰 트리를 빙 돌아 전나무 숲을 넘고 언 호수를 가로지르는 2.2km', def: winterDef },
};
export const MAP_KEY = 'steerfone.map';

// 지금 맵: 주소 ?map= (테스트) → 이 기기에 기억한 것 → 처음은 사막 협곡 (v0.121, 그전엔 해안)
// (v0.071 사용자 요청 "메인화면 서킷 맵 말고 기본맵") 새로 열면 늘 해안 (처음 화면이 해안 노을) — 기억한 맵은 맵을 고르거나
//   그래픽을 바꿔 게임이 스스로 다시 불러올 때(이어서 할 것이 sessionStorage에 있을 때)만
export function mapChoice() {
  const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '').get('map');
  if (q && MAPS[q]) return q;
  let again = false;
  try { again = !!sessionStorage.getItem('steerfone.resume'); } catch (e) { /* */ }
  if (again) try { const v = localStorage.getItem(MAP_KEY); if (v && MAPS[v]) return v; } catch (e) { /* 저장 안 되는 브라우저 */ }
  return 'desert'; // (v0.121 사용자 요청 "사막 기본맵으로")
}

// (v0.156 사용자 요청 "결과 화면에 다음 맵") 맵 목록 순서로 다음 맵 (끝이면 처음으로)
export function nextMapId(id) {
  const ids = Object.keys(MAPS);
  const i = ids.indexOf(id);
  return ids[(i + 1) % ids.length];
}
