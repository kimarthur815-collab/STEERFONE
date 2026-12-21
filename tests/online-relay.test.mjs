// (v0.184 사용자 "온라인 코드 입력했는데 방 연결이 안됨") 방장·친구가 바로 닿지 못하는 망: 3초 안에 바로 안 열리면 중계로 들어감
import assert from 'node:assert/strict';
import { Online } from '../js/online.js';

// 가짜 중계 서버 (진짜는 공개 MQTT): 방 코드·열쇠가 같은 것끼리, 받는 이름(me)으로 전함
const rooms = new Map(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const VIA = { url: 'fake' };
class FakeRelay {
  constructor(code, key, me) { this.room = `${code}/${key}`; this.me = me; this._h = {}; this.dead = false; const r = rooms.get(this.room) || new Map(); r.set(me, this); rooms.set(this.room, r); setTimeout(() => this.emit('up', VIA), 5); }
  on(ev, fn) { (this._h[ev] ||= []).push(fn); return this; }
  emit(ev, ...a) { for (const fn of this._h[ev] || []) fn(...a); }
  only() {}
  send(to, kind, body) { if (this.dead) return; const t = rooms.get(this.room).get(to), m = JSON.parse(JSON.stringify([this.me, kind, body])); setTimeout(() => { if (t && !t.dead) t.emit('msg', ...m, VIA); }, 3); }
  stop() { this.dead = true; this._h = {}; }
}
const Emitter = class { constructor() { this._h = {}; } on(ev, fn) { (this._h[ev] ||= []).push(fn); return this; } emit(ev, ...a) { for (const fn of this._h[ev] || []) fn(...a); } };
const stuck = { open: true, destroyed: false, on() {}, off() {}, connect() { const c = new Emitter(); c.close = () => {}; return c; } }; // 바로 붙기가 영영 안 열림
const mk = (code, peer, ver = '1.0') => { const net = new Emitter(); net.code = code; net.peer = peer; const o = new Online(net, ver, 'desert'); o.mkRelay = (c, k, me) => new FakeRelay(c, k, me); return o; };

const host = mk('HOST5', null), guest = mk('GUEST', stuck);
host.car = 'bike'; host.create();
const t0 = Date.now(); let joinedAt = -1;
host.on('joined', () => { joinedAt = Date.now() - t0; });
guest.car = 'horse';
await guest.join('host5');
assert.equal(guest.role, 'guest'); assert.equal(guest.slot, 1); assert.ok(guest.host.ctl.relay, '중계로 붙음');
assert.ok(joinedAt >= 2900, `바로 붙기를 3초 기다린 뒤 (${joinedAt}ms)`);
assert.deepEqual(host.players.map((p) => [p.slot, p.car]), [[0, 'bike'], [1, 'horse']]);
assert.deepEqual(guest.players.map((p) => p.car), ['bike', 'horse']);
// 차 바꾸기 · 상태 주고받기
guest.setCar('sled'); await wait(30); assert.equal(host.players[1].car, 'sled');
const gotState = [], gotWorld = [];
host.on('state', (slot, pkt) => gotState.push([slot, pkt]));
guest.on('world', (cars) => gotWorld.push(cars));
for (let i = 0; i < 6; i++) { guest.tick(1 / 30, [i], {}); host.tick(1 / 30, [9, i], { a0: [7] }); await wait(45); }
await wait(60);
assert.ok(gotState.length >= 3 && gotState.at(-1)[0] === 1, `친구 차 상태 ${gotState.length}번`);
assert.ok(gotWorld.length >= 3 && gotWorld.at(-1).p0 && gotWorld.at(-1).a0, `방장이 보낸 차들 ${gotWorld.length}번`);
// 출발 신호 (순서 지키는 채널)
const ctl = []; guest.on('ctl', (d) => ctl.push(d)); host.start({ t: 'start', laps: 2 }); await wait(30); assert.equal(ctl[0].t, 'start');
// 나가기 → 방장이 바로 앎
let left = -1; host.on('left', (s) => { left = s; }); host.racing = false; guest.leave(); await wait(150); assert.equal(left, 1); assert.equal(host.players.length, 1);

// 연결 서버가 안 열린 친구(peer 없음)는 바로 중계로 · 게임 버전이 다르면 그 까닭이 옴
const old = mk('OLD22', null, '0.9');
await assert.rejects(old.join('HOST5'), /게임 버전이 달라요/);
const g2 = mk('NEW33', null), t1 = Date.now();
await g2.join('HOST5'); assert.ok(Date.now() - t1 < 1500, '기다리지 않고 바로'); assert.ok(g2.slot >= 1);
// 없는 방
const g3 = mk('NONE4', null); const t2 = Date.now();
await assert.rejects(g3.join('ZZZZ9'), /방을 찾을 수 없어요/); assert.ok(Date.now() - t2 > 11000);
host.leave(); g2.leave();
await wait(700);
console.log('online relay ok (바로 안 되면 중계로 들어가기)');
process.exit(0);
