// 온라인 (v0.033, 사용자 결정: 친구끼리 방 코드로 · 한 방에 4명까지 · 빈자리 AI는 방장이 고름 · 사람 차끼리도 부딪힘)
// 방장 = 방 코드를 알려 주는 게임 화면 (폰 연결에 쓰는 그 PeerJS 방 그대로). 친구 게임 화면이 그 코드로 붙음
// 방장이 가운데서 전해 줌: 친구마다 자기 차 상태를 방장에게 보내고(초당 30번), 방장은 다른 사람·AI 차를 모아 친구마다 보냄
// 내 차는 늘 내 기기가 물리로 몰고, 남의 차는 받은 상태 + 그 사이엔 받은 속도로 앞으로 밀어 줌(부딪히면 내 차만 튕김 — 상대도 자기 쪽에서 똑같이)
/* global peerjs */
import { PREFIX, peerOptions, Relay, RelayConn, RELAY, randomCode } from './net.js';
import { seatFor } from './modes.js';

export const MAX_PLAYERS = 4;
import { carried, carriedStep } from './ult/classic.js'; // (필살기: 로봇에게 들려 던져짐)
import { ultEnd } from './ult/ult.js';
import { towStep } from './sled/tow.js';
import { ko } from './ko.js';
import { cleanName } from './names.js';
export const KINDS = ['sport', 'classic', 'horse', 'runner', 'rc', 'sled', 'bike', 'bit']; // 탈것 (v0.095 말)
const COLORS = 6; // 색 수 (scene.js LIVERIES)
const RATE = 1 / 30; // 상태 보내는 간격 (초)
const FLIP_T = 0.85, FLIP_FAST = 0.45; // 남의 오토바이가 한 바퀴 도는 초 (보내는 쪽은 0.6~1초) · 두세 바퀴 돌 때 (v0.163)

class Emitter {
  constructor() { this._h = {}; }
  on(ev, fn) { (this._h[ev] ||= []).push(fn); return this; }
  emit(ev, ...a) { for (const fn of this._h[ev] || []) fn(...a); }
}

// ---------- 차 상태 묶음 (배열: 짧게) ----------
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
export function packCar(c, race) {
  const rc = race && race.racer(c);
  return [r2(c.x), r2(c.y), r2(c.z), r3(c.heading), r3(c.pitch), r3(c.roll || 0), r2(c.u), r2(c.v), r3(c.r), r3(c.delta), c.gear, Math.round(c.rpm),
    (c.out ? 1 : 0) | (c.safeT > 0 ? 2 : 0) | (c.out && c.out.upright ? 4 : 0) | (c.boost && c.boost.on ? 8 : 0) | (c.penT > 0 ? 16 : 0) | (c.robotOn ? 32 : 0) | (c.down ? 64 : 0) | (c.air ? 128 : 0) | (c.big ? 256 : 0) | (c.glitch ? 512 : 0) | (c.ride ? 1024 : 0) | (c.high > 0.95 ? 2048 : 0) | (c.sky > 0.02 ? 4096 : 0) | (c.flip > 0 ? 8192 : 0) | (c.flip > 0 && c.flipG > 1 ? 16384 : 0) | (c.burnT > 0 ? 32768 : 0) | (c.coldK < 0.98 && !c.rush ? 65536 : 0), rc ? rc.cross : 0, rc && rc.finish !== null ? r3(rc.finish) : -1, // (v0.040 4 = 맵 밖을 바로 서서 달림 · v0.048 8 = 부스트 · v0.051 16 = 부정 출발 엔진 고장)
    c.dmg ? Math.round(c.dmg.hp * 10) / 10 : 100, c.dmg && c.dmg.dead ? 1 : 0, // v0.034 내구도·부서짐
    Math.round((c.inGas || 0) * 10) / 10, Math.round((c.inBrk || 0) * 10) / 10, // v0.036 페달 (관전 화면·엔진 소리)
    rc ? rc.back : 0, // (v0.221 출발선을 거꾸로 넘어가 있음 — js/race.js)
    c.ult ? Math.round(c.ult.t * 10) / 10 : 0]; // (필살기를 쓰는 남은 초)
}
// 받은 상태를 남의 차(대리)에 넣음. lag = 보낸 뒤 지난 시간 추정(초) — 그만큼 앞으로 밀어 둠
export function applyCar(c, a, lag = 0.05) {
  const t = c.net || (c.net = {});
  const ch = Math.cos(a[3]), sh = Math.sin(a[3]);
  t.x = a[0] + (a[6] * ch - a[7] * sh) * lag; t.y = a[1] + (a[6] * sh + a[7] * ch) * lag; t.z = a[2];
  t.heading = a[3] + a[8] * lag; t.pitch = a[4]; t.roll = a[5];
  c.u = a[6]; c.v = a[7]; c.r = a[8]; c.delta = a[9]; c.gear = a[10]; c.rpm = a[11];
  c.safeT = a[12] & 2 ? 0.3 : 0; // (v0.110 막 다시 나온 차: 안 부딪힘·깜빡임)
  c.boostOn = !!(a[12] & 8); // (v0.048 남의 차 부스트 불꽃)
  c.penOn = !!(a[12] & 16); // (v0.051 남의 차 부정 출발 연기)
  c.robotOn = !!(a[12] & 32); // (v0.081 남의 클래식 로봇 — 그림, 밟기)
  c.downOn = !!(a[12] & 64); c.airOn = !!(a[12] & 128); // (v0.095 남의 말: 쓰러짐·공중)
  c.bigOn = !!(a[12] & 256); c.rideOn = !!(a[12] & 1024); c.high = a[12] & 2048 ? 1 : 0; c.skyOn = !!(a[12] & 4096); c.flipOn = !!(a[12] & 8192); c.flipFast = !!(a[12] & 16384); c.glOn = !!(a[12] & 512); // (v0.162 flipOn 남의 오토바이가 공중 회전 중) (v0.135 남의 RC카가 거대해짐 · v0.133 얻어 탐·러너스 하이)
  c.out = a[12] & 1 ? (c.out || { t: 0 }) : null;
  if (c.out) c.out.upright = !!(a[12] & 4);
  t.cross = a[13]; t.finish = a[14] >= 0 ? a[14] : null;
  if (c.dmg && a.length > 16) { c.dmg.setHp(a[15]); if (a[16] && !c.dmg.dead && !(performance.now() - (c.dmg.liveT || 0) < 500)) c.dmg.apply(['x']); } // (v0.188 새 차로 나온 직후 늦게 온 '부서짐'은 버림)
  if (a.length > 18) { c.inGas = a[17]; c.inBrk = a[18]; }
  t.back = a[19] || 0;
  c.coldOn = !!(a[12] & 65536); // (v0.238 '잔상'에 걸림: 그 차를 모는 기기가 정함)
  c.burnOn = !!(a[12] & 32768); if (c.ult) { const U = c.ult, left = a[20] || 0; if (left > 0.3 && !(U.t > 0)) { U.n++; U.k = c.kind; U.t = left; } else if (U.t > 0) { if (left > 0) U.t = left; else ultEnd(c); } } // (남의 필살기 · v0.235 끝났다는 소식이면 이 기기에서도 제대로 끝냄 — 예전엔 쓰던 상태가 남아서 그 뒤로 그 차를 못 던지고, 마라토너였으면 모두가 조금씩 느린 채였음)
  // 너무 멀면(복귀·처음) 바로 옮김
  if (!t.seen || (Math.hypot(t.x - c.x, t.y - c.y) > 8 && !carried(c))) { c.x = t.x; c.y = t.y; c.z = t.z; c.heading = t.heading; c.pitch = t.pitch; c.roll = t.roll; }
  t.seen = true;
}
// 물리 스텝마다 남의 차: 받은 속도로 앞으로 + 받은 자리로 조금씩 당김 (부딪혀 밀려도 곧 제자리로)
export function proxyStep(c, dt, track) {
  const t = c.net;
  if (!t || !t.seen) return;
  if (c.passT > 0) c.passT = Math.max(0, c.passT - dt); // (v0.235 예전엔 안 줄어서, 필살기를 쓰거나 던져진 뒤로 그 차와 영영 안 부딪혔음)
  if (carried(c)) { c.tow = null; carriedStep(c, dt, track); return; } // (필살기: 던져지는 동안은 이 기기에서 셈)
  const ch = Math.cos(c.heading), sh = Math.sin(c.heading);
  const vt = dt * (c.slowK ?? 1); // (필살기 '잔상': 남의 차도 느려진 만큼만 나아감)
  c.x += (c.u * ch - c.v * sh) * vt; c.y += (c.u * sh + c.v * ch) * vt; c.heading += c.r * vt;
  const th = Math.cos(t.heading), ts = Math.sin(t.heading);
  t.x += (c.u * th - c.v * ts) * vt; t.y += (c.u * ts + c.v * th) * vt; t.heading += c.r * vt;
  const k = 1 - Math.exp(-dt * 8);
  if (c.kind === 'bike') c.flip = !c.flipOn ? 0 : c.flipFast ? (c.flip || 0) + (dt / FLIP_FAST) * 2 * Math.PI : Math.min(2 * Math.PI, (c.flip || 0) + (dt / FLIP_T) * 2 * Math.PI); // (v0.162 공중 회전: 도는 중이라는 표시만 받아 이 기기에서 돌림 — 남은 만큼은 js/bike/bike.js가 마저)
  if (c.kind === 'sled') c.skyK = (c.skyK || 0) + ((c.skyOn ? 1 : 0) - (c.skyK || 0)) * k; // (v0.142)
  c.x += (t.x - c.x) * k; c.y += (t.y - c.y) * k; c.z += (t.z - c.z) * k;
  let dh = t.heading - c.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  let dr = (t.roll || 0) - (c.roll || 0); dr -= Math.round(dr / (2 * Math.PI)) * 2 * Math.PI; // (v0.038 구르는 차: 한 바퀴 넘어가도 짧은 쪽으로)
  if (c.out && (Math.abs(dr) > 1.2 || Math.abs(dh) > 1.2)) { c.heading = t.heading; c.pitch = t.pitch; c.roll = t.roll; }
  else { c.heading += dh * k; c.pitch += (t.pitch - c.pitch) * k; c.roll = (c.roll || 0) + dr * k; }
  if (track && !c.out) {
    const q = track.closest(c.x, c.y, c.hint, c.z, c._qs || (c._qs = {}));
    c.hint = q.i; c.trackD = q.d; c.trackS = q.s;
  }
  c.hit = 0; c.railHit = null;
  if (c.kind === 'sled') towStep(c, dt, track, false); // (v0.149 남의 썰매: 받은 루돌프 움직임으로 줄·썰매를 이 기기에서 셈 — 그림만)
}

// ---------- 방 ----------
// 방장: DisplayNet의 Peer에 'racer'로 들어오는 연결을 받음. 친구: 자기 Peer로 방장에게 붙음
// (v0.184 사용자 "온라인 코드 입력했는데 방 연결이 안됨") 방장·친구 화면이 서로 바로 닿지 못하는 망(LTE·5G, 안드로이드 크롬 '근처 기기' 권한, 공유기)이면
//   WebRTC 직접 연결이 안 열려서 '방을 찾을 수 없어요'로 끝났음. 폰 핸들(v0.168)처럼 3초 안에 안 열리면 공개 MQTT 중계로도 붙음.
//   친구는 방 코드만 알아서, 주제·열쇠는 방 코드 + ROOM_KEY로 만듦 (폰 핸들 중계와 다른 주제)
export const ROOM_KEY = 'online';
const CALM = 30000; // ms
const okId = (s) => typeof s === 'string' && /^[A-Z0-9]{4,12}$/.test(s);
// (v0.188) 방장이 거절한 까닭을 친구 기기의 말로 (예전엔 방장 기기 말 그대로 — 한국어 방장에 영어 친구면 한국어가 뜸)
const DENY = {
  closed: () => ko('방이 아니에요 (방장이 방을 닫았어요)'), map: () => ko('맵이 달라요'), racing: () => ko('레이스 중이에요. 끝나면 다시 들어와 주세요'), full: () => ko('방이 꽉 찼어요 (4명)'),
  ver: (d) => ko`게임 버전이 달라요 (방장 v${d.a}, 내 v${d.b}). 둘 다 새로고침해 주세요`,
};
const denyText = (d) => (DENY[d.k] ? DENY[d.k](d) : d.why);
const vec2 = (v) => [0, 1].map((k) => Math.round(Math.max(-99, Math.min(99, +v[k] || 0)) * 10) / 10);
export class Online extends Emitter {
  constructor(net, version, map = 'coast') {
    super();
    this.net = net;
    this.ver = version;
    this.map = map; // (v0.044) 맵: 방장과 같아야 들어감 (다르면 친구 쪽이 방장 맵으로 바꿔 다시 들어옴)
    this.role = null; // 'host' | 'guest' | null
    this.slot = 0; // 내 자리 (방장 0)
    this.players = []; // [{ slot, car, color, name, ready }] — ready: (v0.249) 준비 완료한 친구 1 (방장이 적어 둠, 방장 자리에는 없음) · name: 적은 이름 (v0.239, 없으면 '') · car: 그 사람이 고른 차 (v0.080), color: 색 번호 (v0.103, 방장이 안 겹치게 정함)
    this.car = 'sport'; this.color = 0; this.name = ''; // 내가 고른 차·바라는 색·내 이름 (main.js가 넣음)
    this.set = { laps: 2, ai: true, level: 'normal', rule: 'race', gpn: 3 }; // 방장이 정함 (v0.148 rule·gpn: 방식·그랑프리 맵 수)
    this.seats = {}; // (v0.148) 방장: 친구 peer → 자리 (그랑프리로 맵이 바뀌어 다시 들어와도 같은 자리)
    this.links = new Map(); // 방장: slot → { ctl, st, rtt, miss 소식 없는 초, map }
    this.host = null; // 친구: { ctl, st, rtt }
    this.calm = 0; // (v0.202) 이때까지는 소식이 없어도 안 끊음 (다들 맵을 갈아 끼우는 중 — 느린 기기는 만드는 동안 몇 초씩 멈춤)
    this.seq = 0;
    this.sendT = 0;
    this.mkRelay = (code, key, me) => (typeof window !== 'undefined' ? new Relay(code, key, me) : null); // (v0.184 시험에선 바꿔 끼움)
    this.hrl = null; this.grl = null; // 중계: 방장이 듣는 것 · 친구가 쓰는 것
    net.on('racer', (conn) => this._incoming(conn));
  }

  get inRoom() { return this.role !== null; }
  // (v0.202) 맵을 바꿔도 방은 그대로: 친구는 새 맵을 다 만들면 알리고(sayReady), 방장은 다들 됐는지 봄(ready)
  ready(map) { return [...this.links.values()].every((l) => l.map === map); }
  unready() { for (const l of this.links.values()) l.map = ''; } // (v0.208 출발할 때마다 새로 물어봄 — 방식 설명을 보고 나서 답함)
  sayReady(map) { if (this.role === 'guest' && this.host) this._send(this.host.ctl, { t: 'ready', map }); }
  // (v0.249 사용자 "온라인 다른 사람 준비완료 다 해야 가능하게하고 준비완료 표시 뜨게하고") 친구는 탈것을 고르고 '준비 완료'(sayGo). waiting: 아직 준비 안 한 친구들의 자리 (모두 준비해야 출발 — js/main.js)
  //   askPick (v0.220): 방장이 고르러 들어갔을 때 준비 안 한 친구들 화면에도 탈것 고르기를 띄움. slot: 그동안 새로 들어온 그 친구에게만 · wait: 방장은 다 고르고 기다리는 중이라고 알림
  //   한 판이 시작되면 모두 다시 '준비 전' (start)
  askPick(slot = null, wait = 0) { for (const sl of this.waiting) if (slot === null || sl === slot) this._send(this.links.get(sl).ctl, { t: 'pick', wait }); }
  sayGo(on) { this.toHost({ t: 'rdy', on: on ? 1 : 0 }); }
  get waiting() { return this.players.filter((p) => !p.ready && this.links.has(p.slot)).map((p) => p.slot).sort(); }
  get amReady() { const p = this.players.find((x) => x.slot === this.slot); return !!(p && p.ready); }
  // (v0.103 사용자 결정 '먼저 고른 사람 색') 다른 사람이 쓰는 색 { 색 번호: 자리 }, 지금 내 색 (방에 들어와 있으면 방장이 정한 것)
  takenColors(slot = this.slot) { const o = {}; for (const p of this.players) if (p.slot !== slot) o[p.color] = p.slot; return o; }
  get myColor() { const p = this.players.find((x) => x.slot === this.slot); return p ? p.color : this.color; }
  // 방장: 바라는 색이 비어 있으면 그것, 아니면 keep(지금 색) 또는 비어 있는 첫 색
  _colorFor(want, slot, keep = null) { const t = this.takenColors(slot), ok = (c) => Number.isInteger(c) && c >= 0 && c < COLORS && !(c in t); return ok(want) ? want : keep !== null ? keep : [...Array(COLORS).keys()].find(ok); }
  get code() { return this.role === 'guest' ? this.hostCode : this.net.code; }

  // 방 만들기: 내 방 코드 그대로 (친구는 이 코드로 들어옴)
  //   set: 방장이 지금 골라 둔 바퀴·AI 실력·방식… (v0.220 예전엔 방을 만들기 전에 고른 것이 방에 안 실려서, 친구 화면엔 처음 값(2바퀴·보통)이 보이다가 출발하면 바뀌었음)
  create(set = {}) {
    this.leave(true);
    Object.assign(this.set, set);
    this.seats = {};
    this.role = 'host';
    this.slot = 0;
    this.players = [{ slot: 0, car: this.car, color: this.color, name: cleanName(this.name) }];
    this._hostRelay();
    this._roomChanged();
  }

  // (v0.184) 방장: 중계로 오는 친구도 받음 (방에 있는 동안 계속 들음)
  _hostRelay() {
    const code = this.net.code;
    if (!okId(code) || this.hrl) return;
    const rl = this.hrl = this.mkRelay(code, ROOM_KEY, 'd'), rc = new Map(); // 친구 번호 → { n, ctl, st }
    if (!rl) return;
    rl.on('down', (via) => { for (const g of rc.values()) if (g.ctl.via === via) g.ctl.close(false); });
    rl.on('msg', (from, kind, body, via) => {
      if (!okId(from) || this.hrl !== rl) return;
      let g = rc.get(from);
      if (kind === 'h' && body && okId(body.n)) {
        if (g && g.ctl.open && g.n === body.n) { rl.send(from, 'H', body.n, via); return; }
        if (g) g.ctl.close(false);
        const m = body.meta && typeof body.meta === 'object' ? body.meta : {};
        const ctl = new RelayConn(rl, from, via, { ver: m.ver, map: m.map, car: m.car, color: m.color, name: m.name, role: 'racer', ch: 'ctl' }), st = new RelayConn(rl, from, via, { role: 'racer', ch: 'st' });
        st.k = 's'; ctl.peer = st.peer = PREFIX + from; // (자리: 바로 붙었을 때와 같은 이름)
        g = { n: body.n, ctl, st }; rc.set(from, g);
        ctl.on('close', () => { if (rc.get(from) === g) rc.delete(from); st.close(false); });
        rl.send(from, 'H', body.n, via); // (답을 먼저 — 친구가 열린 다음에 방 알림을 받게)
        this._incoming(ctl); this._incoming(st);
        ctl.start(); st.start();
      } else if (!g) return;
      else if (kind === 'm') g.ctl.got(body, via);
      else if (kind === 's') g.st.got(body, via);
      else if (kind === 'x') g.ctl.close(false);
    });
  }

  // 방장 쪽: 친구 연결 (ctl = 순서 지키는 채널, st = 빠른 채널)
  _incoming(conn) {
    const m = conn.metadata || {};
    if (this.role !== 'host') { conn.on('open', () => { conn.send({ t: 'deny', k: 'closed', why: ko('방이 아니에요 (방장이 방을 닫았어요)') }); setTimeout(() => conn.close(), 300); }); return; }
    if (m.ch === 'st') {
      const attach = () => { const L = [...this.links.values()].find((l) => l.peer === conn.peer); if (L) L.st = conn; return L; };
      conn.on('open', attach);
      conn.on('data', (d) => {
        const L = [...this.links.values()].find((l) => l.peer === conn.peer) || null;
        if (L && L.st !== conn) L.st = conn;
        if (!L || !Array.isArray(d) || d[0] !== 's' || d[1] <= L.seq) return;
        L.seq = d[1]; L.miss = 0;
        this.emit('state', L.slot, d[2], L.rtt / 2000 + RATE);
      });
      return;
    }
    conn.on('open', () => {
      if (m.ver !== this.ver) { conn.send({ t: 'deny', k: 'ver', a: this.ver, b: m.ver, why: ko`게임 버전이 달라요 (방장 v${this.ver}, 내 v${m.ver}). 둘 다 새로고침해 주세요` }); setTimeout(() => conn.close(), 300); return; }
      if ((m.map || 'coast') !== this.map) { conn.send({ t: 'deny', k: 'map', why: ko('맵이 달라요'), map: this.map }); setTimeout(() => conn.close(), 300); return; }
      if (this.racing) { conn.send({ t: 'deny', k: 'racing', why: ko('레이스 중이에요. 끝나면 다시 들어와 주세요') }); setTimeout(() => conn.close(), 300); return; }
      // (v0.188 같은 친구가 중계로 먼저 붙고 곧바로 직접 연결도 열리면, 옛 자리를 먼저 닫음 — 안 그러면 없는 차가 한 대 더 생기고 친구 자리도 바뀜)
      for (const L0 of [...this.links.values()]) if (L0.peer === conn.peer && L0.ctl !== conn) try { L0.ctl.close(); } catch (e) { /* */ }
      const slot = seatFor(this.seats, conn.peer, new Set(this.players.map((p) => p.slot)), MAX_PLAYERS);
      if (slot >= MAX_PLAYERS) { conn.send({ t: 'deny', k: 'full', why: ko('방이 꽉 찼어요 (4명)') }); setTimeout(() => conn.close(), 300); return; }
      const L = { slot, peer: conn.peer, map: this.map, ctl: conn, st: null, rtt: 80, miss: 0, seq: -1 };
      this.links.set(slot, L);
      this.seats[conn.peer] = slot;
      this.players.push({ slot, car: KINDS.includes(m.car) ? m.car : 'sport', color: this._colorFor(m.color, slot), name: cleanName(m.name) });
      L.timer = setInterval(() => {
        // 창을 그냥 닫으면 연결 끊김 알림이 한참 늦게 와서: 6초 동안 아무 소식 없으면 나간 걸로 (v0.202 1초마다 셈 — 내 화면이 멈춰 있던 동안은 안 셈)
        if (++L.miss > 6 && performance.now() > this.calm) { try { L.ctl.close(); } catch (e) { /* */ } lost(); return; }
        this._send(L.ctl, { t: 'ping', t0: performance.now() });
      }, 1000);
      this._roomChanged();
      this.emit('joined', slot);
    });
    conn.on('data', (d) => {
      const L = [...this.links.values()].find((l) => l.ctl === conn);
      if (!L || !d) return;
      L.miss = 0;
      if (d.t === 'pong') L.rtt = L.rtt * 0.7 + (performance.now() - d.t0) * 0.3;
      else if (d.t === 'ping') this._send(conn, { t: 'pong', t0: d.t0 });
      else if (d.t === 'fin') this.emit('fin', L.slot, d);
      else if (d.t === 'stats') this.emit('stats', L.slot, d.s); // (v0.047 점수 합산: 친구 차 기록)
      else if (d.t === 'bye') lost();
      else if (d.t === 'ready') L.map = d.map; // (v0.202)
      else if (d.t === 'rdy') { const p = this.players.find((x) => x.slot === L.slot), on = d.on ? 1 : 0; if (p && !this.racing && (p.ready || 0) !== on) { p.ready = on; this._roomChanged(); this.emit('rdy', L.slot, !!on); } } // (v0.249)
      else if (d.t === 'car') { const p = this.players.find((x) => x.slot === L.slot); if (p) { p.car = KINDS.includes(d.car) ? d.car : 'sport'; p.color = this._colorFor(d.color, p.slot, p.color); this._roomChanged(); } } // (v0.080 친구가 차를 바꿈 · v0.103 색)
      else if (d.t === 'name') { const p = this.players.find((x) => x.slot === L.slot), n = cleanName(d.name); if (p && p.name !== n) { p.name = n; this._roomChanged(); } } // (v0.239 친구가 이름을 고침)
      else if (d.t === 'swap' && d.a === `p${L.slot}` && typeof d.b === 'string') { // (v0.150 친구 마라토너의 자리 뺏기: 받고, 다른 친구들에게 전함)
        const m = { t: 'swap', a: d.a, b: d.b, on: d.on ? 1 : 0 };
        this.emit('ctl', m);
        for (const L2 of this.links.values()) if (L2 !== L) this._send(L2.ctl, m);
      }
      else if (d.t === 'kick' && d.a === `p${L.slot}` && typeof d.b === 'string') { // (오토바이 발차기: 받고, 다른 친구들에게 전함)
        const m = { t: 'kick', a: d.a, b: d.b, s: d.s < 0 ? -1 : 1 };
        this.emit('ctl', m);
        for (const L2 of this.links.values()) if (L2 !== L) this._send(L2.ctl, m);
      }
      else if (d.t === 'throw' && d.a === `p${L.slot}` && typeof d.b === 'string') { // (필살기: 친구 로봇이 앞차를 움켜쥠 — 받고, 다른 친구들에게 전함)
        const m = { t: 'throw', a: d.a, b: d.b, j: d.j ? 1 : 0 };
        this.emit('ctl', m);
        for (const L2 of this.links.values()) if (L2 !== L) this._send(L2.ctl, m);
      }
      else if (d.t === 'arm' && d.a === `p${L.slot}` && typeof d.b === 'string') { // (v0.245 클래식 '로봇 팔': 받고, 다른 친구들에게 전함)
        const m = { t: 'arm', a: d.a, b: d.b };
        this.emit('ctl', m);
        for (const L2 of this.links.values()) if (L2 !== L) this._send(L2.ctl, m);
      }
      else if (d.t === 'own' && d.a === `p${L.slot}` && typeof d.b === 'string' && Array.isArray(d.v)) { // (v0.160 친구 차가 RC카 조종하는 사람을 침)
        const m = { t: 'own', a: d.a, b: d.b, v: vec2(d.v) };
        this.emit('ctl', m);
        for (const L2 of this.links.values()) if (L2 !== L) this._send(L2.ctl, m);
      }
      else if (d.t === 'dmg' && Array.isArray(d.e)) { // 친구 차 손상 (v0.034): 받고, 다른 친구들에게 전함
        const m = { t: 'dmg', id: `p${L.slot}`, e: d.e };
        this.emit('dmg', m.id, m.e);
        for (const L2 of this.links.values()) if (L2 !== L) this._send(L2.ctl, m);
      }
    });
    const lost = () => {
      const L = [...this.links.values()].find((l) => l.ctl === conn);
      if (!L) return;
      clearInterval(L.timer);
      this.links.delete(L.slot);
      this.players = this.players.filter((p) => p.slot !== L.slot);
      this._roomChanged();
      this.emit('left', L.slot);
    };
    conn.on('close', lost);
    conn.on('error', lost);
  }

  // 친구 쪽: 코드로 들어가기 (v0.184: 바로 붙어 보고, 3초 안에 안 열리면 중계로도 — 먼저 열린 쪽을 씀)
  join(code) {
    code = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) return Promise.reject(new Error(ko('방 코드를 확인해 주세요')));
    if (code === this.net.code) return Promise.reject(new Error(ko('내 방 코드예요. 친구의 코드를 넣어 주세요')));
    if (this._abortJoin) this._abortJoin(); // (v0.188 앞서 기다리던 들어가기는 끝냄 — 늦게 답이 와서 방장이 친구로 바뀌던 것)
    this.leave(true);
    const peer = this.net.peer, direct = !!(peer && !peer.destroyed && peer.open); // (연결 서버가 안 열렸으면 중계로만)
    const meta = { role: 'racer', ch: 'ctl', ver: this.ver, map: this.map, car: this.car, color: this.color, name: cleanName(this.name) };
    return new Promise((resolve, reject) => {
      let done = false, used = null, rl = null, hT = 0, st0 = null;
      const tries = [];
      const off = () => { clearInterval(timer); clearTimeout(rT); clearInterval(hT); if (direct) try { (peer.off || peer.removeListener).call(peer, 'error', onErr); } catch (e) { /* */ } };
      const fail = (why, map = null) => {
        if (done) return;
        done = true; off();
        if (this._abortJoin === abort) this._abortJoin = null;
        for (const c of tries) try { c.close(); } catch (e) { /* */ }
        if (st0) try { st0.close(); } catch (e) { /* */ } // (v0.188 못 들어간 시도의 차 상태 길도 닫음)
        if (used && this.host && this.host.ctl === used) { clearInterval(this.pingTimer); this.host = null; }
        if (rl && this.grl === rl) { this.grl = null; setTimeout(() => rl.stop(), 300); }
        const err = new Error(why || ko('방에 들어갈 수 없어요')); if (why === null) err.cancel = true; if (map) err.map = map; reject(err);
      };
      const abort = () => fail(null);
      this._abortJoin = abort;
      // 12초 기다려도 답이 없으면 못 찾음. (v0.089) 화면이 멈추지 않은 시간만 셈 (0.5초마다 하나씩 — 멈춘 동안 밀린 건 한 번만 옴):
      // 방장 맵으로 바꿔 다시 불러온 직후엔 맵을 만드느라 기기가 몇 초씩 멈춰서, 방장 답이 오기 전에 시간이 지나 '방을 찾을 수 없어요'가 뜨던 것
      let left = 12 / 0.5;
      const timer = setInterval(() => { if (--left <= 0) fail(ko('방을 찾을 수 없어요. 코드를 확인해 주세요')); }, 500);
      const use = (ctl, mkSt) => {
        tries.push(ctl);
        ctl.on('open', () => {
          if (used || done) { if (used !== ctl) try { ctl.close(); } catch (e) { /* */ } return; }
          used = ctl;
          for (const c of tries) if (c !== ctl) try { c.close(); } catch (e) { /* */ }
          clearTimeout(rT);
          if (!ctl.relay && rl) { clearInterval(hT); if (this.grl === rl) this.grl = null; rl.stop(); rl = null; }
          const st = st0 = mkSt();
          this.host = { ctl, st, rtt: 80 };
          this.hostMiss = 0;
          this.hostCode = code;
          st.on('data', (d) => {
            if (this.host && this.host.st === st && Array.isArray(d) && d[0] === 'w' && d[1] > (this.hostSeq ?? -1)) { this.hostSeq = d[1]; this.hostLast = performance.now(); this.emit('world', d[2], this.host.rtt / 2000 + RATE); }
          });
          // (v0.188 방장 소식이 10초 없으면 끊긴 것으로 — 방장 탭이 꺼지면 중계로 붙은 친구가 끝없이 기다리던 것)
          this.pingTimer = setInterval(() => {
            if (++this.hostMiss > 10 && performance.now() > this.calm) { try { if (ctl.relay) ctl.close(false); else ctl.close(); } catch (e) { /* */ } closed(); return; }
            this._send(ctl, { t: 'ping', t0: performance.now() });
          }, 1000);
        });
        ctl.on('data', (d) => {
          if (used !== ctl || !d || !this.host || this.host.ctl !== ctl) return; // (나간 뒤 늦게 온 것은 버림)
          this.hostMiss = 0; if (d.t === 'map') this.calm = performance.now() + CALM;
          if (d.t === 'deny') { fail(denyText(d), d.map || null); return; } // (v0.188 내 기기 말로)
          if (d.t === 'room') {
            if (!done) { done = true; off(); if (this._abortJoin === abort) this._abortJoin = null; this.role = 'guest'; resolve(); }
            this.slot = d.you; this.players = d.players; this.set = d.set;
            this.emit('room');
          } else if (d.t === 'ping') this._send(ctl, { t: 'pong', t0: d.t0 });
          else if (d.t === 'pong') this.host.rtt = this.host.rtt * 0.7 + (performance.now() - d.t0) * 0.3;
          else this.emit('ctl', d);
        });
        const closed = () => {
          if (used !== ctl) { if (!used && !done) { if (ctl.relay) fail(ko('방에 들어갈 수 없어요')); else goRelay(); } return; } // (바로 붙기가 닫힘 → 중계로)
          if (!done) { fail(ko('방에 들어갈 수 없어요')); return; }
          if (this.role !== 'guest' || !this.host || this.host.ctl !== ctl) return;
          this._reset();
          this.emit('closed', ko('방장과 연결이 끊겼어요'));
        };
        ctl.on('close', closed);
        ctl.on('error', closed);
      };
      const goRelay = () => {
        if (done || used || rl) return;
        clearTimeout(rT);
        const me = okId(this.net.code) ? this.net.code : randomCode(8), n = randomCode(6);
        rl = this.grl = this.mkRelay(code, ROOM_KEY, me);
        if (!rl) return;
        const ctl = new RelayConn(rl, 'd', null, meta), st = new RelayConn(rl, 'd', null, { role: 'racer', ch: 'st' });
        st.k = 's';
        const call = (via) => { if (!ctl.open) rl.send('d', 'h', { n, meta }, via); };
        hT = setInterval(() => call(null), RELAY.hello);
        rl.on('up', (via) => call(via));
        rl.on('down', (via) => { if (ctl.open && ctl.via === via) ctl.close(false); });
        rl.on('msg', (from, kind, body, via) => {
          if (from !== 'd') return;
          if (kind === 'H' && body === n && !ctl.open) { clearInterval(hT); if (done || used) return; ctl.via = st.via = via; rl.only(new Set([via])); ctl.start(); }
          else if (kind === 'm') ctl.got(body, via);
          else if (kind === 's') st.got(body, via);
          else if (kind === 'x') ctl.close(false);
        });
        ctl.on('close', () => { clearInterval(hT); st.close(false); });
        use(ctl, () => { st.start(); return st; });
      };
      const onErr = (e) => { if (e && e.type === 'peer-unavailable') goRelay(); }; // (연결 서버에 방장이 없어도 중계에는 있을 수 있음)
      const rT = setTimeout(goRelay, direct ? RELAY.wait : 0);
      if (direct) {
        peer.on('error', onErr);
        const ctl = peer.connect(PREFIX + code, { reliable: true, serialization: 'json', metadata: meta });
        if (ctl) use(ctl, () => peer.connect(PREFIX + code, { reliable: false, serialization: 'json', metadata: { role: 'racer', ch: 'st' } }));
      }
    });
  }

  // 방 나가기 (quiet: 알림 없이)
  leave(quiet = false) {
    if (this._abortJoin) this._abortJoin();
    const was = this.role;
    if (was === 'host') {
      for (const L of this.links.values()) { this._send(L.ctl, { t: 'bye' }); clearInterval(L.timer); setTimeout(() => { try { L.ctl.close(); if (L.st) L.st.close(); } catch (e) { /* */ } }, 200); }
    } else if (was === 'guest' && this.host) {
      const h = this.host;
      this._send(h.ctl, { t: 'bye' }); // 방장이 바로 알게
      setTimeout(() => { try { h.ctl.close(); h.st.close(); } catch (e) { /* */ } }, 50);
    }
    this._reset();
    if (was && !quiet) this.emit('room');
  }

  _reset() {
    const was = this.role;
    clearInterval(this.pingTimer);
    for (const k of ['hrl', 'grl']) { const rl = this[k]; this[k] = null; if (rl) setTimeout(() => rl.stop(), 500); } // (v0.184 '나가요'·'bye'가 먼저 가게 조금 뒤에 끔)
    this.links.clear();
    this.host = null;
    this.role = null;
    this.racing = false;
    this.players = [];
    this.slot = 0;
    this.hostSeq = -1;
    if (was === 'guest') this.emit('out'); // (v0.220 친구 방에서 나옴 — 스스로 나가든 방장이 닫든 끊기든: 내 바퀴 수·AI 실력으로 돌아감, js/main.js setView)
  }

  // 내 차 바꿈 (v0.080): 방장은 자리 목록에 넣어 다들에게, 친구는 방장에게
  setCar(car, color = this.color) {
    this.car = car; this.color = color;
    if (this.role === 'host') { const p = this.players.find((x) => x.slot === 0); if (p) { p.car = car; p.color = this._colorFor(color, 0, p.color); } this._roomChanged(); }
    else if (this.role === 'guest' && this.host) this._send(this.host.ctl, { t: 'car', car, color });
  }

  // 내 이름 바꿈 (v0.239): 방장은 자리 목록에 넣어 다들에게, 친구는 방장에게
  setName(name) {
    this.name = cleanName(name);
    if (this.role === 'host') { const p = this.players.find((x) => x.slot === 0); if (p && p.name !== this.name) { p.name = this.name; this._roomChanged(); } }
    else if (this.role === 'guest') this.toHost({ t: 'name', name: this.name });
  }
  // 그 자리 사람 이름: 적은 이름, 없으면 P1~P4 (남이 보낸 글이라 여기서 한 번 더 다듬음)
  nameOf(slot) { const p = this.players.find((x) => x.slot === slot); return (p && cleanName(p.name)) || `P${slot + 1}`; }

  // 방장: 설정 바꿈 → 다들에게
  setOption(key, value) {
    if (this.role !== 'host') return;
    this.set[key] = value;
    this._roomChanged();
  }

  _roomChanged() {
    if (this.role === 'host') for (const L of this.links.values()) this._send(L.ctl, { t: 'room', you: L.slot, players: this.players, set: this.set });
    this.emit('room');
  }

  // 방장: 출발 (차 목록·출발 자리) → 다들에게, 나도 같은 걸로 시작
  start(msg) {
    if (this.role !== 'host') return;
    this.racing = true; for (const p of this.players) p.ready = 0; // (다음 판은 새로 준비)
    for (const L of this.links.values()) this._send(L.ctl, msg);
  }
  // 방장: 레이스 끝내고 방으로 (메뉴 누름)
  toRoom() {
    if (this.role !== 'host') return;
    this.racing = false;
    for (const L of this.links.values()) this._send(L.ctl, { t: 'lobby' });
    this._roomChanged(); // (모두 '준비 전'으로 돌아간 것을 알림)
  }

  // 매 화면 프레임: 상태 보내기 (초당 30번). mine = 내 차 묶음, cars = (방장) { id: 묶음 } 다른 차 전부
  tick(dt, mine, cars) {
    this.sendT -= dt;
    if (this.sendT > 0) return;
    this.sendT = RATE;
    this.seq++;
    if (this.role === 'guest' && this.host && this.host.st) this._send(this.host.st, ['s', this.seq, mine]);
    else if (this.role === 'host') {
      for (const L of this.links.values()) {
        if (!L.st) continue;
        const out = {};
        for (const id in cars) if (id !== `p${L.slot}`) out[id] = cars[id];
        out.p0 = mine;
        this._send(L.st, ['w', this.seq, out]);
      }
    }
  }

  // 손상 (v0.034): 내 기기가 모는 차(id)가 부서진 것 — 친구는 방장에게, 방장은 다들에게 (순서 지키는 채널)
  sendDmg(id, e) {
    if (this.role === 'guest' && this.host) this._send(this.host.ctl, { t: 'dmg', id, e });
    else if (this.role === 'host') for (const L of this.links.values()) this._send(L.ctl, { t: 'dmg', id, e });
  }

  // (v0.150) 자리 뺏기 시작·끝 (내 기기가 모는 마라토너 a가 b의 탈것을) — 친구는 방장에게, 방장은 다들에게
  sendSwap(m) {
    const x = { t: 'swap', a: m.a, b: m.b, on: m.on ? 1 : 0 };
    if (this.role === 'guest') this.toHost(x); else this.broadcast(x);
  }
  // (오토바이 발차기) 내 기기가 모는 오토바이 a가 b를 왼쪽(1)·오른쪽(−1)으로 참
  sendKick(m) { const x = { t: 'kick', a: m.a, b: m.b, s: m.s }; if (this.role === 'guest') this.toHost(x); else this.broadcast(x); }
  // (필살기) 내 기기가 모는 로봇 a가 b를 움켜쥠 → 다들 그때부터 같은 셈으로 던져짐
  sendThrow(m) { const x = { t: 'throw', a: m.a, b: m.b, j: m.j ? 1 : 0 }; if (this.role === 'guest') this.toHost(x); else this.broadcast(x); }
  // (v0.245 클래식 '로봇 팔') 내 기기가 모는 클래식 a가 b에게 손을 쏨 (b가 ''이면 앞길 바닥)
  sendArm(m) { const x = { t: 'arm', a: m.a, b: m.b || '' }; if (this.role === 'guest') this.toHost(x); else this.broadcast(x); }
  // (v0.160) 내 기기가 모는 차 a가 RC카 b를 조종하는 사람을 침 (v = 치던 빠르기 x·y m/s)
  sendOwn(m) { const x = { t: 'own', a: m.a, b: m.b, v: vec2(m.v) }; if (this.role === 'guest') this.toHost(x); else this.broadcast(x); }
  // (v0.047 점수 합산) 방장 → 다들: 남은 시간·레이스 끝(최종 순위)·점수 / 친구 → 방장: 내 차 기록
  broadcast(msg) { if (msg.t === 'map') { this.calm = performance.now() + CALM; this.map = msg.map; } if (this.role === 'host') for (const L of this.links.values()) this._send(L.ctl, msg); }
  toHost(msg) { if (this.role === 'guest' && this.host) this._send(this.host.ctl, msg); }

  // 친구: 내가 완주했다고 방장에게 (방장이 결과를 모아 다시 알림)
  finished(time) { if (this.role === 'guest' && this.host) this._send(this.host.ctl, { t: 'fin', time }); }

  // 방 주소 (친구에게 보낼 링크: 열면 바로 이 방으로)
  link() {
    const u = new URL('index.html', location.href);
    const q = new URLSearchParams(location.search).get('peer');
    if (q) u.searchParams.set('peer', q);
    u.searchParams.set('join', this.code || this.net.code);
    return u.href;
  }

  _send(conn, msg) { if (conn && conn.open) try { conn.send(msg); } catch (e) { /* 끊김 */ } }
}
