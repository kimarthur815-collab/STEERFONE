// 필살기 게이지 (사용자 "약간 게이지 중앙 밑에 뜨는 거 어때 오버워치처럼 원으로"): 화면 아래 가운데 동그라미
//   차는 동안 = 눈금 고리가 하얗게 차오르고 가운데 % · 다 차면 = 노란 원판에 그 필살기 아이콘(js/ult/icon.js) + 누를 키 · 쓰는 동안 = 고리가 남은 시간만큼 줄어듦
//   추월·드리프트로 차면 위에 '추월 +11'이 잠깐. 폰에서는 이 동그라미가 곧 단추
//   (v0.251 사용자가 고른 4번 "폰에서 궁 쓰는 법을 안 알려 줘요") 아직 한 번도 안 써 봤으면 다 찼을 때 옆에 쓰는 법 (o.tip)
import { ko } from '../ko.js';
import { ultIcon } from './icon.js';
const NS = 'http://www.w3.org/2000/svg', R = 44, C = 2 * Math.PI * R, N = 36; // 고리 반지름 (100 가운데) · 눈금 수
const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.append(e); return e; };
const sv = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (parent) parent.append(e); return e; };

let ids = 0;
export class UltHud {
  // i: 0 = 1P, 1 = 2P · press: 눌렀을 때 · into: 넣을 자리 (핸들 폰. 없으면 화면 아래 가운데)
  constructor(i, press, into = null) {
    const b = (this.el = el('button', `ult${i ? ' p2' : ''}`)); b.id = i ? 'ult2' : 'ult'; b.hidden = true; b.type = 'button'; b.setAttribute('aria-label', ko('필살기'));
    const seg = (C / N) * 0.76, gap = (C / N) * 0.24, s = sv('svg', { viewBox: '0 0 100 100', class: 'u-r', 'aria-hidden': 'true' }, b), id = `ultm${++ids}`; // (숨은 것과 이름이 겹치면 눈금이 안 보임)
    const m = sv('mask', { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 100, height: 100 }, sv('defs', {}, s)), c = { cx: 50, cy: 50, r: R };
    sv('circle', { ...c, fill: 'none', stroke: '#fff', 'stroke-width': 7, 'stroke-dasharray': `${seg.toFixed(3)} ${gap.toFixed(3)}`, 'stroke-dashoffset': (-gap / 2).toFixed(3) }, m);
    sv('circle', { cx: 50, cy: 50, r: 38.5, class: 'u-bg' }, s); this.pulse = sv('circle', { cx: 50, cy: 50, r: 47.5, class: 'u-pu' }, s);
    const g = sv('g', { mask: `url(#${id})` }, s); sv('circle', { ...c, class: 'u-tr' }, g);
    this.arc = sv('circle', { ...c, class: 'u-ar', 'stroke-dasharray': `0 ${C}` }, g); this.gain = sv('circle', { ...c, class: 'u-ga', 'stroke-dasharray': `0 ${C}` }, g);
    const n = el('span', 'u-n', b); this.num = el('b', '', n); el('i', '', n).textContent = '%';
    this.icon = el('span', 'u-i', b);
    this.key = el('kbd', 'u-k', b); this.why = el('em', 'u-w', b); this.name = el('strong', 'u-t', b); this.act = el('em', 'u-a', b); this.tip = el('span', 'u-h', b); this.tipB = el('b', '', this.tip); this.tipE = el('em', '', this.tip);
    const w = el('span', 'u-b', b), t = el('span', 'u-bt', w); this.bn = el('b', '', t); el('em', '', t).textContent = ko('뒤에서 와요'); this.bi = el('i', '', w); // (v0.251 사용자가 고른 2번) 뒤에서 오는 남의 필살기: 이름과 아이콘
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('u-dn'); press(); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => b.classList.remove('u-dn'));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    (into || document.body).append(b); this.car = null; this.k = {}; this.v = 0; this.wt = 0;
  }
  _set(name, v, fn) { if (this.k[name] !== v) { this.k[name] = v; fn(v); } }
  // c: 그 사람 차 (null이면 숨김) · o: { key 누를 키 글자 ('' = 폰), dur 켜져 있는 초, name, no 다 찼어도 지금은 못 씀(앞에 던질 차가 없음), more 쓰는 동안 한 번 더 누를 수 있음(2 = 지금이 좋음), act 그때 하는 일, full() 막 다 찼을 때, tip 쓰는 법 (아직 안 써 본 사람에게만), warn·warnName·warnN 뒤에서 오는 남의 필살기: 탈것 종류·이름·새로 뜬 횟수 (js/ult/warn.js) }
  draw(c, dt, o) {
    const b = this.el; if (!c) { if (!b.hidden) { b.hidden = true; this.car = null; } return; }
    const U = c.ult, on = U.t > 0, full = !on && U.g >= 1, st = on ? 'on' : full ? 'full' : '';
    if (this.car !== c || this.kind !== c.kind) { this.car = c; this.kind = c.kind; this.v = on ? U.t / o.dur : U.g; this.adds = U.adds; this.st = st; this.wt = 0; ultIcon(this.icon, c.kind); b.classList.remove('u-pop', 'u-go'); this.why.classList.remove('in'); }
    if (b.hidden) { b.hidden = false; b.classList.remove('u-in'); void b.offsetWidth; b.classList.add('u-in'); }
    // 고리: 차는 만큼 (갑자기 찬 만큼은 밝은 조각이 먼저 보이고 뒤따라 참), 쓰는 동안은 남은 시간
    const to = on ? U.t / o.dur : U.g; this.v = on || to < this.v ? to : Math.min(to, this.v + Math.max(0.12, (to - this.v) * 4) * dt);
    const len = (Math.min(1, this.v) * C).toFixed(1), g0 = this.v * C, g1 = Math.max(0, to * C - g0);
    this._set('arc', len, (v) => this.arc.setAttribute('stroke-dasharray', `${v} ${C}`));
    this._set('ga', on || g1 < 0.5 ? '' : `${g0.toFixed(1)} ${g1.toFixed(1)}`, (v) => { const [a, d] = v ? v.split(' ') : [0, 0]; this.gain.setAttribute('stroke-dasharray', `${d} ${C}`); this.gain.setAttribute('stroke-dashoffset', `${-a}`); });
    this._set('n', Math.min(99, Math.floor(U.g * 100)), (v) => { this.num.textContent = v; });
    this._set('key', o.key, (v) => { this.key.textContent = v; b.classList.toggle('u-btn', !v); }); this._set('name', o.name, (v) => { this.name.textContent = v; });
    if (st !== this.st) { const was = this.st; this.st = st; b.classList.remove('u-pop', 'u-go'); void b.offsetWidth; if (st === 'full') { b.classList.add('u-pop'); o.full(); } else if (st === 'on') b.classList.add('u-go'); if (was === 'on') this.v = 0; }
    this._set('no', full && !!o.no, (v) => b.classList.toggle('u-no', v)); // (다 찼지만 지금은 쓸 데가 없음: 흐리게)
    this._set('st', st, (v) => { b.classList.toggle('u-full', v === 'full'); b.classList.toggle('u-on', v === 'on'); });
    this._set('tip', full && !o.no && o.tip ? o.tip : '', (v) => { if (v) { this.tipB.textContent = ko('필살기가 찼어요'); this.tipE.textContent = v; } b.classList.toggle('u-tip', !!v); });
    if (o.warnN !== this.wn) { const first = this.wn === undefined; this.wn = o.warnN; b.classList.remove('u-wr'); if (o.warn && !first) { ultIcon(this.bi, o.warn); this.bn.textContent = o.warnName; void b.offsetWidth; b.classList.add('u-wr'); } } this._set('wr', !!o.warn, (v) => { if (!v) b.classList.remove('u-wr'); });
    { const m = on ? o.more || 0 : 0; this._set('more', m, (v) => { b.classList.toggle('u-more', v > 0); b.classList.toggle('u-hot', v > 1); }); if (m) this._set('act', o.act, (v) => { this.act.textContent = v; }); } // (한 번 더 누르면 터뜨림: 맞을 차가 있으면 노랗게)
    if (U.add && U.adds !== this.adds) { this.adds = U.adds; this.why.textContent = `${U.add.why} +${U.add.p}`; this.why.classList.remove('in'); void this.why.offsetWidth; this.why.classList.add('in'); }
  }
}
