// 탈것 자료 (v0.098 탈것 고르기) — 게임 화면(js/main.js)과 핸들 폰(js/phone.js)이 같이 씀
// real = 실제 물리로 잰 값 (tests/vehicles.test.mjs가 다시 재서 다르면 알려 줌) → 육각형의 속력·제동력·기동성·내구성은 이 값에서 나옴
//   speed 부스트 없이 최고 시속 km · brake 시속 200km에서 멈추는 거리 m · sand 모래밭에서 8초 밟은 뒤 시속 km · tough 내구성
// feel = 잴 수 없는 것 (10점 만점): style 간지 (사용자 결정 '클래식 조금 더 높게, 스포츠카도 좀 높게'), hard 난이도 (임시값, 높을수록 어려움)
import { ko } from './ko.js';
export const AXES = [ // 육각형 꼭짓점: 위에서부터 시계 방향 (맨 아래 = 난이도)
  { key: 'speed', name: ko('속력') },
  { key: 'brake', name: ko('제동력') }, // (사용자가 정한 이름)
  { key: 'move', name: ko('기동성') }, // (사용자가 정한 이름 — 모래·풀밭에서 얼마나 잘 달리는지)
  { key: 'hard', name: ko('난이도') }, // (v0.138 사용자 결정: 능력 대신 난이도 — 높을수록 어려움)
  { key: 'style', name: ko('간지') },
  { key: 'tough', name: ko('내구성') },
];

// base = 기본 효과 (패시브, 늘 켜져 있음 — 사용자 결정: 스포츠카 '간지난다' · 클래식 없음 · 말 '천리마' · RC카 '미니 사이즈' / 스포츠카 것은 말뿐이고 성능은 그대로), skill = 발동 능력 (액티브)
// ult = 필살기 (규칙은 js/ult — 이름은 거기와 같아야 함)
// short = 탈것 고르기에 보이는 짧은 설명 (v0.170), text = 긴 설명 (읽어 주기용)
// line = 소개 한 줄 (클래식은 사용자가 정한 말투 "평범한 자동차 입니다 로봇으로 변하는 것만 빼면요", 스포츠카·말은 사용자가 이쪽이 낫다고 함)
export const VEHICLES = {
  sport: {
    id: 'sport', name: ko('스포츠카'), line: ko('여덟 중 가장 빨라요'),
    real: { speed: 259, brake: 97, sand: 69, tough: 100 }, feel: { style: 9, hard: 4 },
    base: { name: ko('간지난다'), text: '' },
    skill: { name: ko('부스트'), short: ko('가속을 두 번 누르고 있으면 빨라져요'), text: ko('가속을 두 번 누르고 있으면 불을 뿜으며 더 빨라져요'), gauge: 1 },
    ult: { name: ko('불길'), short: ko('바퀴 자국에 불이 붙어서 밟은 차가 타요') },
    note: { style: ko('낮은 차체에 커다란 날개'), hard: ko('쉬워요. 빨라서 커브 앞에서 미리 줄이기만 하면 돼요') },
  },
  classic: {
    id: 'classic', name: ko('클래식'), line: ko('평범한 자동차입니다. 로봇으로 변하는 것만 빼면요.'),
    real: { speed: 250, brake: 105, sand: 66, tough: 130 }, feel: { style: 10, hard: 3 },
    base: null, // (사용자 결정: 상시 효과 없음)
    skill: { name: ko('로봇 팔'), short: ko('앞차를 잡아당기고 앞질러요'), text: ko('게이지 절반으로 로봇 팔을 날려 앞차를 잡아당기고 앞질러요'), gauge: 1 / 2 }, // (v0.245)
    ult: { name: ko('변신'), short: ko('10초 동안 로봇이 돼요. 로봇 팔을 쓰면 앞차를 던져요') },
    note: { style: ko('멀쩡한 세단이 로봇이 되니까'), hard: ko('가장 쉬워요. 튼튼해서 부딪혀도 잘 버텨요') },
  },
  horse: {
    id: 'horse', name: ko('말'), line: ko('모래밭도 풀밭도 도로처럼 달려요'),
    real: { speed: 245, brake: 112, sand: 150, tough: 100 }, feel: { style: 7, hard: 5 },
    base: { name: ko('천리마'), text: ko('모래와 풀밭에서도 안 느려져요') },
    skill: { name: ko('점프'), short: ko('차와 가드레일을 뛰어넘어요'), text: ko('게이지 3분의 1로 차와 가드레일을 뛰어넘어요'), gauge: 1 / 3 },
    ult: { name: ko('말 떼'), short: ko('말 떼가 몰려와 앞차들을 쓸고 가요') },
    note: { style: ko('갈기 휘날리는 기수와 말'), hard: ko('보통이에요. 브레이크가 늦게 들고 점프할 때를 골라야 해요') },
  },
  runner: {
    id: 'runner', name: ko('마라토너'), line: ko('차 사이에서 두 발로 뛰는 사람이에요'),
    real: { speed: 230, brake: 84, sand: 150, tough: 80 }, feel: { style: 8, hard: 7 },
    base: { name: ko('러너스 하이'), short: ko('안 부딪히면 점점 빨라져요'), text: ko('안 부딪히고 달리면 점점 빨라져요') },
    skill: { name: ko('자리 뺏기'), short: ko('옆 탈것을 빼앗아 6초 동안 몰아요'), text: ko('게이지가 가득 차면 옆 탈것의 레이서를 끌어내리고 6초 동안 그 탈것을 몰며 능력도 써요'), gauge: 1 }, // (v0.150 사용자 요청 "마라토너 발동능력 자리 뺏기로")
    ult: { name: ko('잔상'), short: ko('가까이 있거나 나를 본 차가 느려져요') },
    note: { style: ko('헬멧 쓰고 자동차랑 달리기 시합'), hard: ko('어려워요. 느려서 자리 뺏기를 잘 써야 앞서요') },
  },
  sled: {
    id: 'sled', name: ko('루돌프 썰매'), short: ko('썰매'), // (short: 작은 카드에 쓰는 이름 — 길면 그림을 가림)
    line: ko('루돌프가 끄는 썰매예요. 급하면 하늘로 날아요'),
    real: { speed: 243, brake: 122, sand: 46, tough: 110 }, feel: { style: 10, hard: 10 }, // (v0.206 끄는 힘을 올림: 237 → 243 · v0.249 사용자 "루돌프 어려움 10으로": 8 → 10)
    base: { name: ko('눈길 전문'), short: ko('눈길에서 안 미끄러져요'), text: ko('눈과 얼음에서 안 미끄러져요') },
    skill: { name: ko('하늘 날기'), short: ko('꾹 누르는 동안 하늘을 날아요'), text: ko('꾹 누르는 동안 차와 가드레일, 나무 위를 날아요. 게이지가 가득 차면 4.5초쯤 날아요'), gauge: 1 },
    ult: { name: ko('빙판'), short: ko('내 둘레 땅이 얼어붙어요') },
    note: { style: ko('코가 빛나는 루돌프와 반짝이는 썰매'), hard: ko('가장 어려워요. 조종하는 건 루돌프고, 썰매는 헐렁한 줄에 끌려와 코너에서 바깥으로 쓸려요. 멈출 땐 일찍 줄여야 해요') },
  },
  rc: {
    id: 'rc', name: ko('RC카'), line: ko('길이 1m, 주인은 출발점에서 조종기를 잡고 있어요'),
    real: { speed: 259, brake: 100, sand: 102, tough: 40 }, feel: { style: 8, hard: 9 },
    base: { name: ko('미니 사이즈'), short: ko('차 사이로 쏙 빠져나가요'), text: ko('길이 1m라 차 사이로 쏙 빠져나가요') },
    skill: { name: ko('거대화'), short: ko('8초 동안 6m로 커져서 다 튕겨 내요'), text: ko('8초 동안 6m로 커져서 부딪히는 차를 다 튕겨 내요'), gauge: 1 },
    ult: { name: ko('배터리 과충전'), short: ko('10초까지 폭주해요. 한 번 더 누르면 같이 터져요') },
    note: { style: ko('작아서 더 눈에 띄는 빨간 버기'), hard: ko('어려워요. 작고 약해서 치이면 바로 날아가요') },
  },
  bike: {
    id: 'bike', name: ko('오토바이'), line: ko('수명은 짧게, 배기음은 길게'), // (사용자가 정한 글)
    real: { speed: 259, brake: 87, sand: 68, tough: 60 }, feel: { style: 9, hard: 7 },
    base: { name: ko('발차기'), short: ko('옆에 붙은 탈것을 발로 차요'), text: ko('3초쯤 옆에 있는 탈것은 저절로 발로 차서 밀어내요') },
    skill: { name: ko('윌리'), short: ko('앞바퀴를 들고 앞차를 밟고 넘어요'), text: ko('꾹 누르면 앞바퀴를 들고 급가속해요. 앞차를 밟고 넘고, 공중에선 뒤로 한 바퀴 돌아요. 그때 또 누르면 한 바퀴씩 더 돌아요'), gauge: 1 },
    ult: { name: ko('오토바이 날리기'), short: ko('시한폭탄을 붙여서 앞차로 날려요') },
    note: { style: ko('무릎이 땅에 닿을 듯 눕는 빨간 레이싱 바이크'), hard: ko('어려워요. 빠르고 잘 꺾이지만 세게 부딪히면 튕겨 나가요') },
  },
  bit: {
    id: 'bit', name: ko('8비트'), line: ko('해상도는 낮게, 속도는 높게'), // (이름은 사용자가 고름)
    real: { speed: 255, brake: 94, sand: 72, tough: 90 }, feel: { style: 10, hard: 5 },
    base: { name: ko('컨티뉴'), short: ko('한 번은 바로 다시 달려요'), text: ko('부서져도 한 판에 한 번은 그 자리에서 바로 다시 달려요') },
    skill: { name: ko('글리치'), short: ko('흩어졌다가 앞차를 지나서 나타나요'), text: ko('게이지 절반으로 조각조각 흩어졌다가 앞차를 지나 18m 앞에 다시 나타나요'), gauge: 1 / 2 },
    ult: { name: ko('슈팅 모드'), short: ko('전투기가 돼서 앞차들을 공격해요') },
    note: { style: ko('옛날 게임에서 그대로 튀어나온 도트 자동차'), hard: ko('보통이에요. 부딪히면 네모가 우수수 떨어지지만 한 번은 다시 살아나요') },
  },
};

// 잰 값 → 10점 만점
const clamp = (v) => Math.max(1, Math.min(10, Math.round(v)));
const SCALE = {
  speed: (r) => 10 - (259 - r.speed) * 0.22, // 시속 4.5km에 1점
  brake: (r) => 9 - (r.brake - 97) * 0.27, // 3.7m에 1점
  move: (r) => r.sand / 15,
  tough: (r) => 7 + (r.tough - 100) / 10,
};
export const scores = (id) => { const V = VEHICLES[id]; return Object.fromEntries(AXES.map(({ key }) => [key, SCALE[key] ? clamp(SCALE[key](V.real)) : V.feel[key]])); };
// 꼭짓점 하나의 설명 (누르거나 가리키면)
export function axisNote(id, key) {
  const { real: r, note } = VEHICLES[id];
  return key === 'speed' ? id === 'runner' ? ko`시속 ${r.speed}km, 러너스 하이가 다 차면 254km` : ko`부스트 없이 최고 시속 ${r.speed}km`
    : key === 'brake' ? ko`시속 200km에서 ${r.brake}m 만에 멈춰요`
      : key === 'move' ? (r.sand > 100 ? ko`모래밭에서도 시속 ${r.sand}km까지 나와요` : ko`모래밭에서는 시속 ${r.sand}km밖에 못 내요`)
        : key === 'tough' ? (r.tough > 100 ? ko`다른 탈것보다 ${r.tough - 100}% 더 버텨요` : id === 'runner' ? ko('부딪히면 나뒹굴다 벌떡 일어나요') : id === 'bike' ? ko('약해서 세게 부딪히면 사람이 날아가고 부품이 떨어져요') : id === 'rc' ? ko('작아서 큰 차에 치이면 날아가고 금방 부서져요') : r.tough < 100 ? ko`다른 탈것보다 ${100 - r.tough}% 약해요` /* (v0.193 8비트·오토바이에 RC 설명이 뜨던 것) */ : ko('세게 세 번 부딪히면 부서져요'))
          : note[key];
}
