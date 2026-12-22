"""글자 그림 만들기 → /tmp/promo_v/t/<이름>.png (투명 배경, 1080×1920)"""
import os
from playwright.sync_api import sync_playwright
O='/tmp/promo_v/t/'; os.makedirs(O,exist_ok=True)
A=lambda t,s='': f'<div class="a">{t}</div>'+(f'<div class="b">{s}</div>' if s else '')
T={'v1':A('레이싱 게임인데'),'v2':A('말이 나옴'),'v3a':A('사람도'),'v3b':A('썰매도'),'v3c':A('<i>RC</i>카도'),'v3d':A('로봇도'),
 'v4':A('핸들은 폰'),'v4b':A('핸들은 폰','기울이면 꺾임'),'v5':A('해안 고가','산길과 바다'),'v6':A('사막 협곡','점프대와 지름길'),'v7':A('겨울 산장','얼음길'),'v8':A('도시','새 맵'),'v10':A('박으면 깨짐'),
 'v12':'<div class="m">STEER<br>FONE</div>','v12b':'<div class="m">STEER<br>FONE</div><div class="c">설치 없이 바로</div><div class="u">kimarthur815-collab.github.io/STEERFONE</div>'}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-first-run']); g=b.new_context(viewport={'width':1080,'height':1920}).new_page()
    g.route('**/text.html',lambda r:r.fulfill(path=os.path.dirname(os.path.abspath(__file__))+'/text.html',content_type='text/html')); g.goto('http://127.0.0.1:8126/text.html')
    for k,h in T.items():
        g.evaluate("(h)=>{document.body.innerHTML=h}",h); g.evaluate("document.fonts.ready"); g.wait_for_timeout(120); g.screenshot(path=f'{O}{k}.png',omit_background=True)
        print(k,g.evaluate("[...document.body.children].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.right),Math.round(r.top),Math.round(r.bottom)]})"))
    b.close()
