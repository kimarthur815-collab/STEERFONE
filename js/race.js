// 레이스 규칙: 출발 자리, 바퀴 세기(구간을 다 지나야 한 바퀴), 순위, 결과 (순수 JS)

import { strayStep, strayS } from './stray.js';
import { ultBusy } from './ult/ult.js';

// 출발 자리: 출발선 뒤로 2열 지그재그. slot 0이 맨 앞 (임시값: 앞뒤 5m 간격, 좌우 ±3.3m)
export function gridSpot(track, slot) {
  const g = track.grid; // (v0.044 서킷: F1처럼 넓게 — 앞뒤 8m, 옆 2.9m)
  const back = g ? g.back + slot * g.gap : 13 + slot * 5; // v0.035: 7m 뒤로 (맨 앞 차도 출발선 위 3D 신호가 지붕에 안 가리게)
  const N = track.count;
  const i = ((Math.round((track.length - back) / track.seg) % N) + N) % N;
  const d = (slot % 2 === 0 ? 1 : -1) * (g ? g.side : 3.3);
  return {
    x: track.x[i] - track.ty[i] * d, y: track.y[i] + track.tx[i] * d, z: track.z[i],
    heading: Math.atan2(track.ty[i], track.tx[i]), hint: i,
  };
}

// 바퀴 세기 (v0.040 사용자 결정: 맵 밖 지름길도 레이스에서 인정 — 결승선을 앞으로 지나면 한 바퀴)
// (v0.073 사용자 결정 "코스 절반 넘게 건너뛰면 인정 안 함, 그보다 작은 지름길은 다 인정" — 예전엔 코스 가운데 구간을 꼭 지나야 했음):
//   코스를 bin m 칸으로 나눠 이번 바퀴에 도로 위(가드레일 + road m 안)로 지난 칸이 need(절반) 넘어야 한 바퀴
export const LAP = { near: 20, jump: 40, bin: 10, need: 0.5, road: 1.5 }; // 결승선 둘레: 도로 가운데에서 가드레일 + 20m 안, 한 스텝에 코스 위치가 40m 넘게 뛰면 선을 지난 게 아님

export class Race {
  // cars: 레이스에 나가는 차들, laps: 몇 바퀴
  constructor(track, cars, laps) {
    this.track = track;
    this.laps = laps;
    this.time = 0;
    this.nBins = Math.max(1, Math.round(track.length / LAP.bin));
    this.racers = cars.map((car, k) => ({ car, k, cross: 0, back: 0, bins: new Uint8Array(this.nBins), cov: 0, lastS: car.trackS, finish: null, out: null, get done() { return this.finish !== null || this.out !== null; }, lapT0: null, best: null })); // (v0.141 out: 서바이벌에서 탈락한 때)
    this.endAt = null; // (v0.047) 맨 처음 차가 들어온 뒤 레이스가 끝나는 때 (main.js가 정함)
    this.over = false;
  }

  // 출발 뒤 매 물리 스텝마다
  update(dt) {
    this.time += dt;
    const L = this.track.length;
    for (const r of this.racers) {
      if (r.done) continue;
      const c = r.car, w = strayStep(c, this.track); // (v0.238 질러가기: 간 거리보다 크게 앞선 길로 들어서면 나간 자리로)
      if (c.remote) { this._seam(r, dt); continue; } // 온라인 남의 차는 그 기기가 센 바퀴·완주를 받아서 씀
      if (w === 2 && !ultBusy(c) && !(c.dmg && c.dmg.dead)) { c.backTo(this.track, c.way.s); c.strays = (c.strays || 0) + 1; r.tp = c.teleported; r.lastS = c.trackS; continue; }
      if (c.way.off && c.way.bad) { r.lastS = c.way.s; continue; } // (인정 안 되는 길 옆을 지나는 동안은 선도 칸도 안 셈)
      const s = c.trackS, last = r.lastS;
      r.lastS = s;
      // (v0.221) 출발선을 거꾸로 넘어가 있는 동안은 그만큼 뒤 (back) — 예전엔 출발하자마자 뒤로 넘어가면 한 바퀴를 다 돈 자리로 봐서 1등이 되고, 하늘도 저녁이 됐음
      if (last < L * 0.2 && s > L * 0.8) r.back++; else if (last > L * 0.8 && s < L * 0.2 && r.back) r.back--;
      // v0.040: 복귀(R·AI 복귀)로 옮겨진 건 선을 지난 게 아님 (예전엔 결승선 바로 앞에서 R을 누르면 한 바퀴로 셈)
      if ((c.teleported || 0) !== (r.tp || 0)) { r.tp = c.teleported || 0; continue; }
      const near = Math.abs(c.trackD) < this.track.wallHalf + LAP.near; // 결승선 둘레 (맵 밖이어도 이 안이면 선을 지난 셈 — 지름길 인정)
      if (Math.abs(c.trackD) < (this.track.wide ? this.track.wallAt(c.hint < 0 ? 0 : c.hint) : this.track.wallHalf) + LAP.road) { // (v0.073) 도로 위로 지난 칸
        const b = Math.min(this.nBins - 1, Math.floor((s / L) * this.nBins));
        if (!r.bins[b]) { r.bins[b] = 1; r.cov++; }
      }
      if (near && last > L * 0.8 && s < L * 0.2 && L - last + s < LAP.jump) { // 출발선을 앞으로 지남
        this._cross(r);
      } else if (near && last < L * 0.2 && s > L * 0.8 && last + L - s < LAP.jump) {
        r.bins.fill(0); r.cov = 0; // 거꾸로 넘으면 이번 바퀴는 처음부터 다시 돌아야 함
      }
    }
  }

  // 출발선을 앞으로 지남: 이번 바퀴 도로를 충분히 돌았으면 한 바퀴
  _cross(r) {
    if (r.cross === 0 || r.cov >= this.nBins * LAP.need) {
      r.cross++; r.back = 0;
      r.bins.fill(0); r.cov = 0;
      if (r.cross >= 2 && r.lapT0 !== null) { const lt = this.time - r.lapT0; if (r.best === null || lt < r.best) { r.best = lt; r.bestAt = this.time; } } // (v0.047 가장 빠른 바퀴 · v0.057 끝난 때)
      r.lapT0 = this.time;
      if (r.cross > this.laps && this.rule !== 'surv') r.finish = this.time; // (서바이벌은 마지막 한 대가 남을 때 — main.js survTick)
    }
  }
  // (v0.235 온라인) 바퀴 수는 그 기기가 세서 보내고 자리는 여기서 셈하니, 출발선에서 0.1초쯤 어긋나 한 바퀴 앞이나 뒤로 튀었음 (순위표가 잠깐 뒤집힘) → 1초까지는 앞 값에 이어지게
  _at(r) { const L = this.track.length, s = strayS(r.car); return !r.cross && r.car.remote && s < L * 0.1 ? s : (r.cross - 1 - (r.back || 0)) * L + s; } // (v0.238 친구 차가 출발선을 막 넘었는데 바퀴 소식이 아직 안 온 동안: 출발 직전에 순위표가 한 번 튀었음)
  _seam(r, dt) {
    const L = this.track.length, p = this._at(r), d = r.lp === undefined ? 0 : p - r.lp;
    if (Math.abs(Math.abs(d) - L) < L * 0.1 && (r.seamT = (r.seamT || 0) + dt) < 1) r.seam = d > 0 ? -L : L; else r.seam = r.seamT = 0;
    r.lp = p + r.seam;
  }

  // 진행 거리 (순위용): 출발선 넘기 전은 음수
  progress(r) {
    return this._at(r) + (r.seam || 0);
  }

  // 완주한 차(빠른 순) → 달리는 차(멀리 간 순). (v0.110 리타이어 없음: 부서지면 5초 뒤 새 차로 다시 달림 — main.js respawnTick)
  standings() {
    return this.racers.slice().sort((a, b) => {
      const fa = a.finish !== null, fb = b.finish !== null;
      if (fa !== fb) return fa ? -1 : 1;
      if (!!a.car.quit !== !!b.car.quit) return a.car.quit ? 1 : -1; // (v0.188 레이스 중에 나간 사람은 맨 뒤 — 예전엔 나간 자리로 순위·점수·시상대)
      if ((a.out !== null) !== (b.out !== null)) return a.out === null ? -1 : 1; // 탈락한 차는 뒤로, 늦게 탈락한 차가 앞
      if (a.out !== null) return b.out - a.out;
      return fa ? a.finish - b.finish : this.progress(b) - this.progress(a);
    });
  }

  // (v0.047) 다 끝났나: 모두 완주 (나간 차는 빼고)
  allDone() {
    return this.racers.every((r) => r.done || r.car.quit);
  }

  rankOf(car) {
    return this.standings().findIndex((r) => r.car === car) + 1;
  }

  // 지금 몇 번째 바퀴 (1부터, 화면 표시용)
  lapOf(car) {
    const r = this.racers.find((x) => x.car === car);
    return Math.min(this.laps, Math.max(1, r.cross));
  }

  racer(car) { return this.racers.find((x) => x.car === car); }
}
