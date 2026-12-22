// 묶은 파일(dist/)이 지금 소스로 만든 것인지, 페이지가 그걸 가리키는지 (v0.202) — 틀리면 python3 tools/stamp.py
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { srcHash, ROOT } from '../tools/build.mjs';
const text = (f) => readFileSync(`${ROOT}/${f}`, 'utf8'), val = (f) => createHash('sha256').update(readFileSync(`${ROOT}/${f}`)).digest('hex').slice(0, 8);
assert.equal(text('dist/src.txt').trim(), srcHash(), '소스가 바뀌었는데 안 묶음 → python3 tools/stamp.py');
for (const page of ['index.html', 'phone.html']) {
  const L = [...text(page).matchAll(/(?:src|href)="((?:dist|vendor|fonts|img)\/[^"?]+)(?:\?v=(\w+))?"/g)]; assert.ok(L.length > 4);
  for (const [, f, v] of L) assert.equal(v, val(f), `${page}의 ${f} 주소가 옛것`);
}
// 게임 코드에 적힌 파일마다의 값이 진짜와 같나 (다르면 기기에 저장이 안 됨 — sw.js가 확인하고 버림)
const { files } = JSON.parse(text('dist/files.json')); for (const f in files) assert.equal(files[f], val(f), f);
console.log(`dist ok (파일 ${Object.keys(files).length}개)`);
