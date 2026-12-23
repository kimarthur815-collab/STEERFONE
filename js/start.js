// 출발 신호·반응 (v0.051 사용자 요청: "f1 스타팅 라이트 좀 더 크게, 먼저 출발하면 엔진 고장나서 느려지고, 빨리 알맞게 누르면
//   0.몇몇 뜨면서 얼마나 빨리 눌렀는지 뜨고 가속되면서, 나중에 빠른 시작 그런 거로 점수 추가")
// 사용자 결정: 부정 출발 = '잠깐 고장' (5초 동안 엔진 힘 절반 + 보닛 연기, 그 뒤 원래대로) · 다섯 불이 다 켜진 뒤 꺼지는 때 = '무작위' (0.5~3초) ·
//   빠른 출발 = '공짜 부스트' (반응 0.15초 안 2초 → 0.5초 0초, 게이지 안 씀) · 점수 = '반응 순서대로' (150·100·60·30, 부정 출발 −150 — js/score.js)
// 순수 JS (게임·시험이 같이 씀). 나머지 값은 임시값 — README '임의로 정한 것'
import { ko } from './ko.js';
export const START = {
  lights: 5, // 빨간 불: 1초마다 하나씩 켜짐 (v0.035)
  wait: [0.5, 3], // 다섯 불이 다 켜진 뒤 꺼지기까지 (초, 무작위)
  // (v0.210 사용자 "신호등 자꾸 사람들이 못보고 부정출발하는데 어캐하지" → '신호등을 크게 보여 줬다가 차 뒤로 내려오면서 불이 켜지기 시작')
  //   첫 불이 켜지기 hold초 전부터 카메라가 신호등을 크게 비추고, 첫 불이 켜진 뒤 from초에 물러나기 시작해 dur초 만에 차 뒤로
  //   차 뒤에 온 뒤에도 불이 꺼질 때까지는 고개를 조금 들고 있다가(신호등이 화면 꼭대기에 안 붙게) 출발하면 out초 만에 제자리로
  cam: { hold: 1, from: 0.35, dur: 1.45, out: 0.7 },
  grace: 1.8, // 신호가 시작하고 이만큼은 가속을 누르고 있어도 봐줌 (v0.210 카메라가 차 뒤로 올 때까지, 예전 0.3)
  jump: { t: 5, lurch: 3 }, // 부정 출발: 불이 꺼진 때부터 t초 동안 엔진 힘 절반, 누른 순간 앞으로 움찔 (초속 m — 불이 꺼질 때까지는 다시 세워 둠: 먼저 달려 나가 앞서지 않게)
  boost: { best: 0.15, none: 0.5, dur: 2 }, // 빠른 출발 부스트: 반응 best초 안이면 dur초, none초면 0초 (그 사이는 비례)
  ai: { easy: [0.28, 0.45], normal: [0.22, 0.36], hard: [0.17, 0.28] }, // AI 반응 (초, 차마다 무작위) — AI는 부정 출발 안 함
  show: 2.6, // 반응 시간 판을 띄워 두는 시간 (초)
};

// 출발 카메라가 온 정도 0(신호등 앞) ~ 1(차 뒤). t: 첫 불이 켜진 뒤 초 (켜지기 전은 −)
export const startCam = (t) => Math.min(1, Math.max(0, (t - START.cam.from) / START.cam.dur));
// 신호가 시작하고 불이 다 꺼지는 때 (초): 다섯째 불이 켜지고(4초) 0.5~3초 뒤
export const lightsOutAt = (rnd = Math.random) => START.lights - 1 + START.wait[0] + rnd() * (START.wait[1] - START.wait[0]);
// 반응 시간(초) → 공짜 부스트 시간(초)
export function launchFor(r) {
  const B = START.boost;
  if (r == null || !(r >= 0)) return 0;
  return B.dur * Math.min(1, Math.max(0, (B.none - r) / (B.none - B.best)));
}
export function aiReact(level, rnd = Math.random) {
  const [a, b] = START.ai[level] || START.ai.normal;
  return a + rnd() * (b - a);
}
// 반응 시간 한마디
export const reactWord = (r) => (r <= 0.15 ? ko('완벽') : r <= 0.25 ? ko('아주 빠름') : r <= 0.35 ? ko('빠름') : r <= 0.5 ? ko('보통') : ko('늦음'));
