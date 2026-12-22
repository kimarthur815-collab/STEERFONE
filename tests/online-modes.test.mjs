// (v0.148) 온라인 그랑프리·서바이벌: 방장이 방식을 정해 다들에게 · 맵이 바뀌면 방은 그대로 두고 다들 만들 때까지 기다림 · 끊겼다 다시 들어와도 같은 자리 · 서바이벌 탈락은 방장 순서대로
import assert from 'node:assert/strict';
import { survLaps, gpKeep, seatFor, survivalOut } from '../js/modes.js';
import { Online, MAX_PLAYERS } from '../js/online.js';
import { Race } from '../js/race.js';
import { Track } from '../js/track.js';

assert.equal(survLaps(4), 3); assert.equal(survLaps(2), 1); assert.equal(survLaps(1), 1);
{ // 그랑프리: 같은 id는 지난 맵의 차·색 그대로, 새로 온 차는 그대로
  const cars = [{ id: 'p0', lv: 3, car: 'rc', grid: 1 }, { id: 'p1', lv: 0, car: 'sport', grid: 0 }, { id: 'a0', lv: 5, car: 'horse', grid: 2 }];
  const keep = gpKeep(cars, [{ id: 'p0', lv: 1, car: 'sled' }, { id: 'a0', lv: 4, car: 'runner' }]);
  assert.deepEqual(cars.map((c) => [c.id, c.lv, c.car, c.grid]), [['p0', 1, 'sled', 1], ['p1', 0, 'sport', 0], ['a0', 4, 'runner', 2]]);
  assert.deepEqual(keep, [{ id: 'p0', lv: 1, car: 'sled' }, { id: 'p1', lv: 0, car: 'sport' }, { id: 'a0', lv: 4, car: 'runner' }]);
  assert.deepEqual(gpKeep([{ id: 'p0', lv: 2, car: 'rc' }], null), [{ id: 'p0', lv: 2, car: 'rc' }]);
}
{ // 자리: 맡아 둔 자리 → 남이 안 맡은 빈자리 → 아무 빈자리 → 꽉 참
  const S = { A: 1, B: 3 };
  assert.equal(seatFor(S, 'B', new Set([0]), 4), 3);
  assert.equal(seatFor(S, 'C', new Set([0]), 4), 2);
  assert.equal(seatFor(S, 'C', new Set([0, 2]), 4), 1);
  assert.equal(seatFor(S, 'A', new Set([0, 1, 2]), 4), 3);
  assert.equal(seatFor({}, 'X', new Set([0, 1, 2, 3]), 4), 4);
}

// 가짜 PeerJS 연결 (방장 쪽에 들어오는 친구)
function fakeConn(peer, meta) {
  const h = {}, sent = [];
  return { peer, metadata: meta, open: true, sent, on(ev, fn) { (h[ev] ||= []).push(fn); }, send(m) { sent.push(m); }, close() { this.open = false; }, fire(ev, ...a) { for (const fn of h[ev] || []) fn(...a); } };
}
const fakeNet = () => { const h = {}; return { code: 'HOST1', on(ev, fn) { h[ev] = fn; }, racer(conn) { h.racer(conn); } }; };
const join = (net, peer) => { const c = fakeConn(peer, { role: 'racer', ch: 'ctl', ver: '9', map: 'desert', car: 'sport', color: 0 }); net.racer(c); c.fire('open'); return c; };
{ // 방장이 고른 방식·맵 수가 친구에게 감 · 맵이 바뀌면 다들 만들 때까지 기다림 · 끊겼다 다시 들어와도 같은 자리
  const net = fakeNet(), on = new Online(net, '9', 'desert');
  on.create();
  const a = join(net, 'steerfone-AAA'), b = join(net, 'steerfone-BBB');
  assert.deepEqual(on.players.map((p) => p.slot), [0, 1, 2]);
  on.setOption('rule', 'gp'); on.setOption('gpn', 4);
  const last = (c) => c.sent.filter((m) => m.t === 'room').at(-1);
  assert.equal(last(a).set.rule, 'gp'); assert.equal(last(b).set.gpn, 4); assert.equal(last(b).you, 2);
  // (v0.202) 다음 맵: 방은 그대로, 친구마다 다 만들었다고 알리면 출발할 수 있음
  assert.ok(on.ready('desert')); on.map = 'winter'; assert.ok(!on.ready('winter'));
  a.fire('data', { t: 'ready', map: 'winter' }); assert.ok(!on.ready('winter')); b.fire('data', { t: 'ready', map: 'winter' }); assert.ok(on.ready('winter'));
  // 둘 다 끊겼다가 B가 먼저 들어와도 자리 2, A는 1
  a.fire('close'); b.fire('close'); assert.equal(on.players.length, 1);
  const net2 = net, on2 = on;
  const b2 = fakeConn('steerfone-BBB', { role: 'racer', ch: 'ctl', ver: '9', map: 'winter', car: 'rc', color: 2 }); net2.racer(b2); b2.fire('open');
  const a2 = fakeConn('steerfone-AAA', { role: 'racer', ch: 'ctl', ver: '9', map: 'winter', car: 'sport', color: 1 }); net2.racer(a2); a2.fire('open');
  assert.equal(b2.sent.find((m) => m.t === 'room').you, 2); assert.equal(a2.sent.filter((m) => m.t === 'room').at(-1).you, 1);
  // 처음 보는 친구는 남은 자리 (3), 그다음은 꽉 참
  const c2 = fakeConn('steerfone-CCC', { role: 'racer', ch: 'ctl', ver: '9', map: 'winter' }); net2.racer(c2); c2.fire('open');
  assert.equal(c2.sent.find((m) => m.t === 'room').you, 3); assert.equal(on2.players.length, MAX_PLAYERS);
  const d2 = fakeConn('steerfone-DDD', { role: 'racer', ch: 'ctl', ver: '9', map: 'winter' }); net2.racer(d2); d2.fire('open');
  assert.equal(d2.sent[0].t, 'deny');
  on2.leave(true);
}
{ // 서바이벌: 방장이 정한 탈락을 친구 기기가 같은 차례로 받으면 순위가 똑같음 (친구 기기의 남의 차 바퀴는 늦게 올 수 있음)
  const tr = new Track(), mk = () => [0, 1, 2, 3].map((k) => ({ trackS: 0, trackD: 0, meta: { id: ['p0', 'p1', 'a0', 'a1'][k] } }));
  const H = new Race(tr, mk(), survLaps(4)), G = new Race(tr, mk(), survLaps(4)); H.rule = G.rule = 'surv'; H.round = G.round = 1;
  const msgs = [], laps = [[2, 2, 1, 2], [3, 2, 1, 3], [4, 2, 1, 3]];
  let t = 0;
  for (const L of laps) {
    t += 40; H.racers.forEach((r, k) => { r.cross = L[k]; });
    const out = survivalOut(H.racers, H.round);
    if (out) { out.out = t; H.round++; msgs.push({ t: 'surv', out: out.car.meta.id, at: t }); }
    const run = H.racers.filter((r) => !r.done);
    if (run.length === 1) { run[0].finish = t; msgs.push({ t: 'surv', win: run[0].car.meta.id, at: t }); }
  }
  assert.deepEqual(msgs.map((m) => m.out || `win ${m.win}`), ['a0', 'p1', 'a1', 'win p0']);
  const of = (id) => G.racers.find((r) => r.car.meta.id === id);
  for (const d of msgs) { if (d.out && of(d.out).out === null) { of(d.out).out = d.at; G.round++; } if (d.win) of(d.win).finish = d.at; }
  assert.deepEqual(G.standings().map((r) => r.car.meta.id), H.standings().map((r) => r.car.meta.id));
  assert.ok(G.allDone()); assert.equal(G.round, 4);
}
console.log('online-modes ok');
