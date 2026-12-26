// (v0.207) 중계 비밀번호 서버 (server/relay.js): 게임에서 온 것만 · 너무 자주면 막음 · 열쇠는 안 새어 나감 — node tests/relayserver.test.mjs
import assert from 'node:assert/strict';
import w from '../server/relay.js';

const GAME = 'https://steerfone.pages.dev', OLD = 'https://kimarthur815-collab.github.io', calls = [];
let ok = true;
const env = { TURN_KEY_ID: 'id1', TURN_KEY_TOKEN: 'secret-token', LIMIT: { limit: async ({ key }) => ({ success: key !== '9.9.9.9' }) } };
globalThis.fetch = async (url, o) => { calls.push([url, o]); return ok ? Response.json({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:443'] }, { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:3478?transport=tcp', 'turns:turn.cloudflare.com:5349?transport=tcp', 'turn:turn.cloudflare.com:443?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp', 'turn:turn.cloudflare.com:80?transport=tcp'], username: 'u', credential: 'c' }] }, { status: 201 }) : new Response('no', { status: 500 }); };
const ask = (h = {}, method = 'GET') => w.fetch(new Request('https://relay.steerfone.workers.dev/', { method, headers: h }), env);

const r = await ask({ Origin: GAME, 'CF-Connecting-IP': '1.1.1.1' }), text = await r.text(), j = JSON.parse(text);
assert.equal(r.status, 200); assert.equal(r.headers.get('access-control-allow-origin'), GAME); assert.equal(r.headers.get('cache-control'), 'no-store');
assert.deepEqual(j.iceServers, [{ urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp', 'turn:turn.cloudflare.com:80?transport=tcp'], username: 'u', credential: 'c' }]);
assert.ok(!text.includes('secret-token'), '열쇠는 안 나감');
assert.equal(calls[0][0], 'https://rtc.live.cloudflare.com/v1/turn/keys/id1/credentials/generate-ice-servers'); assert.equal(calls[0][1].headers.Authorization, 'Bearer secret-token'); assert.equal(JSON.parse(calls[0][1].body).ttl, 86400);
for (const [h, m] of [[{}, 'GET'], [{ Origin: 'https://evil.example' }, 'GET'], [{ Origin: `${GAME}.evil.example` }, 'GET'], [{ Origin: GAME }, 'POST']]) assert.equal((await ask(h, m)).status, 403, JSON.stringify([h, m]));
assert.equal((await ask({ Origin: GAME, 'CF-Connecting-IP': '9.9.9.9' })).status, 429, '너무 자주');
assert.equal(calls.length, 1, '막힌 것은 Cloudflare에 안 물어봄');
assert.equal((await ask({ Origin: OLD })).headers.get('access-control-allow-origin'), OLD, '깃허브 주소도 됨');
ok = false; const bad = await ask({ Origin: GAME }); assert.equal(bad.status, 502); assert.ok(!(await bad.text()).includes('secret'));
console.log('relayserver ok');
