// 뒤에서 오는 남의 필살기 알리기 (v0.251 사용자가 고른 2번 "뒤에서 오는 궁을 알 수 없어요")
//   내 뒤에서 내게 닿을 수 있는 필살기를 누가 쓰면, 게이지 왼쪽에 무엇인지 잠깐 (js/ult/hud.js u-b). 앞차가 쓴 것은 눈에 보이니 안 알리고, 한 번 쓸 때 한 번만.
//   켠 때는 멀었어도 쓰는 동안 가까워지면 그때 알림. 스포츠카의 불길은 뒤차만 태우니 없음
// 순수 JS (시험이 같이 씀: tests/ultwarn.test.mjs). 값은 임시값
import { EJECT } from './bike.js';
export const WARN = {
  // 쓴 탈것이 내 뒤 몇 m에 있을 때 [가까운 쪽, 먼 쪽]. 말은 −20: 떼가 주인보다 23m 뒤에서 나와서, 주인보다 조금 뒤에 있어도 내 뒤에서 옴
  far: { horse: [-20, 130], classic: [3, 62], bike: [8, 135], bit: [4, 120], rc: [3, 130], runner: [2, 60], sled: [3, 34] },
  blast: 20, // 오토바이는 노리는 차에서 이만큼 안에 있을 때만 m
  show: 1.8, // 보이는 초 (css uBehind와 같게)
};
const gapTo = (L, a, b) => { const d = a - b; return d - Math.round(d / L) * L; }; // 코스 거리 차이 (+ = 앞)
export const ultSafe = (c) => !!(c.rush || c.raid || c.volt || c.bomb || c.held || c.thrown || c.gone || c.dmg.dead); // 지금은 남의 필살기가 안 닿음

export class UltWarn {
  constructor() { this.seen = new WeakMap(); this.t = 0; this.kind = ''; this.n = 0; } // seen: 필살기 상태(판마다 새것) → 이미 알린 횟수 · n: 새로 뜬 횟수
  // me: 보는 사람의 차 · ok(c): 아직 달리는 차인가 → 지금 보여 줄 필살기의 탈것 종류 ('' = 없음)
  tick(me, cars, track, dt, ok = null) {
    if (this.t > 0 && (this.t -= dt) <= 0) this.kind = '';
    if (this.t > 0 || !track || !track.length || ultSafe(me)) return this.kind;
    let best = null, bd = 1e9;
    for (const c of cars) {
      const U = c.ult; if (c === me || !U || !(U.t > 0) || c.gone || this.seen.get(U) === U.n || (ok && !ok(c))) continue; const R = WARN.far[U.k]; if (!R) continue;
      const d = gapTo(track.length, me.trackS, c.trackS); if (d < R[0] || d > R[1] || d > bd) continue;
      if (U.k === 'bike') { const S = c.bomb; if (!S || !S.o || (S.o !== me && Math.abs(gapTo(track.length, S.o.trackS, me.trackS)) > WARN.blast) || S.t > EJECT.rev + EJECT.boom) continue; } // (나를 노린 것도, 곁의 차를 노린 것도 아님 · 이미 터짐)
      best = c; bd = d;
    }
    if (best) { this.seen.set(best.ult, best.ult.n); this.kind = best.ult.k; this.t = WARN.show; this.n++; }
    return this.kind;
  }
}
