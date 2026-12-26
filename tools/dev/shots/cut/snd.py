# 필살기를 켠 뒤 어떤 소리가 언제(진짜 초) 나는지: snd.py <탈것들> <맵> [act=classic:3.0]   (SPORT=8126 이면 지금 올라가 있는 판)
import sys, os, time
src=open('/home/claude/work/cut/ur.py').read(); kinds, mp = sys.argv[1:3]; act=sys.argv[3] if len(sys.argv)>3 else ''; T=os.environ.get('ST','4.6')
sys.argv=['ur.py','snd',kinds,mp,'min','480x270',T]+([act] if act else [])
if os.environ.get('SPORT'): src=src.replace("port='8127'","port='"+os.environ['SPORT']+"'")
src=src.replace('S.UCUT.slot[0] ? ','S.UCUT && S.UCUT.slot[0] ? ')
WRAP='''() => { const S = __sf, x = S.sfx; window._L = []; window._t0 = null; if (!x._w) { x._w = x.play; x.play = function (k, v, r) { if (window._t0 !== null) window._L.push([+(window._n / 60).toFixed(2), k, +(r || 1).toFixed(2), +(v || 0).toFixed(2)]); return x._w.apply(this, arguments); }; } window._n = 0; }'''
SHOW='''() => JSON.stringify([__sf.car, ...__sf.others].map((o) => [o.kind, o.throws || 0, o.grabs || 0, o.drops || 0, o.thrown ? 1 : 0, o.held ? 1 : 0, o.th ? o.th.ph : -1])) + '\\n' + window._L.filter((a) => !/step|hoof|exhaust|shift|stage/.test(a[1])).map((a) => a.join(' ')).join(' | ')'''
src=src.replace('ti(24); opt(','ti(24); g.evaluate(WRAP); opt(')
src=src.replace('__sf.car.ult.req = true; }"); done=0.0','__sf.car.ult.req = true; window._t0 = 0; }"); done=0.0')
a=src.index('        if n>2: g.evaluate(f"U.fine({n-2})")'); b=src.index('    for kd in KS:')
src=src[:a]+'        g.evaluate("(n) => { for (let i = 0; i < n; i++) { window._n = (window._n || 0) + 1; U.fine(1); } }", n)\n'+src[b:]
src=src.replace('print(errs[:5]); b.close()','print(errs[:5]); b.close(); sys.exit()').replace('ti(10)\n','print(kd, g.evaluate(SHOW)); ti(10)\n').replace("g.screenshot(path=f,type='jpeg',quality=90,timeout=600000)",'None')
exec(compile(src,'snd','exec'))
