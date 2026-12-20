"""끝 화면 로고 두 장 (투명 배경) → logo1.png · logo2.png"""
import os
from playwright.sync_api import sync_playwright
OUT=os.environ.get('PROMO','/tmp/promo')+'/'; os.makedirs(OUT,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); g=b.new_context(locale='ko-KR', viewport={'width':1920,'height':1080}).new_page()
    for n in (1,2): g.goto(f'http://127.0.0.1:8126/logo{n}.html'); g.evaluate("document.fonts.ready"); g.wait_for_timeout(800); g.screenshot(path=f'{OUT}logo{n}.png',omit_background=True)
    b.close()
