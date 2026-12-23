// 메뉴·설정의 고르는 단추 (v0.170): 이름(n) · 고를 수 있는 값(v, 이 차례로 넘어감) · 설정 아래 한 줄 설명(d)
//   index.html의 .opt[data-k]가 이 표를 보고 그려짐. 누르면 다음 값, 설정 줄은 ‹ › 양쪽 (js/main.js optStep)
import { ko } from './ko.js';
export const OPT = {
  ai2: { n: ko('AI 차'), v: [['on', ko('2대')], ['off', ko('없음')]] },
  aifill: { n: ko('빈자리'), v: [['on', ko('AI로 채움')], ['off', ko('비워 둠')]] },
  rule: { n: ko('방식'), v: [['race', ko('기본')], ['gp', ko('그랑프리')], ['surv', ko('서바이벌')]] },
  gpn: { n: ko('맵 수'), v: [['2', ko('2개')], ['3', ko('3개')]] },
  laps: { n: ko('바퀴') }, // (숫자: ‹ › 로 하나씩, 누르고 있으면 계속)
  level: { n: ko('AI 실력'), v: [['easy', ko('쉬움')], ['normal', ko('보통')], ['hard', ko('어려움')]] },
  aifit: { n: ko('AI 맞춤'), v: [['on', ko('켬')], ['off', ko('끔')]] },
  gearbox: { n: ko('변속'), v: [['auto', ko('자동')], ['manual', ko('수동')]], d: { auto: ko('기어를 알아서 바꿔요'), manual: ko('화살표 단추나 키보드 E와 Q로 직접 바꿔요') } },
  steer: { n: ko('폰 조향'), v: [['btn', ko('버튼')], ['tilt', ko('기울이기')]], d: { btn: ko('화면의 화살표를 눌러서 꺾어요'), tilt: ko('폰을 핸들처럼 돌려서 꺾어요') } },
  sens: { n: ko('조향 감도'), v: [['soft', ko('둔하게')], ['normal', ko('보통')], ['quick', ko('예민')], ['sharp', ko('아주 예민')]], d: ko('예민할수록 조금만 돌려도 많이 꺾여요') },
  camk: { n: ko('카메라'), v: [['low', ko('느리게')], ['mid', ko('보통')], ['high', ko('빠르게')]], d: ko('꺾을 때 화면이 얼마나 빨리 따라갈지 정해요. 어지러우면 느리게로 해 보세요') },
  gfx: { n: ko('그래픽'), v: [['auto', ko('자동')], ['min', ko('아주 낮음')], ['low', ko('낮음')], ['mid', ko('중간')], ['high', ko('높음')], ['ultra', ko('매우 높음')]] },
  fps: { n: ko('프레임'), v: [['auto', '60'], ['max', ko('최대')]], d: { auto: ko('1초에 60장쯤만 그려서 덜 뜨거워져요'), max: ko('더 부드럽지만 기기가 뜨거워져요') } }, // (v0.175 빠르게 바뀌는 화면에서만 나옴)
  fs: { n: ko('전체화면'), v: [['auto', ko('자동')], ['off', ko('끔')]], d: { auto: ko('시작할 때 화면을 꽉 채워요'), off: ko('브라우저 창 그대로 해요') } },
  music: { n: ko('음악'), v: [['on', ko('켬')], ['off', ko('끔')]], d: ko('달릴 때 나오는 배경 음악이에요. 효과음은 그대로예요') },
};
// auto: 그래픽이 '자동'일 때 실제로 쓰는 등급 → '자동 (중간)' (v0.213 사용자 "그래픽 자동일 때 무슨 그래픽인지 알려주고")
export const optLabel = (k, val, auto) => { const o = OPT[k], f = o && o.v && o.v.find((x) => x[0] === String(val)); return !f ? String(val) : k === 'gfx' && val === 'auto' && auto ? `${f[1]} (${optLabel(k, auto)})` : f[1]; };
export const optNext = (k, val, d) => { const L = OPT[k].v, i = L.findIndex((x) => x[0] === String(val)); return L[(Math.max(0, i) + d + L.length) % L.length][0]; };
export const optHelp = (k, val) => { const d = OPT[k] && OPT[k].d; return !d ? '' : typeof d === 'string' ? d : d[String(val)] || ''; };
