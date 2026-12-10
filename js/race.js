// 레이스 규칙: 출발 자리, 바퀴 세기(구간을 다 지나야 한 바퀴), 순위, 결과 (순수 JS)

// 출발 자리: 출발선 뒤로 2열 지그재그. slot 0이 맨 앞 (임시값: 앞뒤 5m 간격, 좌우 ±2.2m)
export function gridSpot(track, slot) {
  const back = 13 + slot * 5; // v0.035: 7m 뒤로 (맨 앞 차도 출발선 위 3D 신호가 지붕에 안 가리게)
  const N = track.count;
  const i = ((Math.round((track.length - back) / track.seg) % N) + N) % N;
  const d = slot % 2 === 0 ? 2.2 : -2.2;
  return {
    x: track.x[i] - track.ty[i] * d, y: track.y[i] + track.tx[i] * d, z: track.z[i],
    heading: Math.atan2(track.ty[i], track.tx[i]), hint: i,
  };
}

export class Race {
  // cars: 레이스에 나가는 차들, laps: 몇 바퀴
  constructor(track, cars, laps) {
    this.track = track;
    this.laps = laps;
    this.time = 0;
    this.racers = cars.map((car, k) => ({ car, k, cross: 0, seen: 0, lastS: car.trackS, finish: null, ret: null, retProg: 0 }));
  }

  // 출발 뒤 매 물리 스텝마다
  update(dt) {
    this.time += dt;
    const L = this.track.length;
    for (const r of this.racers) {
      // 리타이어 (v0.034: 내구도 0): 그때 간 거리로 맨 뒤에 줄 세움
      if (r.ret === null && r.finish === null && r.car.dmg && r.car.dmg.dead) { r.ret = this.time; r.retProg = this.progress(r); }
      if (r.finish !== null || r.ret !== null || r.car.remote) continue; // 온라인 남의 차는 그 기기가 센 바퀴·완주를 받아서 씀
      const s = r.car.trackS, last = r.lastS;
      r.lastS = s;
      r.seen |= 1 << Math.min(2, Math.floor((s / L) * 3)); // 세 구간 중 어디를 지났나
      if (last > L * 0.8 && s < L * 0.2) { // 출발선을 앞으로 지남
        if (r.cross === 0 || (r.seen & 0b110) === 0b110) {
          r.cross++;
          r.seen = 1;
          if (r.cross > this.laps) r.finish = this.time;
        }
      } else if (last < L * 0.2 && s > L * 0.8) {
        r.seen = 0; // 거꾸로 넘으면 이번 바퀴는 처음부터 다시 돌아야 함
      }
    }
  }

  // 진행 거리 (순위용): 출발선 넘기 전은 음수
  progress(r) {
    return (r.cross - 1) * this.track.length + r.car.trackS;
  }

  // 완주한 차(빠른 순) → 달리는 차(멀리 간 순) → 리타이어한 차(멀리 갔던 순)
  standings() {
    const grp = (r) => (r.finish !== null ? 0 : r.ret !== null ? 2 : 1);
    return this.racers.slice().sort((a, b) => {
      const ga = grp(a), gb = grp(b);
      if (ga !== gb) return ga - gb;
      if (ga === 0) return a.finish - b.finish;
      if (ga === 2) return b.retProg - a.retProg;
      return this.progress(b) - this.progress(a);
    });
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
