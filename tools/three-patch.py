"""vendor/three.module.min.js (r187)를 조금 고침 (three를 새 판으로 바꾸면 다시 돌릴 것. 이미 고친 데는 건너뜀)
   1) '그리지 않고 셰이더만 준비하기': renderer.warm = (program, material, geometry, object) => {}
      켜 둔 동안은 그리기를 부르면 셰이더를 만들라고 시키기만 하고(기다리지 않음) 실제로 그리지는 않음 → 한 화면에 나올 셰이더를 한꺼번에 나란히 준비 (js/warm.js)
   2) 다 쓴 셰이더를 안 버림: 맵을 바꿔 재질을 버려도 만든 셰이더는 남겨서, 다음 맵·돌아온 맵이 바로 씀 (맵마다 만드는 데 0.5~수 초였음)
   3) renderer.upload(그물): 그물 하나만 미리 그래픽 카드에 올림 (한꺼번에 올리느라 멈추지 않게 하나씩)
   4) 셰이더 글을 빨리, 짧게 (tools/three-text.js): 조각(#include)은 한 번만 다듬어 이어 붙이고, 설명·빈칸·안 쓰는 #if 갈래를 뺌 → 그래픽 카드로 보내는 글이 1/4. 뜻은 그대로.
      글이 똑같은 셰이더는 하나만 만들어 같이 씀 (꼭짓점 셰이더의 1/4)"""
import pathlib
p = pathlib.Path(__file__).resolve().parent.parent / 'vendor/three.module.min.js'
s = p.read_text()
HERE = pathlib.Path(__file__).resolve().parent
TEXT = '\n' + ''.join(l for l in (HERE / 'three-text.js').read_text().splitlines(True) if not l.startswith('//'))
P = [
    ('let pa=!1,ci=!1,Ei=!1,re=He.getUniforms()', 'if(R.warm)return R.warm(He,O,V,z),null;let pa=!1,ci=!1,Ei=!1,re=He.getUniforms()'),
    ('dt=dm(T,N,V,O,z);ft.setMaterial(O,Rt);', 'dt=dm(T,N,V,O,z);if(dt===null)return;ft.setMaterial(O,Rt);'),
    ('function y(x){if(--x.usedTimes===0){let b=c.indexOf(x);c[b]=c[c.length-1],c.pop(),h.delete(x.cacheKey),x.destroy()}}', 'function y(x){--x.usedTimes}'),
    ('this.compile=function(T,N,V=null){', 'this.upload=function(T){it.update(T)},this.compile=function(T,N,V=null){'),
    ('for(let n of e)n.usedTimes--,n.usedTimes===0&&this.shaderCache.delete(n.code);', 'for(let n of e)n.usedTimes--;'),
    ('a=ed(a),a=Wp(a,e),a=Xp(a,e),o=ed(o),o=Wp(o,e),o=Xp(o,e),a=qp(a),o=qp(o),', 'a=sfText(a,e),o=sfText(o,e),'),
    ('function Yp(s){let t=`precision', TEXT + 'function Yp(s){let t=`precision'),
    ('let v=g+_+a,S=g+m+o,', 'let v=sfCut(g+_+a),S=sfCut(g+m+o),'),
    ('y=Gp(i,i.VERTEX_SHADER,v),E=Gp(i,i.FRAGMENT_SHADER,S)', 'y=sfOne(sfS,i,i.VERTEX_SHADER,v),E=sfOne(sfS,i,i.FRAGMENT_SHADER,S)'),
    ('function _S(s,t,e,n){', 'function _S(s,t,e,n,sfS){'),
    ('new _S(s,b,x,i)', 'new _S(s,b,x,i,sfS)'),
    ('function yS(s,t,e,n,i,r){let a=new Is,', 'function yS(s,t,e,n,i,r){let sfS=new Map,a=new Is,'),
    ('i.deleteShader(y),i.deleteShader(E),', ''),
]
for a, b in P:
    if s.count(b) == 1 if b else a not in s: print('이미 고쳐져 있음:', b[:40]); continue
    assert s.count(a) == 1, f'자리를 못 찾음 (three 판이 바뀜): {a[:60]}'
    s = s.replace(a, b); print('고침:', b[:40])
p.write_text(s)
