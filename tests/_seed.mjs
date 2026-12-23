// (v0.215) AI가 쓰는 무작위(드리프트·지름길·사고)를 늘 같게 — 시험 결과가 돌릴 때마다 달라지지 않게. SEED=3 node tests/rc.test.mjs 처럼 다른 판도 볼 수 있음
let a = Number(process.env.SEED || 1);
Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
