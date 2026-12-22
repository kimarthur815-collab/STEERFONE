# 날아간 물건이 어떻게 굴러 눕나: python3 fly.py 화질 종류,…
import sys, json, time, os
D=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[D,os.path.dirname(D)]
from boot import boot
from playwright.sync_api import sync_playwright
q=sys.argv[1]
with sync_playwright() as p:
    b,g=boot(p,q,'city',800,450,'sport'); g.wait_for_timeout(2500); errs=[]
    g.on('console',lambda m: errs.append(m.text[:300]) if m.type=='error' else None); g.on('pageerror',lambda e: errs.append(str(e)[:300]))
    g.evaluate("""()=>{document.querySelector('#lbMain .kb').click();document.querySelector('#mModes [data-v="free"]').click();document.getElementById('startBtn').click();document.getElementById('pkNext').click();document.querySelector('#mapCards .mapcard.on').click();document.getElementById('hud').style.display='none';document.getElementById('tip').style.display='none'}"""); g.wait_for_timeout(1200)
    for k in sys.argv[2].split(','):
        r=g.evaluate("""(kk)=>{const S=__sf,W=S.world,c=S.car,t=S.track,O=t.obstacles.list;W.film=null;W.debugTod=0.47;W.cityW.rain=0;W.cityW.reset();const P=W.cityW.view.data.props.filter(p=>p.k===kk);let o=null,h=0;const free=(x,y,z,r)=>!O.some(s=>s.z<z+2&&s.z+s.h>z&&Math.hypot(s.x-x,s.y-y)<s.r+r);
          for(const p of P){for(let i=0;i<16&&!o;i++){const a=i*Math.PI/8;let ok=true;for(let d=-10;d<=14;d+=1.5){if(Math.abs(d)<2.5)continue;const x=p.x-Math.cos(a)*d,y=p.y-Math.sin(a)*d,q=t.closest(x,y,-1,p.z);if(!free(x,y,p.z,1.6)||(Math.abs(q.d)<9&&Math.abs(q.z-p.z)<4)){ok=false;break}}if(ok){o=p;h=a}}if(o)break}
          if(!o)return 'none '+P.length;const x=o.x-Math.cos(h)*12,y=o.y-Math.sin(h)*12,q=t.closest(x,y,-1,o.z);c.reset(x,y,h,o.z);c.hint=q.i;c.dmg.revive();c.goOut(q.s,t,false);c.tumble.v=[Math.cos(h)*20,Math.sin(h)*20,0];W._camYaw=undefined;let n=0;for(;n<40&&!(o.gone>0);n++){step(1,0);W.cityW.view.update(1/30,W.camera.position)}window.__o=o;window.__h=h;window.__b=W.cityW.props.L.find(e=>e.p===o);
          let best=0,bs=1;for(const s of [1,-1]){let d=2;for(;d<13;d+=1){const x=o.x+Math.cos(h)*5-Math.sin(h)*d*s,y=o.y+Math.sin(h)*5+Math.cos(h)*d*s;if(!free(x,y,o.z,.6))break}if(d>best){best=d;bs=s}}const D=Math.max(4,best-1.5),vx=o.x+Math.cos(h)*4-Math.sin(h)*D*bs,vy=o.y+Math.sin(h)*4+Math.cos(h)*D*bs;W.film=()=>{const e=__b&&__b.c;return {pos:[vx,o.z+2.4,-vy],look:e?[e.x,Math.max(o.z+1,e.y),e.z]:[o.x+Math.cos(h)*3,o.z+2,-(o.y+Math.sin(h)*3)],fov:66}};return JSON.stringify([kk,n,+(+o.gone||0).toFixed(1),Math.round(c.kmh),+D.toFixed(1)])}""",k); print(r)
        for j,m in enumerate([5,8,12,30,60]):
            s=g.evaluate("""(m)=>{const W=__sf.world;for(let i=0;i<m;i++){const l=i===m-1;step(1,l?1:0);if(!l)W.cityW.view.update(1/30,W.camera.position)}const b=__b;return b&&b.c?JSON.stringify([+b.t.toFixed(2),+(b.c.x-__o.x).toFixed(1),+(b.c.y-__o.z).toFixed(2),+(-b.c.z-__o.y).toFixed(1),'v',+b.v.length().toFixed(2),'w',+b.w.length().toFixed(2),'still',+b.still.toFixed(2)]):b?'tree '+b.t.toFixed(2):'-'}""",m); print('  ',s)
            g.screenshot(path=f'/tmp/fl_{k}_{j}.jpg',type='jpeg',quality=88,timeout=200000)
    print('errors',errs[:5]); b.close()
