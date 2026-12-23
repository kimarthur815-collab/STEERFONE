// (v0.186) 점수 발표 마지막(우승)에는 방식과 상관없이 시상대: 리플레이 판이 없었어도 순위판을 왼쪽(rp)으로
// (v0.213 사용자 "2P일 때 리플레이 나오게") 2인용은 점수 발표가 시작될 때 한 화면으로 바뀌고 리플레이도 혼자 할 때처럼
//   js/main.js의 podiumReady와 startReveal 첫 줄을 그대로 떼어 와 브라우저 없이 돌림
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const a = src.indexOf('function podiumReady(mid) {'), b = src.indexOf('\n}\n', a);
assert.ok(a > 0 && b > a, 'main.js에서 podiumReady를 찾음');
assert.ok(/const pod = podiumReady\(mid\);/.test(src) && /if \(pod\) podiumOpen\(\);/.test(src), 'scoreFinal이 podiumReady로 시상대를 엶');

const cls = new Set(), pod = new Function('$', `${src.slice(a, b + 2)}; return podiumReady;`)(() => ({ classList: { add: (c) => cls.add(c) } }));
assert.equal(pod(true), false); assert.equal(cls.size, 0); // 그랑프리 중간 맵: 시상대 없음
assert.equal(pod(false), true); assert.ok(cls.has('rp')); // 리플레이 판이 없었어도 rp

// 점수 발표 첫 줄: 2인용이면 한 화면으로 (그 뒤에 보여 줄 차례·리플레이 판을 정하므로 맨 앞이어야 함)
const m = /function startReveal\(res\) \{\n  (if \(isSplit\(\)\) \{.*?\}) \/\//.exec(src); assert.ok(m, 'startReveal 첫 줄이 한 화면으로 바꿈');
const run = (split) => { const st = { off: 0, kind: null, race: { split } }; new Function('race', 'isSplit', 'splitMode', 'world', 'player', `let fadeV = 0; ${m[1]}`)(st.race, () => st.race.split, (on) => { if (!on) st.off++; }, { setPlayerKind: (k) => { st.kind = k; } }, { kind: 'horse' }); return st; };
{ const s = run(true); assert.equal(s.race.split, false); assert.equal(s.off, 1); assert.equal(s.kind, 'horse'); }
{ const s = run(false); assert.equal(s.off, 0); assert.equal(s.kind, null); } // 혼자·온라인은 그대로
assert.ok(!/isSplit\(\)/.test(src.slice(src.indexOf('function replayStart(cat) {'), src.indexOf('function boardShift()'))), '리플레이가 2인용을 안 가림');
console.log('podium-end ok');
