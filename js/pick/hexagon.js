// 탈것 고르기의 육각형 능력표 + 능력 단추 (v0.098) — 게임 화면(js/pick/picker.js)과 핸들 폰(js/phone.js)이 같이 씀, 모양은 css/pick.css
import { AXES, VEHICLES, scores, axisNote } from '../vehicles.js';
import { ko } from '../ko.js';
import { ultIcon } from '../ult/icon.js';

const R = 112, VB = [-200, -168, 400, 336]; // 그림 크기: 반지름, 보이는 칸 (꼭짓점 글자 자리까지)
const at = (i, r) => { const a = ((i * 60 - 90) * Math.PI) / 180; return [Math.cos(a) * r, Math.sin(a) * r]; };
const ring = (k) => AXES.map((_, i) => at(i, R * k).map((v) => v.toFixed(1)).join()).join(' ');
const BEST = {}; // 셋 중 가장 좋은 꼭짓점 (숫자를 또렷하게)
for (const { key } of AXES) { const all = Object.keys(VEHICLES).map((id) => [id, scores(id)[key]]), m = Math.max(...all.map((x) => x[1])); BEST[key] = new Set(key === 'hard' ? [] : all.filter((x) => x[1] === m).map((x) => x[0])); }

export class Hexagon {
  constructor(el) {
    this.el = el; this.id = null; this.cur = AXES.map(() => 0); this.from = this.cur.slice(); this.to = this.cur.slice(); this.ghost = null; this.raf = 0;
    const pos = AXES.map((_, i) => at(i, R + (i % 3 ? 14 : 9)));
    el.innerHTML = `<svg viewBox="${VB.join(' ')}" aria-hidden="true">`
      + `<polygon class="hx-bg" points="${ring(1)}"/>${[0.25, 0.5, 0.75].map((k) => `<polygon class="hx-ring" points="${ring(k)}"/>`).join('')}`
      + AXES.map((_, i) => { const [x, y] = at(i, R); return `<line class="hx-spoke" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('')
      + `<polygon class="hx-ghost"/><polygon class="hx-val"/><g class="hx-dots">${AXES.map(() => '<circle r="3.4"/>').join('')}</g><polygon class="hx-edge" points="${ring(1)}"/></svg>`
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
    this.ax.forEach((b, i) => { b.classList.toggle('best', BEST[AXES[i].key].has(id)); b.setAttribute('aria-label', ko`${AXES[i].name} 10점 만점에 ${this.to[i]}점, ${axisNote(id, AXES[i].key)}`); });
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

// 능력 단추: 이름 · 짧은 설명 · 밑줄 게이지 (누르면 게임 화면의 3D에서 보여 줌) + 그 아래 늘 켜져 있는 효과 한 줄 (게임 화면은 그 사이에 필살기: js/pick/picker.js)
export class SkillCard {
  constructor(el, ult = true) { // ult: 필살기 한 줄도 여기서 만듦 (핸들 폰)
    this.el = el; this.id = null;
    el.classList.add('ab');
    el.innerHTML = `<b><em>${ko('능력')}</em><i></i><span></span></b><small></small><span class="ab-g"><i></i></span>`;
    this.ps = document.createElement('p'); this.ps.className = 'pv'; el.after(this.ps);
    this.ps.innerHTML = '<b></b><small></small>'; this.ut = null; if (ult) { const b = document.createElement('button'); b.type = 'button'; el.after(b); this.ut = new UltCard(b); } // (능력 → 필살기 → 늘 켜져 있는 효과)
    this.nm = el.querySelector('b span'); this.tx = el.querySelector('small'); this.g = el.querySelector('.ab-g i'); this.gv = -1;
  }
  set(id) {
    if (id === this.id) return;
    const s = VEHICLES[id].skill, p = VEHICLES[id].base; this.id = id; if (this.ut) this.ut.set(id);
    this.ps.classList.toggle('none', !p); if (p) { this.ps.firstChild.textContent = p.name; this.ps.lastChild.textContent = p.short || p.text || ''; }
    clearTimeout(this.pt); clearTimeout(this.pt2); this.el.classList.remove('on'); this.g.style.transition = ''; this.g.style.width = '100%'; this.gv = 100; // (보여 주던 중에 넘기면 처음으로)
    this.nm.textContent = s.name; this.tx.textContent = s.short || s.text; this.el.dataset.kind = id;
    this.el.setAttribute('aria-label', ko`능력 ${s.name}: ${s.text}. 누르면 보여 줘요`);
  }
  gauge(v, on) { // v: 남은 게이지 0~1, on: 보여 주는 중
    const k = Math.round(v * 200) / 2; if (k !== this.gv) { this.gv = k; this.g.style.width = `${k}%`; }
    this.el.classList.toggle('on', !!on);
  }
  // 폰: 게임 화면이 보여 주는 동안(dur초) 게이지만 흉내 내서 닳았다 다시 참
  play(dur) {
    clearTimeout(this.pt); clearTimeout(this.pt2);
    const s = this.g.style, half = ['runner', 'classic', 'bit'].includes(this.id), left = this.id === 'horse' ? 66.7 : half ? 50 : this.id === 'sled' ? 20 : 0, use = this.id === 'horse' || half ? 0.35 : dur * 0.62; // (v0.152 썰매도 누르는 동안 닳음)
    this.el.classList.add('on'); s.transition = `width ${use}s linear ${this.id === 'sport' ? 0.5 : 0.9}s`; s.width = `${left}%`;
    this.pt = setTimeout(() => { this.el.classList.remove('on'); s.transition = 'width .9s ease-out'; s.width = '100%'; this.pt2 = setTimeout(() => { s.transition = ''; }, 950); }, dur * 1000);
  }
}

// 필살기 한 덩이 (v0.243 사용자 "탈것 목록에서 궁극기 설명 밑에 뜨고 미리 보기 가능하게" · v0.249 발동 능력 바로 아래로): 그림 · 이름 · 설명 · 미리 보기. 누르면 진짜로 쓰는 장면
export class UltCard {
  constructor(el) {
    this.el = el; this.id = null; el.classList.add('uc');
    el.innerHTML = '<span class="uc-i"></span><span class="uc-t"><em></em><b></b><small></small><i></i></span>'; this.im = el.firstChild; [this.k, this.nm, this.tx, this.go] = el.lastChild.children; this.go.textContent = ko('미리 보기');
  }
  // what: 'skill'이면 발동 능력의 이름과 설명 (미리 보는 동안의 자막 — 아이콘은 필살기에만 있음)
  set(id, what = 'ult') { if (id === this.id && what === this.what) return; const u = VEHICLES[id][what]; this.id = id; this.what = what; this.k.textContent = what === 'ult' ? ko('필살기') : ko('능력'); this.nm.textContent = u.name; this.tx.textContent = u.short; this.im.hidden = what !== 'ult'; if (what === 'ult') ultIcon(this.im, id); if (this.el.tagName === 'BUTTON') this.el.setAttribute('aria-label', ko`필살기 ${u.name}: ${u.short}. 누르면 보여 줘요`); }
}
