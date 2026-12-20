"""끝 화면 로고 두 장 (투명 배경): 글자 → logo1.png · 주소 → logo2.png"""
import os
from playwright.sync_api import sync_playwright
OUT=os.environ.get('PROMO','/tmp/promo')+'/'; os.makedirs(OUT,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-first-run']); g=b.new_context(viewport={'width':1920,'height':1080}).new_page()
    g.goto('http://127.0.0.1:8126/tools/promo/logo.html'); g.evaluate("document.fonts.ready"); g.wait_for_timeout(600)
    for n,hide in ((1,'.u'),(2,'.mark')):
        g.evaluate("(h)=>{for(const e of document.querySelectorAll('.mark,.u'))e.style.visibility=e.matches(h)?'hidden':''}",hide); g.screenshot(path=f'{OUT}logo{n}.png',omit_background=True)
    b.close()
