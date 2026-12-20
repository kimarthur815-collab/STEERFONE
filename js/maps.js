// 맵 (v0.044 사용자 요청 "F1 느낌에 레이스장 맵도 하나"): 메뉴 '맵'에서 고름 → 이 기기에 기억하고 다시 불러옴
// coast = 해안 8자 고가 (처음 코스), circuit = 서킷 (오리지널 F1 느낌, js/circuit.js), desert = 사막 협곡 (v0.116 그랜드 캐년 느낌, js/desert.js)
import { TRACK } from './track.js';
import { circuitDef } from './circuit.js';
import { desertDef } from './desert.js';
import { winterDef } from './winter.js';
import { LL } from './i18n.js';

// ownSide: RC카를 조종하는 사람이 서는 쪽 (1 왼쪽 · −1 오른쪽, v0.160: 출발선에서 AI가 달리는 쪽의 반대쪽 — js/rc/owner.js)
export const MAPS = {
  desert: { id: 'desert', ownSide: -1, name: LL('사막 협곡', 'Desert Canyon'), title: LL('사막 협곡 · 2.8km · 점프·지름길', 'Desert Canyon · 2.8km · jumps & shortcuts'), desc: LL('협곡 바닥에서 절벽 위로, 골짜기를 뛰어넘고 내려오는 2.8km. 마른 강바닥 지름길', '2.8km from the canyon floor up the cliffs, leaping a gorge and back down. Dry riverbed shortcut'), def: desertDef },
  coast: { id: 'coast', ownSide: -1, name: LL('해안 고가', 'Coast Highway'), title: LL('8자 고가 · 산길·해안', 'Figure-8 highway · hills & coast'), desc: LL('산길과 해안을 지나는 8자 고가, 1.9km', 'A 1.9km figure-8 highway through hills and along the coast'), def: () => TRACK },
  winter: { id: 'winter', ownSide: 1, name: LL('겨울 산장', 'Winter Lodge'), title: LL('겨울 산장 · 2.2km · 얼음길', 'Winter Lodge · 2.2km · icy roads'), desc: LL('눈 내리는 밤의 산골 마을. 큰 트리를 빙 돌아 전나무 숲을 넘고 언 호수를 가로지르는 2.2km', 'A mountain village on a snowy night. 2.2km around the big tree, over the fir forest and across a frozen lake'), def: winterDef },
  circuit: { id: 'circuit', ownSide: 1, name: LL('연습 서킷', 'Practice Circuit'), title: LL('연습 서킷 · 1.4km', 'Practice Circuit · 1.4km'), desc: LL('튜토리얼용 짧고 넓은 서킷', 'A short, wide circuit for the tutorial'), tut: true, def: circuitDef }, // (v0.160 사용자 요청 "서킷은 튜토리얼용으로 다시 만들고 맵 선택에서는 없게")
};
export const PLAY_MAPS = Object.keys(MAPS).filter((id) => !MAPS[id].tut); // 고를 수 있는 맵 (v0.160 사용자 요청 "사막맵이 첫번째로" — 이 차례대로 카드·다음 맵·그랑프리)
export const MAP_KEY = 'steerfone.map';

// 지금 맵: 주소 ?map= (테스트) → 이 기기에 기억한 것 → 처음은 사막 협곡 (v0.121, 그전엔 해안)
// (v0.071 사용자 요청 "메인화면 서킷 맵 말고 기본맵") 새로 열면 늘 해안 (처음 화면이 해안 노을) — 기억한 맵은 맵을 고르거나
//   그래픽을 바꿔 게임이 스스로 다시 불러올 때(이어서 할 것이 sessionStorage에 있을 때)만
export function mapChoice() {
  const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '').get('map');
  if (q && MAPS[q]) return q;
  let again = null;
  try { again = JSON.parse(sessionStorage.getItem('steerfone.resume') || 'null'); } catch (e) { /* */ }
  if (again && again.tut) return 'circuit'; // (v0.160 튜토리얼을 하러 감)
  if (again) try { const v = localStorage.getItem(MAP_KEY); if (PLAY_MAPS.includes(v)) return v; } catch (e) { /* 저장 안 되는 브라우저 */ }
  return 'desert'; // (v0.121 사용자 요청 "사막 기본맵으로")
}

// (v0.156 사용자 요청 "결과 화면에 다음 맵") 맵 목록 순서로 다음 맵 (끝이면 처음으로)
export function nextMapId(id) {
  const ids = PLAY_MAPS;
  const i = ids.indexOf(id);
  return ids[(i + 1) % ids.length];
}
