// 말 (v0.171): 화면에 나오는 한국어가 빠짐없이 ko로 감싸졌는지, 영어(js/lang/en.js)가 다 있는지, 값 자리 {0} {1}이 맞는지 — 실행: node tests/lang.test.mjs
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { EN } from '../js/lang/en.js';
import { ko, josa, LANG } from '../js/ko.js';
const R = new URL('../', import.meta.url), read = (f) => readFileSync(new URL(f, R), 'utf8'), H = /[가-힣]/;

// 자바스크립트를 글 조각으로 읽음: 주석·정규식은 건너뛰고 글(' ")과 템플릿만. 템플릿은 {0} {1}로 이은 열쇠 + 앞에 붙은 말(ko)과 부르는 함수
export function strings(s) {
  const out = []; let i = 0;
  const before = (at) => { let k = at - 1; while (k >= 0 && /\s/.test(s[k])) k--; return k; };
  const call = (at) => { const k = before(at); if (s[k] !== '(') return ''; const m = /([\w$.]+)\s*$/.exec(s.slice(Math.max(0, k - 40), k)); return m ? m[1] : ''; };
  const tag = (at) => { const m = /([\w$]+)$/.exec(s.slice(Math.max(0, at - 24), at)); return m ? m[1] : ''; };
  function tpl(at) { // at: 여는 ` 다음. 닫는 ` 다음 자리를 돌려줌
    let key = '', n = 0, k = at;
    for (;;) { if (s[k] === '\\') { key += esc(s[k + 1]); k += 2; } else if (s[k] === '`') break; else if (s[k] === '$' && s[k + 1] === '{') { key += `{${n++}}`; k = code(k + 2, '}'); } else key += s[k++]; }
    return [key, k + 1];
  }
  const esc = (c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c);
  function code(at, end) {
    let k = at, depth = 0;
    for (; k < s.length;) {
      const c = s[k];
      if (c === '/' && s[k + 1] === '/') { while (k < s.length && s[k] !== '\n') k++; continue; }
      if (c === '/' && s[k + 1] === '*') { k = s.indexOf('*/', k) + 2; continue; }
      if (c === '/' && /[(,=:[!&|?{};>\n]|return|^$/.test((s.slice(Math.max(0, before(k) - 5), before(k) + 1).match(/return$|.$/) || [''])[0])) { let q = k + 1, b = false; while (s[q] !== '/' || b) { if (s[q] === '\\') q++; else if (s[q] === '[') b = true; else if (s[q] === ']') b = false; q++; } k = q + 1; continue; } // 정규식
      if (c === "'" || c === '"') { let t = '', q = k + 1; while (s[q] !== c) { if (s[q] === '\\') { t += esc(s[q + 1]); q += 2; } else t += s[q++]; } if (H.test(t)) out.push({ key: t, by: call(k), at: k }); k = q + 1; continue; }
      if (c === '`') { const g = tag(k), at0 = k, [key, q] = tpl(k + 1); if (H.test(key)) out.push({ key, by: g || call(at0), at: at0, tpl: true }); k = q; continue; }
      if (end) { if (c === '{') depth++; else if (c === '}') { if (!depth) return k + 1; depth--; } }
      k++;
    }
    return k;
  }
  code(i, ''); return out;
}

const js = (d) => readdirSync(new URL(d, R), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'lang' ? [] : js(`${d}${e.name}/`)) : e.name.endsWith('.js') && !/^preview/.test(e.name) ? [`${d}${e.name}`] : []));
const used = new Map(), bare = [];
for (const f of js('js/')) for (const x of strings(read(f))) {
  if (f === 'js/net.js') { if (!/^console/.test(x.by)) used.set(x.key, f); continue; } // (이 파일은 껍데기도 써서 한국어 그대로 — 받는 쪽이 ko로)
  if (x.by === 'ko') used.set(x.key, f); else if (!/^console\.|^josa$/.test(x.by) && !SHADER(x.key) && !/^js\/(env|carmodel|bike|horse|runner|sled|rc|bit|classic)\//.test(f)) bare.push([f, x.key]);
}
function SHADER(k) { return /\b(void main|vec[234]|float|uniform)\b/.test(k); }
for (const f of ['index.html', 'phone.html']) {
  const s = read(f).replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<(\w+)([^>]*) data-en="[^"]*"([^>]*)>[\s\S]*?<\/\1>/g, '');
  for (const m of s.matchAll(/>([^<>]*[가-힣][^<>]*)</g)) used.set(m[1].replace(/\s+/g, ' ').trim(), f);
  for (const m of s.matchAll(/(?:aria-label|placeholder|alt|title)="([^"]*[가-힣][^"]*)"/g)) used.set(m[1], f);
}
const miss = [...used].filter(([k]) => !(k in EN)), PART = new Set(['을', '를', '이에요', '예요', '으로', '로', '은', '이', '과']), left = bare.filter(([f, k]) => !PART.has(k) && !/^js\/(circuit|city|desert|track|winter)\.js$/.test(f)); // (코스 파일의 이름은 화면에 안 나옴 — 보이는 이름은 js/maps.js)
assert.deepEqual(miss, [], 'js/lang/en.js에 없는 말'); assert.deepEqual(left, [], 'ko(…)로 안 감싼 한국어');
const slots = (s) => [...s.matchAll(/\{(\d)\}/g)].map((m) => m[1]).sort().join();
for (const [k, e] of Object.entries(EN)) {
  assert.ok(used.has(k), `코드에 없는 말이 영어에만 있음: ${k}`);
  if (typeof e === 'function') { const t = e('1', '2', '3', '4'); assert.ok(typeof t === 'string' && !/undefined|NaN/.test(t) && !H.test(t), `${k} → ${t}`); } else { assert.equal(slots(e), slots(k), `값 자리: ${k} → ${e}`); assert.ok(!H.test(e), `한글이 남음: ${e}`); }
}
// 한국어는 그대로 (node에서는 늘 한국어)
assert.equal(LANG, 'ko'); assert.equal(ko('시작'), '시작'); assert.equal(ko`${3}위`, '3위'); assert.equal(ko`맵 ${2}개를 ${'x'}`, '맵 2개를 x'); assert.equal(josa('해안 고가', '으로', '로'), '해안 고가로'); assert.equal(josa('크롬', '을', '를'), '크롬을');
assert.ok(read('js/net.js').includes("u.searchParams.set('lang', lg)"), '폰 QR 주소에 게임 화면의 말을 붙임'); // (v0.173)
console.log(`lang ok (말 ${used.size}개)`);
// (v0.219) 값 뒤에 붙는 말: 받침에 맞게
{
  const { ko: K } = await import('../js/ko.js'), T = [[K`${''}걸렸어요. ${'R'}를 누르면 돌아와요`, '걸렸어요. R을 누르면 돌아와요'], [K`걸렸어요. ${'/'}를 누르면`, '걸렸어요. /를 누르면'], [K`뒤집혔어요. ${'복귀 버튼'}로 돌아가세요`, '뒤집혔어요. 복귀 버튼으로 돌아가세요'], [K`뒤집혔어요. ${'R'}로 돌아가세요`, '뒤집혔어요. R로 돌아가세요'],
    [K`${'<kbd>변신</kbd>'}를 누르면 ${'로봇'}`, '<kbd>변신</kbd>을 누르면 로봇'], [K`꺾으면서 ${'<kbd>스페이스</kbd>'}를 꾹`, '꺾으면서 <kbd>스페이스</kbd>를 꾹'], [K`${'2P '}가까이에 뺏을 탈것이 없어요`, '2P 가까이에 뺏을 탈것이 없어요'], [K`2P는 ${'방향키'}로 달려요`, '2P는 방향키로 달려요']];
  for (const [a, b] of T) if (a !== b) throw new Error(`조사: ${a} (${b}여야 함)`); console.log('조사 ok');
}
// (v0.252) 게임 코드가 오기 전에 보이는 글 (느린 인터넷): 페이지 안에서 먼저 바꾸는 영어가 en.js와 같은지, 그때 보이는 글이 빠짐없는지
{
  const s = read('index.html'), W = new Function(`return ${/window\.__enw = (\{[\s\S]*?\});/.exec(s)[1]}`)(), early = [];
  for (const [k, e] of Object.entries(W)) assert.equal(e, EN[k], `index.html의 먼저 바꾸는 말: ${k}`);
  const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a))).replace(/<!--[\s\S]*?-->/g, '');
  for (const b of [cut('<div id="rotate"', '<script>'), cut('<p class="say">', '<div id="lbSet"')]) for (const m of b.matchAll(/>([^<>]*[가-힣][^<>]*)</g)) early.push(m[1].trim());
  assert.ok(early.length >= 8, `${early.length}개`); for (const t of early) assert.ok(t in W, `코드가 오기 전에 한국어로 보임: ${t}`);
  const ph = read('phone.html'), st = ph.slice(ph.indexOf('<section id="start"'), ph.indexOf('</section>', ph.indexOf('<section id="start"'))), sc = ph.slice(ph.indexOf('</section>', ph.indexOf('<section id="start"')), ph.indexOf('id="zeroScreen"'));
  for (const m of st.matchAll(/>([^<>]*[가-힣][^<>]*)</g)) assert.ok(sc.includes(`'${EN[m[1].trim()]}'`), `phone.html: ${m[1]}`); console.log('먼저 보이는 글 ok');
}
// 링크를 보내면 뜨는 미리 보기: 누가 받을지 몰라서 설명은 한국어와 영어가 같이, 제목은 이름만 (사용자 결정)
{ const s = read('index.html'); assert.ok(s.includes('<meta property="og:title" content="STEERFONE">')); for (const k of ['name="description"', 'property="og:description"']) { const t = new RegExp(`<meta ${k} content="([^"]*)"`).exec(s)[1]; assert.ok(H.test(t) && /[A-Za-z]{3,} [A-Za-z]{2,} [A-Za-z]{2,}/.test(t.replace('STEERFONE', '')), `미리 보기 글: ${t}`); } console.log('미리 보기 글 ok'); }
