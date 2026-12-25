// 탈것 고르기 화면 (v0.098 사용자 요청 "탈 것 선택창 … 육각형 표같은 거 오른쪽에 뜨고 왼쪽에 탈 것 외형 … UI 최대한 공들여서")
//   '시작'을 누를 때마다: 시작 → 탈것 고르기 → 맵 고르기 → 출발 (2인용은 1P 다음 2P). 흐름은 js/main.js, 3D는 js/pick/stage.js, 모양은 css/pick.css
import { VEHICLES } from '../vehicles.js';
import { PickStage } from './stage.js';
import { Hexagon, SkillCard, UltCard } from './hexagon.js';
import { ko } from '../ko.js';
import { asset } from '../assets.js';

export const IDS = Object.keys(VEHICLES);
const $ = (id) => document.getElementById(id);
const CALM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
// 육각형·받침대 불빛 색: 도색 색을 어두운 바탕에서 잘 보이게 밝힌 것
const HEX = { '#a8121c': '#f0303b', '#1f4fa6': '#4b8cff', '#f0b20c': '#ffc52b', '#ecebe6': '#f3f4f6', '#16171a': '#9aa1ad', '#0f5b3e': '#2bbf83' };
export const hexColor = (lv) => HEX[lv.base] || lv.base;
// 색 여섯 가지 (v0.103 사용자 요청, 순서 = scene.js LIVERIES). 게임 화면과 폰이 같이 씀
export const COLOR_NAME = [ko('빨강'), ko('파랑'), ko('노랑'), ko('하양'), ko('검정'), ko('초록')];

export class Picker {
  // o: { world, map, sfx, mix, rot() 페이지를 돌려 세운 각, liveries, onPick(kind), onPaint(색 번호), onNext(), onBack() }
  constructor(o) {
    Object.assign(this, o);
    this.on = false; this.kind = 'sport'; this.stage = null; this.paint = 0; this.el = $('pick'); this.showing = 0;
    this.hex = new Hexagon($('pkHex')); this.card = new SkillCard($('pkSkill'), false);
    $('pkCars').innerHTML = IDS.map((id) => `<button type="button" class="vc" role="radio" data-car="${id}"><img alt=""><b>${VEHICLES[id].name}</b><small>${VEHICLES[id].line}</small><em></em></button>`).join('');
    this.cards = [...$('pkCars').children];
    this.ucard = new UltCard($('pkUlt')); $('pkUlt').onclick = (e) => { if (this.slid) return; if (e.detail) this.cards.find((b) => b.classList.contains('on'))?.focus({ preventScroll: true }); this.ult(); }; this.cap = new UltCard($('pkCap')); // (v0.243 고른 탈것 바로 밑에 필살기 · 미리 보는 동안의 자막)
    $('pkCars').onclick = (e) => { const b = e.target.closest('[data-car]'); if (b && !this.slid) this.pick(b.dataset.car); };
    this._slide();
    $('pkCol').innerHTML = this.liveries.map((l, i) => `<button type="button" role="radio" data-c="${i}" aria-label="${COLOR_NAME[i]}" title="${COLOR_NAME[i]}" style="--c:${l.base}"><i></i><em></em></button>`).join('');
    this.cols = [...$('pkCol').children];
    $('pkCol').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) this.color(+b.dataset.c); };
    const off = (e) => { if (e.detail) { const c = this.cards.find((b) => b.classList.contains('on')); if (c) c.focus({ preventScroll: true }); } }; // (마우스·손으로 누른 뒤에는 초점을 목록으로: 이어서 Enter를 누르면 '다음'이 되게)
    $('pkSkill').onclick = (e) => { this.skill(); off(e); };
    $('pkNext').onclick = () => this.next();
    $('pkBack').onclick = () => this.back();
    this._drag();
    addEventListener('resize', () => { if (this.on) this._frame(); });
  }

  get live() { return !!(this.stage && this.stage.on); } // 3D 무대가 켜져 있나 (맵 고르기 판 뒤에서도)

  // who 1·2, kind 지금 탈것, paint 색 번호, taken 남이 먼저 고른 색 { 번호: '1P' }, tag '1P'·'2P'(2인용만), next 다음 단추 밑 작은 글, other 2인용에서 1P가 고른 것 { kind, lv }
  open({ who = 1, kind, paint = 0, taken = {}, tag = '', next = '', other = null }) {
    const lv = this.liveries[paint];
    const again = this.live; // (2인용: 1P → 2P는 화면을 그대로 두고 색·탈것만)
    if (!this.stage) this.stage = new PickStage(this.world, this.map, !!this.world.Q && (this.world.Q.base || this.world.Q.name) === 'low');
    this.on = true; this.who = who; this.taken = taken;
    this.el.hidden = false; this._paint(paint);
    $('pkTag').textContent = tag; this.el.classList.toggle('duo', !!tag);
    $('pkNext').textContent = next || ko('다음');
    this.cards.forEach((b) => { const o = other && other.kind === b.dataset.car; b.lastChild.textContent = o ? '1P' : ''; });
    this.hex.compare(other && other.kind, other && hexColor(other.lv));
    if (!again) { this.stage.open(kind, lv); this._anim('in'); } else if (kind === this.kind) this._anim('turn');
    this._show(kind, !again ? 0 : 1);
    this._frame(); // (v0.108 이름·소개가 들어간 뒤에 재야 맞음 — 예전엔 처음 열 때 글자 자리까지 빈자리로 봐서, 옆으로 긴 화면에선 탈것이 커져 이름을 덮음)
    if (again) this.stage.swap(kind, 1, lv);
    const c = this.cards.find((b) => b.dataset.car === kind); if (c) c.focus({ preventScroll: true });
  }
  hide() { this.on = false; this.el.hidden = true; this.el.classList.remove('in', 'turn', 'show', 'run'); this.showing = 0; } // 글자·표만 감춤 (맵 고르기 — 3D는 뒤에 그대로)
  close() {
    if (!this.live) return;
    this.hide(); this.stage.close(); this._hush(); this.sfx.update({ active: false });
  }
  _anim(c) { const l = this.el.classList; l.remove('in', 'turn'); void this.el.offsetWidth; l.add(c); }

  // 화면 글자·표를 이 탈것으로 (dir 0 = 처음)
  _show(kind, dir = 1) {
    this.kind = kind;
    this.hex.set(kind, !CALM.matches); this.card.set(kind); this.ucard.set(kind); this.cap.set(kind); { const c = this.cards.find((b) => b.dataset.car === kind); if (c.nextSibling !== $('pkUlt')) c.after($('pkUlt')); $('pkUlt').classList.remove('up'); void $('pkUlt').offsetWidth; $('pkUlt').classList.add('up'); }
    this.cards.forEach((b) => { const on = b.dataset.car === kind; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
    this._see(dir && !CALM.matches);
  }
  // 색 (v0.103): 남이 먼저 고른 색은 못 고름
  _paint(i) {
    this.paint = i; this.lv = this.liveries[i]; this.el.style.setProperty('--hc', hexColor(this.lv));
    for (const b of this.cards) b.firstChild.src = asset(`img/vehicles/s/${b.dataset.car}-${i}.webp`); // (v0.175 사용자 "전처럼 그림 안나와서 살짝 불편해") 목록 그림도 고른 색으로
    this.cols.forEach((b, k) => { const t = this.taken[k], on = k === i; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; b.disabled = t !== undefined && !on; b.lastChild.textContent = t !== undefined && !on ? t : ''; });
  }
  color(i, snd) {
    if (!this.on || this.showing || i === this.paint || !this.liveries[i] || this.taken[i] !== undefined) return;
    if (snd) this._click();
    this._paint(i); this.stage.paint(this.lv); this.onPaint(i);
  }
  colorStep(d, snd) { const n = this.liveries.length; for (let k = 1; k < n; k++) { const i = (this.paint + d * k + n * k) % n; if (this.taken[i] === undefined) { this.color(i, snd); return; } } }
  // 온라인: 고르는 동안 남이 색을 바꿈 (paint: 방장이 정한 내 색)
  setTaken(taken, paint) { if (!this.on) return; this.taken = taken; if (paint !== this.paint) { this._paint(paint); this.stage.paint(this.lv); } else this._paint(paint); }
  pick(kind, dir) {
    if (!this.on || !VEHICLES[kind] || kind === this.kind || this.showing) return;
    const a = IDS.indexOf(this.kind), b = IDS.indexOf(kind); dir = dir || Math.sign(b - a);
    this.want = 0; this._hush(); this._show(kind, dir); this.stage.swap(kind, dir);
    if (this.cards.includes(document.activeElement)) this.cards[b].focus({ preventScroll: true }); // (폰으로 골라도 흰 초점 테두리가 따라감)
    this.onPick(kind);
  }
  _click() { this.sfx.play('ui-click', this.mix.ui); } // (키보드·폰으로 누를 때 — 마우스·터치는 단추 소리가 저절로)
  step(d, snd) { if (snd) this._click(); const i = (IDS.indexOf(this.kind) + d + IDS.length) % IDS.length; this.pick(IDS[i], d); }
  skill(snd) { if (this.showing) { this._quit(); return; } if (snd) this._click(); if (!this.on) return; if (this._play()) return; this.want = !this.stage.demo && performance.now() + 1500; } // (v0.243 want: 탈것이 막 나타나는 중에 눌렀으면 다 나타난 뒤에)
  _play() { if (!this.stage.play()) return false; this.want = 0; this._hush(); if (this.onDemo) this.onDemo(); return true; }
  // (v0.243) 필살기 미리 보기: 지금 맵의 길에서 진짜로 한 번 씀 (js/main.js ushGo). 보여 주는 동안 아무 데나 누르면 그만
  ult(snd) { if (snd) this._click(); if (this.on && !this.showing && this.onUlt) this.onUlt(); }
  // n: 0 다시 고르기 · 1 어두워지는 중 · 2 보여 주는 중 · 3 끝나는 중
  show(n) { const l = this.el.classList; this.showing = n; l.toggle('show', n > 0); l.toggle('run', n === 2); $('pkCap').hidden = $('pkSkip').hidden = n === 0; }
  _quit() { if (this.showing === 2) this.onUltQuit(); }
  next() { if (this.showing) this._quit(); else if (this.on) this.onNext(); }
  back() { if (this.showing) this._quit(); else if (this.on) this.onBack(); }

  // 키보드: ↑ ↓ (W·S) 탈것 · ← → (A·D) 색 · 스페이스 능력 · Enter 다음 · Esc 뒤로 (v0.170 이름이 세로라 바꿈). 처리했으면 true
  key(e) {
    if (this.showing) { if (!e.repeat && !['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'].includes(e.code) && !/^F\d/.test(e.code)) this._quit(); return !/^F\d/.test(e.code); }
    const c = e.code, f = document.activeElement, btn = f && f.tagName === 'BUTTON' && this.el.contains(f) && !this.cards.includes(f);
    if (c === 'ArrowUp' || c === 'KeyW') this.step(-1, true);
    else if (c === 'ArrowDown' || c === 'KeyS') this.step(1, true);
    else if (c === 'ArrowLeft' || c === 'KeyA') this.colorStep(-1, true);
    else if (c === 'ArrowRight' || c === 'KeyD') this.colorStep(1, true);
    else if (e.repeat) return c === 'Space' || c === 'Enter';
    else if (c === 'Escape') this.back();
    else if (btn && (c === 'Space' || c === 'Enter')) return false; // (단추에 초점이 있으면 그 단추)
    else if (c === 'Space') this.skill(true);
    else if (c === 'KeyG') this.ult(true);
    else if (c === 'Enter' || c === 'NumpadEnter') { this._click(); this.next(); }
    else return false;
    return true;
  }

  // 탈것이 들어갈 빈자리 → 화면에 대한 비율 (페이지를 돌려 세워도 맞게 offset으로)
  _frame() {
    const v = $('pkView'), W = this.el.offsetWidth || 1, H = this.el.offsetHeight || 1;
    if (this.stage) this.stage.frame = { x: v.offsetLeft / W, y: v.offsetTop / H, w: v.offsetWidth / W, h: v.offsetHeight / H };
  }
  // 끌어서 돌리기: 단추가 아닌 곳 아무 데나
  // (v0.175 사용자 "좀 크게 해줘 드래그해서 위아래로 가능하게") 왼쪽 목록: 손가락은 브라우저 스크롤 그대로(css overflow), 마우스는 여기서 끌어 줌 (휠도 됨)
  _slide() {
    const L = $('pkCars'); let id = null, y = 0, top = 0;
    L.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.slid = false; if (e.pointerType !== 'mouse' || e.button) return; id = e.pointerId; y = e.clientY; top = L.scrollTop; });
    addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const d = e.clientY - y; if (Math.abs(d) > 5) this.slid = true; if (this.slid) L.scrollTop = top - d; });
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (e.pointerId === id) id = null; });
  }
  // 고른 줄이 다 보이게 (이름이 커지면서 자리가 바뀌니 한 박자 뒤에)
  _see(smooth) {
    const L = $('pkCars'), b = this.cards.find((c) => c.classList.contains('on')); clearTimeout(this._seeT); if (!b) return;
    const go = () => { const u = $('pkUlt'), t = b.offsetTop, h = (u.previousSibling === b && !u.hidden ? u.offsetTop + u.offsetHeight : t + b.offsetHeight) - t, m = L.clientHeight * 0.12, to = t - m < L.scrollTop || h + m * 1.5 > L.clientHeight ? t - Math.min(m, Math.max(0, L.clientHeight - h) * 0.4) : t + h + m > L.scrollTop + L.clientHeight ? t + h + m - L.clientHeight : null; // (v0.243 밑에 붙은 필살기까지 다 보이게)
      if (to !== null) L.scrollTo({ top: to, behavior: smooth ? 'smooth' : 'auto' }); };
    if (smooth) this._seeT = setTimeout(go, 210); else go();
  }
  _drag() {
    let id = null, x = 0, y = 0, t = 0;
    const el = this.el;
    el.addEventListener('pointerdown', (e) => {
      if (this.showing) { this._quit(); return; }
      if (id !== null || e.button > 0 || e.target.closest('button')) return;
      id = e.pointerId; x = e.clientX; y = e.clientY; t = e.timeStamp; this.stage.grab(); el.classList.add('drag');
      try { el.setPointerCapture(id); } catch (err) { /* */ }
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const a = (this.rot() * Math.PI) / 180, d = (e.clientX - x) * Math.cos(a) + (e.clientY - y) * Math.sin(a); // (페이지를 돌려 세웠을 때)
      this.stage.move(d / Math.max(300, el.offsetWidth), (e.timeStamp - t) / 1000); x = e.clientX; y = e.clientY; t = e.timeStamp;
    });
    const up = (e) => { if (e.pointerId !== id) return; id = null; el.classList.remove('drag'); this.stage.drop(); };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, up);
  }

  // 매 프레임: 무대를 움직이고 그릴 탈것 상태를 돌려줌
  tick(dt) {
    if (this.want && (!this.on || this.showing || performance.now() > this.want || this._play())) this.want = 0;
    const S = this.stage, v = S.tick(dt, CALM.matches), M = this.mix, w = S.wait && S.waitT > 0.5 ? ko('불러오는 중…') : ''; if (this._w !== w) $('pkView').textContent = this._w = w;
    if (S.appeared) { S.appeared = false; this.voice = S.kind === 'sled' ? this.sfx.play('bells-up', M.bellsUp) : S.kind === 'runner' ? this.sfx.play('jump-air', M.jumpAir * 0.7, 1.2) : S.kind === 'rc' ? this.sfx.play('rc-on', M.rcOn) : S.kind === 'bit' ? this.sfx.play('bit-on', M.bitOn) : S.kind === 'horse' ? this.sfx.play('horse-neigh', M.neigh * 0.6) : this.sfx.play('engine-start', M.start * 0.5, S.kind === 'classic' ? 0.84 : 1); } // 새 탈것의 첫 소리
    const G = { 'bells-up': M.bellsUp, /* (v0.192 썰매 능력 보기에서 떠오를 때 소리) */ 'boost-start': M.boost, transform: M.transform, 'horse-snort': M.snort, 'horse-step': M.hoof, 'horse-step-b': M.hoof, 'horse-step-soft': M.hoof, 'robot-step': M.step * 0.8, 'exhaust-pop': M.pop, 'rc-zap': M.zap, 'jump-air': M.jumpAir, 'part-light': M.part, stomp: M.stomp || 0.5, ...M.bitFx };
    for (const e of [...S.sounds.splice(0), ...this.world.wreck.sounds.splice(0)]) if (G[e.k]) this.sfx.play(e.k, G[e.k] * e.gain, e.rate);
    const run = !S.demo ? null : S.demo.k === 'sport' || S.demo.k === 'bike' ? v : S.demo.drv ? S.pv : null; // (v0.161 drv: 마라토너가 뺏은 차를 모는 동안)
    this.sfx.update(run ? { active: true, rpm: run.rpm * (S.kind === 'bike' ? 1.35 : 1), redline: 8200, throttle: run.inGas, kmh: 0, slip: S.shake * 0.5, scrape: 0, offroad: 0, startT: 99, engineOff: false, boost: run.boost || !!run.whl, horse: false } : { active: false });
    this.card.gauge(S.gauge, !!S.demo);
    this.el.classList.toggle('demo', !!S.demo);
    return v;
  }
  _hush() { if (this.voice) { this.voice.stop(); this.voice = null; } }
}
