// 차 손상 (v0.034). 사용자 결정: 부딪히면 내구도가 닳고 0이면 완전히 부서짐 (v0.110부터 5초 뒤 새 차 — 예전엔 리타이어) · 부서질수록 속도·가속이 떨어짐 ·
// 리어 윙·스플리터가 떨어지면 코너에서 덜 붙음 · 범퍼·스플리터·스커트·윙·미러·램프·보닛·트렁크·문·바퀴가 떨어짐 ·
// R(복귀)을 누르면 조금 수리 · 찌그러짐·유리 금·연기·불꽃 · 화면엔 부위별 차 그림 + 남은 %
// 순수 JS (테스트 가능): 물리가 hit()·scrape()·fall()을 부르고, 그림(scene)은 fx 줄, 온라인은 net 줄을 읽어 감
import { PART, PARTS } from './carmodel/partlist.js';
import { LL } from './i18n.js';

// 임시값 ("너가 알아서"라고 한 것 포함 — README '임의로 정한 것')
export const DMG = {
  bigKmh: 150, bigHits: 3, // 정면으로 시속 150km 큰 사고 3번이면 완전히 부서짐
  minV: 3, // 이보다 약하게(m/s, 약 11km/h) 부딪히면 안 닳음
  carK: 0.6, // 차끼리: 서로 다가온 속도의 이만큼을 벽에 박은 셈 (둘이 충격을 나눠 가짐)
  breakK: 0.8, // 가드레일을 뚫으면 덜 막혀서 이만큼만
  fall: 15, // 가드레일을 뚫고 맵 밖으로 떨어지면 (%) (v0.040부터 안 씀)
  roll: 37, rollJ: 1.7e5, rollP: 0.72, roofV: 3.5, // (v0.046) 구르기: 몸통이 땅에 닿아 잃은 에너지 rollJ(J)마다 roll% (늘수록 조금씩 덜: ^rollP), 뒤집혀 지붕이 초속 roofV(m) 넘게 땅에 부딪히면 윙·거울 떨어짐
  scrape: 0.5, // 벽에 대고 긁는 동안 1초에 (%, 시속 100km 기준, 빠를수록 더)
  scrapeMinV: 4, // 이보다 느리게(m/s) 미끄러지면 안 긁힘
  spread: 0.3, // 부딪힌 부위 옆 부위도 이만큼 같이
  repair: 15, repairEvery: 10, // R 한 번에 15%, 10초에 한 번만 (그 사이 R은 복귀만)
  power: 0.35, drag: 0.5, // 내구도 0에 가까울수록 엔진 힘 −35%, 공기 저항 +50% (그 사이는 비례)
  wingDf: 0.35, splitDf: 0.55, // 리어 윙이 떨어지면 뒤 다운포스 35%만, 스플리터가 떨어지면 앞 55%만 (덜렁거리면 75%·85%)
  dentMin: 1.5, dentY: 0.55, dentMax: 0.12, // 찌그러짐: 이만큼(%) 넘게 닳는 사고부터, 높이 0.55m, 가장 깊게 12cm
  crackMin: 5, crackMax: 5, // 앞유리 금: 앞·옆을 이만큼(%) 넘게 박으면, 최대 5군데
  wheelOnDeath: 10, // 완전히 부순 사고가 이만큼(%) 넘게 세면 그쪽 바퀴가 빠짐
  stomp: 50, flat: 3, // (v0.081 사용자 결정) 클래식 로봇에게 밟히면 내구도 −50% · 납작한 시간(초, 그동안은 또 안 밟힘 — 끝에 다시 펴짐)
  smoke: [50, 25], // 내구도 50% 밑 옅은 연기, 25% 밑 짙은 연기 (0 = 검은 연기)
};

// 부위 (위에서 본 차, 앞부터 시계 방향): 앞 · 앞오른쪽 · 오른옆 · 뒤오른쪽 · 뒤 · 뒤왼쪽 · 왼옆 · 앞왼쪽
export const ZONES = ['F', 'FR', 'SR', 'BR', 'B', 'BL', 'SL', 'FL'];
const F = 0, FR = 1, SR = 2, BR = 3, B = 4, BL = 5, SL = 6, FL = 7;

// 떨어지는 부품: 부위 손상(%)을 가중치로 더한 값이 loose를 넘으면 덜렁, off를 넘으면 떨어짐 (loose 없으면 바로 떨어짐)
// with: 같이 없어지는 것 (문이 떨어지면 문 유리)
export const RULES = [
  { part: 'splitter', z: [[F, 1], [FL, 0.6], [FR, 0.6]], loose: 8, off: 16 },
  { part: 'bumperF', z: [[F, 1], [FL, 0.7], [FR, 0.7]], loose: 12, off: 26 },
  { part: 'hood', z: [[F, 1], [FL, 0.4], [FR, 0.4]], loose: 16, off: 32 },
  { part: 'head_l', z: [[FL, 1], [F, 0.5]], off: 10 },
  { part: 'head_r', z: [[FR, 1], [F, 0.5]], off: 10 },
  { part: 'mirror_l', z: [[SL, 1], [FL, 0.5]], off: 6 },
  { part: 'mirror_r', z: [[SR, 1], [FR, 0.5]], off: 6 },
  { part: 'door_l', z: [[SL, 1], [FL, 0.3], [BL, 0.3]], loose: 14, off: 28, with: ['win_l'] },
  { part: 'door_r', z: [[SR, 1], [FR, 0.3], [BR, 0.3]], loose: 14, off: 28, with: ['win_r'] },
  { part: 'skirt_l', z: [[SL, 1], [FL, 0.4], [BL, 0.4]], loose: 8, off: 16 },
  { part: 'skirt_r', z: [[SR, 1], [FR, 0.4], [BR, 0.4]], loose: 8, off: 16 },
  { part: 'bumperR', z: [[B, 1], [BL, 0.7], [BR, 0.7]], loose: 12, off: 26 },
  { part: 'diffuser', z: [[B, 1], [BL, 0.6], [BR, 0.6]], loose: 8, off: 16 },
  { part: 'trunk', z: [[B, 1], [BL, 0.4], [BR, 0.4]], loose: 16, off: 32 },
  { part: 'wing', z: [[B, 1], [BL, 0.5], [BR, 0.5]], loose: 14, off: 24 },
  { part: 'tail_l', z: [[BL, 1], [B, 0.5]], off: 10 },
  { part: 'tail_r', z: [[BR, 1], [B, 0.5]], off: 10 },
  { part: 'wheel_fl', z: [[FL, 1]], off: 45 },
  { part: 'wheel_fr', z: [[FR, 1]], off: 45 },
  { part: 'wheel_rl', z: [[BL, 1]], off: 45 },
  { part: 'wheel_rr', z: [[BR, 1]], off: 45 },
].map((r) => ({ ...r, id: PART[r.part], loose: r.loose ?? r.off, with: (r.with || []).map((n) => PART[n]) }));
export const OK = 0, LOOSE = 1, OFF = 2;

// v0.040 사용자 요청 "부서지면 부위에 따라 어디 부서졌다 잠깐 말해주면서 패널티 알려주게": 부품마다 이름 + 물리 벌 (덜렁 / 떨어짐)
// drag: 공기 저항 더함 (덜렁이면 절반), aeroR: 뒤 다운포스 배율, 바퀴: 힘·접지 (임시값 — README '임의로 정한 것')
export const PART_INFO = {
  splitter: { name: LL('스플리터', 'Splitter'), what: [LL('앞 다운포스 −15%', 'Front downforce −15%'), LL('앞 다운포스 −45% · 코너에서 앞이 덜 붙어요', 'Front downforce −45% · less front grip in corners')] },
  wing: { name: LL('리어 윙', 'Rear wing'), what: [LL('뒤 다운포스 −25%', 'Rear downforce −25%'), LL('뒤 다운포스 −65% · 코너에서 뒤가 잘 빠져요', 'Rear downforce −65% · the rear slides out in corners')] },
  diffuser: { name: LL('디퓨저', 'Diffuser'), aeroR: [0.95, 0.85], what: [LL('뒤 다운포스 −5%', 'Rear downforce −5%'), LL('뒤 다운포스 −15%', 'Rear downforce −15%')] },
  bumperF: { name: LL('앞 범퍼', 'Front bumper'), drag: 0.04, what: [LL('공기 저항 +2%', 'Drag +2%'), LL('공기 저항 +4%', 'Drag +4%')] },
  bumperR: { name: LL('뒤 범퍼', 'Rear bumper'), drag: 0.03, what: [LL('공기 저항 +1.5%', 'Drag +1.5%'), LL('공기 저항 +3%', 'Drag +3%')] },
  hood: { name: LL('보닛', 'Hood'), drag: 0.03, what: [LL('공기 저항 +1.5%', 'Drag +1.5%'), LL('공기 저항 +3%', 'Drag +3%')] },
  trunk: { name: LL('트렁크', 'Trunk'), drag: 0.02, what: [LL('공기 저항 +1%', 'Drag +1%'), LL('공기 저항 +2%', 'Drag +2%')] },
  door_l: { name: LL('왼쪽 문', 'Left door'), drag: 0.04, what: [LL('공기 저항 +2%', 'Drag +2%'), LL('공기 저항 +4%', 'Drag +4%')] },
  door_r: { name: LL('오른쪽 문', 'Right door'), drag: 0.04, what: [LL('공기 저항 +2%', 'Drag +2%'), LL('공기 저항 +4%', 'Drag +4%')] },
  skirt_l: { name: LL('왼쪽 사이드 스커트', 'Left side skirt'), drag: 0.02, what: [LL('공기 저항 +1%', 'Drag +1%'), LL('공기 저항 +2%', 'Drag +2%')] },
  skirt_r: { name: LL('오른쪽 사이드 스커트', 'Right side skirt'), drag: 0.02, what: [LL('공기 저항 +1%', 'Drag +1%'), LL('공기 저항 +2%', 'Drag +2%')] },
  mirror_l: { name: LL('왼쪽 미러', 'Left mirror'), what: [null, LL('왼쪽 거울이 안 보여요', 'Left mirror is out')] },
  mirror_r: { name: LL('오른쪽 미러', 'Right mirror'), what: [null, LL('오른쪽 거울이 안 보여요', 'Right mirror is out')] },
  head_l: { name: LL('왼쪽 전조등', 'Left headlight'), what: [null, LL('전조등이 하나 꺼졌어요', 'One headlight is out')] },
  head_r: { name: LL('오른쪽 전조등', 'Right headlight'), what: [null, LL('전조등이 하나 꺼졌어요', 'One headlight is out')] },
  tail_l: { name: LL('왼쪽 후미등', 'Left taillight'), what: [null, LL('달리는 데는 지장 없어요', 'No effect on driving')] },
  tail_r: { name: LL('오른쪽 후미등', 'Right taillight'), what: [null, LL('달리는 데는 지장 없어요', 'No effect on driving')] },
  wheel_fl: { name: LL('앞왼쪽 바퀴', 'Front-left wheel'), wheel: true, what: [null, LL('엔진 힘 −40% · 접지 −30%', 'Engine power −40% · grip −30%')] },
  wheel_fr: { name: LL('앞오른쪽 바퀴', 'Front-right wheel'), wheel: true, what: [null, LL('엔진 힘 −40% · 접지 −30%', 'Engine power −40% · grip −30%')] },
  wheel_rl: { name: LL('뒤왼쪽 바퀴', 'Rear-left wheel'), wheel: true, what: [null, LL('엔진 힘 −40% · 접지 −30%', 'Engine power −40% · grip −30%')] },
  wheel_rr: { name: LL('뒤오른쪽 바퀴', 'Rear-right wheel'), wheel: true, what: [null, LL('엔진 힘 −40% · 접지 −30%', 'Engine power −40% · grip −30%')] },
};
// (오토바이) 같은 자리의 오토바이 부품 이름 (없는 부품은 안 알림). 바퀴는 안 떨어지고 찌그러짐
export const BIKE_PART = { splitter: LL('앞 흙받이', 'Front fender'), hood: LL('앞유리', 'Windscreen'), door_l: LL('왼쪽 옆 덮개', 'Left side cover'), door_r: LL('오른쪽 옆 덮개', 'Right side cover'), mirror_l: LL('왼쪽 거울', 'Left mirror'), mirror_r: LL('오른쪽 거울', 'Right mirror'), skirt_r: LL('배기통', 'Exhaust'), bumperR: LL('번호판', 'Number plate'), wheel_fl: LL('앞바퀴', 'Front wheel'), wheel_rl: LL('뒷바퀴', 'Rear wheel') };
export const WHEEL_OFF = { power: 0.6, grip: 0.7 }; // 바퀴가 빠지면 (하나라도)
export const HP_NOTES = [75, 50, 25]; // 내구도가 이 밑으로 내려가면 한 번씩 알림 (엔진 힘·공기 저항)

// 어느 부위: (lx, ly) 닿은 곳 (차 기준 m: 앞 +, 왼쪽 +), (nx, ny) 차에서 부딪힌 쪽 (단위 벡터)
export function zoneOf(lx, ly, nx, ny, hl = 2.25, hw = 0.95) {
  if (Math.abs(nx) >= 0.7) { // 앞이나 뒤로 박음: 닿은 곳이 옆으로 치우쳤으면 모서리
    const front = nx > 0, off = ly / hw;
    if (off > 0.55) return front ? FL : BL;
    if (off < -0.55) return front ? FR : BR;
    return front ? F : B;
  }
  const left = ny > 0, f = lx / hl; // 옆으로 박음: 앞뒤 어디쯤인지
  if (f > 0.5) return left ? FL : FR;
  if (f < -0.5) return left ? BL : BR;
  return left ? SL : SR;
}

const DENT_N = 8;

export class Damage {
  constructor() {
    this.tough = 1;
    this.fx = []; // 그림 쪽이 읽어 감: ['0'] 처음으로 · ['p', 부품, 상태] · ['D', 찌그러짐…] · ['C', 금…] · ['x'] 부서짐(내구도 0) · ['h', lx, ly, 세기, 부위] 부딪힘
    this.net = []; // 온라인으로 보낼 것 (내 기기가 모는 차만: 'p', 'D', 'C', 'x', 'S', '0')
    this.notes = []; // 화면 알림 (v0.040): { part 이름, st 상태 } · { hp 문턱 }
    this.ver = 0;
    this.reset();
  }

  reset() {
    this.hp = 100;
    this.flatT = 0; // (v0.081) 밟혀 납작한 남은 시간
    this.dead = false;
    this.zone = new Float32Array(8);
    this.parts = new Uint8Array(PARTS.length);
    this.dents = []; // { x, y, z: 차 모양 좌표 (오른쪽 +x, 위 +y, 앞 −z), r: 반지름, dx, dy, dz: 안으로 미는 방향, d: 깊이 }
    this.cracks = []; // { x, z: 앞유리 위 자리 (차 모양 좌표), s: 크기, seed }
    this.repairT = -1e9;
    this.noteHp = Infinity; // 마지막으로 알린 내구도 문턱
    this.fx.length = 0;
    if (this.notes) this.notes.length = 0;
    this.net.length = 0;
    this.fx.push(['0']);
    this.ver++;
  }

  // (v0.110 사용자 요청 "리타이어 5초 뒤 늦게 다시 스폰") 새 차로: 처음 모습·내구도 100%. 온라인 다른 기기와 리플레이에도 알림 ('0')
  revive() { this.reset(); this.net.push(['0']); if (this.onEv) this.onEv(['0']); }

  // (v0.095) simple: 말 — 내구도만 닳고 떨어질 부품·찌그러짐·유리가 없음
  // (v0.098) tough: 튼튼함 (1 = 보통) — 부딪힘·구르기·긁힘으로 닳는 양을 이만큼 나눔 (로봇에게 밟히는 −50%는 그대로)
  // 물리에 쓰는 값
  get power() { return (1 - DMG.power * (1 - this.hp / 100)) * (this.wheelOff ? WHEEL_OFF.power : 1); }
  get dragK() {
    let k = 1 + DMG.drag * (1 - this.hp / 100);
    for (const n in PART_INFO) { const d = PART_INFO[n].drag, st = this.parts[PART[n]]; if (d && st) k += st === OFF ? d : d / 2; } // (v0.040) 떨어진 부품만큼
    return k;
  }
  get aeroF() { const s = this.parts[PART.splitter]; return s === OFF ? DMG.splitDf : s === LOOSE ? 0.85 : 1; }
  get aeroR() {
    const s = this.parts[PART.wing], d = this.parts[PART.diffuser], a = PART_INFO.diffuser.aeroR;
    return (s === OFF ? DMG.wingDf : s === LOOSE ? 0.75 : 1) * (d === OFF ? a[1] : d === LOOSE ? a[0] : 1);
  }
  get wheelOff() { return this.parts[PART.wheel_fl] === OFF || this.parts[PART.wheel_fr] === OFF || this.parts[PART.wheel_rl] === OFF || this.parts[PART.wheel_rr] === OFF; }
  get grip() { return this.wheelOff ? WHEEL_OFF.grip : 1; } // (v0.040) 접지 배율
  // 연기: 0 없음 · 1 옅음 · 2 짙음 · 3 검음(완전히 부서짐)
  get smoke() { return this.dead ? 3 : this.hp < DMG.smoke[1] ? 2 : this.hp < DMG.smoke[0] ? 1 : 0; }

  _ev(e) {
    this.fx.push(e); this.net.push(e); this.ver++;
    if (this.onEv) this.onEv(e); // (v0.057 리플레이: 부서짐도 그때그때 적음)
    if (e[0] === 'p' && e[2] !== OK && this.notes) this.notes.push({ part: PARTS[e[1]] && PARTS[e[1]].name, st: e[2] }); // (v0.040 화면 알림)
  }

  // (v0.081) 클래식 로봇에게 밟힘: 납작 ('S' — 그림·온라인) + 내구도 −DMG.stomp% (사방이 조금씩, 0이면 완전히 부서짐)
  stomp() {
    if (this.dead || this.god || this.flatT > 0) return 0;
    this.flatT = DMG.flat;
    this._ev(['S']);
    const amt = Math.min(DMG.stomp, this.hp);
    for (let z = 0; z < 8; z++) this.zone[z] += amt * 0.15;
    this._wear(amt * 0.4, F); this.hp = Math.max(0, this.hp - amt * 0.6); // (_wear가 알림·부서짐을 맡음 — 나머지는 그대로 뺌)
    if (this.hp <= 0 && !this.dead) { this.dead = true; this._ev(['x']); this._blowOff(); }
    this._parts();
    this.ver++;
    return amt;
  }

  // 부딪힘: v = 벽에 박은 셈 치는 속도 (m/s), 닿은 곳·방향은 zoneOf와 같음. 닳은 양(%)을 돌려줌
  hit(v, lx, ly, nx, ny, rnd = Math.random) {
    if (this.dead || this.god || v <= DMG.minV) return 0;
    const vb = DMG.bigKmh / 3.6;
    const amt = ((100 / DMG.bigHits) * 1.0001 * ((v - DMG.minV) / (vb - DMG.minV)) ** 2) / this.tough;
    const zone = zoneOf(lx, ly, nx, ny);
    const wasDead = this.dead;
    this._wear(amt, zone);
    this.fx.push(['h', lx, ly, amt, zone]);
    if (amt >= DMG.dentMin) this._dent(lx, ly, nx, ny, amt);
    if (amt >= DMG.crackMin && ([F, FL, FR, SL, SR].includes(zone) || amt >= 15)) this._crack(zone, amt, rnd);
    this._parts();
    if (!wasDead && this.dead && amt >= DMG.wheelOnDeath) this._wheelOff(zone, lx, ly);
    return amt;
  }

  // v0.046 구르기: 몸통이 땅에 끌리고 부딪혀 닳은 양(%) — 닿은 자리 (몸 좌표 f 앞 · l 왼쪽 · u 위, 무게중심 기준 m)
  roll(amt, f, l, u) {
    if (this.dead || this.god || !(amt > 0)) return 0;
    amt /= this.tough;
    const L = Math.hypot(f, l) || 1, zone = zoneOf(f, l, f / L, l / L);
    this._wear(amt, zone);
    this.fx.push(['h', f, l, amt, zone]);
    if (amt >= DMG.dentMin) { if (u > 0.6) this._roofDent(f, l, amt); else this._dent(f, l, f / L, l / L, amt); }
    this._parts();
    return amt;
  }

  // v0.046 뒤집힌 채 지붕으로 떨어짐: 리어 윙·양쪽 거울이 떨어지고, 지붕 가운데가 찌그러지고, 앞유리에 금
  roof(rnd = Math.random) {
    if (this.dead || this.god) return;
    for (const n of ['wing', 'mirror_l', 'mirror_r']) { const id = PART[n]; if (this.parts[id] !== OFF) { this.parts[id] = OFF; this._ev(['p', id, OFF]); } }
    this._roofDent(-0.27 + (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5, 30);
    this._crack(rnd() < 0.5 ? FL : FR, 20, rnd);
    this.ver++;
  }

  // 지붕 찌그러짐: 지붕 높이에서 아래로 (몸 좌표 f 앞·l 왼쪽 → 차 모양 좌표 x = −l, z = −f, 지붕 위로 모아 둠)
  _roofDent(f, l, amt) {
    const cl = (v, a, b) => Math.max(a, Math.min(b, v));
    this._dentAt({ x: cl(-l, -0.5, 0.5), y: 1.17, z: cl(-f, -0.2, 0.75), r: 0.45 + 0.3 * Math.min(1, amt / 30), dx: 0, dy: -1, dz: 0, d: Math.min(DMG.dentMax, 0.02 * amt ** 0.65) });
  }

  // 벽에 대고 긁힘 (물리 스텝마다): v = 벽을 따라 미끄러지는 속도 (m/s)
  scrape(dt, v, lx, ly, nx, ny) {
    if (this.dead || this.god || v < DMG.scrapeMinV) return 0;
    const amt = (DMG.scrape * dt * (v / 27.8)) / this.tough;
    this._wear(amt, zoneOf(lx, ly, nx, ny));
    this._parts();
    return amt;
  }

  // 가드레일을 뚫고 맵 밖으로 떨어짐: 사방이 조금씩
  fall(rnd = Math.random) {
    if (this.dead || this.god) return 0;
    const amt = Math.min(DMG.fall, this.hp);
    this.hp -= amt;
    for (let z = 0; z < 8; z++) this.zone[z] += amt * 0.3;
    if (this.cracks.length < DMG.crackMax) this._crack(F, amt, rnd);
    this._parts();
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this._ev(['x']); this._blowOff(); }
    this.ver++;
    return amt;
  }

  // (v0.141 서바이벌 탈락) 남은 내구도·무적과 상관없이 그 자리에서 펑
  blast() { this.hp = 0; this.dead = true; this._ev(['x']); this._blowOff(); this.ver++; }

  _wear(amt, zone) {
    this.hp = Math.max(0, this.hp - amt);
    for (const h of HP_NOTES) if (this.hp < h && this.noteHp > h) { this.noteHp = h; if (this.notes && this.hp > 0) this.notes.push({ hp: h }); } // (v0.040)
    this.zone[zone] += amt;
    this.zone[(zone + 1) % 8] += amt * DMG.spread;
    this.zone[(zone + 7) % 8] += amt * DMG.spread;
    if (this.hp <= 0 && !this.dead) { this.dead = true; this._ev(['x']); this._blowOff(); }
    this.ver++;
  }

  // v0.049 완전히 부서짐 = 폭발 (사용자 결정 '리타이어하면 폭발·불길'): 보닛·트렁크·양쪽 문이 날아감 (온라인도 같은 소식으로)
  _blowOff() {
    if (this.simple) return;
    for (const n of ['hood', 'trunk', 'door_l', 'door_r']) {
      const r = RULES.find((x) => x.part === n);
      if (!r || this.parts[r.id] === OFF) continue;
      this.parts[r.id] = OFF; this._ev(['p', r.id, OFF]);
      for (const w of r.with) if (this.parts[w] !== OFF) { this.parts[w] = OFF; this._ev(['p', w, OFF]); }
    }
  }

  _level(r) { let s = 0; for (const [z, w] of r.z) s += this.zone[z] * w; return s; }

  // 손상이 쌓인 만큼 부품을 덜렁·떨어지게 (한 번 떨어진 건 그대로)
  _parts() {
    if (this.simple) return;
    for (const r of RULES) {
      const st = this.parts[r.id];
      if (st === OFF) continue;
      const lv = this._level(r);
      const want = lv >= r.off ? OFF : lv >= r.loose ? LOOSE : OK;
      if (want <= st) continue;
      this.parts[r.id] = want;
      this._ev(['p', r.id, want]);
      if (want === OFF) for (const w of r.with) if (this.parts[w] !== OFF) { this.parts[w] = OFF; this._ev(['p', w, OFF]); }
    }
  }

  _wheelOff(zone, lx, ly) {
    if (this.simple) return;
    const name = { [FL]: 'wheel_fl', [FR]: 'wheel_fr', [BL]: 'wheel_rl', [BR]: 'wheel_rr' }[zone]
      || (zone === F ? (ly > 0 ? 'wheel_fl' : 'wheel_fr') : zone === B ? (ly > 0 ? 'wheel_rl' : 'wheel_rr')
        : zone === SL ? (lx > 0 ? 'wheel_fl' : 'wheel_rl') : (lx > 0 ? 'wheel_fr' : 'wheel_rr'));
    const id = PART[name];
    if (this.parts[id] !== OFF) { this.parts[id] = OFF; this._ev(['p', id, OFF]); }
  }

  // 찌그러짐: 닿은 곳(차 모양 좌표)을 안쪽으로. 가까운 자리면 합쳐서 더 깊게
  _dent(lx, ly, nx, ny, amt) {
    this._dentAt({ x: -ly, y: DMG.dentY, z: -lx, r: 0.3 + 0.35 * Math.min(1, amt / 30), dx: ny, dy: -0.12, dz: nx, d: Math.min(DMG.dentMax, 0.016 * amt ** 0.65) });
  }

  _dentAt(nd) {
    if (this.simple) return;
    const l = Math.hypot(nd.dx, nd.dy, nd.dz) || 1;
    nd.dx /= l; nd.dy /= l; nd.dz /= l;
    let best = null, bd = Infinity;
    for (const d of this.dents) { const dd = Math.hypot(d.x - nd.x, d.y - nd.y, d.z - nd.z); if (dd < bd) { bd = dd; best = d; } }
    if (best && (bd < 0.6 * Math.max(best.r, nd.r) || this.dents.length >= DENT_N)) {
      const w = nd.d / (best.d + nd.d);
      best.x += (nd.x - best.x) * w; best.y += (nd.y - best.y) * w; best.z += (nd.z - best.z) * w;
      best.dx += (nd.dx - best.dx) * w; best.dy += (nd.dy - best.dy) * w; best.dz += (nd.dz - best.dz) * w;
      const k = Math.hypot(best.dx, best.dy, best.dz) || 1;
      best.dx /= k; best.dy /= k; best.dz /= k;
      best.r = Math.max(best.r, nd.r);
      best.d = Math.min(DMG.dentMax, Math.hypot(best.d, nd.d));
    } else this.dents.push(nd);
    this._ev(['D', ...this.dents.flatMap((d) => [d.x, d.y, d.z, d.r, d.dx, d.dy, d.dz, d.d].map(r3))]);
  }

  // 앞유리 금: 박은 쪽에 가깝게
  _crack(zone, amt, rnd) {
    if (this.simple || this.cracks.length >= DMG.crackMax) return;
    const side = zone === FL || zone === SL || zone === BL ? -1 : zone === FR || zone === SR || zone === BR ? 1 : rnd() < 0.5 ? -1 : 1;
    const x = side * (0.12 + rnd() * 0.28), z = -0.28 + rnd() * 0.3;
    this.cracks.push({ x, z, s: Math.min(0.34, 0.1 + 0.008 * amt), seed: rnd() });
    this._ev(['C', ...this.cracks.flatMap((c) => [c.x, c.z, c.s, c.seed].map(r3))]);
  }

  // R(복귀): 조금 수리 (t: 초). 고친 양(%)을 돌려줌. 0 = 고칠 것 없음·부서져 있음, 음수 = 아직 못 고침(남은 초)
  repair(t) {
    if (this.dead || this.hp >= 100) return 0;
    if (t - this.repairT < DMG.repairEvery) return -(DMG.repairEvery - (t - this.repairT));
    this.repairT = t;
    const lost = 100 - this.hp, add = Math.min(DMG.repair, lost), k = 1 - add / lost;
    this.hp += add;
    this.noteHp = Math.min(Infinity, ...HP_NOTES.filter((h) => h > this.hp)); // 고친 만큼 다시 알림
    for (let z = 0; z < 8; z++) this.zone[z] *= k;
    // 덜렁거리던 건 다시 고정 (떨어진 건 그대로), 찌그러짐은 그만큼 펴짐
    for (const r of RULES) if (this.parts[r.id] === LOOSE && this._level(r) < r.loose) { this.parts[r.id] = OK; this._ev(['p', r.id, OK]); }
    if (this.dents.length) {
      for (const d of this.dents) d.d *= k;
      this._ev(['D', ...this.dents.flatMap((d) => [d.x, d.y, d.z, d.r, d.dx, d.dy, d.dz, d.d].map(r3))]);
    }
    this.ver++;
    return add;
  }

  // 온라인: 남이 보낸 것을 그대로 (그 차는 그 기기가 계산)
  apply(e) {
    if (!Array.isArray(e)) return;
    if (e[0] === 'p') this.parts[e[1]] = e[2];
    else if (e[0] === 'D') { this.dents = []; for (let i = 1; i + 7 < e.length; i += 8) this.dents.push({ x: e[i], y: e[i + 1], z: e[i + 2], r: e[i + 3], dx: e[i + 4], dy: e[i + 5], dz: e[i + 6], d: e[i + 7] }); }
    else if (e[0] === 'C') { this.cracks = []; for (let i = 1; i + 3 < e.length; i += 4) this.cracks.push({ x: e[i], z: e[i + 1], s: e[i + 2], seed: e[i + 3] }); }
    else if (e[0] === 'x') { this.dead = true; this.hp = 0; }
    else if (e[0] === 'S') this.flatT = DMG.flat; // (v0.081 남의 차가 밟힘 — 그림만, 내구도는 setHp로)
    else if (e[0] === '0') { this.reset(); if (this.onEv) this.onEv(e); return; } // (v0.110 새 차로 다시 나옴 — reset이 그림 쪽에도 알림)
    else return;
    this.fx.push(e);
    this.ver++;
    if (this.onEv) this.onEv(e); // (온라인 남의 차도 리플레이에 적음)
  }
  setHp(h) { if (h !== this.hp && !this.dead) { this.hp = h; this.ver++; } }
}
const r3 = (v) => Math.round(v * 1000) / 1000;

// 불꽃 (물리가 넣고 그림이 꺼내 감): 게임 좌표 (x, y 바닥, z 높이), 튀는 속도, 세기 0~1, 누구 차
export const FX = { sparks: [], max: 96 };
// (v0.037 고침: 예전엔 맨 앞 car 칸 때문에 값이 한 칸씩 밀려 불꽃이 하나도 안 생겼음)
// sx, sy = 튀어 나가는 쪽 (게임 좌표 단위 벡터, 벽에서 멀어지는 쪽 등). 없으면 사방
export function spark(x, y, z, vx, vy, k, sx = 0, sy = 0, sz = 1) { // sz: 크기·수 배율 (RC카는 작게)
  if (FX.sparks.length < FX.max && Number.isFinite(x + y + z + vx + vy + k)) FX.sparks.push({ x, y, z, vx, vy, k, sx, sy, sz });
}
