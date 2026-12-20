import { LL } from './i18n.js';
// 연결: PeerJS(WebRTC 직접 연결). 화면 기기가 방(Peer)을 열고, 폰은 QR 주소로 접속
// 신호 중계(처음 연결할 때만)는 PeerJS 공개 서버(0.peerjs.com). 테스트용: ?peer=host:port
// 폰 → 화면: 순서 상관없는 빠른 채널로 상태를 통째로 계속 보냄 (하나 빠져도 다음 것이 덮음)
/* global peerjs */

export const PREFIX = 'steerfone-';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function randomCode(n = 5) {
  let s = '';
  const a = crypto.getRandomValues(new Uint32Array(n));
  for (let i = 0; i < n; i++) s += ALPHA[a[i] % ALPHA.length];
  return s;
}

// (v0.140 사용자 "맵 선택하면 새로고침 돼서 QR 다시 찍는 것도 불편") 연결은 껍데기 페이지(play.html)가 잡고 있고, 맵·그래픽을 바꿀 때 다시 불러오는 건
//   안쪽 게임(iframe)뿐 → 폰은 끊긴 줄도 모름. 껍데기가 없는 곳(아이폰 화면 등)은 예전처럼 여기서 열고, 폰이 같은 방으로 저절로 다시 붙음
let kept = null;
if (typeof window !== 'undefined' && window.parent !== window) {
  try { for (let i = 0; i < 60 && window.parent.__netWait && !window.parent.__net; i++) await new Promise((r) => setTimeout(r, 50)); kept = window.parent.__net || null; } catch (e) { /* 다른 주소 안 */ }
}
export function displayNet() {
  if (!kept) return new DisplayNet();
  const net = kept;
  net.detach(); net.attach(() => performance.now());
  window.addEventListener('pagehide', () => { try { net.detach(); } catch (e) { /* */ } });
  return net;
}
export const netKept = () => !!kept;

export function peerOptions() {
  const q = new URLSearchParams(location.search).get('peer');
  if (!q) return { debug: 1 };
  const [host, port] = q.split(':');
  return { host, port: +port || 9000, path: '/', secure: false, debug: 1, config: { iceServers: [] } };
}

// 폰 상태 묶음: ['c', 순번, 핸들 각도(도), 플래그]
export const F_GAS = 1, F_BRAKE = 2, F_ZEROED = 4, F_FLAT = 8;
export const F_BTN = 16, F_LEFT = 32, F_RIGHT = 64, F_BOOST = 128, F_SIDE = 256; // (v0.066 버튼 운전: 버튼 모드 · ◀ · ▶ · 부스트 · 사이드)
export function packState(seq, s) {
  const f = (s.gas ? F_GAS : 0) | (s.brake ? F_BRAKE : 0) | (s.zeroed ? F_ZEROED : 0) | (s.flat ? F_FLAT : 0)
    | (s.btn ? F_BTN : 0) | (s.left ? F_LEFT : 0) | (s.right ? F_RIGHT : 0) | (s.boost ? F_BOOST : 0) | (s.side ? F_SIDE : 0);
  return ['c', seq, Math.round(s.angle * 10) / 10, f];
}
export function unpackState(d) {
  const f = d[3] | 0;
  return {
    seq: d[1], angle: +d[2] || 0,
    gas: !!(f & F_GAS), brake: !!(f & F_BRAKE), zeroed: !!(f & F_ZEROED), flat: !!(f & F_FLAT),
    btn: !!(f & F_BTN), left: !!(f & F_LEFT), right: !!(f & F_RIGHT), boost: !!(f & F_BOOST), side: !!(f & F_SIDE),
  };
}

// 폰 → 화면 단발 이벤트 (복귀 버튼 등): 빠른 채널이라 혹시 빠질까 봐 3번 보내고, 화면은 id로 한 번만 처리
export function makeEventSender(send) {
  let id = 0;
  return (ev) => {
    const msg = { t: 'ev', id: ++id, ...ev };
    send(msg);
    setTimeout(() => send(msg), 60);
    setTimeout(() => send(msg), 160);
  };
}

class Emitter {
  constructor() { this._h = {}; }
  on(ev, fn) { (this._h[ev] ||= []).push(fn); return this; }
  emit(ev, ...a) { for (const fn of this._h[ev] || []) fn(...a); }
}

// ---------- 화면 기기 쪽 ----------
export class DisplayNet extends Emitter {
  constructor() {
    super();
    this.peer = null;
    this.code = null;
    this.phones = new Map(); // slot → link (2인용 대비: slot 0 = 1P, 1 = 2P)
    this.clock = () => performance.now(); // (link.last의 시계 — 쓰는 게임 페이지 것)
  }
  // 게임 페이지가 떠남 · 새로 불러온 게임 페이지가 이어받음: 폰 연결만 남기고 옛 페이지 것은 모두 놓음
  detach() {
    this._h = {}; this.clock = () => performance.now();
    if (!this.peer) return;
    const keep = new Set([...this.phones.values()].map((l) => l.conn));
    for (const list of Object.values(this.peer.connections || {})) for (const c of [...list]) if (!keep.has(c)) try { c.close(); } catch (e) { /* */ }
  }
  attach(clock) { this.clock = clock; for (const l of this.phones.values()) l.last = clock(); }

  // prefer: 이 방 코드를 먼저 (그래픽을 바꿔 다시 불러왔을 때 핸들 폰이 같은 방으로 다시 붙게)
  //   tries: 그 코드로 몇 번까지 (폰이 기다리고 있으면 오래 — 코드가 바뀌면 QR을 다시 찍어야 함)
  async open(prefer = null, tries = 3) {
    if (this.peer && !this.peer.destroyed && this.code) { // (v0.140 껍데기가 잡고 있던 연결)
      await null;
      for (const [slot, link] of this.phones) this.emit('phone', slot, link);
      return this.code;
    }
    const n = prefer ? tries : 0;
    for (let i = 0; i < n + 6; i++) {
      const code = i < n ? prefer : randomCode();
      if (i > 0 && i < n) await new Promise((r) => setTimeout(r, 1200)); // 옛 방이 서버에서 풀릴 때까지
      try {
        await this._openPeer(PREFIX + code);
        this.code = code;
        return code;
      } catch (e) {
        if (e && e.type === 'unavailable-id') continue;
        throw e;
      }
    }
    throw new Error(LL('방 코드를 만들 수 없어요', "Couldn't create a room code"));
  }

  _openPeer(id) {
    return new Promise((resolve, reject) => {
      const p = new peerjs.Peer(id, peerOptions());
      let opened = false;
      p.on('open', () => { opened = true; this.peer = p; resolve(); });
      p.on('error', (e) => {
        if (!opened) { p.destroy(); reject(e); return; }
        this.emit('error', e);
      });
      p.on('disconnected', () => { setTimeout(() => { if (!p.destroyed && p.disconnected) p.reconnect(); }, 1000); });
      p.on('connection', (conn) => {
        const m = conn.metadata || {};
        if (m.role === 'phone') this._addPhone(conn, m);
        else if (m.role === 'racer') this.emit('racer', conn); // 온라인: 친구 게임 화면 (online.js)
        else conn.close();
      });
    });
  }

  phoneUrl(slot = 0) {
    const q = new URLSearchParams(location.search).get('peer');
    const u = new URL('phone.html', location.href);
    if (q) u.searchParams.set('peer', q);
    u.hash = `${PREFIX}${this.code}.${slot}`;
    return u.href;
  }

  // (v0.140) 같은 QR(1P)을 두 폰이 찍으면: 1P 자리에 다른 폰이 살아 있으면 새 폰은 2P로
  _slotFor(m) {
    if (m.slot === 1) return 1;
    const a = this.phones.get(0), live = (l) => l && l.open && this.clock() - l.last < 3000;
    return live(a) && m.id && a.id && a.id !== m.id && !live(this.phones.get(1)) ? 1 : 0;
  }
  // 다시 불러오기 전에 (껍데기가 없을 때): 폰에 알리고 방을 바로 비움 → 같은 코드로 다시 열 수 있음
  bye() { for (const s of this.phones.keys()) this.send(s, { t: 'bye' }); const p = this.peer; setTimeout(() => { try { p.destroy(); } catch (e) { /* */ } }, 60); }

  _addPhone(conn, m) {
    let slot = m.slot === 1 ? 1 : 0;
    const link = { id: m.id || null, slot, conn, state: null, seq: -1, rtt: 0, last: 0, open: false, evSeen: new Set() };
    conn.on('open', () => {
      slot = link.slot = this._slotFor(m);
      const old = this.phones.get(slot);
      if (old && old.conn !== conn) { clearInterval(old.timer); old.conn.close(); }
      link.open = true;
      link.last = this.clock();
      this.phones.set(slot, link);
      this.send(slot, { t: 'slot', slot });
      link.timer = setInterval(() => this.send(slot, { t: 'ping', t0: performance.now(), rtt: Math.round(link.rtt), slot }), 500);
      this.emit('phone', slot, link);
    });
    conn.on('data', (d) => {
      if (Array.isArray(d)) {
        if (d[0] !== 'c' || d[1] <= link.seq) return; // 늦게 도착한 옛 묶음은 버림
        link.seq = d[1];
        link.state = unpackState(d);
        link.last = this.clock();
        this.emit('input', slot, link.state);
        return;
      }
      if (d && d.t === 'pong') link.rtt = link.rtt ? link.rtt * 0.7 + (performance.now() - d.t0) * 0.3 : performance.now() - d.t0;
      else if (d && d.t === 'ev' && !link.evSeen.has(d.id)) {
        link.evSeen.add(d.id);
        this.emit('event', slot, d);
      }
    });
    const lost = () => {
      clearInterval(link.timer);
      if (this.phones.get(slot) === link) {
        this.phones.delete(slot);
        this.emit('phone-lost', slot);
      }
    };
    conn.on('close', lost);
    conn.on('error', lost);
  }

  send(slot, msg) {
    const l = this.phones.get(slot);
    if (l && l.open) try { l.conn.send(msg); } catch (e) { /* 끊김 */ }
  }
}

// ---------- 폰 쪽 ----------
export class PhoneNet extends Emitter {
  constructor(hostId, slot, id = null) {
    super();
    this.id = id; // 이 폰 (같은 QR을 찍은 다른 폰과 가리기)
    this.hostId = hostId;
    this.slot = slot;
    this.conn = null;
    this.peer = null;
    this.open = false;
  }

  start() {
    this.peer = new peerjs.Peer(peerOptions());
    // (v0.140) 화면이 5초 넘게 조용하면 끊긴 걸로 보고 다시 붙음 (브라우저가 끊김을 늦게 알려 줄 때)
    setInterval(() => { if (this.open && performance.now() - this.lastPing > 5000) this._drop(); }, 1000);
    this.peer.on('open', () => this._connect());
    this.peer.on('error', (e) => {
      // 한 번 붙었던 화면이 사라졌으면(그래픽을 바꿔 다시 불러오는 중 등) 40초 동안 계속 다시 붙어 봄
      const again = this.lastOpen && performance.now() - this.lastOpen < 600000; // (10분: 화면을 새로고침해도 같은 방으로 — v0.140)
      this.emit('status', e.type === 'peer-unavailable' && !again ? LL('게임 화면을 찾을 수 없어요. QR을 다시 찍어 주세요', "Can't find the game screen. Please scan the QR again") : e.type === 'peer-unavailable' ? LL('게임 화면 다시 찾는 중…', 'Looking for the game screen again…') : LL(`연결 오류 (${e.type || e})`, `Connection error (${e.type || e})`));
      if (e.type !== 'peer-unavailable' || again) setTimeout(() => this._retry(), again ? 1200 : 2000);
    });
    this.peer.on('disconnected', () => { setTimeout(() => { if (!this.peer.destroyed && this.peer.disconnected) this.peer.reconnect(); }, 1000); });
  }

  _drop() { const c = this.conn; if (!c || !this.open) return; this._closed(c); try { c.close(); } catch (e) { /* */ } }
  _closed(c) {
    if (this.conn !== c || !this.open) return;
    this.open = false;
    this.lastOpen = performance.now();
    this.emit('close');
    setTimeout(() => this._retry(), 600);
  }

  _retry() {
    if (this.open) return;
    if (this.peer.disconnected) this.peer.reconnect();
    else this._connect();
  }

  _connect() {
    this.emit('status', LL('연결 중…', 'Connecting…'));
    const c = this.peer.connect(this.hostId, {
      reliable: false, serialization: 'json', metadata: { role: 'phone', slot: this.slot, id: this.id },
    });
    this.conn = c;
    c.on('open', () => { if (this.conn !== c) return; this.open = true; this.lastOpen = this.lastPing = performance.now(); this.emit('open'); });
    c.on('data', (d) => {
      if (d && d.t === 'bye') { this._drop(); return; }
      if (d && d.slot !== undefined && d.slot !== this.slot) { this.slot = d.slot; this.emit('slot', d.slot); } // (내 자리: 게임 화면이 정함)
      if (d && d.t === 'slot') return;
      if (d && d.t === 'ping') { this.lastPing = performance.now(); this.send({ t: 'pong', t0: d.t0 }); this.emit('ping', d); return; }
      this.emit('msg', d);
    });
    c.on('close', () => this._closed(c));
  }

  send(d) {
    if (this.open) try { this.conn.send(d); } catch (e) { /* 끊김 */ }
  }
}
