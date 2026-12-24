// ==================== 오토바이 앞머리 (오토바이 좌표 m: 앞 −z · 오른쪽 +x) — 게임 모델의 핸들·거울 자리에 맞춤 ====================
static const v3 BAR0={.118f,.990f,-.468f}, BAR1={.400f,.9215f,-.3365f}; // 핸들 막대 축 (오른쪽)
static const v3 DASH={0,1.0140f,-.5640f}, DN={0,.4650f,.8853f}; // 계기판 가운데 · 보는 쪽
static inline float ext(float d2,float y,float h,float r){ float a=d2+r,b=fabsf(y)-h+r; return mn(mx(a,b),0)+sqrtf(mx(a,0)*mx(a,0)+mx(b,0)*mx(b,0))-r; }
static inline float c2(float x,float y,float r){ return sqrtf(x*x+y*y)-r; }
static inline float s2(float x,float y,float ax,float ay,float bx,float by,float r){ float px=x-ax,py=y-ay,dx=bx-ax,dy=by-ay,h=cl((px*dx+py*dy)/(dx*dx+dy*dy),0,1); return sqrtf((px-dx*h)*(px-dx*h)+(py-dy*h)*(py-dy*h))-r; }
static inline float b2(float x,float y,float a,float b,float r){ float dx=fabsf(x)-a+r,dy=fabsf(y)-b+r; return sqrtf(mx(dx,0)*mx(dx,0)+mx(dy,0)*mx(dy,0))+mn(mx(dx,dy),0)-r; }
static inline float hex2(float x,float y,float r){ x=fabsf(x); y=fabsf(y); return mx(x*.8660f+y*.5f,y)-r; }
static H cock(v3 p){
  int R=p.x>=0; v3 s=V(fabsf(p.x),p.y,p.z); H h=Hh(1e9,0);
  // 위 삼각 받침 (조향축 틀: y = 축 위쪽, z = 탄 사람 쪽)
  Fr T={{0,.9840f,-.4270f},{1,0,0},{0,.9131f,.4078f},{0,-.4078f,.9131f}}; v3 q=lo(T,s);
  if(fabsf(q.y)<.07f&&q.x<.19f&&fabsf(q.z)<.12f){
    float d2=smin(smin(c2(q.x,q.z,.0290f),c2(q.x-.105f,q.z-.004f,.0345f),.020f),s2(q.x,q.z,0,0,.105f,.004f,.0190f),.010f); d2=smin(d2,s2(q.x,q.z,0,-.034f,.030f,-.024f,.0150f),.016f);
    float d=ext(d2,q.y,.0115f,.0030f); float pk=s2(q.x,q.z,.0400f,.0005f,.0640f,.0020f,.0085f); d=smax(d,-ext(pk,q.y-.0125f,.0075f,.0012f),.0014f); h=U(h,Hh(d,pk<.0006f&&q.y<.0098f?M_BLACK:M_ANOD));
    { float e=fabsf(d2+.0032f)-.0004f; if(e<0&&q.y>.0105f) h.m=M_ALU; } // 깎아 낸 모서리
    // 조향축 너트
    float n=ext(hex2(q.x,q.z,.0150f),q.y-.0165f,.0060f,.0012f); n=smax(n,-ext(c2(q.x,q.z,.0085f),q.y-.0225f,.0070f,.0006f),.0006f); h=U(h,Hh(n,M_ALU)); h=U(h,Hh(ext(c2(q.x,q.z,.0190f),q.y-.0118f,.0022f,.0008f),M_STEEL));
    // 앞바퀴 받침 뚜껑 (금색) + 조절 꼭지
    float x=q.x-.105f,z=q.z-.004f; h=U(h,Hh(ext(c2(x,z,.0270f),q.y-.0140f,.0120f,.0014f),M_STEEL)); float cp=ext(c2(x,z,.0238f),q.y-.0270f,.0050f,.0016f); cp=smax(cp,-(fabsf(c2(x,z,.0165f))-.0011f)-(q.y>.0290f?0:1),.0004f); h=U(h,Hh(cp,M_GOLD)); h=U(h,Hh(ext(hex2(x,z,.0088f),q.y-.0350f,.0050f,.0010f),R?M_BLUE:M_BLUE)); h=U(h,Hh(ext(c2(x,z,.0042f),q.y-.0410f,.0036f,.0008f),M_GOLD));
    // 조임 볼트 (뒤쪽)
    { v3 b=V(q.x-.105f,q.y,q.z-.0365f); float a=atan2f(b.x,b.y)*0; (void)a; h=U(h,Hh(ext(c2(b.x+.012f,b.y,.0040f),b.z,.0030f,.0008f),M_STEEL)); h=U(h,Hh(ext(c2(b.x-.012f,b.y,.0040f),b.z,.0030f,.0008f),M_STEEL)); }
    // 앞바퀴 받침대(관)와 핸들 물림쇠
    h=U(h,Hh(ext(c2(x,z,.0258f),q.y+.0350f,.0300f,.0010f),M_GOLD)); float ck=ext(c2(x,z,.0355f),q.y+.0300f,.0135f,.0030f); h=U(h,Hh(ck,M_ANOD)); }
  // 시동 열쇠
  { Fr K={{0,.9995f,-.4760f},{1,0,0},{0,.9131f,.4078f},{0,-.4078f,.9131f}}; v3 k=lo(K,p); if(len(k)<.09f){ h=U(h,Hh(ext(c2(k.x,k.z,.0190f),k.y+.0040f,.0110f,.0030f),M_BLACK)); float rg=ext(c2(k.x,k.z,.0150f),k.y-.0078f,.0024f,.0010f); h=U(h,Hh(rg,M_ALU)); h=U(h,Hh(ext(c2(k.x,k.z,.0105f),k.y-.0100f,.0012f,.0005f),M_BLACK));
    h=U(h,Hh(rbox(sub(k,V(0,.0180f,0)),V(.0010f,.0100f,.0036f),.0006f),M_STEEL)); float hd=ext(b2(k.y-.0335f,k.z,.0110f,.0125f,.0060f),k.x,.0032f,.0014f); hd=smax(hd,-ext(c2(k.y-.0390f,k.z,.0028f),k.x,.01f,.0002f),.0006f); h=U(h,Hh(hd,M_BLACK)); if(fabsf(hd)<.0004f&&c2(k.y-.0300f,k.z,.0050f)<0) h.m=M_RED; } }
  // 핸들 막대 (틀: z = 바깥쪽, y = 위)
  { Fr B1=mk(BAR0,sub(BAR1,BAR0),V(0,1,0)); v3 b=lo(B1,s); float Lb=len(sub(BAR1,BAR0)), rr=sqrtf(b.x*b.x+b.y*b.y), a=atan2f(b.x,b.y);
    if(rr<.09f&&b.z>-.03f){
      h=U(h,Hh(rcyl(V(b.x,b.y,b.z-.1180f),.0113f,.0800f,.0015f),M_ANOD)); h=U(h,Hh(smin(rcone(s,V(.1180f,.9560f,-.4370f),V(.1540f,.9800f,-.4510f),.0150f,.0140f),rcyl(V(b.x,b.y,b.z-.0480f),.0175f,.0120f,.0030f),.006f),M_ANOD));
      float g0=.1720f,g1=.3060f, gz=(b.z-(g0+g1)*.5f); // 손잡이 고무
      float gr=.0166f; float pat=0; if(fabsf(gz)<.055f){ float u=a*gr/.0056f, v=b.z/.0056f, e=fabsf(sinf((u+v)*1.5708f))*fabsf(sinf((u-v)*1.5708f)); pat=.0008f*ss(.05f,.4f,e); } else pat=.0007f*fabsf(sinf(b.z*3.14159f/.0045f)); h=U(h,Hh(rcyl(V(b.x,b.y,gz),gr+pat-.0004f,(g1-g0)*.5f,.0020f),M_GRIP));
      h=U(h,Hh(rcyl(V(b.x,b.y,b.z-g0-.0005f),.0232f,.0026f,.0018f),M_GRIP)); h=U(h,Hh(rcyl(V(b.x,b.y,b.z-g1+.0010f),.0205f,.0022f,.0016f),M_GRIP));
      float be=rcyl(V(b.x,b.y,b.z-g1-.0170f),.0158f,.0145f,.0030f); be=smax(be,-(fabsf(b.z-g1-.0130f)-.0011f)-(rr>.0138f?0:1),.0004f); h=U(h,Hh(be,M_TINT)); h=U(h,Hh(rcyl(V(b.x,b.y,b.z-g1-.0305f),.0062f,.0030f,.0010f),M_STEEL));
      // 스위치 상자
      v3 w=V(b.x,b.y-.0010f,b.z-.1415f); float bx=rbox(w,V(.0185f,.0190f,.0215f),.0070f); bx=smax(bx,-(fabsf(w.y+.0010f)-.0005f)-(fabsf(w.x)>.0172f||w.z>.02f?0:1),.0004f); h=U(h,Hh(bx,M_BLACK));
      // 단추: 탄 사람 쪽(+z 세계)과 위를 향한 면. 틀 x축이 어느 쪽인지는 막대 방향에서 정해짐
      Fr Fb=mk(add(BAR0,mul(nrm(sub(BAR1,BAR0)),.1415f)),sub(BAR1,BAR0),V(0,1,0)); v3 ex=Fb.x; float sg=ex.z>0?1:-1; v3 k=V(w.x*sg,w.y,w.z); // k.x + = 탄 사람 쪽
      Fr G; (void)G; float c45=.7071f; float u=(k.x+k.y)*c45, v=(k.y-k.x)*c45; // 비스듬한 윗면
      if(R){ h=U(h,Hh(rbox(V(v-.0010f,u-.0215f,k.z-.0055f),V(.0068f,.0040f,.0082f),.0022f),M_RED)); h=U(h,Hh(rbox(V(v-.0010f,u-.0250f,k.z-.0030f),V(.0016f,.0024f,.0026f),.0008f),M_WHITE)); h=U(h,Hh(rbox(V(v+.0010f,u-.0205f,k.z+.0110f),V(.0050f,.0036f,.0046f),.0020f),M_STEEL)); h=U(h,Hh(rbox(V(k.x-.0185f,k.y+.0070f,k.z),V(.0030f,.0045f,.0060f),.0015f),M_YEL)); }
      else { h=U(h,Hh(rbox(V(v-.0010f,u-.0205f,k.z-.0095f),V(.0052f,.0038f,.0052f),.0018f),M_BLUE)); h=U(h,Hh(rbox(V(v-.0010f,u-.0205f,k.z+.0035f),V(.0052f,.0036f,.0045f),.0018f),M_WHITE)); h=U(h,Hh(rbox(V(v-.0010f,u-.0200f,k.z+.0140f),V(.0046f,.0034f,.0036f),.0016f),M_STEEL)); h=U(h,Hh(rbox(V(k.x-.0195f,k.y+.0050f,k.z-.0010f),V(.0040f,.0050f,.0050f),.0020f),M_YEL)); h=U(h,Hh(rbox(V(k.x-.0190f,k.y+.0060f,k.z+.0135f),V(.0032f,.0040f,.0036f),.0014f),M_STEEL)); }
      // 레버 물림쇠
      h=U(h,Hh(rcyl(V(b.x,b.y,b.z-.1010f),.0195f,.0100f,.0025f),M_ANOD)); } }
  // 레버
  { const v3 a0=V(.2130f,.9660f,-.5010f), l[6]={{.2260f,.9620f,-.5140f},{.2560f,.9540f,-.5170f},{.2950f,.9450f,-.4990f},{.3400f,.9360f,-.4700f},{.3780f,.9300f,-.4540f},{.4040f,.9265f,-.4520f}}; const float r[6]={.0080f,.0072f,.0066f,.0062f,.0060f,.0062f};
    if(s.x>.17f&&s.x<.43f){ float d=1e9; for(int i=0;i<5;i++) d=smin(d,rcone(s,l[i],l[i+1],r[i],r[i+1]),.0006f); h=U(h,Hh(d,M_ANOD)); h=U(h,Hh(len(sub(s,V(.4080f,.9262f,-.4520f)))-.0088f,M_ANOD));
      v3 pv=add(BAR0,mul(nrm(sub(BAR1,BAR0)),.1010f)); h=Us(h,Hh(rcone(s,pv,a0,.0130f,.0110f),M_ANOD),.004f); h=U(h,Hh(rcyl(lo(mk(add(a0,V(.004f,0,-.004f)),V(0,1,.1f),V(0,0,1)),s),.0068f,.0135f,.0012f),M_STEEL)); h=U(h,Hh(rcyl(lo(mk(V(.2400f,.9590f,-.5030f),V(.3f,-.1f,1),V(0,1,0)),s),.0075f,.0060f,.0012f),M_RED)); } }
  // 물통 (오른쪽 큰 것 = 브레이크, 왼쪽 작은 것 = 클러치)
  { v3 c=R?V(.1820f,1.0330f,-.5280f):V(.1800f,1.0260f,-.5230f); float r0=R?.0195f:.0150f,hh=R?.0195f:.0140f; Fr F=mk(c,V(0,1,.12f),V(0,0,1)); v3 k=lo(F,s); if(len(k)<.08f){ h=U(h,Hh(rcyl(k,r0,hh,.0025f),M_FLUID)); float cpp=rcyl(V(k.x,k.y,k.z-hh-.0035f),r0+.0022f+.0006f*sinf(atan2f(k.x,k.y)*24),.0062f,.0020f); h=U(h,Hh(cpp,M_BLACK)); h=U(h,Hh(rcyl(V(k.x,k.y,k.z+hh+.0020f),r0*.75f,.0040f,.0010f),M_BLACK)); h=U(h,Hh(seg(s,add(c,V(0,-hh,.004f)),V(.2050f,.9720f,-.4980f),.0062f),M_ANOD)); } }
  // 호스·전선
  if(p.y<1.09f&&p.y>.84f){ float d=bez(s,V(.2040f,.9700f,-.5080f),V(.1700f,.9500f,-.5700f),V(.0900f,.9900f,-.6000f),V(.0300f,.9000f,-.5400f),.0046f,14); h=U(h,Hh(d,M_HOSE)); h=U(h,Hh(rcyl(lo(mk(V(.2010f,.9690f,-.5120f),V(-.4f,-.2f,-.8f),V(0,1,0)),s),.0068f,.0070f,.0010f),R?M_RED:M_BLUE));
    d=bez(s,V(.2350f,.9500f,-.4180f),V(.1950f,.9200f,-.4300f),V(.1500f,.9350f,-.4950f),V(.0700f,.9100f,-.5200f),.0040f,12); h=U(h,Hh(d,M_HOSE)); if(R){ d=bez(p,V(.1880f,1.0100f,-.5280f),V(.2100f,.9900f,-.5400f),V(.2200f,.9750f,-.5250f),V(.2100f,.9700f,-.5050f),.0050f,10); h=U(h,Hh(d,M_HOSE)); } }
  // 계기판
  { Fr D; D.c=DASH; D.z=nrm(DN); D.x=V(1,0,0); D.y=crs(D.z,D.x); v3 k=lo(D,p); if(fabsf(k.x)<.14f&&fabsf(k.y)<.10f&&fabsf(k.z)<.08f){ float d2=b2(k.x,k.y,.0905f-.0060f*ss(.02f,-.05f,k.y),.0535f,.0110f); float d=ext(d2,k.z+.0100f,.0115f,.0038f); float sc=b2(k.x,k.y,.0795f,.0450f,.0035f); d=smax(d,-ext(sc,k.z-.0020f,.0024f,.0004f),.0006f); int m=M_BLACK; if(sc<.0004f&&k.z<.0008f) m=M_GLOSS; else if(d2>-.0085f&&k.z>-.0010f) m=M_GLOSS; h=U(h,Hh(d,m));
      h=U(h,Hh(rbox(V(fabsf(k.x)-.0300f,k.y+.0560f,k.z+.0040f),V(.0100f,.0040f,.0050f),.0020f),M_RUBBER)); h=U(h,Hh(ext(b2(k.x,k.y,.0700f,.0400f,.0150f),k.z+.0330f,.0130f,.0060f),M_BLACK));
      h=U(h,Hh(seg(V(fabsf(k.x),k.y,k.z),V(.0550f,-.0100f,-.0400f),V(.0800f,-.0450f,-.0900f),.0060f),M_BLACK)); } }
  // 거울
  if(s.x>.10f&&p.z<-.55f){ float d=rcone(s,V(.1300f,.9850f,-.6880f),V(.1950f,1.0070f,-.6700f),.0110f,.0080f); d=smin(d,rcone(s,V(.1950f,1.0070f,-.6700f),V(.2700f,1.0480f,-.6480f),.0080f,.0070f),.006f); d=smin(d,ell(sub(s,V(.1300f,.9820f,-.6900f)),V(.0200f,.0120f,.0260f)),.008f); h=U(h,Hh(d,M_BLACK));
    Fr F; F.c=V(.3440f,1.0720f,-.6350f); F.z=nrm(V(-.105f,.193f,.975f)); F.x=nrm(crs(V(-.18f,1,0),F.z)); F.y=crs(F.z,F.x); v3 k=lo(F,s); float t=cl((k.x+.0800f)/.1600f,0,1); float hh=.0400f*(1-.42f*t*t); // 바깥으로 갈수록 좁아짐
    float e2=b2(k.x,k.y-.0040f*t,.0800f,hh,.0260f); float bulge=.0260f*sqrtf(cl(1-powf(fabsf(k.x)/.090f,2.4f),0,1)*cl(1-powf(fabsf(k.y)/(hh*1.15f),2.4f),0,1)); float body=smax(e2,smax(k.z-.0060f,-k.z-bulge,.004f),.006f); float gl=b2(k.x,k.y-.0040f*t,.0745f,hh-.0055f,.0215f); body=smax(body,-ext(gl,k.z-.0070f,.0024f,.0003f),.0006f); int m=M_GLOSS; if(gl<.0002f&&k.z>.002f) m=M_MIRROR; h=U(h,Hh(body*.92f,m)); }
  return h; }
