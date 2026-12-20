import { LL } from './i18n.js';
// 탈것 자료 (v0.098 탈것 고르기) — 게임 화면(js/main.js)과 핸들 폰(js/phone.js)이 같이 씀
// real = 실제 물리로 잰 값 (tests/vehicles.test.mjs가 다시 재서 다르면 알려 줌) → 육각형의 속력·제동력·기동성·내구성은 이 값에서 나옴
//   speed 부스트 없이 최고 시속 km · brake 시속 200km에서 멈추는 거리 m · sand 모래밭에서 8초 밟은 뒤 시속 km · tough 내구성
// feel = 잴 수 없는 것 (10점 만점): style 간지 (사용자 결정 '클래식 조금 더 높게, 스포츠카도 좀 높게'), hard 난이도 (임시값, 높을수록 어려움)
export const AXES = [ // 육각형 꼭짓점: 위에서부터 시계 방향 (맨 아래 = 난이도)
  { key: 'speed', name: LL('속력', 'Speed') },
  { key: 'brake', name: LL('제동력', 'Braking') }, // (사용자가 정한 이름)
  { key: 'move', name: LL('기동성', 'Handling') }, // (사용자가 정한 이름 — 모래·풀밭에서 얼마나 잘 달리는지)
  { key: 'hard', name: LL('난이도', 'Difficulty') }, // (v0.138 사용자 결정: 능력 대신 난이도 — 높을수록 어려움)
  { key: 'style', name: LL('간지', 'Style') },
  { key: 'tough', name: LL('내구성', 'Toughness') },
];

// base = 기본 효과 (패시브, 늘 켜져 있음 — 사용자 결정: 스포츠카 '간지난다' · 클래식 없음 · 말 '천리마' · RC카 '미니 사이즈' / 스포츠카 것은 말뿐이고 성능은 그대로), skill = 발동 능력 (액티브)
// line = 소개 한 줄 (클래식은 사용자가 정한 말투 "평범한 자동차 입니다 로봇으로 변하는 것만 빼면요", 스포츠카·말은 사용자가 이쪽이 낫다고 함)
export const VEHICLES = {
  sport: {
    id: 'sport', name: LL('스포츠카', 'Sports car'), line: LL('여덟 중 가장 빨라요', 'The fastest of the eight'),
    real: { speed: 259, brake: 97, sand: 69, tough: 100 }, feel: { style: 9, hard: 4 },
    base: { name: LL('간지난다', 'Looks sharp'), text: '' },
    skill: { name: LL('부스트', 'Boost'), text: LL('가속을 두 번 누르고 있으면 불을 뿜으며 더 빨라져요', 'Double-tap and hold gas to shoot flames and go faster'), gauge: 1 },
    note: { style: LL('낮은 차체에 커다란 날개', 'Low body, huge wing'), hard: LL('쉬워요. 빨라서 커브 앞에서 미리 줄이기만 하면 돼요', 'Easy. It is fast, so just slow down before corners') },
  },
  classic: {
    id: 'classic', name: LL('클래식', 'Classic'), line: LL('평범한 자동차입니다. 로봇으로 변하는 것만 빼면요.', 'An ordinary car. Except it turns into a robot.'),
    real: { speed: 250, brake: 105, sand: 66, tough: 130 }, feel: { style: 10, hard: 3 },
    base: null, // (사용자 결정: 상시 효과 없음)
    skill: { name: LL('변신', 'Transform'), text: LL('게이지가 가득 차면 10초 동안 로봇이 돼서 차를 밟아요', 'With a full gauge, becomes a robot for 10s and stomps cars'), gauge: 1 },
    note: { style: LL('멀쩡한 세단이 로봇이 되니까', 'A plain sedan that turns into a robot'), hard: LL('가장 쉬워요. 튼튼해서 부딪혀도 잘 버텨요', 'Easiest. Tough enough to shrug off crashes') },
  },
  horse: {
    id: 'horse', name: LL('말', 'Horse'), line: LL('모래밭도 풀밭도 도로처럼 달려요', 'Runs on sand and grass like it is road'),
    real: { speed: 245, brake: 112, sand: 150, tough: 100 }, feel: { style: 7, hard: 5 },
    base: { name: LL('천리마', 'Wonder steed'), text: LL('모래와 풀밭에서도 안 느려져요', 'No slowdown on sand or grass') },
    skill: { name: LL('점프', 'Jump'), text: LL('게이지 3분의 1로 차와 가드레일을 뛰어넘어요', 'Leap over cars and guardrails for a third of the gauge'), gauge: 1 / 3 },
    note: { style: LL('갈기 휘날리는 기수와 말', 'A rider and a horse with a flowing mane'), hard: LL('보통이에요. 브레이크가 늦게 들고 점프할 때를 골라야 해요', 'Medium. Brakes late, and you have to time your jumps') },
  },
  runner: {
    id: 'runner', name: LL('마라토너', 'Marathoner'), line: LL('차 사이에서 두 발로 뛰는 사람이에요', 'A person running on two feet between cars'),
    real: { speed: 230, brake: 84, sand: 150, tough: 80 }, feel: { style: 8, hard: 7 },
    base: { name: LL('러너스 하이', "Runner's high"), text: LL('안 부딪히고 달리면 점점 빨라져요', 'Gets faster the longer you run without a hit') },
    skill: { name: LL('자리 뺏기', 'Hijack'), text: LL('옆 탈것의 레이서를 끌어내리고 6초 동안 그 탈것을 몰며 능력도 써요', 'Pull a nearby racer off their ride, drive it for 6s and use its ability'), gauge: 1 / 2 }, // (v0.150 사용자 요청 "마라토너 발동능력 자리 뺏기로")
    note: { style: LL('헬멧 쓰고 자동차랑 달리기 시합', 'Racing cars on foot, in a helmet'), hard: LL('어려워요. 느려서 자리 뺏기를 잘 써야 앞서요', 'Hard. Slow, so you need good hijacks to get ahead') },
  },
  sled: {
    id: 'sled', name: LL('루돌프 썰매', 'Reindeer sleigh'), short: LL('썰매', 'Sleigh'), // (short: 작은 카드에 쓰는 이름 — 길면 그림을 가림)
    line: LL('루돌프가 끄는 썰매예요. 급하면 하늘로 날아요', 'A sleigh pulled by a reindeer. In a hurry, it flies'),
    real: { speed: 237, brake: 123, sand: 46, tough: 110 }, feel: { style: 10, hard: 8 }, // (v0.149 줄에 끌려오는 썰매라 더 어려움: 6 → 8)
    base: { name: LL('눈길 전문', 'Snow expert'), text: LL('눈과 얼음에서 안 미끄러져요', 'No sliding on snow and ice') },
    skill: { name: LL('하늘 날기', 'Fly'), text: LL('꾹 누르는 동안 차·가드레일·나무 위를 날아요 (가득 찬 게이지로 약 4.5초)', 'Hold to fly over cars, guardrails and trees (about 4.5s on a full gauge)'), gauge: 1 },
    note: { style: LL('코가 빛나는 루돌프와 반짝이는 썰매', 'A glowing-nosed reindeer and a sparkly sleigh'), hard: LL('어려워요. 조종하는 건 루돌프고, 썰매는 헐렁한 줄에 끌려와 코너에서 바깥으로 쓸려요. 멈출 땐 일찍 줄여야 해요', 'Hard. You steer the reindeer, and the sleigh swings wide on a loose rope in corners. Slow down early to stop') },
  },
  rc: {
    id: 'rc', name: LL('RC카', 'RC car'), line: LL('길이 1m, 주인은 출발점에서 조종기를 잡고 있어요', '1m long, its owner holds the remote at the start line'),
    real: { speed: 259, brake: 100, sand: 102, tough: 40 }, feel: { style: 8, hard: 9 },
    base: { name: LL('미니 사이즈', 'Mini size'), text: LL('길이 1m라 차 사이로 쏙 빠져나가요', 'Only 1m long, slips right between cars') },
    skill: { name: LL('거대화', 'Giant'), text: LL('8초 동안 6m로 커져서 부딪히는 차를 다 튕겨 내요', 'Grows to 6m for 8s and bats away every car it hits'), gauge: 1 },
    note: { style: LL('작아서 더 눈에 띄는 빨간 버기', 'A red buggy that stands out by being tiny'), hard: LL('가장 어려워요. 작고 약해서 치이면 바로 날아가요', 'Hardest. Small and fragile, it goes flying when hit') },
  },
  bike: {
    id: 'bike', name: LL('오토바이', 'Motorbike'), line: LL('수명은 짧게, 배기음은 길게', 'Short life, long exhaust note'), // (사용자가 정한 글)
    real: { speed: 259, brake: 87, sand: 68, tough: 60 }, feel: { style: 9, hard: 7 },
    base: { name: LL('발차기', 'Kick'), text: LL('3초쯤 옆에 있는 탈것은 저절로 발로 차서 밀어내요', 'Automatically kicks away anything beside you for about 3s') },
    skill: { name: LL('윌리', 'Wheelie'), text: LL('꾹 누르면 앞바퀴를 들고 급가속해요. 앞차를 밟고 넘고, 공중에선 뒤로 한 바퀴 — 그때 또 누르면 한 바퀴씩 더 돌아요', 'Hold to lift the front wheel and surge ahead. Ride over cars; in the air it backflips, press again for one more flip each time'), gauge: 1 },
    note: { style: LL('무릎이 땅에 닿을 듯 눕는 빨간 레이싱 바이크', 'A red race bike that leans till your knee nearly touches the ground'), hard: LL('어려워요. 빠르고 잘 꺾이지만 세게 부딪히면 튕겨 나가요', 'Hard. Fast and nimble, but a big hit throws you off') },
  },
  bit: {
    id: 'bit', name: LL('8비트', '8-bit'), line: LL('해상도는 낮게, 속도는 높게', 'Low resolution, high speed'), // (이름은 사용자가 고름)
    real: { speed: 255, brake: 94, sand: 72, tough: 90 }, feel: { style: 10, hard: 5 },
    base: { name: LL('컨티뉴', 'Continue'), text: LL('부서져도 한 판에 한 번은 그 자리에서 바로 다시 달려요', 'Once per race, comes back right where it was wrecked') },
    skill: { name: LL('글리치', 'Glitch'), text: LL('게이지 절반으로 조각조각 흩어졌다가 앞차를 지나 22m 앞에 다시 나타나요', 'For half the gauge, scatters into pieces and reappears 22m ahead, past the car in front'), gauge: 1 / 2 },
    note: { style: LL('옛날 게임에서 그대로 튀어나온 도트 자동차', 'A pixel car straight out of an old game'), hard: LL('보통이에요. 부딪히면 네모가 우수수 떨어지지만 한 번은 다시 살아나요', 'Medium. Crashes shed blocks everywhere, but it comes back once') },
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
  return key === 'speed' ? id === 'runner' ? LL(`시속 ${r.speed}km, 러너스 하이가 다 차면 254km`, `${r.speed} km/h, 254 km/h at full runner's high`) : LL(`부스트 없이 최고 시속 ${r.speed}km`, `Top speed ${r.speed} km/h without boost`)
    : key === 'brake' ? LL(`시속 200km에서 ${r.brake}m 만에 멈춰요`, `Stops from 200 km/h in ${r.brake}m`)
      : key === 'move' ? (r.sand > 100 ? LL(`모래밭에서도 시속 ${r.sand}km까지 나와요`, `Still does ${r.sand} km/h on sand`) : LL(`모래밭에서는 시속 ${r.sand}km밖에 못 내요`, `Only ${r.sand} km/h on sand`))
        : key === 'tough' ? (r.tough > 100 ? LL(`다른 탈것보다 ${r.tough - 100}% 더 버텨요`, `Takes ${r.tough - 100}% more than other rides`) : id === 'runner' ? LL('부딪히면 나뒹굴다 벌떡 일어나요', 'Tumbles on impact, then springs back up') : r.tough < 100 ? LL('작아서 큰 차에 치이면 날아가고 금방 부서져요', 'Small, so big cars send it flying and it breaks fast') : LL('세게 세 번 부딪히면 부서져요', 'Three hard hits and it breaks'))
          : note[key];
}
