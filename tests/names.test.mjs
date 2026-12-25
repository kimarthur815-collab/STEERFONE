// v0.239 온라인 이름: 다듬기 · 방에서 오가기 · 차 위에 뜨는 자리 — node tests/names.test.mjs
import assert from 'node:assert/strict';
globalThis.location ??= { search: '' };
const { cleanName, NAME_MAX, NameTags, TAG, tagHidden, tagTop } = await import('../js/names.js'), { Online } = await import('../js/online.js');
class Em { constructor() { this._h = {}; } on(ev, fn) { (this._h[ev] ||= []).push(fn); return this; } emit(ev, ...a) { for (const fn of this._h[ev] || []) fn(...a); } }
class Conn extends Em { constructor(peer, metadata) { super(); Object.assign(this, { peer, metadata, open: false, sent: [] }); } send(m) { if (this.open) this.sent.push(JSON.parse(JSON.stringify(m))); } close() { if (!this.open) return; this.open = false; this.emit('close'); } start() { this.open = true; this.emit('open'); } }

// 1) 다듬기: 여덟 글자까지, 꺾쇠·따옴표·안 보이는 글자는 빼고 빈칸은 하나로. 글이 아니면 빈 이름
for (const [a, b] of [['김아서', '김아서'], ['  지  훈 ', '지 훈'], ['<b onclick="x">나', 'b onclic'], ['a\u200b\u202eb\n\tc', 'ab c'], ['가나다라마바사아자차', '가나다라마바사아'], ['ㅤㅤ', ''], ['', ''], [null, ''], [{ x: 1 }, ''], [12345, ''], ['🏎️🏎️', '🏎️🏎️'], ['가나다라마바사 아', '가나다라마바사'], ['x'.repeat(1e6), 'xxxxxxxx']]) assert.equal(cleanName(a), b, JSON.stringify(a).slice(0, 40));
assert.equal([...cleanName('👍'.repeat(20))].length, NAME_MAX); for (let i = 0; i < 300; i++) { const s = String.fromCharCode(...Array.from({ length: 12 }, () => Math.floor(Math.random() * 65536))), n = cleanName(s); assert.equal(cleanName(n), n, '두 번 다듬어도 그대로'); assert.ok(!/[<>&"'`]/.test(n) && [...n].length <= NAME_MAX); }

// 2) 방: 방장 이름·친구 이름이 다들에게, 고치면 바로, 남이 이상한 걸 보내도 다듬어서
{
  const net = new Em(); net.code = 'HOST1'; const H = new Online(net, '9', 'desert'); H.mkRelay = () => null; H.name = '김아서'; let rooms = 0; H.on('room', () => rooms++);
  const join = (id, name) => { const c = new Conn(`steerfone-${id}`, { role: 'racer', ch: 'ctl', ver: '9', map: 'desert', car: 'sport', color: 0, name }); net.emit('racer', c); c.start(); return c; }, names = (c) => c.sent.filter((m) => m.t === 'room').at(-1).players.map((p) => p.name);
  H.create(); const a = join('AAA', '지훈'), b = join('BBB', undefined), c = join('CCC', { evil: '<img>' });
  assert.deepEqual(names(a), ['김아서', '지훈', '', '']); assert.deepEqual([0, 1, 2, 3].map((k) => H.nameOf(k)), ['김아서', '지훈', 'P3', 'P4'], '안 적었으면 P번호');
  b.emit('data', { t: 'name', name: '<script>민수' }); assert.deepEqual(names(a), ['김아서', '지훈', 'script민수', '']); c.emit('data', { t: 'name', name: 'ㅤ' }); assert.equal(H.nameOf(3), 'P4');
  H.setName('방장님'); assert.equal(names(b)[0], '방장님'); const n = rooms; H.setName('방장님'); b.emit('data', { t: 'name', name: 'script민수' }); assert.equal(rooms, n, '그대로면 다시 안 알림'); H.leave(true);
}
{ // 친구 쪽: 들어갈 때 이름을 보내고, 방장이 보낸 목록에서 읽음 (방장이 이상한 걸 보내도 다듬음)
  const conns = [], peer = { open: true, destroyed: false, on() {}, off() {}, connect(id, o) { const c = new Conn(id, o.metadata); conns.push(c); return c; } }, net = new Em(); net.code = 'MINE1'; net.peer = peer;
  const G = new Online(net, '9', 'desert'); G.mkRelay = () => null; G.name = '지훈'; const p = G.join('HOST5'); assert.equal(conns[0].metadata.name, '지훈'); conns[0].start(); conns[0].emit('data', { t: 'room', you: 1, players: [{ slot: 0, name: '<b>"아서"' }, { slot: 1, name: '지훈' }, { slot: 2 }], set: {} }); await p;
  assert.deepEqual([0, 1, 2, 3].map((k) => G.nameOf(k)), ['b아서', '지훈', 'P3', 'P4']); G.setName('지훈이'); assert.deepEqual(conns[0].sent.at(-1), { t: 'name', name: '지훈이' }); G.leave(true);
}

// 3) 차 위 자리: 원근 카메라로 보낸 자리가 맞고, 뒤에 있거나 멀거나 가려지면 안 보이고, 겹치면 먼 쪽이 위로, 없어진 차는 지움
{
  const mk = () => ({ style: {}, textContent: '', gone: false, remove() { this.gone = true; } }), box = { kids: [], appendChild(e) { this.kids.push(e); } }; globalThis.document = { createElement: mk };
  const f = 1 / Math.tan((60 * Math.PI) / 360), asp = 16 / 9, n = 0.8, F = 3000, I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; // 카메라: 원점, −z(게임 좌표로 +y)를 봄
  const cam = { matrixWorldInverse: { elements: I }, projectionMatrix: { elements: [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (F + n) / (n - F), -1, 0, 0, (2 * F * n) / (n - F), 0] } }, T = new NameTags(box);
  const car = (id, x, y, z = -2) => ({ id, name: id, x, y, z, top: 1.25 }), run = (L, hid = () => false, s = 1) => { for (let i = 0; i < s * 60; i++) T.update(L, cam, 1 / 60, hid); }, at = (id) => { const m = /\* ([-\d.]+)\), calc\(var\(--vh\) \* ([-\d.]+)/.exec(T.T.get(id).el.style.transform || ''); return m ? [+m[1], +m[2], +T.T.get(id).el.style.opacity] : null; };
  run([car('앞', 4, 30)]); const [x, y, a] = at('앞'), h = -2 + 1.25 + TAG.up; assert.ok(Math.abs(x - (50 + (50 * (f / asp) * 4) / 30)) < 0.02 && Math.abs(y - (50 - (50 * f * h) / 30)) < 0.02 && a === 1, `${x} ${y} ${a}`); assert.equal(T.T.get('앞').el.textContent, '앞');
  run([car('앞', 4, -30)]); assert.equal(+T.T.get('앞').el.style.opacity, 0, '뒤에 있으면 안 보임'); run([car('앞', 4, 30)], () => true); assert.equal(+T.T.get('앞').el.style.opacity, 0, '가려지면'); run([car('앞', 0, 400)]); assert.equal(+T.T.get('앞').el.style.opacity, 0, '멀면'); run([car('앞', 0, (TAG.full + TAG.far) / 2)]); assert.ok(Math.abs(at('앞')[2] - 0.5) < 0.03, '멀어질수록 옅게');
  run([car('가', 0, 30), car('나', 0.3, 34)]); assert.ok(at('가')[1] - at('나')[1] > 3.9, `겹치면 먼 쪽이 위로 ${at('가')} ${at('나')}`); assert.equal(T.T.size, 2); assert.ok(box.kids[0].gone, '없어진 차'); T.clear(); assert.equal(T.T.size, 0); assert.ok(box.kids.every((e) => e.gone));
  assert.ok(tagTop({ kind: 'horse' }) > tagTop({ kind: 'sport' }) && tagTop({ kind: 'classic', robotOn: true }) > 3.5 && tagTop({ kind: 'rc', bigOn: true }) > tagTop({ kind: 'rc' }));
}
// 4) 가려졌나: 사이에 언덕이나 굵은 나무가 있으면, 굽이 너머면 가려진 것. 가까우면 늘 보임
{
  const e = { x: 60, y: 0, z: 0, top: 1.25 }, tr = (ground, list = []) => ({ groundAt: ground, obstacles: { near: (x, y, r, out) => { out.length = 0; for (const o of list) if (Math.hypot(o.x - x, o.y - y) < o.r + r) out.push(o); return out; } } }), flat = () => 0;
  assert.equal(tagHidden(tr(flat), 0, 0, 2.6, e, 60), false); assert.equal(tagHidden(tr((x) => (x > 25 && x < 35 ? 6 : 0)), 0, 0, 2.6, e, 60), true, '언덕'); assert.equal(tagHidden(tr(flat, [{ x: 30, y: 0, r: 4, z: 0, h: 9 }]), 0, 0, 2.6, e, 60), true, '바위'); assert.equal(tagHidden(tr(flat, [{ x: 30, y: 0, r: 4, z: 0, h: 9, soft: true }]), 0, 0, 2.6, e, 60), false, '덤불'); assert.equal(tagHidden(tr(flat), 0, 0, 2.6, e, 200), true, '굽이 너머'); assert.equal(tagHidden(tr(() => 50), 0, 0, 2.6, { ...e, x: 15 }, 15), false, '바로 앞');
}
console.log('names ok');
process.exit(0);
