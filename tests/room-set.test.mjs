// v0.220 온라인 방: 방장이 고른 바퀴·AI 실력이 방에 실리고, 친구는 방에서 나오면 자기 것으로 돌아감 · 친구가 모두 준비해야 출발 · 폰 단추가 두 번 안 먹음
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.location ??= { search: '' };
const { Online } = await import('../js/online.js'), { DisplayNet } = await import('../js/net.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
class Em { constructor() { this._h = {}; } on(ev, fn) { (this._h[ev] ||= []).push(fn); return this; } emit(ev, ...a) { for (const fn of this._h[ev] || []) fn(...a); } }
class Conn extends Em { constructor(peer, metadata, open = false) { super(); Object.assign(this, { peer, metadata, open, sent: [] }); } send(m) { if (this.open) this.sent.push(m); } close() { if (!this.open) return; this.open = false; this.emit('close'); } start() { this.open = true; this.emit('open'); } }

{ // 방장: 방을 만들기 전에 고른 것이 방에 실림 (예전엔 친구 화면에 처음 값 2바퀴·보통이 보임)
  const net = new Em(); net.code = 'HOST1';
  const H = new Online(net, '9', 'desert'), join = (id) => { const c = new Conn(`steerfone-${id}`, { role: 'racer', ch: 'ctl', ver: '9', map: 'desert', car: 'sport', color: 0 }); net.emit('racer', c); c.start(); return c; };
  const room = (c) => c.sent.filter((m) => m.t === 'room').at(-1);
  H.mkRelay = () => null; H.create({ laps: 5, level: 'hard', rule: 'surv', gpn: 2, ai: false });
  const a = join('AAA'), b = join('BBB');
  assert.deepEqual(room(a).set, { laps: 5, level: 'hard', rule: 'surv', gpn: 2, ai: false });
  H.setOption('laps', 7); assert.equal(room(b).set.laps, 7);
  // (v0.249) 준비 완료: 들어오면 '준비 전', 친구가 누르면 다들에게 보임 · 방장에게 알림 · 준비 안 한 친구에게만 물어봄 · 나간 친구는 빠짐 · 한 판이 시작되면 모두 다시 '준비 전'
  const said = []; H.on('rdy', (sl, on) => said.push([sl, on])); const rdy = (c, on) => c.emit('data', { t: 'rdy', on });
  assert.deepEqual(H.waiting, [1, 2]); H.askPick(); assert.deepEqual(a.sent.at(-1), { t: 'pick', wait: 0 }); rdy(b, 1); rdy(b, 1); assert.deepEqual(H.waiting, [1]); assert.deepEqual(said, [[2, true]], '같은 소식은 한 번만');
  assert.equal(room(a).players.find((p) => p.slot === 2).ready, 1, '다른 친구 화면에도'); b.emit('data', { t: 'car', car: 'horse', color: 3 }); assert.deepEqual(H.waiting, [1], '탈것을 바꿔도 준비한 채로'); assert.equal(H.players.find((p) => p.slot === 2).car, 'horse');
  const c = join('CCC'); assert.deepEqual(H.waiting, [1, 3]); H.askPick(null, 1); assert.deepEqual(c.sent.at(-1), { t: 'pick', wait: 1 }); assert.notEqual(b.sent.at(-1).t, 'pick', '준비한 친구에게는 안 물어봄'); const n = a.sent.length; H.askPick(3); assert.equal(a.sent.length, n, '새로 온 친구에게만');
  rdy(c, 1); rdy(c, 0); assert.deepEqual(said.slice(1), [[3, true], [3, false]]); a.close(); assert.deepEqual(H.waiting, [3]); rdy(c, 1); assert.deepEqual(H.waiting, []);
  H.start({ t: 'start' }); assert.deepEqual(H.waiting, [2, 3], '다음 판은 새로 준비'); rdy(b, 1); assert.deepEqual(H.waiting, [2, 3], '달리는 동안은 안 받음'); H.toRoom(); assert.equal(b.sent.at(-1).t, 'room'); assert.ok(room(b).players.every((p) => !p.ready)); rdy(b, 1); assert.deepEqual(H.waiting, [3]);
  H.leave(true); H.create({ laps: 1, level: 'easy', rule: 'race', gpn: 3, ai: true }); assert.equal(H.set.laps, 1, '다시 만들면 그때 고른 것으로');
  H.leave(true);
}
{ // 친구: 어떻게 나오든 'out'이 한 번 (→ 내 값으로), 방장은 안 옴
  const conns = [], peer = { open: true, destroyed: false, on() {}, off() {}, connect(id, o) { const c = new Conn(id, o.metadata); conns.push(c); return c; } };
  const net = new Em(); net.code = 'MINE1'; net.peer = peer;
  const G = new Online(net, '9', 'desert'), log = []; G.mkRelay = () => null; for (const ev of ['out', 'closed']) G.on(ev, () => log.push(ev));
  const enter = async () => { conns.length = 0; const p = G.join('HOST5'); conns[0].start(); conns[0].emit('data', { t: 'room', you: 1, players: [{ slot: 0 }, { slot: 1 }], set: { laps: 5, level: 'hard', ai: true, rule: 'race', gpn: 3 } }); await p; assert.equal(G.role, 'guest'); };
  await enter(); assert.deepEqual(log, []); assert.equal(G.amReady, false); G.sayGo(true); assert.deepEqual(conns[0].sent.at(-1), { t: 'rdy', on: 1 }); conns[0].emit('data', { t: 'room', you: 1, players: [{ slot: 0 }, { slot: 1, ready: 1 }], set: G.set }); assert.equal(G.amReady, true);
  G.leave(); assert.deepEqual(log.splice(0), ['out']);
  await enter(); conns[0].close(); assert.deepEqual(log.splice(0), ['out', 'closed'], '끊겨도');
  await enter(); G.create(); assert.deepEqual(log.splice(0), ['out'], '내 방을 만들어도'); G.leave(); assert.deepEqual(log, [], '방장이 나올 땐 안 옴');
}
{ // js/main.js setView를 그대로 떼어 와: 온라인 탭에서만 방장 것, 나오거나 다른 탭이면 내 것
  const src = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8'), a = src.indexOf('const MYSET = {'), b = src.indexOf('\n}\n', src.indexOf('function setView() {', a));
  assert.ok(a > 0 && b > a, 'main.js에서 setView를 찾음');
  const menu = { mode: 'race', laps: 3, level: 'easy', rule: 'race', gpn: 3, aifill: 'on' }, net = { role: null, set: { laps: 1, level: 'hard', rule: 'gp', gpn: 2, ai: false } };
  const V = new Function('menu', 'onlineNet', 'RULES', 'GP_N', `${src.slice(a, b + 2)}; return { setView, roomSet };`)(menu, net, { race: 1, gp: 1, surv: 1 }, [2, 3]), now = () => [menu.laps, menu.level, menu.rule, menu.gpn, menu.aifill].join();
  const mine = '3,easy,race,3,on', theirs = '1,hard,gp,2,off';
  V.setView(); assert.equal(now(), mine); assert.deepEqual(V.roomSet(), { laps: 3, level: 'easy', rule: 'race', gpn: 3, ai: true });
  net.role = 'guest'; V.setView(); assert.equal(now(), mine, '방에 있어도 레이스 탭이면 내 것'); menu.mode = 'online'; V.setView(); V.setView(); assert.equal(now(), theirs);
  net.set = { ...net.set, laps: 4, rule: 'race' }; V.setView(); assert.equal(now(), '4,hard,race,2,off'); menu.mode = 'race'; V.setView(); assert.equal(now(), mine);
  menu.laps = 9; menu.mode = 'online'; V.setView(); net.role = null; V.setView(); assert.equal(now(), '9,easy,race,3,on', '다른 탭에서 바꾼 내 것도 그대로');
}
{ // 폰이 중계 → 직접으로 갈아타는 순간 누른 단추(세 번 보냄)는 한 번만. 폰 화면을 새로 열었으면(was 없음) 번호가 1부터라 다시 받음
  const D = new DisplayNet(), got = []; D.on('event', (slot, e) => got.push(e.id));
  const add = (was, id = 'ph1') => { const c = new Conn('x', {}); D._addPhone(c, { slot: 0, id, was }); c.start(); return c; }, ev = (c, id) => c.emit('data', { t: 'ev', id, kind: 'set', key: 'laps', value: '+1' });
  const c1 = add(false); ev(c1, 1); ev(c1, 1); const c2 = add(true); ev(c2, 1); ev(c2, 2); assert.deepEqual(got, [1, 2]);
  const c3 = add(false); ev(c3, 1); assert.deepEqual(got, [1, 2, 1]);
}
await wait(10);
console.log('room-set ok');
process.exit(0);
