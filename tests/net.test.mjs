// 중계(직접 연결이 안 될 때)의 순수한 부분: MQTT 묶음 · 잠그기 · 상태 보내는 간격 — 실행: node tests/net.test.mjs
import assert from 'node:assert/strict';
globalThis.location ??= { search: '' };
const { mqttPacket, mqttHello, mqttSub, mqttPub, mqttReader, roomSecret, lock, unlock, RelayConn, RELAY, packState, unpackState, peerOptions, PhoneNet } = await import('../js/net.js');
const te = new TextEncoder(), td = new TextDecoder();
// 길이 칸: 127까지 한 칸, 넘으면 두 칸·세 칸
assert.deepEqual([...mqttPacket(0x30, new Uint8Array(127)).slice(0, 2)], [0x30, 127]);
assert.deepEqual([...mqttPacket(0x30, new Uint8Array(321)).slice(0, 3)], [0x30, 0xc1, 2]);
assert.deepEqual([...mqttHello('ab')], [0x10, 14, 0, 4, 77, 81, 84, 84, 4, 2, 0, 40, 0, 2, 97, 98]);
assert.equal(mqttHello('ab', 'public', 'public')[9], 0xc2);
assert.deepEqual([...mqttSub('t')], [0x82, 6, 0, 1, 0, 1, 116, 0]);
// 조각나서 오거나 붙어서 와도 똑같이 읽음
const big = new Uint8Array(20000).map((_, i) => i % 251), all = [mqttPacket(0x20, [0, 0]), mqttPacket(0x90, [0, 1, 0]), mqttPub('a/b', te.encode('안녕')), mqttPub('a/b', big), mqttPacket(0xd0, [])];
const one = new Uint8Array(all.reduce((n, b) => n + b.length, 0)); { let i = 0; for (const b of all) { one.set(b, i); i += b.length; } }
for (const step of [1, 2, 3, 7, 1000, 1e9]) {
  const read = mqttReader(), got = [];
  for (let i = 0; i < one.length; i += step) got.push(...read(one.subarray(i, i + step)));
  assert.deepEqual(got.map((p) => p.type), [2, 9, 3, 3, 13], `조각 ${step}`);
  assert.equal(got[0].code, 0); assert.equal(got[2].topic, 'a/b'); assert.equal(td.decode(got[2].data), '안녕'); assert.deepEqual([...got[3].data], [...big]);
}
// 잠그기: 같은 방·열쇠만 풀 수 있고, 한 글자라도 바뀌면 안 풀림
const a = await roomSecret('AB2CD', 'KEYKEYKEYKEY'), b = await roomSecret('AB2CD', 'KEYKEYKEYKEX'), c = await roomSecret('AB2CE', 'KEYKEYKEYKEY');
assert.match(a.id, /^[0-9a-f]{20}$/); assert.notEqual(a.id, b.id); assert.notEqual(a.id, c.id);
const box = await lock(a.key, ['phone1', 'm', { t: 'ui', 글: '메뉴' }]);
assert.deepEqual(await unlock(a.key, box), ['phone1', 'm', { t: 'ui', 글: '메뉴' }]);
await assert.rejects(unlock(b.key, box)); const bad = box.slice(); bad[20] ^= 1; await assert.rejects(unlock(a.key, bad));
assert.ok(!td.decode(box).includes('phone1'));
// 상태는 초당 25번까지, 단추가 바뀐 순간은 바로, 그 밖의 알림은 모두
const sent = [], hub = { send: (to, kind, d) => sent.push([kind, d]) }, conn = new RelayConn(hub, 'd', null);
conn.send(packState(1, { angle: 0 })); assert.equal(sent.length, 0, '열리기 전엔 안 보냄');
conn.start(); let n = 1; const t0 = performance.now(); while (performance.now() - t0 < 400) { conn.send(packState(++n, { angle: n % 90 })); await new Promise((r) => setTimeout(r, 4)); }
assert.ok(n > 40 && sent.length >= 6 && sent.length <= 400 / RELAY.state + 2, `${n}번 중 ${sent.length}번`);
const k = sent.length; conn.send(packState(++n, { angle: 5, gas: true })); assert.equal(sent.length, k + 1); assert.equal(unpackState(sent[k][1]).gas, true);
conn.send({ t: 'ev', id: 1 }); conn.send({ t: 'ev', id: 1 }); assert.equal(sent.length, k + 3);
let closed = 0; conn.on('close', () => closed++); conn.close(); conn.close(); assert.equal(closed, 1); assert.equal(sent.at(-1)[0], 'x');
// 같은 공유기인지: 두 쪽의 바깥 주소 비교 (집 안 주소·후보가 아직 없을 때는 모름)
const sdp = (ip) => ({ sdp: `a=candidate:1 1 udp 2113937151 172.30.1.54 42035 typ host\r\n${ip ? `a=candidate:2 1 udp 1677729535 ${ip} 42035 typ srflx raddr 0.0.0.0 rport 0\r\n` : ''}` }), P = new PhoneNet('steerfone-AB2CD', 0, 'x', 'KEY');
const peek = (a, b) => { P.sameNet = null; P._peek({ peerConnection: { localDescription: sdp(a), remoteDescription: sdp(b) } }); return P.sameNet; };
assert.equal(peek('175.211.16.112', '175.211.16.112'), true); assert.equal(peek('39.7.1.2', '175.211.16.112'), false); assert.equal(peek('39.7.1.2', null), null); P._peek(null); assert.equal(P.sameNet, null);
// 직접 연결: 사라진 공짜 전달 서버를 안 씀
assert.ok(!JSON.stringify(peerOptions()).includes('turn.peerjs.com'));
console.log('net ok (중계 묶음 · 잠그기 · 보내는 간격)');
