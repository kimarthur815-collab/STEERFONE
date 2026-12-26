// 레이스 방식 (v0.141 사용자 결정): 그랑프리 = 여러 맵을 이어 달리고 등수 점수를 더해 최종 우승 · 서바이벌 = 한 바퀴마다 꼴찌가 터짐, 마지막 남은 차가 우승 (순수 JS)
//   이름 '서바이벌'은 사용자가 정함. (v0.148) 온라인도: 방장이 방식을 고르고, 서바이벌 탈락·그랑프리 다음 맵은 방장이 정해 알림
import { ko } from './ko.js';
export const RULES = { race: ko('기본'), gp: ko('그랑프리'), surv: ko('서바이벌') };
export const GP_N = [2, 3]; // (v0.143 사용자 결정 "몇개나 달릴 지 고르기") 그랑프리 맵 수
export const GP_PTS = [10, 8, 6, 4, 2, 1]; // 등수 점수 (v0.157 사용자 결정 "1등 10점, 2등 8점, 3등 6점" — 4등부터는 2점씩 줄여 내가 정함)
export const GP_LAPS = 1; // (v0.157 사용자 결정 "맵 여러개 한바퀴씩만") 그랑프리는 맵마다 한 바퀴

// 그랑프리에서 도는 차례: 지금 맵부터 (첫 판은 다시 안 불러와도 되게)
export function gpMaps(ids, now, n = ids.length) { const i = Math.max(0, ids.indexOf(now)); return ids.map((_, k) => ids[(i + k) % ids.length]).slice(0, n); }

// (v0.249 사용자 "그랑프리 맵 선택 가능하게") 맵을 하나씩 눌러서 고름: 누른 차례 = 달리는 차례. 고른 것을 다시 누르면 빠지고, 다 찼는데 다른 맵을 누르면 마지막 것과 바뀜
export const gpToggle = (sel, id, n) => (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel.slice(0, n - 1), id]);
// 달릴 맵들: 고른 것이 n개 다 있고 첫 맵이 지금 맵이면 그대로, 아니면 예전처럼 지금 맵부터
export const gpList = (ids, now, n, sel) => (sel && sel.length === n && sel[0] === now && sel.every((id, k) => ids.includes(id) && sel.indexOf(id) === k) ? sel.slice() : gpMaps(ids, now, n));

// 서바이벌: 달리는 차가 n대면 n−1대가 이번 바퀴를 끝낸 순간, 남은 한 대가 탈락. → 이번에 탈락할 racer 또는 null
//   racers: [{ cross, done }], round: 1부터 (출발선을 처음 넘으면 cross 1 → round 바퀴를 끝내면 round + 1)
export function survivalOut(racers, round) {
  const run = racers.filter((r) => !r.done && !r.car.gone);
  if (run.length < 2) return null;
  const left = run.filter((r) => r.cross <= round);
  return left.length === 1 ? left[0] : null;
}

const row = (r, o) => ({ ...r, pts: { pos: o.pts }, val: { pos: o.val }, total: o.total, rank: o.rank, fin: o.fin });
// 점수 발표를 방식에 맞게: base = scoreRace() 결과 (별명·리플레이 장면은 그대로 씀)
// 그랑프리: tot = 지난 맵까지 { id: 점수 } → 이번 등수 점수를 더함. 같으면 이번 등수가 앞선 쪽 (마지막 맵에선 = 마지막 맵 등수가 높은 쪽이 우승, v0.157 사용자 결정)
export function gpScores(base, tot) {
  const rows = base.rows.map((r) => ({ r, p: GP_PTS[r.order - 1] ?? 0 })).map(({ r, p }) => ({ r, p, t: (tot[r.id] || 0) + p }));
  const by = rows.slice().sort((a, b) => b.t - a.t || a.r.order - b.r.order);
  return { ...base, base: { ...tot }, cats: [{ key: 'pos', name: ko('이번 맵 등수'), desc: GP_PTS.slice(0, Math.max(1, base.rows.length)).map((p, k) => ko`${k + 1}등 ${p}점`).join(' · '), minus: false, big: true }],
    rows: rows.map((x) => row(x.r, { pts: x.p, val: ko`${x.r.order}위`, total: x.t, rank: by.indexOf(x) + 1, fin: x.r.fin })), winner: by[0].r.id };
}
// 서바이벌: 버틴 시간(초)이 점수, 순서는 오래 버틴 차례. alive = { id: 버틴 초 }, laps = { id: 끝낸 바퀴 }
export function survScores(base, alive, laps) {
  return { ...base, time: true, cats: [{ key: 'pos', name: ko('버틴 시간'), desc: ko('끝까지 남은 차가 우승'), minus: false, big: true }],
    rows: base.rows.map((r) => row(r.title && r.title.key === 'heart' && r.order > 1 ? { ...r, title: { name: ko('아쉬운 탈락'), val: '' } } : r, { pts: alive[r.id] || 0, val: r.order === 1 ? ko('끝까지 버팀') : ko`${(laps[r.id] || 0) + 1}바퀴째 탈락`, total: alive[r.id] || 0, rank: r.order, fin: r.order === 1 ? ko('우승') : ko('탈락') })), winner: base.rows.find((r) => r.order === 1).id };
}

// 서바이벌 바퀴 수: 한 바퀴에 한 대씩 (차가 한 대여도 한 바퀴)
export const survLaps = (n) => Math.max(1, n - 1);
// 그랑프리: 맵이 바뀌어도 같은 차·색 (id가 같으면 지난 맵 것으로 cars를 고침) → 다음에 쓸 목록
export function gpKeep(cars, prev) {
  if (prev) for (const e of cars) { const o = prev.find((x) => x.id === e.id); if (o) { e.lv = o.lv; e.car = o.car; } }
  return cars.map(({ id, lv, car }) => ({ id, lv, car }));
}
// (v0.148 온라인 그랑프리) 맵이 바뀌어 다시 들어온 친구는 예전 자리로 (자리 = 차 id p1~p3 = 점수 주인).
//   seats { peer: 자리 }, used = 지금 찬 자리 → 줄 자리 (max면 꽉 참). 다른 사람이 맡아 둔 자리는 마지막에만 줌
export function seatFor(seats, peer, used, max) {
  const s = seats[peer];
  if (Number.isInteger(s) && s >= 1 && s < max && !used.has(s)) return s;
  const held = new Set(Object.entries(seats).filter(([p]) => p !== peer).map(([, v]) => v));
  for (let k = 1; k < max; k++) if (!used.has(k) && !held.has(k)) return k;
  for (let k = 1; k < max; k++) if (!used.has(k)) return k;
  return max;
}
