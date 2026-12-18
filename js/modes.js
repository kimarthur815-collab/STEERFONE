// 레이스 방식 (v0.141 사용자 결정): 그랑프리 = 여러 맵을 이어 달리고 등수 점수를 더해 최종 우승 · 서바이벌 = 한 바퀴마다 꼴찌가 터짐, 마지막 남은 차가 우승 (순수 JS)
//   혼자와 2인용만 (온라인은 나중에). 이름 '서바이벌'은 사용자가 정함
export const RULES = { race: '기본', gp: '그랑프리', surv: '서바이벌' };
export const GP_N = [2, 3, 4]; // (v0.143 사용자 결정 "몇개나 달릴 지 고르기") 그랑프리 맵 수
export const GP_PTS = [10, 7, 5, 3]; // 등수 점수 (사용자 결정)

// 그랑프리에서 도는 차례: 지금 맵부터 (첫 판은 다시 안 불러와도 되게)
export function gpMaps(ids, now, n = ids.length) { const i = Math.max(0, ids.indexOf(now)); return ids.map((_, k) => ids[(i + k) % ids.length]).slice(0, n); }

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
// 그랑프리: tot = 지난 맵까지 { id: 점수 } → 이번 등수 점수를 더함. 같으면 이번 등수가 앞선 쪽
export function gpScores(base, tot) {
  const rows = base.rows.map((r) => ({ r, p: GP_PTS[r.order - 1] ?? 0 })).map(({ r, p }) => ({ r, p, t: (tot[r.id] || 0) + p }));
  const by = rows.slice().sort((a, b) => b.t - a.t || a.r.order - b.r.order);
  return { ...base, base: { ...tot }, cats: [{ key: 'pos', name: '이번 맵 등수', desc: `1등 ${GP_PTS[0]}점 · 2등 ${GP_PTS[1]}점 · 3등 ${GP_PTS[2]}점 · 4등 ${GP_PTS[3]}점`, minus: false, big: true }],
    rows: rows.map((x) => row(x.r, { pts: x.p, val: `${x.r.order}위`, total: x.t, rank: by.indexOf(x) + 1, fin: x.r.fin })), winner: by[0].r.id };
}
// 서바이벌: 버틴 시간(초)이 점수, 순서는 오래 버틴 차례. alive = { id: 버틴 초 }, laps = { id: 끝낸 바퀴 }
export function survScores(base, alive, laps) {
  return { ...base, time: true, cats: [{ key: 'pos', name: '버틴 시간', desc: '끝까지 남은 차가 우승', minus: false, big: true }],
    rows: base.rows.map((r) => row(r.title && r.title.name.startsWith('끝까지') && r.order > 1 ? { ...r, title: { name: '아쉬운 탈락', val: '' } } : r, { pts: alive[r.id] || 0, val: r.order === 1 ? '끝까지 버팀' : `${(laps[r.id] || 0) + 1}바퀴째 탈락`, total: alive[r.id] || 0, rank: r.order, fin: r.order === 1 ? '우승' : '탈락' })), winner: base.rows.find((r) => r.order === 1).id };
}
