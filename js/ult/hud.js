// 필살기 게이지 (사용자 "약간 게이지 중앙 밑에 뜨는 거 어때 오버워치처럼 원으로"): 화면 아래 가운데 동그라미
//   차는 동안 = 눈금 고리가 하얗게 차오르고 가운데 % · 다 차면 = 노란 원판에 그 필살기 그림 + 누를 키 · 쓰는 동안 = 고리가 남은 시간만큼 줄어듦
//   추월·드리프트로 차면 위에 '추월 +11'이 잠깐. 폰에서는 이 동그라미가 곧 단추
import { ko } from '../ko.js';
const NS = 'http://www.w3.org/2000/svg', R = 44, C = 2 * Math.PI * R, N = 36; // 고리 반지름 (100 가운데) · 눈금 수
// 필살기 그림 (48×48, 한 색): 탈것마다
export const ULT_ICON = {
  sport: 'M33.38 15.71C26.500 15.200 20.500 12 17.500 3.500C15.200 8 15.400 11.600 17 15C12.600 15.300 8 14 3.800 10.300C5 15.600 8 19.300 12.200 21.500C8.600 23.300 4.800 23.700 1.300 22.900C4 26.700 8.200 28.200 13 27.900C11 31.200 8.700 33.400 5.500 34.800C9.500 36 13 35.800 16.56 34.73A15.4 15.4 0 0 1 33.38 15.71ZM44.10 31.00A12.6 12.6 0 1 0 18.90 31.00A12.6 12.6 0 1 0 44.10 31.00ZM40.20 31.00A8.7 8.7 0 1 0 22.80 31.00A8.7 8.7 0 1 0 40.20 31.00ZM29.86 29.69L29.99 22.23L33.01 22.23L33.14 29.69ZM32.23 29.03L39.38 26.86L40.31 29.72L33.25 32.16ZM33.60 31.09L37.87 37.21L35.44 38.98L30.94 33.02ZM32.06 33.02L27.56 38.98L25.13 37.21L29.40 31.09ZM29.75 32.16L22.69 29.72L23.62 26.86L30.77 29.03Z', // 불붙은 바퀴
  classic: 'M4.87 20.46L3.74 17.03L5.31 15.16L12.34 12.04L16.61 6.34L26.61 3.45L33.54 6.15L42.05 4.70L44.26 5.97L45.24 9.64L44.15 10.97L41.78 11.60L41.11 10.17L40.00 9.05L38.56 8.38L36.99 8.25L35.46 8.66L34.17 9.56L33.26 10.86L32.85 12.38L32.99 13.96L18.02 17.97L17.35 16.54L16.24 15.42L14.80 14.75L13.23 14.61L11.70 15.02L10.41 15.93L9.50 17.22L9.09 18.75L9.23 20.32L6.09 21.16ZM15.39 11.84L18.26 7.86L21.71 6.83L22.54 9.92ZM24.28 9.46L23.45 6.37L26.54 5.54L30.85 7.70ZM40.59 12.59A3.25 3.25 0 1 0 34.09 12.59A3.25 3.25 0 1 0 40.59 12.59ZM16.82 18.95A3.25 3.25 0 1 0 10.32 18.95A3.25 3.25 0 1 0 16.82 18.95ZM20.60 24.60L27.40 24.60L29.00 27.60L27.80 32.40L24.00 34.20L20.20 32.40L19.00 27.60ZM20.40 27.30L27.60 27.30L26.90 29.70L21.10 29.70ZM7.60 25.20L13.60 23.40L14.40 30.60L18.20 34.40L14.00 39.60L7.40 33.60ZM40.40 16.00L34.60 18.00L34.40 29.40L29.80 34.40L34.00 39.60L41.00 32.40ZM19.40 35.40L28.60 35.40L32.60 40.20L30.20 47.40L17.80 47.40L15.40 40.20ZM21.20 38.40L26.80 38.40L25.40 42.80L22.60 42.80Z', // 차를 치켜든 로봇
};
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
    this.icon = sv('path', { d: '', 'fill-rule': 'evenodd' }, sv('svg', { viewBox: '0 0 48 48', class: 'u-i', 'aria-hidden': 'true' }, b));
    this.key = el('kbd', 'u-k', b); this.why = el('em', 'u-w', b); this.name = el('strong', 'u-t', b);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('u-dn'); press(); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => b.classList.remove('u-dn'));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    (into || document.body).append(b); this.car = null; this.k = {}; this.v = 0; this.wt = 0;
  }
  _set(name, v, fn) { if (this.k[name] !== v) { this.k[name] = v; fn(v); } }
  // c: 그 사람 차 (null이면 숨김) · o: { key 누를 키 글자 ('' = 폰), dur 켜져 있는 초, name, no 다 찼어도 지금은 못 씀(앞에 던질 차가 없음), full() 막 다 찼을 때 }
  draw(c, dt, o) {
    const b = this.el; if (!c) { if (!b.hidden) { b.hidden = true; this.car = null; } return; }
    const U = c.ult, on = U.t > 0, full = !on && U.g >= 1, st = on ? 'on' : full ? 'full' : '';
    if (this.car !== c || this.kind !== c.kind) { this.car = c; this.kind = c.kind; this.v = on ? U.t / o.dur : U.g; this.adds = U.adds; this.st = st; this.wt = 0; this.icon.setAttribute('d', ULT_ICON[c.kind] || ''); b.classList.remove('u-pop', 'u-go'); this.why.classList.remove('in'); }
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
    if (U.add && U.adds !== this.adds) { this.adds = U.adds; this.why.textContent = `${U.add.why} +${U.add.p}`; this.why.classList.remove('in'); void this.why.offsetWidth; this.why.classList.add('in'); }
  }
}
