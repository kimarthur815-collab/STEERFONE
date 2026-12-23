# 다섯 단계 모두: 오류 없이 그려지나 · 부수고 처음부터 하면 그물 자리가 똑같이 돌아오나
import sys, json, time, os
D=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[D,os.path.dirname(D)]
from boot import boot
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    for q in sys.argv[1].split(','):
        logs=[]; b,g=boot(p,q,'city',800,450,'sport'); g.on('console',lambda m: logs.append((m.type+': '+m.text)[:260]) if m.type in('error','warning') else None); g.on('pageerror',lambda e: logs.append('PAGE '+str(e)[:260])); g.wait_for_timeout(2500)
        g.evaluate("""()=>{document.querySelector('#lbMain .kb').click();document.querySelector('#mModes [data-v="free"]').click();document.getElementById('startBtn').click();document.getElementById('pkNext').click();document.querySelector('#mapCards .mapcard.on').click();}"""); g.wait_for_timeout(1000)
        r=g.evaluate("""()=>{const S=__sf,W=S.world,C=W.cityW,c=S.car,t=S.track,T=C.view.towers,D=C.view.data;step(2,1);const M=T.bats.map(B=>B.mesh._matricesTexture.image.data),spin=T.bats.map(B=>new Set(B.spins.map(s=>s.id))),m0=M.map(a=>a.slice()),d0=T.bats.map(B=>B.data.slice());
          for(const p of D.props.filter((_, i)=>i%5===0)){const a=Math.random()*6.28;p.gone=14;C.props.hit(p,Math.cos(a)*25,Math.sin(a)*25,0.3)}
          const B=t.obstacles.list.filter(o=>o.it&&o.it.k!=='lamp'&&o.it.k!=='pier'&&o.z<12);for(let k=0;k<6;k++){const o=B[Math.floor(Math.random()*B.length)],b=o.it,h=Math.atan2(o.y-b.y,o.x-b.x);c.reset(o.x+Math.cos(h)*(o.r+5),o.y+Math.sin(h)*(o.r+5),h+Math.PI,9.7);const q=t.closest(c.x,c.y,-1,9.7,{});c.hint=q.i;c.goOut(q.s,t,false);c.tumble.v=[-Math.cos(h)*24,-Math.sin(h)*24,0];step(8,0);step(1,1);c.dmg.revive();}
          const diff=()=>{let n=0,e=0;T.bats.forEach((B,j)=>{for(let i=0;i<m0[j].length;i++)if(Math.abs(M[j][i]-m0[j][i])>1e-4&&!spin[j].has(i>>4))n++;for(let i=0;i<d0[j].length;i++)if(Math.abs(B.data[i]-d0[j][i])>1e-4)e++;});return [n,e]};
          const a=diff();document.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',key:'Escape',bubbles:true}));window.__diff=diff;return JSON.stringify(['바뀐 수',a,'깬 자리',C.hits])}"""); g.screenshot(path=f'/tmp/aq_{q}.jpg',type='jpeg',quality=88,timeout=200000)
        g.wait_for_timeout(300); g.evaluate("()=>document.getElementById('pzRestart').click()"); g.wait_for_timeout(500); g.evaluate("()=>step(3,1)")
        print(q,r,'처음부터 뒤',g.evaluate("()=>JSON.stringify([__diff(),__sf.world.cityW.props.L.length,__sf.world.cityW.view.life.brk.bits.live])"),'로그',[l for l in logs if 'GPU stall' not in l][:4]); b.close()
