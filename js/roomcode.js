// 방 코드 칸 (v0.179 사용자 "코드 입력안되는 버그"): 폰 자판이 한글인 채로 쳐도 두벌식 같은 자리의 영문으로 바꿈
//   방 코드는 영문 대문자·숫자 6자까지 (js/online.js). 한글 낱자는 글꼴 시험에 걸리지 않게 번호로 씀
const CHO = 'R R S E E F A Q Q T T D W W C Z X V G'.split(' '); // 첫소리 19
const JUNG = 'K O I O J P U P H HK HO HL Y N NJ NP NL B M ML L'.split(' '); // 가운뎃소리 21
const JONG = ['', ...'R R RT S SW SG E F FR FA FQ FT FX FV FG A Q QT T T D W C Z X V G'.split(' ')]; // 끝소리 28
const JAMO = 'R R RT S SW SG E E F FR FA FQ FT FX FV FG A Q Q QT T T D W W C Z X V G K O I O J P U P H HK HO HL Y N NJ NP NL B M ML L'.split(' '); // 낱자 U+3131~U+3163
export function codeText(s) {
  let o = '';
  for (const ch of String(s || '')) {
    const u = ch.charCodeAt(0), c = u - 0xac00;
    if (c >= 0 && c < 11172) o += CHO[Math.floor(c / 588)] + JUNG[Math.floor((c % 588) / 28)] + JONG[c % 28];
    else if (u >= 0x3131 && u <= 0x3163) o += JAMO[u - 0x3131];
    else o += ch;
  }
  return o.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}
