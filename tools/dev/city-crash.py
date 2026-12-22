# 건물에 박는 장면: python3 crash.py 화질 이름 시속 "x:y:각" [탈것] — 부딪힌 뒤 0.1·0.4·1·3초 (쫓아가는 카메라) + 옆에서 본 사진
import sys, json, time, os
D=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[D,os.path.dirname(D)]
from boot import boot
from playwright.sync_api import sync_playwright
q,name,kmh,pos=sys.argv[1:5]; car=sys.argv[5] if len(sys.argv)>5 else 'sport'; W,H=(int(v) for v in os.environ.get('WH','960x540').split('x'))
with sync_playwright() as p:
    b,g=boot(p,q,'city',W,H,car); g.wait_for_timeout(2500)
    g.evaluate("""()=>{document.querySelector('#lbMain .kb').click();document.querySelector('#mModes [data-v="free"]').click();document.getElementById('startBtn').click();document.getElementById('pkNext').click();document.querySelector('#mapCards .mapcard.on').click();document.getElementById('hud').style.display='none';document.getElementById('tip').style.display='none'}"""); g.wait_for_timeout(1200)
    for n,a in enumerate(pos.split(',')):
        x,y,h=(float(v) for v in a.split(':'))
        r=g.evaluate("""([x,y,h,v])=>{const S=__sf,W=S.world,c=S.car,t=S.track,z=W.terrain.heightAt(x,y);W.film=null;W.debugTod=0.47;W.cityW.rain=0;S.TEST.nos=1;c.reset(x,y,h*Math.PI/180,z);const q=t.closest(x,y,-1,z);c.hint=q.i;c.goOut(q.s,t,false);c.tumble.v=[Math.cos(h*Math.PI/180)*v,Math.sin(h*Math.PI/180)*v,0];W._camYaw=undefined;c.dmg.revive();const H0=W.cityW.hits;let k=0;for(;k<90&&W.cityW.hits===H0;k++)step(1,0);window._k=k;return [k,W.cityW.hits,+c.x.toFixed(1),+c.y.toFixed(1)]}""",[x,y,h,float(kmh)/3.6]); print(a,r)
        for j,m in enumerate([2,9,18,60]+([260] if os.environ.get('REST') else [])):
            g.evaluate("(m)=>{const W=__sf.world;for(let k=0;k<m;k++){__sf.KB.w=false;const l=k===m-1;step(1,l?1:0);if(!l)W.cityW.view.update(1/30,W.camera.position)}}",m); g.screenshot(path=f'/tmp/cr_{q}_{name}{n}_{j}.jpg',type='jpeg',quality=90,timeout=200000)
        if os.environ.get('CLOSE'): # 바닥 가까이에서
            g.evaluate("""()=>{const W=__sf.world,U=W.cityW.U,A=U.uHitA.value,i=(W.cityW.hits-1)%A.length,h=A[i],c=__sf.car;const dx=c.x-h.x,dy=-c.y-h.z,l=Math.hypot(dx,dy)||1,nx=dx/l,nz=dy/l;W.film=()=>({pos:[h.x+nx*3.0+nz*2.4,10.6,h.z+nz*3.0-nx*2.4],look:[h.x+nx*.4,10.2,h.z+nz*.4],fov:55});step(1,1)}"""); g.screenshot(path=f'/tmp/cr_{q}_{name}{n}_c.jpg',type='jpeg',quality=90,timeout=200000); g.evaluate("()=>{__sf.world.film=null}")
        g.evaluate("""()=>{const W=__sf.world,U=W.cityW.U,A=(U.uHitA||U.uHit).value,i=(W.cityW.hits-1)%A.length,h=A[i],c=__sf.car;const dx=c.x-h.x,dy=-c.y-h.z,l=Math.hypot(dx,dy)||1,nx=dx/l,nz=dy/l;W.film=()=>({pos:[h.x+nx*4.6-nz*2.6,h.y+1.0,h.z+nz*4.6+nx*2.6],look:[h.x,h.y+.5,h.z],fov:58});step(1,1)}"""); g.screenshot(path=f'/tmp/cr_{q}_{name}{n}_s.jpg',type='jpeg',quality=90,timeout=200000); g.evaluate("()=>{__sf.world.film=null}")
    b.close()
