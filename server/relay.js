// 중계 비밀번호 서버 (v0.207 사용자 "9.해") — Cloudflare Worker 'relay' (https://relay.steerfone.workers.dev)
// 폰과 PC가 서로 바로 못 닿는 망이면 Cloudflare TURN이 가운데서 전달해 줌. 거기 들어갈 하루짜리 이름·비밀번호를 만들어 게임에 줌 (js/net.js TURN)
// 진짜 열쇠(TURN_KEY_TOKEN)는 이 서버 설정에만 있고 저장소에는 없음. 고쳐서 다시 올리는 법: docs/handoff.md
const GAMES = ['https://steerfone.pages.dev', 'https://kimarthur815-collab.github.io'], DAY = 86400; // 새 주소 · 깃허브 주소

export default {
  async fetch(req, env) {
    const from = req.headers.get('Origin');
    if (!GAMES.includes(from) || req.method !== 'GET') return new Response('STEERFONE', { status: 403 }); // (게임 말고 다른 사이트는 못 씀)
    const out = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': from, 'Cache-Control': 'no-store', Vary: 'Origin' } });
    if (!(await env.LIMIT.limit({ key: req.headers.get('CF-Connecting-IP') || '' })).success) return out(429, {}); // 한 인터넷에서 1분에 30번까지
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, { method: 'POST', headers: { Authorization: `Bearer ${env.TURN_KEY_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: DAY }) });
    if (!r.ok) return out(502, {});
    const { iceServers } = await r.json(), turn = iceServers.find((s) => s.credential);
    // 길 셋만: 빠른 것(UDP 3478) · UDP를 막는 망(TCP 80) · 웹만 되는 망(TLS 443). 많으면 연결이 느려짐
    return out(200, { iceServers: [{ urls: turn.urls.filter((u) => /:3478\?transport=udp|:80\?transport=tcp|^turns:.*:443\?/.test(u)), username: turn.username, credential: turn.credential }], ttl: DAY });
  },
};
