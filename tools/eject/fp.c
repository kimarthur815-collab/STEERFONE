// 1인칭으로 보이는 것들의 모양: 장갑 낀 팔(오른쪽 — 왼쪽은 거울) · 오토바이 앞머리(핸들·레버·계기판 틀·거울). 거리장 → 그물
// gcc -O3 -march=native -ffast-math -fopenmp fp.c -o fp -lm && ./fp arm|cock 칸크기mm 앞이름
//   나오는 것: .P 자리 · .N 법선 · .M 재질 번호 · .A 그늘 · .J/.W 뼈·무게 (팔만) · .I 삼각형
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <omp.h>
typedef struct { float x, y, z; } v3; typedef struct { float d; int m; } H;
static inline v3 V(float x,float y,float z){ v3 r={x,y,z}; return r; }
static inline v3 add(v3 a,v3 b){ return V(a.x+b.x,a.y+b.y,a.z+b.z); } static inline v3 sub(v3 a,v3 b){ return V(a.x-b.x,a.y-b.y,a.z-b.z); } static inline v3 mul(v3 a,float k){ return V(a.x*k,a.y*k,a.z*k); }
static inline float dot(v3 a,v3 b){ return a.x*b.x+a.y*b.y+a.z*b.z; } static inline float len(v3 a){ return sqrtf(dot(a,a)); } static inline v3 nrm(v3 a){ return mul(a,1/(len(a)+1e-12f)); }
static inline v3 crs(v3 a,v3 b){ return V(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x); }
static inline float cl(float x,float a,float b){ return x<a?a:x>b?b:x; } static inline float mx(float a,float b){ return a>b?a:b; } static inline float mn(float a,float b){ return a<b?a:b; }
static inline float ss(float a,float b,float x){ float t=cl((x-a)/(b-a),0,1); return t*t*(3-2*t); } static inline float mix(float a,float b,float k){ return a+(b-a)*k; } static inline v3 mix3(v3 a,v3 b,float k){ return add(a,mul(sub(b,a),k)); }
static inline float smin(float a,float b,float k){ float h=cl(0.5f+0.5f*(b-a)/k,0,1); return mix(b,a,h)-k*h*(1-h); } static inline float smax(float a,float b,float k){ return -smin(-a,-b,k); }
static inline H U(H a,H b){ return a.d<b.d?a:b; } static inline H Us(H a,H b,float k){ H r=a.d<b.d?a:b; r.d=smin(a.d,b.d,k); return r; } static inline H Hh(float d,int m){ H r={d,m}; return r; }
static float h3(int x,int y,int z){ unsigned n=(unsigned)(x*73856093)^(unsigned)(y*19349663)^(unsigned)(z*83492791); n^=n>>13; n*=1274126177u; n^=n>>16; return (n&0xffffff)/16777215.f; }
static float vn(v3 p){ int i=floorf(p.x),j=floorf(p.y),k=floorf(p.z); float a=p.x-i,b=p.y-j,c=p.z-k; a=a*a*(3-2*a); b=b*b*(3-2*b); c=c*c*(3-2*c);
  #define L(p,q,t) ((p)+((q)-(p))*(t))
  return L(L(L(h3(i,j,k),h3(i+1,j,k),a),L(h3(i,j+1,k),h3(i+1,j+1,k),a),b),L(L(h3(i,j,k+1),h3(i+1,j,k+1),a),L(h3(i,j+1,k+1),h3(i+1,j+1,k+1),a),b),c); }
// 굵기가 변하는 막대
static float rcone(v3 p,v3 a,v3 b,float r1,float r2){ v3 ba=sub(b,a); float l2=dot(ba,ba),rr=r1-r2,a2=l2-rr*rr,il2=1/l2; v3 pa=sub(p,a); float y=dot(pa,ba),z=y-l2; v3 q=sub(mul(pa,l2),mul(ba,y)); float x2=dot(q,q),y2=y*y*l2,z2=z*z*l2,k=(rr>0?1:-1)*rr*rr*x2;
  if((z>0?1:-1)*a2*z2>k) return sqrtf(x2+z2)*il2-r2; if((y>0?1:-1)*a2*y2<k) return sqrtf(x2+y2)*il2-r1; return (sqrtf(x2*a2*il2)+y*rr)*il2-r1; }
static inline float seg(v3 p,v3 a,v3 b,float r){ v3 pa=sub(p,a),ba=sub(b,a); float h=cl(dot(pa,ba)/dot(ba,ba),0,1); return len(sub(pa,mul(ba,h)))-r; }
// 틀 (가운데 c, 축 x·y·z)
typedef struct { v3 c,x,y,z; } Fr; static inline v3 lo(Fr f,v3 p){ v3 q=sub(p,f.c); return V(dot(q,f.x),dot(q,f.y),dot(q,f.z)); }
static Fr mk(v3 c,v3 z,v3 up){ Fr f; f.c=c; f.z=nrm(z); f.x=nrm(crs(up,f.z)); f.y=crs(f.z,f.x); return f; }
static inline float ell(v3 q,v3 r){ float k0=len(V(q.x/r.x,q.y/r.y,q.z/r.z)),k1=len(V(q.x/(r.x*r.x),q.y/(r.y*r.y),q.z/(r.z*r.z))); return k1<1e-9f?-mn(r.x,mn(r.y,r.z)):k0*(k0-1)/k1; }
static inline float rbox(v3 q,v3 b,float r){ v3 d=V(fabsf(q.x)-b.x+r,fabsf(q.y)-b.y+r,fabsf(q.z)-b.z+r); return len(V(mx(d.x,0),mx(d.y,0),mx(d.z,0)))+mn(mx(d.x,mx(d.y,d.z)),0)-r; }
static inline float rcyl(v3 q,float R,float h,float r){ float a=sqrtf(q.x*q.x+q.y*q.y)-R+r,b=fabsf(q.z)-h+r; return mn(mx(a,b),0)+sqrtf(mx(a,0)*mx(a,0)+mx(b,0)*mx(b,0))-r; } // 축 = z
static float bez(v3 p,v3 a,v3 b,v3 c,v3 d,float r,int n){ float e=1e9; v3 o=a; for(int i=1;i<=n;i++){ float t=(float)i/n,u=1-t; v3 q=add(add(mul(a,u*u*u),mul(b,3*u*u*t)),add(mul(c,3*u*t*t),mul(d,t*t*t))); e=mn(e,seg(p,o,q,r)); o=q; } return e; }

// ---------- 재질 번호 (색은 pack.mjs) ----------
enum { M_LEATHER=0, M_TINT=1, M_WHITE=2, M_CARBON=3, M_RUBBER=4, M_PLATE=5, M_STRETCH=6, M_SEAM=7, M_STRAP=8, M_PALM=9, M_ALU=10, M_BLACK=11, M_GRIP=12, M_GOLD=13, M_RED=14, M_GLOSS=15, M_MIRROR=16, M_STEEL=17, M_HOSE=18, M_BLUE=19, M_YEL=20, M_FLUID=21, M_ANOD=22, M_C4=23, M_TAPE=24, M_TERM=25, M_KEY=26 };

// ==================== 팔 ====================
static const v3 MCP[4]={{-.0315f,.0040f,-.0900f},{-.0095f,.0085f,-.0955f},{.0128f,.0055f,-.0905f},{.0330f,-.0020f,-.0800f}};
static const float PL[4][3]={{.0440f,.0275f,.0225f},{.0480f,.0305f,.0235f},{.0440f,.0285f,.0225f},{.0345f,.0215f,.0205f}};
static const float FR[4][4]={{.0136f,.0123f,.0112f,.0098f},{.0139f,.0126f,.0115f,.0100f},{.0134f,.0121f,.0110f,.0096f},{.0121f,.0109f,.0100f,.0089f}};
static const float FAN[4]={-.075f,-.005f,.075f,.165f};
static v3 J[5][4]; static Fr FF[5][3]; // 손가락 마디 자리 · 마디 틀 (z = 뻗는 쪽, y = 등 쪽) — 4 = 엄지
static void joints(void){
  for(int f=0;f<4;f++){ float a=.10f; J[f][0]=MCP[f]; for(int k=0;k<3;k++){ a+=k==0?.06f:k==1?.20f:.15f; v3 d=nrm(V(sinf(FAN[f])*cosf(a),-sinf(a),-cosf(FAN[f])*cosf(a))); J[f][k+1]=add(J[f][k],mul(d,PL[f][k])); FF[f][k]=mk(J[f][k],d,V(0,1,0)); } }
  v3 t0=V(-.0245f,-.0120f,-.0300f), d0=nrm(V(-.70f,-.20f,-.68f)), d1=nrm(V(-.44f,-.20f,-.87f)), d2=nrm(V(-.24f,-.20f,-.95f)); J[4][0]=t0; J[4][1]=add(t0,mul(d0,.0440f)); J[4][2]=add(J[4][1],mul(d1,.0350f)); J[4][3]=add(J[4][2],mul(d2,.0285f));
  v3 up=nrm(V(-.55f,.80f,.18f)); FF[4][0]=mk(J[4][0],d0,up); FF[4][1]=mk(J[4][1],d1,up); FF[4][2]=mk(J[4][2],d2,up); }
static const float TR[4]={.0180f,.0148f,.0134f,.0112f};
// 팔뚝·소매의 단면: 가운데 (0, cy) 반지름 (a, b)
static inline float oval(v3 p,float cy,float a,float b){ float x=p.x/a,y=(p.y-cy)/b,k=sqrtf(x*x+y*y); return (k-1)*mn(a,b)*(k<1?1:mix(1,mx(a,b)/mn(a,b),.5f)); }
static inline float an(v3 p,float cy){ return atan2f(p.x,p.y-cy); } // 0 = 등 쪽, + = 새끼손가락 쪽
static H glove(v3 p){
  // 손바닥: 손목에서 마디까지 네 가닥 + 도톰한 살
  float d=1e9; const v3 w[4]={{-.0165f,-.0010f,.004f},{-.0060f,.0025f,.006f},{.0060f,.0020f,.006f},{.0160f,-.0020f,.004f}}; for(int f=0;f<4;f++){ v3 b=add(MCP[f],V(0,-.0015f,.004f)); d=smin(d,rcone(p,w[f],b,.0185f,FR[f][0]+.0016f),.013f); }
  d=smin(d,ell(lo(mk(V(-.0215f,-.0155f,-.0380f),V(-.45f,0,-1),V(0,1,0)),p),V(.0165f,.0135f,.0300f)),.012f); d=smin(d,ell(sub(p,V(.0215f,-.0135f,-.0360f)),V(.0140f,.0115f,.0300f)),.012f);
  H h=Hh(d,p.y<-.0135f?M_PALM:M_LEATHER);
  // 손가락
  for(int f=0;f<5;f++){
    const float*R=f<4?FR[f]:TR; float e=1e9; for(int k=0;k<3;k++) e=smin(e,rcone(p,J[f][k],J[f][k+1],R[k],R[k+1]),.0035f);
    int m=M_LEATHER; float bd=1e9; int bk=0; for(int k=0;k<3;k++){ float q=seg(p,J[f][k],J[f][k+1],0); if(q<bd){ bd=q; bk=k; } }
    v3 q=lo(FF[f][bk],p); float a=atan2f(q.x,q.y), top=ss(1.55f,1.05f,fabsf(a));
    // 마디 위 주름 (늘어나는 천)
    for(int k=1;k<3;k++){ v3 u=lo(FF[f][k],p); float z=u.z+.001f, g=ss(.0115f,.0085f,fabsf(z)); if(g>0){ e-=top*g*.0011f*(fabsf(sinf(z*3.14159f/.0042f))-.25f); if(top>.45f&&g>.4f) m=M_STRETCH; } }
    // 옆 바느질 줄 (위·아래 가죽이 만나는 데가 살짝 솟음)
    float s=fabsf(fabsf(a)-1.72f); e-=.0008f*ss(.16f,.05f,s); if(s<.10f) m=M_SEAM; else if(fabsf(a)>1.72f) m=M_PALM;
    // 손끝 덧댐
    if(bk==2&&q.z>PL[f<4?f:0][2]*.45f&&fabsf(a)<1.6f){ e-=.0006f; }
    H g=Hh(e,m); h=Us(h,g,f<4?.0060f:.0110f);
    // 첫 마디 등의 단단한 조각
    int pk=f<4?0:1; v3 u=lo(FF[f][pk],p); float Lp=f<4?PL[f][0]:.035f, rr=f<4?(R[0]+R[1])*.5f:(R[1]+R[2])*.5f; v3 c=V(u.x,u.y-rr*.93f,u.z-Lp*(f<4?.56f:.5f));
    float pl=smax(ell(c,V(rr*.74f,.0050f,Lp*(f<4?.31f:.36f))),-(u.y-rr*.86f),.001f); if(f<4||1){ H P=Hh(pl,M_PLATE); float in=fabsf(c.x)-rr*.16f; if(in<0&&fabsf(c.z)<Lp*.2f&&c.y>0) P.d+=.0006f; h=U(h,P); }
    // 둘째 마디 등: 도톰한 가죽
    if(f<4){ v3 t=lo(FF[f][1],p); v3 k=V(t.x,t.y-R[1]*.88f,t.z-PL[f][1]*.52f); H P=Hh(rbox(k,V(R[1]*.60f,.0024f,PL[f][1]*.255f),.0022f)-.0004f,M_LEATHER); if(fabsf(k.z+PL[f][1]*.10f)<.0011f) P.m=M_WHITE; h=Us(h,P,.0010f); }
  }
  // 손등 색 판 (바느질 홈으로 둘러싸임)
  if(p.y>.004f){ float z=-p.z, x=p.x-mix(.0005f,.0010f,cl((z-.012f)/.06f,0,1)), wd=mix(.0125f,.0265f,ss(.010f,.074f,z)); float e=smax(fabsf(x)-wd,smax(z-.0665f,.0135f-z,.003f),.004f); if(e<0){ h.m=M_TINT; h.d-=.0005f; } if(fabsf(e)<.0011f){ h.d+=.0007f; h.m=M_SEAM; } if(e<0&&fabsf(fabsf(x)-wd*.50f)<.0016f&&z<.060f) h.m=M_WHITE; }
  // 주먹 마디 덮개: 고무 받침 위에 탄소 껍데기
  { float g=1e9,b=1e9; v3 qs[4]; for(int f=0;f<4;f++){ v3 c=add(MCP[f],V(0,.0102f+(f==3?-.0010f:0),.0070f)); Fr r=mk(c,V(sinf(FAN[f]*.6f),-.10f,-1),V(MCP[f].x*4.5f,1,0)); v3 q=qs[f]=lo(r,p); float cr=.0021f*ss(.0050f,.0f,fabsf(q.x))*ss(-.020f,.004f,q.z+.004f); g=smin(g,ell(q,V(.0128f,.0072f,.0212f))-cr,.0050f); b=smin(b,ell(sub(q,V(0,-.0030f,-.0010f)),V(.0158f,.0056f,.0250f)),.0060f); }
    for(int f=0;f<3;f++){ v3 q=mul(add(qs[f],qs[f+1]),.5f); g=smax(g,-rbox(V(q.x,q.y,q.z-.0030f),V(.0011f,.02f,.0062f),.001f),.0012f); } // 마디 사이 바람 구멍
    { v3 q=mul(add(qs[1],qs[2]),.5f); g=smax(g,-(fabsf(q.z+.0085f+fabsf(q.x)*.16f)-.0006f)-(q.y>-.002f?0:1),.0004f); } // 가로 이음 줄
    h=Us(h,Hh(b,M_RUBBER),.0016f); h=U(h,Hh(g,M_CARBON)); }
  return h; }
static H arm(v3 p){
  H h=Hh(1e9,0);
  if(p.z<.07f) h=glove(p);
  // 손목 (장갑 천)
  { float t=cl((p.z+.004f)/.034f,0,1); float a=mix(.0335f,.0320f,t),b=mix(.0255f,.0262f,t); float d=smax(oval(p,-.0005f,a,b),fabsf(p.z-.012f)-.024f,.004f); float an0=an(p,0); d-=.0010f*ss(1.5f,1.0f,fabsf(an0))*(fabsf(sinf(p.z*3.14159f/.0052f))-.3f)*ss(.026f,.02f,fabsf(p.z-.004f)); h=Us(h,Hh(d,fabsf(an0)<1.3f?M_STRETCH:M_LEATHER),.010f); }
  float A=an(p,0);
  // 손목 끈
  { float s=p.z-.0205f-.0035f*sinf(A+.6f); float d=smax(oval(p,-.0004f,.0362f,.0292f),fabsf(s)-.0100f,.0022f); float o=oval(p,-.0004f,.0338f,.0268f); d=smax(d,-o,.001f); int m=M_STRAP; if(fabsf(fabsf(s)-.0078f)<.0007f){ m=M_SEAM; } h=U(h,Hh(d,m));
    Fr r=mk(V(.0085f,.0298f,.0205f),V(0,-.06f,-1),V(.26f,1,0)); v3 q=lo(r,p); float t=rbox(q,V(.0150f,.0022f,.0118f),.0018f); int m2=M_RUBBER; if(fabsf(q.x+.0085f)<.0016f) m2=M_TINT; t+=.0005f*(fabsf(fmodf(fabsf(q.x-.004f)+.0011f,.0032f)-.0016f)<.0005f&&q.x>-.004f&&fabsf(q.z)<.009f?1:0); h=U(h,Hh(t,m2)); }
  // 소맷부리 (통 넓은 장갑 목)
  { float z=p.z, t=cl((z-.026f)/.088f,0,1), e=t*t*(3-2*t); float a=mix(.0335f,.0545f,mix(t,e,.5f)), b=mix(.0270f,.0500f,mix(t,e,.5f)); float o=oval(p,0,a,b)*.93f, d=smax(o,-(o+.0030f),.0012f); float cut=z-(.1130f+.0060f*cosf(A)); d=smax(d,cut,.0020f); d=smax(d,.0265f-z,.0025f); { float lip=sqrtf(cut*cut+(o+.0014f)*(o+.0014f))-.0021f; d=smin(d,lip,.0012f); }
    int m=M_LEATHER; float aa=fabsf(A); if(aa<.62f) m=M_TINT; if(fabsf(aa-.66f)<.045f) m=M_WHITE; if(aa>2.0f) m=M_PALM; if(fabsf(aa-.72f)<.016f||fabsf(aa-.60f)<.016f||fabsf(aa-2.0f)<.02f){ d+=.0007f; m=M_SEAM; } if(fabsf(cut+.0070f)<.0007f) d+=.0005f;
    { float n=vn(V(p.x*60,p.y*60,p.z*42)); d-=.0012f*(n-.5f)*ss(.030f,.055f,z); } h=U(h,Hh(d,m));
    // 위 여밈 띠
    float s=z-.0830f-.010f*sinf(A*.9f+.3f); float o2=oval(p,0,a+.0024f,b+.0024f)*.93f; float dd=smax(smax(o2,-(o2+.0022f),.0008f),fabsf(s)-.0105f,.0018f); dd=smax(dd,aa-1.25f,.004f); int mm=M_STRAP; if(fabsf(fabsf(s)-.0083f)<.0007f) mm=M_SEAM; if(A>.35f&&A<.95f) mm=M_RUBBER; h=U(h,Hh(dd,mm));
    // 새끼손가락 쪽 보호대
    v3 q=lo(mk(V(.0462f,-.004f,.0640f),V(.22f,0,1),V(1,0,0)),p); h=U(h,Hh(ell(q,V(.0155f,.0052f,.0235f)),M_CARBON)); }
  // 가죽 소매: 팔뚝 → 팔꿈치(주름관) → 위팔
  if(p.z>.07f){ float z=p.z; const float zs[6]={.090f,.150f,.225f,.285f,.360f,.640f}, ra[6]={.0425f,.0475f,.0520f,.0500f,.0555f,.0700f}, rb[6]={.0405f,.0455f,.0495f,.0480f,.0540f,.0690f}; int k=0; while(k<4&&z>zs[k+1])k++; float t=ss(0,1,(z-zs[k])/(zs[k+1]-zs[k])),a=mix(ra[k],ra[k+1],t),b=mix(rb[k],rb[k+1],t); float o=oval(p,0,a,b)*.96f, aa=fabsf(A);
    float n=vn(V(p.x*19+3,p.y*19,z*9)), el=ss(.085f,.02f,fabsf(z-.285f)); // 접힌 주름: 팔꿈치 둘레에서 깊고, 나머지는 잔잔하게
    float w=1-fabsf(sinf(z*88.f+4.5f*n+A*.9f)); o-=(.0005f+.0011f*el)*w*w*(.5f+vn(V(p.x*13,p.y*13+9,z*7))); o-=.0009f*(vn(V(p.x*34,p.y*34,z*22))-.5f);
    float edge=.66f+.10f*sinf(z*9.f); int m=aa<edge?M_TINT:M_LEATHER; if(fabsf(aa-edge-.05f)<.045f) m=M_WHITE; if(aa>2.2f) m=M_STRETCH; if(z>.345f&&aa<1.9f&&aa>edge+.1f) m=M_TINT;
    if(fabsf(z-.285f)<.050f&&aa<1.5f){ m=M_STRETCH; o-=.0021f*(fabsf(sinf((z-.285f)*3.14159f/.0102f))-.35f)*ss(.050f,.042f,fabsf(z-.285f))*ss(1.5f,1.35f,aa); }
    if(fabsf(aa-edge)<.013f||fabsf(aa-edge-.10f)<.013f||fabsf(aa-2.2f)<.013f||fabsf(fabsf(z-.285f)-.052f)<.0011f||fabsf(z-.345f)<.0010f){ o+=.0008f; m=M_SEAM; }
    if(m==M_STRETCH&&aa>2.2f) o-=.0010f*fabsf(sinf(z*3.14159f/.0085f));
    float d=smax(o+.004f*ss(.115f,.085f,z),.090f-z,.003f); d=smax(d,z-.640f,.004f); h=U(h,Hh(d,m));
    { v3 q=lo(mk(V(.0480f,-.0060f,.2860f),V(.05f,0,1),V(1,-.1f,0)),p); h=U(h,Hh(smax(ell(q,V(.0300f,.0130f,.0430f)),-(fabsf(q.x)-.0016f)-(q.y>.0105f?0:1),.0006f),M_PLATE)); } } // 팔꿈치 보호대
  return h; }
// 뼈 무게: 0 팔뚝 · 1 손 · 2~4 엄지 · 5~7 검지 · 8~10 중지 · 11~13 약지 · 14~16 새끼
static void bones(v3 p,int m,unsigned char*b,float*w){
  for(int i=0;i<4;i++){ b[i]=0; w[i]=0; } float fo=ss(-.004f,.024f,p.z); if(fo>=1){ float u=ss(.250f,.322f,p.z); if(m==M_PLATE&&p.z>.2f) u=.5f; w[0]=1-u; b[1]=17; w[1]=u; return; }
  int bf=-1; float bd=1e9; for(int f=0;f<5;f++)for(int k=0;k<3;k++){ float r=f<4?FR[f][k]:TR[k]; float q=seg(p,J[f][k],J[f][k+1],0)-r; if(q<bd){ bd=q; bf=f; } }
  int base=bf==4?2:5+3*bf; float s[3]; for(int k=0;k<3;k++){ v3 d=k?nrm(add(FF[bf][k].z,FF[bf][k-1].z)):nrm(add(FF[bf][0].z,bf==4?V(-.3f,0,-.9f):V(0,-.05f,-1))); float a=dot(sub(p,J[bf][k]),d), W=k?.0072f:bf==4?.0170f:.0105f; s[k]=ss(-W,W,a-(k==0&&bf<4?.003f:0)); }
  if(m==M_CARBON||m==M_RUBBER||m==M_STRAP) s[0]=0; if(m==M_PLATE){ if(bf==4){ s[0]=s[1]=1; s[2]=0; } else { s[0]=1; s[1]=s[2]=0; } }
  float h=1-s[0]; b[0]=1; w[0]=h*(1-fo); b[1]=base; w[1]=s[0]*(1-s[1])*(1-fo); b[2]=base+1; w[2]=s[0]*s[1]*(1-s[2])*(1-fo); b[3]=base+2; w[3]=s[0]*s[1]*s[2]*(1-fo); if(fo>0){ b[3]=0; w[3]=fo; float t=w[0]+w[1]+w[2]+w[3]; for(int i=0;i<4;i++) w[i]/=t; } }
#include "cock.h"
#include "bomb.h"
static float CO[64][6]; static int PT[64];
static void mats(void){ FILE*f=fopen("mats.txt","r"); char l[200]; while(fgets(l,200,f)){ if(l[0]=='#') continue; int i,pt; char nm[40]; float r,g,b,q,m,t; if(sscanf(l,"%d %s %f %f %f %f %f %d %f",&i,nm,&r,&g,&b,&q,&m,&pt,&t)==9){ CO[i][0]=powf(r/255,2.2f); CO[i][1]=powf(g/255,2.2f); CO[i][2]=powf(b/255,2.2f); CO[i][3]=t; CO[i][4]=q; CO[i][5]=m; PT[i]=pt; } } fclose(f); }

static int COCK=0,BOMB=0; static inline H map(v3 p){ return BOMB?bomb(p):COCK?cock(p):arm(p); } // (BOMB도 뼈가 없어 COCK과 같은 길)
static v3 grad(v3 p,float e){ v3 a=V(e,-e,-e),b=V(-e,-e,e),c=V(-e,e,-e),d=V(e,e,e); return nrm(add(add(mul(a,map(add(p,a)).d),mul(b,map(add(p,b)).d)),add(mul(c,map(add(p,c)).d),mul(d,map(add(p,d)).d)))); }
#define B 16
typedef unsigned long long u64; typedef struct { u64 k; int v; } E; static E*T; static size_t TM; static inline size_t hs(u64 k){ k^=k>>31; k*=0x9E3779B97F4A7C15ull; k^=k>>29; return (size_t)(k&TM); }
static int get(u64 k){ size_t i=hs(k); while(T[i].v>=0){ if(T[i].k==k) return T[i].v; i=(i+1)&TM; } return -1; } static void put(u64 k,int v){ size_t i=hs(k); while(T[i].v>=0) i=(i+1)&TM; T[i].k=k; T[i].v=v; }
int main(int ac,char**av){
  BOMB=!strcmp(av[1],"bomb"); COCK=BOMB||!strcmp(av[1],"cock"); float h=atof(av[2])*1e-3f; const char*pre=av[3]; joints(); mats(); double t0=omp_get_wtime();
  v3 lo0=COCK?V(-.50f,.80f,-.86f):V(-.095f,-.088f,-.215f), hi0=COCK?V(.50f,1.30f,-.20f):V(.088f,.088f,.655f); if(BOMB){ lo0=V(-.140f,-.006f,-.080f); hi0=V(.162f,.112f,.080f); }
  int n[3]={(int)((hi0.x-lo0.x)/h/B)+1,(int)((hi0.y-lo0.y)/h/B)+1,(int)((hi0.z-lo0.z)/h/B)+1}; int nb=n[0]*n[1]*n[2]; int*act=malloc(nb*4),na=0; float bh=B*h, half=bh*.866f*1.7f+3*h;
  #pragma omp parallel for schedule(dynamic,32)
  for(int b=0;b<nb;b++){ int i=b%n[0],j=(b/n[0])%n[1],k=b/(n[0]*n[1]); int on=0; for(int c=0;c<9&&!on;c++){ v3 p=V(lo0.x+(i+.5f)*bh,lo0.y+(j+.5f)*bh,lo0.z+(k+.5f)*bh); if(c){ p.x+=((c-1)&1?.25f:-.25f)*bh; p.y+=((c-1)&2?.25f:-.25f)*bh; p.z+=((c-1)&4?.25f:-.25f)*bh; } if(fabsf(map(p).d)<(c?half*.62f:half)) on=1; } act[b]=on; }
  int*L2=malloc(nb*4); for(int b=0;b<nb;b++) if(act[b]) L2[na++]=b; fprintf(stderr,"칸 %d/%d %.1fs\n",na,nb,omp_get_wtime()-t0);
  TM=(1u<<24)-1; T=malloc((TM+1)*sizeof(E)); for(size_t i=0;i<=TM;i++) T[i].v=-1;
  int cap=6000000,nv=0; v3*P=malloc(cap*sizeof(v3)); u64*K=malloc(cap*8); 
  #define KEY(x,y,z) (((u64)(x)<<42)|((u64)(y)<<21)|(u64)(z))
  float**G=malloc(na*sizeof(float*)); int S=B+1;
  #pragma omp parallel for schedule(dynamic,8)
  for(int a=0;a<na;a++){ int b=L2[a],i0=(b%n[0])*B,j0=((b/n[0])%n[1])*B,k0=(b/(n[0]*n[1]))*B; float*g=malloc(S*S*S*4); int pos=0; for(int k=0;k<S;k++)for(int j=0;j<S;j++)for(int i=0;i<S;i++){ float d=map(V(lo0.x+(i0+i)*h,lo0.y+(j0+j)*h,lo0.z+(k0+k)*h)).d; g[i+S*(j+S*k)]=d; pos+=d>0; } if(pos==0||pos==S*S*S){ free(g); g=NULL; } G[a]=g; }
  for(int a=0;a<na;a++){ float*g=G[a]; if(!g) continue; int b=L2[a],i0=(b%n[0])*B,j0=((b/n[0])%n[1])*B,k0=(b/(n[0]*n[1]))*B; for(int k=0;k<B;k++)for(int j=0;j<B;j++)for(int i=0;i<B;i++){ float c[8]; int s=0; for(int q=0;q<8;q++){ c[q]=g[(i+(q&1))+S*((j+((q>>1)&1))+S*(k+(q>>2)))]; s+=c[q]<0; } if(s==0||s==8) continue;
      v3 m=V(0,0,0); int e=0; for(int q=0;q<8;q++)for(int ax=1;ax<8;ax<<=1) if(!(q&ax)){ float u=c[q],w=c[q|ax]; if((u<0)==(w<0)) continue; float t=u/(u-w); v3 o=V((q&1),(q>>1)&1,q>>2); if(ax==1)o.x+=t; else if(ax==2)o.y+=t; else o.z+=t; m=add(m,o); e++; } m=mul(m,1.f/e); if(nv>=cap){ fprintf(stderr,"넘침\n"); return 1; }
      P[nv]=V(lo0.x+(i0+i+m.x)*h,lo0.y+(j0+j+m.y)*h,lo0.z+(k0+k+m.z)*h); K[nv]=KEY(i0+i,j0+j,k0+k); put(K[nv],nv); nv++; } }
  int*I=malloc(sizeof(int)*6*(size_t)nv*2); size_t ni=0;
  for(int a=0;a<na;a++){ float*g=G[a]; if(!g) continue; int b=L2[a],i0=(b%n[0])*B,j0=((b/n[0])%n[1])*B,k0=(b/(n[0]*n[1]))*B; for(int k=0;k<B;k++)for(int j=0;j<B;j++)for(int i=0;i<B;i++){ int x=i0+i,y=j0+j,z=k0+k; float u=g[i+S*(j+S*k)]; for(int ax=0;ax<3;ax++){ float w=g[(i+(ax==0))+S*((j+(ax==1))+S*(k+(ax==2)))]; if((u<0)==(w<0)) continue; if((ax!=0&&x==0)||(ax!=1&&y==0)||(ax!=2&&z==0)) continue;
      int q0,q1,q2,q3; if(ax==0){ q0=get(KEY(x,y-1,z-1)); q1=get(KEY(x,y,z-1)); q2=get(KEY(x,y,z)); q3=get(KEY(x,y-1,z)); } else if(ax==1){ q0=get(KEY(x-1,y,z-1)); q1=get(KEY(x-1,y,z)); q2=get(KEY(x,y,z)); q3=get(KEY(x,y,z-1)); } else { q0=get(KEY(x-1,y-1,z)); q1=get(KEY(x,y-1,z)); q2=get(KEY(x,y,z)); q3=get(KEY(x-1,y,z)); }
      if(q0<0||q1<0||q2<0||q3<0) continue; if(u>=0){ int t=q1; q1=q3; q3=t; } int q[6]={q0,q1,q2,q0,q2,q3}; memcpy(I+ni,q,24); ni+=6; } } }
  fprintf(stderr,"점 %d 삼각형 %zu %.1fs\n",nv,ni/3,omp_get_wtime()-t0);
  v3*N=malloc(nv*sizeof(v3)); unsigned char*M=malloc(nv),*BJ=calloc(nv,4); float*A=malloc(nv*4),*BW=calloc(nv*4,4),*CV=malloc(nv*24); unsigned char*PV=malloc(nv);
  #pragma omp parallel for schedule(dynamic,2048)
  for(int i=0;i<nv;i++){ v3 p=P[i]; for(int k=0;k<4;k++){ float d=map(p).d; v3 g=grad(p,h*.35f); p=sub(p,mul(g,cl(d,-.6f*h,.6f*h))); } P[i]=p; N[i]=grad(p,h*.45f); M[i]=map(sub(p,mul(N[i],h*.25f))).m; const float hh[5]={.002f,.005f,.010f,.018f,.030f}; float o=0,wt=0; for(int k=0;k<5;k++){ float d=map(add(p,mul(N[i],hh[k]))).d,w=1.f/(1+k*.35f); o+=w*cl((hh[k]-d)/hh[k],0,1); wt+=w; } A[i]=cl(1-o/wt*1.05f,0,1);
    { v3 n=N[i],t=nrm(crs(fabsf(n.y)<.9f?V(0,1,0):V(1,0,0),n)),u=crs(n,t); float c[6]={0},w=0; int cnt[8]={0}; for(int k=0;k<13;k++){ float r=k==0?0:k<5?.36f*h:.78f*h,a=k<5?k*1.5708f:k*.7854f+.3f; int m=map(add(sub(p,mul(n,h*.25f)),add(mul(t,r*cosf(a)),mul(u,r*sinf(a))))).m; float q=k==0?1.6f:k<5?1.2f:.7f; for(int e=0;e<6;e++) c[e]+=q*CO[m][e]; w+=q; cnt[PT[m]]+=k==0?3:1; } for(int e=0;e<6;e++) CV[i*6+e]=c[e]/w; int b=0; for(int k=1;k<8;k++) if(cnt[k]>cnt[b]) b=k; PV[i]=b; }
    if(!COCK) bones(p,M[i],BJ+4*i,BW+4*i); }
  char nm[300]; 
  #define OUT(x,ptr,sz) sprintf(nm,"%s.%s",pre,x); { FILE*f=fopen(nm,"wb"); fwrite(ptr,1,sz,f); fclose(f); }
  OUT("P",P,(size_t)nv*12) OUT("N",N,(size_t)nv*12) OUT("M",M,nv) OUT("A",A,(size_t)nv*4) OUT("C",CV,(size_t)nv*24) OUT("T",PV,nv) OUT("I",I,ni*4) if(!COCK){ OUT("J",BJ,(size_t)nv*4) OUT("W",BW,(size_t)nv*16) sprintf(nm,"%s.json",pre); FILE*f=fopen(nm,"w"); fprintf(f,"{\"joints\":["); for(int k=0;k<5;k++){ int q=k==0?4:k-1; for(int s=0;s<4;s++) fprintf(f,"%s[%.5f,%.5f,%.5f]",k+s?",":"",J[q][s].x,J[q][s].y,J[q][s].z); } fprintf(f,"]}\n"); fclose(f); }
  fprintf(stderr,"%s 끝 %.1fs\n",pre,omp_get_wtime()-t0); return 0; }
