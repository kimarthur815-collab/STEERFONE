// 한 줄 주석(//) 뒤에 코드가 붙어서 안 돌아가는 줄 찾기. 이 저장소는 한 줄이 길어서, 주석을 줄 가운데에 넣으면 그 뒤의 코드가 소리 없이 꺼짐
//   (v0.248에 찾은 것: js/ult/classic.js grab — v0.235부터 '던지기'에서 움켜쥐고 휘두르는 소리가 안 났음)
import { readdirSync, readFileSync, statSync } from 'node:fs';
const files = []; const walk = (d) => { for (const f of readdirSync(d)) { const p = `${d}/${f}`; if (statSync(p).isDirectory()) { if (!/vendor|node_modules/.test(f)) walk(p); } else if (/\.m?js$/.test(f)) files.push(p); } }; walk('js');
// 이 줄에서 주석이 시작하는 자리 (따옴표 안의 //와 주소의 ://는 빼고)
function commentAt(l) {
  let q = ''; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; } if (c === '\'' || c === '"' || c === '`') q = c; else if (c === '/' && l[i + 1] === '/' && !/[:\\]/.test(l[i - 1] || '')) return i; else if (c === '/' && l[i + 1] === '*') { const j = l.indexOf('*/', i + 2); if (j < 0) return -1; i = j + 1; } } return -1;
}
// 우리말 설명 뒤에 '이름 = 값;'이나 'if (…) { … }', '함수(…);' 모양이 줄 끝까지 이어지면 의심
const CODE = /[가-힣][^;{}]*[)\s](?:(?:const|let) )?(?:[A-Za-z_$][\w$.]*(?:\[[^\]]*\])?\s*(?:=|\+=|-=)\s*[^=가-힣][^가-힣]*;|(?:if|for|while) \([^가-힣]*\)[^가-힣]*[;}]|[A-Za-z_$][\w$.]*\([^가-힣]*\);)\s*$/;
const bad = []; for (const f of files) readFileSync(f, 'utf8').split('\n').forEach((l, n) => { const k = commentAt(l); if (k > 0 && l.slice(0, k).trim() && CODE.test(l.slice(k))) bad.push(`${f}:${n + 1} …${l.slice(-90)}`); });
if (bad.length) { console.error(`주석 뒤에 숨은 코드:\n${bad.join('\n')}`); process.exit(1); }
console.log(`hidden ok (파일 ${files.length}개)`);
