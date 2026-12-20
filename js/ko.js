// 받침에 따라 붙는 말: josa('해안 고가', '으로', '로') → '해안 고가로', josa('크롬', '을', '를') → '크롬을'
export const josa = (w, a, b) => { const n = (w.charCodeAt(w.length - 1) - 0xac00) % 28; return w + (n === 0 || (n === 8 && b === '로') ? b : a); };
