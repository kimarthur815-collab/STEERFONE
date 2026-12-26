// 가드레일 상태 (v0.027): 철제 W자 판이 양쪽에 한 장씩(약 4m) 이어짐 — 물리·화면·테스트가 같이 씀 (순수 JS)
// 사용자 결정: 이번 판 동안 부서진 채로 남음, AI 차도 부숨. 세기 (v0.031 사용자 결정: 각도 거의 무시, 차 속도로):
//   박을 때 차(귀퉁이) 속도 — 단 10° 밑으로 스치면 안 셈. 시속 100km 찌그러짐 · 150km 뚫림 (처음 정한 100·150 그대로)
//   (v0.027~0.028엔 가드레일 쪽으로 다가가는 속도만 세서 비스듬히 박으면 잘 안 뚫렸음)
// side 0 = 진행 방향 왼쪽(d +), 1 = 오른쪽(d −)
export const RAIL = {
  panel: 4, // 판 한 장 길이 (m, 코스 길이에 맞게 살짝 조정)
  dentKmh: 100, breakKmh: 150, minAngle: 10, // 사용자 결정 (각도는 도)
  dentMin: 0.12, dentMax: 0.55, // 찌그러진 깊이 (m): 100km에 12cm → 150km 가까이 55cm, 여러 번 박아도 55cm까지 (임시값)
  brokenBend: 0.6, // 뚫린 판 옆 판 끝이 바깥으로 휜 정도 (m, 임시값)
  neighbor: 0.25, // 뚫릴 때 옆 판도 같이 밀림 (m, 임시값)
  backKmh: 25, backT: 0.3, // (v0.249 사용자 "지름길 … 더 자유롭게") 밖에서 길로 돌아올 때: 뒤에서 받으면 쉽게 넘어감 — 시속 25km로 박거나 0.3초 밀면. 닳는 것도 조금만 (예전엔 밖에서도 150km라 뚫린 자리를 찾아 돌아가야 했음)
  absorb: 0.4, // 뚫고 나갈 때 판이 먹는 속도 (바깥 방향 속도의 40%, 임시값)
  dentBounce: 0.35, // 찌그러질 땐 덜 튕김 (판이 힘을 먹음, 임시값)
  outTime: 3, // 맵 밖으로 나가고 몇 초 뒤 트랙 위로 복귀 (사용자 결정 '몇 초' → 3초, 임시값) — v0.040부터 AI 차만 (사람 차는 R로만, 사용자 요청)
};

export class Rails {
  constructor(track, p = RAIL) {
    this.track = track;
    this.p = p;
    this.n = Math.max(4, Math.round(track.length / p.panel));
    this.len = track.length / this.n;
    this.dent = [new Float32Array(this.n), new Float32Array(this.n)];
    this.broken = [new Uint8Array(this.n), new Uint8Array(this.n)];
    this.used = false; // 이번 판에 부서지거나 찌그러진 데가 있나
    this.events = []; // 화면이 가져감: { t: 'dent' | 'break' | 'reset', side, k, ... }
    // (v0.074 점프대) 끊긴 자리에 걸친 판은 처음부터 없음 (늘 뚫린 것처럼 — 그림도 기둥도 없고 막지도 않음)
    this.gone = new Uint8Array(this.n);
    if (track.gap) for (let k = 0; k < this.n; k++) {
      const a = k * this.len, b = a + this.len;
      if (b > track.gap[0] - 0.5 && a < track.gap[1] + 0.5) this.gone[k] = 1;
    }
    // (v0.116 사막) 한쪽만 처음부터 없는 판 (지름길 구멍): goneS[쪽][판]
    this.goneS = [new Uint8Array(this.n), new Uint8Array(this.n)];
    if (track.railGaps && track.railGaps.length) for (let side = 0; side < 2; side++) for (let k = 0; k < this.n; k++) {
      if (track.railGone(side, (k + 0.5) * this.len)) this.goneS[side][k] = 1;
    }
    this._gone();
  }
  isGone(side, k) { return !!(this.gone[k] || this.goneS[side][k]); }
  _gone() { for (let s = 0; s < 2; s++) for (let k = 0; k < this.n; k++) if (this.isGone(s, k)) this.broken[s][k] = 1; }

  // 새 판 (레이스·자유 주행 시작)
  reset() {
    for (let s = 0; s < 2; s++) { this.dent[s].fill(0); this.broken[s].fill(0); }
    this._gone();
    this.events.length = 0;
    if (this.used) { this.used = false; this.events.push({ t: 'reset' }); } // (v0.202 아무 데도 안 부서졌으면 화면도 다시 안 만듦 — 출발할 때마다 0.1초씩 걸렸음)
  }

  wrap(k) { return ((k % this.n) + this.n) % this.n; }
  panelAt(s) { return this.wrap(Math.floor(s / this.len)); }

  // 코스 위치 s에서 가드레일이 바깥으로 밀려난 깊이 (m). 판 가운데 값 사이를 부드럽게 이음 (찌그러짐이 옆 판으로 번짐)
  offsetAt(side, s) {
    const x = s / this.len - 0.5, k0 = Math.floor(x), f = x - k0, t = f * f * (3 - 2 * f);
    const v = (k) => { k = this.wrap(k); return this.isGone(side, k) ? 0 : this.broken[side][k] ? this.p.brokenBend : this.dent[side][k]; }; // (끊긴 자리 옆 판은 안 휨)
    const a = v(k0), b = v(k0 + 1);
    return a + (b - a) * t;
  }

  // 판 하나 뚫림 (옆 판은 같이 밀려 찌그러짐)
  breakPanel(side, k, info = {}) {
    k = this.wrap(k);
    if (this.broken[side][k]) return;
    this.broken[side][k] = 1; this.used = true;
    for (const j of [k - 1, k + 1]) {
      const jj = this.wrap(j);
      if (!this.broken[side][jj]) this.dent[side][jj] = Math.min(this.p.dentMax, this.dent[side][jj] + this.p.neighbor);
    }
    this.events.push({ t: 'break', side, k, ...info });
  }

  // 박은 세기 (km/h): 차 속도 sp, 가드레일 쪽으로 다가가던 속도 vn (m/s) — 10° 밑으로 스치면 0
  severity(vn, sp) { return sp > 0 && vn >= sp * Math.sin((this.p.minAngle * Math.PI) / 180) ? sp * 3.6 : 0; }

  // 차가 박음: vn = 가드레일 쪽으로 다가가던 속도, sp = 차(귀퉁이) 속도 (m/s). info = 부서진 판이 날아갈 방향 등 (화면용)
  // 돌려줌: 'break' 뚫림, 'dent' 찌그러짐, null 그냥 튕김
  hit(side, s, vn, sp, info = {}) {
    const p = this.p, k = this.panelAt(s), kmh = this.severity(vn, sp);
    if (this.broken[side][k]) return null;
    if (kmh >= p.breakKmh) { this.breakPanel(side, k, info); return 'break'; }
    if (kmh >= p.dentKmh) {
      const a = p.dentMin + (p.dentMax - p.dentMin) * Math.min(1, (kmh - p.dentKmh) / (p.breakKmh - p.dentKmh));
      this.dent[side][k] = Math.min(p.dentMax, this.dent[side][k] + a);
      this.used = true; this.events.push({ t: 'dent', side, k });
      return 'dent';
    }
    return null;
  }
}
