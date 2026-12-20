// (v0.166) 언어 자동 선택: 브라우저 언어 → 한국어/영어, HTML 글이 사전에 다 있는지, 영어로 불러도 모듈이 도는지 — 실행: node tests/i18n.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickLang, LL, LANG } from '../js/i18n.js';
import { DOM_EN } from '../js/i18n-dom.js';

// 1) 고르는 규칙
assert.equal(pickLang(['ko-KR', 'en-US']), 'ko');
assert.equal(pickLang(['ko']), 'ko');
assert.equal(pickLang(['en-US', 'ko-KR']), 'en'); // 첫 번째 언어로
assert.equal(pickLang(['ja-JP']), 'en');
assert.equal(pickLang(['de-DE']), 'en');
assert.equal(pickLang([]), 'en');
assert.equal(pickLang(undefined), 'en');
assert.equal(pickLang(['en-US'], 'ko'), 'ko'); // 설정에서 고른 것이 앞섬
assert.equal(pickLang(['ko-KR'], 'en'), 'en');
assert.equal(pickLang(['ko-KR'], null, '?map=desert&lang=en'), 'en'); // 주소가 가장 앞섬
assert.equal(pickLang(['en-US'], 'en', '?lang=ko'), 'ko');
assert.equal(pickLang(['kok-IN']), 'en'); // (콘칸어는 한국어 아님)
// 노드(시험)에선 한국어 — 다른 시험들이 한국어 글을 봄
assert.equal(LANG, 'ko');
assert.equal(LL('가', 'a'), '가');

// 2) HTML에 박힌 한국어 글·속성이 사전에 다 있나
const KO = /[\uAC00-\uD7A3]/;
function texts(html) {
  const s = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b[\s\S]*?<\/script>/g, '').replace(/<style\b[\s\S]*?<\/style>/g, '');
  const out = [];
  for (const m of s.matchAll(/\s(?:aria-label|placeholder|title|alt)="([^"]*)"/g)) out.push(m[1]);
  for (const part of s.split(/<[^>]*>/)) out.push(part);
  out.push((/<title>([^<]*)<\/title>/.exec(html) || [])[1] || '');
  return out.map((t) => t.trim()).filter((t) => t && KO.test(t));
}
for (const f of ['index.html', 'phone.html']) {
  const miss = [...new Set(texts(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')))].filter((t) => DOM_EN[t] === undefined);
  assert.deepEqual(miss, [], `${f}: 사전(js/i18n-dom.js)에 없는 글`);
}
for (const [k, v] of Object.entries(DOM_EN)) assert.ok(typeof v === 'string' && v.length, k);

// 3) 페이지 셋(index·play·open)의 맨 앞 언어 규칙이 pickLang과 같은지 (같은 코드 조각)
const RULE = "var l = (navigator.languages && navigator.languages[0]) || navigator.language || ''; return !/^ko\\b/i.test(l);";
for (const f of ['index.html', 'play.html', 'open.html']) assert.ok(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').includes(RULE), `${f}: 언어 규칙`);

// 4) 영어로 불러도 글 모듈들이 문제없이 돌고 영어가 나오는지 (새 프로세스에서 __SF_LANG = 'en')
import { execFileSync } from 'node:child_process';
const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
globalThis.__SF_LANG = 'en';
const { LANG } = await import('./js/i18n.js');
const { VEHICLES, AXES, axisNote } = await import('./js/vehicles.js');
const { MAPS } = await import('./js/maps.js');
const { RULES } = await import('./js/modes.js');
const { reactWord } = await import('./js/start.js');
const KO = /[\\uAC00-\\uD7A3]/;
const vals = [LANG, RULES.gp, MAPS.desert.name, MAPS.desert.desc, reactWord(0.1), ...AXES.map((a) => a.name)];
for (const V of Object.values(VEHICLES)) { vals.push(V.name, V.line); for (const x of [V.base, V.skill]) if (x) vals.push(x.name, ...(x.text ? [x.text] : [])); for (const a of AXES) vals.push(axisNote(V.id, a.key)); }
const bad = vals.filter((v) => typeof v !== 'string' || KO.test(v));
console.log(JSON.stringify({ lang: LANG, bad, sample: [RULES.gp, MAPS.desert.name, VEHICLES.sport.name] }));
`], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
const r = JSON.parse(out);
assert.equal(r.lang, 'en');
assert.deepEqual(r.bad, [], '영어인데 한국어가 남음');
assert.deepEqual(r.sample, ['Grand Prix', 'Desert Canyon', 'Sports car']);

console.log('i18n ok (규칙 · HTML 사전 ' + Object.keys(DOM_EN).length + '개 · 영어 모듈)');
