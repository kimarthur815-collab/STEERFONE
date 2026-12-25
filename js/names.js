// 온라인 이름 (v0.239, 사용자가 고른 6번 "온라인에서 누가 누군지 몰라요"): 이름 다듬기 + 친구 차 위에 뜨는 이름
//   이름은 이 기기가 기억하고(js/main.js setName), 방에 들어갈 때와 고칠 때 방장을 거쳐 다들에게 감(js/online.js)
import { clearLine } from './sight.js';

export const NAME_MAX = 8;
// 꺾쇠·따옴표(글을 페이지에 그대로 끼우는 자리가 있음)와 안 보이는 글자를 빼고, 빈칸은 하나로, 여덟 글자까지. 남이 보낸 글이라 받는 쪽에서도 이걸 거침
export function cleanName(s) {
  if (typeof s !== 'string') return '';
  const t = s.slice(0, 200).normalize('NFC').replace(/\s+/g, ' ').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0<>&"'`\\]/g, '').replace(/ +/g, ' ').trim();
  return [...t].slice(0, NAME_MAX).join('').trim();
}

// up 탈것 꼭대기에서 위로 m · full m까지 또렷하고 far m에서 사라짐 · look 초마다 가려졌나 봄 · fade 나타나고 사라지는 초
// bend·slack: 길로 간 거리가 곧은 거리 × bend + slack보다 멀면 굽이 너머로 보고 안 띄움 (도시 건물은 물건 목록에 없는 것이 있어서)
export const TAG = { up: 0.55, near: 2.5, full: 80, far: 180, look: 0.15, fade: 0.2, bend: 1.3, slack: 25, close: 22 };
const TOP = { horse: 2.3, sled: 2.3, runner: 1.9, bike: 1.6, rc: 0.45, bit: 1.4, sport: 1.25, classic: 1.45 }; // 탈것 꼭대기 m
export const tagTop = (c) => (c.robotOn ? 4.1 : c.bigOn ? 2.7 : c.rideOn ? 2.3 : c.raid ? 4.6 : TOP[c.kind] || 1.4);
// 가려졌나: 카메라(cx, cy, cz)에서 e까지. ds = 보는 차와 그 차 사이 코스 거리
export function tagHidden(track, cx, cy, cz, e, ds) {
  const D = Math.hypot(e.x - cx, e.y - cy); if (D < TAG.close) return false;
  return ds > D * TAG.bend + TAG.slack || !clearLine(track, cx, cy, cz, e.x, e.y, e.z + e.top, 6);
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export class NameTags {
  constructor(box) { this.box = box; this.T = new Map(); this.L = []; }
  clear() { if (!this.T.size) return; for (const t of this.T.values()) t.el.remove(); this.T.clear(); }
  // list = [{ id, name, x, y, z, top }] (게임 좌표, 이 장에 그린 자리) · cam = 방금 그린 카메라 · hidden(e, t) = 가려졌나 (t.x·t.y: 화면 자리 %)
  update(list, cam, dt, hidden) {
    for (const [id, t] of this.T) if (!list.some((e) => e.id === id)) { t.el.remove(); this.T.delete(id); }
    const M = cam.matrixWorldInverse.elements, P = cam.projectionMatrix.elements, L = this.L; L.length = 0;
    for (const e of list) {
      let t = this.T.get(e.id);
      if (!t) { const el = document.createElement('span'); this.box.appendChild(el); this.T.set(e.id, (t = { el, a: 0, ck: 0, hid: true, top: e.top, push: 0, txt: '', css: '', op: '' })); }
      if (t.txt !== e.name) { t.txt = e.name; t.el.textContent = e.name; }
      t.top += (e.top - t.top) * (1 - Math.exp(-dt * 8));
      const X = e.x, Y = e.z + t.top + TAG.up, Z = -e.y; // (three 좌표: 위가 y)
      const vx = M[0] * X + M[4] * Y + M[8] * Z + M[12], vy = M[1] * X + M[5] * Y + M[9] * Z + M[13], vz = M[2] * X + M[6] * Y + M[10] * Z + M[14];
      const w = P[3] * vx + P[7] * vy + P[11] * vz + P[15], nx = (P[0] * vx + P[4] * vy + P[8] * vz + P[12]) / w, ny = (P[1] * vx + P[5] * vy + P[9] * vz + P[13]) / w;
      t.d = -vz; t.x = nx * 50 + 50; t.y = 50 - ny * 50; const on = t.d > TAG.near && Math.abs(nx) < 1.1 && Math.abs(ny) < 1.1;
      if ((t.ck -= dt) <= 0) { t.ck = TAG.look; t.hid = !on || hidden(e, t); }
      const want = on && !t.hid ? clamp((TAG.far - t.d) / (TAG.far - TAG.full), 0, 1) : 0;
      t.a = on ? t.a + clamp(want - t.a, -dt / TAG.fade, dt / TAG.fade) : 0;
      if (t.a > 0.01) L.push(t); else { t.push = 0; this._put(t); }
    }
    // 겹치면 먼 쪽을 한 줄 위로 (가로 9vw · 세로 4.4vh 안이면 겹친 것으로)
    L.sort((a, b) => a.d - b.d);
    for (let i = 0; i < L.length; i++) { const t = L[i]; let up = 0; for (let k = 0; k < i; k++) { const o = L[k]; if (Math.abs(o.x - t.x) < 9 && Math.abs(o.y - o.push - (t.y - up)) < 4.4) up = t.y - (o.y - o.push) + 4.4; } t.push += (up - t.push) * (1 - Math.exp(-dt * 12)); this._put(t); }
  }
  _put(t) {
    const op = t.a > 0.01 ? t.a.toFixed(2) : '0'; if (op !== t.op) { t.op = op; t.el.style.opacity = op; }
    if (op === '0') return;
    const css = `translate(calc(var(--vw) * ${t.x.toFixed(2)}), calc(var(--vh) * ${(t.y - t.push).toFixed(2)})) translate(-50%, -100%)`; if (css !== t.css) { t.css = css; t.el.style.transform = css; }
  }
}
