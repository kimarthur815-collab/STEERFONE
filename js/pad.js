// 게임패드 (v0.240, 사용자가 고른 7번 "게임패드가 안 돼요"): 엑스박스·플레이스테이션·스위치 패드 (브라우저가 정해 둔 표준 자리)
//   여기는 패드를 읽어 다듬기만 함 (순수 JS, 시험 tests/pad.test.mjs). 어디에 쓰는지는 js/main.js '게임패드'
export const PAD = {
  dead: 0.13, full: 0.96, // 왼쪽 스틱: 가운데 놀이 · 이만큼 기울이면 끝까지
  trig: [0.06, 0.95], press: 0.5, lift: 0.25, // 트리거: 놀이 · 끝 · '눌렀다'로 치는 자리 · '뗐다'로 치는 자리 (가속을 톡 떼지 않고 흔들어도 두 번 누르기가 안 되게)
  steer: { in: 6, out: 9 }, cross: { in: 2.5, out: 5 }, // 핸들이 따라가는 빠르기 (1/s): 스틱 · 십자키 (키보드와 같음)
  nav: [0.55, 0.35], first: 400, rep: 130, // 메뉴에서 스틱을 방향 단추처럼: 켜짐 · 꺼짐 · 누르고 있으면 처음 · 그다음 ms
  wake: 0.3, // 스틱을 이만큼 기울이면 '이 패드를 쓰는 중' (가운데가 조금 틀어진 낡은 패드는 아님)
};
export const PB = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, up: 12, down: 13, left: 14, right: 15 };
const NAMES = { xbox: 'A B X Y LB RB LT RT', ps: '✕ ○ □ △ L1 R1 L2 R2', sw: 'B A Y X L R ZL ZR' }; // (스위치는 아래 단추가 B)
export function padKind(id) { return /054c|dualsense|dualshock|playstation|sony|^wireless controller/i.test(id) ? 'ps' : /057e|nintendo|joy-?con|switch|^pro controller/i.test(id) ? 'sw' : 'xbox'; }
export function padLabels(id = '') { const kind = padKind(id), n = NAMES[kind].split(' '); return { kind, a: n[0], b: n[1], x: n[2], y: n[3], lb: n[4], rb: n[5], lt: n[6], rt: n[7] }; }

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), num = (v) => (Number.isFinite(v) ? v : 0);
export const stick = (v) => { const a = Math.abs(num(v)); return a <= PAD.dead ? 0 : Math.sign(v) * clamp((a - PAD.dead) / (PAD.full - PAD.dead), 0, 1); };
export const trigger = (v) => clamp((num(v) - PAD.trig[0]) / (PAD.trig[1] - PAD.trig[0]), 0, 1);
const bit = (i) => 1 << i;

export class Pads {
  constructor() { this.P = new Map(); this.list = []; }
  // list = navigator.getGamepads() (창 밖이면 빈 목록), now ms, dt 초. 돌려줌: 쓸 수 있는 패드들 (꽂힌 차례)
  read(list, now, dt) {
    const out = this.list = [], seen = new Set();
    for (const g of list || []) {
      if (!g || g.connected === false || !g.buttons || g.buttons.length < 8 || !g.axes || g.axes.length < 2) continue; // (단추가 몇 개 없는 것은 패드로 잡힌 다른 기기)
      let s = this.P.get(g.index); seen.add(g.index);
      if (!s || s.id !== g.id) { s = { // (브라우저는 단추를 한 번 눌러야 패드를 알려 주니, 보이기 시작한 때 = 쓴 때)
        index: g.index, id: g.id || '', L: padLabels(g.id), steer: 0, gas: 0, brake: 0, now: 0, was: 0, down: 0, up: 0, mute: 0, on: false, edge: 0, nx: 0, ny: 0, nd: '', nt: 0, used: now, crossT: -Infinity, rumT: 0 }; this.P.set(g.index, s); }
      s.gp = g; const v = (i) => { const b = g.buttons[i]; return typeof b === 'number' ? b : b ? b.value || (b.pressed ? 1 : 0) : 0; };
      let m = 0; for (const k in PB) if (k !== 'lt' && k !== 'rt' && v(PB[k]) > 0.5) m |= bit(PB[k]);
      s.mute &= m; s.was = s.now; s.now = m & ~s.mute; s.down = s.now & ~s.was; s.up = s.was & ~s.now; // (mute: 화면이 바뀔 때 누르고 있던 단추 — 뗄 때까지 없는 것으로)
      const x = stick(g.axes[0]), y = stick(g.axes[1]), cx = (m & bit(PB.right) ? 1 : 0) - (m & bit(PB.left) ? 1 : 0), cy = (m & bit(PB.down) ? 1 : 0) - (m & bit(PB.up) ? 1 : 0);
      const to = x || cx, R = x || !cx && Math.abs(s.steer) > 0 && s.fine ? PAD.steer : PAD.cross; if (x) s.fine = true; else if (cx) s.fine = false;
      const r = to !== 0 && to * s.steer >= 0 && Math.abs(to) >= Math.abs(s.steer) ? R.in : R.out; s.steer += clamp(to - s.steer, -r * dt, r * dt);
      s.gas = trigger(v(PB.rt)); s.brake = trigger(v(PB.lt));
      const on = s.on ? s.gas > PAD.lift : s.gas > PAD.press; s.edge = on === s.on ? 0 : on ? 1 : -1; s.on = on;
      const ax = (a, was) => { const q = Math.abs(num(a)), t = Math.sign(a); return q > PAD.nav[0] ? t : q > PAD.nav[1] && t === was ? t : 0; }; if (cx) s.crossT = now; s.nx = cx || ax(g.axes[0], s.nx); s.ny = cy || ax(g.axes[1], s.ny);
      if (m || s.gas > 0.1 || s.brake > 0.1 || Math.abs(num(g.axes[0])) > PAD.wake || Math.abs(num(g.axes[1])) > PAD.wake) s.used = now;
      out.push(s);
    }
    for (const i of this.P.keys()) if (!seen.has(i)) this.P.delete(i);
    return out;
  }
  // 화면이 바뀜 (메뉴 ↔ 달리기): 누르고 있던 단추와 기울인 스틱은 뗄 때까지 안 먹음. 트리거는 그대로 (가속을 누른 채 출발할 수 있게)
  settle() { for (const s of this.list) { s.mute |= s.now; s.now = s.down = s.up = 0; s.nd = dirOf(s); s.nt = Infinity; } }
  // 메뉴 방향: 'up'·'down'·'left'·'right' [누름인지 되풀이인지], 없으면 null
  nav(s, now) {
    const d = dirOf(s);
    if (d !== s.nd) { s.nd = d; s.nt = now + PAD.first; return d ? [d, false] : null; }
    if (d && now >= s.nt) { s.nt = now + PAD.rep; return [d, true]; }
    return null;
  }
  // 1P·2P가 쓸 패드: 혼자면 마지막에 쓴 것, 둘이면 꽂힌 차례 (1P가 폰이면 첫 패드가 2P)
  seats(split, p1Phone) {
    const L = this.list; if (!L.length) return [null, null];
    if (!split) return [L.reduce((a, b) => (b.used > a.used ? b : a)), null];
    return p1Phone ? [null, L[0]] : [L[0], L[1] || null];
  }
}
const dirOf = (s) => (s.ny < 0 ? 'up' : s.ny > 0 ? 'down' : s.nx < 0 ? 'left' : s.nx > 0 ? 'right' : '');
export const isDown = (s, k) => !!(s.now & bit(PB[k])), pressed = (s, k) => !!(s.down & bit(PB[k]));

// 떨림: p = 폰 진동과 같은 값 (ms 또는 [떨림, 쉼, 떨림 …]). 세게 떨리는 동안 약한 것이 끊지 않게
export function rumble(s, p, now) {
  const v = s && s.gp && s.gp.vibrationActuator; if (!v || !v.playEffect) return;
  const a = Array.isArray(p) ? p : [p]; let on = 0, all = 0; a.forEach((ms, i) => { all += ms; if (i % 2 === 0) on = Math.max(on, ms); });
  const hard = on >= 60; if (!hard && now < s.rumT) return; const d = clamp(all, 45, 500); if (hard) s.rumT = now + d;
  try { const q = v.playEffect('dual-rumble', { startDelay: 0, duration: d, strongMagnitude: hard ? Math.min(1, 0.4 + on / 300) : 0, weakMagnitude: hard ? 0.6 : Math.min(0.5, 0.1 + on / 100) }); if (q && q.catch) q.catch(() => {}); } catch (e) { /* 떨림이 없는 패드 */ }
}
