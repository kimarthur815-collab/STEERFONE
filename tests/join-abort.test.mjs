// v0.188: 기다리던 '들어가기'는 '방 만들기'·다시 들어가기에 밀려 끝남 (늦게 온 방장 답에 방장이 친구로 바뀌던 것)
import assert from 'node:assert/strict';
import { Online } from '../js/online.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
class Em { constructor() { this._h = {}; } on(ev, fn) { (this._h[ev] ||= []).push(fn); return this; } emit(ev, ...a) { for (const fn of this._h[ev] || []) fn(...a); } }
const conns = [];
const peer = { open: true, destroyed: false, on() {}, off() {}, connect(id, o) { const c = new Em(); c.open = false; c.metadata = o.metadata; c.send = () => {}; c.close = () => { if (!c.open) return; c.open = false; c.emit('close'); }; conns.push(c); return c; } };
const net = new Em(); net.code = 'MINE1'; net.peer = peer;
const o = new Online(net, '1', 'desert'); o.mkRelay = () => null;
let err = null;
o.join('HOST5').then(() => { err = 'resolved'; }, (e) => { err = e; });
await wait(50);
o.create();
await wait(10);
assert.ok(err && err.cancel, '방 만들기를 누르면 기다리던 들어가기는 조용히 끝남');
const ctl = conns[0]; ctl.open = true; ctl.emit('open'); ctl.emit('data', { t: 'room', you: 2, players: [], set: {} });
await wait(10);
assert.equal(o.role, 'host', '늦게 온 방장 답에 방장이 친구로 바뀌지 않음');
assert.ok(!o.host, '끝난 시도는 방장 자리를 잡지 않음');
o.leave(true);
console.log('join-abort ok');
process.exit(0);
