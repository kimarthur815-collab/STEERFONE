// 효과음 듣기 (v0.088 사용자 요청 "다 하자 일단 5부터" — 5번: v0.086 새 효과음 16개를 직접 들어 보고 크기·다시 만들 소리 알려 주기)
// 게임과 같은 코드(js/audio.js)·같은 크기(MIX)로, 게임이 부르는 그대로(js/main.js·js/env/wreck.js) 틂.
// 줄을 밀면 그 MIX 값을 바꿔서 틂 (게임에는 안 남음) → '바꾼 것'을 복사해 채팅에 붙여 넣으면 게임에 넣음
import { sfx, MIX } from './audio.js';

const $ = (id) => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const later = (s, f) => setTimeout(f, s * 1000);
const BG = { music: false, engine: false, boostT: 0 };
const KMH = 140; // '엔진 같이'일 때 달리는 빠르기

// [묶음 이름] 또는 { key: MIX 이름, name, btns: [[버튼 글, 틀기], …] }
const ROWS = [
  ['달릴 때'],
  { key: 'boost', name: '부스트 켤 때 (쉬익)', btns: [['▶', () => sfx.play('boost-start', MIX.boost, rnd(0.95, 1.05))]] },
  { key: 'boostLoop', name: '부스트 쓰는 동안 (터보 · 2.5초)', btns: [['▶', () => { BG.boostT = 2.5; }]] },
  { key: 'pop', name: '배기 펑', btns: [['▶', () => sfx.play('exhaust-pop', MIX.pop * (0.45 + 0.55 * 0.6), rnd(0.85, 1.15))]] },
  { key: 'jumpAir', name: '점프 뛸 때 (바람)', btns: [['▶', () => sfx.play('jump-air', MIX.jumpAir, 0.8)]] },
  { key: 'jumpLand', name: '점프 착지', btns: [['▶', () => sfx.play('jump-land', MIX.jumpLand, rnd(0.95, 1.05))]] },
  { key: 'splash', name: '물보라 (바다에 시속 60km)', btns: [['▶', () => sfx.play('splash', MIX.splash * Math.min(1.2, 0.5 + 16.7 / 30), rnd(0.9, 1.05))]] },
  { key: 'boostFull', name: '게이지 가득 (v0.093 · 임시 소리)', btns: [['▶ 부스트', () => sfx.play('boost-full', MIX.boostFull, 1)], ['▶ 변신', () => sfx.play('boost-full', MIX.boostFull, 0.86)]] },
  ['클래식 · 사고'],
  { key: 'transform', name: '변신', btns: [['▶ 로봇으로', () => sfx.play('transform', MIX.transform, 1)], ['▶ 차로', () => sfx.play('transform', MIX.transform, 1.12)]] },
  { key: 'step', name: '로봇 발소리 (3초 달리기)', btns: [['▶', () => { for (let i = 0; i < 6; i++) later(i * 0.55, () => sfx.play('robot-step', MIX.step, rnd(0.9, 1.05))); }]] },
  { key: 'stomp', name: '밟기 (쿵 + 우지끈)', btns: [['▶', () => { sfx.play('stomp', MIX.stomp, rnd(0.92, 1.04)); sfx.play('glass-break', MIX.glass * 0.45, rnd(0.85, 0.95)); }]] },
  { key: 'boom', name: '폭발 (완전히 부서짐)', btns: [['▶', () => sfx.play('explosion', MIX.boom, rnd(0.92, 1.04))]] },
  ['연출'],
  { key: 'firework', name: '폭죽 (결승선 첫 차 · 3발)', btns: [['▶', () => { for (let i = 0; i < 3; i++) later(i * rnd(0.18, 0.44), () => sfx.play('firework', MIX.firework * rnd(0.75, 1.15), rnd(0.88, 1.13), rnd(-0.6, 0.6))); }]] },
  { key: 'tick', name: '점수 올라가는 째깍 (3초 뒤 멈춤 쾅)', btns: [['▶', () => {
    for (let t = 0; t < 3; t += 0.075) later(t, () => sfx.play('score-tick', MIX.tick, 0.9 + Math.min(0.5, t * 0.25)));
    later(3, () => sfx.play('score-hit', MIX.scoreHit * 0.7, rnd(0.95, 1.05)));
  }]] },
  { key: 'scoreHit', name: '점수 멈출 때 쾅', btns: [['▶ 항목', () => sfx.play('score-hit', MIX.scoreHit * 0.7, rnd(0.95, 1.05))], ['▶ 마지막 큰 항목', () => sfx.play('score-hit', MIX.scoreHit, rnd(0.95, 1.05))]] },
  { key: 'win', name: '우승 발표', btns: [['▶', () => sfx.play('score-win', MIX.win)]] },
  { key: 'rate', name: '드리프트 평가', btns: [['GOOD', () => sfx.play('drift-rate', MIX.rate * 0.85, 0.94)], ['GREAT', () => sfx.play('drift-rate', MIX.rate, 1.06)], ['PERFECT', () => sfx.play('drift-rate', MIX.rate * 1.15, 1.18)]] },
  { key: 'slowmo', name: '슬로모션 (웅)', btns: [['▶', () => sfx.play('slowmo', MIX.slowmo)]] },
  ['비교: 원래 있던 소리 (크기 그대로)'],
  { name: '벽에 쾅 · 유리 깨짐 · 완주 · 출발', btns: [['쾅', () => sfx.play('crash', MIX.wall, rnd(0.95, 1.1))], ['유리', () => sfx.play('glass-break', MIX.glass)], ['완주', () => sfx.play('finish', MIX.finish)], ['출발', () => sfx.play('start-go', MIX.go)]] },
];
const USED = ['boost-start', 'boost-loop', 'exhaust-pop', 'jump-air', 'jump-land', 'splash', 'transform', 'robot-step', 'stomp', 'explosion', 'firework',
  'score-tick', 'score-hit', 'score-win', 'drift-rate', 'slowmo', 'boost-full', 'glass-break', 'crash', 'finish', 'start-go', 'engine-loop', 'wind-loop'];

const BASE = {}, VOL = {}, REDO = new Set(), playBtns = [];
for (const r of ROWS) {
  if (Array.isArray(r)) { const h = document.createElement('h2'); h.textContent = r[0]; $('rows').appendChild(h); continue; }
  const card = document.createElement('div'); card.className = 'card';
  const name = document.createElement('div'); name.className = 'name'; name.textContent = r.name; card.appendChild(name);
  const row = document.createElement('div'); row.className = 'row'; card.appendChild(row);
  for (const [label, fn] of r.btns) {
    const b = document.createElement('button'); b.textContent = label; b.disabled = true; b.onclick = fn; row.appendChild(b); playBtns.push(b);
  }
  if (r.key) {
    BASE[r.key] = MIX[r.key]; VOL[r.key] = 100;
    const s = document.createElement('input'); s.type = 'range'; s.min = 0; s.max = 200; s.step = 5; s.value = 100; s.setAttribute('aria-label', r.name + ' 크기');
    const pct = document.createElement('span'); pct.className = 'pct'; pct.textContent = '100%';
    const redo = document.createElement('button'); redo.className = 'redo'; redo.textContent = '다시';
    s.oninput = () => { VOL[r.key] = +s.value; MIX[r.key] = BASE[r.key] * s.value / 100; pct.textContent = s.value + '%'; pct.classList.toggle('chg', +s.value !== 100); write(); };
    redo.onclick = () => { if (REDO.has(r.key)) REDO.delete(r.key); else REDO.add(r.key); redo.classList.toggle('on', REDO.has(r.key)); write(); };
    r.reset = () => { s.value = 100; s.oninput(); REDO.delete(r.key); redo.classList.remove('on'); };
    row.append(s, pct, redo);
  }
  $('rows').appendChild(card);
}
const nameOf = (k) => ROWS.find((r) => r.key === k).name.replace(/ \(.*\)$/, '');
function write() {
  const vol = Object.keys(VOL).filter((k) => VOL[k] !== 100).map((k) => `${nameOf(k)} ${VOL[k]}%`);
  const redo = [...REDO].map(nameOf);
  $('out').value = [vol.length ? '크기: ' + vol.join(', ') : '', redo.length ? '다시 만들기: ' + redo.join(', ') : ''].filter(Boolean).join('\n');
  $('copied').textContent = '';
}
$('copy').onclick = () => {
  const t = $('out').value || '바꾼 것 없음';
  const ok = () => { $('copied').textContent = '복사했어요'; };
  if (navigator.clipboard) navigator.clipboard.writeText(t).then(ok, () => { $('out').select(); document.execCommand('copy'); ok(); });
  else { $('out').select(); document.execCommand('copy'); ok(); }
};
$('reset').onclick = () => { for (const r of ROWS) if (r.reset) r.reset(); write(); };

// 소리 켜기: 브라우저는 한 번 눌러야 소리를 냄 → 파일을 다 불러오면 버튼을 켬
const bgm = new Audio('../audio/sunstruck-drive.mp3');
bgm.loop = true; bgm.volume = 0.5; // 게임과 같은 크기 (js/main.js)
$('unlock').onclick = () => {
  sfx.unlock();
  $('unlock').disabled = true;
  const wait = () => {
    const n = USED.filter((f) => sfx.buf[f]).length;
    $('state').textContent = n < USED.length ? `불러오는 중 ${n}/${USED.length}` : '';
    if (n < USED.length) { setTimeout(wait, 150); return; }
    $('unlock').textContent = '소리 켜짐'; $('music').disabled = $('engine').disabled = false;
    for (const b of playBtns) b.disabled = false;
  };
  wait();
};
$('music').onclick = () => { BG.music = !BG.music; $('music').classList.toggle('on', BG.music); if (BG.music) bgm.play().catch(() => {}); else bgm.pause(); };
$('engine').onclick = () => { BG.engine = !BG.engine; $('engine').classList.toggle('on', BG.engine); if (!BG.engine) sfx.update({ active: false }); };
document.addEventListener('visibilitychange', () => { sfx.visible(document.visibilityState === 'visible'); if (document.visibilityState !== 'visible') bgm.pause(); else if (BG.music) bgm.play().catch(() => {}); });

// 매 화면: 엔진·바람·부스트 반복 소리 (게임 sfx.update와 같게)
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  BG.boostT = Math.max(0, BG.boostT - dt);
  if (sfx.ctx && sfx.voices[0]) {
    if (BG.engine) sfx.update({ active: true, rpm: 5200, redline: 7500, throttle: 0.85, kmh: KMH, slip: 0, scrape: 0, offroad: 0, startT: 10, engineOff: false, boost: BG.boostT > 0 });
    else sfx._set('boost-loop', BG.boostT > 0 ? MIX.boostLoop : 0, 0.92 + 0.16 * KMH / 250, BG.boostT > 0 ? 0.05 : 0.1);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
