// 필살기 게이지 (사용자 "약간 게이지 중앙 밑에 뜨는 거 어때 오버워치처럼 원으로"): 화면 아래 가운데 동그라미
//   차는 동안 = 눈금 고리가 하얗게 차오르고 가운데 % · 다 차면 = 노란 원판에 그 필살기 그림 + 누를 키 · 쓰는 동안 = 고리가 남은 시간만큼 줄어듦
//   추월·드리프트로 차면 위에 '추월 +11'이 잠깐. 폰에서는 이 동그라미가 곧 단추
import { ko } from '../ko.js';
const NS = 'http://www.w3.org/2000/svg', R = 44, C = 2 * Math.PI * R, N = 36; // 고리 반지름 (100 가운데) · 눈금 수
// 필살기 그림 (48×48, 한 색): 탈것마다
export const ULT_ICON = {
  sport: 'M33.38 15.71C26.500 15.200 20.500 12 17.500 3.500C15.200 8 15.400 11.600 17 15C12.600 15.300 8 14 3.800 10.300C5 15.600 8 19.300 12.200 21.500C8.600 23.300 4.800 23.700 1.300 22.900C4 26.700 8.200 28.200 13 27.900C11 31.200 8.700 33.400 5.500 34.800C9.500 36 13 35.800 16.56 34.73A15.4 15.4 0 0 1 33.38 15.71ZM44.10 31.00A12.6 12.6 0 1 0 18.90 31.00A12.6 12.6 0 1 0 44.10 31.00ZM40.20 31.00A8.7 8.7 0 1 0 22.80 31.00A8.7 8.7 0 1 0 40.20 31.00ZM29.86 29.69L29.99 22.23L33.01 22.23L33.14 29.69ZM32.23 29.03L39.38 26.86L40.31 29.72L33.25 32.16ZM33.60 31.09L37.87 37.21L35.44 38.98L30.94 33.02ZM32.06 33.02L27.56 38.98L25.13 37.21L29.40 31.09ZM29.75 32.16L22.69 29.72L23.62 26.86L30.77 29.03Z', // 불붙은 바퀴
  classic: 'M4.87 20.46L3.74 17.03L5.31 15.16L12.34 12.04L16.61 6.34L26.61 3.45L33.54 6.15L42.05 4.70L44.26 5.97L45.24 9.64L44.15 10.97L41.78 11.60L41.11 10.17L40.00 9.05L38.56 8.38L36.99 8.25L35.46 8.66L34.17 9.56L33.26 10.86L32.85 12.38L32.99 13.96L18.02 17.97L17.35 16.54L16.24 15.42L14.80 14.75L13.23 14.61L11.70 15.02L10.41 15.93L9.50 17.22L9.09 18.75L9.23 20.32L6.09 21.16ZM15.39 11.84L18.26 7.86L21.71 6.83L22.54 9.92ZM24.28 9.46L23.45 6.37L26.54 5.54L30.85 7.70ZM40.59 12.59A3.25 3.25 0 1 0 34.09 12.59A3.25 3.25 0 1 0 40.59 12.59ZM16.82 18.95A3.25 3.25 0 1 0 10.32 18.95A3.25 3.25 0 1 0 16.82 18.95ZM20.60 24.60L27.40 24.60L29.00 27.60L27.80 32.40L24.00 34.20L20.20 32.40L19.00 27.60ZM20.40 27.30L27.60 27.30L26.90 29.70L21.10 29.70ZM7.60 25.20L13.60 23.40L14.40 30.60L18.20 34.40L14.00 39.60L7.40 33.60ZM40.40 16.00L34.60 18.00L34.40 29.40L29.80 34.40L34.00 39.60L41.00 32.40ZM19.40 35.40L28.60 35.40L32.60 40.20L30.20 47.40L17.80 47.40L15.40 40.20ZM21.20 38.40L26.80 38.40L25.40 42.80L22.60 42.80Z', // 차를 치켜든 로봇
  horse: 'M43.6 11.2L43.3 10.5L42.5 9.8L42.5 8.9L41.7 9.8L39.8 9.8L37.9 10.3L33.0 12.6L31.7 13.1L30.3 13.1L25.6 11.9L22.7 12.4L22.0 12.2L20.8 12.3L20.0 12.9L18.7 14.9L17.1 19.4L16.8 20.8L17.7 21.0L19.4 20.6L20.2 19.8L22.4 18.9L22.4 20.5L23.9 21.1L25.0 18.2L26.7 18.0L30.6 19.2L34.0 19.7L36.7 18.5L39.6 17.7L38.8 16.2L40.4 14.7L41.1 13.7L42.6 13.8L44.0 14.5L44.2 15.0L45.3 14.9L45.5 13.8L43.4 11.3ZM20.7 17.5L21.3 14.7L21.0 17.0ZM28.9 9.1L27.8 7.9L27.9 7.0L27.1 7.9L25.2 7.9L23.2 8.4L18.4 10.7L17.0 11.1L15.7 11.2L11.0 10.0L8.1 10.5L7.4 10.3L6.2 10.4L5.4 11.0L4.0 13.0L2.4 17.5L2.1 18.5L2.3 18.5L2.1 19.1L2.3 19.2L1.8 20.9L1.0 21.3L1.3 22.6L1.4 22.7L2.4 21.6L2.5 22.2L2.8 21.4L2.9 22.0L3.3 21.1L3.4 21.4L3.6 21.2L4.8 18.5L5.6 17.8L7.7 17.0L7.9 17.9L7.5 20.2L6.4 23.5L7.2 24.1L7.2 24.9L8.7 24.9L7.5 23.0L8.2 21.4L9.1 20.1L9.8 17.4L10.4 16.2L12.5 16.1L16.5 17.4L17.5 14.4L18.3 13.0L19.2 11.9L20.6 11.1L21.5 10.9L22.7 11.0L25.7 10.6L30.7 11.8L28.8 9.3ZM6.6 12.8L6.4 15.1L6.1 15.6ZM27.2 21.9L28.2 21.9L28.0 19.8L26.8 19.3L25.9 19.4L26.9 20.0ZM44.3 20.9L44.2 19.9L43.1 19.0L43.2 17.9L42.1 19.0L39.7 19.0L37.2 19.7L33.2 21.6L31.9 22.0L30.9 22.7L29.2 23.2L27.4 23.2L21.4 21.7L17.6 22.3L16.8 22.1L15.2 22.3L14.2 23.0L12.4 25.6L12.6 25.7L10.4 31.4L10.0 32.8L10.2 32.7L10.0 33.5L10.2 33.6L9.5 35.8L8.5 36.3L8.9 38.0L9.1 38.2L10.3 36.8L10.4 37.5L10.9 36.5L10.9 37.3L11.5 36.1L11.6 36.4L11.8 36.2L12.2 34.9L12.2 35.6L13.4 32.7L14.4 31.8L17.2 30.7L17.4 32.0L16.9 34.8L15.5 39.1L16.4 39.9L16.6 40.9L18.5 41.0L17.9 39.9L16.9 38.9L16.9 38.5L17.8 36.4L18.9 34.8L19.9 31.3L20.5 30.0L22.7 29.5L27.8 31.2L34.7 32.4L37.8 32.5L38.6 33.0L37.3 34.0L36.4 33.7L35.5 35.5L36.8 35.4L38.7 34.7L39.8 33.5L41.6 34.3L42.1 35.1L42.4 38.2L43.2 39.3L43.1 40.0L43.5 40.3L45.3 40.2L44.0 38.4L43.3 36.1L43.4 34.4L43.1 33.5L41.4 32.2L41.7 31.5L41.5 31.0L39.5 30.4L39.7 29.9L39.6 29.4L38.4 27.2L40.5 25.4L41.0 24.4L41.7 23.9L43.3 24.2L45.1 25.1L45.3 25.7L45.8 25.8L46.7 25.5L47.0 24.2ZM15.1 28.9L15.4 26.1L15.8 25.3L15.4 28.3Z', // 겹쳐 달리는 말 셋
  sled: 'M25.8 7.6L25.8 3.4L24.0 1.6L22.2 3.4L22.2 7.6L19.4 6.0L17.6 6.7L17.9 8.6L22.2 11.2L22.2 13.6L18.7 11.6L17.5 12.1L17.4 12.0L17.2 12.2L16.9 12.3L16.9 12.4L15.9 13.2L15.9 17.3L13.8 16.1L13.8 11.0L12.2 9.8L10.7 11.0L10.7 14.3L7.0 12.2L4.6 12.8L5.3 15.2L8.9 17.3L6.1 19.0L5.8 20.9L7.6 21.6L12.0 19.1L14.1 20.3L10.6 22.4L10.4 23.7L10.3 23.7L10.4 24.0L10.3 24.3L10.4 24.3L10.6 25.6L14.1 27.7L12.0 28.9L7.6 26.4L5.8 27.1L6.1 29.0L8.9 30.7L5.3 32.8L4.6 35.2L7.0 35.8L10.7 33.7L10.7 37.0L12.2 38.2L13.8 37.0L13.8 31.9L15.9 30.7L15.9 34.8L16.9 35.6L16.9 35.7L17.2 35.8L17.4 36.0L17.5 35.9L18.7 36.4L22.2 34.4L22.2 36.8L17.9 39.4L17.6 41.3L19.4 42.0L22.2 40.4L22.2 44.6L24.0 46.4L25.8 44.6L25.8 40.4L28.6 42.0L30.4 41.3L30.1 39.4L25.8 36.8L25.8 34.4L29.3 36.4L30.5 35.9L30.6 36.0L30.8 35.8L31.1 35.7L31.1 35.6L32.1 34.8L32.1 30.7L34.2 31.9L34.2 37.0L35.8 38.2L37.3 37.0L37.3 33.7L41.0 35.8L43.4 35.2L42.7 32.8L39.1 30.7L41.9 29.0L42.2 27.1L40.4 26.4L36.0 28.9L33.9 27.7L37.4 25.6L37.6 24.3L37.7 24.3L37.6 24.0L37.7 23.7L37.6 23.7L37.4 22.4L33.9 20.3L36.0 19.1L40.4 21.6L42.2 20.9L41.9 19.0L39.1 17.3L42.7 15.2L43.4 12.8L41.0 12.2L37.3 14.3L37.3 11.0L35.8 9.8L34.2 11.0L34.2 16.1L32.1 17.3L32.1 13.2L31.1 12.4L31.1 12.3L30.8 12.2L30.6 12.0L30.5 12.1L29.3 11.6L25.8 13.6L25.8 11.2L30.1 8.6L30.4 6.7L28.6 6.0ZM18.3 22.7L17.6 24.0L18.3 25.3L17.2 25.9L13.9 24.0L17.2 22.1ZM19.0 15.3L22.2 17.2L22.2 18.5L20.8 18.5L20.1 19.7L19.0 19.1ZM29.0 15.3L29.0 19.1L27.9 19.7L27.2 18.5L25.8 18.5L25.8 17.2ZM34.1 24.0L30.8 25.9L29.7 25.3L30.4 24.0L29.7 22.7L30.8 22.1ZM19.0 32.7L19.0 28.9L20.1 28.3L20.8 29.5L22.2 29.5L22.2 30.8ZM29.0 28.9L29.0 32.7L25.8 30.8L25.8 29.5L27.2 29.5L27.9 28.3ZM25.6 26.7L22.4 26.7L20.9 24.0L22.4 21.3L25.6 21.3L27.1 24.0Z', // 눈꽃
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
