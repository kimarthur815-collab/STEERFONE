// 파일 주소: 그림·모델·소리 주소 뒤에 그 파일 내용으로 만든 값을 붙임 → 내용이 바뀐 파일만 새로 받고, 나머지는 기기에 둔 것을 그대로 씀 (sw.js)
//   값은 묶을 때(tools/build.mjs) 넣어 줌. 안 묶고 여는 미리보기 페이지(preview/)에선 주소 그대로
const HASH = typeof __HASH__ === 'undefined' ? null : __HASH__; // eslint-disable-line no-undef
export const BASE = HASH ? '' : new URL('../', import.meta.url).href; // (안 묶은 페이지에서도 맞는 자리)
export const FILES = HASH ? Object.keys(HASH) : []; // 게임이 쓰는 파일 전부
export const asset = (url) => { const p = url.split('?')[0], h = HASH && HASH[p.replace(/^(\.\.?\/)+/, '')]; return h ? `${p}?v=${h}` : url; };
