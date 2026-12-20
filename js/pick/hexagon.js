// 탈것 고르기의 육각형 능력표 + 능력 단추 (v0.098) — 게임 화면(js/pick/picker.js)과 핸들 폰(js/phone.js)이 같이 씀, 모양은 css/pick.css
import { AXES, VEHICLES, scores, axisNote } from '../vehicles.js';
import { BASE_ICON, SKILL_ICON } from './icons.js';
import { LL } from '../i18n.js';

const R = 112, VB = [-200, -152, 400, 304]; // 그림 크기: 반지름, 보이는 칸 (꼭짓점 글자 자리까지)
const at = (i, r) => { const a = ((i * 60 - 90) * Math.PI) / 180; return [Math.cos(a) * r, Math.sin(a) * r]; };
const ring = (k) => AXES.map((_, i) => at(i, R * k).map((v) => v.toFixed(1)).join()).join(' ');
const BEST = {}; // 셋 중 가장 좋은 꼭짓점 (숫자를 또렷하게)
for (const { key } of AXES) { const all = Object.keys(VEHICLES).map((id) => [id, scores(id)[key]]), m = Math.max(...all.map((x) => x[1])); BEST[key] = new Set(key === 'hard' ? [] : all.filter((x) => x[1] === m).map((x) => x[0])); }

export class Hexagon {
  constructor(el) {
    this.el = el; this.id = null; this.cur = AXES.map(() => 0); this.from = this.cur.slice(); this.to = this.cur.slice(); this.ghost = null; this.raf = 0;
    const pos = AXES.map((_, i) => at(i, R + (i % 3 ? 15 : 8)));
    el.innerHTML = `<svg viewBox="${VB.join(' ')}" aria-hidden="true"><defs><radialGradient id="hxFill" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${R}"><stop offset="0" stop-color="var(--hc)" stop-opacity=".28"/><stop offset="1" stop-color="var(--hc)" stop-opacity=".72"/></radialGradient></defs>`
      + `<polygon class="hx-bg" points="${ring(1)}"/>${[0.25, 0.5, 0.75].map((k) => `<polygon class="hx-ring" points="${ring(k)}"/>`).join('')}`
      + AXES.map((_, i) => { const [x, y] = at(i, R); return `<line class="hx-spoke" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('')
      + `<polygon class="hx-ghost"/><polygon class="hx-val" fill="url(#hxFill)"/><g class="hx-dots">${AXES.map(() => '<circle r="3.4"/>').join('')}</g><polygon class="hx-edge" points="${ring(1)}"/></svg>`
      + AXES.map((a, i) => `<button type="button" class="hx-ax hx-${['t', 'r', 'r', 'b', 'l', 'l'][i]}" data-ax="${i}" style="left:${(((pos[i][0] - VB[0]) / VB[2]) * 100).toFixed(2)}%;top:${(((pos[i][1] - VB[1]) / VB[3]) * 100).toFixed(2)}%"><span>${a.name}</span><b>0</b></button>`).join('')
      + '<p class="hx-tip" role="status" hidden></p>';
    this.poly = el.querySelector('.hx-val'); this.gh = el.querySelector('.hx-ghost'); this.dots = [...el.querySelectorAll('circle')]; this.ax = [...el.querySelectorAll('.hx-ax')]; this.tip = el.querySelector('.hx-tip');
    // 꼭짓점 설명: 가리키거나(마우스) 누르면(터치·키보드)
    for (const b of this.ax) {
      const i = +b.dataset.ax;
      b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.note(i); });
      b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.note(-1); });
      b.addEventListener('focus', () => { if (b.matches(':focus-visible')) this.note(i); }); b.addEventListener('blur', () => this.note(-1));
      b.addEventListener('click', () => this.note(i, 2600));
    }
  }
  // 설명 띄우기 (−1 = 지움, ms 뒤에 저절로 지움)
  note(i, ms = 0) {
    clearTimeout(this.nt);
    this.ax.forEach((b, k) => b.classList.toggle('on', k === i)); this.dots.forEach((d, k) => d.setAttribute('r', k === i ? 5.6 : 3.4));
    this.tip.hidden = i < 0 || !this.id;
    if (this.tip.hidden) return;
    this.tip.textContent = axisNote(this.id, AXES[i].key); this.tip.dataset.at = ['t', 'r1', 'r2', 'b', 'l2', 'l1'][i];
    if (ms) this.nt = setTimeout(() => this.note(-1), ms);
  }
  // 탈것 바꾸기: 지금 모양에서 새 모양으로 출렁이며 (animate false = 바로)
  set(id, animate = true) {
    if (id === this.id) return;
    const s = scores(id); this.note(-1); this.id = id;
    this.from = this.cur.slice(); this.to = AXES.map((a) => s[a.key]); this.t0 = performance.now();
    this.ax.forEach((b, i) => { b.classList.toggle('best', BEST[AXES[i].key].has(id)); b.setAttribute('aria-label', LL(`${AXES[i].name} 10점 만점에 ${this.to[i]}점, ${axisNote(id, AXES[i].key)}`, `${AXES[i].name} ${this.to[i]} out of 10, ${axisNote(id, AXES[i].key)}`)); });
    cancelAnimationFrame(this.raf);
    if (!animate) { this.cur = this.to.slice(); this._draw(); return; }
    const step = () => {
      const t = Math.min(1, (performance.now() - this.t0) / 620), k = 1 - Math.exp(-6.5 * t) * Math.cos(8.5 * t); // 조금 넘쳤다 돌아옴
      this.cur = this.to.map((v, i) => (t >= 1 ? v : this.from[i] + (v - this.from[i]) * k));
      this._draw(); if (t < 1) this.raf = requestAnimationFrame(step);
    };
    step();
  }
  // 견줄 탈것 (2인용: 1P가 고른 것) — 선으로만
  compare(id, color) {
    this.gh.style.display = id ? '' : 'none';
    if (id) { const s = scores(id); this.gh.setAttribute('points', AXES.map((a, i) => at(i, (R * s[a.key]) / 10).map((v) => v.toFixed(1)).join()).join(' ')); this.gh.style.stroke = color; }
  }
  _draw() {
    this.poly.setAttribute('points', this.cur.map((v, i) => { const [x, y] = at(i, (R * Math.max(0, v)) / 10); this.dots[i].setAttribute('cx', x.toFixed(1)); this.dots[i].setAttribute('cy', y.toFixed(1)); return `${x.toFixed(1)},${y.toFixed(1)}`; }).join(' '));
    this.ax.forEach((b, i) => { const n = String(Math.round(Math.max(0, Math.min(10, this.cur[i])))); if (b.lastChild.textContent !== n) b.lastChild.textContent = n; });
  }
}

// 기본 효과 줄(늘 켜져 있음) + 능력 단추: 그림 · 이름 · 설명 · 게이지 (누르면 게임 화면의 3D에서 보여 줌)
export class SkillCard {
  constructor(el, go = LL('보기', 'Show')) {
    this.el = el; this.id = null;
    el.classList.add('ab');
    el.innerHTML = LL(`<span class="ab-ic"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></span><span class="ab-tx"><b><i>발동 능력</i><span></span></b><small></small></span><span class="ab-go"><i></i><em>${go}</em></span><span class="ab-g"><i></i></span>`, `<span class="ab-ic"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></span><span class="ab-tx"><b><i>Ability</i><span></span></b><small></small></span><span class="ab-go"><i></i><em>${go}</em></span><span class="ab-g"><i></i></span>`);
    this.ps = document.createElement('div'); this.ps.className = 'ab pv'; el.before(this.ps);
    this.ps.innerHTML = LL('<span class="ab-ic"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></span><span class="ab-tx"><b><i>기본 효과</i><span></span></b><small></small></span>', '<span class="ab-ic"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></span><span class="ab-tx"><b><i>Passive</i><span></span></b><small></small></span>');
    this.ic = el.querySelector('svg'); this.nm = el.querySelector('.ab-tx b span'); this.tx = el.querySelector('.ab-tx small'); this.g = el.querySelector('.ab-g i'); this.gv = -1;
  }
  set(id) {
    if (id === this.id) return;
    const s = VEHICLES[id].skill, p = VEHICLES[id].base || { name: LL('없음', 'None'), text: '' }; this.id = id;
    this.ps.dataset.kind = id; this.ps.querySelector('svg').innerHTML = BASE_ICON[id] || ''; this.ps.classList.toggle('none', !VEHICLES[id].base); this.ps.querySelector('b span').textContent = p.name; this.ps.querySelector('small').textContent = p.text;
    clearTimeout(this.pt); clearTimeout(this.pt2); this.el.classList.remove('on'); this.g.style.transition = ''; this.g.style.width = '100%'; this.gv = 100; // (보여 주던 중에 넘기면 처음으로)
    this.ic.innerHTML = SKILL_ICON[id]; this.nm.textContent = s.name; this.tx.textContent = s.text; this.el.dataset.kind = id;
    this.el.setAttribute('aria-label', LL(`발동 능력 ${s.name}: ${s.text}. 누르면 보여 줘요`, `Ability ${s.name}: ${s.text}. Press to see it`));
  }
  gauge(v, on) { // v: 남은 게이지 0~1, on: 보여 주는 중
    const k = Math.round(v * 200) / 2; if (k !== this.gv) { this.gv = k; this.g.style.width = `${k}%`; }
    this.el.classList.toggle('on', !!on);
  }
  // 폰: 게임 화면이 보여 주는 동안(dur초) 게이지만 흉내 내서 닳았다 다시 참
  play(dur) {
    clearTimeout(this.pt); clearTimeout(this.pt2);
    const s = this.g.style, left = this.id === 'horse' ? 66.7 : this.id === 'runner' ? 50 : this.id === 'sled' ? 20 : 0, use = this.id === 'horse' || this.id === 'runner' ? 0.35 : dur * 0.62; // (v0.152 썰매도 누르는 동안 닳음)
    this.el.classList.add('on'); s.transition = `width ${use}s linear ${this.id === 'sport' ? 0.5 : 0.9}s`; s.width = `${left}%`;
    this.pt = setTimeout(() => { this.el.classList.remove('on'); s.transition = 'width .9s ease-out'; s.width = '100%'; this.pt2 = setTimeout(() => { s.transition = ''; }, 950); }, dur * 1000);
  }
}
