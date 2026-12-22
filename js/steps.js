// 오래 걸리는 셈을 중간중간 쉴 수 있게 나눈 것(제너레이터)을 끝까지 한 번에 돌림 (시험·미리보기처럼 안 쉬어도 될 때)
export const run = (it) => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
