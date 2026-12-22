// 맵 정의 → 코스 (게임과 일꾼이 똑같이 만듦)
import { Track } from './track.js';
import { circuitLayout } from './circuit.js';

export function makeTrack(M, def = M.def()) {
  const T = new Track(def); T.ownSide = M.ownSide;
  if (T.open) T.edge = circuitLayout(T, def); // 서킷: 연석·탈출로·자갈·벽 (js/circuit.js)
  return T;
}
