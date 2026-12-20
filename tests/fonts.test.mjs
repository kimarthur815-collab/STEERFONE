// 화면 글꼴(fonts/steer)에 빠진 글자가 없나 (v0.170): 쓰는 한글만 담아 두어서, 새 글자를 쓰면 그 글자만 다른 글꼴로 나옴 → tools/fonts.py를 다시 돌릴 것
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const R = new URL('../', import.meta.url), text = (f) => readFileSync(new URL(f, R), 'utf8');
const js = (d) => readdirSync(new URL(d, R), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? js(`${d}${e.name}/`) : e.name.endsWith('.js') ? [`${d}${e.name}`] : []));
const bare = (s) => s.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1'); // 주석 빼고 (화면에 안 나옴)
const have = new Set(text('fonts/steer/chars.txt')), miss = new Map();
for (const f of ['index.html', 'phone.html', 'open.html', 'play.html', ...js('js/')]) for (const c of bare(text(f)).match(/[가-힣ㄱ-ㅎㅏ-ㅣ]/g) || []) if (!have.has(c)) miss.set(c, f);
assert.equal(miss.size, 0, `화면 글꼴에 없는 글자: ${[...miss].map(([c, f]) => `${c}(${f})`).join(' ')} → python3 tools/fonts.py <원본 ttf 폴더>`);
console.log(`fonts ok (글자 ${have.size}개)`);
