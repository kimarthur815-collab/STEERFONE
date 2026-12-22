// 받은 파일을 기기에 저장해 두고 다음부터는 그것으로 바로 엶 (v0.202 사용자 "로딩시간 1초로 아예 기다릴 일 없게")
//   주소 뒤에 ?v=내용값이 붙은 파일(코드·모델·그림·소리): 내용이 바뀌면 값도 바뀌므로 저장한 것을 그대로 씀. 저장하기 전에 내용값이 맞는지 봄 (tools/build.mjs와 같은 셈)
//   페이지(html): 새 판이 있을 수 있어 먼저 서버에 물어보고, 0.5초 안에 답이 없거나 인터넷이 끊겼으면 저장해 둔 것
const NAME = 'steerfone';
addEventListener('install', () => skipWaiting());
addEventListener('activate', (e) => e.waitUntil(Promise.all([clients.claim(), registration.navigationPreload && registration.navigationPreload.enable()])));
addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range')) return; // (노래는 조금씩 나눠 받아서 그냥 둠)
  if (r.mode === 'navigate') e.respondWith(page(e, u)); else if (u.searchParams.has('v')) e.respondWith(kept(e));
});
async function page(e, u) {
  const c = await caches.open(NAME), key = u.origin + u.pathname, old = await c.match(key);
  const net = (async () => { const a = (await e.preloadResponse) || (await fetch(e.request)); if (a.ok && !a.redirected) await c.put(key, a.clone()); return a.ok || !old ? a : old; })();
  e.waitUntil(net.catch(() => {}));
  return old ? Promise.race([net.catch(() => old), new Promise((f) => setTimeout(() => f(old), 500))]) : net;
}
async function kept(e) {
  const url = e.request.url, c = await caches.open(NAME), had = await c.match(url); if (had) return had;
  const a = await fetch(e.request); if (a.status === 200) e.waitUntil(save(c, url, a.clone())); return a;
}
async function save(c, url, a) {
  const b = a.clone(), sum = new Uint8Array(await crypto.subtle.digest('SHA-256', await a.arrayBuffer()));
  if ([...sum.slice(0, 4)].map((x) => x.toString(16).padStart(2, '0')).join('') !== new URL(url).searchParams.get('v')) return;
  await c.put(url, b); for (const q of await c.keys(url, { ignoreSearch: true })) if (q.url !== url) await c.delete(q); // (같은 파일의 옛 판은 지움)
}
// 처음 온 날: 이 저장꾼이 생기기 전에 이미 받은 것들도 저장 (js/main.js가 목록을 보냄). 다 저장됐으면 알려 줌
addEventListener('message', (e) => { if (Array.isArray(e.data)) e.waitUntil((async () => { const c = await caches.open(NAME); let n = 0; for (const url of e.data) if (await c.match(url)) n++; else try { const a = await fetch(url, { cache: 'force-cache' }); if (a.status === 200) { if (new URL(url).searchParams.has('v')) await save(c, url, a); else await c.put(url, a); if (await c.match(url)) n++; } } catch (x) { /* 다음에 */ } if (n === e.data.length && e.source) e.source.postMessage('kept'); })()); });
