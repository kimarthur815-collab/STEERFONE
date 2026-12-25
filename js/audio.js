// 효과음 (v0.030): 사용자가 보내 준 소리를 다듬어(audio/sfx, 다듬는 법은 README) Web Audio로 틂
// 반복 소리(엔진·타이어·바람)는 앞뒤로 0.25초씩 이어 붙여 둔 파일 → 그 사이(LOOP)만 돌림 (mp3 앞 지연이 있어도 이음매 없음)
// 브라우저는 사용자가 한 번 누르거나 키를 쳐야 소리를 낼 수 있음 → unlock()을 그때 부름
import { asset, BASE, again } from './assets.js';
const FILES = ['engine-start', 'engine-loop', 'tire-loop', 'wind-loop', 'scrape-loop', 'offroad-loop', 'crash', 'start-beep', 'start-go', 'finish', 'pass-by', 'shift', 'ui-click',
  'part-metal', 'part-light', 'glass-break', 'glass-crack', 'engine-die', 'handbrake',
  // (v0.086 사용자 요청 "일레븐 랩스 커넥터 한걸로 부족한 오디오들 좀 만들어줘" — tools/audio-eleven.py)
  'boost-start', 'boost-loop', 'exhaust-pop', 'jump-air', 'jump-land', 'splash', 'transform', 'robot-step', 'stomp', 'explosion', 'firework',
  'score-tick', 'score-hit', 'score-win', 'drift-rate', 'slowmo', 'boost-full',
  'horse-step', 'horse-step-b', 'horse-step-soft', 'horse-neigh', 'horse-snort', 'horse-fall', 'rc-loop', 'rc-zap', 'rc-on', 'bells-loop', 'bells-up', 'snow-poof',
  'bit-loop', 'bit-on', 'bit-shift', 'bit-hit', 'bit-back', 'bit-drop', 'bit-glitch', 'bit-boom', 'bit-build', 'bit-cont',
  'arm-fire', 'arm-grab', 'arm-loop', 'arm-back', // (v0.245 클래식 '로봇 팔' — tools/audio-arm.py)
  'coin', 'pad-go', 'stage']; // (네모 세상 — tools/audio-block.py) // (v0.163 8비트 — tools/audio-bit.py) // (v0.131 RC카 — tools/audio-rc.py) · (v0.095 말 — 일레븐랩스)
const ULT_FILES = ['ult-full', 'fire-on', 'fire-loop', 'throw-grab', 'throw-swing', 'throw-land', 'herd-loop', 'ice-on', 'ice-loop', 'eject-rev', 'eject-go', 'eject-boom', 'eject-land', 'c4-stick', 'c4-beep', 'rush-on', 'rush-go', 'rush-loop', 'rush-off', 'rush-step', 'raid-up', 'raid-shot', 'raid-lock', 'raid-mis', 'raid-boom', 'raid-down', 'raid-loop', 'volt-charge', 'volt-go', 'volt-loop', 'volt-zap', 'volt-pop', 'morph-on']; // (필살기 — tools/audio-ult.py. sfx.ult가 켜져 있을 때만 받음)
const PAD = 0.25;
const LOOP = { 'engine-loop': 8.0, 'tire-loop': 0.5, 'wind-loop': 1.9, 'scrape-loop': 1.2, 'offroad-loop': 1.6, 'boost-loop': 2.0, 'rc-loop': 1.0, 'bells-loop': 1.6, 'bit-loop': 1.0, 'fire-loop': 2.0, 'herd-loop': 2.2, 'ice-loop': 2.4, 'rush-loop': 2.4, 'raid-loop': 2.4, 'volt-loop': 2.4, 'arm-loop': 1.2 }; // 반복 몸통 길이 (초)
export const PASS_PEAK = 1.15; // 지나가는 소리가 가장 클 때 (초, 파일 처음부터)

// 섞는 크기 (임시값 — 들어 보고 바꿀 것)
export const MIX = {
  master: 0.9,
  engine: { idle: 0.22, full: 0.62, rate0: 5200, rateMin: 0.5, rateMax: 1.5, lpIdle: 1400, lpFull: 9000 }, // 재생 속도 = 회전수 / rate0
  start: 0.75, // 시동 부릉
  tire: 0.5, wind: 0.42, crash: 0.9, beep: 0.6, go: 0.7, finish: 0.65, lap: 0.4, pass: 0.65,
  // v0.031: 벽·가드레일은 받은 충돌 소리로, 긁힘·길 밖·변속·버튼은 직접 만든 소리 (tools/audio-synth.py)
  wall: 0.8, railBreak: 1.0, scrape: 0.45, offroad: 0.5, shift: 0.45, ui: 0.35,
  // v0.038 사용자 요청 "소리 너가 잘 좀 해서 넣어보고" (tools/audio-synth2.py): 부품 떨어짐(무거운·가벼운), 유리 깨짐·금, 엔진 꺼짐
  // 들리는 크기 = 값 ÷ (1 + (거리/hear)²), 80m 밖은 안 들림
  part: 0.85, glass: 0.8, crack: 0.6, die: 0.9, hear: 12,
  hb: 0.6, // v0.039 사이드브레이크 당기는 소리 (드르륵 철컥)
  // v0.086 일레븐랩스 소리: 부스트 켤 때·도는 동안, 배기 펑, 점프 바람·착지, 물보라, 변신, 로봇 발소리, 밟기, 폭발, 폭죽, 점수(틱·쾅·우승), 드리프트 평가, 슬로모션
  boost: 0.55, boostLoop: 0.32, pop: 0.55, jumpAir: 0.6, jumpLand: 0.85, splash: 0.75, transform: 0.8, step: 0.75, stomp: 1.0, boom: 1.0,
  firework: 0.5, tick: 0.22, scoreHit: 0.45, win: 0.6, rate: 0.45, slowmo: 0.55,
  hoof: 0.5, neigh: 0.6, snort: 0.5, fall: 0.9, // v0.095 말발굽·울음·콧김·쓰러짐
  rcLoop: [0.1, 0.3], zap: 0.7, rcOn: 0.5, // v0.131 RC카 모터 [가만히, 꽉] · 전파 · 켜는 소리
  poof: 0.8, // v0.143 눈사람 펑
  coin: 0.34, padGo: 0.6, stage: 0.5, // 네모 세상: 동전 · 부스트 발판 · 스테이지 문 (물건이 흩어지는 소리는 8비트의 bit-hit)
  bitLoop: [0.07, 0.2], bitOn: 0.45, bitCont: 0.6, bitFx: { 'bit-shift': 0.3, 'bit-hit': 0.7, 'bit-back': 0.5, 'bit-drop': 0.4, 'bit-glitch': 0.55, 'bit-boom': 0.8, 'bit-build': 0.6 }, // v0.163 8비트 엔진 [가만히, 꽉] · 켜는 소리 · 컨티뉴 · 이펙트
  bells: 0.34, bellsUp: 0.6, // v0.142 썰매 방울 (tools/audio-sled.py)
  ultFull: 0.6, fireOn: 0.85, fire: 0.5, thGrab: 0.95, thSwing: 0.8, thLand: 1.0, herd: 0.95, iceOn: 1.0, ice: 0.42, ejRev: 0.62, ejGo: 0.95, ejBoom: 1.15, ejLand: 0.8, c4Stick: 0.95, c4Beep: 0.5, ruOn: 0.85, ruGo: 0.85, rush: 0.8, ruOff: 0.8, ruStep: 0.75, rdUp: 0.8, rdShot: 0.34, rdLock: 0.4, rdMis: 0.6, rdBoom: 0.95, rdDown: 0.8, raid: 0.5, voCharge: 0.85, voGo: 1.0, voZap: 0.85, voPop: 0.85, volt: 0.55, // 필살기: 게이지가 다 참 · 불이 확 붙음 · 타는 소리 · 로봇이 움켜쥠 · 넘김 · 던져진 차가 떨어짐 · 말 떼 땅울림 · 땅이 얼어붙음 · 얼음 위 찬 바람
  armFire: 0.75, armGrab: 0.9, armBack: 0.55, arm: 0.34, moOn: 0.95, // v0.245 클래식 '로봇 팔' 쏨 · 움켜쥠 · 돌아옴 · 줄 감는 모터 · 필살기 '변신'
  boostFull: 0.5, // v0.093 부스트·변신 게이지가 가득 찬 순간
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 화면이 보이고 있나
export const pageShown = () => document.visibilityState === 'visible';

class Sfx {
  constructor() {
    this.ctx = null;
    this.buf = {};
    this.loops = {};
    this.on = true; this.ult = false;
    this.voices = []; // (v0.042 한 화면 2인용) 반복 소리 묶음: 0 = 1P, 1 = 2P (각자 왼쪽·오른쪽 귀)
  }

  // 소리 판 만들고 파일 받아 풀어 둠 (누르기 전에 불러도 됨 — 그땐 잠든 채로 준비만)
  prepare() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.out = this.ctx.createGain();
    this.out.gain.value = MIX.master;
    this.out.connect(this.ctx.destination); this.dry = this.ctx.createGain(); this.dry.gain.value = MIX.master; this.dry.connect(this.ctx.destination); // (dry: 세상 소리가 먹먹해져도 또렷한 소리 — 필살기 '잔상')
    const ready = (f) => { if (LOOP[f]) for (const v of this._allVoices()) this._startLoop(f, v); };
    for (const f of this.ult ? [...FILES, ...ULT_FILES] : FILES) { // (v0.088 파일 주소는 이 파일 기준 — preview/sfx.html에서도)
      again(() => fetch(asset(`${BASE}audio/sfx/${f}.mp3`)).then((r) => r.arrayBuffer())).then((a) => new Promise((ok, no) => this.ctx.decodeAudioData(a, ok, no)))
        .then((b) => { this.buf[f] = b; ready(f); })
        .catch(() => { /* 못 불러오면 그 소리만 빠짐 */ });
    }
  }
  // (필살기 '잔상') 느려진 세상: 세상 소리를 먹먹하게. k 0 그대로 ~ 1 가장 먹먹 (처음 쓸 때만 거르개를 끼움)
  muffle(k) {
    if (!this.ctx || (!(k > 0.001) && !this.lp)) return; const c = this.ctx;
    if (!this.lp) { const f = (this.lp = c.createBiquadFilter()); f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.value = 20000; this.lg = c.createGain(); this.out.disconnect(); this.out.connect(f); f.connect(this.lg); this.lg.connect(c.destination); }
    if (Math.abs((this._mf ?? -1) - k) < 0.004) return; this._mf = k; this.lp.frequency.setTargetAtTime(20000 * Math.pow(0.034, k), c.currentTime, 0.05); this.lg.gain.setTargetAtTime(1 - 0.25 * k, c.currentTime, 0.05);
  }
  // 누를 때마다: 자고 있으면 깨움
  unlock() {
    this.prepare();
    if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed' && pageShown()) this.ctx.resume().catch(() => {});
  }

  // 화면을 내리면 소리 판을 재움
  visible(v) {
    if (!this.ctx) return;
    if (v) this.ctx.resume().catch(() => {}); else this.ctx.suspend().catch(() => {});
  }

  // 반복 소리 묶음 (사람마다): 0번은 처음부터, 1번(2P)은 2인용을 처음 켤 때
  _voice(i) {
    if (!this.ctx) return null;
    if (!this.voices[i]) {
      const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      const v = { loops: i === 0 ? this.loops : {}, pan, engineLp: null, _thr: 0 };
      if (pan) { pan.pan.value = 0; pan.connect(this.out); }
      this.voices[i] = v;
      for (const f of Object.keys(LOOP)) if (this.buf[f]) this._startLoop(f, v);
    }
    return this.voices[i];
  }
  _allVoices() { this._voice(0); return this.voices; }
  // 2인용: 1P 소리는 왼쪽, 2P 소리는 오른쪽 (끄면 가운데, 2P는 조용히)
  setSplit(on) {
    if (!this.ctx) return;
    const a = this._voice(0), b = on ? this._voice(1) : this.voices[1];
    if (a.pan) a.pan.pan.value = on ? -0.55 : 0;
    if (b && b.pan) b.pan.pan.value = 0.55;
    if (b && !on) for (const f of Object.keys(b.loops)) this._set(f, 0, 0, 0.1, b);
  }

  // 반복 소리: 늘 돌리고 크기로 켜고 끔 (엔진은 낮은 쪽 통과 필터로 가속 뗐을 때 먹먹하게)
  _startLoop(f, v = this._voice(0)) {
    if (!v || v.loops[f]) return;
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain();
    src.buffer = this.buf[f];
    src.loop = true;
    src.loopStart = PAD;
    src.loopEnd = PAD + LOOP[f];
    g.gain.value = 0;
    let tail = g;
    if (f === 'engine-loop') {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = MIX.engine.lpIdle;
      src.connect(lp); lp.connect(g);
      v.engineLp = lp;
    } else src.connect(g);
    tail.connect(f === 'rush-loop' ? this.dry : v.pan || this.out);
    src.start(0, PAD + Math.random() * LOOP[f] * 0.9);
    v.loops[f] = { src, g };
  }

  _set(f, gain, rate, k = 0.06, v = this.voices[0]) {
    const L = v && v.loops[f];
    if (!L) return;
    const t = this.ctx.currentTime;
    L.g.gain.setTargetAtTime(gain, t, k);
    if (rate) L.src.playbackRate.setTargetAtTime(rate, t, k);
  }

  // 한 번 트는 소리. pan −1(왼쪽) ~ 1(오른쪽). 돌려준 것의 stop()으로 도중에 줄여 끌 수 있음 (v0.098)
  play(f, gain = 1, rate = 1, pan = 0, dry = false) {
    if (!Number.isFinite(gain) || !Number.isFinite(rate)) { this.bad = f; return null; } // (잘못된 숫자 하나 때문에 그 장의 나머지가 멈추지 않게 — v0.235)
    if (!this.ctx || !this.buf[f] || !this.on || this.ctx.state !== 'running') return null;
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain();
    src.buffer = this.buf[f];
    src.playbackRate.value = rate;
    g.gain.value = gain;
    src.connect(g);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); p.connect(dry ? this.dry : this.out); } else g.connect(dry ? this.dry : this.out);
    src.start();
    return { stop: () => { g.gain.setTargetAtTime(0, c.currentTime, 0.05); src.stop(c.currentTime + 0.3); } };
  }

  // 매 프레임: 내 차 상태로 반복 소리 맞춤. s = { active, rpm, redline, throttle, kmh, slip·scrape·offroad(0~1), startT(시동 뒤 초) }
  // vi: 소리 묶음 (0 = 1P, 1 = 2P)
  update(s, vi = 0) {
    if (!this.ctx || !this.loops) return;
    const V = this._voice(vi);
    if (!V) return;
    const E = MIX.engine, set = (f, g, r, k) => this._set(f, g, r, k, V);
    if (!s.active || !this.on) {
      for (const f of Object.keys(V.loops)) set(f, 0, 0, 0.1);
      return;
    }
    // 엔진: 시동 소리가 잦아들 때쯤(1초 뒤부터 1.5초에 걸쳐) 이어받음
    const fadeIn = clamp((s.startT - 1.0) / 1.5, 0, 1);
    const thr = V._thr = (V._thr ?? 0) + (s.throttle - (V._thr ?? 0)) * 0.15;
    const r = clamp(s.rpm / s.redline, 0, 1.05);
    // (v0.034 부서짐: 엔진이 꺼지면 엔진 소리만 0.5초에 걸쳐 끔 — 소리 자체는 그대로)
    // (v0.038: 꺼질 때 소리도 같이 낮아지며 사라짐 — 꺼지는 소리 engine-die와 같이)
    set('engine-loop', s.engineOff || s.horse || s.rc || s.bit ? 0 : (E.idle + (E.full - E.idle) * (0.55 * thr + 0.45 * r)) * fadeIn, s.engineOff ? 0.32 : clamp(s.rpm / E.rate0, E.rateMin, E.rateMax), s.engineOff ? 0.45 : 0.04);
    { const on = s.rc && !s.engineOff, u = clamp(s.kmh / 255, 0, 1.1); set('rc-loop', on && (s.kmh > 1 || thr > 0.05) ? (MIX.rcLoop[0] + (MIX.rcLoop[1] - MIX.rcLoop[0]) * (0.6 * thr + 0.4 * u)) : 0, (0.45 + 1.5 * Math.sqrt(u) + 0.12 * thr) * (s.rc === 2 ? 0.5 : 1), 0.06); } // (v0.131) 전기 모터: 빠르기만큼 높아짐
    { const on = s.bit && !s.engineOff, B = MIX.bitLoop; set('bit-loop', on ? (B[0] + (B[1] - B[0]) * (0.6 * thr + 0.4 * r)) * Math.min(1, s.startT * 2) : 0, 0.5 + Math.round(clamp(r, 0, 1) * 22) / 22 * 1.5, 0.02); } // (v0.163 8비트 엔진: 음이 계단처럼 올라감)
    { const on = s.sled && !s.engineOff && s.kmh > 3, u = clamp(s.kmh / 200, 0, 1.2); set('bells-loop', on ? MIX.bells * (0.35 + 0.65 * u) * (s.sled === 2 ? 1.3 : 1) : 0, 0.72 + 0.42 * u, 0.12); }
    if (V.engineLp) V.engineLp.frequency.setTargetAtTime(E.lpIdle + (E.lpFull - E.lpIdle) * clamp(0.6 * thr + 0.5 * r, 0, 1), this.ctx.currentTime, 0.05);
    // 타이어: 미끄러지는 만큼
    set('tire-loop', s.horse ? 0 : MIX.tire * clamp(s.slip, 0, 1), 0.92 + 0.16 * clamp(s.slip, 0, 1), 0.05);
    // 바람: 빠를수록 크고 높게
    const v = clamp(s.kmh / 250, 0, 1.2);
    set('wind-loop', MIX.wind * Math.pow(v, 1.6), 0.8 + 0.45 * v, 0.2);
    // 벽에 붙어 긁힘 (빠를수록 높게), 길 밖 덜컹 (빠를수록 크고 빠르게)
    set('scrape-loop', s.horse ? 0 : MIX.scrape * clamp(s.scrape || 0, 0, 1), 0.85 + 0.3 * clamp(s.kmh / 200, 0, 1), 0.03);
    set('offroad-loop', s.horse ? 0 : MIX.offroad * clamp(s.offroad || 0, 0, 1), 0.7 + 0.6 * clamp(s.kmh / 150, 0, 1), 0.08);
    // (v0.086) 부스트 동안 터보: 켜면 0.15초에 걸쳐, 끄면 0.3초에 걸쳐 (빠를수록 조금 높게)
    set('boost-loop', s.boost && !s.horse ? MIX.boostLoop : 0, 0.92 + 0.16 * clamp(s.kmh / 250, 0, 1), s.boost ? 0.05 : 0.1);
    set('fire-loop', MIX.fire * clamp(s.fire || 0, 0, 1), 0.95 + 0.12 * clamp(s.kmh / 250, 0, 1), s.fire ? 0.06 : 0.25); // (필살기 '불길'·불에 타는 중: 가까운 불)
    set('herd-loop', MIX.herd * clamp(s.herd || 0, 0, 1), 1, s.herd ? 0.1 : 0.35); // (필살기 '말 떼': 가까운 말들의 발굽)
    set('ice-loop', MIX.ice * clamp(s.ice || 0, 0, 1), 0.96 + 0.1 * clamp(s.kmh / 250, 0, 1), s.ice ? 0.15 : 0.6); // (필살기 '빙판': 찬 바람과 잔금)
    set('raid-loop', MIX.raid * clamp(s.raid || 0, 0, 1), 0.9 + 0.25 * clamp((s.kmh || 0) / 260, 0, 1), s.raid ? 0.15 : 0.25); // (필살기 '슈팅 모드': 전투기 엔진)
    set('volt-loop', MIX.volt * clamp(s.volt || 0, 0, 1), 0.72 + 0.42 * clamp((s.kmh || 0) / 400, 0, 1), s.volt ? 0.06 : 0.12); // (필살기 '배터리 과충전': 한계를 넘어 도는 모터와 전기)
    set('arm-loop', MIX.arm * clamp(s.arm || 0, 0, 1), 0.8 + 0.5 * clamp((s.kmh || 0) / 280, 0, 1), s.arm ? 0.04 : 0.06); // (v0.245 '로봇 팔': 쇠줄을 감는 모터)
    set('rush-loop', MIX.rush * clamp(s.rush || 0, 0, 1), 1, s.rush ? 0.12 : 0.25); // (필살기 '잔상': 심장 소리와 낮은 떨림)
  }
}

export const sfx = new Sfx();
