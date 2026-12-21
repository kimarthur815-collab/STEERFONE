// (v0.186) 점수 발표 마지막(우승)에는 방식과 상관없이 시상대: 2인용은 한 화면으로 바꾸고, 리플레이 판이 없었어도 순위판을 왼쪽(rp)으로
//   js/main.js의 podiumReady를 그대로 떼어 와 브라우저 없이 돌림
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const a = src.indexOf('function podiumReady(mid) {'), b = src.indexOf('\n}\n', a);
assert.ok(a > 0 && b > a, 'main.js에서 podiumReady를 찾음');
assert.ok(/const pod = podiumReady\(mid\);/.test(src) && /if \(pod\) podiumOpen\(\);/.test(src), 'scoreFinal이 podiumReady로 시상대를 엶');
assert.ok(!/race\.rule !== 'race' && !mid && isSplit\(\)/.test(src), '기본 레이스 2인용을 빼던 조건이 없어짐');

const make = (split) => {
  const st = { cls: new Set(), splitOff: 0, kind: null, race: { split, rule: 'race' } };
  const fn = new Function('race', 'isSplit', 'splitMode', 'world', 'player', '$', `${src.slice(a, b + 2)}; return podiumReady;`)(
    st.race, () => st.race.split, (on) => { if (!on) st.splitOff++; }, { setPlayerKind: (k) => { st.kind = k; } }, { kind: 'sport' },
    () => ({ classList: { add: (c) => st.cls.add(c) } }));
  return [fn, st];
};
// 2인용 기본 레이스 마지막: 한 화면으로 + rp
{ const [f, s] = make(true); assert.equal(f(false), true); assert.equal(s.race.split, false); assert.equal(s.splitOff, 1); assert.equal(s.kind, 'sport'); assert.ok(s.cls.has('rp')); }
// 혼자·온라인 (화면 하나): 리플레이 판이 없었어도 rp
{ const [f, s] = make(false); assert.equal(f(false), true); assert.equal(s.splitOff, 0); assert.ok(s.cls.has('rp')); }
// 그랑프리 중간 맵: 시상대 없음, 2인용 그대로
{ const [f, s] = make(true); assert.equal(f(true), false); assert.equal(s.race.split, true); assert.equal(s.cls.size, 0); }
console.log('podium-end ok');
