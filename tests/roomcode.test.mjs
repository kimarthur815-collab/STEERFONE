// (v0.179) 방 코드 칸: node tests/roomcode.test.mjs
import assert from 'node:assert/strict';
import { codeText } from '../js/roomcode.js';
assert.equal(codeText('m9dl8'), 'M9DL8');
assert.equal(codeText(' hs5-gm '), 'HS5GM');
assert.equal(codeText('ㅗㄴ5흐'), 'HS5GM'); // 한글 자판으로 H S 5 G M
assert.equal(codeText('ㅡ9ㅇㅣ8'), 'M9DL8');
assert.equal(codeText('ㄱ녀ㅕㅕ'), 'RSUUU'); // (첫소리가 앞 글자 끝소리로 붙었다 떨어져도 친 차례 그대로)
assert.equal(codeText('과'), 'RHK');
assert.equal(codeText('abcdefgh'), 'ABCDEF');
assert.equal(codeText(null), '');
console.log('roomcode ok');
