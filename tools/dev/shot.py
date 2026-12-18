#!/usr/bin/env python3
"""화면 한 장 예시: python3 tools/dev/shot.py 맵 탈것 코스거리(m) 시속 나갈파일.jpg [그래픽] — 자유 주행에서 그 자리에 차를 놓고 찍음"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from boot import boot
from playwright.sync_api import sync_playwright
mp, car, s, kmh, out = sys.argv[1:6]; q = sys.argv[6] if len(sys.argv) > 6 else 'low'
with sync_playwright() as p:
    b, g = boot(p, q, mp, 1280, 720, car); g.wait_for_timeout(4000)
    g.evaluate("""()=>{document.querySelector('.lb-act .kb').click();document.querySelector('#menu [data-k="mode"][data-v="free"]').click();document.getElementById('startBtn').click();document.getElementById('pkNext').click();document.querySelector('#mapCards .mapcard.on').click();step(20,0)}""")
    g.evaluate(f"""()=>{{const c=__sf.car,t=__sf.track,k=Math.round({s}/t.seg)%t.count;c.reset(t.x[k],t.y[k],Math.atan2(t.ty[k],t.tx[k]),t.z[k]);c.hint=k;c.u={kmh}/3.6;c.gear=4;__sf.world._camYaw=undefined;step(6,1)}}""")
    g.screenshot(path=out, type='jpeg', quality=90, timeout=200000); b.close()
