// 메뉴·설정의 고르는 단추 (v0.170): 이름(n) · 고를 수 있는 값(v, 이 차례로 넘어감) · 설정 아래 한 줄 설명(d)
//   index.html의 .opt[data-k]가 이 표를 보고 그려짐. 누르면 다음 값, 설정 줄은 ‹ › 양쪽 (js/main.js optStep)
export const OPT = {
  ai2: { n: 'AI 차', v: [['on', '2대'], ['off', '없음']] },
  aifill: { n: '빈자리', v: [['on', 'AI로 채움'], ['off', '비워 둠']] },
  rule: { n: '방식', v: [['race', '기본'], ['gp', '그랑프리'], ['surv', '서바이벌']] },
  gpn: { n: '맵 수', v: [['2', '2개'], ['3', '3개']] },
  laps: { n: '바퀴' }, // (숫자: ‹ › 로 하나씩, 누르고 있으면 계속)
  level: { n: 'AI 실력', v: [['easy', '쉬움'], ['normal', '보통'], ['hard', '어려움']] },
  aifit: { n: 'AI 맞춤', v: [['on', '켬'], ['off', '끔']] },
  gearbox: { n: '변속', v: [['auto', '자동'], ['manual', '수동']], d: { auto: '기어를 알아서 바꿔요', manual: '화살표 단추나 키보드 E와 Q로 직접 바꿔요' } },
  steer: { n: '폰 조향', v: [['btn', '버튼'], ['tilt', '기울이기']], d: { btn: '화면의 화살표를 눌러서 꺾어요', tilt: '폰을 핸들처럼 돌려서 꺾어요' } },
  sens: { n: '조향 감도', v: [['soft', '둔하게'], ['normal', '보통'], ['quick', '예민'], ['sharp', '아주 예민']], d: '예민할수록 조금만 돌려도 많이 꺾여요' },
  camk: { n: '카메라', v: [['low', '느리게'], ['mid', '보통'], ['high', '빠르게']], d: '차가 꺾을 때 화면이 얼마나 빨리 따라갈지 정해요' },
  gfx: { n: '그래픽', v: [['auto', '자동'], ['min', '아주 낮음'], ['low', '낮음'], ['mid', '중간'], ['high', '높음']] },
  fs: { n: '전체화면', v: [['auto', '자동'], ['off', '끔']], d: { auto: '시작할 때 화면을 꽉 채워요', off: '브라우저 창 그대로 해요' } },
  music: { n: '음악', v: [['on', '켬'], ['off', '끔']], d: '달릴 때 나오는 배경 음악이에요. 효과음은 그대로예요' },
};
export const optLabel = (k, val) => { const o = OPT[k], f = o && o.v && o.v.find((x) => x[0] === String(val)); return f ? f[1] : String(val); };
export const optNext = (k, val, d) => { const L = OPT[k].v, i = L.findIndex((x) => x[0] === String(val)); return L[(Math.max(0, i) + d + L.length) % L.length][0]; };
export const optHelp = (k, val) => { const d = OPT[k] && OPT[k].d; return !d ? '' : typeof d === 'string' ? d : d[String(val)] || ''; };
