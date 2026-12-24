// ==================== 시한폭탄 (오토바이 연료통에 붙임, m: 오른쪽 +x · 위 +y · 탄 사람 쪽 +z, 바닥 가운데가 원점). 왼쪽 끝은 손으로 쥐는 자리라 비워 둠 ====================
#define BOX_X .0290f // 타이머 상자의 옆자리
static const v3 BFC={0,.0600f,.0030f}, BFN={0,.8988f,.4384f}; // 타이머 상자 가운데 · 화면이 보는 쪽
static H bomb(v3 p){
  H h=Hh(1e9,0);
  // 비닐에 싼 덩이 셋: 나란히, 조금씩 어긋나게
  for(int i=0;i<3;i++){ float yaw=i==0?.030f:i==1?-.014f:.020f, ox=i==0?.0035f:i==1?-.0045f:.0020f, c=cosf(yaw),s=sinf(yaw); v3 q=V(p.x-ox,p.y-.0250f-(i==1?.0016f:0),p.z-(i-1)*.0412f); q=V(q.x*c+q.z*s,q.y,-q.x*s+q.z*c);
    float w=vn(V(q.x*55+i*9,q.y*80,q.z*62))-.5f, w2=vn(V(q.x*170,q.y*150+i*5,q.z*160))-.5f, e=ss(.098f,.122f,fabsf(q.x)); // 양 끝은 비닐이 구겨짐
    float d=rbox(q,V(.1230f,.0203f,.0196f),.0062f)-.0012f*w-.0005f*w2-.0011f*e*sinf(atan2f(q.y,q.z)*9+w*6); h=U(h,Hh(d,M_C4)); }
  // 검은 테이프 두 줄 (겹쳐 감김)
  for(int i=0;i<2;i++){ float x0=i?.0800f:-.0440f, k=p.x-x0-p.z*(i?.06f:-.05f); float t=rbox(V(k,p.y-.0258f,p.z),V(.0118f,.0226f,.0626f),.0078f), t2=rbox(V(k-.0062f-p.z*.05f,p.y-.0259f,p.z),V(.0105f,.0232f,.0632f),.0080f); float r=.00025f*sinf(p.z*420+p.y*300); h=U(h,Hh(mn(t,t2)-r,M_TAPE)); }
  // 바닥 자석 판
  h=U(h,Hh(rbox(V(p.x,p.y-.0028f,p.z),V(.1080f,.0032f,.0480f),.0018f),M_RUBBER));
  // 타이머 상자 (좌우를 바꿔 둠: 단자와 전선이 오른쪽)
  v3 p0=p; p.x=-(p.x-BOX_X);
  Fr F=mk(BFC,BFN,V(0,.4384f,-.8988f)); v3 k=lo(F,p); if(fabsf(k.x)<.10f&&fabsf(k.y)<.06f&&fabsf(k.z)<.05f){
    float b=rbox(k,V(.0610f,.0335f,.0140f),.0050f); b=smax(b,-rbox(V(k.x+.0060f,k.y-.0040f,k.z-.0140f),V(.0425f,.0178f,.0026f),.0016f),.0010f); b=smax(b,-(fabsf(k.z-.0040f)-.0005f)-(b>-.0012f?0:1),.0004f); int in=fabsf(k.x+.0060f)<.0425f&&fabsf(k.y-.0040f)<.0178f&&k.z<.0120f&&k.z>.0090f; h=U(h,Hh(b,in?M_GLOSS:M_BLACK));
    for(int i=0;i<4;i++){ v3 q=V(k.x-(i&1?.0555f:-.0555f),k.y-(i&2?.0280f:-.0280f),k.z-.0138f); float s=rcyl(q,.0028f,.0012f,.0006f); s=smax(s,-rbox(V(q.x+q.y*.4f,q.y-q.x*.4f,q.z-.0012f),V(.0030f,.0004f,.0007f),.0001f),.0002f); h=U(h,Hh(s,M_STEEL)); }
    { v3 q=V(k.x-.0480f,k.y+.0040f,k.z-.0150f); h=U(h,Hh(rcyl(q,.0076f,.0014f,.0006f),M_STEEL)); h=U(h,Hh(smax(rcyl(V(q.x,q.y,q.z-.0020f),.0058f,.0030f,.0014f),-(len(sub(q,V(0,0,.0165f)))-.0118f),.0006f),M_RED)); } // 빨간 단추
    h=U(h,Hh(rcyl(V(k.x-.0480f,k.y-.0135f,k.z-.0146f),.0046f,.0012f,.0005f),M_STEEL)); // 깜빡이 테
    for(int i=0;i<3;i++) h=U(h,Hh(rbox(V(k.x+.0300f-i*.0170f,k.y+.0232f,k.z-.0145f),V(.0058f,.0032f,.0018f),.0010f),i==1?M_YEL:M_KEY)); // 작은 단추 셋
    { v3 q=V(k.x+.0675f,k.y,k.z+.0020f); float t=rbox(q,V(.0078f,.0250f,.0082f),.0014f); h=U(h,Hh(t,M_TERM)); for(int i=0;i<4;i++){ v3 e=V(q.x,q.y-(i-1.5f)*.0118f,q.z-.0082f); h=U(h,Hh(rcyl(e,.0030f,.0010f,.0004f),M_STEEL)); } } } // 전선을 무는 단자
  // 전선 넷과 덩이에 꽂힌 짧은 쇠 대롱
  { const float x1[4]={-.0830f,-.0790f,-.0860f,-.0810f}, z1[4]={-.0400f,-.0120f,.0140f,.0420f}; const int m[4]={M_RED,M_BLACK,M_YEL,M_RED}; for(int i=0;i<4;i++){ float u=(i-1.5f)*.0118f; v3 a=add(add(BFC,mul(F.x,-.0745f)),add(mul(F.y,-u),mul(F.z,-.0010f))), c=V(x1[i],.0560f,z1[i]); v3 a2=add(a,V(-.0220f-.004f*i,.0060f+.004f*(i&1),0)), c2=add(c,V(-.010f+.004f*(i&1),.0260f+.003f*i,.004f*(1.5f-i)));
      if(p.x<-.060f&&p.x>-.130f){ h=U(h,Hh(bez(p,a,a2,c2,c,.0017f,18),m[i])); Fr T=mk(add(c,V(0,-.0050f,0)),V(-.16f+.08f*(i&1),1,.10f*(i-1.5f)),V(0,0,1)); v3 q=lo(T,p); h=U(h,Hh(rcyl(q,.0034f,.0090f,.0008f),M_ALU)); h=U(h,Hh(rcyl(V(q.x,q.y,q.z-.0085f),.0026f,.0022f,.0008f),M_RUBBER)); } } }
  (void)p0; return h; }
